# Build Self-Healing System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 게임 빌드 파이프라인에서 빌드 실패 시 원인 ChangeList를 자동 식별·격리(revert)하여 그린 상태로 복구하는 AI Agent 시스템을 6일×4시간(=24h) 안에 구현하고 시연 5종을 갖춘 포트폴리오 형태로 마무리한다.

**Architecture:** CI Webhook → Failure Detector → Failure Classifier (LLM #1) → Bisect Engine (결정론) ↔ Cause Inferer (LLM #2) → Decision Engine (룰) → Slack Notifier (LLM #3) → Audit Log. 어댑터 패턴으로 VCS(Git/Perforce-stub), CI(Mock/Jenkins-stub) 분리. LLM은 정확히 3지점에만, bisect 자체는 결정론적 이진탐색.

**Tech Stack:** TypeScript, Node.js 22 LTS, Vitest (테스트), Anthropic SDK (`@anthropic-ai/sdk`), `simple-git` (VCS), better-sqlite3 (audit log), js-yaml (정책), Express (webhook receiver), Slack Bolt SDK (Day 5에서 텍스트 모킹으로 대체 가능).

**작업 디렉터리:** 모든 구현은 `build-self-healing/` 하위에서 진행한다. 본 plan 파일은 `project_ai/docs/superpowers/plans/`에 위치하지만, 모든 상대 경로는 `build-self-healing/`을 루트로 한다고 가정한다(예: `src/types.ts` = `build-self-healing/src/types.ts`).

**누적 일지 규약:** 매 Day 종료 시 `build-self-healing/docs/HISTORY.md`에 한 일/막힌 것/결정/측정/다음/참고 6개 섹션으로 항목 추가. 기존 항목 수정 금지.

**보안 원칙:** 모든 외부 프로세스 호출은 `spawnSync(cmd, args[])` 형태(셸 미경유). 셸 문자열 보간 금지.

---

## File Structure (Day 1에 확정)

```
build-self-healing/
├── package.json, tsconfig.json, vitest.config.ts, .gitignore, .env.example
├── policy/
│   └── protected-paths.yaml
├── demo-repo/                         (gitignored, scripts/seed-demo-repo.ts가 생성)
├── scripts/
│   ├── seed-demo-repo.ts              # 데모 레포 + 시드 케이스 5종 생성
│   └── run-demo.ts                    # 파이프라인 시연
├── src/
│   ├── types.ts                       # 공통 타입 (FailureType, Commit, BuildId 등)
│   ├── adapters/
│   │   ├── vcs.ts                     # VCSProvider 인터페이스 + GitVCSProvider 구현
│   │   ├── perforce-stub.ts           # 인터페이스만, throw NotImplemented
│   │   ├── ci.ts                      # CIProvider 인터페이스
│   │   ├── mock-ci.ts                 # Mock 빌드 러너 (4-게이트 시뮬레이션)
│   │   └── jenkins-stub.ts            # 인터페이스만
│   ├── engine/
│   │   ├── detector.ts                # Build Failure Detector (4-gate 인식)
│   │   ├── bisect.ts                  # 결정론적 이진탐색
│   │   └── decision.ts                # auto/manual 분기 룰 엔진
│   ├── llm/
│   │   ├── client.ts                  # Anthropic 클라이언트 + 프롬프트 캐시
│   │   ├── classifier.ts              # LLM #1
│   │   ├── cause-inferer.ts           # LLM #2
│   │   └── notifier.ts                # LLM #3 메시지 작성
│   ├── slack/
│   │   └── notifier.ts                # Slack Bolt 또는 stdout 모킹 토글
│   ├── policy/
│   │   └── protected-paths.ts         # YAML 로더
│   ├── audit/
│   │   ├── db.ts                      # SQLite 셋업
│   │   └── log.ts                     # 감사 로그 writer
│   ├── orchestrator.ts                # 메인 파이프라인 (모든 컴포넌트 결선)
│   ├── util/
│   │   └── git-shell.ts               # spawnSync 기반 git 헬퍼 (테스트·시드용)
│   └── index.ts                       # 엔트리 포인트 (CLI / webhook 서버)
└── tests/
    ├── adapters/
    │   ├── vcs.test.ts
    │   └── mock-ci.test.ts
    ├── engine/
    │   ├── detector.test.ts
    │   ├── bisect.test.ts
    │   └── decision.test.ts
    ├── llm/
    │   ├── classifier.test.ts          # 모의 응답 기반
    │   └── cause-inferer.test.ts
    ├── policy/
    │   └── protected-paths.test.ts
    ├── audit/
    │   └── log.test.ts
    └── e2e/
        ├── case1-simple-revert.test.ts
        ├── case2-bisect.test.ts
        ├── case3-flaky.test.ts
        ├── case4-llm-overruled.test.ts
        └── case5-smoke-test.test.ts
```

**파일 책임 원칙**
- `types.ts`: 공통 타입만. 로직 X.
- `adapters/*`: 외부 시스템과의 경계. 비즈니스 로직 X.
- `engine/*`: 결정론 로직. LLM 호출 X.
- `llm/*`: Anthropic 호출 + 프롬프트. 비결정론.
- `orchestrator.ts`: 조립만. 새 로직 추가 금지.
- `util/git-shell.ts`: 테스트·시드용 git 호출 헬퍼 (spawnSync 배열 인자만).

---

# Day 1 — 스켈레톤·어댑터 인터페이스·시드 데모 레포

**오늘의 산출물:** `npm test` 통과, `GitVCSProvider`로 데모 레포의 커밋 목록·diff 조회 동작, `protected-paths.yaml` 로딩.

---

### Task 1.1: 프로젝트 초기화

**Files:**
- Create: `build-self-healing/package.json`
- Create: `build-self-healing/tsconfig.json`
- Create: `build-self-healing/vitest.config.ts`
- Create: `build-self-healing/.gitignore`
- Create: `build-self-healing/.env.example`

- [ ] **Step 1: `package.json` 작성**

```json
{
  "name": "build-self-healing",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "test:watch": "vitest",
    "demo:seed": "tsx scripts/seed-demo-repo.ts",
    "demo:run": "tsx scripts/run-demo.ts",
    "metrics": "tsx scripts/extract-metrics.ts"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.30.0",
    "@slack/bolt": "^3.21.0",
    "better-sqlite3": "^11.0.0",
    "dotenv": "^16.4.0",
    "express": "^4.19.0",
    "js-yaml": "^4.1.0",
    "simple-git": "^3.25.0"
  },
  "devDependencies": {
    "@types/express": "^4.17.21",
    "@types/js-yaml": "^4.0.9",
    "@types/node": "^22.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: `tsconfig.json` 작성**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "outDir": "dist",
    "rootDir": ".",
    "types": ["node"]
  },
  "include": ["src/**/*", "scripts/**/*", "tests/**/*"]
}
```

- [ ] **Step 3: `vitest.config.ts` 작성**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    testTimeout: 30_000,
    include: ['tests/**/*.test.ts'],
  },
});
```

- [ ] **Step 4: `.gitignore` + `.env.example` 작성**

`.gitignore`:
```
node_modules/
dist/
demo-repo/
audit.db
audit.db-*
.env
.env.local
*.log
```

`.env.example`:
```
ANTHROPIC_API_KEY=sk-ant-...
SLACK_BOT_TOKEN=xoxb-...
SLACK_SIGNING_SECRET=...
SLACK_CHANNEL_ID=C0123456789
USE_SLACK_MOCK=true
REPO_PATH=./demo-repo
```

- [ ] **Step 5: 의존성 설치 및 빌드 검증**

Run: `cd build-self-healing && npm install && npm run build`
Expected: 빌드 성공, `dist/` 생성 (단 `src/` 비어있어 산출물 거의 없음).

- [ ] **Step 6: Commit**

```bash
git add build-self-healing/package.json build-self-healing/tsconfig.json build-self-healing/vitest.config.ts build-self-healing/.gitignore build-self-healing/.env.example
git commit -m "Day 1: 프로젝트 스켈레톤 초기화 (Node 22 + TypeScript + Vitest)"
```

---

### Task 1.2: 공통 타입 정의

**Files:**
- Create: `build-self-healing/src/types.ts`

- [ ] **Step 1: `src/types.ts` 작성**

```typescript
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
```

- [ ] **Step 2: 타입 컴파일 검증**

Run: `cd build-self-healing && npx tsc --noEmit -p tsconfig.json`
Expected: 에러 없음.

- [ ] **Step 3: Commit**

```bash
git add build-self-healing/src/types.ts
git commit -m "Day 1: 공통 타입 정의 (FailureType, BuildGate, Commit, BuildStatus 등)"
```

---

### Task 1.3: Git 셸 헬퍼 (셸 미경유)

**Files:**
- Create: `build-self-healing/src/util/git-shell.ts`

- [ ] **Step 1: 헬퍼 작성**

```typescript
import { spawnSync } from 'node:child_process';

export interface GitShellResult {
  stdout: string;
  stderr: string;
  status: number;
}

/**
 * git 서브커맨드를 셸 미경유로 실행. 인자는 모두 배열로 전달되어 명령어 주입 불가.
 * 테스트 setup, seed 스크립트, ad-hoc 진단용. 운영 코드는 simple-git 사용.
 */
export function git(cwd: string, args: string[]): GitShellResult {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return {
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
    status: r.status ?? -1,
  };
}

