import { describe, it, expect } from 'vitest';
import { bisect } from '../../src/engine/bisect';

describe('bisect', () => {
  it('4 커밋 중 c2 범인 → c2 반환 (≤3회 빌드)', async () => {
    const culprit = 'c2';
    const candidates = ['c1', 'c2', 'c3', 'c4'];
    const isBad = async (sha: string) =>
      candidates.indexOf(sha) >= candidates.indexOf(culprit);
    const result = await bisect(candidates, isBad);
    expect(result.culprit).toBe(culprit);
    expect(result.steps.length).toBeLessThanOrEqual(3);
  });

  it('priorities=1순위 hit 시 즉시 결정 (단축 검증)', async () => {
    const culprit = 'c4';
    const candidates = ['c1', 'c2', 'c3', 'c4'];
    const builds: string[] = [];
    const isBad = async (sha: string) => {
      builds.push(sha);
      return candidates.indexOf(sha) >= candidates.indexOf(culprit);
    };
    const result = await bisect(candidates, isBad, { priorities: ['c4'] });
    expect(result.culprit).toBe('c4');
    expect(builds[0]).toBe('c4');
  });

  it('priorities hit 실패 → 정상 이진탐색으로 진입', async () => {
    const culprit = 'c2';
    const candidates = ['c1', 'c2', 'c3', 'c4'];
    const builds: string[] = [];
    const isBad = async (sha: string) => {
      builds.push(sha);
      return candidates.indexOf(sha) >= candidates.indexOf(culprit);
    };
    const result = await bisect(candidates, isBad, { priorities: ['c4'] });
    expect(result.culprit).toBe('c2');
    expect(builds[0]).toBe('c4');
    expect(builds.length).toBeGreaterThan(1);
  });
});
