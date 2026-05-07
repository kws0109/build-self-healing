# 측정 결과

## KPI 정의 (spec §7)

| KPI | 정의 | 시연 목표 |
|---|---|---|
| Time-to-green | detect 이벤트 → revert_pr 이벤트 시각 차 | < 10분 |
| 자동 처리율 | auto_revert / (auto_revert + request_approval) | 60% |
| 분류 정확도 | 시드 라벨 vs LLM #1 분류 일치율 | > 85% |
| LLM 추측 hit율 | LLM #2 1순위가 실제 범인일 확률 | > 50% |
| False auto-revert | 잘못된 자동 revert 건수 | 0건 |

## 추출 방법

```
npm run metrics
```

audit DB의 `detect` / `revert_pr` / `decide` 단계 로그를 빌드별로 묶어 계산.

스크립트는 `scripts/extract-metrics.ts`. JSON 출력으로 파이프 가능 (대시보드·주간 리포트에 직접 사용).

## 시연 결과 (Day 6 측정 — 시드 데이터 5종)

| KPI | 측정값 | 목표 | 비고 |
|---|---|---|---|
| Time-to-green (avg) | TBD | < 10min | Mock CI 빌드 시간 30s 가정 |
| 자동 처리율 | TBD | 60% | Case 1만 자동 — 5개 중 1개 (20%) |
| 분류 정확도 | TBD (Fake LLM) | 85% | Fake 사용 시 100% (자명) |
| LLM 추측 hit율 | TBD | 50% | Case 4가 의도적 miss |
| False auto-revert | 0 | 0 | 룰로 차단됨 |

> **현실 노트**: 시드 데이터 5종은 면접 시연 용도이며 통계적 의미는 없음. 실 게임 빌드 환경에 적용 시 자동 처리율은 카테고리 분포에 따라 결정 (compile/test 다수 환경에서 ~50%, smoke_test 다수 환경에서 ~10%).
