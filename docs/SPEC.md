# Build Self-Healing System — 설계 스펙

- **작성일**: 2026-05-06
- **작성자**: 김우성
- **목적**: 매드엔진 등 게임사 AX팀 직무 지원용 포트폴리오 프로젝트의 설계 문서
- **상태**: 승인 (브레인스토밍 종료, 구현 계획 작성 진입)

---

## 1. 목표 (Goal)

게임 빌드 파이프라인에서 빌드 실패가 발생했을 때, 원인 ChangeList를 식별하고 격리(revert)함으로써 빌드 그린 상태로 자동 복구하는 시스템을 구현한다. 핵심 가치는 **수정이 아닌 격리**이며, **AI Agent의 멀티스텝 의사결정 + 사람 승인(HITL)** 구조로 신뢰성·통제 가능성을 확보한다.

### 비목표 (Non-goals)

- 실패 원인 자동 수정 (잘못된 패치는 잘못된 revert보다 복구 비용이 크다 — Google Build Cop 방침과 동일)
- 실제 게임 엔진 빌드 (Unreal/Unity) 시연 — Mock CI 러너로 시뮬레이션
- Perforce 실제 동작 — 어댑터 인터페이스만 정의, 구현은 향후 작업

### 채용 공고 정합성 매핑

| 공고 평가축 | 본 시스템에서의 대응 |
|---|---|
| LLM, AI Agent, 자동화 워크플로우 | LLM 3지점 + 멀티스텝 의사결정 |
| 정착(adoption) > 체험 | 측정 가능 KPI(Time-to-green 등) 누적 |
| 권한·신뢰성·통제 가능성 | HITL 분기, 자동 동작 금지 영역 명시 |
| 직군 다리 (PM/QA/아트/개발/운영) | 빌드 깨짐은 전사 영향 → 모든 직군 수혜 |
| 7년 QA + 빌드 매니저 지원 경력 | 도메인 지식이 분류·정책에 직접 반영 |

---

## 2. 빌드 환경 결정

| 항목 | 결정 | 근거 |
|---|---|---|
| VCS | **Git (시연)** + `VCSProvider` 어댑터 | 다회사 이식, 빠른 데모, Perforce는 인터페이스만 |
| CI | **GitHub Actions (시연)** + Mock 러너 + `CIProvider` 어댑터 | 데모 셋업 빠름, 어댑터로 Jenkins 확장 가능성 명시 |
| LLM | Claude API (`claude-sonnet-4-6` 기본, `claude-haiku-4-5-20251001` 분류용) | 비용·성능 트레이드오프 |
| 알림 | Slack (HITL 승인 버튼 포함) | 표준, 게임사 보편 사용 |
| 저장 | SQLite (audit log, metrics) | 셋업 무게 최소 |
| 언어 | TypeScript (Node.js 22 LTS) | 김우성님 주 스택 |

---

## 3. 시스템 아키텍처

```
[CI Webhook]
   ↓
[Build Failure Detector]         ← 빌드 실패 감지, 컨텍스트 수집
   ↓
[Failure Classifier (LLM #1)]    ← 진짜 실패 vs flaky vs 환경 오류
   ↓ (진짜 실패만 통과)
[Bisect Engine]                  ← 결정론적 이진탐색
   │   ↑
   │   └── [Cause Inferer (LLM #2)]   ← 1순위 후보 추측 → bisect 단축
   ↓
[Decision Engine]                ← 자동 revert 가능한가? (룰 + 신뢰도)
   ↓     ↘
   ↓     [Auto-revert PR]
   ↓
[Slack Notifier (LLM #3)]        ← 자연어 설명 + 승인 버튼
   ↓
[Audit Log + Metrics]            ← 모든 결정 기록, KPI 누적
```

### 컴포넌트 책임

