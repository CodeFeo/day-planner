import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: 'inherit', shell: true });
const out = (cmd, cwd = root) => execSync(cmd, { cwd, encoding: 'utf8' }).trim();

execSync(process.platform === 'win32' ? 'npm.cmd run build' : 'npm run build', { cwd: root, stdio: 'inherit', shell: true });

const remote = out('git remote get-url origin');
const tmp = mkdtempSync(join(tmpdir(), 'dayplan-pages-'));
try {
  run(`git init -b gh-pages "${tmp}"`);
  run(`git remote add origin "${remote}"`, tmp);
  let baseRef = '';
  try {
    out('git fetch origin gh-pages', tmp);
    baseRef = 'origin/gh-pages';
  } catch {
    baseRef = '';
  }

  const git = (args) => execFileSync('git', args, { cwd: tmp, stdio: 'inherit' });
  if (baseRef) {
    execFileSync('git', ['checkout', '-b', 'gh-pages', baseRef], { cwd: tmp, stdio: 'inherit' });
  } else {
    execFileSync('git', ['checkout', '-b', 'gh-pages'], { cwd: tmp, stdio: 'inherit' });
  }

  for (const name of readdirSync(tmp)) {
    if (name !== '.git') rmSync(join(tmp, name), { recursive: true, force: true });
  }
  const copyDir = (src, dst) => {
    mkdirSync(dst, { recursive: true });
    for (const entry of readdirSync(src, { withFileTypes: true })) {
      const s = join(src, entry.name);
      const d = join(dst, entry.name);
      if (entry.isDirectory()) copyDir(s, d);
      else copyFileSync(s, d);
    }
  };
  copyDir(join(root, 'dist'), tmp);
  if (!existsSync(join(tmp, '.nojekyll'))) writeFileSync(join(tmp, '.nojekyll'), '');

  git(['add', '-A']);
  const status = out('git status --porcelain', tmp);
  if (!status) {
    console.log('gh-pages уже содержит эту сборку — публикация не требуется.');
  } else {
    git(['commit', '-m', 'deploy: update gh-pages']);
    git(['push', 'origin', 'gh-pages']);
    console.log('Опубликовано в gh-pages: https://codefeo.github.io/day-planner/');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