export function gitOrThrow(cwd: string, args: string[]): string {
  const r = git(cwd, args);
  if (r.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed (status ${r.status}): ${r.stderr}`);
  }
  return r.stdout;
}
```

- [ ] **Step 2: Commit**

```bash
git add build-self-healing/src/util/git-shell.ts
git commit -m "Day 1: spawnSync 기반 git 헬퍼 (셸 미경유, 테스트/시드용)"
```

---

### Task 1.4: VCSProvider 인터페이스 + GitVCSProvider 구현 (TDD)

**Files:**
- Create: `build-self-healing/src/adapters/vcs.ts`
- Create: `build-self-healing/tests/adapters/vcs.test.ts`

- [ ] **Step 1: 실패 테스트 먼저 작성**

`tests/adapters/vcs.test.ts`:
```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitOrThrow } from '../../src/util/git-shell';
import { GitVCSProvider } from '../../src/adapters/vcs';

describe('GitVCSProvider', () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'bshs-vcs-'));
    gitOrThrow(repoDir, ['init', '-b', 'main']);
    gitOrThrow(repoDir, ['config', 'user.email', 't@t.com']);
    gitOrThrow(repoDir, ['config', 'user.name', 'T']);
    gitOrThrow(repoDir, ['config', 'commit.gpgsign', 'false']);
    writeFileSync(join(repoDir, 'a.txt'), 'A');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'c1']);
    writeFileSync(join(repoDir, 'b.txt'), 'B');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'c2']);
    writeFileSync(join(repoDir, 'c.txt'), 'C');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'c3']);
  });

  afterEach(() => rmSync(repoDir, { recursive: true, force: true }));

  it('listCommitsBetween: from(exclusive)..to(inclusive) 범위 커밋을 시간순 반환', async () => {
    const provider = new GitVCSProvider(repoDir);
    const all = gitOrThrow(repoDir, ['log', '--format=%H']).trim().split('\n');
    const [head, mid, base] = all;
    const commits = await provider.listCommitsBetween(base, head);
    expect(commits.map(c => c.sha)).toEqual([mid, head]);
    expect(commits[0].message).toBe('c2');
    expect(commits[0].changedFiles).toContain('b.txt');
  });

  it('getCommitDiff: 해당 커밋의 unified diff 반환', async () => {
    const provider = new GitVCSProvider(repoDir);
    const head = gitOrThrow(repoDir, ['rev-parse', 'HEAD']).trim();
    const diff = await provider.getCommitDiff(head);
    expect(diff).toContain('c.txt');
    expect(diff).toContain('+C');
  });

  it('isPathProtected: glob 패턴 매치되면 true', () => {
    const provider = new GitVCSProvider(repoDir);
    const rules = { alwaysHumanApproval: ['main/**', 'infra/**'], autoRevertAllowed: ['src/**'] };
    expect(provider.isPathProtected('infra/db.ts', rules)).toBe(true);
    expect(provider.isPathProtected('src/foo.ts', rules)).toBe(false);
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `cd build-self-healing && npx vitest run tests/adapters/vcs.test.ts`
Expected: FAIL — `Cannot find module ../../src/adapters/vcs`

- [ ] **Step 3: 인터페이스 + 구현 작성**

`src/adapters/vcs.ts`:
```typescript
import simpleGit, { SimpleGit } from 'simple-git';
import type { Commit, PRMeta, PRInfo, ProtectionRules } from '../types.js';

export interface VCSProvider {
  listCommitsBetween(from: string, to: string): Promise<Commit[]>;
  getCommitDiff(sha: string): Promise<string>;
  createRevertPR(sha: string, opts: PRMeta): Promise<PRInfo>;
  isPathProtected(path: string, rules: ProtectionRules): boolean;
}

export class GitVCSProvider implements VCSProvider {
  private git: SimpleGit;
  constructor(private readonly repoPath: string) {
    this.git = simpleGit(repoPath);
  }

  async listCommitsBetween(from: string, to: string): Promise<Commit[]> {
    const log = await this.git.log({ from, to });
    const out: Commit[] = [];
    for (const e of log.all) {
      const show = await this.git.show(['--name-only', '--format=', e.hash]);
      const files = show.split('\n').map(s => s.trim()).filter(Boolean);
      out.push({
        sha: e.hash,
        author: e.author_email,
        message: e.message,
        changedFiles: files,
        timestamp: e.date,
      });
    }
    return out.reverse();
  }

  async getCommitDiff(sha: string): Promise<string> {
    return this.git.show([sha]);
  }

  async createRevertPR(_sha: string, _opts: PRMeta): Promise<PRInfo> {
    throw new Error('createRevertPR: GitHub Actions 통합은 Day 2 Task 2.4에서 구현');
  }

  isPathProtected(path: string, rules: ProtectionRules): boolean {
    return rules.alwaysHumanApproval.some(pattern => globMatch(pattern, path));
  }
}

function globMatch(pattern: string, path: string): boolean {
  const re = new RegExp(
    '^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*') + '$'
  );
  return re.test(path);
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `cd build-self-healing && npx vitest run tests/adapters/vcs.test.ts`
Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add build-self-healing/src/adapters/vcs.ts build-self-healing/tests/adapters/vcs.test.ts
git commit -m "Day 1: VCSProvider 인터페이스 + GitVCSProvider 구현 (listCommits·diff·glob 매치)"
```

---

### Task 1.5: CIProvider 인터페이스 + Perforce/Jenkins 스텁

**Files:**
- Create: `build-self-healing/src/adapters/ci.ts`
- Create: `build-self-healing/src/adapters/perforce-stub.ts`
- Create: `build-self-healing/src/adapters/jenkins-stub.ts`

- [ ] **Step 1: `src/adapters/ci.ts` 작성**

```typescript
import type { BuildId, BuildStatus, BuildEvent } from '../types.js';

export interface CIProvider {
  triggerBuild(commit: string): Promise<BuildId>;
  getBuildStatus(id: BuildId): Promise<BuildStatus>;
  getBuildLog(id: BuildId): Promise<string>;
  onWebhook(handler: (event: BuildEvent) => void): void;
}
```

- [ ] **Step 2: `src/adapters/perforce-stub.ts` 작성**

```typescript
import type { VCSProvider } from './vcs.js';
import type { Commit, PRMeta, PRInfo, ProtectionRules } from '../types.js';

// Perforce 어댑터 — 인터페이스 지정만. 실제 구현 약 8h 견적 (p4 CLI 또는 P4Java).
// 다회사 이식성을 위한 확장 포인트 명시 목적.
export class PerforceVCSProvider implements VCSProvider {
  constructor(_serverUri: string, _workspace: string) {}
  async listCommitsBetween(_from: string, _to: string): Promise<Commit[]> {
    throw new Error('PerforceVCSProvider: 미구현. p4 changes -e $from,$to 매핑 필요.');
  }
  async getCommitDiff(_sha: string): Promise<string> {
    throw new Error('PerforceVCSProvider: 미구현. p4 describe $cl 매핑 필요.');
  }
  async createRevertPR(_sha: string, _opts: PRMeta): Promise<PRInfo> {
    throw new Error('PerforceVCSProvider: 미구현.');
  }
  isPathProtected(_path: string, _rules: ProtectionRules): boolean {
    throw new Error('PerforceVCSProvider: 미구현.');
  }
}
```

- [ ] **Step 3: `src/adapters/jenkins-stub.ts` 작성**

```typescript
import type { CIProvider } from './ci.js';
import type { BuildId, BuildStatus, BuildEvent } from '../types.js';

// Jenkins 어댑터 — 인터페이스 지정만. 실제 구현 약 6h 견적 (Remote API).
export class JenkinsCIProvider implements CIProvider {
  constructor(_baseUrl: string, _apiToken: string) {}
  async triggerBuild(_commit: string): Promise<BuildId> {
    throw new Error('JenkinsCIProvider: 미구현. POST /job/$NAME/buildWithParameters 매핑 필요.');
  }
  async getBuildStatus(_id: BuildId): Promise<BuildStatus> {
    throw new Error('JenkinsCIProvider: 미구현. GET /job/$NAME/$BUILD/api/json 매핑 필요.');
  }
  async getBuildLog(_id: BuildId): Promise<string> {
    throw new Error('JenkinsCIProvider: 미구현. GET /job/$NAME/$BUILD/consoleText 매핑 필요.');
  }
  onWebhook(_handler: (event: BuildEvent) => void): void {
    throw new Error('JenkinsCIProvider: 미구현. Notification plugin 연동 필요.');
  }
}
```

- [ ] **Step 4: 컴파일 검증**

Run: `cd build-self-healing && npx tsc --noEmit`
Expected: 에러 없음.

- [ ] **Step 5: Commit**

```bash
git add build-self-healing/src/adapters/
git commit -m "Day 1: CIProvider 인터페이스 + Perforce/Jenkins 스텁 (확장 포인트 명시)"
```

---

### Task 1.6: 보호 경로 정책 로더 (TDD)

**Files:**
- Create: `build-self-healing/policy/protected-paths.yaml`
- Create: `build-self-healing/src/policy/protected-paths.ts`
- Create: `build-self-healing/tests/policy/protected-paths.test.ts`

- [ ] **Step 1: 정책 파일 작성**

`policy/protected-paths.yaml`:
```yaml
always_human_approval:
  - "main/**"
  - "infra/**"
  - "Build/**"
  - ".github/**"
auto_revert_allowed:
  - "src/**"
  - "Content/**"
  - "Source/**"
```

- [ ] **Step 2: 실패 테스트 작성**

`tests/policy/protected-paths.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { loadProtectionRules } from '../../src/policy/protected-paths';

describe('loadProtectionRules', () => {
  it('YAML을 ProtectionRules로 로드 (snake_case→camelCase)', () => {
    const rules = loadProtectionRules(join(process.cwd(), 'policy/protected-paths.yaml'));
    expect(rules.alwaysHumanApproval).toContain('main/**');
    expect(rules.autoRevertAllowed).toContain('src/**');
  });
});
```

- [ ] **Step 3: 테스트 실패 확인**

Run: `cd build-self-healing && npx vitest run tests/policy`
Expected: FAIL — module not found.

- [ ] **Step 4: 구현 작성**

`src/policy/protected-paths.ts`:
```typescript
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
```

- [ ] **Step 5: 테스트 통과 확인**

Run: `cd build-self-healing && npx vitest run tests/policy`
Expected: 1 passed.

- [ ] **Step 6: Commit**

```bash
git add build-self-healing/policy/ build-self-healing/src/policy/ build-self-healing/tests/policy/
git commit -m "Day 1: 보호 경로 정책 YAML 로더 (snake_case → camelCase 매핑)"
```

---

### Task 1.7: 데모 레포 시드 스크립트

**Files:**
- Create: `build-self-healing/scripts/seed-demo-repo.ts`

- [ ] **Step 1: 시드 스크립트 작성**

`scripts/seed-demo-repo.ts`:
```typescript
import { writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { gitOrThrow } from '../src/util/git-shell.js';

const ROOT = join(process.cwd(), 'demo-repo');

function commit(msg: string) {
  gitOrThrow(ROOT, ['add', '.']);
  gitOrThrow(ROOT, ['commit', '-m', msg]);
}

function write(rel: string, content: string) {
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
}

function main() {
  if (existsSync(ROOT)) rmSync(ROOT, { recursive: true, force: true });
  mkdirSync(ROOT, { recursive: true });
  gitOrThrow(ROOT, ['init', '-b', 'main']);
  gitOrThrow(ROOT, ['config', 'user.email', 'demo@demo.com']);
  gitOrThrow(ROOT, ['config', 'user.name', 'DemoUser']);
  gitOrThrow(ROOT, ['config', 'commit.gpgsign', 'false']);

  // baseline (그린 상태)
  write('src/main.ts', 'export const ok = () => true;\n');
  write('src/util.ts', 'export const sum = (a: number, b: number) => a + b;\n');
  write('Content/character.json', '{"hp":100}\n');
  commit('baseline: green build');

  // Case 1 — 단순 컴파일 실패 (1 CL)
  write('src/main.ts', 'export const ok = () =>; // syntax error\n');
  commit('case1: 컴파일 실패 시드');
  write('src/main.ts', 'export const ok = () => true;\n');
  commit('case1: revert');

  // Case 2 — 4 CL 중 c2가 범인
  write('src/util.ts', 'export const sum = (a: number, b: number) => a + b;\nexport const mul = (a: number, b: number) => a * b;\n');
  commit('case2/c1: util mul 추가');
  write('src/util.ts', 'export const sum = (a: number, b: number) => a - b; // BUG\nexport const mul = (a: number, b: number) => a * b;\n');
  commit('case2/c2: sum 로직 변경 (실제 범인)');
  write('Content/character.json', '{"hp":110}\n');
  commit('case2/c3: 캐릭터 hp 조정');
  write('src/main.ts', 'export const ok = () => true;\nexport const greet = () => "hi";\n');
  commit('case2/c4: greet 추가');

  // Case 3 — flaky
  write('src/network.ts', 'export const ping = () => true; // flaky 시드\n');
  commit('case3: flaky 시드');

  // Case 4 — LLM이 c4를 1순위로 추측, 실제 범인은 c2
  write('src/render.ts', 'export const draw = () => "drawn";\n');
  commit('case4/c1: draw 추가');
  write('src/render.ts', 'export const draw = () => null as any; // BUG (실제 범인)\n');
  commit('case4/c2: draw 손상');
  write('src/util.ts', 'export const sum = (a: number, b: number) => a + b;\nexport const mul = (a: number, b: number) => a * b;\nexport const div = (a: number, b: number) => a / b;\n');
  commit('case4/c3: util div 추가 (LLM이 의심할 변경)');

  // Case 5 — smoke_test (boot 실패)
  write('Content/character.json', '{"hp":110,"sprite":"missing-asset.png"}\n');
  commit('case5: 부팅 시 sprite 로드 실패하는 에셋 참조 (실제 범인)');
  write('Content/items.json', '{"sword":{"dmg":10}}\n');
  commit('case5/c2: 아이템 데이터 추가');

  console.log(`\n[seed] demo-repo 생성 완료: ${ROOT}`);
}

main();
```

- [ ] **Step 2: 시드 실행 검증**

Run: `cd build-self-healing && npm run demo:seed`
Expected: `demo-repo/` 생성, `git -C demo-repo log --oneline | wc -l` 결과 12 (baseline + case1×2 + case2×4 + case3 + case4×3 + case5×2).

- [ ] **Step 3: Commit**

```bash
git add build-self-healing/scripts/seed-demo-repo.ts
git commit -m "Day 1: 데모 레포 시드 스크립트 (5 케이스 baseline + 시드 커밋 12개)"
```

---

### Task 1.8: Day 1 누적 일지

**Files:**
- Modify: `build-self-healing/docs/HISTORY.md` (추가만)

- [ ] **Step 1: HISTORY.md 끝에 Day 1 항목 추가**

```markdown

---

## 2026-05-07 (Day 1): 스켈레톤 + 어댑터 인터페이스 + 시드 데모 레포

### 한 일 (What)

- 프로젝트 셋업 (Node 22, TypeScript, Vitest, dotenv)
- 공통 타입 정의 (`FailureType`, `BuildGate`, `Commit`, `BuildStatus` 등)
- `git-shell` 헬퍼 (spawnSync 배열 인자, 셸 미경유)
- `VCSProvider` 인터페이스 + `GitVCSProvider` 구현 (TDD, 3 테스트 통과)
- `CIProvider` 인터페이스 + Perforce/Jenkins 스텁 (확장 포인트 명시)
- 보호 경로 정책 YAML 로더 (`policy/protected-paths.yaml`)
- 데모 레포 시드 스크립트 (Case 1~5 baseline 커밋 12개)

### 막힌 것 (Blockers)

- 없음. 인터페이스 정의 단계라 의존성 충돌 없음.

### 결정 (Decisions)

| 결정 | 채택 | 대안 | 채택 근거 |
|---|---|---|---|
| 외부 프로세스 호출 | spawnSync 배열 인자 | execSync 셸 문자열 | 셸 미경유로 명령어 주입 차단, Windows 호환 |
| 빌드 도구 | tsx + tsc | ts-node, esbuild 단독 | tsx가 ESM·dotenv 자동 로드 등 가장 마찰 적음 |
| 테스트 러너 | Vitest | Jest, node:test | ESM 친화 + 빠른 피드백 |
| Glob 매처 | 자체 정규식 변환 | `minimatch` 의존 | 의존성 최소화 |

### 측정 (Numbers)

- 테스트: 4건 (vcs 3 + policy 1) 모두 통과
- 시드된 데모 커밋: 12개
- LOC: 약 320줄 (src + tests + scripts)

### 다음 (Next)

- Day 2: Mock CI 러너 (4-게이트 시뮬레이션) + Failure Detector + 단순 revert (Case 1)

### 참고 (Refs)

- 데모 레포: `build-self-healing/demo-repo/` (gitignored, `npm run demo:seed`로 재생성)
```

- [ ] **Step 2: HISTORY 누적 검증**

Run: `cd build-self-healing && grep -c "^## " docs/HISTORY.md`
Expected: 3 (Day 0, Day 0 추가, Day 1).

- [ ] **Step 3: Commit**

```bash
git add build-self-healing/docs/HISTORY.md
git commit -m "Day 1: HISTORY 누적 (스켈레톤·어댑터·시드 완료)"
```

---

# Day 2 — Mock CI · Failure Detector · 단순 revert (Case 1)

**오늘의 산출물:** Mock CI 러너가 4-게이트 시뮬레이션, Detector가 실패 이벤트 발화, Case 1 e2e 테스트 통과.

---

### Task 2.1: Mock CI 러너 (TDD)

**Files:**
- Create: `build-self-healing/src/adapters/mock-ci.ts`
- Create: `build-self-healing/tests/adapters/mock-ci.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

`tests/adapters/mock-ci.test.ts`:
```typescript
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
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `cd build-self-healing && npx vitest run tests/adapters/mock-ci.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: 구현 작성**

`src/adapters/mock-ci.ts`:
```typescript
import type { CIProvider } from './ci.js';
import type { BuildId, BuildStatus, BuildEvent, BuildGate } from '../types.js';
import { randomUUID } from 'node:crypto';

interface FailSpec {
  failGate: BuildGate;
  logTail: string;
}

interface BuildState {
  id: BuildId;
  commit: string;
  status: BuildStatus;
  log: string;
}

export class MockCIProvider implements CIProvider {
  private builds = new Map<BuildId, BuildState>();
  private handlers: Array<(e: BuildEvent) => void> = [];

  constructor(private failMap: Record<string, FailSpec> = {}) {}

  async triggerBuild(commit: string): Promise<BuildId> {
    const id = randomUUID();
    this.builds.set(id, { id, commit, status: { state: 'queued' }, log: '' });
    this.emit(id);
    return id;
  }

  async getBuildStatus(id: BuildId): Promise<BuildStatus> {
    const b = this.builds.get(id);
    if (!b) throw new Error(`unknown build: ${id}`);
    return b.status;
  }

  async getBuildLog(id: BuildId): Promise<string> {
    const b = this.builds.get(id);
    if (!b) throw new Error(`unknown build: ${id}`);
    return b.log;
  }

  onWebhook(handler: (event: BuildEvent) => void): void {
    this.handlers.push(handler);
  }

  /** 테스트 편의 — 빌드를 즉시 끝까지 진행. */
  async runToCompletion(id: BuildId): Promise<void> {
    const b = this.builds.get(id);
    if (!b) throw new Error(`unknown build: ${id}`);
    const fail = this.failMap[b.commit];
    const order: BuildGate[] = ['compile', 'cook', 'boot', 'smoke'];
    for (const gate of order) {
      b.status = { state: 'running', gate };
      b.log += `[${gate}] running on ${b.commit}\n`;
      this.emit(id);
      if (fail && fail.failGate === gate) {
        b.log += fail.logTail + '\n';
        b.status = { state: 'failed', gate, logTail: fail.logTail };
        this.emit(id);
        return;
      }
    }
    b.status = { state: 'success' };
    b.log += '[done] all gates green\n';
    this.emit(id);
  }

  private emit(id: BuildId) {
    const b = this.builds.get(id);
    if (!b) return;
    const event: BuildEvent = { buildId: id, commit: b.commit, status: b.status };
    for (const h of this.handlers) h(event);
  }
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `cd build-self-healing && npx vitest run tests/adapters/mock-ci.test.ts`
Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
git add build-self-healing/src/adapters/mock-ci.ts build-self-healing/tests/adapters/mock-ci.test.ts
git commit -m "Day 2: Mock CI 러너 (4-게이트 시뮬레이션, sha→실패 게이트 매핑)"
```

---

### Task 2.2: Audit DB + 로그 (TDD)

**Files:**
- Create: `build-self-healing/src/audit/db.ts`
- Create: `build-self-healing/src/audit/log.ts`
- Create: `build-self-healing/tests/audit/log.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

`tests/audit/log.test.ts`:
```typescript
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
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `cd build-self-healing && npx vitest run tests/audit`
Expected: FAIL.

- [ ] **Step 3: 구현 작성**

`src/audit/db.ts`:
```typescript
import Database from 'better-sqlite3';

export type AuditDb = Database.Database;

export function openAuditDb(path: string): Database.Database {
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL DEFAULT (datetime('now')),
      build_id TEXT NOT NULL,
      stage TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_build ON audit(build_id);
  `);
  return db;
}
```

`src/audit/log.ts`:
```typescript
import type Database from 'better-sqlite3';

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

export function writeAuditEntry(db: Database.Database, e: AuditEntry): void {
  db.prepare('INSERT INTO audit (build_id, stage, data_json) VALUES (?,?,?)').run(
    e.buildId, e.stage, JSON.stringify(e.data),
  );
}

export function readRecentEntries(db: Database.Database, limit: number): AuditRow[] {
  const rows = db.prepare(
    'SELECT id, ts, build_id, stage, data_json FROM audit ORDER BY id DESC LIMIT ?',
  ).all(limit) as Array<{ id: number; ts: string; build_id: string; stage: string; data_json: string }>;
  return rows.map(r => ({
    id: r.id,
    ts: r.ts,
    buildId: r.build_id,
    stage: r.stage as AuditStage,
    data: JSON.parse(r.data_json),
  }));
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `cd build-self-healing && npx vitest run tests/audit`
Expected: 1 passed.

- [ ] **Step 5: Commit**

```bash
git add build-self-healing/src/audit/ build-self-healing/tests/audit/
git commit -m "Day 2: Audit DB(SQLite WAL) + 단계별 감사 로그 writer/reader"
```

---

### Task 2.3: Failure Detector (TDD)

**Files:**
- Create: `build-self-healing/src/engine/detector.ts`
- Create: `build-self-healing/tests/engine/detector.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

`tests/engine/detector.test.ts`:
```typescript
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
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `cd build-self-healing && npx vitest run tests/engine/detector.test.ts`
Expected: FAIL.

- [ ] **Step 3: 구현 작성**

`src/engine/detector.ts`:
```typescript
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
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `cd build-self-healing && npx vitest run tests/engine/detector.test.ts`
Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add build-self-healing/src/engine/detector.ts build-self-healing/tests/engine/detector.test.ts
git commit -m "Day 2: Failure Detector (4-게이트 모두 실패 이벤트 통과)"
```

---

### Task 2.4: createRevertPR 로컬 시뮬레이션

**Files:**
- Modify: `build-self-healing/src/adapters/vcs.ts` — `createRevertPR` 본문 채우기

- [ ] **Step 1: `createRevertPR` 본문 교체**

`src/adapters/vcs.ts`의 `createRevertPR` 메서드를 다음으로 교체:

```typescript
  async createRevertPR(sha: string, opts: PRMeta): Promise<PRInfo> {
    // GitHub API 호출 대신 로컬 브랜치 + revert 커밋으로 시뮬레이션.
    // GitHub Actions 통합은 8h 견적 — 본 시스템은 어댑터 인터페이스만 제공.
    await this.git.checkoutLocalBranch(opts.branch);
    await this.git.raw(['revert', '--no-edit', sha]);
    return {
      number: Math.floor(Math.random() * 10000),
      url: `local-revert://${opts.branch}`,
      branch: opts.branch,
    };
  }
