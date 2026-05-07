import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { classifyFailure } from '../../src/llm/classifier';
import { decide } from '../../src/engine/decision';
import { StdoutSlackSink } from '../../src/slack/notifier';
import { composeNotification } from '../../src/llm/notifier';

describe('Case 5: 빌드 성공·부팅 실패 → smoke_test → 사람 승인', () => {
  it('boot 로그 → smoke_test 분류 → request_approval → Slack', async () => {
    const classifyFake = new FakeLLMClient(() => JSON.stringify({
      type: 'smoke_test', confidence: 0.88, reason: 'sprite missing-asset.png 로드 실패',
    }));
    const cls = await classifyFailure(classifyFake, {
      gate: 'boot',
      logTail: 'AssetLoadError: missing-asset.png not found at path Content/character.json#sprite',
    });
    expect(cls.type).toBe('smoke_test');

    const decision = decide({
      classification: cls,
      candidates: [{ sha: 'c1', likelihood: 0.9, reason: '', changedFiles: ['Content/character.json'] }],
      rules: { alwaysHumanApproval: ['main/**'], autoRevertAllowed: ['Content/**'] },
    });
    expect(decision.action).toBe('request_approval');

    // LLM #3 메시지 작성 (D-010 톤 — 해시태그 + 1줄 헤더)
    const noteFake = new FakeLLMClient(() =>
      `[Build Self-Healing] #approval-needed\nbuild_id b9 / boot 게이트 실패 (88%)\n→ 사람 승인 요청\n대상 커밋: 'character.json sprite 변경'\n링크: —`,
    );
    const msg = await composeNotification(noteFake, {
      decision, classification: cls, gate: 'boot', buildId: 'b9',
      commitMessage: 'character.json sprite 변경',
    });
    expect(msg).toContain('#approval-needed');
    expect(msg).toContain('boot 게이트');

    // Slack 발송 + 승인 콜백 시뮬레이션
    const sink = new StdoutSlackSink();
    const approvals: string[] = [];
    sink.onApprove(v => approvals.push(v));
    await sink.send({ text: msg, approveValue: 'c1' });
    sink.triggerApproval('c1');
    expect(approvals).toEqual(['c1']);
  });
});
