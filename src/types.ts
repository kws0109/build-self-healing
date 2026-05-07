export type FailureType =
  | 'compile'
  | 'test'
  | 'flaky'
  | 'env'
  | 'asset'
  | 'shader'
  | 'editor_crash'
  | 'smoke_test';

export type BuildGate = 'compile' | 'cook' | 'boot' | 'smoke';

export interface Commit {
  sha: string;
  author: string;
  message: string;
  changedFiles: string[];
  timestamp: string;
}

export interface CommitDiff {
  sha: string;
  diff: string;
}

export interface PRMeta {
  title: string;
  body: string;
  branch: string;
}

export interface PRInfo {
  number: number;
  url: string;
  branch: string;
}

export interface ProtectionRules {
  alwaysHumanApproval: string[];
  autoRevertAllowed: string[];
}

export type BuildId = string;

export type BuildStatus =
  | { state: 'queued' }
  | { state: 'running'; gate: BuildGate }
  | { state: 'success' }
  | { state: 'failed'; gate: BuildGate; logTail: string };

export interface BuildEvent {
  buildId: BuildId;
  commit: string;
  status: BuildStatus;
}

export interface ClassificationResult {
  type: FailureType;
  confidence: number;
  reason: string;
}

export interface CauseCandidate {
  sha: string;
  likelihood: number;
  reason: string;
}

export interface DecisionResult {
  action: 'auto_revert' | 'request_approval' | 'ignore' | 'retry';
  targetSha?: string;
  reason: string;
}