```

- [ ] **Step 2: VCS 테스트에 createRevertPR 케이스 추가**

`tests/adapters/vcs.test.ts` describe 블록 안에 추가:

```typescript
  it('createRevertPR: 새 브랜치 생성 + revert 커밋', async () => {
    const provider = new GitVCSProvider(repoDir);
    const head = gitOrThrow(repoDir, ['rev-parse', 'HEAD']).trim();
    const pr = await provider.createRevertPR(head, {
      title: 'Revert', body: 'auto', branch: 'auto/revert-c3',
    });
    expect(pr.branch).toBe('auto/revert-c3');
    expect(pr.url).toContain('local-revert://');
    const branches = gitOrThrow(repoDir, ['branch', '--list', 'auto/revert-c3']).trim();
    expect(branches).toContain('auto/revert-c3');
    const last = gitOrThrow(repoDir, ['log', '-1', '--format=%s']).trim();
    expect(last.toLowerCase()).toContain('revert');
  });
```

- [ ] **Step 3: 테스트 통과 확인**

Run: `cd build-self-healing && npx vitest run tests/adapters/vcs.test.ts`
Expected: 4 passed.

- [ ] **Step 4: Commit**

```bash
git add build-self-healing/src/adapters/vcs.ts build-self-healing/tests/adapters/vcs.test.ts
git commit -m "Day 2: createRevertPR 로컬 시뮬레이션 (브랜치+revert 커밋, GitHub 연동은 향후)"
```

---

### Task 2.5: Case 1 e2e — 단순 컴파일 실패 → 자동 revert

**Files:**
- Create: `build-self-healing/tests/e2e/case1-simple-revert.test.ts`

- [ ] **Step 1: e2e 테스트 작성**

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitOrThrow } from '../../src/util/git-shell';
import { GitVCSProvider } from '../../src/adapters/vcs';
import { MockCIProvider } from '../../src/adapters/mock-ci';
import { Detector, FailureEvent } from '../../src/engine/detector';

describe('Case 1: 컴파일 실패(단일 CL) → 자동 revert', () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'bshs-case1-'));
    gitOrThrow(repoDir, ['init', '-b', 'main']);
    gitOrThrow(repoDir, ['config', 'user.email', 't@t.com']);
    gitOrThrow(repoDir, ['config', 'user.name', 'T']);
    gitOrThrow(repoDir, ['config', 'commit.gpgsign', 'false']);
    writeFileSync(join(repoDir, 'src.ts'), 'export const ok = () => true;\n');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'baseline']);
    writeFileSync(join(repoDir, 'src.ts'), 'export const ok = () =>; // syntax\n');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'case1: bad commit']);
  });

  afterEach(() => rmSync(repoDir, { recursive: true, force: true }));

  it('실패 감지 → 단일 CL 식별 → revert 브랜치 생성', async () => {
    const headSha = gitOrThrow(repoDir, ['rev-parse', 'HEAD']).trim();
    const baseSha = gitOrThrow(repoDir, ['rev-parse', 'HEAD~1']).trim();

    const vcs = new GitVCSProvider(repoDir);
    const ci = new MockCIProvider({ [headSha]: { failGate: 'compile', logTail: 'error TS1109' } });
    const detector = new Detector(ci);

    let caught: FailureEvent | null = null;
    detector.onFailure(e => { caught = e; });

    const buildId = await ci.triggerBuild(headSha);
    await ci.runToCompletion(buildId);

    expect(caught).not.toBeNull();
    expect(caught!.gate).toBe('compile');

    const commits = await vcs.listCommitsBetween(baseSha, headSha);
    expect(commits).toHaveLength(1);
    const target = commits[0].sha;
    const pr = await vcs.createRevertPR(target, {
      title: `Auto-revert ${target.slice(0, 7)}`,
      body: 'compile failure',
      branch: `auto/revert-${target.slice(0, 7)}`,
    });
    expect(pr.branch).toContain('auto/revert-');
  });
});
```

