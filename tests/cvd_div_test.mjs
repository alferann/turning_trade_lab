// Self-check for extensions/cvd_div.js on real ES bars baked by Turning Trade.
// Run: node tests/cvddiv_test.mjs   (from the repo root; TT_DATA overrides the data folder)
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RACINE, 'extensions/cvd_div.js'), 'utf8');
// Real bars baked by Turning Trade live in its data folder, not in the repo.
const DB = path.join(process.env.TT_DATA || path.join(process.env.HOME, '.local/share/TurningTrade'), '_footprint_db_rec_ES.json');

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
const bars = [];
for (const s of db.sessions) for (const b of s.bars) bars.push(Object.assign({ _date: s.date }, b));
const N = bars.length;

// Same semantics as hfq-ext.js J(): levels are [price, bid, ask].
const J = e => !e || !e.length ? { n: 0, deltaTotal: () => 0 }
  : { n: e.length, deltaTotal() { let d = 0; for (const r of e) d += (r[2] || 0) - (r[1] || 0); return d; } };

// Loads the file in a fresh context: HFQExt stub, HFQNotify stub that records pushes.
let defs, pushes, surch = {}, demandes = 0;
function charger(extra = {}) {
  defs = []; pushes = [];
  const HFQExt = {
    etude(d) { defs.push(d); return true; },
    redessiner() { demandes++; },
    etudes() {
      const p = defs.find(d => d.id === 'cvddiv-prix');
      return [{ id: 'ext:cvddiv-prix', params: p.reglages.map(x => ({ k: x.k, get: () => x.k in surch ? surch[x.k] : x.defaut })) }];
    }
  };
  // No HFQNotify in Turning Trade 0.4.6: the study falls back to desktop notifications.
  class Notification { constructor(titre, o) { pushes.push({ titre, texte: o && o.body }); } }
  Notification.permission = 'granted';
  vm.runInContext(SRC, vm.createContext(Object.assign({ HFQExt, window: {}, Notification, setTimeout: f => f(), performance, console, Math, String, Number, Object, Array, isNaN, isFinite, NaN, Infinity }, extra)));
  return { prix: defs.find(d => d.id === 'cvddiv-prix'), cvd: defs.find(d => d.id === 'cvddiv-cvd') };
}
let { prix, cvd } = charger();
const defaut = d => Object.fromEntries(d.reglages.map(x => [x.k, x.defaut]));

function g(B, premiere, derniere, rec, tf = 1) {
  return { premiere, derniere, n: B.length, tick: db.tick, seance: 'eth', sym: 'ES', tf, echelle: 1, ctx: null,
    cadre: { gauche: 0, droite: 1e9, haut: 0, bas: 500 },
    barre: i => B[i] || null, niveaux: i => J(B[i] && B[i].lv), x: i => i, y: v => v,
    trait(p, o) { rec.push({ k: 'trait', p, o }); }, texte(x, y, s) { rec.push({ k: 'texte', x, s }); } };
}
// Draws until the study stops asking for a redraw (its lead may be read over several frames under load) and
// returns the records of the last frame.
function image(def, B, premiere, derniere, r, tf = 1) {
  let rec = [];
  demandes = 1;
  for (let k = 0; demandes && k < 50; k++) { demandes = 0; rec = []; def.dessine(g(B, premiere, derniere, rec, tf), r); }
  return rec;
}
function signaux(def, r, B = bars, premiere = 300, derniere = B.length - 1) {
  surch = r; const rec = image(def, B, premiere, derniere, Object.assign(defaut(def), r));
  const out = [];
  for (let i = 0; i < rec.length - 1; i++) {
    const t = rec[i], e = rec[i + 1];
    if (t.k !== 'trait' || e.k !== 'texte') continue;
    const m = /^(UE|UA|DE|DA)(\d)(\?)?( ✗)?$/.exec(e.s);
    if (m) out.push({ t: m[1], n: +m[2], etat: m[3] ? 'formation' : m[4] ? 'cassee' : t.o.pointille ? 'attente' : 'confirmee', a: t.p[0][0], b: t.p[1][0], pa: t.p[0][1], pb: t.p[1][1], o: t.o });
  }
  out.preTir = rec.filter(x => x.k === 'texte' && /pré-tir$/.test(x.s)).map(x => x.s);
  return out;
}
const synthetique = (h, cvRef) => h.map((hh, i) => { const d = cvRef[i] - (i ? cvRef[i - 1] : 0);
  return { _date: '2026-01-02', m: i, o: hh - 1, h: hh, l: hh - 2, c: hh - 0.5, lv: [[hh, d < 0 ? -d : 0, d > 0 ? d : 0]] }; });

// 1. Two studies in one file.
assert.equal(defs.length, 2); assert.ok(prix && cvd);

// 2. A divergence that straddles an intermediate retained pivot (the ES 1000T case of
//    2026-10-16 16:38 -> 16:49 NY): A high, lower high in between with a slightly lower
//    CVD than B, then B higher high with a far lower CVD. Expected: one UE from A to B.
{
  const synth = synthetique(
    [100, 100, 101, 101, 102, 103, 104, 105, 106, 108, 110, 108, 106, 104, 103, 102, 101, 102, 103, 104, 105, 104, 103, 102, 101, 102, 104, 106, 108, 110, 112, 110, 108, 106, 104, 103, 102, 101, 100, 100],
    [0, 50, 100, 150, 200, 300, 450, 600, 800, 900, 1000, 900, 700, 500, 350, 200, 150, 180, 220, 240, 250, 230, 200, 150, 120, 100, 140, 200, 260, 290, 300, 280, 250, 230, 200, 180, 170, 160, 150, 140]);
  const s = signaux(prix, { conf: 'pivot', tol: 0 }, synth, 0);
  const ue = s.filter(x => x.t === 'UE' && x.n === 1);
  assert.deepEqual(ue.map(x => [x.a, x.b]), [[10, 30]], 'UE de A(10) à B(30) par-dessus le pivot intermédiaire 20 : ' + JSON.stringify(s));
}

