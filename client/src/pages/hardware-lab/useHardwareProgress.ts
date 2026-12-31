import { useCallback, useEffect, useMemo, useState } from "react";
import { Message, Modal } from "@arco-design/web-react";
import { computeProgression, getMissionByKey } from "hardware-core";
import { useAuthStore } from "../../stores/auth";
import { hardwareApi, type HardwareProgressResponse } from "../../api/hardware";
import {
  clearLocalHardwareState,
  loadLocalHardwareState,
  recordLocalPass,
  upsertLocalDraft,
  type LocalMissionState,
} from "./storage";

// Module-level session caches keep logged-in cloud state strictly in memory
// (never persisted to anonymous localStorage, avoiding cross-account leakage
// on shared lab computers).
let cachedServerProgress: { userId: number; payload: HardwareProgressResponse } | null = null;
let promptedSessionToken: string | null = null;
let syncConfirmOpen = false;

export function defaultMissionCode(missionKey: string): string {
  return getMissionByKey(missionKey)?.templateCode ?? "";
}

function deriveServerMaps(payload: HardwareProgressResponse) {
  const nands: Record<string, number> = {};
  const codes: Record<string, string> = {};
  const drafts: Record<string, string> = {};
  for (const item of payload.items) {
    if (item.completed && typeof item.bestNand === "number") {
      nands[item.missionKey] = item.bestNand;
    }
    if (item.completed && item.bestCode) {
      codes[item.missionKey] = item.bestCode;
    }
    if (typeof item.savedCode === "string") {
      drafts[item.missionKey] = item.savedCode;
    }
  }
  return {
    completedKeys: payload.completedKeys,
    nands,
    codes,
    drafts,
  };
}

