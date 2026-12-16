// Notification targets = the free-form apprise URL list (NOTIFY) plus
// targets built from dedicated Settings fields (fork addition: Matrix).
// Pure module, no local imports, so config.js, util.js and the panel can
// all use it without import cycles.

// Split the NOTIFY value the same way util.js notify() does: newlines and
// commas only, never bare whitespace (feldorn#44).
export function splitNotifyUrls(raw) {
  return String(raw || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
}

// Build an apprise Matrix URL from the Settings → Notifications → Matrix
// fields, or '' when Matrix isn't fully configured.
//   homeserver: "matrix.example.org", "https://matrix.example.org",
//               "matrix.example.org:8448" or "http://localhost:8008"
//   room:       "#alias:example.org" or "!roomid:example.org"
//               (several rooms comma/space separated)
//   token:      access token (preferred) — otherwise user + password
// https (matrixs://) unless the homeserver explicitly says http://.
export function matrixAppriseUrl(n = {}) {
  let hs = String(n.matrixHomeserver || '').trim();
  const rooms = String(n.matrixRoom || '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
  const token = String(n.matrixToken || '').trim();
  const user = String(n.matrixUser || '').trim();
  const password = String(n.matrixPassword || '');
  if (!hs || !rooms.length || (!token && !(user && password))) return '';
  let scheme = 'matrixs';
  const m = /^(https?):\/\//i.exec(hs);
  if (m) {
    if (m[1].toLowerCase() === 'http') scheme = 'matrix';
    hs = hs.slice(m[0].length);
  }
  hs = hs.replace(/\/.*$/, ''); // host[:port] only
  if (!hs) return '';
  const enc = s => encodeURIComponent(s);
  // A bare @user:server works too; apprise wants just the localpart.
  const localpart = user.replace(/^@/, '').replace(/:.*$/, '');
  const auth = token ? enc(token) : `${enc(localpart)}:${enc(password)}`;
  return `${scheme}://${auth}@${hs}/${rooms.map(enc).join('/')}`;
}

// All apprise target URLs for an `effective.notifications` object.
export function notifyTargets(n = {}) {
  const urls = splitNotifyUrls(n.notify);
  const mx = matrixAppriseUrl(n);
  if (mx) urls.push(mx);
  return urls;
}

// NOTIFY-compatible string (newline separated) or '' — what cfg.notify holds.
export function notifyTargetsString(n = {}) {
  return notifyTargets(n).join('\n');
}
