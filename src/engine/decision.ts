import type {
  ClassificationResult, CauseCandidate, DecisionResult, ProtectionRules,
} from '../types.js';

export interface DecisionInput {
  classification: ClassificationResult;
  candidates: Array<CauseCandidate & { changedFiles: string[] }>;
  // bisect 결과로 좁혀진 단일 범인 sha. 있으면 단일 CL과 같이 처리.
  bisectedCulprit?: string;
  rules: ProtectionRules;
}

// smoke_test/asset/editor_crash는 의존성 복잡도가 커서 자동 revert 금지 (D-006).
const ALWAYS_HUMAN_TYPES = new Set<string>(['smoke_test', 'asset', 'editor_crash']);

// 룰 순서: 빠른 short-circuit → 도메인 정책 → 보호 정책 → 자동 영역.
// 위에서 아래로 한 번만 읽으면 디버깅 가능한 순서.
export function decide(input: DecisionInput): DecisionResult {
  const { classification: cls, candidates, rules } = input;

  // 1) flaky: 재실행 (사람 시간 보호)
  if (cls.type === 'flaky' && cls.confidence >= 0.8) {
    return { action: 'retry', reason: 'flaky 분류 (재실행)' };
  }
  // 2) env: 자동 처리 안 함
  if (cls.type === 'env') {
    return { action: 'ignore', reason: '환경 문제 — 자동 처리 안 함' };
  }
  // 3) LLM 불확실성 (시스템 전반 0.5 임계값 일관)
  if (cls.confidence < 0.5) {
    return { action: 'request_approval', reason: `LLM confidence(${cls.confidence}) 낮음` };
  }
  // 4) 도메인 정책: 의존성 복잡도 높은 카테고리는 항상 사람 승인
  if (ALWAYS_HUMAN_TYPES.has(cls.type)) {
    const target = input.bisectedCulprit ?? candidates[0]?.sha;
    return { action: 'request_approval', targetSha: target, reason: `${cls.type}는 항상 사람 승인` };
  }

  const target = input.bisectedCulprit
    ? candidates.find(c => c.sha === input.bisectedCulprit) ?? candidates[0]
    : candidates[0];
  if (!target) {
    return { action: 'request_approval', reason: '후보 없음' };
  }

  // 5) 보호 경로: 변경 영향이 큰 영역
  const touchesProtected = target.changedFiles.some(p =>
    rules.alwaysHumanApproval.some(pattern => globMatch(pattern, p)),
  );
  if (touchesProtected) {
    return { action: 'request_approval', targetSha: target.sha, reason: '보호 경로 변경 포함' };
  }

  // 6) bisect 결과: 결정론이지만 사람 검증 권장 (spec §5)
  if (input.bisectedCulprit && candidates.length > 1) {
    return { action: 'request_approval', targetSha: target.sha, reason: 'bisect 결과 — 사람 확인 후 revert' };
  }

  // 7) 자동 영역: 단일 CL + 높은 likelihood + 안전 경로
  if (candidates.length === 1 && target.likelihood >= 0.8) {
    return { action: 'auto_revert', targetSha: target.sha, reason: '단일 CL + 높은 likelihood + 안전 경로' };
  }

  return { action: 'request_approval', targetSha: target.sha, reason: '기본은 사람 승인' };
}

function globMatch(pattern: string, path: string): boolean {
  const re = new RegExp(
    '^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*') + '$',
  );
  return re.test(path);
}
