import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitOrThrow } from '../../src/util/git-shell';
import { GitVCSProvider } from '../../src/adapters/vcs';
import { MockCIProvider } from '../../src/adapters/mock-ci';
import { bisect } from '../../src/engine/bisect';

describe('Case 2: 4 CL 중 c2 범인 — bisect 식별', () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'bshs-case2-'));
    gitOrThrow(repoDir, ['init', '-b', 'main']);
    gitOrThrow(repoDir, ['config', 'user.email', 't@t.com']);
    gitOrThrow(repoDir, ['config', 'user.name', 'T']);
    gitOrThrow(repoDir, ['config', 'commit.gpgsign', 'false']);

    writeFileSync(join(repoDir, 'a.ts'), 'export const a = 1;\n');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'baseline']);
    for (const [c, body] of [
      ['c1', 'export const a = 1;\nexport const b = 2;\n'],
      ['c2', 'export const a = -1;\nexport const b = 2;\n'],
      ['c3', 'export const a = -1;\nexport const b = 2;\nexport const c = 3;\n'],
      ['c4', 'export const a = -1;\nexport const b = 2;\nexport const c = 3;\nexport const d = 4;\n'],
    ]) {
      writeFileSync(join(repoDir, 'a.ts'), body);
      gitOrThrow(repoDir, ['add', '.']);
      gitOrThrow(repoDir, ['commit', '-m', c]);
    }
  });

  afterEach(() => rmSync(repoDir, { recursive: true, force: true }));

  it('범인 c2 식별 (≤3회 빌드)', async () => {
    const vcs = new GitVCSProvider(repoDir);
    const headSha = gitOrThrow(repoDir, ['rev-parse', 'HEAD']).trim();
    const baseSha = gitOrThrow(repoDir, ['rev-parse', 'HEAD~4']).trim();
    const commits = await vcs.listCommitsBetween(baseSha, headSha);
    expect(commits).toHaveLength(4);

    const culpritSha = commits.find(c => c.message.startsWith('c2'))!.sha;
    const culpritIdx = commits.findIndex(c => c.sha === culpritSha);
    const failMap: Record<string, { failGate: 'compile'; logTail: string }> = {};
    commits.forEach((c, i) => {
      if (i >= culpritIdx) failMap[c.sha] = { failGate: 'compile', logTail: 'TS error' };
    });
    const ci = new MockCIProvider(failMap);

    const result = await bisect(
      commits.map(c => c.sha),
      async sha => {
        const id = await ci.triggerBuild(sha);
        await ci.runToCompletion(id);
        return (await ci.getBuildStatus(id)).state === 'failed';
      },
    );
    expect(result.culprit).toBe(culpritSha);
    expect(result.steps.length).toBeLessThanOrEqual(3);
  });
});
