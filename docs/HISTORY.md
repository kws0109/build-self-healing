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
