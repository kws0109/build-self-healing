import type { LLMClient } from './client.js';
import type { DecisionResult, ClassificationResult } from '../types.js';

// Slack 알림 톤은 김우성 결정 — 1줄 헤더 + 해시태그 (D-010 참고).
// 빌드 매니저가 5초 안에 상황 파악할 수 있는 고정 구조.
const SYSTEM_PROMPT = `당신은 게임 빌드 매니저용 슬랙 메시지 작성기입니다.
한국어. 새벽 3시에 알림 받는 빌드 매니저가 5초 안에 상황 파악할 수 있어야 함.

포맷 (정확히 이 구조, 줄바꿈은 \\n):
[Build Self-Healing] #<상태태그>
build_id <id> / <게이트> 게이트 실패 (<신뢰도>%)
→ <행동 요약 한 문장>
대상 커밋: '<커밋 메시지 한 줄>'
링크: <url 또는 "—">

상태태그:
- #auto-revert: 자동 revert 진행됨
- #approval-needed: 사람 승인 필요
- #flaky-retry: 재실행 처리
- #info: 환경 문제 등 행동 없음

규칙: 과장된 수식어 금지. mrkdwn 굵은체(*) 금지. 절대 5줄 초과 금지.`;

function pickStatusTag(action: DecisionResult['action']): string {
  switch (action) {
    case 'auto_revert': return '#auto-revert';
    case 'request_approval': return '#approval-needed';
    case 'retry': return '#flaky-retry';
    case 'ignore': return '#info';
  }
}

export async function composeNotification(
  client: LLMClient,
  ctx: {
    decision: DecisionResult;
    classification: ClassificationResult;
    gate: string;
    buildId?: string;
    commitMessage?: string;
    link?: string;
  },
): Promise<string> {
  const tag = pickStatusTag(ctx.decision.action);
  const res = await client.call({
    tier: 'reason',
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: [
      `상태태그: ${tag}`,
      `build_id: ${ctx.buildId ?? '-'}`,
      `게이트: ${ctx.gate}`,
      `분류: ${JSON.stringify(ctx.classification)}`,
      `결정: ${JSON.stringify(ctx.decision)}`,
      `대상 커밋 메시지: ${ctx.commitMessage ?? '-'}`,
      `링크: ${ctx.link ?? '—'}`,
    ].join('\n'),
    maxTokens: 300,
  });
  return res.text.trim();
}
