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
