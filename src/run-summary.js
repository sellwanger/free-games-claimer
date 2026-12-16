// Run summary notification (fork addition). The panel feeds every stdout
// line of a claim run into a collector; at the end it builds one
// notification for the whole run: totals, then per service what was
// claimed and what failed. Pure module (no local imports) so it can be
// unit-tested without starting the panel.

const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]/g;
const SECTION_RE = /^───\s+(.+?)\s+\(v[\d.]+\)/;        // log.section header
const RUN_RE = /\[run\] service=(\S+) ok((?:\s+\w+=\d+)*)/; // log.summary marker
const OK_RE = /^\s*✓\s+(.*)$/;
const FAIL_RE = /^\s*✗\s+(.*)$/;
// Only ✓ lines that report a new claim/redeem; "— already claimed",
// "found in library" and other ✓ status lines are left out.
const CLAIM_RE = /—\s+claimed\b|—\s+claimed and redeemed\b/i;

const MAX_ITEMS = 10;   // per service and kind
const MAX_LEN = 160;    // per line

const clip = s => (s.length > MAX_LEN ? s.slice(0, MAX_LEN - 1) + '…' : s);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function createRunCollector() {
  const services = new Map(); // key -> { name, id, claimed[], failed[], fields{} }
  let current = null;
  const get = key => {
    if (!services.has(key)) services.set(key, { name: key, id: null, claimed: [], failed: [], fields: null });
    return services.get(key);
  };
  return {
    line(raw) {
      const l = String(raw).replace(ANSI_RE, '').replace(/\r$/, '');
      const sec = SECTION_RE.exec(l);
      if (sec) { current = get(sec[1]); return; }
      const run = RUN_RE.exec(l);
      if (run) {
        const svc = current && !current.id ? current : get(run[1]);
        svc.id = run[1];
        svc.fields = {};
        for (const f of run[2].matchAll(/(\w+)=(\d+)/g)) svc.fields[f[1]] = Number(f[2]);
        return;
      }
      if (!current) return;
      const ok = OK_RE.exec(l);
      if (ok && CLAIM_RE.test(ok[1]) && current.claimed.length < MAX_ITEMS) { current.claimed.push(clip(ok[1].trim())); return; }
      const fail = FAIL_RE.exec(l);
      if (fail && current.failed.length < MAX_ITEMS) current.failed.push(clip(fail[1].trim()));
    },
    services() { return [...services.values()]; },
  };
}

const fmtDuration = sec => {
  if (sec == null) return '';
  if (sec < 90) return `${sec}s`;
  const m = Math.round(sec / 60);
  return m < 90 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

// Returns null when nothing should be sent for this mode, else { title, html }.
//   mode: 'always' | 'activity' (only when something was claimed or failed)
export function buildRunSummary({ services, agg = {}, mode = 'always', source = null, durationSec = null, exitCode = 0, titlePrefix = 'Free Games Claimer', nameFor = id => id, serviceNames = null }) {
  if (mode !== 'always' && mode !== 'activity') return null;
  const claimed = agg.claimed || 0;
  const failed = agg.failed || 0;
  const anyFailLine = services.some(s => s.failed.length);
  if (mode === 'activity' && !claimed && !failed && !anyFailLine && exitCode === 0) return null;

  const totals = [`${claimed} claimed`];
  if (failed) totals.push(`${failed} failed`);
  if (agg.alreadyOwned) totals.push(`${agg.alreadyOwned} already owned`);
  if (agg.skipped) totals.push(`${agg.skipped} skipped`);
  if (agg.new) totals.push(`${agg.new} new tracked`);
  const meta = [String(source || '').split(':')[0], fmtDuration(durationSec)].filter(Boolean).join(', ');

  const parts = [`<b>Run complete</b>${meta ? ` (${esc(meta)})` : ''}: ${esc(totals.join(', '))}`];
  if (exitCode !== 0) parts.push(`⚠ claim chain exited with code ${exitCode}`);
  for (const s of services) {
    // A section without a [run] marker and without claim/failure lines is
    // either a runner that died before its summary ("did not finish") or a
    // sub-section inside a runner (e.g. "Steam Points Shop") — the registry
    // names tell them apart; sub-sections are skipped.
    if (!s.fields && !s.claimed.length && !s.failed.length && serviceNames && !serviceNames.has(s.name)) continue;
    const name = s.id ? (nameFor(s.id) || s.name) : s.name;
    const lines = [];
    for (const c of s.claimed) lines.push(`✓ ${esc(c)}`);
    for (const f of s.failed) lines.push(`✗ ${esc(f)}`);
    if (!lines.length) {
      const owned = s.fields?.alreadyOwned;
      lines.push(s.fields ? `nothing new${owned ? ` (${owned} already owned)` : ''}` : 'did not finish');
    }
    parts.push(`<b>${esc(name)}</b><br>${lines.join('<br>')}`);
  }
  const status = (failed || anyFailLine || exitCode !== 0) ? 'run finished with errors' : 'run summary';
  return { title: `${titlePrefix} — ${status}`, html: parts.join('<br><br>') };
}
