# 아키텍처

## 데이터 흐름

```
[CI Webhook] ─→ [Detector] ─→ [Classifier (LLM #1, Haiku)] ─┐
                                                             │
                          [Cause Inferer (LLM #2, Sonnet)] ──┴→ [Bisect Engine]
                                                                       │
                                                            [Decision Engine (룰 7개)]
                                                                       │
                                                  ┌────────────────────┴───────────────┐
                                                  ▼                                    ▼
                                        [Slack Notifier (LLM #3, Sonnet)]      [Auto Revert PR]
                                                  │
                                            [HITL 승인 콜백]
                                                  │
                                                  ▼
                                          [Manual Revert PR]

모든 단계는 Audit Log (SQLite WAL) 에 기록 → Metrics 추출 가능.
```

## 컴포넌트 책임

| 컴포넌트 | 결정론/LLM | 의존 |
|---|---|---|
| Detector | 결정론 | CIProvider |
| Failure Classifier | LLM #1 (Haiku 4.5) | LLMClient |
| Bisect Engine | 결정론 (이진탐색) | VCSProvider, CIProvider |
| Cause Inferer | LLM #2 (Sonnet 4.6) | VCSProvider, LLMClient |
| Decision Engine | 결정론 (룰 7개) | ProtectionRules |
| Slack Notifier | LLM #3 (Sonnet 4.6) + 결정론 발송 | LLMClient, SlackSink |
| Audit Log | 결정론 | SQLite (`node:sqlite` 빌트인) |

## 빌드 게이트 모델 (게임 빌드 특화)

```
[1] Compile → [2] Cook/Package → [3] Boot → [4] Smoke
```

일반 SW 빌드는 [1]까지지만, 게임 빌드는 4게이트 모두 통과해야 "빌드 성공". 본 시스템은 4게이트 모두 모니터링하며 게이트별 분류·정책·후보 범위를 다르게 처리한다.

## 어댑터 인터페이스

| 인터페이스 | 구현 | 스텁 (확장 포인트) |
|---|---|---|
| `VCSProvider` | `GitVCSProvider` | `PerforceVCSProvider` (8h 견적) |
| `CIProvider` | `MockCIProvider` (4-게이트 시뮬레이션) | `JenkinsCIProvider` (6h 견적) |
| `LLMClient` | `AnthropicLLMClient` | `FakeLLMClient` (테스트) |
| `SlackSink` | `BoltSlackSink` | `StdoutSlackSink` (모킹·데모) |

실제 환경 적용 시 어댑터만 구현하면 핵심 로직(Detector, Bisect, Decision)은 변경 없음.

## LLM이 들어가는 정확한 3지점

1. **Failure Classifier** (Haiku 4.5) — 자연어 로그 → 8개 카테고리 (정규식은 깨짐).
   - 도메인 예시 2개 few-shot (D-008, 김우성 결정)
2. **Cause Inferer** (Sonnet 4.6) — diff 의미 연관성 추론 → likelihood 내림차순.
   - 겸손 톤 calibration (D-009, 김우성 결정)
3. **Notification Composer** (Sonnet 4.6) — 사람이 읽을 한국어 메시지.
   - 1줄 헤더 + 해시태그 톤 (D-010, 김우성 결정)

**그 외는 결정론**. 면접 답변에서 "AI를 어디에 안 쓸지를 안다"는 시그널 — bisect, decision, audit 모두 결정론.

## 신뢰성 / 통제 가능성 메커니즘

| 메커니즘 | 구현 위치 |
|---|---|
| HITL 승인 | Decision Engine 4 룰 (smoke_test/asset/editor_crash/보호경로) + Slack 승인 콜백 |
| 자동 동작 금지 영역 | `policy/protected-paths.yaml` (D-007, 17개 패턴) |
| 감사 추적성 | 모든 단계 SQLite audit (8개 stage) |
| LLM 불확실성 흡수 | `confidence < 0.5 → request_approval` (시스템 전반 0.5 임계값 일관) |
| 결정론 우위 | bisect는 결정론적 이진탐색, LLM `priorities`는 단축 힌트일 뿐 |
| 셸 미경유 | `spawnSync` 배열 인자 (명령어 주입 차단) |

## 의존성 최소화 (운영 친화)

- `node:sqlite` 빌트인 사용 → 네이티브 컴파일·외부 binary 0
- 자체 glob 매처 → `minimatch` 의존 0
- Slack 모킹 토글 (`USE_SLACK_MOCK`) → 데모·시연 시 Slack 워크스페이스 없이 동작

## 데이터 흐름 단계별 audit stage

| Stage | 시점 | 데이터 |
|---|---|---|
| `detect` | 빌드 실패 감지 | `{buildId, commit, gate, logTail}` |
| `classify` | LLM #1 응답 | `{type, confidence, reason}` |
| `cause_infer` | LLM #2 응답 | `[{sha, likelihood, reason}, ...]` |
| `bisect_step` | bisect 종료 | `{culprit, steps[]}` |
| `decide` | Decision Engine 결과 | `{action, targetSha, reason}` |
| `notify` | Slack 메시지 발송 | `{msg, decision}` |
| `revert_pr` | revert PR 생성 | `{number, url, branch}` |
| `approval` | 사람 승인 콜백 | `{targetSha}` |