// 3. Confirmed signals on real bars: classification invariants, same session, no line across the RTH split.
const conf = signaux(prix, { conf: 'pivot' });
assert.ok(conf.length > 20, 'des signaux');
for (const s of conf) {
  assert.equal(bars[s.a]._date, bars[s.b]._date, 'même séance');
  assert.equal((bars[s.a].m >= 930), (bars[s.b].m >= 930), 'même segment RTH');
  if (s.t === 'UE' || s.t === 'DA') assert.ok(s.pb >= s.pa, s.t + ' : prix plus haut ou égal');
  if (s.t === 'UA' || s.t === 'DE') assert.ok(s.pb <= s.pa, s.t + ' : prix plus bas ou égal');
  assert.ok(s.b - s.a > 3, 'pas deux barres du même plateau');
}
{ const vus = new Set(); for (const s of conf) { const k = s.n + ':' + s.b + ':' + s.t[0]; assert.ok(!vus.has(k), 'une seule ligne par pivot B et par sens'); vus.add(k); } }
// Two B pivots on the same side are never closer than p1 bars: a flat top is one pivot.
for (const s of conf) for (const u of conf) if (s !== u && s.t[0] === u.t[0] && s.n === u.n) assert.ok(Math.abs(s.b - u.b) > 3, 'pas deux B sur un même plateau : ' + s.b + ' / ' + u.b);
// A two-bar flat top at A and at B gives one UE, anchored on the last bar of each plateau.
{
  const synth = synthetique(
    [100, 100, 101, 101, 102, 103, 104, 105, 106, 110, 110, 108, 106, 104, 103, 102, 101, 102, 103, 104, 105, 104, 103, 102, 101, 102, 104, 106, 108, 112, 112, 110, 108, 106, 104, 103, 102, 101, 100, 100],
    [0, 50, 100, 150, 200, 300, 450, 600, 800, 900, 1000, 900, 700, 500, 350, 200, 150, 180, 220, 240, 250, 230, 200, 150, 120, 100, 140, 200, 260, 290, 300, 280, 250, 230, 200, 180, 170, 160, 150, 140]);
  const ue = signaux(prix, { conf: 'pivot', tol: 1 }, synth, 0).filter(x => x.t === 'UE');
  assert.deepEqual(ue.map(x => [x.a, x.b]), [[10, 30]], 'plateaux : un seul UE, sur la dernière barre : ' + JSON.stringify(ue));
}

// 4. Equal highs/lows are accepted ; states : broken dashed and hideable, confirmed solid, no level duplicates.
assert.ok(conf.some(s => s.pa === s.pb), 'doubles sommets ou creux acceptés');
const casses = conf.filter(s => s.etat === 'cassee'), confirmees = conf.filter(s => s.etat === 'confirmee');
assert.ok(casses.length > 0 && casses.every(s => s.o.pointille), 'cassées en pointillé');
assert.ok(confirmees.length > 0 && confirmees.every(s => !s.o.pointille), 'confirmées en trait plein');
const sansCassees = signaux(prix, { conf: 'pivot', voirCassees: false });
assert.ok(sansCassees.length === conf.length - casses.length && sansCassees.every(s => s.etat !== 'cassee'), 'option Montrer les cassées');
{ const vus = new Set(); for (const s of conf) { const k = s.t + ':' + s.a + ':' + s.b; assert.ok(!vus.has(k), 'une paire A..B dessinée une seule fois'); vus.add(k); } }
assert.ok(signaux(prix, { conf: 'pivot', minF: 0.5 }).length < conf.length, 'force relative mini');

// 5. The RTH anchor changes the result (CVD reset at 09:30 on an ETH chart).
assert.notEqual(JSON.stringify(signaux(prix, { conf: 'pivot', anc: 'rth' })), JSON.stringify(signaux(prix, { conf: 'pivot', anc: 'eth' })));

// 6. CVD floor and tolerance actually filter.
assert.ok(signaux(prix, { conf: 'pivot', minD: 250 }).length < conf.length, 'plancher CVD');
assert.ok(signaux(prix, { conf: 'pivot', tol: 0 }).length < conf.length, 'tolérance 0 plus stricte');

// 7. CVD pane follows the price study settings and draws the same signals on CVD pivots.
await new Promise(r => setTimeout(r, 350)); // partages() relit les réglages de l'étude prix au plus toutes les 300 ms (2026-11-05)
const pane = signaux(cvd, { conf: 'pivot' });
assert.equal(pane.length, conf.length, 'mêmes signaux dans le volet');
assert.ok(pane.every((s, i) => s.t === conf[i].t && s.n === conf[i].n), 'mêmes types et niveaux');
// A non-default setting of the price study reaches the pane (fewer signals with tolerance 0).
await new Promise(r => setTimeout(r, 350)); // partages() relit les réglages de l'étude prix au plus toutes les 300 ms (2026-11-05)
assert.equal(signaux(cvd, { conf: 'pivot', tol: 0 }).length, signaux(prix, { conf: 'pivot', tol: 0 }).length, 'tolérance lue sur l\'étude prix');

// 8. Pre-shot zone: price comes back within preZ ticks of the last retained high while CVD
//    sits far below it. Expected: one label 'UE pré-tir'. Off by setting, gone out of range.
{
  const synth = synthetique(
    [100, 100, 101, 101, 102, 103, 104, 105, 106, 108, 110, 108, 106, 104, 103, 102, 101, 102, 103, 104, 105, 106, 107, 108, 109, 109.5],
    [0, 50, 100, 150, 200, 300, 450, 600, 800, 900, 1000, 900, 700, 500, 350, 200, 150, 150, 160, 170, 180, 200, 230, 260, 280, 300]);
  assert.deepEqual(signaux(prix, { conf: 'pivot', tol: 0 }, synth, 0).preTir, ['UE pré-tir'], 'zone de pré-tir UE');
  assert.deepEqual(signaux(prix, { conf: 'pivot', tol: 0, pre: false }, synth, 0).preTir, [], 'pré-tir désactivable');
  assert.deepEqual(signaux(prix, { conf: 'pivot', tol: 0, preZ: 1 }, synth, 0).preTir, [], 'hors distance');
}

