// 同一張圖多畫幾個版本來挑：node scripts/gen-candidates.mjs <張數> <圖名> [圖名…]，存在 art-src/_raw/
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promptFor, sizeOf } from './art-prompts.mjs';
const DRAW_PY = process.env.DRAW_PY || join(homedir(), '.claude', 'skills', 'draw', 'draw.py');
const [n, ...names] = process.argv.slice(2);
await Promise.all(names.map((name) => new Promise((done) => {
  const p = spawn('python', [DRAW_PY, promptFor(name), '--size', sizeOf(name), '--quality', 'low', '--n', n, '--name', name, '--outdir', 'art-src/_raw'], { env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (c) => { console.log(name, 'exit', c, out.trim().slice(-300)); done(); });
})));
