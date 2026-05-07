import type { CIProvider } from './ci.js';
import type { BuildId, BuildStatus, BuildEvent, BuildGate } from '../types.js';
import { randomUUID } from 'node:crypto';

interface FailSpec {
  failGate: BuildGate;
  logTail: string;
}

interface BuildState {
  id: BuildId;
  commit: string;
  status: BuildStatus;
  log: string;
}

export class MockCIProvider implements CIProvider {
  private builds = new Map<BuildId, BuildState>();
  private handlers: Array<(e: BuildEvent) => void> = [];

  constructor(private failMap: Record<string, FailSpec> = {}) {}

  async triggerBuild(commit: string): Promise<BuildId> {
    const id = randomUUID();
    this.builds.set(id, { id, commit, status: { state: 'queued' }, log: '' });
    this.emit(id);
    return id;
  }

  async getBuildStatus(id: BuildId): Promise<BuildStatus> {
    const b = this.builds.get(id);
    if (!b) throw new Error(`unknown build: ${id}`);
    return b.status;
  }

  async getBuildLog(id: BuildId): Promise<string> {
    const b = this.builds.get(id);
    if (!b) throw new Error(`unknown build: ${id}`);
    return b.log;
  }

  onWebhook(handler: (event: BuildEvent) => void): void {
    this.handlers.push(handler);
  }

  // 테스트 편의: 빌드를 즉시 끝까지 진행한다.
  async runToCompletion(id: BuildId): Promise<void> {
    const b = this.builds.get(id);
    if (!b) throw new Error(`unknown build: ${id}`);
    const fail = this.failMap[b.commit];
    const order: BuildGate[] = ['compile', 'cook', 'boot', 'smoke'];
    for (const gate of order) {
      b.status = { state: 'running', gate };
      b.log += `[${gate}] running on ${b.commit}\n`;
      this.emit(id);
      if (fail && fail.failGate === gate) {
        b.log += fail.logTail + '\n';
        b.status = { state: 'failed', gate, logTail: fail.logTail };
        this.emit(id);
        return;
      }
    }
    b.status = { state: 'success' };
    b.log += '[done] all gates green\n';
    this.emit(id);
  }

  private emit(id: BuildId) {
    const b = this.builds.get(id);
    if (!b) return;
    const event: BuildEvent = { buildId: id, commit: b.commit, status: b.status };
    for (const h of this.handlers) h(event);
  }
}
