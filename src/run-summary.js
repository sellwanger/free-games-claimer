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

// Status lines of the coin collectors, which report their result as plain
// console lines instead of "— claimed" items. Matched in whatever section
// is current, so they only need the line text. Values that the runner
// couldn't read come out as NaN/null and are ignored.
const DETAIL_RES = [
  [/^\s*Collected coins for today!/, d => { d.collected = true; }],
  [/^\s*No more coins to collect today!/, d => { d.alreadyCollected = true; }],
  [/^\s*Total \(coins\):\s*([\d.,]+)\s*$/, (d, m) => { d.balance = num(m[1]); }],
  [/^\s*Streak \(days\):\s*(\d+)\s*$/, (d, m) => { d.streak = num(m[1]); }],
  [/^\s*Tomorrow \(coins\):\s*(\d+)\s*$/, (d, m) => { d.tomorrow = num(m[1]); }],
  [/^\s*Missions:\s*(\d+) done, \+(\d+) coins/, (d, m) => { d.missions = num(m[1]); d.missionCoins = num(m[2]); }],
  [/^\s*Quiz:\s*(.+)$/, (d, m) => { d.quiz = m[1].trim(); }],
];
const num = v => { const n = Number(String(v).replace(/[.,](?=\d{3}\b)/g, '')); return Number.isFinite(n) ? n : null; };
const fmtNum = n => Number(n).toLocaleString('en-US');

// Services whose "claimed" is a daily check-in, not a game.
const CHECKIN_IDS = new Set(['aliexpress', 'joybuy']);

const MAX_ITEMS = 10;   // per service and kind
const MAX_LEN = 160;    // per line

const clip = s => (s.length > MAX_LEN ? s.slice(0, MAX_LEN - 1) + '…' : s);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function createRunCollector() {
  const services = new Map(); // key -> { name, id, claimed[], failed[], fields{} }
  let current = null;
  const get = key => {
    if (!services.has(key)) services.set(key, { name: key, id: null, claimed: [], failed: [], fields: null, details: {} });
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
      for (const [re, set] of DETAIL_RES) {
        const dm = re.exec(l);
        if (dm) { set(current.details, dm); return; }
      }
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

// One line for a coin collector from its status lines, or null.
function detailLine(d) {
  const has = v => typeof v === 'number';
  const parts = [];
  if (d.collected) parts.push('✓ daily coins collected');
  else if (d.alreadyCollected) parts.push('daily coins already collected');
  if (has(d.missions) && d.missions > 0) parts.push(`${fmtNum(d.missions)} missions (+${fmtNum(d.missionCoins || 0)} coins)`);
  if (d.quiz) parts.push(`quiz: ${d.quiz}`);
  if (has(d.balance)) parts.push(`balance ${fmtNum(d.balance)} coins`);
  if (has(d.streak)) parts.push(`${fmtNum(d.streak)}-day streak`);
  if (has(d.tomorrow)) parts.push(`+${fmtNum(d.tomorrow)} tomorrow`);
  return parts.length ? parts.join(' · ') : null;
}

// Returns null when nothing should be sent for this mode, else { title, html }.
//   mode: 'always' | 'activity' (only when something was claimed or failed)
//   isMuted(service): switched off under Settings → Notifications → Services.
//   Such a service is left out, totals included, unless it had a problem.
export function buildRunSummary({ services, agg = {}, mode = 'always', source = null, durationSec = null, exitCode = 0, titlePrefix = 'Free Games Claimer', nameFor = id => id, serviceNames = null, isMuted = () => false }) {
  if (mode !== 'always' && mode !== 'activity') return null;
  const muted = new Set(services.filter(isMuted));
  if (muted.size) {
    agg = { ...agg };
    for (const s of muted) {
      for (const [k, v] of Object.entries(s.fields || {})) if (k !== 'failed' && agg[k]) agg[k] = Math.max(0, agg[k] - v);
    }
  }
  const hasProblem = s => s.failed.length > 0 || !s.fields || (s.fields.failed || 0) > 0;
  const claimed = agg.claimed || 0;
  const failed = agg.failed || 0;
  const anyFailLine = services.some(s => s.failed.length);
  if (mode === 'activity' && !claimed && !failed && !anyFailLine && exitCode === 0) return null;
  // Only switched-off services ran and all went well: nothing to report.
  if (services.length && exitCode === 0 && services.every(s => muted.has(s) && !hasProblem(s))) return null;

  // A coin check-in is counted as "claimed" by its runner; keep it apart
  // from games so "1 claimed" doesn't suggest a new game.
  const checkins = services.filter(sv => !muted.has(sv) && sv.id && CHECKIN_IDS.has(sv.id)).reduce((n, sv) => n + (sv.fields?.claimed || 0), 0);
  const games = Math.max(0, claimed - checkins);
  const totals = [`${games} game${games === 1 ? '' : 's'} claimed`];
  if (checkins) totals.push(`${checkins} daily check-in${checkins === 1 ? '' : 's'}`);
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
    if (muted.has(s) && !hasProblem(s)) continue;
    const name = s.id ? (nameFor(s.id) || s.name) : s.name;
    const lines = [];
    if (!muted.has(s)) for (const c of s.claimed) lines.push(`✓ ${esc(c)}`);
    const det = muted.has(s) ? null : detailLine(s.details || {});
    if (det) lines.push(esc(det));
    for (const f of s.failed) lines.push(`✗ ${esc(f)}`);
    // Claimed per the runner's own count, but no item line to show (a
    // runner that doesn't log "— claimed"): at least say how many.
    const counted = s.fields?.claimed || 0;
    if (!muted.has(s) && !s.claimed.length && !det && counted > 0) lines.unshift(`✓ ${counted} claimed`);
    if (muted.has(s) && !lines.length && s.fields) lines.push(`✗ ${s.fields.failed} failed`);
    if (!lines.length) {
      const owned = s.fields?.alreadyOwned;
      lines.push(s.fields ? `nothing new${owned ? ` (${owned} already owned)` : ''}` : 'did not finish');
    }
    parts.push(`<b>${esc(name)}</b><br>${lines.join('<br>')}`);
  }
  const status = (failed || anyFailLine || exitCode !== 0) ? 'run finished with errors' : 'run summary';
  return { title: `${titlePrefix} — ${status}`, html: parts.join('<br><br>') };
}
