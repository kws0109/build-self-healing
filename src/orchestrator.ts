import type { CIProvider } from './adapters/ci.js';
import type { VCSProvider } from './adapters/vcs.js';
import type { LLMClient } from './llm/client.js';
import type { SlackSink } from './slack/notifier.js';
import type { ProtectionRules } from './types.js';
import type { AuditDb } from './audit/db.js';
import { Detector, FailureEvent } from './engine/detector.js';
import { bisect } from './engine/bisect.js';
import { decide } from './engine/decision.js';
import { classifyFailure } from './llm/classifier.js';
import { inferCauses } from './llm/cause-inferer.js';
import { composeNotification } from './llm/notifier.js';
import { writeAuditEntry } from './audit/log.js';

export interface OrchestratorOptions {
  vcs: VCSProvider;
  ci: CIProvider;
  llm: LLMClient;
  slack: SlackSink;
  audit: AuditDb;
  rules: ProtectionRules;
  candidateRange: number;
}

// Orchestrator는 컴포넌트 결선만 담당. 새 비즈니스 로직 X.
// 모든 단계는 audit DB에 기록 → Day 6 metrics 스크립트가 추출.
export class Orchestrator {
  private detector: Detector;
  constructor(private opts: OrchestratorOptions) {
    this.detector = new Detector(opts.ci);
    this.detector.onFailure(e => void this.handle(e));
    opts.slack.onApprove(value => void this.onApprove(value));
  }

  private async handle(e: FailureEvent): Promise<void> {
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'detect', data: e });

    const cls = await classifyFailure(this.opts.llm, { gate: e.gate, logTail: e.logTail });
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'classify', data: cls });

    // flaky / env는 cause inference·bisect 모두 우회 (사람 시간 보호)
    if (cls.type === 'flaky' || cls.type === 'env') {
      const decision = decide({ classification: cls, candidates: [], rules: this.opts.rules });
      writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'decide', data: decision });
      return;
    }

    const fromSha = `${e.commit}~${this.opts.candidateRange}`;
    const commits = await this.opts.vcs.listCommitsBetween(fromSha, e.commit);
    const diffs = await Promise.all(commits.map(async c => ({
      sha: c.sha, diff: await this.opts.vcs.getCommitDiff(c.sha),
    })));
    const causes = await inferCauses(this.opts.llm, { logTail: e.logTail, diffs });
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'cause_infer', data: causes });

    let bisectedCulprit: string | undefined;
    if (commits.length > 1) {
      const result = await bisect(commits.map(c => c.sha), async sha => {
        const id = await this.opts.ci.triggerBuild(sha);
        await pollUntilDone(this.opts.ci, id);
        return (await this.opts.ci.getBuildStatus(id)).state === 'failed';
      }, { priorities: causes.map(c => c.sha) });
      bisectedCulprit = result.culprit;
      writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'bisect_step', data: result });
    }

    const candidates = commits.map(c => ({
      sha: c.sha,
      likelihood: causes.find(x => x.sha === c.sha)?.likelihood ?? 0.5,
      reason: '',
      changedFiles: c.changedFiles,
    }));
    const decision = decide({ classification: cls, candidates, bisectedCulprit, rules: this.opts.rules });
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'decide', data: decision });

    const msg = await composeNotification(this.opts.llm, {
      decision, classification: cls, gate: e.gate, buildId: e.buildId,
      commitMessage: commits.find(c => c.sha === decision.targetSha)?.message,
    });
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'notify', data: { msg, decision } });

    if (decision.action === 'auto_revert' && decision.targetSha) {
      const pr = await this.opts.vcs.createRevertPR(decision.targetSha, {
        title: `Auto-revert ${decision.targetSha.slice(0, 7)}`,
        body: decision.reason,
        branch: `auto/revert-${decision.targetSha.slice(0, 7)}`,
      });
      writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'revert_pr', data: pr });
      await this.opts.slack.send({ text: `${msg}\n자동 revert PR: ${pr.url}` });
    } else if (decision.action === 'request_approval' && decision.targetSha) {
      await this.opts.slack.send({ text: msg, approveValue: decision.targetSha });
    } else {
      await this.opts.slack.send({ text: msg });
    }
  }

  private async onApprove(targetSha: string): Promise<void> {
    writeAuditEntry(this.opts.audit, { buildId: 'manual', stage: 'approval', data: { targetSha } });
    const pr = await this.opts.vcs.createRevertPR(targetSha, {
      title: `Approved revert ${targetSha.slice(0, 7)}`,
      body: 'human-approved',
      branch: `manual/revert-${targetSha.slice(0, 7)}`,
    });
    writeAuditEntry(this.opts.audit, { buildId: 'manual', stage: 'revert_pr', data: pr });
  }
}

// 실 환경(Jenkins/GitHub Actions)에서는 polling 필요. Mock CI는 즉시 결정.
async function pollUntilDone(ci: CIProvider, id: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    const s = await ci.getBuildStatus(id);
    if (s.state === 'success' || s.state === 'failed') return;
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('build poll timeout');
}
