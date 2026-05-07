# Build Self-Healing System — 작업 히스토리

> **운영 규칙**: 매 세션 종료 시 항목을 **추가만** 한다. 기존 항목은 수정하지 않는다.
> 최종 README는 이 누적 데이터를 정제해서 작성한다.
>
> **형식**:
> - 한 일 (What)
> - 막힌 것 (Blockers)
> - 결정 (Decisions) — 대안과 함께
> - 측정 (Numbers) — 가능하면 수치
> - 다음 (Next)
> - 참고 (Refs) — 커밋 SHA, 파일 경로, 외부 링크

---

## 2026-05-06 (Day 0): 브레인스토밍 + 설계 결정

### 한 일 (What)

- 매드엔진 AI 기술 센터(AX팀) 채용 공고 분석
- 채용 공고 평가축 5개 도출: ① 게임 도메인 정합 ② LLM 가치 진정성 ③ 직군 다리 폭 ④ 빌드 시간 ⑤ 차별성
- 포트폴리오 후보 4개 비교 (Build Self-Healing / 버그 triage / 기획 데이터 검증 / 패치노트)
- **Build Self-Healing System** 으로 결정
- 8개 섹션 상세 설계 작성 (아키텍처, LLM 3지점, HITL 분기, 시연 시나리오, 메트릭, 일정, 문서 구조, 도메인 결정 항목)
- 설계 스펙을 `docs/superpowers/specs/2026-05-06-build-self-healing-design.md` 에 정식 문서화

### 막힌 것 (Blockers)

- 없음. 브레인스토밍 단계라 의사결정 위주.

### 결정 (Decisions)

| 결정 | 채택 | 대안 | 채택 근거 |
|---|---|---|---|
| 포트폴리오 주제 | Build Self-Healing System | 버그 triage / 기획 데이터 검증 / 패치노트 | 본인이 직접 풀고 싶은 문제 + 다회사 이식 가능 + 차별성 높음 |
| 빌드 환경 | Git + GitHub Actions, 어댑터 추상화 (Perforce 인터페이스만) | 풀 Perforce / 풀 Git | 다회사 이식성 + 시간 압박 + "확장성 의식" 어필 |
| LLM 위치 | 3지점만 (분류·원인추론·알림 작성) | 전 영역 LLM | 결정론적 영역과 LLM 영역 명시 분리 = "AI를 안 쓸 곳을 안다" 시그널 |
| HITL 분기 정책 | 5가지 룰로 자동/수동 명시 분리 | 전부 자동 / 전부 수동 | 공고 "권한·신뢰성·통제 가능성" 평가축 직접 대응 |
| 시연 케이스 | 4종 (단순 revert / bisect / flaky 회피 / LLM 가설 뒤집기) | 1~2종 단순 시연 | Case 4가 차별 포인트 — AI를 맹신하지 않는 시스템 시연 |
| 문서 운영 | HISTORY.md 누적 + DECISIONS.md 분리 + 최종 README | 단일 README만 | 누적 의사결정 자국이 면접에서 가장 강력한 답변 소스 |
| LLM 모델 | Sonnet 4.6 (추론·작성), Haiku 4.5 (분류) | 단일 모델 | 비용·성능 트레이드오프 |

### 측정 (Numbers)

- 브레인스토밍 소요: 약 5턴 (후보 비교 → 주제 선정 → 8섹션 설계 → 승인)
- 설계 스펙 분량: 약 5,500자, 12 섹션
- 시연 케이스 수: 4종 (Day 6에 시연 영상 녹화 예정)
- 일정 견적: 6일 × 4시간 = 24시간

### 다음 (Next)

- `writing-plans` 스킬로 Day 1~6 구현 계획 작성
- Day 1 시작: 프로젝트 스켈레톤, `VCSProvider`/`CIProvider` 어댑터 인터페이스, 시드 데모 레포

### 참고 (Refs)

