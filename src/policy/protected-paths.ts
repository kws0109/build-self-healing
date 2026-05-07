import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import type { ProtectionRules } from '../types.js';

interface RawPolicy {
  always_human_approval: string[];
  auto_revert_allowed: string[];
}

export function loadProtectionRules(path: string): ProtectionRules {
  const raw = yaml.load(readFileSync(path, 'utf8')) as RawPolicy;
  return {
    alwaysHumanApproval: raw.always_human_approval ?? [],
    autoRevertAllowed: raw.auto_revert_allowed ?? [],
  };
}
