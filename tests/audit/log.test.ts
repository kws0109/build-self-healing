import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openAuditDb } from '../../src/audit/db';
import { writeAuditEntry, readRecentEntries } from '../../src/audit/log';

describe('audit log', () => {
  let dir: string;
  let db: ReturnType<typeof openAuditDb>;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'bshs-audit-'));
    db = openAuditDb(join(dir, 'audit.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('writeAuditEntry → readRecentEntries로 조회', () => {
    writeAuditEntry(db, {
      buildId: 'b1',
      stage: 'classify',
      data: { type: 'compile', confidence: 0.95 },
    });
    const rows = readRecentEntries(db, 10);
    expect(rows).toHaveLength(1);
    expect(rows[0].stage).toBe('classify');
    expect(rows[0].data).toEqual({ type: 'compile', confidence: 0.95 });
  });

  it('여러 엔트리 → 최신순으로 정렬', () => {
    writeAuditEntry(db, { buildId: 'b1', stage: 'detect', data: { gate: 'compile' } });
    writeAuditEntry(db, { buildId: 'b1', stage: 'classify', data: { type: 'compile' } });
    writeAuditEntry(db, { buildId: 'b1', stage: 'decide', data: { action: 'auto_revert' } });
    const rows = readRecentEntries(db, 10);
    expect(rows.map(r => r.stage)).toEqual(['decide', 'classify', 'detect']);
  });
});
