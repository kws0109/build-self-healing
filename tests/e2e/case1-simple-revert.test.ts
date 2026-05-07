import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitOrThrow } from '../../src/util/git-shell';
import { GitVCSProvider } from '../../src/adapters/vcs';
import { MockCIProvider } from '../../src/adapters/mock-ci';
import { Detector, FailureEvent } from '../../src/engine/detector';

describe('Case 1: 컴파일 실패(단일 CL) → 자동 revert', () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'bshs-case1-'));
    gitOrThrow(repoDir, ['init', '-b', 'main']);
    gitOrThrow(repoDir, ['config', 'user.email', 't@t.com']);
    gitOrThrow(repoDir, ['config', 'user.name', 'T']);
    gitOrThrow(repoDir, ['config', 'commit.gpgsign', 'false']);
    writeFileSync(join(repoDir, 'src.ts'), 'export const ok = () => true;\n');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'baseline']);
    writeFileSync(join(repoDir, 'src.ts'), 'export const ok = () =>; // syntax\n');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'case1: bad commit']);
  });

  afterEach(() => rmSync(repoDir, { recursive: true, force: true }));

  it('실패 감지 → 단일 CL 식별 → revert 브랜치 생성', async () => {
    const headSha = gitOrThrow(repoDir, ['rev-parse', 'HEAD']).trim();
    const baseSha = gitOrThrow(repoDir, ['rev-parse', 'HEAD~1']).trim();

    const vcs = new GitVCSProvider(repoDir);
    const ci = new MockCIProvider({ [headSha]: { failGate: 'compile', logTail: 'error TS1109' } });
    const detector = new Detector(ci);

    let caught: FailureEvent | null = null;
    detector.onFailure(e => { caught = e; });

    const buildId = await ci.triggerBuild(headSha);
    await ci.runToCompletion(buildId);

    expect(caught).not.toBeNull();
    expect(caught!.gate).toBe('compile');

    const commits = await vcs.listCommitsBetween(baseSha, headSha);
    expect(commits).toHaveLength(1);
    const target = commits[0].sha;
    const pr = await vcs.createRevertPR(target, {
      title: `Auto-revert ${target.slice(0, 7)}`,
      body: 'compile failure',
      branch: `auto/revert-${target.slice(0, 7)}`,
    });
    expect(pr.branch).toContain('auto/revert-');
  });
});
