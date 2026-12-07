// Self-check for extensions/flux_mm.js on real ES bars baked by Turning Trade: simple,
// exponential and weighted averages against a brute force, cut by missing data (filler bar,
// hole in a session, missing business day, session joined late, known TT holes on a tick
// chart) and restarted after it, bar-by-bar growth with a live bar, history inserted in the
// middle, drawing (colors split at the crossing) and cost.
// Run: node tests/flux_mm_test.mjs   (from the repo root; TT_DATA overrides the data folder,
// TT_PAYLOAD the payload folder)
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RACINE, 'extensions/flux_mm.js'), 'utf8');
const PAYLOAD = process.env.TT_PAYLOAD || '/usr/lib/TurningTrade Terminal/payload';
const HFQSessions = (() => { const c = {}; vm.runInContext(fs.readFileSync(path.join(PAYLOAD, 'hfq-sessions.js'), 'utf8'), vm.createContext(c)); return c.HFQSessions; })();
const DB = path.join(process.env.TT_DATA || path.join(process.env.HOME, '.local/share/TurningTrade'), '_footprint_db_rec_ES.json');

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
// Whole sessions of the archive (18:00 to 17:00 ET, no hole over 10 minutes), redated on business
// days from Thursday 2026-11-05 so the chart crosses a weekend.
const pleine = s => s.bars[0].m === 0 && s.bars.at(-1).m >= 1379 && s.bars.every((b, k) => !k || b.m - s.bars[k - 1].m <= 11);
const R = db.sessions.filter(pleine).slice(-4);
assert.ok(R.length >= 3, 'au moins trois séances pleines dans l\'archive');
const ouvres = (d, n) => { const out = []; for (let t = Date.parse(d); out.length < n; t += 864e5) if (new Date(t).getUTCDay() % 6) out.push(new Date(t).toISOString().slice(0, 10)); return out; };
const JOURS = ouvres('2026-11-05', R.length);
const bars = R.flatMap((s, k) => s.bars.map(b => Object.assign({ _date: JOURS[k] }, b)));
const N = bars.length;

function frais(extra = {}) {
  const defs = [];
  vm.runInContext(SRC, vm.createContext(Object.assign({ HFQExt: { etude(d) { defs.push(d); return true; }, redessiner() {} }, performance, console, HFQSessions, setTimeout }, extra)));
  return defs[0];
}
const E = frais();
assert.equal(E.id, 'flux-mm', 'id stable');
const defaut = Object.fromEntries(E.reglages.map(x => [x.k, x.defaut]));
const avec = o => Object.assign({}, defaut, o);
const g = (B, extra = {}) => Object.assign({ n: B.length, premiere: 0, derniere: B.length - 1, tick: 0.25, seance: 'eth', sym: 'ES', tf: 1, echelle: 1,
  cadre: { gauche: 0, droite: 1e6, haut: -1e9, bas: 1e9 }, barre: i => B[i] || null, x: i => i, y: v => v }, extra);
const mms = (T, B, r = defaut, extra) => { const C = T.calcul(g(B, extra), r); return { f: Array.from(C.f), s: Array.from(C.s) }; };

// Brute force over runs of usable bars: `debuts` are the indexes where a run restarts.
function attendu(B, debuts, type, P) {
  const out = new Array(B.length).fill(NaN);
  let d = 0;
  for (let i = 0; i < B.length; i++) {
    if (B[i]._trou) { d = i + 1; continue; }
    if (debuts.includes(i)) d = i;
    const k = i - d + 1;
    if (k < P) continue;
    const x = B.slice(i - P + 1, i + 1).map(b => b.c);
    if (type === 'sma') out[i] = x.reduce((a, v) => a + v, 0) / P;
    else if (type === 'wma') out[i] = x.reduce((a, v, j) => a + v * (j + 1), 0) / (P * (P + 1) / 2);
    else out[i] = k === P ? x.reduce((a, v) => a + v, 0) / P : out[i - 1] + 2 / (P + 1) * (B[i].c - out[i - 1]);
  }
  return out;
}
const proche = (A, B, msg) => {
  assert.equal(A.length, B.length, msg + ' : longueur');
  A.forEach((a, i) => assert.ok(Number.isNaN(a) ? Number.isNaN(B[i]) : Math.abs(a - B[i]) < 1e-6, msg + ' #' + i + ' ' + a + ' / ' + B[i]));
};
const verifie = (B, debuts, r, msg, extra) => {
  const M = mms(frais(), B, r, extra);
  proche(M.f, attendu(B, debuts, r.type, r.rapide), msg + ' (rapide)');
  proche(M.s, attendu(B, debuts, r.type, r.lente), msg + ' (lente)');
  return M;
};

// 1. Each type over whole sessions: one run across the session changes and the weekend.
for (const type of ['sma', 'ema', 'wma']) verifie(bars, [], avec({ type }), type);

// 2. Missing data cuts both averages, which restart after it: filler bar, 20 minutes missing,
// missing business day, previous session cut before its end, session joined late.
{
  const k = Math.floor(N / 2) + 100;
  const tr = bars.slice(); tr[k] = Object.assign({}, tr[k], { _trou: true, lv: [] });
  const M = verifie(tr, [], defaut, 'barre de comblement');
  assert.ok(Number.isNaN(M.s[k + 49]) && !Number.isNaN(M.s[k + 50]), 'lente de retour 50 barres après');
  const troue = bars.filter((b, i) => i < k || i >= k + 20);
  verifie(troue, [k], defaut, '20 minutes manquantes');
  const s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const manque = bars.filter(b => b._date !== JOURS[1]);
  verifie(manque, [s1], defaut, 'jour ouvré manquant');
  const coupee = bars.filter((b, i) => i < s1 - 30 || i >= s1);
  verifie(coupee, [s1 - 30], defaut, 'séance coupée avant sa fin');
  const tard = bars.filter((b, i) => i < s2 || i >= s2 + 30);
  verifie(tard, [s2], defaut, 'séance prise en retard');
}

