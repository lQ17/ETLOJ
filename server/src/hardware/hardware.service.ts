import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  CATEGORY_LABELS_ZH,
  computeProgression,
  DOCS,
  getMissionByKey,
  isMissionUnlocked,
  MISSIONS,
  sortMissionsByDependency,
  verifyDesign,
} from "hardware-core";
import { PrismaService } from "../prisma/prisma.service";
import { CreateHardwareSubmissionDto } from "./dto/create-submission.dto";
import { SaveProgressDto } from "./dto/save-progress.dto";
import { SyncProgressDto } from "./dto/sync-progress.dto";

const TEST_PREVIEW_LIMIT = { maxRows: 200, previewRows: 100 };

@Injectable()
export class HardwareService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeMissionKey(raw: string): string {
    return (raw || "").trim().toUpperCase();
  }

  private async loadUserProgressRows(userId: number) {
    return this.prisma.hardwareProgress.findMany({
      where: { userId },
      orderBy: { missionKey: "asc" },
    });
  }

  private buildVerificationContext(
    rows: Array<{
      missionKey: string;
      completed: boolean;
      bestNand: number | null;
      bestCode: string | null;
    }>,
  ) {
    const completedKeys: string[] = [];
    const userBestNands: Record<string, number> = {};
    const userBestCodes: Record<string, string> = {};
    for (const r of rows) {
      if (r.completed) {
        completedKeys.push(r.missionKey);
        if (typeof r.bestNand === "number") {
          userBestNands[r.missionKey] = r.bestNand;
        }
        if (r.bestCode) {
          userBestCodes[r.missionKey] = r.bestCode;
        }
      }
    }
    return { completedKeys, userBestNands, userBestCodes };
  }

  async listMissions(userId?: number) {
    const rows = userId ? await this.loadUserProgressRows(userId) : [];
    const ctx = this.buildVerificationContext(rows);
    const progression = computeProgression(ctx.completedKeys, ctx.userBestNands);
    const rowByKey = new Map(rows.map((r) => [r.missionKey, r]));

    const missions = MISSIONS.map((m) => {
      const info = progression.missions[m.key];
      const saved = rowByKey.get(m.key);
      return {
        ...m,
        unlocked: info?.unlocked ?? false,
        completed: info?.completed ?? false,
        bestNand: info?.bestNand ?? null,
        effectiveNand: info?.effectiveNand ?? null,
        hasDraft: Boolean(saved?.savedCode),
      };
    });

    return {
      categories: CATEGORY_LABELS_ZH,
      missions,
      docs: DOCS.map((d) => ({
        ...d,
        unlocked: progression.unlockedDocKeys.includes(d.key),
      })),
      progression,
    };
  }

  async getMission(rawKey: string, userId?: number) {
    const key = this.normalizeMissionKey(rawKey);
    const mission = getMissionByKey(key);
    if (!mission) {
      throw new NotFoundException(`未找到实验任务 "${rawKey}"`);
    }

    const rows = userId ? await this.loadUserProgressRows(userId) : [];
    const ctx = this.buildVerificationContext(rows);
    const progression = computeProgression(ctx.completedKeys, ctx.userBestNands);
    const row = rows.find((r) => r.missionKey === key);

    const recentSubmissions = userId
      ? await this.prisma.hardwareSubmission.findMany({
          where: { userId, missionKey: key },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            passed: true,
            nandCount: true,
            createdAt: true,
            diagnostics: true,
          },
        })
      : [];

    return {
      mission,
      progress: progression.missions[key],
      savedCode: row?.savedCode ?? mission.templateCode,
      bestCode: row?.bestCode ?? null,
      recentSubmissions,
    };
  }

  async getProgress(userId: number) {
    const rows = await this.loadUserProgressRows(userId);
    const ctx = this.buildVerificationContext(rows);
    const progression = computeProgression(ctx.completedKeys, ctx.userBestNands);

    return {
      completedKeys: ctx.completedKeys,
      progression,
      items: rows.map((r) => ({
        missionKey: r.missionKey,
        completed: r.completed,
        bestNand: r.bestNand,
        savedCode: r.savedCode,
        bestCode: r.bestCode,
        updatedAt: r.updatedAt.toISOString(),
      })),
    };
  }

  /**
   * Saves draft code only. Never modifies completed / bestNand / bestCode.
   */
  async saveDraft(userId: number, rawKey: string, dto: SaveProgressDto) {
    const key = this.normalizeMissionKey(rawKey);
    const mission = getMissionByKey(key);
    if (!mission || (mission.kind !== "task" && mission.kind !== "tutorial")) {
      throw new BadRequestException(`无效或不可编辑的实验任务 "${rawKey}"`);
    }

    const updated = await this.prisma.hardwareProgress.upsert({
      where: { userId_missionKey: { userId, missionKey: key } },
      create: {
        userId,
        missionKey: key,
        completed: false,
        bestNand: null,
        savedCode: dto.savedCode,
        bestCode: null,
      },
      update: {
        savedCode: dto.savedCode,
      },
    });

    return {
      missionKey: updated.missionKey,
      savedAt: updated.updatedAt.toISOString(),
    };
  }

  /**
   * Atomically ensures a HardwareProgress row exists, marks it completed, and
   * updates bestNand ONLY if null or strictly greater than the new nandCount.
   * Safe against concurrent submissions trying to overwrite a smaller bestNand.
   */
  private async upsertPassAtomically(
    userId: number,
    missionKey: string,
    code: string,
    nandCount: number | null,
  ): Promise<{ newBest: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.hardwareProgress.upsert({
        where: { userId_missionKey: { userId, missionKey } },
        create: {
          userId,
          missionKey,
          completed: true,
          savedCode: code,
          bestNand: null,
          bestCode: null,
        },
        update: {
          completed: true,
          savedCode: code,
        },
      });

      if (typeof nandCount === "number") {
        const res = await tx.hardwareProgress.updateMany({
          where: {
            userId,
            missionKey,
            OR: [{ bestNand: null }, { bestNand: { gt: nandCount } }],
          },
          data: {
            bestNand: nandCount,
            bestCode: code,
          },
        });
        return { newBest: res.count > 0 };
      }

      return { newBest: false };
    });
  }

  async submit(userId: number, dto: CreateHardwareSubmissionDto) {
    const key = this.normalizeMissionKey(dto.missionKey);
    const mission = getMissionByKey(key);
    if (!mission || (mission.kind !== "task" && mission.kind !== "tutorial")) {
      throw new BadRequestException(`无效或不可提交的实验任务 "${dto.missionKey}"`);
    }

    const rows = await this.loadUserProgressRows(userId);
    const ctx = this.buildVerificationContext(rows);

    if (!isMissionUnlocked(key, ctx.completedKeys)) {
      throw new BadRequestException(
        `实验任务 "${key}" 尚未解锁，请先完成前置实验：${mission.prerequisites.join("、")}`,
      );
    }

    const result = verifyDesign(key, dto.code, {
      completedKeys: ctx.completedKeys,
      userBestNands: ctx.userBestNands,
      userBestCodes: ctx.userBestCodes,
      ...TEST_PREVIEW_LIMIT,
    });

    const submission = await this.prisma.hardwareSubmission.create({
      data: {
        userId,
        missionKey: key,
        code: dto.code,
        passed: result.passed,
        nandCount: result.nandCount,
        diagnostics: result.diagnostics as unknown as object,
      },
    });

    let newBest = false;
    if (result.passed) {
      const updated = await this.upsertPassAtomically(
        userId,
        key,
        dto.code,
        result.nandCount,
      );
      newBest = updated.newBest;
    }

    const progress = await this.getProgress(userId);
    return {
      submissionId: submission.id,
      passed: result.passed,
      nandCount: result.nandCount,
      newBest,
      result,
      progress,
    };
  }

  /**
   * Merges anonymous local progress into the user's account.
   * - savedCode updates only when client updatedAt is newer (or server has no record).
   * - Any claimedCompleted MUST be re-verified server-side by hardware-core before
   *   marking completed or updating bestNand.
   */
  async syncProgress(userId: number, dto: SyncProgressDto) {
    const existingRows = await this.loadUserProgressRows(userId);
    const rowMap = new Map(existingRows.map((r) => [r.missionKey, r]));
    const ctx = this.buildVerificationContext(existingRows);
    const completedSet = new Set(ctx.completedKeys);

    const validItems = dto.items
      .map((item) => ({ ...item, key: this.normalizeMissionKey(item.missionKey) }))
      .filter((item) => {
        const m = getMissionByKey(item.key);
        return Boolean(m && (m.kind === "task" || m.kind === "tutorial"));
      });

    const orderedKeys = sortMissionsByDependency(validItems.map((i) => i.key));
    const itemByKey = new Map(validItems.map((i) => [i.key, i]));
    const verifiedPassed: string[] = [];

    for (const key of orderedKeys) {
      const item = itemByKey.get(key)!;
      const existing = rowMap.get(key);

      // 1. Merge draft savedCode if newer
      if (typeof item.savedCode === "string") {
        const serverMs = existing?.updatedAt?.getTime() ?? 0;
        const clientMs = typeof item.updatedAt === "number" ? item.updatedAt : 0;
        if (!existing || clientMs > serverMs) {
          const saved = await this.prisma.hardwareProgress.upsert({
            where: { userId_missionKey: { userId, missionKey: key } },
            create: {
              userId,
              missionKey: key,
              completed: false,
              bestNand: null,
              savedCode: item.savedCode,
              bestCode: null,
            },
            update: {
              savedCode: item.savedCode,
            },
          });
          rowMap.set(key, saved);
        }
      }

      // 2. Re-verify claimed completions authoritatively on server
      const candidateCode = item.candidateCode ?? item.savedCode;
      if (
        item.claimedCompleted &&
        typeof candidateCode === "string" &&
        candidateCode.trim().length > 0 &&
        isMissionUnlocked(key, completedSet)
      ) {
        const alreadyVerifiedSameCode =
          Boolean(existing?.completed) && existing?.bestCode === candidateCode;
        if (!alreadyVerifiedSameCode) {
          const res = verifyDesign(key, candidateCode, {
            completedKeys: completedSet,
            userBestNands: ctx.userBestNands,
            userBestCodes: ctx.userBestCodes,
            maxRows: 0,
          });
          if (res.passed) {
            await this.upsertPassAtomically(userId, key, candidateCode, res.nandCount);
            completedSet.add(key);
            if (typeof res.nandCount === "number") {
              const prevBest = ctx.userBestNands[key];
              if (prevBest === undefined || res.nandCount < prevBest) {
                ctx.userBestNands[key] = res.nandCount;
                ctx.userBestCodes[key] = candidateCode;
              }
            }
            verifiedPassed.push(key);
          }
        }
      }
    }

    const progress = await this.getProgress(userId);
    return {
      ...progress,
      verifiedPassed,
    };
  }
}