| 컴포넌트 | 책임 | LLM | 의존성 |
|---|---|---|---|
| Build Failure Detector | CI Webhook 수신, 실패 컨텍스트 수집. **빌드 게이트 4단계 모두 모니터링** (compile → cook/package → boot → smoke) | X | CIProvider |
| Failure Classifier | 로그 분석 → `{type, confidence}` 반환. 단계별 로그 (빌드 로그 vs 부팅 로그 vs 스모크 로그)를 구분해서 입력 | LLM #1 | 로그 텍스트 |
| Bisect Engine | 후보 커밋 범위에서 결정론적 이진탐색, 각 단계 빌드 트리거. **smoke_test 분류 시 후보에 에셋·config 변경도 포함** | X | VCSProvider, CIProvider |
| Cause Inferer | 후보 커밋 diff + 실패 로그 → 우선순위 리스트 | LLM #2 | VCSProvider |
| Decision Engine | 룰 + LLM 신뢰도로 auto vs manual 분기 | X (룰 기반) | 정책 파일 |
| Slack Notifier | 결과 → 한국어 메시지, 승인 버튼 첨부 | LLM #3 | Slack SDK |
| Audit Log | 모든 결정·LLM 응답·메트릭 기록 | X | SQLite |

### 빌드 게이트 4단계 (게임 빌드 특화)

일반 SW 빌드는 컴파일 통과 = OK지만 게임 빌드는 4개 게이트 모두 통과해야 "빌드 성공":

```
[1] Compile      → 코드 컴파일 (compile 카테고리)
   ↓
[2] Cook/Package → 콘텐츠 쿠킹·에셋 임포트·패키징 (asset / shader / editor_crash 카테고리)
   ↓
[3] Boot         → 빌드 산출물 부팅 시도 (smoke_test 카테고리)
   ↓
[4] Smoke Test   → 부팅 후 기본 기능 검증 (smoke_test 카테고리)
```

**3·4단계 실패가 본 시스템의 차별 포인트**: 컴파일 0 exit code로 끝나는 일반 SW 빌드 시스템은 이 영역을 처리하지 못한다.

### 어댑터 인터페이스

```typescript
interface VCSProvider {
  listCommitsBetween(from: string, to: string): Promise<Commit[]>;
  getCommitDiff(sha: string): Promise<string>;
  createRevertPR(sha: string, opts: PRMeta): Promise<PRInfo>;
  isPathProtected(path: string, rules: ProtectionRules): boolean;
}

interface CIProvider {
  triggerBuild(commit: string): Promise<BuildId>;
  getBuildStatus(id: BuildId): Promise<BuildStatus>;
  getBuildLog(id: BuildId): Promise<string>;
  onWebhook(handler: (event: BuildEvent) => void): void;
}
```

Git/GitHub Actions 구현, Perforce/Jenkins 인터페이스만 정의하고 구현은 미루기.

---

## 4. LLM이 들어가는 정확한 3지점

| # | 위치 | 입력 | 출력 스키마 | 모델 | 왜 LLM인가 |
|---|------|------|------|------|------|
| 1 | Failure Classifier | 빌드 로그 (꼬리 200줄) | `{type: enum, confidence: 0~1, reason: string}` | Haiku 4.5 | 로그는 자연어. 정규식 분류는 깨짐 |
| 2 | Cause Inferer | 후보 커밋 N개 diff 요약 + 실패 로그 | `[{sha, likelihood: 0~1, reason: string}]` | Sonnet 4.6 | 의미 연관성 추론은 LLM 강점 |
| 3 | Notification Composer | 결정 결과 + 컨텍스트 | 슬랙 메시지 (한국어) | Sonnet 4.6 | 사람이 읽고 의사결정 |

**원칙**: 이 3지점 외에는 결정론적 코드. 이는 면접에서 "AI를 어디에 안 쓸지를 안다"는 시그널이 된다.

### 분류 택소노미

| 카테고리 | 게이트 단계 | 시그널 | 게임 특화 | 자동 revert 가능 |
|---|---|---|---|---|
| `compile` | [1] Compile | 컴파일러 exit ≠ 0 | X | 1개 CL 시 자동 |
| `test` | [1] Compile (단위 테스트) | 테스트 러너 실패 | X | 1개 CL 시 자동 |
| `flaky` | 임의 단계 | 재실행으로 통과 | X | 알림 안 함 |
| `env` | 임의 단계 | 환경 진단 (네트워크, 디스크, 권한) | X | 자동 처리 안 함 |
| `asset` | [2] Cook/Package | 에셋 임포트 실패 | ✓ | **사람 승인 기본** |
| `shader` | [2] Cook/Package | 셰이더 컴파일 실패 | ✓ | 1개 CL 시 자동 |
| `editor_crash` | [2] Cook/Package | 에디터 크래시 | ✓ | **사람 승인 기본** |
| **`smoke_test`** | **[3] Boot / [4] Smoke** | **빌드 산출물 부팅 실패 또는 스모크 테스트 실패** | **✓** | **항상 사람 승인** |

