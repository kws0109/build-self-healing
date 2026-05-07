import { describe, it, expect } from 'vitest';
import { decide } from '../../src/engine/decision';
import type { ClassificationResult, ProtectionRules } from '../../src/types';

const rules: ProtectionRules = {
  alwaysHumanApproval: ['main/**', 'infra/**'],
  autoRevertAllowed: ['src/**'],
};

const cand = (sha: string, paths: string[] = ['src/util.ts'], like = 0.9) => ({
  sha, likelihood: like, reason: 'r', changedFiles: paths,
});

describe('decide', () => {
  it('compile + 1 CL + likelihood ≥0.8 + 안전 경로 → auto_revert', () => {
    const cls: ClassificationResult = { type: 'compile', confidence: 0.95, reason: 'r' };
    const r = decide({ classification: cls, candidates: [cand('c1')], rules });
    expect(r.action).toBe('auto_revert');
    expect(r.targetSha).toBe('c1');
  });

  it('flaky + confidence ≥0.8 → retry', () => {
    const r = decide({
      classification: { type: 'flaky', confidence: 0.85, reason: '' },
      candidates: [cand('c1')], rules,
    });
    expect(r.action).toBe('retry');
  });

  it('env → ignore', () => {
    const r = decide({
      classification: { type: 'env', confidence: 0.9, reason: '' },
      candidates: [cand('c1')], rules,
    });
    expect(r.action).toBe('ignore');
  });

  it('smoke_test → 항상 request_approval', () => {
    const r = decide({
      classification: { type: 'smoke_test', confidence: 0.9, reason: '' },
      candidates: [cand('c1')], rules,
    });
    expect(r.action).toBe('request_approval');
  });

  it('asset, editor_crash → 항상 request_approval', () => {
    for (const t of ['asset', 'editor_crash'] as const) {
      const r = decide({
        classification: { type: t, confidence: 0.9, reason: '' },
        candidates: [cand('c1')], rules,
      });
      expect(r.action).toBe('request_approval');
    }
  });

  it('보호 경로 변경 포함 → request_approval', () => {
    const r = decide({
      classification: { type: 'compile', confidence: 0.95, reason: '' },
      candidates: [cand('c1', ['infra/build.yml'])], rules,
    });
    expect(r.action).toBe('request_approval');
  });

  it('confidence < 0.5 → request_approval', () => {
    const r = decide({
      classification: { type: 'compile', confidence: 0.3, reason: '' },
      candidates: [cand('c1')], rules,
    });
    expect(r.action).toBe('request_approval');
  });

  it('여러 CL이지만 bisect로 1개 좁힘 → request_approval (사람 검증)', () => {
    const r = decide({
      classification: { type: 'compile', confidence: 0.9, reason: '' },
      candidates: [cand('c1'), cand('c2')],
      bisectedCulprit: 'c2',
      rules,
    });
    expect(r.action).toBe('request_approval');
    expect(r.targetSha).toBe('c2');
  });
});
