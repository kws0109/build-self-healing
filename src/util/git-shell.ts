import { spawnSync } from 'node:child_process';

export interface GitShellResult {
  stdout: string;
  stderr: string;
  status: number;
}

// 셸 미경유. 인자는 모두 배열로 전달 → 명령어 주입 불가.
// 테스트 setup, seed 스크립트 전용. 운영 코드는 simple-git 사용.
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
