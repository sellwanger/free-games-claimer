// Per-service notification choice (fork addition): what a switched-off
// service still sends, end to end through notify() with a fake apprise.
// Run with: node test/notify-services.js
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { dropsNotification, isProblemEntry } from '../src/notify-services.js';

let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('ok -', name); };

t('only news and summaries of a switched-off service are dropped', () => {
  const muted = ['gog'];
  assert.equal(dropsNotification(muted, 'gog', { kind: 'summary' }), true);
  assert.equal(dropsNotification(muted, 'gog', { kind: 'action', news: true }), true);
  assert.equal(dropsNotification(muted, 'gog', { kind: 'action' }), false);
  assert.equal(dropsNotification(muted, 'steam', { kind: 'summary' }), false);
  assert.equal(dropsNotification(undefined, 'gog', { kind: 'summary' }), false);
});

t('problem entries of a game list', () => {
  assert.deepEqual(
    [{ status: 'claimed' }, { status: 'action' }, { status: 'failed' }, { status: 'failed: x' }, { status: 'code not found', problem: true }, {}].map(isProblemEntry),
    [false, false, true, true, true, false]);
});

// The runner is a file named gog.js / steam.js: notify() derives the service from it.
const tmp = mkdtempSync(path.join(tmpdir(), 'fgc-notify-'));
const out = path.join(tmp, 'sent.txt');
writeFileSync(path.join(tmp, 'apprise'), `#!/bin/sh\necho "$@" >> '${out}'\n`, { mode: 0o755 });
mkdirSync(path.join(tmp, 'run'));
const util = pathToFileURL(path.resolve(import.meta.dirname, '../src/util.js')).href;
const run = (service, env) => {
  rmSync(out, { force: true });
  const file = path.join(tmp, 'run', `${service}.js`);
  writeFileSync(path.join(tmp, 'run', 'package.json'), '{"type":"module"}');
  writeFileSync(file, `import { notify, reportableGames } from '${util}';
    await notify('SUMMARY', { kind: 'summary' });
    await notify('NEWS', { news: true });
    await notify('PROBLEM');
    await notify('LIST ' + reportableGames([{ title: 'A', status: 'claimed' }, { title: 'B', status: 'failed' }]).map(g => g.title).join(), { kind: 'action' });
    process.exit(0);`);
  execFileSync(process.execPath, [file], { env: { ...process.env, PATH: `${tmp}:${process.env.PATH}`, NOTIFY: 'json://localhost', ...env }, stdio: 'pipe' });
  return existsSync(out) ? [...readFileSync(out, 'utf8').matchAll(/-b (.*)/g)].map(m => m[1]) : [];
};

try {
  t('default: everything is sent', () => assert.deepEqual(run('gog', { NOTIFY_MUTE_SERVICES: '' }), ['SUMMARY', 'NEWS', 'PROBLEM', 'LIST A,B']));
  t('switched off: problems only', () => assert.deepEqual(run('gog', { NOTIFY_MUTE_SERVICES: 'aliexpress, GOG nonsense' }), ['PROBLEM', 'LIST B']));
  t('other services unaffected', () => assert.deepEqual(run('steam', { NOTIFY_MUTE_SERVICES: 'gog' }), ['SUMMARY', 'NEWS', 'PROBLEM', 'LIST A,B']));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`${passed} passed`);
