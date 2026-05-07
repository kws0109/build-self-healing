import type { BuildId, BuildStatus, BuildEvent } from '../types.js';

export interface CIProvider {
  triggerBuild(commit: string): Promise<BuildId>;
  getBuildStatus(id: BuildId): Promise<BuildStatus>;
  getBuildLog(id: BuildId): Promise<string>;
  onWebhook(handler: (event: BuildEvent) => void): void;
}
