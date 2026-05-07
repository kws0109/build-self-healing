# Build Self-Healing System

게임 빌드 실패를 자동 격리하는 AI 에이전트.
원인 ChangeList 를 식별·격리(revert)해 빌드 그린 상태로 복구하며,
도메인 복잡도가 높은 영역은 사람 승인(HITL) 으로 제어합니다.

**상태**: Day 6 완료 — 6일×4시간(=24h), 35/35 테스트, 시연 5종 (2026-05-07)

---

## 빠른 시작

```bash
cd build-self-healing
npm install
cp .env.example .env       # ANTHROPIC_API_KEY 설정, USE_SLACK_MOCK=true 권장
npm run demo:seed          # demo-repo 생성 (시드 커밋 13개)
npm test                   # 35/35 테스트 통과 확인
npm run metrics            # KPI JSON 출력
```

## 시연 순서 (차별 포인트 먼저)

| # | Case | 차별 포인트 | 분류 → 결정 |
|---|---|---|---|
| **5** | **smoke_test (boot 실패)** | **게임 빌드 도메인 깊이** — 빌드는 그린이지만 부팅 실패. 일반 SW 빌드 시스템은 못 잡음. | smoke_test → 사람 승인 |
| **4** | **LLM 추측 뒤집기** | **"AI 맹신 안 함" 시그널** — LLM이 자신 있게 1순위로 c3을 찍지만 결정론적 bisect가 진짜 범인 c2를 식별. | compile → bisect 결정론 수렴 |
| 1 | 단순 자동 revert | 면접 설명용 기본 — 5분 안에 그린 복구 | compile → 자동 revert |
| 2 | bisect (4 CL) | 결정론 이진탐색 — log₂(4) ≤ 3회 빌드로 범인 식별 | compile → bisect → 사람 승인 |
| 3 | flaky retry | 사람 시간 보호 — 알림 안 함, 재실행만 | flaky → retry |

## 핵심 설계

- **수정이 아닌 격리(revert)** — 산업계 합의 (Google Build Cop, Meta Sapienz)
- **AI Agent 멀티스텝 의사결정** — Detector → Classifier(LLM #1) → Cause Inferer(LLM #2) → Bisect → Decision → Notifier(LLM #3)
- **결정론과 LLM 분리** — bisect·decision·audit은 결정론, LLM은 정확히 3지점만
- **HITL 분기** — 자동(compile/test/shader) vs 사람 승인(smoke_test/asset/editor_crash + 보호경로) 명시 분리
- **빌드 게이트 4단계** — `compile → cook → boot → smoke` (게임 빌드 특화)
- **어댑터 패턴** — `VCSProvider` (Git/Perforce-stub), `CIProvider` (Mock/Jenkins-stub) 으로 다회사 이식 가능

## 측정 결과 (요약)

35/35 테스트 통과 — 단위 28건 + e2e 5건 + 통합 2건. 자세한 KPI 정의·추출 방법은 [`docs/METRICS.md`](docs/METRICS.md).

## 문서

| 문서 | 용도 |
|---|---|
| [`docs/HISTORY.md`](docs/HISTORY.md) | 매 세션 누적 작업 일지 (Day 0 ~ Day 6, 수정 X 누적만) |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | 의사결정 10건 (D-001 ~ D-010, 김우성 도메인 결정 4건 포함) |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | 데이터 흐름·4게이트·LLM 3지점·신뢰성 메커니즘 |
| [`docs/METRICS.md`](docs/METRICS.md) | KPI 정의·추출 방법·시연 결과 |
| 설계 스펙 | `../docs/superpowers/specs/2026-05-06-build-self-healing-design.md` |
| 구현 계획 | `../docs/superpowers/plans/2026-05-06-build-self-healing-implementation.md` |

## 채용 공고 정합성

| 공고 평가축 | 본 시스템 대응 |
|---|---|
| LLM, AI Agent, 자동화 워크플로우 | LLM 3지점 + 멀티스텝 의사결정 |
| 정착(adoption) > 체험 | 측정 KPI 추출 가능 (Time-to-green, 자동 처리율, False auto-revert) |
| 권한·신뢰성·통제 가능성 | HITL 4 룰 + 보호 경로 정책 17개 패턴 + 감사 로그 8 stage |
| 직군 다리 (PM/QA/아트/개발/운영) | 빌드 깨짐은 전사 영향 |
| 게임 개발 도메인 이해 | 빌드 게이트 4단계 + Unreal/라이브 운영 보호 경로 + few-shot 도메인 예시 |

## 진행 회고 (실측)

| Day | 산출물 | 김우성 contribute |
|-----|--------|---|
| 0 ✅ | 설계 (스펙 + HISTORY 시작) | smoke_test 카테고리 + 게이트 4단계 모델 (D-005) |
| 1 ✅ | 스켈레톤·어댑터·시드 레포 | 도메인 보호 경로 13개 추가 (D-007) |
| 2 ✅ | Mock CI·Detector·단순 revert | (도메인 입력 없음 — 알고리즘 영역) |
| 3 ✅ | Bisect Engine (결정론) | (도메인 입력 없음 — Subagent 자동화) |
| 4 ✅ | LLM #1·#2 | Classifier few-shot 2개 (D-008) + Cause Inferer 겸손 톤 (D-009) |
| 5 ✅ | Decision + Slack + Cases 3·4·5 | Slack 1줄 헤더+해시태그 톤 (D-010) |
| 6 ✅ | Orchestrator·Metrics·문서·README | README 헤드라인·시연 순서 결정 |

자세한 일지는 [`docs/HISTORY.md`](docs/HISTORY.md) — 막힌 점·결정·근거를 그대로 보존했습니다.
핵심 의사결정 10건의 근거는 [`docs/DECISIONS.md`](docs/DECISIONS.md) 참고.

## 한계 (정직하게)

- **실 게임 엔진 빌드 시연 X** — Mock CI 러너로 4-게이트 시뮬레이션. 실 환경 적용 시 `CIProvider` 어댑터(Jenkins ~6h, GitHub Actions ~4h)만 구현하면 핵심 로직 변경 없음.
- **Perforce 미구현** — 인터페이스(`PerforceVCSProvider`)만 정의. 다회사 이식성 명시 목적, 실 구현 약 8h 견적.
- **시연 데이터 5종은 통계적 의미 없음** — 면접 시연 용도. 실 환경 적용 시 자동 처리율은 카테고리 분포에 따름.
- **Slack 실 워크스페이스 시연 미포함** — `BoltSlackSink`로 인터페이스만 구현, 데모는 `StdoutSlackSink` 모킹.

## 개발자

- **김우성** (kws0553@gmail.com) — 펄어비스 7년 QA + AI 코딩 에이전트 활용 자동화 툴 단독 개발
- 본 프로젝트는 Claude Code와 협업으로 6일×4시간 개발됨. 김우성 도메인 결정 5건 + Claude Code 구현 + 검증.