// 9. Notifications, in a fresh load: the first frame only primes the memory, the next frame
//    with 40 more bars notifies the recent formations and confirmations once, never the history.
{
  // The replayed window ends 10 bars after the B of the latest signal that leaves room, so a formation (p1 = 3 bars
  // after B) always lands inside it, whatever the archive's tail holds today.
  const FIN = Math.max(...conf.map(s => s.b).filter(b => b + 10 <= N - 1)) + 10;
  // Bar by bar, as live frames arrive: an event older than 2*p1 bars is never replayed.
  const rejouer = (r) => { ({ prix } = charger()); surch = {}; const rec = [];
    prix.dessine(g(bars, FIN - 1380 + 300, FIN - 40, rec), r);
    assert.equal(pushes.length, 0, 'aucune notification au premier passage');
    for (let d = FIN - 39; d <= FIN; d++) prix.dessine(g(bars, FIN - 1380 + 300, d, rec), r);
    return rec; };
  const r = defaut(prix), rec = rejouer(r);
  const n1 = pushes.length;
  assert.ok(n1 > 0 && pushes.every(m => m.titre === 'Divergence CVD' && /^ES · (UE|UA|DE|DA)\d (en formation|confirmée) à /.test(m.texte)), 'notifications des nouveaux signaux : ' + JSON.stringify(pushes.slice(0, 2)));
  prix.dessine(g(bars, FIN - 1380 + 300, FIN, rec), r);
  assert.equal(pushes.length, n1, 'une seule fois par signal');
  console.log('  notifications sur 40 barres :', n1, '| exemple :', pushes[0].texte);
  rejouer(Object.assign({}, r, { alForm: false, alConf: false }));
  assert.equal(pushes.length, 0, 'alertes désactivables');
}

// 10. Budget: one visible session for both studies, cold then warm, under 8 ms.
({ prix, cvd } = charger()); surch = {};
const rec = [];
const G = g(bars, N - 1380 + 300, N - 1, rec), rp = defaut(prix), rc = defaut(cvd);
const tf = performance.now(); prix.dessine(G, rp); const froid = performance.now() - tf; cvd.dessine(G, rc);
const t0 = performance.now(); for (let k = 0; k < 50; k++) { prix.dessine(G, rp); cvd.dessine(G, rc); }
const ms = (performance.now() - t0) / 50;
assert.ok(froid < 8 && ms < 8, 'budget 8 ms, mesuré froid ' + froid.toFixed(2) + ' chaud ' + ms.toFixed(2));

// 10a. Live edge: a tick less than 250 ms after the last compute is served from the cache and a redraw is
// scheduled; past 250 ms the tick is computed. Off the live edge every change is computed at once.
// The archive is cut after its last full session: the session being recorded may hold a hole, and the
// study masks it, so its last bar would draw nothing.
{
  ({ prix, cvd } = charger()); surch = {};
  const pleine = s => s.bars[0].m === 0 && s.bars.at(-1).m >= 1320 && s.bars.every((b, k) => !k || b.m - s.bars[k - 1].m <= 11);
  const B = db.sessions.slice(0, db.sessions.findLastIndex(pleine) + 1).flatMap(s => s.bars.map(b => Object.assign({ _date: s.date }, b)));
  const N = B.length, last = B[N - 1], rl = Object.assign(defaut(cvd), { style: 'ligne' });
  const fin = (derniere) => { const rec = []; cvd.dessine(g(B, N - 1380, derniere, rec), rl);
    const l = rec.find(x => x.k === 'trait' && x.o.couleur === rl.ccvd); return l && l.p.filter(p => isFinite(p[1])).at(-1)[1]; };
  const avant = fin(N - 1);
  last.lv = last.lv.concat([[last.c, 0, 500]]);
  demandes = 0;
  assert.equal(fin(N - 1), avant, 'tick rapproché : calcul précédent servi');
  assert.ok(demandes > 0, 'redessin demandé pour le dernier état');
  await new Promise(r => setTimeout(r, 260));
  assert.equal(fin(N - 1), avant + 500, 'après 250 ms : tick calculé');
  last.lv = last.lv.concat([[last.c, 0, 500]]);
  assert.equal(fin(N - 1), avant + 500, 'tick rapproché suivant servi du cache');
  const hors = fin(N - 2);
  last.lv = last.lv.concat([[last.c, 0, 500]]); B[N - 2] = Object.assign({}, B[N - 2], { lv: B[N - 2].lv.concat([[B[N - 2].c, 0, 300]]) });
  assert.equal(fin(N - 2), hors + 300, 'hors du bord droit : calcul immédiat');
}

// 10b. Footprint: TT passes the whole history as premiere..derniere. Only the framed bars, one on each side,
// plus the 300-bar lead for the pivots, are computed, and only they make up the pane's CVD line.
// The archive is cut after its last full session: a session being recorded, or joined late, is masked by the
// study and would leave no line to measure.
{
  ({ prix, cvd } = charger()); surch = {};
  const pleine = s => s.bars[0].m === 0 && s.bars.at(-1).m >= 1320 && s.bars.every((b, k) => !k || b.m - s.bars[k - 1].m <= 11);
  const BC = [];
  for (const s of db.sessions.slice(0, db.sessions.findLastIndex(pleine) + 1)) for (const b of s.bars) BC.push(Object.assign({ _date: s.date }, b));
  const NC = BC.length;
  const rec = [], F = Object.assign(g(BC, 0, NC - 1, rec), { x: i => (i - NC + 40) * 40 + 20, cadre: { gauche: 0, droite: 1000, haut: 0, bas: 500 } });
  const rf = defaut(prix), rl = Object.assign(defaut(cvd), { style: 'ligne' });
  const t = performance.now(); prix.dessine(F, rf); cvd.dessine(F, rl); const fp = performance.now() - t;
  const ligne = rec.find(x => x.k === 'trait' && x.o.couleur === rl.ccvd).p.filter(p => isFinite(p[0]));
  assert.deepEqual([ligne.length, ligne[0][0], ligne.at(-1)[0]], [27, -20, 1020], 'footprint : volet sur les barres du cadre, une de chaque côté');
  assert.ok(fp < 8, 'footprint : deux études à froid ' + fp.toFixed(2) + ' ms');
}

