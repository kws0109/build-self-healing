import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { inferCauses } from '../../src/llm/cause-inferer';

describe('inferCauses', () => {
  it('likelihood 내림차순 반환', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify([
      { sha: 'c4', likelihood: 0.7, reason: 'div 추가' },
      { sha: 'c2', likelihood: 0.5, reason: 'render null' },
    ]));
    const r = await inferCauses(fake, {
      logTail: 'render returned null',
      diffs: [{ sha: 'c2', diff: '...' }, { sha: 'c4', diff: '...' }],
    });
    expect(r[0].sha).toBe('c4');
    expect(r[0].likelihood).toBeGreaterThan(r[1].likelihood);
  });

  it('겸손 톤 가이드가 systemPrompt에 포함 (D-009)', async () => {
    let captured = '';
    const fake = new FakeLLMClient(req => {
      captured = req.systemPrompt;
      return JSON.stringify([{ sha: 'c1', likelihood: 0.4, reason: '추측' }]);
    });
    await inferCauses(fake, { logTail: '...', diffs: [{ sha: 'c1', diff: '...' }] });
    expect(captured).toContain('확신이 없으면 0.5 이하');
  });
});