- [ ] **Step 2: 테스트 통과 확인**

Run: `cd build-self-healing && npx vitest run tests/e2e/case1-simple-revert.test.ts`
Expected: 1 passed.

- [ ] **Step 3: Commit**

```bash
git add build-self-healing/tests/e2e/case1-simple-revert.test.ts
git commit -m "Day 2: Case 1 e2e — 단일 CL 컴파일 실패 → 자동 revert 브랜치 생성"
```

---

### Task 2.6: Day 2 누적 일지

**Files:**
- Modify: `build-self-healing/docs/HISTORY.md`

- [ ] **Step 1: HISTORY 끝에 추가**

```markdown

---

## 2026-05-08 (Day 2): Mock CI · Failure Detector · 단순 revert (Case 1)

### 한 일 (What)
- Mock CI 러너 (4-게이트 시뮬레이션, sha→실패 게이트 매핑)
- Audit DB(SQLite WAL) + 단계별 로그
- Failure Detector — `failed` 이벤트만 통과
- `createRevertPR` 로컬 시뮬레이션 (GitHub API 연동은 향후 8h 견적)
- Case 1 e2e: 컴파일 실패 → revert 브랜치 생성

### 막힌 것 (Blockers)
- (실제 작업 시 채울 것)

### 결정 (Decisions)
| 결정 | 채택 | 대안 | 근거 |
|---|---|---|---|
| Revert 메커니즘 | 로컬 브랜치 + revert 커밋 | GitHub API 호출 | 데모 환경 단순화, README에 확장 명시 |
| Audit 저장소 | SQLite (better-sqlite3, WAL) | JSON 파일, Postgres | 셋업 무게 0 + 단일 프로세스 적합 |

### 측정 (Numbers)
- 테스트: 누적 ~10건 (vcs 4 + mock-ci 4 + detector 2 + audit 1 + e2e1 1)

### 다음 (Next)
- Day 3: Bisect Engine (결정론) + Case 2 e2e

### 참고 (Refs)
- Mock CI 4-게이트 모델은 spec §3 매핑 (`compile/cook/boot/smoke`)
```

- [ ] **Step 2: Commit**

```bash
git add build-self-healing/docs/HISTORY.md
git commit -m "Day 2: HISTORY 누적 (Mock CI · Detector · Case 1 완료)"
```

---

# Day 3 — Bisect Engine (결정론)

**오늘의 산출물:** 후보 커밋 N개에서 결정론적 이진탐색으로 범인 1개 식별. Case 2 e2e 통과.

---

### Task 3.1: Bisect Engine (TDD)

**Files:**
- Create: `build-self-healing/src/engine/bisect.ts`
- Create: `build-self-healing/tests/engine/bisect.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

`tests/engine/bisect.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { bisect } from '../../src/engine/bisect';

describe('bisect', () => {
  it('4 커밋 중 c2 범인 → c2 반환 (≤3회 빌드)', async () => {
    const culprit = 'c2';
    const candidates = ['c1', 'c2', 'c3', 'c4'];
    const isBad = async (sha: string) =>
      candidates.indexOf(sha) >= candidates.indexOf(culprit);
    const result = await bisect(candidates, isBad);
    expect(result.culprit).toBe(culprit);
    expect(result.steps.length).toBeLessThanOrEqual(3);
  });

  it('priorities=1순위 hit 시 즉시 결정 (단축 검증)', async () => {
    const culprit = 'c4';
    const candidates = ['c1', 'c2', 'c3', 'c4'];
    const builds: string[] = [];
    const isBad = async (sha: string) => {
      builds.push(sha);
      return candidates.indexOf(sha) >= candidates.indexOf(culprit);
    };
    const result = await bisect(candidates, isBad, { priorities: ['c4'] });
    expect(result.culprit).toBe('c4');
    expect(builds[0]).toBe('c4');
  });

  it('priorities hit 실패 → 정상 이진탐색으로 진입', async () => {
    const culprit = 'c2';
    const candidates = ['c1', 'c2', 'c3', 'c4'];
    const builds: string[] = [];
    const isBad = async (sha: string) => {
      builds.push(sha);
      return candidates.indexOf(sha) >= candidates.indexOf(culprit);
    };
    const result = await bisect(candidates, isBad, { priorities: ['c4'] });
    expect(result.culprit).toBe('c2');
    expect(builds[0]).toBe('c4');
    expect(builds.length).toBeGreaterThan(1);
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `cd build-self-healing && npx vitest run tests/engine/bisect.test.ts`
Expected: FAIL.

- [ ] **Step 3: 구현 작성**

`src/engine/bisect.ts`:
```typescript
export interface BisectStep {
  sha: string;
  bad: boolean;
}

export interface BisectResult {
  culprit: string;
  steps: BisectStep[];
}

export interface BisectOptions {
  /** LLM #2가 추측한 우선순위 후보 (likelihood 내림차순). */
  priorities?: string[];
}

/**
 * candidates: 시간순 (오래된 → 최신).
 * isBad(sha): 해당 커밋 시점 빌드가 깨지면 true.
 * 가정: 범인 이후 커밋은 모두 bad (단조성). 단조성 깨지면 결과 신뢰성 낮음.
 */
export async function bisect(
  candidates: string[],
  isBad: (sha: string) => Promise<boolean>,
  opts: BisectOptions = {},
): Promise<BisectResult> {
  const steps: BisectStep[] = [];

  // LLM 단축: 1순위가 bad이고 직전이 good이면 즉시 결정
  for (const cand of opts.priorities ?? []) {
    const idx = candidates.indexOf(cand);
    if (idx < 0) continue;
    const bad = await isBad(cand);
    steps.push({ sha: cand, bad });
    if (bad) {
      if (idx === 0) return { culprit: cand, steps };
      const prev = candidates[idx - 1];
      const prevBad = await isBad(prev);
      steps.push({ sha: prev, bad: prevBad });
      if (!prevBad) return { culprit: cand, steps };
      break;
    }
  }

  // 정상 이진탐색
  let lo = 0;
  let hi = candidates.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const sha = candidates[mid];
    const bad = await isBad(sha);
    steps.push({ sha, bad });
    if (bad) hi = mid;
    else lo = mid + 1;
  }
  return { culprit: candidates[lo], steps };
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `cd build-self-healing && npx vitest run tests/engine/bisect.test.ts`
Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add build-self-healing/src/engine/bisect.ts build-self-healing/tests/engine/bisect.test.ts
git commit -m "Day 3: Bisect Engine (결정론적 이진탐색 + LLM priorities 단축)"
```

---

### Task 3.2: Case 2 e2e — 4 CL 중 1개 범인 좁힘

**Files:**
- Create: `build-self-healing/tests/e2e/case2-bisect.test.ts`

- [ ] **Step 1: 테스트 작성**

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitOrThrow } from '../../src/util/git-shell';
import { GitVCSProvider } from '../../src/adapters/vcs';
import { MockCIProvider } from '../../src/adapters/mock-ci';
import { bisect } from '../../src/engine/bisect';

describe('Case 2: 4 CL 중 c2 범인 — bisect 식별', () => {
  let repoDir: string;

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'bshs-case2-'));
    gitOrThrow(repoDir, ['init', '-b', 'main']);
    gitOrThrow(repoDir, ['config', 'user.email', 't@t.com']);
    gitOrThrow(repoDir, ['config', 'user.name', 'T']);
    gitOrThrow(repoDir, ['config', 'commit.gpgsign', 'false']);

    writeFileSync(join(repoDir, 'a.ts'), 'export const a = 1;\n');
    gitOrThrow(repoDir, ['add', '.']);
    gitOrThrow(repoDir, ['commit', '-m', 'baseline']);
    for (const [c, body] of [
      ['c1', 'export const a = 1;\nexport const b = 2;\n'],
      ['c2', 'export const a = -1;\nexport const b = 2;\n'],
      ['c3', 'export const a = -1;\nexport const b = 2;\nexport const c = 3;\n'],
      ['c4', 'export const a = -1;\nexport const b = 2;\nexport const c = 3;\nexport const d = 4;\n'],
    ]) {
      writeFileSync(join(repoDir, 'a.ts'), body);
      gitOrThrow(repoDir, ['add', '.']);
      gitOrThrow(repoDir, ['commit', '-m', c]);
    }
  });

  afterEach(() => rmSync(repoDir, { recursive: true, force: true }));

  it('범인 c2 식별 (≤3회 빌드)', async () => {
    const vcs = new GitVCSProvider(repoDir);
    const headSha = gitOrThrow(repoDir, ['rev-parse', 'HEAD']).trim();
    const baseSha = gitOrThrow(repoDir, ['rev-parse', 'HEAD~4']).trim();
    const commits = await vcs.listCommitsBetween(baseSha, headSha);
    expect(commits).toHaveLength(4);

    const culpritSha = commits.find(c => c.message.startsWith('c2'))!.sha;
    const culpritIdx = commits.findIndex(c => c.sha === culpritSha);
    const failMap: Record<string, { failGate: 'compile'; logTail: string }> = {};
    commits.forEach((c, i) => {
      if (i >= culpritIdx) failMap[c.sha] = { failGate: 'compile', logTail: 'TS error' };
    });
    const ci = new MockCIProvider(failMap);

    const result = await bisect(
      commits.map(c => c.sha),
      async sha => {
        const id = await ci.triggerBuild(sha);
        await ci.runToCompletion(id);
        return (await ci.getBuildStatus(id)).state === 'failed';
      },
    );
    expect(result.culprit).toBe(culpritSha);
    expect(result.steps.length).toBeLessThanOrEqual(3);
  });
});
```

- [ ] **Step 2: 통과 확인 + Commit**

Run: `cd build-self-healing && npx vitest run tests/e2e/case2-bisect.test.ts`
Expected: 1 passed.

```bash
git add build-self-healing/tests/e2e/case2-bisect.test.ts
git commit -m "Day 3: Case 2 e2e — 4 CL bisect로 c2 범인 식별 (≤3회 빌드)"
```

---

### Task 3.3: Day 3 누적 일지

- [ ] **Step 1: HISTORY 추가**

```markdown

---

## 2026-05-09 (Day 3): Bisect Engine (결정론)

### 한 일 (What)
- 결정론적 이진탐색 (단조성 가정 + LLM priorities 단축)
- Case 2 e2e: 4 CL 중 c2 범인을 ≤3회 빌드로 식별

### 막힌 것 (Blockers)
- (실제 작업 시 채울 것)