// 11. Wicks of the CVD pane, read from the tape. Same shape as hfq-ext.js X(): times in
//     centiseconds since the open, avant(s) = last print at or before s seconds.
function ruban(cs, sz, sd) {
  return { n: cs.length, t: k => cs[k] / 100, prix: () => 0, taille: k => sz[k], achat: k => sd[k] === 1,
    avant(s) { const a = s * 100; let u = 0, c = cs.length; while (u < c) { const l = (u + c) >> 1; if (cs[l] <= a) u = l + 1; else c = l; } return u - 1; } };
}
// Canvas stub recording fillRect; x = 10 px per bar so a 1 px wick never looks like a 6.2 px body.
function toile() {
  let fs = null; const rects = [];
  let chemin = [];
  const t = { rects, fillRect(x, y, w, h) { rects.push({ x, y, w, h, fs }); }, get fillStyle() { return fs; }, set fillStyle(v) { fs = v; },
    beginPath() { chemin = []; }, rect(x, y, w, h) { chemin.push({ x, y, w, h }); }, fill() { for (const q of chemin) { q.fs = fs; rects.push(q); } } };
  return new Proxy(t, { get: (o, k) => k in o ? o[k] : () => {} });
}
// Draws frames until the study stops asking for a redraw; `images`, `pire` (worst frame, ms) and `suspendue`
// (three frames in a row over 8 ms, TT's suspension rule, so a lone GC pause does not count) are kept.
let images, pire, suspendue;
function meches(B, P, r = {}, premiere = 0) {
  let M, lents = 0;
  for (images = 0, pire = 0, suspendue = false, demandes = 1; demandes; images++) {
    assert.ok(images < 50, 'rattrapage fini');
    demandes = 0;
    const c = toile(), G = Object.assign(g(B, premiere, B.length - 1, []), { ctx: c, x: i => i * 10, prints: P });
    const t = performance.now(); cvd.dessine(G, Object.assign(defaut(cvd), r)); const ms = performance.now() - t;
    pire = Math.max(pire, ms); lents = ms > 8 ? lents + 1 : 0; suspendue ||= lents >= 3;
    M = Object.fromEntries(c.rects.filter(q => q.w === 1).map(q => [Math.round(q.x / 10), [q.y, q.y + q.h]]));
  }
  return M;
}
{
  ({ prix, cvd } = charger()); surch = {};
  const d = [1, 2, 3, -1, -2, 4, 0, 1, 2, 5, -3, 2];
  const B = d.map((x, m) => ({ _date: '2026-01-02', m, o: 100, h: 101, l: 99, c: 100, lv: [[100, x < 0 ? -x : 0, x > 0 ? x : 0]] }));
  // Bar 9: +10 -7 +2 (last print 1 cs before bar 10), bar 10: -4 +6 -5 from its first
  // centisecond, bar 11: +1 against a level delta of +2, so no wick.
  const T = [[54500, 10, 1], [55000, 7, 0], [59999, 2, 1], [60000, 4, 0], [61000, 6, 1], [62000, 5, 0], [66500, 1, 1]];
  const P = k => ruban(T.slice(0, k).map(p => p[0]), T.map(p => p[1]), T.map(p => p[2]));
  // Opening CVD of bar 9 is 10, of bar 10 is 15: wicks 10..20 and 11..17.
  const attendu = { 9: [10, 20], 10: [11, 17] };
  assert.deepEqual(meches(B, P(5)), { 9: [10, 20] }, 'barre 10 incomplète : delta tape ≠ niveaux, pas de mèche');
  assert.deepEqual(meches(B, P(7)), attendu, 'barre en formation étendue par ses nouveaux prints');
  assert.deepEqual(meches(B, P(5)), { 9: [10, 20] }, 'retour en arrière du replay');
  ({ prix, cvd } = charger());
  assert.deepEqual(meches(B, P(7)), attendu, 'même résultat à froid');
  assert.deepEqual(meches(B, P(7), { meches: false }), {}, 'mèches désactivables');
  assert.deepEqual(meches(B, null), {}, 'sans tape, corps seul');
}
const DATA = path.dirname(DB);
function tapeReelle(sym, date) {
  const f = path.join(DATA, '_hmrust_rec_' + sym + '_' + date + '.dots');
  if (!fs.existsSync(f)) return null;
  const buf = fs.readFileSync(f), n = buf.length >> 4, cs = new Uint32Array(n), sz = new Uint32Array(n), sd = new Uint8Array(n);
  // 16-byte records: centiseconds since the open, price row, size, side (1 = buyer aggressor).
  for (let k = 0, o = 0; k < n; k++, o += 16) { cs[k] = buf.readUInt32LE(o); sz[k] = buf.readUInt32LE(o + 8); sd[k] = buf.readUInt32LE(o + 12); }
  return { cs, sz, sd };
}
{
  // The last archived session whose recorded tape covers more than 50 minutes (the current one may have
  // just opened), taken from its open and without a gap, since the study masks a session from its first
  // missing minute; the chart cut after it: only that day gets wicks, exactly where the per-minute tape delta
  // equals the levels.
  const prevues = s => {
    const R = tapeReelle('ES', s.date);
    if (!R || s.bars[0].m !== 0 || !s.bars.every((b, k) => !k || b.m - s.bars[k - 1].m <= 11)) return null;
    const B = bars.slice(0, bars.findIndex(b => b._date === s.date) + s.bars.length), parMin = new Map(), attendu = {};
    for (let k = 0; k < R.cs.length; k++) {
      const m = Math.floor(R.cs[k] / 6000), e = parMin.get(m) || { run: 0, h: 0, l: 0 };
      e.run += R.sd[k] === 1 ? R.sz[k] : -R.sz[k]; e.h = Math.max(e.h, e.run); e.l = Math.min(e.l, e.run); parMin.set(m, e);
    }
    let cum = 0, cle = null;
    for (let i = 0; i < B.length; i++) {
      const b = B[i], k = b._date + (b.m >= 930 ? 'R' : ''), dl = J(b.lv).deltaTotal();
      if (k !== cle) { cum = 0; cle = k; }
      const e = b._date === s.date && parMin.get(b.m);
      if (i >= 300 && e && e.run === dl) attendu[i] = [cum + e.l, cum + e.h];
      cum += dl;
    }
    return Object.keys(attendu).length > 50 ? { date: s.date, R, B, attendu } : null;
  };
  let T = null;
  for (let k = db.sessions.length - 1; k >= 0 && !T; k--) T = prevues(db.sessions[k]);
  if (!T) console.warn('pas de tape enregistrée sur plus de 50 minutes, mèches réelles sautées');
  else {
    ({ prix, cvd } = charger()); surch = {};
    const M = meches(T.B, ruban(T.R.cs, T.R.sz, T.R.sd), {}, 300);
    assert.deepEqual(M, T.attendu, 'mèches = extrêmes du delta cumulé de la tape, minute par minute');
    console.log('  mèches ES', T.date, ':', Object.keys(M).length, 'barres sur', T.B.filter(b => b._date === T.date).length, 'de la séance');
  }
  // Budget on the busiest recorded session, all of it visible: cold pass over the whole tape, then warm.
  const date2 = '2026-10-16', R2 = tapeReelle('ES', date2);
  if (R2) {
    const B = db.sessions.find(s => s.date === date2).bars.map(b => Object.assign({ _date: date2 }, b)), P = ruban(R2.cs, R2.sz, R2.sd);
    ({ prix, cvd } = charger()); surch = {};
    // Catch-up frames, then warm frames, never three in a row over 8 ms.
    const M = meches(B, P), n = images, froid = pire, suspFroid = suspendue;
    meches(B, P); const chaud = pire;
    assert.ok(n > 1 && !suspFroid && !suspendue, 'budget mèches 8 ms, pire image ' + froid.toFixed(2) + ' chaud ' + chaud.toFixed(2));
    ({ prix, cvd } = charger()); surch = {};
    const fin = meches(B, P, {}, B.length - 30);
    // The CVD is cumulated from its anchor whatever the window start, so the wicks land at the same levels.
    assert.ok(Object.keys(fin).length > 0 && Object.keys(fin).every(i => M[i] && M[i][0] === fin[i][0] && M[i][1] === fin[i][1]), 'rattrapage = passage direct sur les barres visibles');
    console.log('  mèches ES', date2, ':', R2.cs.length, 'prints,', Object.keys(M).length, 'barres |', n, 'images de rattrapage, pire', froid.toFixed(2), 'ms, chaud', chaud.toFixed(2), 'ms');
  }
}

