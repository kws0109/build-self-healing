import { createRequire } from 'node:module';

// Vite/Vitest 일부 버전에서 'node:sqlite'의 builtin 인식이 누락 → CommonJS require로 우회.
// 운영 환경(node 직접 실행)에서는 ESM import도 동작하지만 일관성 위해 require 사용.
const nodeRequire = createRequire(import.meta.url);
const { DatabaseSync } = nodeRequire('node:sqlite') as typeof import('node:sqlite');

export type AuditDb = InstanceType<typeof DatabaseSync>;

const DDL_STATEMENTS = [
  'PRAGMA journal_mode = WAL',
  `CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL DEFAULT (datetime('now')),
    build_id TEXT NOT NULL,
    stage TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_audit_build ON audit(build_id)',
];

export function openAuditDb(path: string): AuditDb {
  const db = new DatabaseSync(path);
  for (const sql of DDL_STATEMENTS) {
    db.prepare(sql).run();
  }
  return db;
}