### 결정 (Decisions)
| 결정 | 채택 | 대안 | 근거 |
|---|---|---|---|
| Bisect 단축 | priorities → 정상 이진탐색 fallback | LLM 결과 그대로 | LLM 오답 시 결정론으로 수렴 (Case 4 차별 포인트) |
| 단조성 깨짐 | 호출측 책임 (현재 가정) | 자동 감지·롤백 | YAGNI |

### 측정 (Numbers)
- bisect 빌드 횟수: log₂(N), 4 CL ≤3회. priorities hit ≤2회

### 다음 (Next)
- Day 4: LLM #1·#2 통합

### 참고 (Refs)
- 단조성 = "범인 이후 커밋은 모두 bad". 비결정 빌드는 flaky 분류로 처리
```

- [ ] **Step 2: Commit**

```bash
git add build-self-healing/docs/HISTORY.md
git commit -m "Day 3: HISTORY 누적 (Bisect + Case 2 완료)"
```

---

# Day 4 — LLM #1·#2 통합

**오늘의 산출물:** Anthropic 클라이언트, Failure Classifier (Haiku), Cause Inferer (Sonnet). 모두 Mock 응답으로 단위 테스트.

---

### Task 4.1: Anthropic 클라이언트

**Files:**
- Create: `build-self-healing/src/llm/client.ts`

- [ ] **Step 1: 작성**

```typescript
import Anthropic from '@anthropic-ai/sdk';

export type ModelTier = 'classify' | 'reason';

const MODEL_MAP: Record<ModelTier, string> = {
  classify: 'claude-haiku-4-5-20251001',
  reason: 'claude-sonnet-4-6',
};

export interface LLMRequest {
  tier: ModelTier;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
}

export interface LLMResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreateTokens: number;
}

export interface LLMClient {
  call(req: LLMRequest): Promise<LLMResponse>;
}

export class AnthropicLLMClient implements LLMClient {
  private client: Anthropic;
  constructor(apiKey: string = process.env.ANTHROPIC_API_KEY ?? '') {
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY not set');
    this.client = new Anthropic({ apiKey });
  }

  async call(req: LLMRequest): Promise<LLMResponse> {
    const res = await this.client.messages.create({
      model: MODEL_MAP[req.tier],
      max_tokens: req.maxTokens ?? 1024,
      system: [
        { type: 'text', text: req.systemPrompt, cache_control: { type: 'ephemeral' } },
      ],
      messages: [{ role: 'user', content: req.userPrompt }],
    });
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map(b => b.text)
      .join('\n');
    const usage = res.usage as Anthropic.Usage & {
      cache_read_input_tokens?: number;
      cache_creation_input_tokens?: number;
    };
    return {
      text,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      cacheReadTokens: usage.cache_read_input_tokens ?? 0,
      cacheCreateTokens: usage.cache_creation_input_tokens ?? 0,
    };
  }
}

/** 테스트용 결정론 클라이언트 */
export class FakeLLMClient implements LLMClient {
  constructor(private responder: (req: LLMRequest) => string) {}
  async call(req: LLMRequest): Promise<LLMResponse> {
    return {
      text: this.responder(req),
      inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreateTokens: 0,
    };
  }
}
```

- [ ] **Step 2: 컴파일 검증**

Run: `cd build-self-healing && npx tsc --noEmit`
Expected: 에러 없음.

- [ ] **Step 3: Commit**

```bash
git add build-self-healing/src/llm/client.ts
git commit -m "Day 4: Anthropic 클라이언트 (Haiku 분류 + Sonnet 추론 + 프롬프트 캐시) + Fake 더블"
```

---

### Task 4.2: Failure Classifier (LLM #1, TDD)

**Files:**
- Create: `build-self-healing/src/llm/classifier.ts`
- Create: `build-self-healing/tests/llm/classifier.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

```typescript
import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { classifyFailure } from '../../src/llm/classifier';

describe('classifyFailure', () => {
  it('JSON 응답을 파싱', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify({
      type: 'compile', confidence: 0.92, reason: 'TS1109 syntax error',
    }));
    const r = await classifyFailure(fake, {
      gate: 'compile',
      logTail: 'src.ts(1,21): error TS1109: Expression expected.',
    });
    expect(r.type).toBe('compile');
    expect(r.confidence).toBeCloseTo(0.92);
  });

  it('boot 게이트 입력 시 systemPrompt에 게이트 정보 포함', async () => {
    let captured = '';
    const fake = new FakeLLMClient(req => {
      captured = req.systemPrompt;
      return JSON.stringify({ type: 'smoke_test', confidence: 0.85, reason: 'engine boot fail' });
    });
    const r = await classifyFailure(fake, { gate: 'boot', logTail: 'Engine boot failed' });
    expect(r.type).toBe('smoke_test');
    expect(captured).toContain('boot');
  });

  it('confidence < 0.5 그대로 통과 (자동 동작 차단은 호출측)', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify({
      type: 'env', confidence: 0.3, reason: 'unsure',
    }));
    const r = await classifyFailure(fake, { gate: 'compile', logTail: '...' });
    expect(r.confidence).toBe(0.3);
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `cd build-self-healing && npx vitest run tests/llm/classifier.test.ts`
Expected: FAIL.

- [ ] **Step 3: 구현 작성**

`src/llm/classifier.ts`:
```typescript
import type { LLMClient } from './client.js';
import type { ClassificationResult, BuildGate } from '../types.js';

const SYSTEM_PROMPT = `당신은 게임 빌드 실패 로그 분류기입니다.
빌드는 4개 게이트로 구성됩니다: compile → cook → boot → smoke.
입력으로 게이트와 로그 꼬리(200줄 이내)를 받아 다음 카테고리 중 하나로 분류하세요:

- compile: 컴파일러 오류 (TS, MSVC, gcc 등)
- test: 단위/통합 테스트 실패
- flaky: 재실행으로 통과 가능
- env: 환경 문제 (디스크, 권한, 외부 서비스)
- asset: 에셋 임포트 실패 (cook 게이트)
- shader: 셰이더 컴파일 실패 (cook 게이트)
- editor_crash: 에디터 크래시 (cook 게이트)
- smoke_test: 부팅 실패 또는 스모크 테스트 실패 (boot/smoke 게이트)

응답은 JSON 한 줄: {"type": "...", "confidence": 0~1, "reason": "1-2문장"}.`;

export async function classifyFailure(
  client: LLMClient,
  input: { gate: BuildGate; logTail: string },
): Promise<ClassificationResult> {
  const res = await client.call({
    tier: 'classify',
    systemPrompt: SYSTEM_PROMPT + `\n\n현재 게이트: ${input.gate}`,
    userPrompt: `<log>\n${input.logTail}\n</log>`,
    maxTokens: 200,
  });
  return parseJson(res.text);
}

function parseJson(text: string): ClassificationResult {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`classifyFailure: JSON not found in response: ${text}`);
  const obj = JSON.parse(match[0]);
  return {
    type: obj.type,
    confidence: Number(obj.confidence),
    reason: String(obj.reason ?? ''),
  };
}
```

- [ ] **Step 4: 통과 확인 + Commit**

Run: `cd build-self-healing && npx vitest run tests/llm/classifier.test.ts`
Expected: 3 passed.

```bash
git add build-self-healing/src/llm/classifier.ts build-self-healing/tests/llm/classifier.test.ts
git commit -m "Day 4: Failure Classifier (LLM #1, Haiku, JSON 응답 파싱)"
```

---

### Task 4.3: Cause Inferer (LLM #2, TDD)

**Files:**
- Create: `build-self-healing/src/llm/cause-inferer.ts`
- Create: `build-self-healing/tests/llm/cause-inferer.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

```typescript
import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { inferCauses } from '../../src/llm/cause-inferer';

describe('inferCauses', () => {
  it('likelihood 내림차순 반환', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify([
      { sha: 'c4', likelihood: 0.7, reason: 'div 추가' },
      { sha: 'c2', likelihood: 0.5, reason: 'render null' },
    ]));
    const r = await inferCauses(fake, {
      logTail: 'render returned null',
      diffs: [{ sha: 'c2', diff: '...' }, { sha: 'c4', diff: '...' }],
    });
    expect(r[0].sha).toBe('c4');
    expect(r[0].likelihood).toBeGreaterThan(r[1].likelihood);
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `cd build-self-healing && npx vitest run tests/llm/cause-inferer.test.ts`
Expected: FAIL.

- [ ] **Step 3: 구현**

`src/llm/cause-inferer.ts`:
```typescript
import type { LLMClient } from './client.js';
import type { CauseCandidate, CommitDiff } from '../types.js';

const SYSTEM_PROMPT = `당신은 게임 빌드 실패 원인 추론기입니다.
입력: 실패 로그 꼬리 + 후보 커밋들의 diff.
출력: 각 커밋의 likelihood (0~1), 이유 1-2문장. likelihood 내림차순으로 정렬.

응답은 JSON 배열만: [{"sha": "...", "likelihood": 0~1, "reason": "..."}, ...]
주의: 본인의 추측이 틀릴 수 있음을 likelihood로 표현. 확신 없으면 0.5 이하.`;

export async function inferCauses(
  client: LLMClient,
  input: { logTail: string; diffs: CommitDiff[] },
): Promise<CauseCandidate[]> {
  const diffsBlock = input.diffs.map(d => `[${d.sha}]\n${d.diff}`).join('\n\n---\n\n');
  const res = await client.call({
    tier: 'reason',
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: `<failure_log>\n${input.logTail}\n</failure_log>\n\n<candidate_diffs>\n${diffsBlock}\n</candidate_diffs>`,
    maxTokens: 1024,
  });
  return parseArray(res.text);
}

function parseArray(text: string): CauseCandidate[] {
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) throw new Error(`inferCauses: JSON array not found in response: ${text}`);
  const arr = JSON.parse(match[0]);
  return arr
    .map((o: { sha: unknown; likelihood: unknown; reason?: unknown }) => ({
      sha: String(o.sha),
      likelihood: Number(o.likelihood),
      reason: String(o.reason ?? ''),
    }))
    .sort((a: CauseCandidate, b: CauseCandidate) => b.likelihood - a.likelihood);
}
```

- [ ] **Step 4: 통과 + Commit**

Run: `cd build-self-healing && npx vitest run tests/llm/cause-inferer.test.ts`
Expected: 1 passed.

```bash
git add build-self-healing/src/llm/cause-inferer.ts build-self-healing/tests/llm/cause-inferer.test.ts
git commit -m "Day 4: Cause Inferer (LLM #2, Sonnet, likelihood 정렬)"
```

---

### Task 4.4: Day 4 누적 일지

- [ ] **Step 1: HISTORY 추가**

```markdown

---

## 2026-05-10 (Day 4): LLM 통합 (Classifier + Cause Inferer)

### 한 일 (What)
- Anthropic 클라이언트 (Haiku 분류 + Sonnet 추론 + 프롬프트 캐시 ephemeral)
- Failure Classifier — 게이트별 컨텍스트 + JSON 파싱
- Cause Inferer — likelihood 내림차순 정렬
- FakeLLMClient로 모든 단위 테스트 결정화

### 막힌 것 (Blockers)
- (실제 작업 시 채울 것)

### 결정 (Decisions)
| 결정 | 채택 | 대안 | 근거 |
|---|---|---|---|
| 프롬프트 형식 | system 안에 게이트 + user에 로그 | 모두 user | system은 캐시 대상 → 비용 절감 |
| 응답 파싱 | regex로 JSON 블록 추출 | response_format JSON 모드 | SDK 호환성 + 테스트 단순화 |
| 모델 선택 | Haiku 분류 / Sonnet 추론 | 단일 Sonnet | 비용·지연 분리 |

### 측정 (Numbers)
- 분류 호출 단가 추정: ~$0.0005/회 (Haiku)
- 추론 호출 단가 추정: ~$0.005/회 (Sonnet)

### 다음 (Next)
- Day 5: Decision Engine + Slack + Cases 3·4·5

