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
