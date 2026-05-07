import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { classifyFailure } from '../../src/llm/classifier';
import { decide } from '../../src/engine/decision';

describe('Case 3: flaky 분류 → retry, revert 안 함', () => {
  it('flaky + confidence 0.85 → retry', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify({
      type: 'flaky', confidence: 0.85, reason: 'connection reset',
    }));
    const cls = await classifyFailure(fake, { gate: 'compile', logTail: 'connection reset by peer' });
    const r = decide({
      classification: cls,
      candidates: [],
      rules: { alwaysHumanApproval: [], autoRevertAllowed: [] },
    });
    expect(r.action).toBe('retry');
  });
});
