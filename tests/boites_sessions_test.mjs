// Self-check for extensions/boites_sessions.js on real ES bars baked by Turning Trade:
// every session box (high, low, open, close, VWAP) against a brute-force reading, TT's own
// session module, bar-by-bar growth with a live bar, history filled in the middle, sessions
// not loaded whole (joined late, holed, filler bar) left out, the CME's early closes kept, footprint,
// drawing and budget.
// Run: node tests/boites_sessions_test.mjs   (from the repo root; TT_DATA overrides the data
// folder, TT_PAYLOAD the payload folder)
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RACINE, 'extensions/boites_sessions.js'), 'utf8');
const PAYLOAD = process.env.TT_PAYLOAD || '/usr/lib/TurningTrade Terminal/payload';
const HFQSessions = (() => { const c = {}; vm.runInContext(fs.readFileSync(path.join(PAYLOAD, 'hfq-sessions.js'), 'utf8'), vm.createContext(c)); return c.HFQSessions; })();
const DB = path.join(process.env.TT_DATA || path.join(process.env.HOME, '.local/share/TurningTrade'), '_footprint_db_rec_ES.json');

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
// Only whole sessions of the archive (18:00 to 17:00 ET, no hole over 10 minutes), redated on business
// days from Thursday 2026-11-05 so the chart crosses a weekend. The last one, cut at 12:30 ET, is live.
const pleine = s => s.bars[0].m === 0 && s.bars[s.bars.length - 1].m >= 1369 && s.bars.every((b, k) => !k || b.m - s.bars[k - 1].m <= 11);
const R8 = db.sessions.filter(pleine).slice(-8);
assert.ok(R8.length >= 3, 'au moins trois séances pleines dans l\'archive');
const ouvres = (d, n) => { const out = []; for (let t = Date.parse(d); out.length < n; t += 864e5) if (new Date(t).getUTCDay() % 6) out.push(new Date(t).toISOString().slice(0, 10)); return out; };
const JOURS = ouvres('2026-11-05', R8.length);
const SESS = R8.map((s, k) => ({ date: JOURS[k], bars: k < R8.length - 1 ? s.bars : s.bars.filter(b => b.m < 1110) }));
const bars = SESS.flatMap(s => s.bars.map(b => Object.assign({ _date: s.date }, b)));
const N = bars.length;

function charge(avecTT = false) {
  const defs = [];
  const vc = vm.createContext({ HFQExt: { etude(d) { defs.push(d); return true; }, redessiner() {} }, performance, console, HFQSessions });
  if (avecTT) for (const f of ['hfq-clock.js', 'hfq-sessions-monde.js']) vm.runInContext(fs.readFileSync(path.join(PAYLOAD, f), 'utf8'), vc);
  vm.runInContext(SRC, vc);
  assert.equal(defs.length, 1);
  return defs[0];
}
const E = charge();
assert.equal(E.id, 'boites-sessions', 'id stable');
const defaut = Object.fromEntries(E.reglages.map(x => [x.k, x.defaut]));
const avec = o => Object.assign({}, defaut, o);
const plein = (T, G, r = defaut) => { let R; do R = T.calcul(G, r); while (!R.pret); return R; };

const g = (B = bars, seance = 'eth', extra = {}) => Object.assign({ n: B.length, premiere: 0, derniere: B.length - 1, tick: 0.25, seance, sym: 'ES', tf: 1, echelle: 1,
  cadre: { gauche: 0, droite: 1e6, haut: 0, bas: 500 }, barre: i => B[i] || null, x: i => i, y: v => v, trait() {}, texte() {} }, extra);

