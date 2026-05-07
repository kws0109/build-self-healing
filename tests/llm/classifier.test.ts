import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { classifyFailure } from '../../src/llm/classifier';

describe('classifyFailure', () => {
  it('JSON 응답을 파싱', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify({
      type: 'compile', confidence: 0.92, reason: 'TS1109 syntax error',
    }));
    const r = await classifyFailure(fake, {
      gate: 'compile',
      logTail: 'src.ts(1,21): error TS1109: Expression expected.',
    });
    expect(r.type).toBe('compile');
    expect(r.confidence).toBeCloseTo(0.92);
  });

  it('boot 게이트 입력 시 systemPrompt에 게이트 정보 + 도메인 예시 포함', async () => {
    let captured = '';
    const fake = new FakeLLMClient(req => {
      captured = req.systemPrompt;
      return JSON.stringify({ type: 'smoke_test', confidence: 0.85, reason: 'sprite load fail' });
    });
    const r = await classifyFailure(fake, {
      gate: 'boot',
      logTail: 'LoadObject failed sprite=missing-asset.png',
    });
    expect(r.type).toBe('smoke_test');
    expect(captured).toContain('boot');
    // 도메인 예시 포함 검증 (D-008 결정)
    expect(captured).toContain('PrimaryAssetId invalid');
    expect(captured).toContain('LoadObject failed sprite');
  });

  it('confidence < 0.5 그대로 통과 (자동 동작 차단은 호출측 책임)', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify({
      type: 'env', confidence: 0.3, reason: 'unsure',
    }));
    const r = await classifyFailure(fake, { gate: 'compile', logTail: '...' });
    expect(r.confidence).toBe(0.3);
  });
});
