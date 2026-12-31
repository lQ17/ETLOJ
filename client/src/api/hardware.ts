import client from "./client";
import type { VerifyResult } from "hardware-core";

export interface HardwareProgressItemDto {
  missionKey: string;
  completed: boolean;
  bestNand: number | null;
  savedCode: string | null;
  bestCode: string | null;
  updatedAt: string;
}

export interface HardwareProgressResponse {
  completedKeys: string[];
  items: HardwareProgressItemDto[];
  verifiedPassed?: string[];
}

export interface HardwareSubmissionResponse {
  submissionId: number;
  passed: boolean;
  nandCount: number | null;
  newBest: boolean;
  result: VerifyResult;
  progress: HardwareProgressResponse;
}

export const hardwareApi = {
  getMissions(): Promise<Record<string, unknown>> {
    return client.get("/hardware/missions");
  },
  getMission(key: string): Promise<Record<string, unknown>> {
    return client.get(`/hardware/missions/${encodeURIComponent(key)}`);
  },
  getProgress(): Promise<HardwareProgressResponse> {
    return client.get("/hardware/progress");
  },
  saveDraft(key: string, savedCode: string): Promise<{ missionKey: string; savedAt: string }> {
    return client.put(`/hardware/progress/${encodeURIComponent(key)}`, { savedCode });
  },
  syncProgress(
    items: Array<{
      missionKey: string;
      savedCode?: string;
      updatedAt?: number;
      claimedCompleted?: boolean;
      candidateCode?: string;
    }>,
  ): Promise<HardwareProgressResponse> {
    return client.post("/hardware/progress/sync", { items });
  },
  submit(missionKey: string, code: string): Promise<HardwareSubmissionResponse> {
    return client.post("/hardware/submissions", { missionKey, code });
  },
};