**`smoke_test` 카테고리의 특수성**:
- **시그널 위치**: 빌드 로그가 아니라 **엔진 부팅 로그·스모크 테스트 로그**. Failure Classifier는 이 로그를 별도 입력으로 처리.
- **bisect 후보 범위**: 코드뿐만 아니라 **에셋 변경·config 변경**도 후보에 포함. (다른 카테고리는 코드만 보면 충분)
- **revert 위험**: 코드만 되돌려도 의존하는 에셋이 깨질 수 있음. 단일 CL revert가 다른 의존성을 깰 위험이 큼.
- **그래서 정책**: 항상 사람 승인. 자동 revert 금지.

→ 7년 QA + 빌드 매니저 지원 경력자 김우성님이 도메인 지식으로 추가 보강 예정 (구현 중 묻기).

---

## 5. 자동 vs 사람 승인 분기 (HITL)

| 상황 | 분기 | 근거 |
|------|------|------|
| LLM #1이 flaky 분류 (confidence ≥ 0.8) | 재실행, 알림 X | 사람 시간 보호 |
| **분류가 `smoke_test`** | **항상 사람 승인 (bisect는 자동, revert는 수동)** | **코드·에셋·config 의존성 복잡** |
| **분류가 `asset` 또는 `editor_crash`** | **항상 사람 승인** | **에셋 의존성 복잡, revert가 다른 곳 깰 위험** |
| 1개 CL + LLM #2 동의 (likelihood ≥ 0.8) + 위 카테고리 아님 | 자동 revert PR → 슬랙 알림 (정보용) | 안전 영역 |
| 여러 CL + bisect로 1개 좁힘 | **슬랙 승인 버튼 → 승인 시 revert** | bisect 결과는 결정론이지만 사람 검증 필요 |
| 핵심 경로 변경 (`main`, `infra/*`, `Build/*`) | **항상** 사람 승인 | 변경 영향이 큰 영역 |
| LLM #1 confidence < 0.5 | 자동 동작 안 함, 사람에게 위임 | LLM 불확실성 인정 |

**원칙**: 자동의 영역과 수동의 영역을 명시적으로 분리한다. 이는 공고의 *"권한·신뢰성·통제 가능성"* 평가축에 직접 걸리는 자리.

### 보호 경로 정책 (`policy/protected-paths.yaml`)

```yaml
always_human_approval:
  - "main/**"
  - "infra/**"
  - "Build/**"
  - ".github/**"
auto_revert_allowed:
  - "src/**"
  - "Content/**"
  - "Source/**"
```

→ 실제 게임 프로젝트 구조에 맞게 김우성님 결정 대기.

---

## 6. 시연 시나리오 (Demo storyline)

데모 레포(`build-self-healing/demo-repo/`)에 의도적 실패 커밋 시드. 발표용 5가지 케이스:

1. **단순 실패 + 1개 CL** (`compile`) → 자동 revert PR → 5분 안에 그린 복구
2. **여러 CL + bisect 필요** (`compile`/`test`) → 4커밋 중 1개 범인 좁힘 → 사람 승인 → revert
3. **flaky 오탐 회피** → 실패 후 재실행으로 통과 → 알림 없이 종료
4. **LLM 추측 실패 → 결정론으로 수렴** → bisect가 LLM 가설 뒤집는 케이스 시연
5. **`smoke_test` — 빌드는 성공, 부팅 실패** (게임 빌드 특화) → 빌드 로그는 깨끗, 엔진 부팅 로그에서 실패 검출 → bisect 후보에 에셋 변경 포함 → **사람 승인 게이트** → 승인 시 revert

**Case 4·5가 차별 포인트**. Case 4는 "AI를 맹신하지 않는 시스템", Case 5는 "게임 빌드 도메인 깊이". 두 케이스 모두 면접에서 가장 강력한 시연 자료.

---

## 7. 측정 메트릭