// Brute force: runs of bars with one session id and session date, each bar classified by its middle
// in the windows of its date; then high, low, open, close and VWAP of each run.
const dans = (b, a, z) => b.m + 0.5 >= a && b.m + 0.5 < z;
function attendu(B, ouv = 1080) {
  const out = [];
  B.forEach((b, k) => {
    const f = E.outils.fenetres(b._date, ouv).find(w => dans(b, w.a, w.b) || dans(b, w.a - 1440, w.b - 1440));
    if (!f) return;
    const c = f.id + ':' + b._date, o = out[out.length - 1];
    if (o && o.c === c) o.fin = k; else out.push({ c, id: f.id, deb: k, fin: k });
  });
  return out.map(o => {
    const R = B.slice(o.deb, o.fin + 1);
    let sv = 0, spv = 0;
    for (const b of R) for (const [p, bid, ask] of b.lv) { sv += bid + ask; spv += p * (bid + ask); }
    return { id: o.id, i0: o.deb, i1: o.fin, h: Math.max(...R.map(b => b.h)), l: Math.min(...R.map(b => b.l)), o: R[0].o, c: R.at(-1).c, vwap: spv / sv };
  });
}
const resume = L => [...L].map(o => ({ id: o.id, i0: o.i0, i1: o.i1, h: o.h, l: o.l, o: o.o, c: o.c, vwap: o.spv / o.sv }));
const proche = (A, B, msg) => {
  assert.equal(A.length, B.length, msg + ' : nombre de sessions');
  A.forEach((a, k) => { const { vwap, ...x } = a, { vwap: w, ...y } = B[k]; assert.deepEqual(x, y, msg + ' #' + k); assert.ok(Math.abs(vwap - w) < 1e-6, msg + ' VWAP #' + k); });
};

// 1. Every session of the chart, complete, against the brute force; the last one is in progress.
const P = plein(E, g());
const A = attendu(bars);
proche(resume(P.occ), A, 'sessions');
assert.ok(P.occ.every(o => o.ok), 'séances pleines : toutes les sessions complètes');
assert.deepEqual([...new Set(A.map(o => o.id))].sort(), ['asie', 'eu', 'fin', 'us'], 'les quatre sessions de TT');
assert.equal(P.occ.at(-1).id, 'us', 'New York en cours');

// 2. Same boxes through TT's own session module.
proche(resume(plein(charge(true), g()).occ), A, 'avec le module de TT');

// 3. Bar by bar from K, the live bar first flat at its open then whole: same state as one pass
// (the live bar's volume is counted once in the VWAP).
{
  const T = charge(), K = N - 2500, B = bars.slice(0, K);
  plein(T, g(B));
  for (let k = K; k < N; k++) {
    B.push(Object.assign({}, bars[k], { h: bars[k].o, l: bars[k].o, c: bars[k].o, lv: [[bars[k].o, 1, 0]] }));
    T.calcul(g(B), defaut);
    B[k] = bars[k];
    T.calcul(g(B), defaut);
  }
  proche(resume(T.calcul(g(B), defaut).occ), A, 'croissance barre par barre');
}

// 4. History filled in the middle (ticks history arriving): without a middle session, then whole,
// equals a fresh compute.
{
  const T = charge(), d = JOURS[2], B = bars.filter(b => b._date !== d);
  plein(T, g(B));
  proche(resume(plein(T, g()).occ), A, 'historique rempli au milieu');
}

// 5. Sessions not loaded whole get no box: joined late, 20 minutes missing, filler bar. Others keep theirs.
{
  const eu = A.find((o, k) => o.id === 'eu' && k > 2), k0 = eu.i0 + 60;
  const troue = plein(charge(), g(bars.filter((b, k) => k < k0 || k >= k0 + 20)));
  const ko = [...troue.occ].filter(o => !o.ok).map(o => o.id + ':' + o.i0);
  assert.deepEqual(ko, ['eu:' + eu.i0], 'session trouée seule masquée');
  const tr = bars.slice(); tr[k0] = Object.assign({}, tr[k0], { _trou: true, lv: [] });
  assert.deepEqual([...plein(charge(), g(tr)).occ].filter(o => !o.ok).map(o => o.id + ':' + o.i0), ['eu:' + eu.i0], 'barre de comblement');
  const tard = plein(charge(), g(bars.slice(30)));
  assert.equal(tard.occ[0].ok, false, 'session prise en cours masquée');
  assert.ok(tard.occ.slice(1).every(o => o.ok), 'les suivantes gardées');
}

