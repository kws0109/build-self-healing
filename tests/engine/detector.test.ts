import { describe, it, expect } from 'vitest';
import { MockCIProvider } from '../../src/adapters/mock-ci';
import { Detector, FailureEvent } from '../../src/engine/detector';

describe('Detector', () => {
  it('실패 이벤트만 onFailure로 통과 (성공·러닝은 무시)', async () => {
    const ci = new MockCIProvider({ 'badc0de': { failGate: 'compile', logTail: 'error TS1109' } });
    const detector = new Detector(ci);
    const captured: FailureEvent[] = [];
    detector.onFailure(e => captured.push(e));

    const okId = await ci.triggerBuild('greenSha');
    await ci.runToCompletion(okId);
    const failId = await ci.triggerBuild('badc0de');
    await ci.runToCompletion(failId);

    expect(captured.length).toBe(1);
    expect(captured[0].commit).toBe('badc0de');
    expect(captured[0].gate).toBe('compile');
    expect(captured[0].logTail).toContain('TS1109');
  });

  it('boot/smoke 게이트 실패도 통과 (4-게이트 모두 모니터링)', async () => {
    const ci = new MockCIProvider({ 'bootbad': { failGate: 'boot', logTail: 'Engine boot failed' } });
    const detector = new Detector(ci);
    const captured: FailureEvent[] = [];
    detector.onFailure(e => captured.push(e));
    const id = await ci.triggerBuild('bootbad');
    await ci.runToCompletion(id);
    expect(captured.length).toBe(1);
    expect(captured[0].gate).toBe('boot');
  });
});
