// Relit un résultat du solveur et le rend au format du lecteur (60 images/s, courbes lissées C1).
const NOMS = ['root', 'l1', 'l2', 'nb', 'hj', 'head', 'bt']; for (const S of ['R', 'L']) for (const k of ['sh', 'el', 'wr', 'fi', 'hp', 'kn', 'an', 'he', 'to']) NOMS.push(k + S);
export function lire(d, poserCharges) {
  const NX = NOMS.length * 3, n = d.n, frames = [], X = d.X, val = (A, L, f, i) => A[Math.max(0, Math.min(n - 1, f)) * L + i];
  const cr = (A, L, f, i, u) => { if (!u) return val(A, L, f, i); const a = val(A, L, f - 1, i), b = val(A, L, f, i), c = val(A, L, f + 1, i), e = val(A, L, f + 2, i); return (-a + 9 * b + 9 * c - e) / 16; };
  const nm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  for (let q = 0; q <= (n - 1) * 2; q++) {
    const f = q >> 1, u = q & 1, P = {}; NOMS.forEach((k, i) => { P[k] = [0, 1, 2].map(c => cr(X, NX, f, i * 3 + c, u) / 1e4); });
    const fwd = nm([0, 1, 2].map(c => cr(d.tete, 6, f, c, u))), u0 = [3, 4, 5].map(c => cr(d.tete, 6, f, c, u)), p = u0[0] * fwd[0] + u0[1] * fwd[1] + u0[2] * fwd[2], up = nm(u0.map((x, i) => x - p * fwd[i]));
    frames.push({ t: q / 60, P, head: { fwd, up, right: [fwd[1] * up[2] - fwd[2] * up[1], fwd[2] * up[0] - fwd[0] * up[2], fwd[0] * up[1] - fwd[1] * up[0]] } });
  }
  if (poserCharges && d.charges) poserCharges({ frames, fps: 60 }, d.charges);
  return { frames, fps: 60, T: (n - 1) / 30, props: d.props, phases: d.phases, thumb: d.thumb, rope: d.rope };
}
