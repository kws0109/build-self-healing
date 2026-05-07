export interface BisectStep {
  sha: string;
  bad: boolean;
}

export interface BisectResult {
  culprit: string;
  steps: BisectStep[];
}

export interface BisectOptions {
  /** LLM #2가 추측한 우선순위 후보 (likelihood 내림차순). */
  priorities?: string[];
}

/**
 * candidates: 시간순 (오래된 → 최신).
 * isBad(sha): 해당 커밋 시점 빌드가 깨지면 true.
 * 가정: 범인 이후 커밋은 모두 bad (단조성). 단조성 깨지면 결과 신뢰성 낮음.
 */
export async function bisect(
  candidates: string[],
  isBad: (sha: string) => Promise<boolean>,
  opts: BisectOptions = {},
): Promise<BisectResult> {
  const steps: BisectStep[] = [];

  // LLM 단축: 1순위가 bad이고 직전이 good이면 즉시 결정
  for (const cand of opts.priorities ?? []) {
    const idx = candidates.indexOf(cand);
    if (idx < 0) continue;
    const bad = await isBad(cand);
    steps.push({ sha: cand, bad });
    if (bad) {
      if (idx === 0) return { culprit: cand, steps };
      const prev = candidates[idx - 1];
      const prevBad = await isBad(prev);
      steps.push({ sha: prev, bad: prevBad });
      if (!prevBad) return { culprit: cand, steps };
      break;
    }
  }

  // 정상 이진탐색
  let lo = 0;
  let hi = candidates.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const sha = candidates[mid];
    const bad = await isBad(sha);
    steps.push({ sha, bad });
    if (bad) hi = mid;
    else lo = mid + 1;
  }
  return { culprit: candidates[lo], steps };
}