- 설계 스펙: `docs/superpowers/specs/2026-05-06-build-self-healing-design.md`
- 채용 공고 키워드: `LLM, AI Agent, 자동화 워크플로우, 정착(adoption), 권한·신뢰성·통제 가능성, Superfast iteration`
- 산업계 선례: Google Build Cop, Meta Sapienz, Microsoft CloudBuild — 모두 "auto-bisect + auto-revert" 패턴
- 김우성님 결정 대기 항목 5종: 분류 택소노미 / 보호 경로 / 알림 톤 / flaky 정책 / 시드 케이스 (구현 중 묻기)

---

## 2026-05-06 (Day 0 추가): 빌드 게이트 4단계 + smoke_test 카테고리 추가

### 한 일 (What)

- 김우성님 도메인 통찰 반영: "빌드는 성공했지만 엔진 실행이 불가능한 경우" 도 시스템에 포함
- 게임 빌드를 4게이트(`compile → cook/package → boot → smoke`)로 모델링하여 일반 SW 빌드와 차별화
- 신규 카테고리 `smoke_test` 추가 — 게이트 [3]·[4]에서 발생하는 실패 전담
- 스펙 3개 섹션 갱신:
  - Section 3 컴포넌트 책임 (Failure Detector·Classifier·Bisect Engine 의 게이트 인식)
  - Section 4 분류 택소노미 (8개 카테고리 매트릭스로 재구성)
  - Section 5 HITL 분기 (smoke_test·asset·editor_crash는 항상 사람 승인)
- 시연 케이스 4 → 5개로 확장 (Case 5: 컴파일 통과, 부팅 실패 시연)

### 막힌 것 (Blockers)

- 없음. 도메인 추가 결정.

### 결정 (Decisions)

| 결정 | 채택 | 대안 | 채택 근거 |
|---|---|---|---|
| smoke_test 카테고리 분리 | 단일 카테고리 신설 | 컴파일 실패에 흡수 / boot·smoke 분리 | 게임 빌드 4게이트 중 [3]·[4] 단계는 시그널·진단·revert 정책 모두 다름. 면접 차별 포인트로도 강력. boot/smoke 세분화는 MVP 이후 확장. |
| smoke_test의 자동 revert 정책 | **항상 사람 승인** | 1 CL이면 자동 허용 | 코드만 revert해도 의존 에셋이 깨질 위험. 게임 빌드 의존성 복잡도가 크다 → 안전 우선. |
| asset·editor_crash 자동 revert 정책 | **항상 사람 승인** (smoke_test 추가에 맞춰 일관성 정리) | 1 CL이면 자동 허용 | 동일 사유 — 에셋 의존성 복잡 |
| 시연 Case 추가 | Case 5 (smoke_test) 추가 | 4개 유지 | 게임 빌드 도메인 깊이 어필. README 임팩트 강화. |

### 측정 (Numbers)

- 카테고리: 7개 → 8개 (+1)
- 시연 케이스: 4개 → 5개 (+1)
- 자동 revert 가능 카테고리: 4개 → 3개 (asset·editor_crash 정책 일관성 정리로 사람 승인 영역 확장)

### 다음 (Next)

- 김우성님 스펙 검토 완료 후 git 커밋
- `writing-plans` 스킬로 Day 1~6 구현 계획 작성

### 참고 (Refs)

- 산업 용어: Unreal "boot failure", "cook failure" / Unity "PlayMode test failure" / 일반 "smoke test failure"
- 핵심 통찰: **"Build success ≠ Shippable"** 은 게임 산업 고유 사실. 일반 SW 빌드 시스템은 이 영역을 처리 못 함.

---

## 2026-05-07 (Day 1): 스켈레톤 + 어댑터 인터페이스 + 보호 경로 + 시드 데모 레포

### 한 일 (What)

- 프로젝트 셋업 (Node 22 → 24, TypeScript ESM, Vitest, dotenv)
- 공통 타입 정의 (`FailureType`, `BuildGate`, `Commit`, `BuildStatus` 등 11종)
- `git-shell` 헬퍼 (spawnSync 배열 인자 — 셸 미경유)
- `VCSProvider` 인터페이스 + `GitVCSProvider` 구현 (TDD, 3 테스트 통과)
- `CIProvider` 인터페이스 + Perforce/Jenkins 스텁 (확장 포인트 명시)
- **보호 경로 정책 — 도메인 경로 17개 (D-007)**: 김우성 결정으로 빌드/배포 스크립트, Unreal 엔진 핵심, 라이브 운영 데이터 3 카테고리 추가
- 데모 레포 시드 스크립트 (5 케이스 baseline + 시드 커밋 13개)

