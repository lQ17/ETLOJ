import { MISSIONS, DOCS } from "./catalog.js";
import type { MissionProgressInfo, ProgressionSnapshot } from "./types.js";

/**
 * 计算全部已解锁元件的等效 NAND 门数量（精确线性/倍增公式）。
 */
export function computeNandCounts(
  completedKeys: Iterable<string>,
  userBestNands: Record<string, number> = {},
): Record<string, number> {
  const completed = new Set(Array.from(completedKeys, (k) => k.toUpperCase()));
  const counts: Record<string, number> = {
    NAND: 1,
    DFF: 6,
  };

  for (const m of MISSIONS) {
    if (m.kind === "task" && completed.has(m.key)) {
      const val = userBestNands[m.key];
      counts[m.key] =
        typeof val === "number" && Number.isFinite(val) && val >= 0
          ? Math.round(val)
          : (m.referenceNand ?? 0);
    }
  }

  let changed = true;
  let guard = 0;
  while (changed && guard < 12) {
    changed = false;
    guard++;
    for (const m of MISSIONS) {
      if (m.kind !== "auto_derived" || !m.derivedRule) continue;
      const rule = m.derivedRule;
      let next: number | undefined;
      if (rule.type === "scale") {
        const base = counts[rule.source];
        if (typeof base === "number") next = base * rule.factor;
      } else if (rule.type === "linear") {
        let sum = 0;
        let ready = true;
        for (const term of rule.terms) {
          const base = counts[term.source];
          if (typeof base !== "number") {
            ready = false;
            break;
          }
          sum += base * term.factor;
        }
        if (ready) next = sum;
      }
      if (next !== undefined && counts[m.key] !== next) {
        counts[m.key] = next;
        changed = true;
      }
    }
  }

  return counts;
}

/**
 * 基于用户已通过的任务集合计算全局解锁与进度快照。
 */
export function computeProgression(
  completedKeys: Iterable<string>,
  userBestNands: Record<string, number> = {},
): ProgressionSnapshot {
  const completed = new Set(Array.from(completedKeys, (k) => k.toUpperCase()));
  const nandCounts = computeNandCounts(completed, userBestNands);

  const missionInfoMap: Record<string, MissionProgressInfo> = {};
  const unlockedMissionKeys: string[] = [];
  const unlockedDeviceTypes = new Set<string>(["NAND"]);

  for (const m of MISSIONS) {
    const prereqsMet = m.prerequisites.every((p) => completed.has(p));
    let isUnlocked = false;
    let isCompleted = false;

    if (m.kind === "tutorial") {
      isUnlocked = true;
      isCompleted = completed.has(m.key);
    } else if (m.kind === "primitive") {
      isUnlocked = prereqsMet;
      isCompleted = prereqsMet;
      if (isUnlocked) unlockedDeviceTypes.add(m.key);
    } else if (m.kind === "auto_derived") {
      isUnlocked = prereqsMet;
      isCompleted = prereqsMet;
      if (isUnlocked) unlockedDeviceTypes.add(m.key);
    } else {
      isUnlocked = prereqsMet;
      isCompleted = completed.has(m.key);
      if (isCompleted) unlockedDeviceTypes.add(m.key);
    }

    if (isUnlocked) unlockedMissionKeys.push(m.key);

    const bestNand =
      m.kind === "task" && isCompleted && typeof userBestNands[m.key] === "number"
        ? userBestNands[m.key]
        : null;

    missionInfoMap[m.key] = {
      key: m.key,
      unlocked: isUnlocked,
      completed: isCompleted,
      bestNand,
      effectiveNand: isCompleted || m.kind === "primitive" ? (nandCounts[m.key] ?? null) : null,
    };
  }

  const unlockedDocKeys = DOCS.filter((d) =>
    d.unlockedBy.every((req) => completed.has(req)),
  ).map((d) => d.key);

  const coreTasks = MISSIONS.filter((m) => m.kind === "task");
  const coreCompletedCount = coreTasks.filter((m) => completed.has(m.key)).length;

  return {
    completedKeys: Array.from(completed),
    unlockedMissionKeys,
    unlockedDeviceTypes: Array.from(unlockedDeviceTypes),
    unlockedDocKeys,
    nandCounts,
    missions: missionInfoMap,
    coreCompletedCount,
    coreTotalCount: coreTasks.length,
  };
}

export function isMissionUnlocked(missionKey: string, completedKeys: Iterable<string>): boolean {
  const snap = computeProgression(completedKeys);
  return Boolean(snap.missions[missionKey.toUpperCase()]?.unlocked);
}

/**
 * 按前置依赖拓扑序排列任务代号（用于批量同步时按顺序服务端重验）。
 */
export function sortMissionsByDependency(keys: Iterable<string>): string[] {
  const wanted = new Set(Array.from(keys, (k) => k.toUpperCase()));
  const missionMap = new Map(MISSIONS.map((m) => [m.key, m]));
  const result: string[] = [];
  const visited = new Set<string>();

  const visit = (key: string) => {
    if (visited.has(key) || !wanted.has(key)) return;
    visited.add(key);
    const m = missionMap.get(key);
    if (m) {
      for (const pre of m.prerequisites) visit(pre);
    }
    result.push(key);
  };

  for (const m of MISSIONS) {
    if (wanted.has(m.key)) visit(m.key);
  }
  return result;
}
