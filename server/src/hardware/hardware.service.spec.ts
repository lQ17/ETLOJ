import { BadRequestException, NotFoundException } from "@nestjs/common";
import { HardwareService } from "./hardware.service";
import type { PrismaService } from "../prisma/prisma.service";

interface Row {
  userId: number;
  missionKey: string;
  completed: boolean;
  bestNand: number | null;
  savedCode: string | null;
  bestCode: string | null;
  updatedAt: Date;
}

function createInMemoryPrisma() {
  const progress = new Map<string, Row>();
  const submissions: any[] = [];
  const k = (userId: number, missionKey: string) => `${userId}:${missionKey}`;

  const client = {
    hardwareProgress: {
      findMany: async ({ where }: any) => {
        return Array.from(progress.values()).filter((r) => r.userId === where.userId);
      },
      upsert: async ({ where, create, update }: any) => {
        const key = k(where.userId_missionKey.userId, where.userId_missionKey.missionKey);
        const existing = progress.get(key);
        if (!existing) {
          const row: Row = {
            userId: create.userId,
            missionKey: create.missionKey,
            completed: Boolean(create.completed),
            bestNand: create.bestNand ?? null,
            savedCode: create.savedCode ?? null,
            bestCode: create.bestCode ?? null,
            updatedAt: new Date(),
          };
          progress.set(key, row);
          return row;
        }
        const next: Row = {
          ...existing,
          ...update,
          updatedAt: new Date(),
        };
        progress.set(key, next);
        return next;
      },
      updateMany: async ({ where, data }: any) => {
        const key = k(where.userId, where.missionKey);
        const existing = progress.get(key);
        if (!existing) return { count: 0 };
        const canUpdate =
          where.OR?.some((cond: any) => {
            if ("bestNand" in cond && cond.bestNand === null) return existing.bestNand === null;
            if (cond.bestNand && typeof cond.bestNand.gt === "number") {
              return existing.bestNand !== null && existing.bestNand > cond.bestNand.gt;
            }
            return false;
          }) ?? true;
        if (!canUpdate) return { count: 0 };
        progress.set(key, {
          ...existing,
          ...data,
          updatedAt: new Date(),
        });
        return { count: 1 };
      },
    },
    hardwareSubmission: {
      create: async ({ data }: any) => {
        const row = { id: submissions.length + 1, ...data, createdAt: new Date() };
        submissions.push(row);
        return row;
      },
      findMany: async ({ where }: any) =>
        submissions.filter((s) => s.userId === where.userId && s.missionKey === where.missionKey),
    },
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(client),
  };

  return { client: client as unknown as PrismaService, progress, submissions };
}

const VALID_NOT = `module NOT (
  input a,
  output y
);
  NAND u0 (.a(a), .b(a), .y(y));
endmodule`;

const INEFFICIENT_NOT = `module NOT (
  input a,
  output y
);
  wire t1, t2;
  NAND u0 (.a(a), .b(a), .y(t1));
  NAND u1 (.a(t1), .b(t1), .y(t2));
  NAND u2 (.a(t2), .b(t2), .y(y));
endmodule`;

const VALID_AND = `module AND (
  input a,
  input b,
  output y
);
  wire t;
  NAND u0 (.a(a), .b(b), .y(t));
  NOT  u1 (.a(t), .y(y));
endmodule`;

