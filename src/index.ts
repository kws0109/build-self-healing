import 'dotenv/config';
import { GitVCSProvider } from './adapters/vcs.js';
import { MockCIProvider } from './adapters/mock-ci.js';
import { AnthropicLLMClient } from './llm/client.js';
import { StdoutSlackSink, BoltSlackSink, SlackSink } from './slack/notifier.js';
import { openAuditDb } from './audit/db.js';
import { loadProtectionRules } from './policy/protected-paths.js';
import { Orchestrator } from './orchestrator.js';

async function main(): Promise<void> {
  const useMock = process.env.USE_SLACK_MOCK !== 'false';
  const vcs = new GitVCSProvider(process.env.REPO_PATH ?? './demo-repo');
  const ci = new MockCIProvider({});
  const llm = new AnthropicLLMClient();
  const slack: SlackSink = useMock
    ? new StdoutSlackSink()
    : new BoltSlackSink({
        token: process.env.SLACK_BOT_TOKEN ?? '',
        signingSecret: process.env.SLACK_SIGNING_SECRET ?? '',
        channel: process.env.SLACK_CHANNEL_ID ?? '',
      });
  if (slack.start) await slack.start();
  const audit = openAuditDb('./audit.db');
  const rules = loadProtectionRules('./policy/protected-paths.yaml');
  new Orchestrator({ vcs, ci, llm, slack, audit, rules, candidateRange: 5 });
  console.log('build-self-healing: orchestrator started.');
}

main().catch(err => { console.error(err); process.exit(1); });
