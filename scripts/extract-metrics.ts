import { openAuditDb } from '../src/audit/db.js';
import { readRecentEntries } from '../src/audit/log.js';

const db = openAuditDb('./audit.db');
const entries = readRecentEntries(db, 500);

// 빌드별 그룹화
const byBuild = new Map<string, typeof entries>();
for (const e of entries) {
  const arr = byBuild.get(e.buildId) ?? [];
  arr.push(e);
  byBuild.set(e.buildId, arr);
}

const timeToGreenSamples: number[] = [];
let autoCount = 0;
let manualCount = 0;
let ignoreCount = 0;

for (const [, arr] of byBuild) {
  arr.sort((a, b) => a.id - b.id);
  const detect = arr.find(e => e.stage === 'detect');
  const revert = arr.find(e => e.stage === 'revert_pr');
  if (detect && revert) {
    const dt = new Date(revert.ts).getTime() - new Date(detect.ts).getTime();
    timeToGreenSamples.push(dt / 1000);
  }
  const decision = arr.find(e => e.stage === 'decide');
  if (decision) {
    const action = (decision.data as { action?: string }).action;
    if (action === 'auto_revert') autoCount++;
    else if (action === 'request_approval') manualCount++;
    else if (action === 'ignore' || action === 'retry') ignoreCount++;
  }
}

const total = autoCount + manualCount;
const autoRate = total === 0 ? 0 : autoCount / total;
const avgTtg = timeToGreenSamples.length === 0
  ? 0
  : timeToGreenSamples.reduce((s, x) => s + x, 0) / timeToGreenSamples.length;

console.log(JSON.stringify({
  builds: byBuild.size,
  autoRevertCount: autoCount,
  approvalRequestCount: manualCount,
  ignoredOrRetried: ignoreCount,
  autoRevertRate: autoRate,
  avgTimeToGreenSec: avgTtg,
}, null, 2));