// 12. Anchored CVD and missing data. The pane's CVD starts at its anchor even when the screen and its 300-bar
// lead start after it. Like TT's own CVD (user's choice, 2026-12-07), a hole (session joined after its anchor,
// over 10 minutes beyond a bar, filler bars, bars without any delta) does not stop the CVD: the sum carries on
// over the bars that have a delta, the caption says data is missing, and no divergence links pivots across a
// hole. A bar without levels takes its delta from the minute archive's buy and sell volumes (av - bv). Two whole
// archive sessions, redated on consecutive business days; never the last archive session, which may still be
// recording (the bench failed at 16:15 ET on 2026-12-07 with 44 bars after 13:00).
{
  const pleine = s => s !== db.sessions.at(-1) && s.bars[0].m === 0 && s.bars.at(-1).m >= 1320 && s.bars.every((b, k) => !k || b.m - s.bars[k - 1].m <= 11);
  const P2 = db.sessions.filter(pleine).slice(-2), JR = ['2026-11-05', '2026-11-06'];
  assert.equal(P2.length, 2, 'deux séances pleines dans l\'archive');
  const aplat = S => S.flatMap(s => s.bars.map(b => Object.assign({ _date: s.date }, b)));
  const base = P2.map((s, k) => ({ date: JR[k], bars: s.bars }));
  const avecJour = (f, S = base) => aplat(S.map((s, j) => j === 1 ? { date: s.date, bars: f(s.bars) } : s));
  const B = aplat(base), s1 = B.findIndex(b => b._date === JR[1]), a1300 = B.findIndex((b, i) => i >= s1 && b.m >= 1300);
  // Brute force on whole data: CVD from each anchor, the chart session and 09:30 with the RTH anchor.
  const ancre = (B, anc) => { const out = {}; let cum = 0, cle = null;
    B.forEach((b, i) => { const k = b._date + (anc === 'rth' && b.m >= 930 ? 'R' : ''); if (k !== cle) { cum = 0; cle = k; } cum += J(b.lv).deltaTotal(); out[i] = cum; });
    return out; };
  // Pane line (style 'ligne', y = CVD) by bar index, and the texts drawn, in a fresh load unless told otherwise.
  const MSG_VOLET = 'CVD : données manquantes, cumul poursuivi (trou grisé)', MSG_PRIX = 'Divergences CVD : données manquantes, aucune divergence à travers un trou';
  const volet = (B, premiere, anc = 'rth', frais = true) => {
    if (frais) ({ prix, cvd } = charger());
    surch = { anc }; const rl = Object.assign(defaut(cvd), { style: 'ligne' }), rec = image(cvd, B, premiere, B.length - 1, rl);
    const t = rec.find(x => x.k === 'trait' && x.o.couleur === rl.ccvd);
    return { cv: Object.fromEntries(t ? t.p.filter(p => isFinite(p[0])) : []), txt: rec.filter(x => x.k === 'texte').map(x => x.s) };
  };
  // ponytail: 20 bars at least; the second session may end before 17:00 ET (16:57 on 2026-12-07), leaving 31 bars after 13:25.
  const egal = (V, A, m) => { const k = Object.keys(V.cv); assert.ok(k.length > 20 && k.every(i => V.cv[i] === A[i]), m + ' : ' + k.find(i => V.cv[i] !== A[i])); };
  // Screen from 13:50 ET, its lead from 08:50: still from 09:30, or from 18:00 with the ETH anchor.
  for (const anc of ['rth', 'eth']) {
    const V = volet(B, a1300, anc);
    egal(V, ancre(B, anc), 'CVD depuis l\'ancrage ' + anc + ', écran après lui');
    assert.ok(!V.txt.includes(MSG_VOLET), 'données complètes : pas de légende ' + anc);
  }
  // Scrolling right, left, into the other session and back, in one load: same levels as a fresh reading.
  ({ prix, cvd } = charger());
  for (const p of [a1300, a1300 - 40, a1300 + 25, s1 + 450, 700, a1300 - 200]) egal(volet(B, p, 'eth', false), ancre(B, 'eth'), 'défilement à ' + p);
  // Joined late (NQ minute history from 03:21 ET on 2026-10-27): summed from its first bar, with either anchor,
  // caption on the pane and on the price.
  {
    const Bl = avecJour(b => b.filter(x => x.m >= 561)), l1 = Bl.findIndex(b => b._date === JR[1]);
    for (const anc of ['eth', 'rth']) {
      const V = volet(Bl, l1, anc), A = ancre(Bl, anc);
      assert.ok(Object.keys(V.cv).some(i => +i >= l1 && Bl[i].m < 930), 'prise à 03:21, ancrage ' + anc + ' : tracée dès 03:21');
      egal(V, A, 'prise à 03:21, ancrage ' + anc);
      assert.ok(V.txt.includes(MSG_VOLET), 'prise à 03:21, ancrage ' + anc + ' : légende');
    }
    surch = { anc: 'eth' }; const rec = image(prix, Bl, l1, Bl.length - 1, Object.assign(defaut(prix), { anc: 'eth' }));
    assert.ok(rec.some(x => x.k === 'texte' && x.s === MSG_PRIX), 'légende sur le prix');
  }
  // Inside the second session's RTH from 10:10 ET (m 1000): filler bars, bars without levels, a 30-minute hole.
  // No point on the hole's bars, the sum carried on over the others, caption, no divergence across the hole;
  // a 5-minute hole is not one.
  const coupe = (nom, Bx, d0, d1) => {
    const V = volet(Bx, s1 + 500), A = ancre(Bx, 'rth'), k = Object.keys(V.cv).map(Number);
    assert.ok(k.some(i => Bx[i].m >= 950 && Bx[i].m < 1000) && k.some(i => Bx[i]._date === JR[1] && Bx[i].m >= 1040), nom + ' : tracé avant et après');
    assert.ok(k.every(i => !(Bx[i]._date === JR[1] && Bx[i].m >= d0 && Bx[i].m < d1)), nom + ' : rien sur le trou');
    egal(V, A, nom);
    assert.ok(V.txt.includes(MSG_VOLET), nom + ' : légende');
    const sp = signaux(prix, { anc: 'rth', conf: 'pivot' }, Bx, s1 + 300), t0 = Bx.findIndex(b => b._date === JR[1] && b.m >= d0);
    assert.ok(sp.length > 0 && sp.every(s => s.b < t0 || s.a >= t0), nom + ' : aucune divergence à travers le trou');
  };
  coupe('barres de comblement', avecJour(b => b.map(x => x.m >= 1000 && x.m < 1003 ? { m: x.m, o: x.o, h: x.o, l: x.o, c: x.o, lv: [], _trou: true } : x)), 1000, 1003);
  coupe('barres sans niveaux', avecJour(b => b.map(x => x.m >= 1000 && x.m < 1003 ? Object.assign({}, x, { lv: [] }) : x)), 1000, 1003);
  coupe('trou de 30 minutes', avecJour(b => b.filter(x => x.m < 1000 || x.m >= 1030)), 1000, 1030);
  const B5 = avecJour(b => b.filter(x => x.m < 1000 || x.m >= 1005));
  egal(volet(B5, s1 + 500), ancre(B5, 'rth'), 'trou de 5 minutes');
  assert.ok(!volet(B5, s1 + 500).txt.includes(MSG_VOLET), 'trou de 5 minutes : pas de légende');
  // Bars without levels but with the archive's buy and sell volumes: delta av - bv, no hole.
  {
    const Bv = avecJour(b => b.map(x => x.m >= 1000 && x.m < 1010 ? Object.assign({}, x, { lv: [], av: J(x.lv).deltaTotal() + 50, bv: 50 }) : x));
    const V = volet(Bv, s1 + 500);
    egal(V, ancre(B, 'rth'), 'barres à bv/av : delta de l\'archive');
    assert.ok(Object.keys(V.cv).some(i => Bv[i]._date === JR[1] && Bv[i].m === 1005) && !V.txt.includes(MSG_VOLET), 'barres à bv/av : tracées, pas de légende');
  }
  // A whole chart without levels keeps its own message.
  assert.ok(volet(B.map(x => Object.assign({}, x, { lv: [] })), s1).txt.includes('CVD : aucun delta par barre sur ce graphe'), 'graphe sans niveaux');
  // TT's filler block for a missing day (bars _trou at minute 0 dated that day): masked, the next day anchored.
  {
    const c0 = P2[0].bars.at(-1).c, bouche = Array.from({ length: 8 }, () => ({ _trou: true, m: 0, o: c0, h: c0, l: c0, c: c0, lv: [] }));
    const B3 = aplat([base[0], { date: '2026-11-06', bars: bouche }, { date: '2026-11-09', bars: P2[1].bars }]), t0 = B3.findIndex(b => b._trou);
    const V = volet(B3, t0 - 5, 'eth'), A = ancre(B3, 'eth');
    assert.ok(Object.keys(V.cv).every(i => !B3[i]._trou && V.cv[i] === A[i]) && Object.keys(V.cv).some(i => +i > t0 + 8), 'jour comblé par TT : rien sur le comblement, lendemain ancré');
  }
  // Footprint, no dates: CVD sessions split on the minute going back (with the ETH anchor too), late join seen.
  {
    const sans = Bx => Bx.map(b => { const c = Object.assign({}, b); delete c._date; return c; });
    for (const anc of ['eth', 'rth']) egal(volet(sans(B), a1300, anc), ancre(B, anc), 'footprint, ancrage ' + anc);
    const Bl = avecJour(b => b.filter(x => x.m >= 561)), l1 = Bl.findIndex(b => b._date === JR[1]), V = volet(sans(Bl), l1, 'eth');
    egal(V, ancre(Bl, 'eth'), 'footprint : séance prise à 03:21');
    assert.ok(V.txt.includes(MSG_VOLET), 'footprint : séance prise à 03:21, légende');
  }
  // A wick ends where the next chart bar starts, even when that bar is masked: 09:28 keeps its wick while 09:29 has no
  // levels and 09:30 opens the RTH CVD (one +1 print a minute from 09:27 to 09:29).
  {
    ({ prix, cvd } = charger()); surch = {};
    const Bw = Array.from({ length: 941 }, (_, m) => ({ _date: '2026-11-05', m, o: 100, h: 101, l: 99, c: 100, lv: m === 929 ? [] : [[100, 0, 1]] }));
    const T = [927, 928, 929].map(m => (m * 60 + 10) * 100), M = meches(Bw, ruban(T, [1, 1, 1], [1, 1, 1]), {}, 900);
    assert.deepEqual(Object.keys(M), ['927', '928'], 'mèche de la barre avant une barre masquée');
  }
  // The last session masked: no divergence in formation nor pre-shot on the end of the session before. A UE forming
  // on its last bar (higher high, lower CVD than the pivot at 10), then a session joined at 10:00 ET.
  {
    const synth = synthetique([100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 109, 108, 107, 106, 105, 104, 105, 106, 107, 108, 109, 110, 111],
      [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 0, 50, 60, 70, 80, 90, 150, 200, 250, 300, 350, 400, 500]);
    const forme = S => S.filter(x => x.etat === 'formation').map(x => x.t + x.n);
    assert.deepEqual(forme(signaux(prix, { tol: 0 }, synth, 0)), ['UE1'], 'UE en formation sur la dernière barre');
    const tard = Array.from({ length: 12 }, (_, k) => ({ _date: '2026-01-05', m: 960 + k, o: 105, h: 106, l: 104, c: 105, lv: [[105, 1, 1]] }));
    assert.deepEqual(forme(signaux(prix, { tol: 0 }, synth.concat(tard), 0)), [], 'séance suivante masquée : plus de formation');
    const pt = synthetique([100, 100, 101, 101, 102, 103, 104, 105, 106, 108, 110, 108, 106, 104, 103, 102, 101, 102, 103, 104, 105, 106, 107, 108, 109, 109.5],
      [0, 50, 100, 150, 200, 300, 450, 600, 800, 900, 1000, 900, 700, 500, 350, 200, 150, 150, 160, 170, 180, 200, 230, 260, 280, 300]);
    assert.deepEqual(signaux(prix, { conf: 'pivot', tol: 0 }, pt.concat(tard), 0).preTir, [], 'séance suivante masquée : plus de pré-tir');
  }
  // Budget: one CVD session of 60 000 bars (fine tick chart), the screen at its end. The lead is read over several
  // frames, nothing drawn meanwhile, never three frames in a row over 8 ms per study, then anchored levels.
  {
    const src = db.sessions.flatMap(s => s.bars), NB = 60000;
    const T = Array.from({ length: NB }, (_, k) => Object.assign({}, src[k % src.length], { _date: '2026-11-05', m: k * 929 / NB }));
    ({ prix, cvd } = charger()); surch = { anc: 'eth' };
    const rp = Object.assign(defaut(prix), { anc: 'eth' }), rl = Object.assign(defaut(cvd), { style: 'ligne' });
    let images = 0, susp = false, pire = 0, t;
    const lents = [0, 0];
    for (demandes = 1; demandes && images < 50; images++) {
      demandes = 0; const rec = [], G = Object.assign(g(T, NB - 200, NB - 1, rec), { tf: '100t' });
      [[prix, rp], [cvd, rl]].forEach(([d, r], k) => { const t0 = performance.now(), n0 = demandes, r0 = rec.length; d.dessine(G, r); const ms = performance.now() - t0;
        pire = Math.max(pire, ms); lents[k] = ms > 8 ? lents[k] + 1 : 0; susp ||= lents[k] >= 3;
        if (demandes > n0) assert.equal(rec.length, r0, 'rien tant que l\'amorce se lit'); });
      t = rec.find(x => x.k === 'trait' && x.o.couleur === rl.ccvd);
    }
    const A = ancre(T, 'eth'), pts = t.p.filter(p => isFinite(p[0]));
    assert.ok(images > 1 && !susp && pts.length > 100 && pts.every(p => p[1] === A[p[0]]), 'amorce de 60 000 barres étalée, ' + images + ' images, pire ' + pire.toFixed(2) + ' ms');
    console.log('  amorce de 60 000 barres :', images, 'images, pire', pire.toFixed(2), 'ms par étude');
  }
  // Tick, volume and range charts: the time between two bars is a bar's length, not a hole (a 12 000-tick ES bar
  // lasts up to 99 min at night). Holes come from TT instead: HFQLiveSeed.ticksJour for past days, subGap and
  // subTrous of the page for the live session (LIVE_ON). On minute charts the inter-bar rule stays.
  {
    const src = db.sessions.flatMap(s => s.bars).filter(b => b.lv && b.lv.length).slice(0, 400);
    assert.equal(src.length, 400, '400 barres à niveaux');
    const pas = k => (k === 50 || k === 120 || k === 200 ? 99 : 2);
    const jour = d => { let m = 0; return src.map((b, k) => { m = k ? m + pas(k) : 0; return Object.assign({}, b, { _date: d, m }); }); };
    const d1 = '2026-11-04', d2 = '2026-11-05', B = jour(d1).concat(jour(d2));
    const i300 = B.findIndex(b => b._date === d1 && b.m >= 300), i200 = B.findIndex(b => b._date === d2 && b.m >= 200);
    let TR = {}, GAP = -1, ST = [];
    const ctx = () => ({ HFQLiveSeed: { ticksJour: ({ day }) => ({ then(f) { f({ ok: true, complet: !(TR[day] || []).length, trous: TR[day] || [] }); } }) },
      subGap: () => GAP, subTrous: () => ST });
    const points = (tf, extra) => {
      ({ prix, cvd } = charger(Object.assign(ctx(), extra))); surch = { anc: 'eth' };
      const rl = Object.assign(defaut(cvd), { style: 'ligne' }), rec = image(cvd, B, 0, B.length - 1, rl, tf);
      const t = rec.find(x => x.k === 'trait' && x.o.couleur === rl.ccvd);
      return { idx: t ? t.p.filter(p => isFinite(p[0])).map(p => p[0]) : [], legende: rec.some(x => x.k === 'texte' && /manquantes/.test(x.s)) };
    };
    const a = points('100t');
    assert.ok(a.idx.includes(300) && a.idx.includes(700) && !a.legende, 'ticks : barres de 99 min, deux séances entières tracées');
    TR = { [d1]: [[300, 320]] };
    const b = points('100t');
    assert.ok(b.idx.includes(i300 + 5) && b.idx.includes(700) && b.legende, 'ticks : trou du hub, cumul poursuivi, légende');
    TR = {}; GAP = 700;
    const c = points('100t', { LIVE_ON: true });
    assert.ok(c.idx.includes(300) && c.idx.includes(700) && c.legende, 'ticks : début de séance non rendu, tracée, légende');
    GAP = -1; ST = [[200, 210]];
    const e = points('100t', { LIVE_ON: true });
    assert.ok(e.idx.includes(300) && e.idx.includes(i200 + 5) && e.legende, 'ticks : coupure du direct, cumul poursuivi, légende');
    ST = [];
    const m = points(1);
    assert.ok(m.idx.includes(60) && m.legende && !a.legende, 'minutes : un écart de 99 min reste un trou');
    ({ prix, cvd } = charger()); surch = {};
  }
}

