import simpleGit, { SimpleGit } from 'simple-git';
import type { Commit, PRMeta, PRInfo, ProtectionRules } from '../types.js';

export interface VCSProvider {
  listCommitsBetween(from: string, to: string): Promise<Commit[]>;
  getCommitDiff(sha: string): Promise<string>;
  createRevertPR(sha: string, opts: PRMeta): Promise<PRInfo>;
  isPathProtected(path: string, rules: ProtectionRules): boolean;
}

export class GitVCSProvider implements VCSProvider {
  private git: SimpleGit;
  constructor(private readonly repoPath: string) {
    this.git = simpleGit(repoPath);
  }

  async listCommitsBetween(from: string, to: string): Promise<Commit[]> {
    const log = await this.git.log({ from, to });
    const out: Commit[] = [];
    for (const e of log.all) {
      const show = await this.git.show(['--name-only', '--format=', e.hash]);
      const files = show.split('\n').map(s => s.trim()).filter(Boolean);
      out.push({
        sha: e.hash,
        author: e.author_email,
        message: e.message,
        changedFiles: files,
        timestamp: e.date,
      });
    }
    return out.reverse();
  }

  async getCommitDiff(sha: string): Promise<string> {
    return this.git.show([sha]);
  }

  async createRevertPR(_sha: string, _opts: PRMeta): Promise<PRInfo> {
    throw new Error('createRevertPR: GitHub Actions 통합은 Day 2 Task 2.4에서 구현');
  }

  isPathProtected(path: string, rules: ProtectionRules): boolean {
    return rules.alwaysHumanApproval.some(pattern => globMatch(pattern, path));
  }
}

function globMatch(pattern: string, path: string): boolean {
  const re = new RegExp(
    '^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*') + '$'
  );
  return re.test(path);
}
