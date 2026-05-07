import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitOrThrow } from '../../src/util/git-shell';
import { GitVCSProvider } from '../../src/adapters/vcs';

describe('GitVCSProvider', () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'bshs-vcs-'));
    gitOrThrow(repoDir, ['init', '-b', 'main']);
    gitOrThrow(repoDir, ['config', 'user.email', 't@t.com']);
    gitOrThrow(repoDir, ['config', 'user.name', 'T']);
    gitOrThrow(repoDir, ['config', 'commit.gpgsign', 'false']);
    writeFileSync(join(repoDir, 'a.txt'), 'A');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'c1']);
    writeFileSync(join(repoDir, 'b.txt'), 'B');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'c2']);
    writeFileSync(join(repoDir, 'c.txt'), 'C');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'c3']);
  });

  afterEach(() => rmSync(repoDir, { recursive: true, force: true }));

  it('listCommitsBetween: from(exclusive)..to(inclusive) 범위 커밋을 시간순 반환', async () => {
    const provider = new GitVCSProvider(repoDir);
    const all = gitOrThrow(repoDir, ['log', '--format=%H']).trim().split('\n');
    const [head, mid, base] = all;
    const commits = await provider.listCommitsBetween(base, head);
    expect(commits.map(c => c.sha)).toEqual([mid, head]);
    expect(commits[0].message).toBe('c2');
    expect(commits[0].changedFiles).toContain('b.txt');
  });

  it('getCommitDiff: 해당 커밋의 unified diff 반환', async () => {
    const provider = new GitVCSProvider(repoDir);
    const head = gitOrThrow(repoDir, ['rev-parse', 'HEAD']).trim();
    const diff = await provider.getCommitDiff(head);
    expect(diff).toContain('c.txt');
    expect(diff).toContain('+C');
  });

  it('isPathProtected: glob 패턴 매치되면 true', () => {
    const provider = new GitVCSProvider(repoDir);
    const rules = { alwaysHumanApproval: ['main/**', 'infra/**'], autoRevertAllowed: ['src/**'] };
    expect(provider.isPathProtected('infra/db.ts', rules)).toBe(true);
    expect(provider.isPathProtected('src/foo.ts', rules)).toBe(false);
  });

  it('createRevertPR: 새 브랜치 생성 + revert 커밋', async () => {
    const provider = new GitVCSProvider(repoDir);
    const head = gitOrThrow(repoDir, ['rev-parse', 'HEAD']).trim();
    const pr = await provider.createRevertPR(head, {
      title: 'Revert', body: 'auto', branch: 'auto/revert-c3',
    });
    expect(pr.branch).toBe('auto/revert-c3');
    expect(pr.url).toContain('local-revert://');
    const branches = gitOrThrow(repoDir, ['branch', '--list', 'auto/revert-c3']).trim();
    expect(branches).toContain('auto/revert-c3');
    const last = gitOrThrow(repoDir, ['log', '-1', '--format=%s']).trim();
    expect(last.toLowerCase()).toContain('revert');
  });
});
