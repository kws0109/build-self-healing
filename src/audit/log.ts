import type { AuditDb } from './db.js';

export type AuditStage =
  | 'detect'
  | 'classify'
  | 'bisect_step'
  | 'cause_infer'
  | 'decide'
  | 'notify'
  | 'revert_pr'
  | 'approval'
  | 'metric';

export interface AuditEntry {
  buildId: string;
  stage: AuditStage;
  data: unknown;
}

export interface AuditRow {
  id: number;
  ts: string;
  buildId: string;
  stage: AuditStage;
  data: unknown;
}

export function writeAuditEntry(db: AuditDb, e: AuditEntry): void {
  db.prepare('INSERT INTO audit (build_id, stage, data_json) VALUES (?, ?, ?)').run(
    e.buildId,
    e.stage,
    JSON.stringify(e.data),
  );
}

export function readRecentEntries(db: AuditDb, limit: number): AuditRow[] {
  const rows = db.prepare(
    'SELECT id, ts, build_id, stage, data_json FROM audit ORDER BY id DESC LIMIT ?',
  ).all(limit) as Array<{
    id: number;
    ts: string;
    build_id: string;
    stage: string;
    data_json: string;
  }>;
  return rows.map(r => ({
    id: r.id,
    ts: r.ts,
    buildId: r.build_id,
    stage: r.stage as AuditStage,
    data: JSON.parse(r.data_json),
  }));
}
