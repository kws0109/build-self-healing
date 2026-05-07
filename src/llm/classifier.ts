import type { LLMClient } from './client.js';
import type { ClassificationResult, BuildGate } from '../types.js';

// 도메인 예시 2개는 김우성 (펄어비스 7년) 결정 — D-008 참고.
// few-shot 예시는 system 프롬프트에 둬서 prompt cache에 포함시킨다.
const SYSTEM_PROMPT = `당신은 게임 빌드 실패 로그 분류기입니다.
빌드는 4개 게이트로 구성됩니다: compile → cook → boot → smoke.
입력으로 게이트와 로그 꼬리(200줄 이내)를 받아 다음 카테고리 중 하나로 분류하세요:

- compile: 컴파일러 오류 (TS, MSVC, gcc 등)
- test: 단위/통합 테스트 실패
- flaky: 재실행으로 통과 가능 (네트워크·타임아웃 관련이 다수)
- env: 환경 문제 (디스크, 권한, 외부 서비스)
- asset: 에셋 임포트 실패 (cook 게이트)
- shader: 셰이더 컴파일 실패 (cook 게이트)
- editor_crash: 에디터 크래시 (cook 게이트)
- smoke_test: 부팅 실패 또는 스모크 테스트 실패 (boot/smoke 게이트)

도메인 예시:
예시 1) cook 게이트 + 'PrimaryAssetId invalid' 로그
  → type=editor_crash. 경험상 쿡 단계의 이 로그는 에디터 크래시로 이어지는 일이 몇 있음.
예시 2) boot 게이트 + 'LoadObject failed sprite=...' 로그
  → type=smoke_test. 코드 이상 없이 에셋 참조만 깨진 전형적 boot 실패.

응답은 JSON 한 줄: {"type": "...", "confidence": 0~1, "reason": "1-2문장"}.`;

export async function classifyFailure(
  client: LLMClient,
  input: { gate: BuildGate; logTail: string },
): Promise<ClassificationResult> {
  const res = await client.call({
    tier: 'classify',
    systemPrompt: SYSTEM_PROMPT + `\n\n현재 게이트: ${input.gate}`,
    userPrompt: `<log>\n${input.logTail}\n</log>`,
    maxTokens: 200,
  });
  return parseJson(res.text);
}

function parseJson(text: string): ClassificationResult {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`classifyFailure: JSON not found in response: ${text}`);
  const obj = JSON.parse(match[0]);
  return {
    type: obj.type,
    confidence: Number(obj.confidence),
    reason: String(obj.reason ?? ''),
  };
}