// Pane scale. hfq-ext.js scales an `auto` pane on the min and max of every value that went through
// g.y in the frame, plus 6 %: only the visible CVD candles (bodies and wicks) may feed it. The zero
// axis and the signals, whose first pivot can be off screen, go through the same projection without
// feeding it (2026-12-09: the zero, drawn twice, squashed the curve as soon as the CVD moved away).
{
  ({ prix, cvd } = charger()); surch = {};
  const ctx = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, rect() {}, fillRect() {}, setLineDash() {}, arc() {}, closePath() {}, fillText() {}, measureText: () => ({ width: 10 }) };
  assert.ok(!cvd.sousGraphe.lignes, 'pas de ligne fixe tracée par hfq-ext.js');
  // 120-bar screens across the archive, not only its end: the last session may stay around zero.
  let essais = 0;
  for (let prem = N - 120; prem > 300 && essais < 3; prem -= 700) {
    let rec = [], vus = [];
    demandes = 1;
    for (let k = 0; demandes && k < 50; k++) {
      demandes = 0; rec = []; vus = [];
      cvd.dessine(Object.assign(g(bars, prem, prem + 119, rec), { ctx, min: -1e7, max: 1e7, y: v => (vus.push(v), v) }), Object.assign(defaut(cvd), { style: 'ligne' }));
    }
    const ligne = rec.find(x => x.k === 'trait' && x.o.couleur === defaut(cvd).ccvd).p.filter(p => isFinite(p[0])).map(p => p[1]);
    const lo = Math.min(...ligne), hi = Math.max(...ligne);
    if (lo <= 0 && hi >= 0) continue;
    essais++;
    assert.deepEqual([Math.min(...vus), Math.max(...vus)], [lo, hi], 'échelle du volet sur le CVD visible seul, écran à ' + prem);
    assert.ok(rec.some(x => x.k === 'trait' && x.o.couleur !== defaut(cvd).ccvd), 'signaux tracés dans le volet, écran à ' + prem);
  }
  assert.ok(essais > 0, 'au moins un écran où le CVD reste loin de zéro');
}

const parType = {}; for (const s of conf) parType[s.t + s.n] = (parType[s.t + s.n] || 0) + 1;
console.log('OK', N, 'barres,', conf.length, 'signaux', JSON.stringify(parType), '| confirmées', confirmees.length, '| cassées', casses.length, '| en attente', conf.filter(s => s.etat === 'attente').length, '| égalités', conf.filter(s => s.pa === s.pb).length, '| calcul à froid', froid.toFixed(2), 'ms, deux études à chaud', ms.toFixed(2), 'ms/image');
