export interface LocalMissionState {
  missionKey: string;
  savedCode: string;
  updatedAt: number;
  completed: boolean;
  bestNand: number | null;
  bestCode: string | null;
}

const STORAGE_KEY = "etloj_hardware_lab_v5";

export function loadLocalHardwareState(): Record<string, LocalMissionState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, LocalMissionState>;
  } catch {
    return {};
  }
}

export function saveLocalHardwareState(state: Record<string, LocalMissionState>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function clearLocalHardwareState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function upsertLocalDraft(
  state: Record<string, LocalMissionState>,
  missionKey: string,
  code: string,
): Record<string, LocalMissionState> {
  const prev = state[missionKey];
  const next: Record<string, LocalMissionState> = {
    ...state,
    [missionKey]: {
      missionKey,
      savedCode: code,
      updatedAt: Date.now(),
      completed: prev?.completed ?? false,
      bestNand: prev?.bestNand ?? null,
      bestCode: prev?.bestCode ?? null,
    },
  };
  saveLocalHardwareState(next);
  return next;
}

export function recordLocalPass(
  state: Record<string, LocalMissionState>,
  missionKey: string,
  code: string,
  nandCount: number | null,
): Record<string, LocalMissionState> {
  const prev = state[missionKey];
  const shouldUpdateBest =
    typeof nandCount === "number" &&
    (prev?.bestNand === null || prev?.bestNand === undefined || nandCount < prev.bestNand);

  const next: Record<string, LocalMissionState> = {
    ...state,
    [missionKey]: {
      missionKey,
      savedCode: code,
      updatedAt: Date.now(),
      completed: true,
      bestNand: shouldUpdateBest ? nandCount : (prev?.bestNand ?? nandCount ?? null),
      bestCode: shouldUpdateBest || !prev?.bestCode ? code : prev.bestCode,
    },
  };
  saveLocalHardwareState(next);
  return next;
}
