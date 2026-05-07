# Build Self-Healing System

게임 빌드 실패를 자동 격리하는 AI 에이전트.
체험이 아닌 **정착(adoption)** 을 목표로, 도메인 복잡도가 높은 영역은
사람 승인(HITL) 으로 제어합니다. 결정·감사·revert 전 단계를
SQLite에 누적해 추적 가능.

**6일×4시간(=24h) 구현 · 35/35 테스트 · 시연 5종 · 의사결정 10건 기록**

> 매드엔진 AI 기술 센터 (AX팀) 지원용 포트폴리오 (2026-05-07)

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
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | 의사결정 10건 (D-001 ~ D-010, 김우성 도메인 결정 5건 포함) |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | 데이터 흐름·4게이트·LLM 3지점·신뢰성 메커니즘 |
| [`docs/METRICS.md`](docs/METRICS.md) | KPI 정의·추출 방법·시연 결과 |
| 설계 스펙 | `../docs/superpowers/specs/2026-05-06-build-self-healing-design.md` |
| 구현 계획 | `../docs/superpowers/plans/2026-05-06-build-self-healing-implementation.md` |

## 채용 공고 정합성 — 매드엔진 AI 기술 센터 (AX팀)

각 평가축에 어떤 산출물이 어떻게 대응하는지 구체적 인용:

### 1) LLM · AI Agent · 자동화 워크플로우
- **LLM 정확히 3지점**: Failure Classifier (Haiku 4.5) · Cause Inferer (Sonnet 4.6) · Notification Composer (Sonnet 4.6) — `docs/ARCHITECTURE.md` "LLM이 들어가는 정확한 3지점"
- **멀티스텝 자율 의사결정**: Detector → Classifier → Cause Inferer ↔ Bisect → Decision → Notifier — `src/orchestrator.ts`
- **AI를 어디에 안 쓸지 명시**: bisect·decision·audit는 결정론 — `docs/DECISIONS.md` D-003

### 2) 정착(adoption) > 체험
- **운영 측면 설계**: Slack 1줄 헤더 + 해시태그 4종(`#auto-revert`/`#approval-needed`/`#flaky-retry`/`#info`) → 검색 필터링·자동 집계 가능 — `docs/DECISIONS.md` D-010
- **측정 가능 KPI**: Time-to-green, 자동 처리율, False auto-revert, LLM 추측 hit율, 분류 정확도 — `docs/METRICS.md` + `npm run metrics`
- **외부 의존성 최소화**: 네이티브 빌드 0 (`node:sqlite` 빌트인), MCP/플러그인 의존 0 — 운영 PC 셋업 시간 단축
- **감사 추적성**: 모든 단계 8 stage 누적 (detect / classify / cause_infer / bisect_step / decide / notify / revert_pr / approval) — `docs/ARCHITECTURE.md` 끝

### 3) 권한·신뢰성·통제 가능성
- **HITL 4 룰**: smoke_test/asset/editor_crash 항상 사람 승인 + 보호 경로 변경 시 사람 승인 — `src/engine/decision.ts`
- **보호 경로 정책 17개 패턴**: 빌드/배포 스크립트 + Unreal 엔진 핵심 + 라이브 운영 데이터 — `policy/protected-paths.yaml` (D-007, 펄어비스 7년 경험)
- **LLM 불확실성 흡수**: confidence < 0.5 → request_approval (시스템 전반 0.5 임계값 일관) — D-009
- **셸 미경유**: `spawnSync` 배열 인자만 사용 (명령어 주입 차단) — D-001

### 4) 직군 다리 (PM/QA/아트/개발/운영)
- **빌드 깨짐 = 전사 영향**: 모든 직군이 멈추는 단일 이벤트
- **8 카테고리가 직군 영향 매핑**: compile/test (개발) · asset/shader/editor_crash (아트) · smoke_test (QA·라이브) · flaky/env (운영)
- **Slack 톤 = 빌드 매니저 협업 자료**: 새벽 3시에도 5초 안에 상황 파악 가능 — D-010

### 5) 게임 개발 도메인 이해
- **빌드 게이트 4단계 모델**: compile → cook → boot → smoke (일반 SW 빌드는 [1]까지) — D-005
- **`smoke_test` 카테고리 신설**: "Build success ≠ Shippable" 게임 산업 고유 사실. Case 5가 시연 — D-005·D-006
- **도메인 보호 경로 13개**: Unreal `Source/*Game/`·`Plugins/`·`Config/Default*.ini` + 라이브 `migrations/`·`Config/Live*.ini` — D-007
- **few-shot 도메인 예시**: `PrimaryAssetId invalid` (cook→editor_crash), `LoadObject failed sprite` (boot→smoke_test) — D-008

### 6) Superfast iteration (공고 키워드)
- **6일×4시간 = 24h**: Day 0 설계 + Day 1~5 구현 + Day 6 마무리 (`git log --oneline | wc -l` = 39 커밋)
- **TDD 일관**: 35건 테스트 모두 실패 테스트 → 구현 → 통과 → 커밋 흐름
- **누적 운영 (HISTORY.md)**: 매 세션 추가만, 수정 X. 6일 진행이 한 파일에서 시계열로 읽힘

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

- **김우성** (kws0553@gmail.com) — 펄어비스 7년 QA (개발 QA, 검은사막 모바일·붉은사막) + AI 코딩 에이전트 활용 자동화 툴 단독 개발
- 본 프로젝트는 Claude Code와 협업으로 6일×4시간 개발됨. 김우성 도메인 결정 5건 (D-005·D-007·D-008·D-009·D-010) + Claude Code 구현 + 검증.

## 지원

- **회사**: 매드엔진 AI 기술 센터 (AX팀)
- **본 포트폴리오의 위치**: 채용 공고 평가축 5개 + Superfast iteration 키워드 모두 산출물에 매핑 (위 "채용 공고 정합성" 참고).
- **연락**: kws0553@gmail.com