| KPI | 정의 | 시연 목표 |
|-----|------|----------|
| Time-to-green | 실패 감지 → 그린 복구까지 | < 10분 |
| 자동 처리율 | 사람 개입 없이 해결한 비율 | 60% |
| 분류 정확도 | LLM #1 분류 vs 실제 라벨 | > 85% |
| LLM 추측 hit율 | LLM #2의 1순위가 실제 범인일 확률 | > 50% |
| False auto-revert | 잘못된 자동 revert 발생 건수 | 0건 |

`docs/METRICS.md`에 그래프로 시각화. SQLite에서 직접 추출.

---

## 8. 일정 (6일, 일 4시간 기준)

| Day | 산출물 | 핵심 검증 |
|-----|--------|---------|
| 1 | 프로젝트 스켈레톤, 어댑터 인터페이스, 시드 데모 레포 | `npm test` 통과 |
| 2 | Mock CI 러너, Failure Detector, 단순 revert 동작 | Case 1 수동 트리거 시연 |
| 3 | Bisect Engine (LLM 없이 결정론적으로) | Case 2 수동 시연 |
| 4 | LLM #1·#2 통합, Cause Inferer로 bisect 단축 | LLM 단축 효과 측정 |
| 5 | Decision Engine 룰 + Slack HITL (승인 버튼) | Case 3·4 시연 |
| 6 | 시연 영상, README 정리, 메트릭 그래프 | 포트폴리오 완성 |

---

## 9. 포트폴리오 문서 구조

```
project_ai/build-self-healing/
├── README.md                 # 최종 발표용 (Day 6에 정리)
├── docs/
│   ├── HISTORY.md           ★ 매 세션 누적 일지 (수정 X, 누적만)
│   ├── DECISIONS.md         # 의사결정 기록
│   ├── ARCHITECTURE.md      # 시스템 다이어그램
│   └── METRICS.md           # 측정 결과
└── src/
    ├── adapters/  engine/  llm/  policy/
```

### HISTORY.md 운영 규칙

매 세션 종료 시 **추가만, 수정 X**. 형식:

```markdown
## YYYY-MM-DD (Day N): [세션 제목]

### 한 일 (What)
### 막힌 것 (Blockers)
### 결정 (Decisions)
### 측정 (Numbers)
### 다음 (Next)
### 참고 (Refs)
```

**왜 이 형식**: 최종 README는 누적 데이터를 정제해서 만든다. "막힌 것" + "결정" 항목이 면접에서 가장 강력한 답변 소스 — *"처음엔 X로 갔다가 Y 문제로 Z로 바꿨습니다"* 같은 답이 자연스럽게 나온다.

---

## 10. 리스크와 완화

| 리스크 | 완화 |
|---|---|
| Mock CI 러너가 실제 게임 빌드와 거리 있어 보임 | README에 "실제 환경 어댑터 인터페이스 정의됨" 명시, Perforce/Jenkins 스텁 코드 포함 |
| 시연 데이터셋 작아서 메트릭 신뢰성 낮음 | 시드 데이터 50건 이상 누적, 시연 외 무작위 케이스 추가 |
| LLM 비용 폭발 | 캐싱(prompt cache), 분류엔 Haiku, 결정엔 Sonnet 분리 |
| Slack 워크스페이스 셋업 시간 | 무료 워크스페이스 + 시연용 단일 채널, ngrok으로 webhook 받기 |
| 6일 일정 초과 | Day 5 Slack HITL을 텍스트 모킹으로 대체 가능, 영상에서만 실제 슬랙 사용 |

---

## 11. 김우성님 결정 대기 항목 (구현 중 묻기)

1. **실패 분류 택소노미** — `compile/test/flaky/env` 외 게임 특화 카테고리 (asset/shader/editor_crash 등)
2. **Auto-revert 금지 경로** — 어떤 파일은 항상 사람 승인이어야 하는가
3. **Slack 알림 톤·정보량** — 빌드 매니저가 보고 싶은 양·문체 (예: 풀 컨텍스트 vs 1줄 요약)
4. **Flaky 재실행 정책** — 1회? 2회? 다시 실패하면 어떻게?
5. **시드할 4가지 실패 케이스** — 가장 사실적인 게임 빌드 실패 시나리오

---

## 12. 다음 단계

이 스펙 승인 후:

1. `build-self-healing/docs/HISTORY.md` 초기화 + Day 0 항목 작성
2. `writing-plans` 스킬로 Day 1~6 구현 계획 작성
3. Day 1 작업 시작
