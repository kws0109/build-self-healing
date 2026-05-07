import type { LLMClient } from './client.js';
import type { CauseCandidate, CommitDiff } from '../types.js';

// likelihood 톤은 김우성 결정 — 겸손 톤 (D-009 참고).
// LLM이 자신 없을 땐 0.5 이하를 쓰도록 명시적으로 유도.
// 시스템 전반의 0.5 임계값 (Decision Engine, Classifier) 과 보정 일관.
const SYSTEM_PROMPT = `당신은 게임 빌드 실패 원인 추론기입니다.
입력: 실패 로그 꼬리 + 후보 커밋들의 diff.
출력: 각 커밋의 likelihood (0~1), 이유 1-2문장. likelihood 내림차순으로 정렬.

likelihood는 본인의 확신을 손대지 않고 표현하세요.
단 확신이 없으면 0.5 이하로, 추측이면 0.6 이하를 유지하세요.
외관에 대한 관습·패턴 추론은 권장하지 않습니다 — 이후 bisect 단계에서
결정론적으로 결정될 수 있으므로, 부정확한 확신은 속도를 느리게 만듭니다.

응답은 JSON 배열만: [{"sha": "...", "likelihood": 0~1, "reason": "..."}, ...]`;

export async function inferCauses(
  client: LLMClient,
  input: { logTail: string; diffs: CommitDiff[] },
): Promise<CauseCandidate[]> {
  const diffsBlock = input.diffs.map(d => `[${d.sha}]\n${d.diff}`).join('\n\n---\n\n');
  const res = await client.call({
    tier: 'reason',
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: `<failure_log>\n${input.logTail}\n</failure_log>\n\n<candidate_diffs>\n${diffsBlock}\n</candidate_diffs>`,
    maxTokens: 1024,
  });
  return parseArray(res.text);
}

function parseArray(text: string): CauseCandidate[] {
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) throw new Error(`inferCauses: JSON array not found in response: ${text}`);
  const arr = JSON.parse(match[0]);
  return arr
    .map((o: { sha: unknown; likelihood: unknown; reason?: unknown }) => ({
      sha: String(o.sha),
      likelihood: Number(o.likelihood),
      reason: String(o.reason ?? ''),
    }))
    .sort((a: CauseCandidate, b: CauseCandidate) => b.likelihood - a.likelihood);
}
