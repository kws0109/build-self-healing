# Build Self-Healing System

> 게임 빌드 파이프라인에서 빌드 실패 발생 시 원인 ChangeList를 자동으로 식별·격리(revert)하여 그린 상태로 복구하는 시스템.

**상태**: Day 0 — 설계 완료, 구현 진입 예정 (2026-05-06)

---

## 핵심 컨셉

- **수정이 아닌 격리(revert)** — 산업계 합의 (Google Build Cop 외)
- **AI Agent 멀티스텝 의사결정** — 분류 → 원인 추론 → bisect → 결정 → 알림
- **HITL (사람 승인 루프)** — 자동/수동 영역 명시 분리, 신뢰성·통제 가능성 확보
- **결정론과 LLM 분리** — bisect는 결정론적, LLM은 3지점 (분류·추론·작성)

## 문서

| 문서 | 용도 |
|---|---|
| [`docs/HISTORY.md`](docs/HISTORY.md) | 매 세션 누적 작업 일지 (수정 X, 누적만) |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | 의사결정 기록 (왜 X 대신 Y) |
| `docs/ARCHITECTURE.md` | 시스템 아키텍처 (Day 1+에 작성) |
| `docs/METRICS.md` | 측정 결과 (Day 6에 작성) |
| 설계 스펙 | `../docs/superpowers/specs/2026-05-06-build-self-healing-design.md` |

## 채용 공고 정합성 (매드엔진 AI 기술 센터, AX팀)

| 평가축 | 본 시스템 대응 |
|---|---|
| LLM, AI Agent, 자동화 워크플로우 | LLM 3지점 + 멀티스텝 의사결정 |
| 정착(adoption) > 체험 | 측정 KPI(Time-to-green 등) 누적 |
| 권한·신뢰성·통제 가능성 | HITL 분기, 보호 경로 정책 |
| 직군 다리 (PM/QA/아트/개발/운영) | 빌드 깨짐은 전사 영향 |
| 게임 개발 도메인 이해 | 7년 QA + 빌드 매니저 지원 경력 반영 |

## 진행 일정

| Day | 산출물 |
|-----|--------|
| 0 ✅ | 설계 완료 |
| 1 | 스켈레톤, 어댑터 인터페이스, 시드 데모 레포 |
| 2 | Mock CI 러너, Failure Detector, 단순 revert |
| 3 | Bisect Engine (결정론) |
| 4 | LLM 통합 (#1, #2) |
| 5 | Decision Engine + Slack HITL |
| 6 | 시연 영상, README 정리, 메트릭 그래프 |

## 개발자

- **김우성** (kws0553@gmail.com) — 게임 QA 7년 + AI 코딩 에이전트 활용
- 본 프로젝트는 Claude Code와 협업으로 개발되었습니다.