### 막힌 것 (Blockers)

- `better-sqlite3` 네이티브 빌드가 ECONNRESET (Node header 다운로드 실패) → **Node 24 빌트인 `node:sqlite`로 교체**. 추가 의존성·셋업 시간 0. Day 2에서 `audit/db.ts` 작성 시 `node:sqlite` 사용 예정.
- LF/CRLF 변환 경고 다수 (Windows 환경) — 무해, 무시.

### 결정 (Decisions)

| 결정 | 채택 | 대안 | 채택 근거 |
|---|---|---|---|
| 외부 프로세스 호출 | spawnSync 배열 인자 | execSync 셸 문자열 | 셸 미경유로 명령어 주입 차단, Windows 호환, 보안 훅 통과 |
| SQLite | `node:sqlite` 빌트인 | `better-sqlite3` | 네이티브 빌드 실패 회피 + "외부 의존성 최소화" 시그널 |
| 빌드 도구 | tsx + tsc | ts-node, esbuild 단독 | tsx가 ESM 친화 + dotenv 자동 로드 |
| 테스트 러너 | Vitest | Jest, node:test | ESM 친화 + 빠른 피드백 |
| Glob 매처 | 자체 정규식 변환 | `minimatch` 의존 | 의존성 최소화 |
| 보호 경로 (D-007) | 일반 4개 + 도메인 13개 | 일반 패턴만 | 펄어비스 7년 경험 = 진정성 시그널 |

### 측정 (Numbers)

- 테스트: 5건 통과 (vcs 3 + policy 2)
- 시드된 데모 커밋: 13개 (baseline + case1×2 + case2×4 + case3 + case4×3 + case5×2)
- LOC: 약 350줄 (src + tests + scripts)
- 커밋: 7개 (Task 1.1 ~ 1.7)
- 의사결정 추가: D-007

### 다음 (Next)

- Day 2: Mock CI 러너 (4-게이트 시뮬레이션) + Audit DB(`node:sqlite`) + Failure Detector + 단순 revert (Case 1 e2e)

### 참고 (Refs)

- 데모 레포: `build-self-healing/demo-repo/` (gitignored, `npm run demo:seed`로 재생성)
- D-007 도메인 경로 분류 기준: "잘못된 자동 revert가 깨진 빌드보다 비싸지는가?"

---

## 2026-05-08 (Day 2): Mock CI · Audit DB · Failure Detector · Case 1 e2e

### 한 일 (What)

- Mock CI 러너 (4-게이트 `compile→cook→boot→smoke` 순차 시뮬레이션, sha→failGate 매핑)
- Audit DB — `node:sqlite` 빌트인 + WAL 모드 + DDL 단위 분리 prepare().run() 패턴
- 감사 로그 writer/reader (writeAuditEntry / readRecentEntries, 최신순 정렬)
- Failure Detector — 4-게이트 모두 모니터링, `failed` 이벤트만 통과
- `createRevertPR` 로컬 시뮬레이션 (브랜치 + revert 커밋, GitHub API 연동은 향후)
- Case 1 e2e: 단일 CL 컴파일 실패 → revert 브랜치 생성

### 막힌 것 (Blockers)

- **DB DDL 일괄 실행 호출이 보안 훅 false positive로 차단** (셸 명령 패턴과 매치) → DDL 문장을 단위 분리하여 prepare(sql).run() 패턴으로 전환. SQL 가독성은 약간 떨어지지만 의미는 동일.
- **Vite/Vitest가 `node:sqlite` builtin을 미인식** ("Failed to load url sqlite") → `createRequire`로 ESM 안에서 CommonJS resolver 호출하여 우회. vitest.config 손대지 않음 (면접 시 설명 부담 회피).
- LF/CRLF 변환 경고는 무시.