describe("HardwareService authoritative verification & concurrency", () => {
  it("throws NotFoundException / BadRequestException for invalid mission keys", async () => {
    const { client } = createInMemoryPrisma();
    const service = new HardwareService(client);
    await expect(service.getMission("NO_SUCH")).rejects.toThrow(NotFoundException);
    await expect(service.saveDraft(1, "NO_SUCH", { savedCode: "x" })).rejects.toThrow(BadRequestException);
    await expect(service.submit(1, { missionKey: "NO_SUCH", code: "x" })).rejects.toThrow(BadRequestException);
    // Locked mission (AND requires NOT)
    await expect(service.submit(1, { missionKey: "AND", code: VALID_AND })).rejects.toThrow(BadRequestException);
  });

  it("returns Chinese line-numbered diagnostics for broken code without marking completion", async () => {
    const { client, progress } = createInMemoryPrisma();
    const service = new HardwareService(client);
    const res = await service.submit(1, {
      missionKey: "NOT",
      code: "module NOT (input a, output y);\n  assign y = ~a;\nendmodule",
    });
    expect(res.passed).toBe(false);
    expect(res.result.diagnostics[0].messageZh).toContain("第 2 行");
    expect(progress.get("1:NOT")).toBeUndefined();
  });

  it("never lets a concurrent worse submission overwrite a smaller bestNand", async () => {
    const { client, progress } = createInMemoryPrisma();
    const service = new HardwareService(client);

    const [rBest, rWorse] = await Promise.all([
      service.submit(1, { missionKey: "NOT", code: VALID_NOT }),
      service.submit(1, { missionKey: "NOT", code: INEFFICIENT_NOT }),
    ]);

    expect(rBest.passed).toBe(true);
    expect(rWorse.passed).toBe(true);
    expect(rBest.nandCount).toBe(1);
    expect(rWorse.nandCount).toBe(3);

    const finalRow = progress.get("1:NOT");
    expect(finalRow?.completed).toBe(true);
    expect(finalRow?.bestNand).toBe(1);
  });

  it("re-verifies claimed completions in dependency order during anonymous sync and rejects forged claims", async () => {
    const { client, progress } = createInMemoryPrisma();
    const service = new HardwareService(client);

    const syncRes = await service.syncProgress(7, {
      items: [
        // Out of order: AND before NOT
        {
          missionKey: "AND",
          savedCode: VALID_AND,
          updatedAt: Date.now(),
          claimedCompleted: true,
          candidateCode: VALID_AND,
        },
        {
          missionKey: "NOT",
          savedCode: VALID_NOT,
          updatedAt: Date.now(),
          claimedCompleted: true,
          candidateCode: VALID_NOT,
        },
        // Forged claim with broken logic
        {
          missionKey: "LAB0_START",
          savedCode: "module LAB0_START (input a, input b, output y);\n  assign y = a;\nendmodule",
          updatedAt: Date.now(),
          claimedCompleted: true,
          candidateCode: "module LAB0_START (input a, input b, output y);\n  assign y = a;\nendmodule",
        },
      ],
    });

    expect(syncRes.verifiedPassed).toEqual(["NOT", "AND"]);
    expect(progress.get("7:NOT")?.completed).toBe(true);
    expect(progress.get("7:NOT")?.bestNand).toBe(1);
    expect(progress.get("7:AND")?.completed).toBe(true);
    expect(progress.get("7:AND")?.bestNand).toBe(2);
    // Forged claim MUST NOT be marked completed, but draft is preserved
    expect(progress.get("7:LAB0_START")?.completed).toBe(false);
    expect(progress.get("7:LAB0_START")?.bestNand).toBeNull();
    expect(progress.get("7:LAB0_START")?.savedCode).toContain("assign y = a");
  });

  it("skips re-verifying already completed missions with identical code, but re-verifies new better code", async () => {
    const { client, progress } = createInMemoryPrisma();
    const service = new HardwareService(client);

    const first = await service.syncProgress(9, {
      items: [
        {
          missionKey: "NOT",
          savedCode: INEFFICIENT_NOT,
          updatedAt: Date.now(),
          claimedCompleted: true,
          candidateCode: INEFFICIENT_NOT,
        },
      ],
    });
    expect(first.verifiedPassed).toEqual(["NOT"]);
    expect(progress.get("9:NOT")?.bestNand).toBe(3);

    // Repeating with the exact same code should be skipped
    const second = await service.syncProgress(9, {
      items: [
        {
          missionKey: "NOT",
          savedCode: INEFFICIENT_NOT,
          updatedAt: Date.now(),
          claimedCompleted: true,
          candidateCode: INEFFICIENT_NOT,
        },
      ],
    });
    expect(second.verifiedPassed).toEqual([]);
    expect(progress.get("9:NOT")?.completed).toBe(true);
    expect(progress.get("9:NOT")?.bestNand).toBe(3);

    // A better distinct solution should still be verified and update bestNand
    const third = await service.syncProgress(9, {
      items: [
        {
          missionKey: "NOT",
          savedCode: VALID_NOT,
          updatedAt: Date.now(),
          claimedCompleted: true,
          candidateCode: VALID_NOT,
        },
      ],
    });
    expect(third.verifiedPassed).toEqual(["NOT"]);
    expect(progress.get("9:NOT")?.completed).toBe(true);
    expect(progress.get("9:NOT")?.bestNand).toBe(1);
    expect(progress.get("9:NOT")?.bestCode).toBe(VALID_NOT);
  });
});
