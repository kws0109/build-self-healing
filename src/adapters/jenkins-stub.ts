import type { CIProvider } from './ci.js';
import type { BuildId, BuildStatus, BuildEvent } from '../types.js';

// Jenkins 어댑터 — 인터페이스 지정만. 실제 구현 약 6h 견적 (Remote API).
export class JenkinsCIProvider implements CIProvider {
  constructor(_baseUrl: string, _apiToken: string) {}
  async triggerBuild(_commit: string): Promise<BuildId> {
    throw new Error('JenkinsCIProvider: 미구현. POST /job/$NAME/buildWithParameters 매핑 필요.');
  }
  async getBuildStatus(_id: BuildId): Promise<BuildStatus> {
    throw new Error('JenkinsCIProvider: 미구현. GET /job/$NAME/$BUILD/api/json 매핑 필요.');
  }
  async getBuildLog(_id: BuildId): Promise<string> {
    throw new Error('JenkinsCIProvider: 미구현. GET /job/$NAME/$BUILD/consoleText 매핑 필요.');
  }
  onWebhook(_handler: (event: BuildEvent) => void): void {
    throw new Error('JenkinsCIProvider: 미구현. Notification plugin 연동 필요.');
  }
}
