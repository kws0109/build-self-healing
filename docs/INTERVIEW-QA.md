# 면접 Q&A 매핑 — Build Self-Healing System

> 게임사 AX팀 직무 면접 대비 자료. 질문 → 답변 핵심 → 인용 자료(파일·DECISIONS·HISTORY 항목) 1:1 매핑.
> 외우는 답변이 아니라, 면접 자리에서 파일·git을 직접 열어 보여줄 수 있는 자료의 색인.

## 🎯 색인 (질문 카테고리 7개)

1. [왜 이 주제?](#1-왜-이-주제) — 동기·차별성
2. [AI를 어디에 쓰고 어디에 안 쓸지](#2-ai를-어디에-쓰고-어디에-안-쓸지)
3. [통제 가능성·신뢰성 어떻게 확보?](#3-통제-가능성신뢰성-어떻게-확보)
4. [도메인 깊이가 어디 반영?](#4-도메인-깊이가-어디-반영)
5. [막힌 점은 어떻게 풀었나?](#5-막힌-점은-어떻게-풀었나)
6. [운영(adoption) 측면 고려는?](#6-운영adoption-측면-고려는)
7. [다회사·확장성은?](#7-다회사확장성은)

추가 카테고리:
- [코드 품질·테스트 전략](#8-코드-품질테스트-전략)
- [LLM 비용·캐시 전략](#9-llm-비용캐시-전략)
- [한계와 향후 작업](#10-한계와-향후-작업)

---

## 1) 왜 이 주제?

**예상 질문**: "포트폴리오 주제로 왜 Build Self-Healing을 골랐나요?"

**답변 핵심 (3 줄)**:
- 본인 의지: 빌드 매니저 업무도 지원하고 있어서 직접 풀고 싶은 페인포인트.
- 차별성: 일반 AI 부트캠프 데모와 가장 안 겹침. ChatGPT 데모와 차별 강함.
- AI Agent 키워드 자연 정합: 멀티스텝 자율 의사결정 구조가 자연스러움.

**인용 자료**:
- `docs/DECISIONS.md` D-001 (포트폴리오 주제 선택 + 다른 후보 3개 기각 이유)
- `docs/HISTORY.md` Day 0 (브레인스토밍 5턴 진행 기록)

---

## 2) AI를 어디에 쓰고 어디에 안 쓸지

**예상 질문**: "왜 LLM을 시스템 전체에 안 두고 3지점만?"

**답변 핵심 (4 줄)**:
- LLM은 자연어 분류·의미 추론·사람용 메시지 작성 — 강점 영역.
- bisect, decision, audit는 결정론 — LLM이 끼면 디버깅 지옥.
- "AI를 어디에 안 쓸지를 안다"는 시그널이 면접 평가에서 더 강함.
- 비용·지연 통제: LLM 호출 횟수 예측 가능.

**인용 자료**:
- `docs/DECISIONS.md` D-003 (LLM 3지점 한정 + 비결정론 영역 분리)
- `docs/ARCHITECTURE.md` "LLM이 들어가는 정확한 3지점" + "그 외는 결정론"
- `src/engine/bisect.ts` (결정론 이진탐색) vs `src/llm/cause-inferer.ts` (LLM 추론)
- **시연 자료**: Case 4 — LLM이 c3을 1순위로 추측하지만 결정론적 bisect가 c2를 식별. (`tests/e2e/case4-llm-overruled.test.ts`)

---

## 3) 통제 가능성·신뢰성 어떻게 확보?

**예상 질문**: "AI 에이전트가 잘못된 자동 동작을 하지 않게 어떻게 막나요?"

**답변 핵심 (5 룰)**:
1. **HITL 4 룰**: smoke_test/asset/editor_crash 항상 사람 승인 + 보호경로 변경 항상 승인
2. **보호 경로 정책 17 패턴**: 빌드/배포 스크립트·Unreal 엔진 핵심·라이브 운영 데이터
3. **LLM 불확실성 흡수**: confidence < 0.5 → request_approval (시스템 전반 0.5 임계값 일관)
4. **감사 추적성**: 모든 단계 8 stage SQLite 누적 → "왜 이 결정 했나?" 사후 추적 가능
5. **결정론 우위**: bisect는 결정론, LLM `priorities`는 단축 힌트일 뿐 — 잘못된 LLM 추측이 최종 결정 못 뒤집음

**인용 자료**:
- `src/engine/decision.ts` (룰 7개)
- `policy/protected-paths.yaml` (D-007, 17 패턴)
- `docs/DECISIONS.md` D-002 ("수정이 아닌 격리"), D-006 (asset/editor_crash 정책 일관성), D-009 (LLM calibration)
- `docs/ARCHITECTURE.md` "신뢰성 / 통제 가능성 메커니즘"
- **시연**: Case 5 (smoke_test → 승인 버튼 → 승인 시 revert)

---

## 4) 도메인 깊이가 어디 반영?

**예상 질문**: "게임 개발 도메인 이해는 어디서 드러나나요?"

**답변 핵심 (4 곳)**:
1. **빌드 게이트 4단계 모델**: compile → cook → boot → smoke. 일반 SW 빌드 시스템은 [1]까지만.
2. **`smoke_test` 카테고리**: "Build success ≠ Shippable" 게임 산업 고유 사실. Case 5 시연.
3. **도메인 보호 경로 13개**: Unreal `Source/*Game/`·`Plugins/`·`Config/Default*.ini` + 라이브 `migrations/`·`Config/Live*.ini`. 펄어비스 7년 경험.
4. **few-shot 도메인 예시**: Classifier 시스템 프롬프트에 `PrimaryAssetId invalid` (cook→editor_crash), `LoadObject failed sprite` (boot→smoke_test) 두 개.

**인용 자료**:
- `docs/DECISIONS.md` D-005 (4-게이트 + smoke_test 카테고리), D-007 (도메인 경로 17개), D-008 (Classifier few-shot)
- `policy/protected-paths.yaml` (작성 근거 코멘트 포함)
- `src/llm/classifier.ts` SYSTEM_PROMPT (도메인 예시)
- `tests/e2e/case5-smoke-test.test.ts` (Case 5)

---

## 5) 막힌 점은 어떻게 풀었나?

**예상 질문**: "이 프로젝트에서 가장 어려웠던 부분은?"

**답변 핵심 (4 건, HISTORY 누적)**:

| Day | 막힌 것 | 해결 |
|---|---|---|
| 1 | better-sqlite3 네이티브 빌드 ECONNRESET (Node header 다운로드 실패) | `node:sqlite` 빌트인으로 교체 — 부수효과로 "외부 의존성 최소화" 시그널 획득 |
| 2 | DDL 일괄 실행이 보안 훅 false positive (셸 명령 패턴 매치) | DDL 단위 분리 + `prepare(sql).run()` 패턴 |
| 2 | Vite/Vitest의 `node:sqlite` builtin 미인식 | `createRequire` ESM-안-CommonJS 우회 (vitest.config 미오염) |
| 4 | SDK 0.30.1 타입 누락 (cache_control + 네트워크 차단으로 업그레이드 실패) | 좁은 type cast 1지점, SDK 업그레이드는 차후 작업 |

**인용 자료**:
- `docs/HISTORY.md` 각 Day "막힌 것" 섹션 (시간순 기록)
- `docs/HISTORY.md` "6일 누적 회고 → 막힌 점 → 해결" 표

**임팩트 시그널**: 4건 모두 부정직하게 숨길 수 있었지만 HISTORY에 그대로 기록 → "측정·기록 기반 사고" 진정성.

---

## 6) 운영(adoption) 측면 고려는?

**예상 질문**: "정착(adoption) > 체험을 어떻게 보장하나요?"

**답변 핵심 (4 곳)**:
1. **측정 가능 KPI 5종**: Time-to-green, 자동 처리율, False auto-revert, LLM 추측 hit율, 분류 정확도. `npm run metrics` 한 줄로 JSON 추출.
2. **Slack 톤 = 빌드 매니저 협업 자료**: 1줄 헤더 + 해시태그 4종. 새벽 3시 5초 룰. Slack 검색 `#approval-needed`로 주간 승인 이력 자동 집계.
3. **외부 의존성 최소화**: 네이티브 빌드 0 (`node:sqlite`), 자체 glob 매처. 운영 PC 셋업 시간 단축.
4. **감사 추적성**: 모든 단계 8 stage SQLite 누적. 사후 분석 가능.

**인용 자료**:
- `docs/METRICS.md` + `scripts/extract-metrics.ts`
- `docs/DECISIONS.md` D-010 (Slack 톤 + 김우성 빌드 매니저 협업 경험)
- `docs/ARCHITECTURE.md` "의존성 최소화 (운영 친화)" 섹션

---

## 7) 다회사·확장성은?

**예상 질문**: "다른 게임사에도 적용 가능한가요?"

**답변 핵심**:
- **어댑터 인터페이스**: VCSProvider (Git 구현 + Perforce 스텁), CIProvider (Mock 구현 + Jenkins 스텁) — 새 환경 적용 시 어댑터만 구현하면 핵심 로직 변경 0.
- **인터페이스 정의됨, 구현은 견적 명시**: Perforce ~8h, Jenkins ~6h, GitHub Actions ~4h.
- **YAML 정책 분리**: `policy/protected-paths.yaml` 회사별 게임 프로젝트 구조에 맞게 변경 가능 (코드 변경 X).

**인용 자료**:
- `src/adapters/vcs.ts` (VCSProvider 인터페이스 + GitVCSProvider)
- `src/adapters/perforce-stub.ts` (확장 포인트 명시)
- `src/adapters/ci.ts`, `src/adapters/jenkins-stub.ts`
- `docs/ARCHITECTURE.md` "어댑터 인터페이스" 표
- `docs/DECISIONS.md` D-004 (Git 시연 + Perforce 인터페이스만)

---

## 8) 코드 품질·테스트 전략

**예상 질문**: "테스트 35건 어떻게 분배했나요?"

**답변 핵심**:
- 단위 28건: 어댑터·엔진·LLM 모듈별 결정론 검증
- e2e 5건: Case 1·2·3·4·5 시연 시나리오 직접 통과
- 통합 2건: audit log
- **TDD 일관**: 모든 테스트 "실패 → 구현 → 통과 → 커밋" 흐름. 39 커밋 = 35 테스트 + 4 문서/설정.
- LLM 호출 외부 의존: `FakeLLMClient` 더블로 결정화 → 테스트 외부 호출 0건.

**인용 자료**:
- `git log --oneline | head -20` (커밋이 Task와 1:1 매핑)
- `src/llm/client.ts` `FakeLLMClient`
- `vitest.config.ts` (30s timeout, ESM 친화)

---

## 9) LLM 비용·캐시 전략

**예상 질문**: "LLM 비용은 어떻게 통제하나요?"

**답변 핵심**:
- **모델 분리**: 분류는 Haiku 4.5 (~$0.0005/회), 추론·작성은 Sonnet 4.6 (~$0.005/회). 빈도 높은 분류에 저비용 모델.
- **프롬프트 캐시**: 시스템 프롬프트에 `cache_control: ephemeral` — Sonnet은 cache hit 가능 (~0.1× 비용).
- **정직한 한계**: Haiku 4.5는 캐시 최소 prefix 4096토큰. 분류 프롬프트는 ~330 토큰이라 hit 안 됨 — HISTORY에 명시.
- **호출 횟수 예측 가능**: 빌드 1건당 분류 1회 + 추론 1회 + 알림 작성 1회 = 3회. 운영 비용 견적 명확.

**인용 자료**:
- `src/llm/client.ts` (모델 매핑 + ephemeral cache)
- `docs/DECISIONS.md` D-008 ("캐시 효과 인지" 섹션 — Haiku 4.5 미달 정직 명시)
- `docs/HISTORY.md` Day 4 "측정"

---

## 10) 한계와 향후 작업

**예상 질문**: "이 시스템의 한계는?"

**답변 핵심 (4건, README "한계" 섹션 그대로)**:
1. **실 게임 엔진 빌드 시연 X** — Mock CI로 4-게이트 시뮬레이션. CIProvider 어댑터만 구현하면 실 환경 적용 가능 (Jenkins ~6h, GitHub Actions ~4h).
2. **Perforce 미구현** — 인터페이스만. 다회사 이식성 명시 목적, 실 구현 ~8h.
3. **시연 데이터 5종은 통계적 의미 없음** — 면접 시연 용도. 실 환경 적용 시 자동 처리율은 카테고리 분포에 따름.
4. **Slack 실 워크스페이스 시연 미포함** — `BoltSlackSink` 인터페이스만, 데모는 `StdoutSlackSink` 모킹.

**임팩트 시그널**: 한계를 README 첫 화면에서 노출 → "정직한 측정·기록 기반 사고" 일관.

**인용 자료**:
- `README.md` "한계 (정직하게)" 섹션
- `docs/HISTORY.md` Day 6 "Mock CI 한계·Perforce 미구현·시연 데이터 한계 명시"

---

## 면접 시연 시 사용 가능한 명령어

면접 자리에서 노트북·태블릿으로 직접 보여줄 수 있는 명령어:

```bash
# 1. 39 커밋 history 보여주기
git log --oneline

# 2. 35/35 테스트 통과
npm test

# 3. KPI 추출
npm run metrics

# 4. Slack 메시지 톤 시연 (Case 5 e2e 출력에 mock 메시지 노출됨)
npx vitest run tests/e2e/case5-smoke-test.test.ts

# 5. 의사결정 기록 직접 보여주기
cat docs/DECISIONS.md
```

GitHub 링크 직접 첨부 시 채용담당자가 직접 볼 수 있음:
- https://github.com/kws0109/build-self-healing
