/// <reference lib="webworker" />
import { verifyDesign, type VerifyResult } from "hardware-core";

export interface HardwareWorkerRequest {
  requestId: number;
  missionKey: string;
  code: string;
  completedKeys: string[];
  userBestNands: Record<string, number>;
  userBestCodes: Record<string, string>;
}

export interface HardwareWorkerResponse {
  requestId: number;
  result?: VerifyResult;
  error?: string;
}

self.onmessage = (event: MessageEvent<HardwareWorkerRequest>) => {
  const { requestId, missionKey, code, completedKeys, userBestNands, userBestCodes } = event.data;
  try {
    const result = verifyDesign(missionKey, code, {
      completedKeys,
      userBestNands,
      userBestCodes,
    });
    const payload: HardwareWorkerResponse = { requestId, result };
    self.postMessage(payload);
  } catch (err) {
    const payload: HardwareWorkerResponse = {
      requestId,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(payload);
  }
};
