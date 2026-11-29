import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Narrow, high-signal pattern scan. Never print matching secret contents.
const pattern = 'gsk_[A-Za-z0-9]{40,}|AIza[A-Za-z0-9_-]{35}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|-----BEGIN ([A-Z]+ )?PRIVATE KEY-----';
const revisions = execFileSync('git', ['rev-list', '--all', 'HEAD'], { encoding: 'utf8' }).trim().split(/\s+/).filter(Boolean);
const findings = [];
for (const revision of revisions) {
  const result = spawnSync('git', ['grep', '-l', '-I', '-E', '-e', pattern, revision, '--', '.', ':!scripts/security-check.mjs'], { encoding: 'utf8' });
  if (result.status === 0) findings.push(...result.stdout.trim().split('\n'));
  else if (result.status !== 1) throw new Error('History scan failed');
  const paths = execFileSync('git', ['ls-tree', '-r', '--name-only', revision], { encoding: 'utf8' }).split('\n');
  for (const path of paths) {
    const name = path.split('/').pop();
    if (name === '.env' || (name?.startsWith('.env.') && name !== '.env.example')) findings.push(revision + ':' + path);
  }
}
if (findings.length) throw new Error('Potential credential exposure (paths only):\n' + [...new Set(findings)].join('\n'));
console.log('High-signal credential pattern scan: ' + revisions.length + ' reachable revisions checked; no matches.');
const canaries = ['RUKO_TEST_CANARY_GROQ_29112026', 'RUKO_TEST_CANARY_GEMINI_29112026', 'RUKO_TEST_CANARY_DEEPGRAM_29112026'];
function scanDist(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) scanDist(path);
    else {
      const bytes = readFileSync(path);
      if (canaries.some(value => bytes.includes(Buffer.from(value)))) throw new Error('Development key canary leaked into production asset: ' + path);
    }
  }
}
scanDist('dist');
console.log('Production bundle: no development key canaries.');
