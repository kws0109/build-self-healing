import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { loadProtectionRules } from '../../src/policy/protected-paths';

describe('loadProtectionRules', () => {
  it('YAML을 ProtectionRules로 로드 (snake_case→camelCase)', () => {
    const rules = loadProtectionRules(join(process.cwd(), 'policy/protected-paths.yaml'));
    expect(rules.alwaysHumanApproval).toContain('main/**');
    expect(rules.autoRevertAllowed).toContain('src/**');
  });

  it('도메인 경로 포함 (김우성님 결정)', () => {
    const rules = loadProtectionRules(join(process.cwd(), 'policy/protected-paths.yaml'));
    // 빌드/배포 스크립트
    expect(rules.alwaysHumanApproval).toContain('BuildScripts/**');
    // Unreal 엔진 핵심
    expect(rules.alwaysHumanApproval).toContain('Source/*Game/**');
    expect(rules.alwaysHumanApproval).toContain('Plugins/**');
    // 라이브 운영
    expect(rules.alwaysHumanApproval).toContain('migrations/**');
  });
});
