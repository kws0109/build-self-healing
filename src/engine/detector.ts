import type { CIProvider } from '../adapters/ci.js';
import type { BuildEvent, BuildGate } from '../types.js';

export interface FailureEvent {
  buildId: string;
  commit: string;
  gate: BuildGate;
  logTail: string;
}

export class Detector {
  private listeners: Array<(e: FailureEvent) => void> = [];

  constructor(private ci: CIProvider) {
    this.ci.onWebhook(event => this.handle(event));
  }

  onFailure(handler: (e: FailureEvent) => void): void {
    this.listeners.push(handler);
  }

  private handle(event: BuildEvent): void {
    if (event.status.state !== 'failed') return;
    const fe: FailureEvent = {
      buildId: event.buildId,
      commit: event.commit,
      gate: event.status.gate,
      logTail: event.status.logTail,
    };
    for (const h of this.listeners) h(fe);
  }
}
