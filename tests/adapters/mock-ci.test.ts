import { describe, it, expect, beforeEach } from 'vitest';
import { MockCIProvider } from '../../src/adapters/mock-ci';
import type { BuildEvent } from '../../src/types';

describe('MockCIProvider', () => {
  let ci: MockCIProvider;

  beforeEach(() => {
    ci = new MockCIProvider({
      'badc0de': { failGate: 'compile', logTail: 'error TS1109: Expression expected.' },
      'asseter': { failGate: 'cook', logTail: 'AssetImportError: missing-asset.png not found' },
      'bootbad': { failGate: 'boot', logTail: 'Engine boot failed: PrimaryAssetId invalid' },
    });
  });

  it('성공 sha는 success로 끝남', async () => {
    const id = await ci.triggerBuild('greenSha');
    await ci.runToCompletion(id);
    expect((await ci.getBuildStatus(id)).state).toBe('success');
  });

  it('compile 게이트 실패 sha는 failed/compile로 끝남', async () => {
    const id = await ci.triggerBuild('badc0de');
    await ci.runToCompletion(id);
    const s = await ci.getBuildStatus(id);
    expect(s.state).toBe('failed');
    if (s.state === 'failed') {
      expect(s.gate).toBe('compile');
      expect(s.logTail).toContain('TS1109');
    }
  });

  it('boot 게이트 실패는 부팅 단계에서 발생', async () => {
    const id = await ci.triggerBuild('bootbad');
    await ci.runToCompletion(id);
    const s = await ci.getBuildStatus(id);
    expect(s.state).toBe('failed');
    if (s.state === 'failed') expect(s.gate).toBe('boot');
  });

  it('onWebhook: 빌드 완료 시 핸들러 호출', async () => {
    const events: BuildEvent[] = [];
    ci.onWebhook(e => events.push(e));
    const id = await ci.triggerBuild('badc0de');
    await ci.runToCompletion(id);
    expect(events.length).toBeGreaterThan(0);
    const last = events[events.length - 1];
    expect(last.buildId).toBe(id);
    expect(last.status.state).toBe('failed');
  });
});