### 참고 (Refs)
- 프롬프트 캐시 5분 TTL — 데모 시 짧은 간격으로 cache hit 기대
```

- [ ] **Step 2: Commit**

```bash
git add build-self-healing/docs/HISTORY.md
git commit -m "Day 4: HISTORY 누적 (LLM #1·#2 통합 완료)"
```

---

# Day 5 — Decision Engine + Slack HITL + Cases 3·4·5

**오늘의 산출물:** 룰 기반 분기, Slack 알림 (텍스트 모킹 또는 실제 Bolt), 3개 e2e 테스트.

---

### Task 5.1: Decision Engine (TDD)

**Files:**
- Create: `build-self-healing/src/engine/decision.ts`
- Create: `build-self-healing/tests/engine/decision.test.ts`

- [ ] **Step 1: 실패 테스트 작성**

```typescript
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

  it('여러 CL이지만 bisect로 1개 좁힘 → request_approval', () => {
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
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `cd build-self-healing && npx vitest run tests/engine/decision.test.ts`
Expected: FAIL.

- [ ] **Step 3: 구현 작성**

`src/engine/decision.ts`:
```typescript
import type {
  ClassificationResult, CauseCandidate, DecisionResult, ProtectionRules,
} from '../types.js';

export interface DecisionInput {
  classification: ClassificationResult;
  candidates: Array<CauseCandidate & { changedFiles: string[] }>;
  bisectedCulprit?: string;
  rules: ProtectionRules;
}

const ALWAYS_HUMAN_TYPES = new Set<string>(['smoke_test', 'asset', 'editor_crash']);

export function decide(input: DecisionInput): DecisionResult {
  const { classification: cls, candidates, rules } = input;

  if (cls.type === 'flaky' && cls.confidence >= 0.8) {
    return { action: 'retry', reason: 'flaky 분류 (재실행)' };
  }
  if (cls.type === 'env') {
    return { action: 'ignore', reason: '환경 문제 — 자동 처리 안 함' };
  }
  if (cls.confidence < 0.5) {
    return { action: 'request_approval', reason: `LLM confidence(${cls.confidence}) 낮음` };
  }
  if (ALWAYS_HUMAN_TYPES.has(cls.type)) {
    const target = input.bisectedCulprit ?? candidates[0]?.sha;
    return { action: 'request_approval', targetSha: target, reason: `${cls.type}는 항상 사람 승인` };
  }

  const target = input.bisectedCulprit
    ? candidates.find(c => c.sha === input.bisectedCulprit) ?? candidates[0]
    : candidates[0];
  if (!target) {
    return { action: 'request_approval', reason: '후보 없음' };
  }

  const touchesProtected = target.changedFiles.some(p =>
    rules.alwaysHumanApproval.some(pattern => globMatch(pattern, p)),
  );
  if (touchesProtected) {
    return { action: 'request_approval', targetSha: target.sha, reason: '보호 경로 변경 포함' };
  }

  if (input.bisectedCulprit && candidates.length > 1) {
    return { action: 'request_approval', targetSha: target.sha, reason: 'bisect 결과 — 사람 확인 후 revert' };
  }

  if (candidates.length === 1 && target.likelihood >= 0.8) {
    return { action: 'auto_revert', targetSha: target.sha, reason: '단일 CL + 높은 likelihood + 안전 경로' };
  }

  return { action: 'request_approval', targetSha: target.sha, reason: '기본은 사람 승인' };
}

function globMatch(pattern: string, path: string): boolean {
  const re = new RegExp(
    '^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*') + '$',
  );
  return re.test(path);
}
```

- [ ] **Step 4: 통과 확인 + Commit**

Run: `cd build-self-healing && npx vitest run tests/engine/decision.test.ts`
Expected: 7 passed.

```bash
git add build-self-healing/src/engine/decision.ts build-self-healing/tests/engine/decision.test.ts
git commit -m "Day 5: Decision Engine (룰 7개, smoke/asset/editor_crash 항상 사람 승인)"
```

---

### Task 5.2: Slack Notifier (LLM #3 + 텍스트 모킹 토글)

**Files:**
- Create: `build-self-healing/src/llm/notifier.ts`
- Create: `build-self-healing/src/slack/notifier.ts`

- [ ] **Step 1: LLM #3 메시지 작성기**

`src/llm/notifier.ts`:
```typescript
import type { LLMClient } from './client.js';
import type { DecisionResult, ClassificationResult } from '../types.js';

const SYSTEM_PROMPT = `당신은 게임 빌드 매니저용 슬랙 메시지 작성기입니다.
한국어, 1-3줄, 핵심만. 과장된 수식어 금지.
포맷:
- 첫 줄: 무슨 일이 났나 (게이트 + 분류 + 신뢰도)
- 둘째 줄: 어떤 결정을 했나
- 셋째 줄(선택): 대상 커밋·근거`;

export async function composeNotification(
  client: LLMClient,
  ctx: {
    decision: DecisionResult;
    classification: ClassificationResult;
    gate: string;
    commitMessage?: string;
  },
): Promise<string> {
  const res = await client.call({
    tier: 'reason',
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: `결정: ${JSON.stringify(ctx.decision)}\n분류: ${JSON.stringify(ctx.classification)}\n게이트: ${ctx.gate}\n대상 커밋 메시지: ${ctx.commitMessage ?? '-'}`,
    maxTokens: 300,
  });
  return res.text.trim();
}
```

- [ ] **Step 2: Slack sink (모킹 + Bolt)**

`src/slack/notifier.ts`:
```typescript
import { App } from '@slack/bolt';

export interface SlackPayload {
  text: string;
  approveValue?: string;
}

export interface SlackSink {
  send(p: SlackPayload): Promise<void>;
  onApprove(handler: (value: string) => void): void;
  start?(): Promise<void>;
}

/** 데모 안전망: stdout 모킹 + 외부 트리거로 승인 시뮬레이션 */
export class StdoutSlackSink implements SlackSink {
  private approveHandlers: Array<(v: string) => void> = [];
  async send(p: SlackPayload): Promise<void> {
    console.log('\n[slack-mock] ' + p.text);
    if (p.approveValue) {
      console.log(`[slack-mock] (button: approve ${p.approveValue})`);
    }
  }
  onApprove(h: (v: string) => void): void { this.approveHandlers.push(h); }
  triggerApproval(value: string): void {
    for (const h of this.approveHandlers) h(value);
  }
}

export class BoltSlackSink implements SlackSink {
  private app: App;
  private channel: string;
  private approveHandlers: Array<(v: string) => void> = [];
  constructor(opts: { token: string; signingSecret: string; channel: string }) {
    this.channel = opts.channel;
    this.app = new App({ token: opts.token, signingSecret: opts.signingSecret });
    this.app.action('approve_revert', async ({ body, ack }) => {
      await ack();
      const value = (body as { actions?: Array<{ value?: string }> }).actions?.[0]?.value ?? '';
      for (const h of this.approveHandlers) h(value);
    });
  }
  async start(port = 3000): Promise<void> { await this.app.start(port); }
  async send(p: SlackPayload): Promise<void> {
    await this.app.client.chat.postMessage({
      channel: this.channel,
      text: p.text,
      blocks: p.approveValue ? [
        { type: 'section', text: { type: 'mrkdwn', text: p.text } },
        { type: 'actions', elements: [
          { type: 'button', text: { type: 'plain_text', text: '승인 (revert)' }, action_id: 'approve_revert', value: p.approveValue, style: 'primary' },
        ] },
      ] : undefined,
    });
  }
  onApprove(h: (v: string) => void): void { this.approveHandlers.push(h); }
}
```

- [ ] **Step 3: 컴파일 + Commit**

Run: `cd build-self-healing && npx tsc --noEmit`
Expected: 에러 없음.

```bash
git add build-self-healing/src/llm/notifier.ts build-self-healing/src/slack/notifier.ts
git commit -m "Day 5: Slack Notifier (LLM #3 + Stdout 모킹 + Bolt 토글)"
```

---

### Task 5.3: Case 3 e2e — flaky → retry

**Files:**
- Create: `build-self-healing/tests/e2e/case3-flaky.test.ts`

- [ ] **Step 1: 테스트 작성**

```typescript
import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { classifyFailure } from '../../src/llm/classifier';
import { decide } from '../../src/engine/decision';

describe('Case 3: flaky 분류 → retry, revert 안 함', () => {
  it('flaky + confidence 0.85 → retry', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify({
      type: 'flaky', confidence: 0.85, reason: 'connection reset',
    }));
    const cls = await classifyFailure(fake, { gate: 'compile', logTail: 'connection reset by peer' });
    const r = decide({
      classification: cls,
      candidates: [],
      rules: { alwaysHumanApproval: [], autoRevertAllowed: [] },
    });
    expect(r.action).toBe('retry');
  });
});
```

- [ ] **Step 2: 통과 + Commit**

Run: `cd build-self-healing && npx vitest run tests/e2e/case3-flaky.test.ts`
Expected: 1 passed.

```bash
git add build-self-healing/tests/e2e/case3-flaky.test.ts
git commit -m "Day 5: Case 3 e2e — flaky 분류 → retry, 알림 없음"
```

---

### Task 5.4: Case 4 e2e — LLM 추측 뒤집기

**Files:**
- Create: `build-self-healing/tests/e2e/case4-llm-overruled.test.ts`

- [ ] **Step 1: 테스트 작성**

```typescript
import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { inferCauses } from '../../src/llm/cause-inferer';
import { bisect } from '../../src/engine/bisect';

describe('Case 4: LLM 추측 c3, 실제 범인 c2 → bisect로 결정론 수렴', () => {
  it('priorities=c3 hit 실패 → 정상 이진탐색이 c2 식별', async () => {
    const fake = new FakeLLMClient(() => JSON.stringify([
      { sha: 'c3', likelihood: 0.7, reason: 'LLM 추측 (틀림)' },
      { sha: 'c2', likelihood: 0.4, reason: '' },
    ]));
    const causes = await inferCauses(fake, {
      logTail: 'render returned null',
      diffs: [{ sha: 'c2', diff: '...' }, { sha: 'c3', diff: '...' }],
    });
    expect(causes[0].sha).toBe('c3');

    const culprit = 'c2';
    const candidates = ['c1', 'c2', 'c3', 'c4'];
    const isBad = async (sha: string) =>
      candidates.indexOf(sha) >= candidates.indexOf(culprit);
    const result = await bisect(candidates, isBad, { priorities: causes.map(c => c.sha) });
    expect(result.culprit).toBe(culprit);
    expect(result.steps[0].sha).toBe('c3');
  });
});
```

- [ ] **Step 2: 통과 + Commit**

Run: `cd build-self-healing && npx vitest run tests/e2e/case4-llm-overruled.test.ts`
Expected: 1 passed.

```bash
git add build-self-healing/tests/e2e/case4-llm-overruled.test.ts
git commit -m "Day 5: Case 4 e2e — LLM 추측 hit 실패 → 결정론이 진짜 범인 식별"
```

---

### Task 5.5: Case 5 e2e — smoke_test (boot 실패)

**Files:**
- Create: `build-self-healing/tests/e2e/case5-smoke-test.test.ts`

- [ ] **Step 1: 테스트 작성**

```typescript
import { describe, it, expect } from 'vitest';
import { FakeLLMClient } from '../../src/llm/client';
import { classifyFailure } from '../../src/llm/classifier';
import { decide } from '../../src/engine/decision';
import { StdoutSlackSink } from '../../src/slack/notifier';
import { composeNotification } from '../../src/llm/notifier';

describe('Case 5: 빌드 성공·부팅 실패 → smoke_test → 사람 승인', () => {
  it('boot 로그 → smoke_test 분류 → request_approval → Slack', async () => {
    const classifyFake = new FakeLLMClient(() => JSON.stringify({
      type: 'smoke_test', confidence: 0.88, reason: 'sprite missing-asset.png 로드 실패',
    }));
    const cls = await classifyFailure(classifyFake, {
      gate: 'boot',
      logTail: 'AssetLoadError: missing-asset.png not found at path Content/character.json#sprite',
    });
    expect(cls.type).toBe('smoke_test');

    const decision = decide({
      classification: cls,
      candidates: [{ sha: 'c1', likelihood: 0.9, reason: '', changedFiles: ['Content/character.json'] }],
      rules: { alwaysHumanApproval: ['main/**'], autoRevertAllowed: ['Content/**'] },
    });
    expect(decision.action).toBe('request_approval');

    const noteFake = new FakeLLMClient(() => '*[boot 실패]* smoke_test (88%)\n사람 승인 요청 (revert 대상 c1).');
    const msg = await composeNotification(noteFake, {
      decision, classification: cls, gate: 'boot', commitMessage: 'character.json sprite 변경',
    });

    const sink = new StdoutSlackSink();
    const approvals: string[] = [];
    sink.onApprove(v => approvals.push(v));
    await sink.send({ text: msg, approveValue: 'c1' });
    sink.triggerApproval('c1');
    expect(approvals).toEqual(['c1']);
  });
});
```

- [ ] **Step 2: 통과 + Commit**

Run: `cd build-self-healing && npx vitest run tests/e2e/case5-smoke-test.test.ts`
Expected: 1 passed.

```bash
git add build-self-healing/tests/e2e/case5-smoke-test.test.ts
git commit -m "Day 5: Case 5 e2e — smoke_test 분류 → 사람 승인 → Slack + 승인 콜백"
```

---

### Task 5.6: Day 5 누적 일지

- [ ] **Step 1: HISTORY 추가**

```markdown

---

## 2026-05-11 (Day 5): Decision Engine + Slack HITL + Cases 3·4·5

### 한 일 (What)
- Decision Engine — 7개 룰 (flaky→retry, env→ignore, smoke/asset/editor_crash 항상 사람 승인, 보호 경로 사람 승인, 단일 CL 자동, 그 외 사람 승인)
- LLM #3 메시지 작성기 (Sonnet, 한국어 1-3줄)
- Slack Notifier — Stdout 모킹 + Bolt 실구현 토글 (`USE_SLACK_MOCK`)
- Case 3 (flaky→retry), Case 4 (LLM 추측 뒤집기), Case 5 (smoke_test 사람 승인) e2e 통과

### 막힌 것 (Blockers)
- (실제 작업 시 채울 것)

### 결정 (Decisions)
| 결정 | 채택 | 대안 | 근거 |
|---|---|---|---|
| 룰 우선순위 | env → flaky → confidence → 카테고리 → 보호 경로 → 자동/수동 | 단순 매트릭스 | 짧은 회로 순서가 디버깅 쉬움 |
| Slack 토글 | env var `USE_SLACK_MOCK` | 빌드 플래그 | 데모 시 실시간 토글 가능 |
| LLM #3 톤 | 1-3줄 한국어, 과장 금지 | 풍부한 컨텍스트 | CLAUDE.md "겸손하되 강점" 일관 |

### 측정 (Numbers)
- Decision 단위 테스트 7건 (룰 7개 1:1 매핑)
- e2e 누적: 5종

### 다음 (Next)
- Day 6: Orchestrator + Metrics + ARCHITECTURE + 최종 README

### 참고 (Refs)
- Slack 실연결은 ngrok + 무료 워크스페이스. 영상에서만 사용.
```

- [ ] **Step 2: Commit**

```bash
git add build-self-healing/docs/HISTORY.md
git commit -m "Day 5: HISTORY 누적 (Decision + Slack + 5 케이스)"
```

---

# Day 6 — Orchestrator · Metrics · ARCHITECTURE · 최종 README · 시연

**오늘의 산출물:** 메트릭 그래프, 아키텍처 다이어그램, 최종 README, (선택) Loom 영상.

---

### Task 6.1: Orchestrator (모든 컴포넌트 결선)

**Files:**
- Create: `build-self-healing/src/orchestrator.ts`
- Create: `build-self-healing/src/index.ts`

- [ ] **Step 1: orchestrator 작성**

`src/orchestrator.ts`:
```typescript
import type Database from 'better-sqlite3';
import type { CIProvider } from './adapters/ci.js';
import type { VCSProvider } from './adapters/vcs.js';
import type { LLMClient } from './llm/client.js';
import type { SlackSink } from './slack/notifier.js';
import type { ProtectionRules } from './types.js';
import { Detector, FailureEvent } from './engine/detector.js';
import { bisect } from './engine/bisect.js';
import { decide } from './engine/decision.js';
import { classifyFailure } from './llm/classifier.js';
import { inferCauses } from './llm/cause-inferer.js';
import { composeNotification } from './llm/notifier.js';
import { writeAuditEntry } from './audit/log.js';

export interface OrchestratorOptions {
  vcs: VCSProvider;
  ci: CIProvider;
  llm: LLMClient;
  slack: SlackSink;
  audit: Database.Database;
  rules: ProtectionRules;
  candidateRange: number;
}

export class Orchestrator {
  private detector: Detector;
  constructor(private opts: OrchestratorOptions) {
    this.detector = new Detector(opts.ci);
    this.detector.onFailure(e => void this.handle(e));
    opts.slack.onApprove(value => void this.onApprove(value));
  }

  private async handle(e: FailureEvent): Promise<void> {
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'detect', data: e });

    const cls = await classifyFailure(this.opts.llm, { gate: e.gate, logTail: e.logTail });
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'classify', data: cls });

    if (cls.type === 'flaky' || cls.type === 'env') {
      const decision = decide({ classification: cls, candidates: [], rules: this.opts.rules });
      writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'decide', data: decision });
      return;
    }

    const fromSha = `${e.commit}~${this.opts.candidateRange}`;
    const commits = await this.opts.vcs.listCommitsBetween(fromSha, e.commit);
    const diffs = await Promise.all(commits.map(async c => ({ sha: c.sha, diff: await this.opts.vcs.getCommitDiff(c.sha) })));
    const causes = await inferCauses(this.opts.llm, { logTail: e.logTail, diffs });
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'cause_infer', data: causes });

    let bisectedCulprit: string | undefined;
    if (commits.length > 1) {
      const result = await bisect(commits.map(c => c.sha), async sha => {
        const id = await this.opts.ci.triggerBuild(sha);
        await pollUntilDone(this.opts.ci, id);
        return (await this.opts.ci.getBuildStatus(id)).state === 'failed';
      }, { priorities: causes.map(c => c.sha) });
      bisectedCulprit = result.culprit;
      writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'bisect_step', data: result });
    }

    const candidates = commits.map(c => ({
      sha: c.sha,
      likelihood: causes.find(x => x.sha === c.sha)?.likelihood ?? 0.5,
      reason: '',
      changedFiles: c.changedFiles,
    }));
    const decision = decide({ classification: cls, candidates, bisectedCulprit, rules: this.opts.rules });
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'decide', data: decision });

    const msg = await composeNotification(this.opts.llm, {
      decision, classification: cls, gate: e.gate,
      commitMessage: commits.find(c => c.sha === decision.targetSha)?.message,
    });
    writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'notify', data: { msg, decision } });

    if (decision.action === 'auto_revert' && decision.targetSha) {
      const pr = await this.opts.vcs.createRevertPR(decision.targetSha, {
        title: `Auto-revert ${decision.targetSha.slice(0, 7)}`,
        body: decision.reason,
        branch: `auto/revert-${decision.targetSha.slice(0, 7)}`,
      });
      writeAuditEntry(this.opts.audit, { buildId: e.buildId, stage: 'revert_pr', data: pr });
      await this.opts.slack.send({ text: `${msg}\n자동 revert PR: ${pr.url}` });
    } else if (decision.action === 'request_approval' && decision.targetSha) {
      await this.opts.slack.send({ text: msg, approveValue: decision.targetSha });
    } else {
      await this.opts.slack.send({ text: msg });
    }
  }

  private async onApprove(targetSha: string): Promise<void> {
    writeAuditEntry(this.opts.audit, { buildId: 'manual', stage: 'approval', data: { targetSha } });
    const pr = await this.opts.vcs.createRevertPR(targetSha, {
      title: `Approved revert ${targetSha.slice(0, 7)}`,
      body: 'human-approved',
      branch: `manual/revert-${targetSha.slice(0, 7)}`,
    });
    writeAuditEntry(this.opts.audit, { buildId: 'manual', stage: 'revert_pr', data: pr });
  }
}

async function pollUntilDone(ci: CIProvider, id: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    const s = await ci.getBuildStatus(id);
    if (s.state === 'success' || s.state === 'failed') return;
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('build poll timeout');
}
```

`src/index.ts`:
```typescript
import 'dotenv/config';
import { GitVCSProvider } from './adapters/vcs.js';
import { MockCIProvider } from './adapters/mock-ci.js';
import { AnthropicLLMClient } from './llm/client.js';
import { StdoutSlackSink, BoltSlackSink, SlackSink } from './slack/notifier.js';
import { openAuditDb } from './audit/db.js';
import { loadProtectionRules } from './policy/protected-paths.js';
import { Orchestrator } from './orchestrator.js';

async function main() {
  const useMock = process.env.USE_SLACK_MOCK !== 'false';
  const vcs = new GitVCSProvider(process.env.REPO_PATH ?? './demo-repo');
  const ci = new MockCIProvider({});
  const llm = new AnthropicLLMClient();
  const slack: SlackSink = useMock
    ? new StdoutSlackSink()
    : new BoltSlackSink({
        token: process.env.SLACK_BOT_TOKEN ?? '',
        signingSecret: process.env.SLACK_SIGNING_SECRET ?? '',
        channel: process.env.SLACK_CHANNEL_ID ?? '',
      });
  if (slack.start) await slack.start();
  const audit = openAuditDb('./audit.db');
  const rules = loadProtectionRules('./policy/protected-paths.yaml');
  new Orchestrator({ vcs, ci, llm, slack, audit, rules, candidateRange: 5 });
  console.log('build-self-healing: orchestrator started.');
}

main().catch(err => { console.error(err); process.exit(1); });
```

- [ ] **Step 2: 컴파일 + Commit**

Run: `cd build-self-healing && npx tsc --noEmit`
Expected: 에러 없음.

```bash
git add build-self-healing/src/orchestrator.ts build-self-healing/src/index.ts
git commit -m "Day 6: Orchestrator (전 파이프라인 결선) + 엔트리 포인트"
```

---

### Task 6.2: Metrics 추출 스크립트

**Files:**
- Create: `build-self-healing/scripts/extract-metrics.ts`
- Create: `build-self-healing/docs/METRICS.md`

- [ ] **Step 1: 스크립트 작성**

`scripts/extract-metrics.ts`:
```typescript
import { openAuditDb } from '../src/audit/db.js';
import { readRecentEntries } from '../src/audit/log.js';

const db = openAuditDb('./audit.db');
const entries = readRecentEntries(db, 500);

const byBuild = new Map<string, typeof entries>();
for (const e of entries) {
  const arr = byBuild.get(e.buildId) ?? [];
  arr.push(e);
  byBuild.set(e.buildId, arr);
}

const timeToGreenSamples: number[] = [];
let autoCount = 0;
let manualCount = 0;
let ignoreCount = 0;

for (const [, arr] of byBuild) {
  arr.sort((a, b) => a.id - b.id);
  const detect = arr.find(e => e.stage === 'detect');
  const revert = arr.find(e => e.stage === 'revert_pr');
  if (detect && revert) {
    const dt = new Date(revert.ts).getTime() - new Date(detect.ts).getTime();
    timeToGreenSamples.push(dt / 1000);
  }
  const decision = arr.find(e => e.stage === 'decide');
  if (decision) {
    const action = (decision.data as { action?: string }).action;
    if (action === 'auto_revert') autoCount++;
    else if (action === 'request_approval') manualCount++;
    else if (action === 'ignore' || action === 'retry') ignoreCount++;
  }
}

const total = autoCount + manualCount;
const autoRate = total === 0 ? 0 : autoCount / total;
const avgTtg = timeToGreenSamples.length === 0
  ? 0
  : timeToGreenSamples.reduce((s, x) => s + x, 0) / timeToGreenSamples.length;

console.log(JSON.stringify({
  builds: byBuild.size,
  autoRevertCount: autoCount,
  approvalRequestCount: manualCount,
  ignoredOrRetried: ignoreCount,
  autoRevertRate: autoRate,
  avgTimeToGreenSec: avgTtg,
}, null, 2));
```

- [ ] **Step 2: METRICS.md 작성**

`docs/METRICS.md`:
```markdown
# 측정 결과

## KPI 정의 (spec §7)

| KPI | 정의 | 시연 목표 |
|---|---|---|
| Time-to-green | detect → revert_pr 시각 차 | < 10분 |
| 자동 처리율 | auto_revert / (auto_revert + request_approval) | 60% |
| 분류 정확도 | 시드 라벨 vs LLM #1 분류 일치율 | > 85% |
| LLM 추측 hit율 | LLM #2 1순위가 실제 범인 | > 50% |
| False auto-revert | 잘못된 자동 revert 건수 | 0건 |

## 추출 방법

```
npm run metrics
```

audit DB의 `detect` / `revert_pr` / `decide` 단계 로그를 빌드별로 묶어 계산.

## 시연 결과 (Day 6 측정)

| KPI | 측정값 | 목표 | 비고 |
|---|---|---|---|
| Time-to-green (avg) | TBD | < 10min | Mock CI 빌드 시간 30s 가정 |
| 자동 처리율 | TBD | 60% | Case 1만 자동 |
| 분류 정확도 | TBD | 85% | Fake LLM 사용 시 100% |
| LLM 추측 hit율 | TBD | 50% | Case 4가 의도적 miss |
| False auto-revert | 0 | 0 | 룰로 차단 |
```

- [ ] **Step 3: 동작 확인 + Commit**

Run: `cd build-self-healing && npx tsx scripts/extract-metrics.ts`
Expected: JSON 출력 (빈 DB면 모든 카운트 0).

```bash
git add build-self-healing/scripts/extract-metrics.ts build-self-healing/docs/METRICS.md
git commit -m "Day 6: Metrics 추출 스크립트 + KPI 문서"
```

---

### Task 6.3: ARCHITECTURE.md

**Files:**
- Create: `build-self-healing/docs/ARCHITECTURE.md`

- [ ] **Step 1: 작성**

```markdown
# 아키텍처

## 데이터 흐름

```
[CI Webhook] ─→ [Detector] ─→ [Classifier (LLM #1)] ─┐
                                                      │
                          [Cause Inferer (LLM #2)] ──┴→ [Bisect Engine]
                                                                 │
                                                       [Decision Engine]
                                                                 │
                                                ┌────────────────┴───────────┐
                                                ▼                            ▼
                                        [Slack Notifier (LLM #3)]       [Auto Revert PR]
                                                │
                                          [HITL 승인 콜백]
```

## 컴포넌트 책임

| 컴포넌트 | 결정론/LLM | 의존 |
|---|---|---|
| Detector | 결정론 | CIProvider |
| Failure Classifier | LLM #1 (Haiku) | LLMClient |
| Bisect Engine | 결정론 | VCSProvider, CIProvider |
| Cause Inferer | LLM #2 (Sonnet) | VCSProvider, LLMClient |
| Decision Engine | 결정론 (룰) | ProtectionRules |
| Slack Notifier | LLM #3 (Sonnet) + 결정론 발송 | LLMClient, SlackSink |
| Audit Log | 결정론 | SQLite |

## 빌드 게이트 모델 (게임 빌드 특화)

```
[1] Compile → [2] Cook/Package → [3] Boot → [4] Smoke
```

일반 SW 빌드는 [1]까지지만, 게임 빌드는 4게이트 모두 통과해야 "성공". 본 시스템은 4게이트 모두 모니터링.

## 어댑터 인터페이스

`VCSProvider` (`Git / Perforce-stub`), `CIProvider` (`Mock / Jenkins-stub`).
실제 환경 적용 시 어댑터만 구현하면 핵심 로직은 그대로 사용 가능.

## LLM이 들어가는 정확한 3지점

1. **Failure Classifier** — 자연어 로그 → 카테고리 (정규식은 깨짐)
2. **Cause Inferer** — diff 의미 연관성 추론 (likelihood 내림차순)
3. **Notification Composer** — 사람이 읽을 한국어 메시지

**그 외는 결정론**. 면접 답변에서 "AI를 어디에 안 쓸지를 안다"는 시그널.

## 신뢰성 / 통제 가능성 메커니즘

| 메커니즘 | 구현 위치 |
|---|---|
| HITL 승인 | Decision Engine 룰 + Slack 버튼 |
| 자동 동작 금지 영역 | `policy/protected-paths.yaml` |
| 감사 추적성 | 모든 단계 SQLite audit |
| LLM 불확실성 흡수 | confidence < 0.5 → 자동 동작 안 함 |
| 셸 미경유 | `spawnSync` 배열 인자 사용 |
```

- [ ] **Step 2: Commit**

```bash
git add build-self-healing/docs/ARCHITECTURE.md
git commit -m "Day 6: ARCHITECTURE.md (데이터 흐름·4게이트·LLM 3지점·신뢰성)"
```

---

### Task 6.4: 최종 README 정리

**Files:**
- Modify: `build-self-healing/README.md`

- [ ] **Step 1: 기존 README의 "상태"·"진행 일정" 섹션을 다음으로 교체**

```markdown
**상태**: Day 6 — 6일 구현 완료, 시연 준비 (2026-05-12)

## 빠른 시작

```
cd build-self-healing
npm install
cp .env.example .env  # ANTHROPIC_API_KEY, USE_SLACK_MOCK=true 권장
npm run demo:seed     # demo-repo 생성
npm test              # ~25건 테스트 통과 확인
npm run demo:run      # 5개 케이스 시연 (stdout)
npm run metrics       # KPI 출력
```

## 시연 5종

| Case | 분류 | 결정 | 차별 포인트 |
|---|---|---|---|
| 1 | compile | 자동 revert | 5분 안에 그린 복구 |
| 2 | compile (다중 CL) | bisect → 사람 승인 | 결정론적 이진탐색 |
| 3 | flaky | retry | 사람 시간 보호 |
| 4 | compile (LLM 추측 실패) | bisect로 결정론 수렴 | "AI 맹신 안 함" 시그널 |
| 5 | smoke_test (boot 실패) | 사람 승인 | 게임 빌드 도메인 깊이 |

## 진행 일정 (실측)

| Day | 산출물 | 검증 |
|---|---|---|
| 0 ✅ | 설계 (스펙 + HISTORY 시작) | 12 섹션, 8 카테고리 |
| 1 ✅ | 스켈레톤·어댑터·시드 레포 | 4 단위 테스트 |
| 2 ✅ | Mock CI·Detector·단순 revert | Case 1 e2e |
| 3 ✅ | Bisect Engine | Case 2 e2e (≤3회 빌드) |
| 4 ✅ | LLM #1·#2 | 단위 테스트 4건 |
| 5 ✅ | Decision + Slack + Cases 3·4·5 | 7 룰 + 3 e2e |
| 6 ✅ | Orchestrator·Metrics·문서·시연 | 영상 |

## 개발 회고

자세한 내용은 [`docs/HISTORY.md`](docs/HISTORY.md) — 매 세션 누적된 일지에서 발췌. 각 Day의 막힌 점·결정·근거를 그대로 보존.
핵심 의사결정의 근거는 [`docs/DECISIONS.md`](docs/DECISIONS.md).
```

- [ ] **Step 2: Commit**

```bash
git add build-self-healing/README.md
git commit -m "Day 6: README 최종 정리 (실측 일정·시연 5종·HISTORY 인용)"
```

---

### Task 6.5: Day 6 누적 일지 + 최종 회고

- [ ] **Step 1: HISTORY 마지막 항목 추가**

```markdown

---

## 2026-05-12 (Day 6): Orchestrator·Metrics·문서·시연

### 한 일 (What)
- Orchestrator (전 파이프라인 결선) + 엔트리 포인트
- Metrics 추출 스크립트 + METRICS.md
- ARCHITECTURE.md (4게이트·LLM 3지점·신뢰성 메커니즘)
- README 최종 정리 (HISTORY 인용 + 시연 5종)

### 막힌 것 (Blockers)
- (실제 작업 시 채울 것 — Slack Bolt·ngrok·Loom 녹화 등)

### 결정 (Decisions)
| 결정 | 채택 | 대안 | 근거 |
|---|---|---|---|
| 시연 영상 | Loom (Stdout 모킹 + 실 Slack 한 번씩) | 풀 실 Slack | 시간 절약 + 핵심 시그널 보존 |
| Metrics 시각화 | 표 + JSON | matplotlib 차트 | 정량 5종 → 표가 명확 |

### 측정 (Numbers)
- 총 테스트: ~25건 (단위 ~20 + e2e 5)
- 총 LOC: ~1,500줄
- 의사결정 누적: D-001~D-006 + Day별 추가
- 누적 작업 시간: ~24시간

### 다음 (Next)
- 회사별 README 강조점 조정
- 면접 질문 매핑 메모 (DECISIONS 인용 가능 항목)

### 참고 (Refs)
- 4단 누적 구조: spec → HISTORY → DECISIONS → 최종 README. 면접 답변 소스 = HISTORY/DECISIONS 직접 인용.
```

- [ ] **Step 2: 모든 테스트 통과 최종 확인**

Run: `cd build-self-healing && npm test`
Expected: 모든 테스트 통과 (~25건).

- [ ] **Step 3: 최종 commit**

```bash
git add build-self-healing/docs/HISTORY.md
git commit -m "Day 6: HISTORY 마무리 + 24시간 누적 회고 (포트폴리오 완성)"
```

---

## Self-Review 결과

**1. 스펙 커버리지**
- §1 Goal·Non-goals: ✓ (Task 1.5 Perforce/Jenkins 스텁, README 명시)
- §2 빌드 환경: ✓ (Day 1 어댑터 + Day 4 Anthropic + Day 2 SQLite + Day 5 Slack)
- §3 시스템 아키텍처 + 4게이트: ✓ (Day 2 Mock CI + Day 6 ARCHITECTURE)
- §4 LLM 3지점 + 8 카테고리: ✓ (Day 4·5)
- §5 HITL 분기: ✓ (Day 5 Decision Engine 7 룰)
- §6 시연 5종: ✓ (Cases 1~5 e2e)
- §7 메트릭: ✓ (Day 6 extract-metrics + METRICS.md)
- §8 6일 일정: ✓ (Day별 매핑)
- §9 문서 구조 + HISTORY 운영: ✓ (Task 1.8부터 Day별 누적)
- §10 리스크 완화: ✓ (Slack stdout 모킹·Perforce 스텁·prompt cache)
- §11 결정 대기 항목 5종: 구현 중 묻기 (기본값으로 진행, 사용자 도메인 결정으로 수정 가능)

**2. Placeholder scan**: 모든 step에 실제 코드/명령. METRICS.md "TBD"는 Day 6 측정 후 채울 표 칸 — 의도된 빈 자리.

**3. Type consistency**:
- `FailureType` (types.ts) → classifier·decision 일관 ✓
- `BuildGate` ('compile'|'cook'|'boot'|'smoke') → mock-ci·detector·classifier 일관 ✓
- `BuildStatus` 디스크리미네이티드 유니언 → 모든 사용처 일관 ✓
- `ProtectionRules` (camelCase) → policy 로더가 변환 ✓
- `DecisionResult.action` 4개 → decision 모든 분기 ✓
- `ClassificationResult.confidence` 0~1 → classifier·decision 일관 ✓
- `CauseCandidate.likelihood` → cause-inferer·decision 일관 ✓

이상 없음.

---

## Execution Handoff

**Plan complete and saved to `docs/superpowers/plans/2026-05-06-build-self-healing-implementation.md`. Two execution options:**

**1. Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks, fast iteration

**2. Inline Execution** — Execute tasks in this session using executing-plans, batch execution with checkpoints

**Which approach?**