// 3. Bar by bar from K, the live bar first flat at its open then whole: same averages as one
// pass. History inserted in the middle: same as a fresh compute.
{
  const T = frais(), K = N - 600, B = bars.slice(0, K), r = avec({ type: 'ema' });
  T.calcul(g(B), r);
  for (let k = K; k < N; k++) {
    B.push(Object.assign({}, bars[k], { h: bars[k].o, l: bars[k].o, c: bars[k].o }));
    T.calcul(g(B), r);
    B[k] = bars[k];
    T.calcul(g(B), r);
  }
  proche(Array.from(T.calcul(g(B), r).f), attendu(bars, [], 'ema', 20), 'croissance barre par barre');
  const U = frais(), sans = bars.filter(b => b._date !== JOURS[1]);
  U.calcul(g(sans), defaut);
  proche(mms(U, bars).s, attendu(bars, [], 'sma', 50), 'historique inséré au milieu');
}

// 4. Tick chart: no time-gap test (a night bar lasts long), TT's known holes cut instead; nothing
// until TT's answer arrives, then a fresh compute.
{
  const k = Math.floor(N / 2) + 100, d = bars[k]._date, h0 = bars[k - 1].m + 0.5, h1 = bars[k].m - 0.5;
  const T = frais({ HFQLiveSeed: { ticksJour: o => Promise.resolve({ ok: true, trous: o.day === d ? [[h0, h1]] : [] }) } });
  const G = g(bars, { tf: '500t' });
  assert.ok(T.calcul(G, defaut).s.every(v => Number.isNaN(v)), 'rien tant que les trous de TT sont en lecture');
  await new Promise(f => setTimeout(f, 10));
  proche(Array.from(T.calcul(G, defaut).s), attendu(bars, [k], 'sma', 50), 'trou connu de TT');
}

// 5. Drawing over the last 400 bars: zone and both averages in the bullish and bearish colors,
// split at the crossing (both averages meet there).
{
  const T = frais(), journal = [];
  let style = '', path = [];
  const ctx = { save() {}, restore() {}, setLineDash() {}, beginPath() { path = []; },
    moveTo(x, y) { path.push(['M', x, y]); }, lineTo(x, y) { path.push(['L', x, y]); }, closePath() {},
    fill() { journal.push({ op: 'fill', style: this.fillStyle, n: path.length }); }, stroke() { journal.push({ op: 'stroke', style: this.strokeStyle, path }); } };
  const G = g(bars, { ctx, premiere: N - 400, derniere: N - 1 });
  T.dessine(G, defaut);
  const C = T.calcul(G, defaut), etats = new Set();
  for (let i = N - 400; i < N; i++) etats.add(C.f[i] > C.s[i]);
  assert.equal(new Set(journal.map(j => j.style)).size, etats.size, 'une couleur par état du flux à l\'écran');
  assert.ok(journal.some(j => j.op === 'fill') && journal.filter(j => j.op === 'stroke').length >= 2, 'zone et deux traits');
  if (etats.size === 2) {
    const i = [...Array(399).keys()].map(k => N - 399 + k).find(i => (C.f[i] > C.s[i]) !== (C.f[i - 1] > C.s[i - 1]));
    const pts = journal.filter(j => j.op === 'stroke').flatMap(j => j.path).filter(p => p[1] > i - 1 && p[1] < i);
    assert.ok(pts.length >= 2 && pts.every(p => Math.abs(p[2] - pts[0][2]) < 1e-9), 'les deux MM se coupent au même point');
  }
  journal.length = 0;
  T.dessine(G, avec({ zone: false }));
  assert.ok(!journal.some(j => j.op === 'fill'), 'zone décochée');
}

// 6. Cost: one cold pass over six times the archive, then warm frames on a live tick.
{
  const B = Array.from({ length: 6 }, () => bars).flat().map((b, i) => Object.assign({}, b, { _date: '2026-11-05', m: i }));
  const T = frais(), G = g(B, { tf: '500t', ctx: { save() {}, restore() {}, setLineDash() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {} }, premiere: B.length - 300, derniere: B.length - 1 });
  let t = performance.now(); T.dessine(G, avec({ type: 'wma' })); const froid = performance.now() - t;
  t = performance.now();
  for (let k = 0; k < 50; k++) { B[B.length - 1] = Object.assign({}, B.at(-1), { c: B.at(-1).c + (k % 3) * 0.25 }); T.dessine(G, avec({ type: 'wma' })); }
  const chaud = (performance.now() - t) / 50;
  assert.ok(froid < 60, 'passage à froid ' + froid.toFixed(1) + ' ms');
  assert.ok(chaud < 1, 'image chaude ' + chaud.toFixed(3) + ' ms');
  console.log('OK', N, 'barres | froid', froid.toFixed(1), 'ms sur', B.length, 'barres, chaud', chaud.toFixed(3), 'ms');
}