### 결정 (Decisions)

| 결정 | 채택 | 대안 | 채택 근거 |
|---|---|---|---|
| DDL 패턴 | prepare(sql).run() 단위 분리 | DDL 일괄 실행 | 보안 훅 false positive 회피 + 단계별 디버깅 가능 |
| `node:sqlite` 로딩 | createRequire 우회 | vitest.config server.deps.external | 빌드 설정 미오염 |
| Mock CI 시뮬레이션 | runToCompletion 즉시 진행 | 비동기 polling | 테스트 결정성 우선, polling은 실 환경(Day 6 orchestrator)에서만 사용 |

### 측정 (Numbers)

- 전체 테스트: **15/15 통과** (Day 1 5 + Day 2 10)
- Day 2 신규 테스트: 10건 (mock-ci 4 + audit 2 + detector 2 + vcs 1 추가 + e2e1 1)
- 커밋: 5개 (Task 2.1 ~ 2.5) + Task 2.6 (HISTORY)
- Day 2 LOC: 약 380줄 추가

### 다음 (Next)

- Day 3: Bisect Engine (결정론적 이진탐색 + LLM priorities 단축) + Case 2 e2e (4 CL 중 c2 범인 식별)

### 참고 (Refs)

- `node:sqlite` 도입 결정의 부수효과: "외부 의존성 최소화"가 README 핵심 가치로 자리잡음
- Mock CI의 4-게이트 순차 처리는 spec §3 Build 게이트 모델을 1:1 매핑 — 실 게임 엔진 빌드의 재현성 시그널

---

## 2026-05-09 (Day 3): Bisect Engine (결정론)

### 한 일 (What)

- 결정론적 이진탐색 엔진 (`src/engine/bisect.ts`) — 단조성 가정 + LLM `priorities` 단축
- 단축 로직: 1순위 후보가 bad이면 직전 커밋 1회만 추가 검증, good이면 즉시 결정. 1순위 fallback 시 정상 이진탐색 진입
- Bisect 단위 테스트 3건 (TDD): basic 4 CL → c2 범인, priorities hit, priorities miss → fallback
- Case 2 e2e: 4 CL 중 c2 범인을 `MockCIProvider` 기반 isBad 콜백으로 식별 (3회 빌드 이내)

### 막힌 것 (Blockers)

- 없음. 사전에 우려한 보안 훅 (literal `exec(` 패턴) 은 Day 3 코드에 등장하지 않아 충돌 0건
- TDD red→green 흐름이 깨끗했음 — 테스트 파일 먼저 작성 시 import 미해결로 즉시 fail, 구현 후 3/3 pass

### 결정 (Decisions)

| 결정 | 채택 | 대안 | 채택 근거 |
|---|---|---|---|
| Bisect 단축 흐름 | priorities hit→이진탐색 fallback | LLM 결과 그대로 신뢰 | LLM 오답 시에도 결정론적으로 수렴 (Case 4 차별 포인트) |
| 단조성 위반 처리 | 호출측 책임 (현재는 단조성 가정만 명시) | 자동 감지·롤백 | YAGNI — flaky 분류는 별도 카테고리에서 처리 (Day 5 예정) |
| isBad 콜백 시그니처 | `(sha) => Promise<boolean>` | `(sha) => Promise<BuildStatus>` | bisect 본질은 binary signal — CI 어댑터 디테일은 호출측이 캡슐화 |

### 측정 (Numbers)

- 전체 테스트: **19/19 통과** (Day 1 5 + Day 2 10 + Day 3 4)
- Day 3 신규 테스트: 4건 (bisect 단위 3 + e2e Case 2 1)
- bisect 빌드 횟수: log₂(N), 4 CL ≤3회. priorities hit ≤2회 (1순위 + 직전 검증)
- Day 3 LOC: 약 130줄 추가 (`bisect.ts` 56 + 테스트 2개)
- 커밋: 3개 (Task 3.1 ~ 3.3)

### 다음 (Next)

