import type { VCSProvider } from './vcs.js';
import type { Commit, PRMeta, PRInfo, ProtectionRules } from '../types.js';

// Perforce 어댑터 — 인터페이스 지정만. 실제 구현 약 8h 견적 (p4 CLI 또는 P4Java).
// 다회사 이식성을 위한 확장 포인트 명시 목적.
export class PerforceVCSProvider implements VCSProvider {
  constructor(_serverUri: string, _workspace: string) {}
  async listCommitsBetween(_from: string, _to: string): Promise<Commit[]> {
    throw new Error('PerforceVCSProvider: 미구현. p4 changes -e $from,$to 매핑 필요.');
  }
  async getCommitDiff(_sha: string): Promise<string> {
    throw new Error('PerforceVCSProvider: 미구현. p4 describe $cl 매핑 필요.');
  }
  async createRevertPR(_sha: string, _opts: PRMeta): Promise<PRInfo> {
    throw new Error('PerforceVCSProvider: 미구현.');
  }
  isPathProtected(_path: string, _rules: ProtectionRules): boolean {
    throw new Error('PerforceVCSProvider: 미구현.');
  }
}
