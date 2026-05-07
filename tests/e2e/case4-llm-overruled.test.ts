import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { inferCauses } from '../../src/llm/cause-inferer';
import { bisect } from '../../src/engine/bisect';

describe('Case 4: LLM 추측 c3, 실제 범인 c2 → bisect로 결정론 수렴', () => {
  it('priorities=c3 hit 실패 → 정상 이진탐색이 c2 식별', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify([
      { sha: 'c3', likelihood: 0.7, reason: 'LLM 추측 (틀림)' },
      { sha: 'c2', likelihood: 0.4, reason: '' },
    ]));
    const causes = await inferCauses(fake, {
      logTail: 'render returned null',
      diffs: [{ sha: 'c2', diff: '...' }, { sha: 'c3', diff: '...' }],
    });
    expect(causes[0].sha).toBe('c3');

    const culprit = 'c2';
    const candidates = ['c1', 'c2', 'c3', 'c4'];
    const isBad = async (sha: string) =>
      candidates.indexOf(sha) >= candidates.indexOf(culprit);
    const result = await bisect(candidates, isBad, { priorities: causes.map(c => c.sha) });
    expect(result.culprit).toBe(culprit);
    expect(result.steps[0].sha).toBe('c3');
  });
});