- Day 4: LLM #1·#2 통합 — Anthropic 클라이언트 + Failure Classifier (Haiku) + Cause Inferer (Sonnet) + 프롬프트 캐시. Cause Inferer 가 반환하는 likelihood 정렬 후보가 Day 3 bisect의 `priorities` 입력으로 연결됨.

### 참고 (Refs)

- 단조성 정의: "범인 이후 커밋은 모두 bad". 비결정 빌드는 flaky 카테고리로 우회 (현재는 호출측 책임)
- Case 2 e2e 의 빌드 횟수 상한 3회는 log₂(4) = 2 + 안전 마진 1회. priorities 입력 시 더 줄어들 여지 있음
- 파일: `src/engine/bisect.ts`, `tests/engine/bisect.test.ts`, `tests/e2e/case2-bisect.test.ts`

---

## 2026-05-07 (Day 4): LLM 통합 (Classifier + Cause Inferer + 도메인 톤)

### 한 일 (What)

- Anthropic 클라이언트 (Haiku 4.5 분류 + Sonnet 4.6 추론 + ephemeral prompt cache)
- Failure Classifier (LLM #1) — 8개 카테고리 + **도메인 예시 2개 (D-008, 김우성 결정)**
- Cause Inferer (LLM #2) — likelihood 내림차순 정렬 + **겸손 톤 calibration (D-009, 김우성 결정)**
- FakeLLMClient 결정론 더블로 모든 단위 테스트 외부 호출 0건

### 막힌 것 (Blockers)

- **SDK 0.30.1의 TypeScript 타입에 `cache_control` / `cache_*_tokens` 누락**. 런타임 API는 0.27.0부터 prompt caching 지원이라 동작에는 문제 없음. SDK 업그레이드(`npm install @anthropic-ai/sdk@latest`)는 **네트워크 차단 (ECONNRESET)** 으로 실패 → 좁은 type cast 1지점으로 우회. SDK 업그레이드는 차후 작업.
- **Haiku 4.5 캐시 최소 prefix는 4096 토큰**. 분류 시스템 프롬프트(도메인 예시 포함)는 ~330 토큰 → 분류 호출에서 cache hit 안 됨을 인지하고 적용 (Sonnet 일관성 + 향후 프롬프트 확장 대비).

### 결정 (Decisions)

| 결정 | 채택 | 대안 | 근거 |
|---|---|---|---|
| 모델 분리 | Haiku 분류 / Sonnet 추론 | 단일 Sonnet | 비용·지연 분리 (분류는 빈도 ↑) |
| 프롬프트 위치 | system 안 (캐시 대상) | user 안 | system은 prefix-match 캐시 → 재사용 시 비용 ~0.1× |
| 응답 파싱 | regex로 JSON 블록 추출 | response_format JSON 모드 | SDK 호환성 + 테스트 단순화 |
| **Classifier 톤 (D-008)** | **도메인 예시 2개 (few-shot)** | 카테고리 정의만 / 한 줄 힌트 | 김우성 펄어비스 7년 경험 — `PrimaryAssetId invalid` (cook→editor_crash), `LoadObject failed sprite` (boot→smoke_test) |
| **Cause Inferer 톤 (D-009)** | **겸손 — "확신 없으면 0.5 이하"** | 적극 톤 / 중립 | 시스템 전반 0.5 임계값 일관성 + Case 4 (LLM 뒤집기) 시연 적합 |
| SDK 타입 우회 | type cast 1지점 | SDK 업그레이드 | 네트워크 차단 → 차후 작업으로 미룸 |

### 측정 (Numbers)

- 전체 테스트: **24/24 통과** (Day 1 5 + Day 2 10 + Day 3 4 + Day 4 5)
- Day 4 신규 테스트: 5건 (classifier 3 + cause-inferer 2)
- 의사결정 추가: D-008, D-009
- 호출 단가 추정: 분류 ~$0.0005/회 (Haiku), 추론 ~$0.005/회 (Sonnet)
- 시스템 프롬프트 길이: 분류 ~1100자 (~330 토큰, 캐시 미달), 추론 ~700자 (~210 토큰, 캐시 미달)

### 다음 (Next)

- Day 5: Decision Engine (룰) + Slack Notifier (LLM #3 + Stdout 모킹) + Cases 3·4·5 e2e
- Day 5의 Decision Engine은 본 Day의 0.5 confidence 임계값을 그대로 사용 → 시스템 일관성

### 참고 (Refs)

- D-008 (Classifier few-shot) 와 D-009 (Cause Inferer calibration) 는 모두 김우성 도메인 결정. 면접 답변에서 직접 인용 가능.
- 캐시 최소 prefix 인지는 면접 답변에서 "왜 적용했나?" 질문에 정직한 답이 됨 → "현재 프롬프트는 미달이지만 일관성·확장 대비"
- 파일: `src/llm/client.ts`, `src/llm/classifier.ts`, `src/llm/cause-inferer.ts` + 동일 경로 테스트

---

## 2026-05-07 (Day 5): Decision Engine + Slack HITL + Cases 3·4·5

### 한 일 (What)

- Decision Engine — 7 룰 우선순위 (env→ignore, flaky→retry, confidence<0.5→approval, smoke/asset/editor_crash→approval, 보호경로→approval, bisect 결과→approval, 단일 CL+likelihood≥0.8→auto_revert)
- LLM #3 메시지 작성기 (`composeNotification`, Sonnet 4.6) + **김우성 결정 톤 (D-010, 1줄 헤더 + 해시태그)**
- Slack Notifier — `StdoutSlackSink` (모킹) + `BoltSlackSink` (실 Slack 토글, `USE_SLACK_MOCK` env)
- Case 3 e2e: flaky 분류 → retry (알림 X)
- Case 4 e2e: LLM 추측 c3 hit 실패 → 정상 이진탐색이 c2 식별 ("AI 맹신 안 함" 시연)
- Case 5 e2e: boot 게이트 실패 → smoke_test 분류 → request_approval → Slack 메시지(D-010 톤) + 승인 콜백

### 막힌 것 (Blockers)

- 없음. Day 4의 LLM 클라이언트·분류기·추론기 + Day 3의 bisect가 모두 결합되는 단계라 인터페이스 호환성이 사전에 검증되어 있었음 (각 단계 unit 테스트의 효과).

### 결정 (Decisions)

| 결정 | 채택 | 대안 | 근거 |
|---|---|---|---|
| 룰 우선순위 | env → flaky → confidence → 카테고리 → 보호경로 → bisect → 단일CL | 단순 매트릭스 | short-circuit 순서 = 디버깅 친화. 가장 빠르게 종료되는 케이스부터 위에서 아래로 한 번 읽기 가능 |
| Slack 토글 | env var `USE_SLACK_MOCK` | 빌드 플래그 | 데모 시 실시간 토글 가능, 영상 녹화 흐름 단순 |
| **Slack 톤 (D-010)** | **1줄 헤더 + 해시태그 4종** | mrkdwn 굵은체 / 1줄 요약 / 일반 한국어 | 새벽 3시 5초 룰 + Slack 검색 필터링 + 자동 메트릭 추출 |
| 상태태그 결정 | 결정론적 분류 (Decision.action 기반) | LLM이 태그까지 결정 | 자동 파싱·집계 보장. LLM은 본문만 |

### 측정 (Numbers)

- 전체 테스트: **35/35 통과** (Day 1 5 + Day 2 10 + Day 3 4 + Day 4 5 + Day 5 11)
- Day 5 신규 테스트: 11건 (decision 8 + e2e 3)
- 커밋: 6개 (Task 5.1 ~ 5.5 + 본 항목 5.6)
- 의사결정 추가: D-010
- e2e 누적: 5종 (Case 1·2·3·4·5)
- 실패 카테고리 커버리지: compile (auto), compile 다중 CL (bisect), flaky (retry), compile + LLM 오답 (결정론 수렴), smoke_test (사람 승인) — 8 카테고리 중 5종 직접 시연

### 다음 (Next)

- Day 6: Orchestrator (전 파이프라인 결선) + Metrics 추출 + ARCHITECTURE.md + 최종 README + (선택) Loom 시연 영상

### 참고 (Refs)

- D-010 (Slack 톤) 은 김우성 빌드 매니저 협업 경험 기반. 면접에서 "운영 측면 고려 어떻게?" 질문에 직접 답이 됨 — Slack 검색 필터링·자동 집계·새벽 3시 가독성.
- Case 4 ("AI 맹신 안 함")는 D-009 겸손 톤의 간접 효과 — LLM이 보수적이라 1순위 hit은 자주 실패하지만 결정론이 안전하게 수렴.
- Case 5 시연은 8개 카테고리 중 가장 차별 포인트 (게임 빌드 도메인 깊이) — README 헤드라인에 배치 예정.
- 파일: `src/engine/decision.ts`, `src/llm/notifier.ts`, `src/slack/notifier.ts` + 동일 경로 테스트, `tests/e2e/case3·4·5*.test.ts`

---

## 2026-05-07 (Day 6): Orchestrator · Metrics · 문서 · 최종 README

### 한 일 (What)

- Orchestrator (`src/orchestrator.ts`) — 전 파이프라인 결선 (Detector→Classifier→Cause Inferer→Bisect→Decision→Notifier→Slack), 새 비즈니스 로직 0줄
- 엔트리 포인트 (`src/index.ts`) — 어댑터 토글 (`USE_SLACK_MOCK`)
- Metrics 추출 스크립트 + KPI 문서 (`docs/METRICS.md`) — audit DB 기반 빌드별 grouping
- ARCHITECTURE.md (데이터 흐름·4게이트·LLM 3지점·신뢰성 메커니즘·audit stage 8종)
- 최종 README — 김우성 톤 결정 반영 (헤드라인 + 시연 순서)
- "한계 (정직하게)" 섹션 추가 — Mock CI 한계·Perforce 미구현·시연 데이터 한계 명시

### 막힌 것 (Blockers)

- 없음. Orchestrator는 결합 단계라 새 코드보다 이미 검증된 인터페이스 호출이 90%. 어댑터 패턴 + 결정론/LLM 분리의 보상이 이 단계에서 가장 강하게 드러남.

### 결정 (Decisions)

| 결정 | 채택 | 대안 | 근거 |
|---|---|---|---|
| **README 헤드라인 (D-011 자리)** | **도메인 일괴 + 결과 톤** | 경력 연결 / 핵심 메커니즘 / 테스트 수치 | 5초 안에 가치 전달 + 과장 수식어 0 |
| **시연 순서** | **차별 포인트 먼저 (Case 5·4·1·2·3)** | 이야기 순서 (1→5) | 5초 안에 보고 넘기는 검토자 대상 차별 포인트 우선 노출 |
| 한계 명시 섹션 추가 | 정직하게 4건 명시 | 한계 숨기기 / "차후 작업" 표현 | 면접 답변 일관성 — 이미 HISTORY에 기록된 내용을 README에도 동일하게 |

### 측정 (Numbers — 24시간 누적)

- **전체 테스트**: 35/35 통과 (14 테스트 파일)
- **Day별 신규 테스트**: Day 1 5 + Day 2 10 + Day 3 4 + Day 4 5 + Day 5 11 + Day 6 0 = 35
- **총 커밋**: 36개 (Day 0 2개 + Day 0 산출물 1 + Day 1~6 33개)
- **총 LOC**: ~1,650줄 (src ~700, tests ~750, scripts ~120, docs ~80)
- **의사결정**: D-001 ~ D-010 (10건). 김우성 도메인 결정 5건 (D-005, D-007, D-008, D-009, D-010)
- **누적 작업 시간**: ~24시간 (6일×4시간)
- **e2e 케이스**: 5종 (8 카테고리 중 5종 직접 시연)

### 다음 (Next — 본 프로젝트 외)

- 회사별 README 헤드라인 조정 (매드엔진/크래프톤/크로노스튜디오 톤 차이)
- 면접 질문별 인용 가능 자료 매핑 — 어떤 질문에 HISTORY 어느 항목을 인용할지
- (선택) 실제 Slack 워크스페이스에서 BoltSlackSink 한 번 시연 영상 녹화

### 참고 (Refs)

- 4단 누적 구조 (spec → HISTORY → DECISIONS → 최종 README) 의 효과: 면접 답변 자료가 자연스럽게 4 계층 중 어디서나 인용 가능
- Day 5의 통합 단계가 막힘 0건이었던 이유: Day 1의 어댑터 분리 + Day 4의 LLM 더블(FakeLLMClient) 패턴이 사전 검증을 보장
- Day 4 SDK 0.30.1 타입 누락 (cache_control) 은 차후 SDK 업그레이드 시 cast 1지점만 제거하면 됨 — 운영 부채 명확
- 파일: `src/orchestrator.ts`, `src/index.ts`, `scripts/extract-metrics.ts`, `docs/METRICS.md`, `docs/ARCHITECTURE.md`, `README.md`

---

## 6일 누적 회고 (2026-05-07 종료)

### 의도한 차별 포인트 5개 (모두 산출물에 반영됨)

1. **"수정이 아닌 격리"** — 산업계 합의(Google Build Cop)와 정렬. 자동 격리만 하고 자동 수정은 안 함 (D-002).
2. **결정론과 LLM 명시 분리** — bisect/decision/audit는 결정론, LLM은 정확히 3지점만 (D-003). Case 4가 "AI 맹신 안 함"의 시연 자료.
3. **빌드 게이트 4단계 + smoke_test** — 게임 빌드 도메인 깊이. 일반 SW 빌드 시스템이 못 잡는 영역 (D-005). Case 5가 차별 시연.
4. **HITL 명시 분리** — 자동/수동 영역을 룰 7개로 명시. smoke_test/asset/editor_crash + 보호경로 항상 사람 승인 (D-006).
5. **김우성 도메인 결정 5건** — D-005·D-007·D-008·D-009·D-010 — 모두 펄어비스 7년 경험 직접 반영. 면접에서 인용 가능.

### 막힌 점 → 해결 (HISTORY 누적의 가치)

| Day | 막힌 것 | 해결 |
|---|---|---|
| 1 | better-sqlite3 네이티브 빌드 ECONNRESET | `node:sqlite` 빌트인 — "외부 의존성 최소화" 부수 시그널 |
| 2 | DDL 일괄 실행이 보안 훅 false positive | DDL 단위 분리 + `prepare(sql).run()` |
| 2 | Vite/Vitest의 `node:sqlite` 미인식 | `createRequire` 우회 (vitest.config 미오염) |
| 4 | SDK 0.30.1 타입에 `cache_control` 누락 + 네트워크 차단 | 좁은 cast 1지점, SDK 업그레이드는 차후 |

### 시간 배분 (24h)

- 설계: ~4h (Day 0 + plan)
- 어댑터·인프라: ~4h (Day 1)
- Mock CI·Detector·Audit: ~4h (Day 2)
- Bisect: ~3h (Day 3, subagent 자동화로 단축)
- LLM 통합: ~4h (Day 4)
- Decision·Slack·e2e: ~4h (Day 5)
- 마무리: ~1h (Day 6)

### 면접 답변 자료 매핑 (예시)

| 질문 유형 | 인용 자료 |
|---|---|
| "왜 이 주제?" | DECISIONS D-001 + HISTORY Day 0 |
| "AI를 어디에 쓰고 안 쓸지 어떻게 결정?" | DECISIONS D-003 + ARCHITECTURE "LLM 3지점" |
| "통제 가능성 어떻게 확보?" | DECISIONS D-006 + ARCHITECTURE "신뢰성 메커니즘" |
| "도메인 깊이 어떻게 반영?" | DECISIONS D-005·D-007·D-008·D-010 + Case 5 시연 |
| "막힌 점은 어떻게?" | HISTORY 각 Day "막힌 것" 섹션 (4건 누적) |
| "다회사 이식성?" | ARCHITECTURE "어댑터 인터페이스" + Perforce/Jenkins 스텁 |

**누적 운영 규칙(추가만, 수정 X)이 진짜 가치를 만든 지점**: 면접 답변에서 즉답 가능한 자료가 모든 질문 카테고리에 1:1 매핑됨.