export function useHardwareProgress() {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const [localState, setLocalState] = useState<Record<string, LocalMissionState>>(() =>
    loadLocalHardwareState(),
  );

  const initialCached =
    user && cachedServerProgress?.userId === user.id
      ? deriveServerMaps(cachedServerProgress.payload)
      : null;

  const [serverCompletedKeys, setServerCompletedKeys] = useState<string[]>(
    () => initialCached?.completedKeys ?? [],
  );
  const [serverBestNands, setServerBestNands] = useState<Record<string, number>>(
    () => initialCached?.nands ?? {},
  );
  const [serverBestCodes, setServerBestCodes] = useState<Record<string, string>>(
    () => initialCached?.codes ?? {},
  );
  const [serverDrafts, setServerDrafts] = useState<Record<string, string>>(
    () => initialCached?.drafts ?? {},
  );
  const [syncing, setSyncing] = useState(false);

  const applyServerProgressSnapshot = useCallback(
    (progressPayload: HardwareProgressResponse, targetUserId?: number) => {
      const uid = targetUserId ?? useAuthStore.getState().user?.id;
      if (typeof uid === "number") {
        cachedServerProgress = { userId: uid, payload: progressPayload };
      }
      const maps = deriveServerMaps(progressPayload);
      setServerCompletedKeys(maps.completedKeys);
      setServerBestNands(maps.nands);
      setServerBestCodes(maps.codes);
      setServerDrafts(maps.drafts);
    },
    [],
  );

  // Logged-in users pull cloud progress directly without re-running sync on every mount.
  // If anonymous localStorage records exist, prompt once per login session (token)
  // before syncing and clearing them to prevent cross-account leakage on shared computers.
  useEffect(() => {
    if (!user || !token) {
      cachedServerProgress = null;
      promptedSessionToken = null;
      setServerCompletedKeys([]);
      setServerBestNands({});
      setServerBestCodes({});
      setServerDrafts({});
      return;
    }

    let cancelled = false;
    setSyncing(true);
    hardwareApi
      .getProgress()
      .then((res) => {
        if (!cancelled) applyServerProgressSnapshot(res, user.id);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSyncing(false);
      });

    const currentLocal = loadLocalHardwareState();
    const itemsToSync = Object.values(currentLocal)
      .filter((s) => (typeof s.savedCode === "string" && s.savedCode.trim().length > 0) || s.completed)
      .map((s) => ({
        missionKey: s.missionKey,
        savedCode: s.savedCode,
        updatedAt: s.updatedAt,
        claimedCompleted: s.completed,
        candidateCode: s.bestCode ?? s.savedCode,
      }));

    if (itemsToSync.length > 0 && promptedSessionToken !== token && !syncConfirmOpen) {
      promptedSessionToken = token;
      syncConfirmOpen = true;
      const passedCount = itemsToSync.filter((i) => i.claimedCompleted).length;
      const summary =
        passedCount > 0
          ? `检测到本机保存了 ${itemsToSync.length} 项未登录实验记录（其中 ${passedCount} 项已通过本地仿真）。`
          : `检测到本机保存了 ${itemsToSync.length} 项未登录实验草稿。`;

      Modal.confirm({
        title: "检测到本地未登录实验记录",
        content: `${summary}是否将这些记录同步至当前账号「${user.username}」？同步完成后将自动清除本机匿名记录，避免机房等公用电脑上的其他用户误同步。`,
        okText: "同步并清除本地记录",
        cancelText: "暂不同步",
        onOk: async () => {
          setSyncing(true);
          try {
            const res = await hardwareApi.syncProgress(itemsToSync);
            clearLocalHardwareState();
            setLocalState({});
            applyServerProgressSnapshot(res, user.id);
            const verifiedCount = res.verifiedPassed?.length ?? 0;
            if (verifiedCount > 0) {
              Message.success(`已同步至账号并清除本地记录（服务端验证通过 ${verifiedCount} 项新实验）`);
            } else {
              Message.success("已同步至账号并清除本地匿名记录");
            }
          } catch {
            promptedSessionToken = null;
            Message.error("同步本地记录失败，本地记录已保留，请稍后重试");
          } finally {
            setSyncing(false);
            syncConfirmOpen = false;
          }
        },
        onCancel: () => {
          syncConfirmOpen = false;
        },
      });
    }

    return () => {
      cancelled = true;
    };
  }, [user, token, applyServerProgressSnapshot]);

  const effectiveCompletedKeys = useMemo(() => {
    if (user) return serverCompletedKeys;
    return Object.values(localState)
      .filter((s) => s.completed)
      .map((s) => s.missionKey);
  }, [user, serverCompletedKeys, localState]);

  const effectiveBestNands = useMemo(() => {
    if (user) return serverBestNands;
    const map: Record<string, number> = {};
    for (const s of Object.values(localState)) {
      if (s.completed && typeof s.bestNand === "number") map[s.missionKey] = s.bestNand;
    }
    return map;
  }, [user, serverBestNands, localState]);

  const effectiveBestCodes = useMemo(() => {
    if (user) return serverBestCodes;
    const map: Record<string, string> = {};
    for (const s of Object.values(localState)) {
      if (s.completed && s.bestCode) map[s.missionKey] = s.bestCode;
    }
    return map;
  }, [user, serverBestCodes, localState]);

  const progression = useMemo(
    () => computeProgression(effectiveCompletedKeys, effectiveBestNands),
    [effectiveCompletedKeys, effectiveBestNands],
  );

  const updateLocalDraft = useCallback(
    (missionKey: string, code: string) => {
      if (user) {
        setServerDrafts((prev) => ({ ...prev, [missionKey]: code }));
        if (cachedServerProgress && cachedServerProgress.userId === user.id) {
          const items = cachedServerProgress.payload.items;
          const idx = items.findIndex((item) => item.missionKey === missionKey);
          const nowIso = new Date().toISOString();
          if (idx >= 0) {
            const nextItems = items.slice();
            nextItems[idx] = { ...items[idx], savedCode: code, updatedAt: nowIso };
            cachedServerProgress = {
              userId: user.id,
              payload: { ...cachedServerProgress.payload, items: nextItems },
            };
          } else {
            cachedServerProgress = {
              userId: user.id,
              payload: {
                ...cachedServerProgress.payload,
                items: [
                  ...items,
                  {
                    missionKey,
                    completed: false,
                    bestNand: null,
                    savedCode: code,
                    bestCode: null,
                    updatedAt: nowIso,
                  },
                ],
              },
            };
          }
        }
        return;
      }
      setLocalState((prev) => upsertLocalDraft(prev, missionKey, code));
    },
    [user],
  );

  const recordLocalPassState = useCallback(
    (missionKey: string, code: string, nandCount: number | null) => {
      if (user) return;
      setLocalState((prev) => recordLocalPass(prev, missionKey, code, nandCount));
    },
    [user],
  );

  return {
    user,
    syncing,
    localState,
    serverDrafts,
    progression,
    effectiveCompletedKeys,
    effectiveBestNands,
    effectiveBestCodes,
    applyServerProgressSnapshot,
    updateLocalDraft,
    recordLocalPassState,
  };
}
