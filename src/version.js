// Compare semver-ish strings ("2.7.0" vs "2.8.0"). Returns true when
// `latest` is strictly newer than `current`. Tolerant of trailing -beta
// / -rc / + build metadata — those get sorted lexically after the bare
// version, so 2.7.0 < 2.7.0-rc1 (a release candidate published after
// the stable would be considered newer, which is correct).
//
// Fork releases are <upstream>-rN (2.13.12-r4), up to 2.13.12-fork.3 they
// were <upstream>-fork.N. The rN counter is split off so that r10 > r9,
// and "r" sorts after "fork", so every -rN is newer than every -fork.N of
// the same upstream version (also in installs that predate this file).
export function isNewerVersion(latest, current) {
  if (!latest || !current) return false;
  const norm = s => String(s).replace(/^v/i, '').replace(/-r(\d+)$/, '-r.$1')
    .split(/[.\-+]/).map(p => /^\d+$/.test(p) ? p.padStart(8, '0') : p);
  const a = norm(latest);
  const b = norm(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const ai = a[i] || '';
    const bi = b[i] || '';
    if (ai > bi) return true;
    if (ai < bi) return false;
  }
  return false;
}

// State behind the version line in the panel header:
//   disabled  UPDATE_CHECK=0
//   pending   no check has finished since the panel started
//   failed    the last check got no answer (never shown as up to date)
//   behind    a newer release exists (also from an earlier, stored check)
//   current   the last check worked and found nothing newer
// `check` is the stored result of the last successful check. It is compared
// with the running version here, because the stored `behind` can be from
// before an image update.
export function updateStatus({ version, disabled, check, attempt }) {
  if (disabled) return 'disabled';
  if (check && isNewerVersion(check.latest, version)) return 'behind';
  if (!attempt) return 'pending';
  if (attempt === 'failed' || !version) return 'failed';
  return 'current';
}