// 5b. The CME's early closes are not holes: Thanksgiving (13:00 ET, in TT's calendar), the day after and
// Christmas Eve (13:15 ET, not in it) keep their New York box; a day after cut at 13:00 does not.
{
  for (const semaine of [['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30'], ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28']]) {
    const fin = { '2026-11-26': 1140, '2026-11-27': 1155, '2026-12-24': 1155 }, de = (k, f) => R8[k].bars.filter(b => b.m < f).map(b => Object.assign({ _date: semaine[k] }, b));
    const TG = [0, 1, 2, 3].flatMap(k => de(k, fin[semaine[k]] || 1380)), R = [...plein(charge(), g(TG)).occ];
    assert.ok(R.every(o => o.ok), semaine[2] + ' : toutes les sessions gardées ' + R.filter(o => !o.ok).map(o => o.id + ':' + o.i0));
    assert.equal(R.filter(o => o.id === 'us').length, 4, semaine[2] + ' : New York chaque jour');
    const coupe = [0, 1, 2, 3].flatMap(k => de(k, k === 2 ? 1140 : fin[semaine[k]] || 1380));
    assert.deepEqual([...plein(charge(), g(coupe)).occ].filter(o => !o.ok).map(o => o.id), ['us'], semaine[2] + ' coupé à 13:00 : New York masqué');
  }
}

// 6. RTH chart: New York 09:30-16:00 then the close session.
{
  const rth = bars.filter(b => b.m >= 930 && b.m < 1320).map(b => Object.assign({}, b, { m: b.m - 930 }));
  const R = plein(charge(), g(rth, 'rth'));
  proche(resume(R.occ), attendu(rth, 570), 'RTH');
  assert.deepEqual([...new Set([...R.occ].map(o => o.id))], ['us'], 'RTH : New York seul');
}

// 7. Footprint: no `_date`, the session date in `_sd`; same boxes. Drawing: premiere 0, derniere n - 1,
// a 1000 px frame on the last 200 bars; one box per checked, complete session in the frame.
{
  const FP = bars.map(b => { const c = Object.assign({ _sd: b._date }, b); delete c._date; return c; });
  const T = charge();
  proche(resume(plein(T, g(FP)).occ), A, 'footprint');
  const rects = [], textes = [], traits = [];
  const ctx = { save() {}, restore() {}, fillRect(x, y, w, h) { rects.push([x, y, w, h]); } };
  const G = g(FP, 'eth', { ctx, x: i => (i - (N - 200)) * 5, cadre: { gauche: 0, droite: 1000, haut: 0, bas: 500 },
    texte: (x, y, s) => textes.push(s), trait: (p, o) => traits.push(o) });
  const vis = A.filter(o => ['asie', 'eu', 'us'].includes(o.id) && (o.i1 - (N - 200)) * 5 + 2.5 >= 0);
  T.dessine(G, defaut);
  assert.equal(rects.length, vis.length, 'une boîte par session cochée dans le cadre');
  assert.ok(rects.every(([x, y, w, h]) => w > 0 && h >= 0), 'boîtes non vides');
  assert.equal(textes.length + traits.length, 0, 'options décochées : boîtes seules');
  rects.length = 0;
  T.dessine(G, avec({ noms: true, plage: true, oc: true, vwap: true, fin: true }));
  const vis4 = A.filter(o => (o.i1 - (N - 200)) * 5 + 2.5 >= 0);
  assert.equal(rects.length, vis4.length, 'session de clôture cochée');
  assert.equal(textes.length, 2 * vis4.length, 'nom et amplitude par boîte');
  assert.equal(traits.length, 3 * vis4.length, 'ouverture, clôture et VWAP par boîte');
  assert.ok(textes.some(s => /^\d+ t$/.test(s)), 'amplitude en ticks');
  rects.length = 0;
  T.dessine(G, avec({ opac: 0 }));
  assert.equal(rects.length, 0, 'opacité nulle : pas de fond');
}

// 8. Budget: the first pass over a long history is spread over frames, never three frames in a row
// over 8 ms; warm frames are cheap.
{
  const T = charge(), B = Array.from({ length: 6 }, () => bars).flat(), G = g(B);
  let suite = 0, pire = 0, images = 0;
  for (let R; !(R && R.pret); images++) {
    const t = performance.now(); R = T.calcul(G, defaut); const ms = performance.now() - t;
    pire = Math.max(pire, ms); suite = ms > 8 ? suite + 1 : 0;
    assert.ok(suite < 3, 'trois images de suite au-dessus de 8 ms');
  }
  const t = performance.now(); for (let k = 0; k < 50; k++) T.dessine(G, defaut); const chaud = (performance.now() - t) / 50;
  assert.ok(chaud < 2, 'image chaude ' + chaud.toFixed(3) + ' ms');
  console.log('OK', N, 'barres,', A.length, 'sessions | premier passage', images, 'images sur', B.length, 'barres, pire', pire.toFixed(2), 'ms, chaud', chaud.toFixed(3), 'ms');
}
