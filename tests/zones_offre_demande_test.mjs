// Self-check for extensions/zones_offre_demande.js: base + departure supply and demand zones on a
// hand-made series (bounds, pattern type, test, break, rejections, supply as the mirror of demand, a
// departure leg of two candles),
// then on real ES bars baked by Turning Trade against a brute force, bar-by-bar growth with a live
// bar, history inserted in the middle, missing data (filler bars, 20 minutes missing, missing
// business day, session cut or joined late, the CME's early closes, TT's holes on tick charts), contract
// rolls (zones shifted by the measured spread, stopped without one, nothing read across), drawing
// and cost.
// Run: node tests/zones_offre_demande_test.mjs   (from the repo root; TT_DATA overrides the data folder)
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RACINE, 'extensions/zones_offre_demande.js'), 'utf8');
const DB = path.join(process.env.TT_DATA || path.join(process.env.HOME, '.local/share/TurningTrade'), '_footprint_db_rec_ES.json');

function frais(extra = {}) {
  const defs = [];
  const ctx = Object.assign({ HFQExt: { etude(d) { defs.push(d); return true; }, redessiner() {} }, performance, console, setTimeout, Promise }, extra);
  vm.runInContext(SRC, vm.createContext(ctx));
  return Object.assign(defs[0], { ctx });
}
const E = frais();
assert.equal(E.id, 'zones-offre-demande', 'id stable');
const defaut = Object.fromEntries(E.reglages.map(x => [x.k, x.defaut]));
const avec = o => Object.assign({}, defaut, o);
const g = (B, extra = {}) => Object.assign({ n: B.length, premiere: 0, derniere: B.length - 1, tick: 0.25, seance: 'eth', sym: 'ES', tf: 1, echelle: 1,
  cadre: { gauche: 0, droite: 1e6, haut: -1e9, bas: 1e9 }, barre: i => B[i] || null, x: i => i, y: v => v, texte() {} }, extra);
const CHAMPS = ['a', 'd', 'k', 'hi', 'lo', 'dem', 'typ', 't', 'f', 'u'];
const net = Z => Array.from(Z, z => Object.fromEntries(CHAMPS.map(k => [k, z[k]])));
// Whole computation in one go (no frame budget in the way).
const tout = (T, G, r = defaut) => { let C; for (let k = 0; k < 1e4 && !(C = T.calcul(G, r)).pret && !C.attente; k++); return C; };

// 1. Hand-made series: 20 bars of range 1, a drop (leg-in), two base candles, a rally departure.
// Single-candle departure, bodies up to 50 % for a base and a break on one close, as first written.
{
  const un = avec({ corps: 50, jambe: 1, clotures: 1 });
  const bar = (o, h, l, c, m) => ({ _date: '2026-11-05', m, o, h, l, c });
  const B = [];
  for (let k = 0; k < 20; k++) B.push(bar(100, 100.5, 99.5, 100.25, k));
  B.push(bar(100, 100.25, 98, 98.25, 20));        // leg-in: drop
  B.push(bar(98.25, 98.75, 97.75, 98.5, 21));     // base: body 0.25 / range 1
  B.push(bar(98.5, 98.75, 98, 98.25, 22));        // base: body 0.25 / range 0.75
  B.push(bar(98.25, 101.5, 98.25, 101.25, 23));   // departure: range 3.25 > 1.5 x ~1, close above the base high
  B.push(bar(101, 101.25, 99.5, 100, 24));
  B.push(bar(101, 101, 98.5, 99, 25));            // tests the proximal edge (98.5) without closing below 97.75
  B.push(bar(99.5, 99.75, 97, 97.5, 26));         // closes below the distal edge: broken
  B.push(bar(97.5, 98, 97, 97.75, 27));           // live bar, never read
  const Z = net(tout(frais(), g(B), un).Z);
  assert.deepEqual(Z, [{ a: 21, d: 23, k: 23, hi: 98.5, lo: 97.75, dem: true, typ: 'DBR', t: 25, f: 26, u: false }], 'DBR : bornes corps → mèche, test, cassure');
  // Supply is the mirror image of demand.
  const miroir = B.map(b => Object.assign({}, b, { o: -b.o, h: -b.l, l: -b.h, c: -b.c }));
  assert.deepEqual(net(tout(frais(), g(miroir), un).Z), [{ a: 21, d: 23, k: 23, hi: -97.75, lo: -98.5, dem: false, typ: 'RBD', t: 25, f: 26, u: false }], 'RBD en miroir');
  // Rejections: base longer than baseMax, departure too small, departure not out of the base,
  // base touching the start of the data (its beginning is unknown).
  assert.equal(tout(frais(), g(B), avec({ corps: 50, jambe: 1, clotures: 1, baseMax: 1 })).Z.length, 0, 'base trop longue');
  assert.equal(tout(frais(), g(B), avec({ corps: 50, jambe: 1, clotures: 1, depart: 4 })).Z.length, 0, 'départ trop petit');
  const dedans = B.map((b, i) => i === 23 ? Object.assign({}, b, { h: 98.75, c: 98.7, l: 95 }) : b);
  assert.equal(tout(frais(), g(dedans), un).Z.length, 0, 'départ qui ne sort pas de la base');
  assert.equal(tout(frais(), g(B), avec({ corps: 50, jambe: 1, clotures: 1, atr: 24 })).Z.length, 0, 'range moyen incomplet');
  // Filler bars right after the base: no zone, nothing across.
  const tr = B.map((b, i) => i === 10 ? Object.assign({}, b, { _trou: true }) : b);
  assert.equal(tout(frais(), g(tr), un).Z.length, 0, 'range moyen à travers un comblement');
  // The live bar never tests nor breaks: same zone while it runs.
  const vif = B.slice(0, 26).concat([bar(99.5, 99.75, 97, 97.5, 26)]);
  assert.deepEqual(net(tout(frais(), g(vif), un).Z)[0].f, -1, 'barre en cours jamais lue');
  // Departure leg of two candles, neither enough alone: the zone is born on the second, and not
  // at all with a single-candle departure.
  const J = B.slice(0, 23).concat([bar(98.25, 99.75, 98.25, 99.5, 23), bar(99.5, 101.25, 99.5, 101, 24), bar(101, 101.25, 100.5, 101, 25), bar(101, 101.5, 100.75, 101.25, 26)]);
  assert.deepEqual(net(tout(frais(), g(J)).Z), [{ a: 21, d: 23, k: 24, hi: 98.5, lo: 97.75, dem: true, typ: 'DBR', t: -1, f: -1, u: false }], 'jambe de deux bougies');
  assert.equal(tout(frais(), g(J), avec({ jambe: 1 })).Z.length, 0, 'jambe d\'une bougie : rien');
  // Break on two closes in a row (default): one close below then back inside does not break; a second
  // close below in a row does, at that bar.
  const deux = avec({ corps: 50, jambe: 1 });
  const retour = B.slice(0, 27).concat([bar(97.5, 98.5, 97.25, 98.25, 27), bar(98.25, 98.5, 98, 98.25, 28)]);
  assert.deepEqual(net(tout(frais(), g(retour), deux).Z)[0].f, -1, 'une clôture dessous puis retour : pas cassée');
  const suite = B.slice(0, 27).concat([bar(97.5, 97.75, 97, 97.25, 27), bar(97.25, 97.5, 97, 97.25, 28)]);
  assert.deepEqual(net(tout(frais(), g(suite), deux).Z)[0].f, 27, 'deux clôtures dessous : cassée à la seconde');
  // An opening gap belongs to the candle that makes it: a small-bodied candle gapping away from the
  // base is a departure, not a base candle.
  const gap = B.slice(0, 23).concat([bar(100.5, 101.75, 100.25, 101, 23), bar(101, 101.25, 100.5, 101, 24), bar(101, 101.5, 100.75, 101.25, 25)]);
  assert.deepEqual(net(tout(frais(), g(gap), un).Z).map(z => [z.a, z.d, z.k]), [[21, 23, 23]], 'gap d\'ouverture : départ');
}

// Real ES sessions (18:00 to 17:00 ET, no hole over 10 minutes), redated on business days from
// Thursday 2026-11-05 so the chart crosses a weekend.
const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
const pleine = s => s !== db.sessions.at(-1) && s.bars[0].m === 0 && s.bars.at(-1).m >= 1379 && s.bars.every((b, k) => !k || b.m - s.bars[k - 1].m <= 11);
const R = db.sessions.filter(pleine).slice(-4);
assert.ok(R.length >= 3, 'au moins trois séances pleines dans l\'archive');
const ouvres = (d, n) => { const out = []; for (let t = Date.parse(d); out.length < n; t += 864e5) if (new Date(t).getUTCDay() % 6) out.push(new Date(t).toISOString().slice(0, 10)); return out; };
const JOURS = ouvres('2026-11-05', R.length);
const bars = R.flatMap((s, k) => s.bars.map(b => ({ _date: JOURS[k], m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })));
const N = bars.length;

// Brute force over one stretch of data without a gap: closed bars only, zones still running at the
// end of a stretch cut by a gap end there (u).
function ref(B, r, off, coupe) {
  const A = r.atr, K = r.depart, Q = r.corps / 100, M = r.baseMax, L = r.jambe, N = r.clotures, Z = [];
  // A candle seen from the previous close: an opening gap is part of its body and range.
  const vraie = j => j > 0 ? { o: B[j - 1].c, h: Math.max(B[j].h, B[j - 1].c), l: Math.min(B[j].l, B[j - 1].c), c: B[j].c } : B[j];
  const base = j => { const x = vraie(j); return Math.abs(x.c - x.o) <= Q * (x.h - x.l); }, n = B.length;
  for (let k = A; k < n; k++) {
    const bk = vraie(k), up = bk.c > bk.o;
    for (let s = k; s > k - L && s >= A; s--) {
      const x = vraie(s);
      if (!(x.h - x.l > 0) || base(s) || (x.c > x.o) !== up) break;
      let a = s; while (a > 0 && s - a <= M && base(a - 1)) a--;
      if (a === s || s - a > M || a === 0) continue;
      const bs = B.slice(a, s);
      const hi = Math.max(...bs.map(y => y.h)), lo = Math.min(...bs.map(y => y.l));
      let rg = 0; for (let j = s - A; j < s; j++) rg += B[j].h - B[j].l;
      const seuil = K * rg / A, ecart = c => up ? c - hi : lo - c;
      if (ecart(bk.c) < seuil || B.slice(s, k).some(y => ecart(y.c) >= seuil)) continue;
      const z = { a: a + off, d: s + off, k: k + off, hi: up ? Math.max(...bs.map(y => Math.max(y.o, y.c))) : hi, lo: up ? lo : Math.min(...bs.map(y => Math.min(y.o, y.c))),
        dem: up, typ: (B[a - 1].c > B[a - 1].o ? 'R' : 'D') + 'B' + (up ? 'R' : 'D'), t: -1, f: -1, u: false };
      for (let j = k + 1, x = 0; j < n; j++) {
        const y = B[j];
        if (up ? y.c < z.lo : y.c > z.hi) { if (++x >= N) { z.f = j + off; break; } } else x = 0;
        if (z.t < 0 && (up ? y.l <= z.hi : y.h >= z.lo)) z.t = j + off;
      }
      if (z.f < 0 && coupe) { z.f = n - 1 + off; z.u = true; }
      Z.push(z);
    }
  }
  return Z;
}
// Expected zones for a chart cut into stretches at the given bar indexes (the gap bar starts a
// stretch, filler bars are dropped), the live bar left out.
function attendu(B, coupures, r = defaut) {
  const bornes = [0, ...coupures, B.length], Z = [];
  for (let k = 0; k + 1 < bornes.length; k++) {
    let a = bornes[k], f = k + 2 < bornes.length ? bornes[k + 1] : B.length - 1;
    while (a < f && B[a]._trou) a++;
    let e = f; while (e > a && B[e - 1]._trou) e--;
    Z.push(...ref(B.slice(a, e), r, a, k + 2 < bornes.length));
  }
  return Z;
}
const zones = (B, r = defaut, extra) => net(tout(frais(), g(B, extra), r).Z);

// 2. Real data in one stretch: same zones as the brute force, both kinds present.
{
  const Z = zones(bars);
  assert.deepEqual(Z, attendu(bars, []), 'archive entière');
  assert.ok(Z.some(z => z.dem) && Z.some(z => !z.dem) && Z.some(z => z.t >= 0) && Z.some(z => z.f >= 0), 'offre, demande, testées, cassées');
  for (const o of [{ atr: 30, depart: 2, corps: 40, baseMax: 5 }, { jambe: 1 }, { jambe: 6, depart: 3 }]) assert.deepEqual(zones(bars, avec(o)), attendu(bars, [], avec(o)), 'réglages ' + JSON.stringify(o));
  console.log('zones sur', N, 'barres :', Z.length, '(demande', Z.filter(z => z.dem).length + ', offre', Z.filter(z => !z.dem).length + ')');
}

// 3. Bar by bar from K, the live bar first flat at its open then whole: same zones as one pass.
// History inserted in the middle: same as a fresh compute.
{
  const T = frais(), K = N - 600, B = bars.slice(0, K);
  tout(T, g(B));
  for (let k = K; k < N; k++) {
    B.push(Object.assign({}, bars[k], { h: bars[k].o, l: bars[k].o, c: bars[k].o }));
    tout(T, g(B));
    B[k] = bars[k];
    tout(T, g(B));
  }
  assert.deepEqual(net(tout(T, g(B)).Z), attendu(bars, []), 'croissance barre par barre');
  const U = frais();
  tout(U, g(bars.filter(b => b._date !== JOURS[1])));
  assert.deepEqual(net(tout(U, g(bars)).Z), attendu(bars, []), 'historique inséré au milieu');
}

// 4. Missing data: every zone running before the gap ends at the bar before it, nothing is built
// across it (base, departure or average range).
{
  const s1 = R[0].bars.length, s2 = s1 + R[1].bars.length, k = s1 + 500;
  const tr = bars.map((b, i) => i >= k && i < k + 3 ? Object.assign({}, b, { _trou: true }) : b);
  assert.deepEqual(zones(tr), attendu(tr, [k]), 'barres de comblement');
  const trou20 = bars.filter((b, i) => i < k || i >= k + 20);
  assert.deepEqual(zones(trou20), attendu(trou20, [k]), '20 minutes manquantes');
  const sansJour = bars.filter(b => b._date !== JOURS[1]);
  assert.deepEqual(zones(sansJour), attendu(sansJour, [s1]), 'jour ouvré manquant');
  const coupee = bars.filter((b, i) => i < s1 - 30 || i >= s1);
  assert.deepEqual(zones(coupee), attendu(coupee, [s1 - 30]), 'séance coupée avant sa fin');
  const retard = bars.filter((b, i) => i < s2 || i >= s2 + 30);
  const Z = zones(retard);
  assert.deepEqual(Z, attendu(retard, [s2]), 'séance prise en retard');
  assert.ok(Z.some(z => z.u), 'zones arrêtées au trou');
  // The CME's early closes: Thanksgiving (TT's calendar) and the day after (not in it) end at
  // 13:00 and 13:15 ET, Christmas Eve at 13:15 ET. Not gaps.
  const SC = {}; vm.runInContext(fs.readFileSync('/usr/lib/TurningTrade Terminal/payload/hfq-sessions.js', 'utf8'), vm.createContext(SC));
  const fetes = ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30'], courts = { '2026-11-26': 1140, '2026-11-27': 1155 };
  const BF = R.slice(0, 4).flatMap((x, k) => x.bars.filter(b => b.m < (courts[fetes[k]] || 1380)).map(b => ({ _date: fetes[k], m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })));
  const H2 = []; for (const b of BF) { const m = Math.floor(b.m / 120) * 120, d = H2.at(-1); if (d && d._date === b._date && d.m === m) { d.h = Math.max(d.h, b.h); d.l = Math.min(d.l, b.l); d.c = b.c; } else H2.push(Object.assign({}, b, { m })); }
  for (const [B2, tf] of [[BF, 1], [H2, 120]]) assert.deepEqual(net(tout(frais({ HFQSessions: SC.HFQSessions }), g(B2, { tf })).Z), attendu(B2, []), 'Thanksgiving et lendemain, ' + tf + ' min');
  // Same sessions moved to 22, 23, 24 and 28 December: the 24th ends at 13:15 ET, no gap, and the
  // 25th is closed; the 23rd cut at 13:00 ET is a gap before the 24th.
  const noel = { '2026-11-25': '2026-12-22', '2026-11-26': '2026-12-23', '2026-11-27': '2026-12-24', '2026-11-30': '2026-12-28' };
  const BN = BF.map(b => Object.assign({}, b, { _date: noel[b._date] }));
  assert.deepEqual(net(tout(frais({ HFQSessions: SC.HFQSessions }), g(BN)).Z), attendu(BN, [BN.findIndex(b => b._date === '2026-12-24')]), 'veille de Noël courte, 23/12 coupé');
  // RTH chart: 09:30 to 16:00 ET each day, nothing between sessions counts as a gap.
  const rth = bars.filter(b => b.m >= 930 && b.m < 1320).map(b => Object.assign({}, b, { m: b.m - 930 }));
  assert.deepEqual(zones(rth, defaut, { seance: 'rth' }), attendu(rth, []), 'graphe RTH');
}

// 5. Tick chart: holes come from TT (HFQLiveSeed.ticksJour for past days, subGap/subTrous live).
// Nothing drawn while they are read; a hole cuts the stretch it falls in.
{
  const s1 = R[0].bars.length, k = s1 + 400;
  let attente = [];
  const lent = { HFQLiveSeed: { ticksJour: ({ day }) => ({ then(f) { attente.push(() => f({ ok: true, complet: day !== JOURS[1], trous: day === JOURS[1] ? [[bars[k - 1].m + 0.5, bars[k].m]] : [] })); } }) } };
  const T = frais(lent), G = g(bars, { tf: '500t' });
  let C = T.calcul(G, defaut);
  assert.ok(C.attente && !C.pret, 'trous en lecture');
  const legende = [];
  T.dessine(Object.assign({}, G, { ctx: {}, texte: (x, y, s) => legende.push(s) }), defaut);
  assert.deepEqual(legende, ['masqué : lecture des trous en cours'], 'légende pendant la lecture');
  while (attente.length) { const a = attente; attente = []; a.forEach(f => f()); tout(T, G); }
  assert.deepEqual(net(tout(T, G).Z), attendu(bars, [k]), 'trou connu de TT');
  // Live session (the last bar's): subGap is a hole at its start; past sessions are not live.
  const vif = frais({ LIVE_ON: true, subGap: () => 5, subTrous: () => [] }), dernier = JOURS[R.length - 1];
  const sansDebut = bars.filter(b => b._date !== dernier || b.m >= 3);
  const k0 = sansDebut.findIndex(b => b._date === dernier);
  assert.deepEqual(net(tout(vif, g(sansDebut, { tf: '500t' })).Z), attendu(sansDebut, [k0]), 'trou du direct');
}

// 6. Drawing over the last 600 bars: fresh then tested part of each zone in its color, broken zones
// hidden when asked, axis labels only for running zones, nothing before the computation ends.
{
  const rects = [], fills = [];
  const ctx = { save() {}, restore() {}, beginPath() { rects.length = 0; }, rect(x, y, w, h) { rects.push([x, y, w, h]); },
    fill() { fills.push({ style: this.fillStyle, alpha: this.globalAlpha, n: rects.length }); } };
  const etiq = [], G = g(bars, { ctx, premiere: N - 600, derniere: N - 1, etiquette: (p, o) => etiq.push([p, o.texte]) });
  const T = frais();
  tout(T, G);
  T.dessine(G, avec({ axe: true }));
  const S = T.calcul(G, defaut), vues = S.Z.filter(z => z.a <= N - 1 && (z.f < 0 || z.f >= N - 600));
  assert.ok(fills.length && fills.every(f => [defaut.demandeC, defaut.offreC].includes(f.style) && [defaut.op, defaut.opTeste].includes(f.alpha)), 'couleurs et opacités');
  const parts = vues.reduce((s, z) => s + (z.t !== z.a ? 1 : 0) + (z.t >= 0 && z.t !== z.f ? 1 : 0), 0);
  assert.ok(fills.reduce((s, f) => s + f.n, 0) <= parts && fills.reduce((s, f) => s + f.n, 0) >= vues.length, 'une ou deux parties par zone visible');
  assert.equal(etiq.length, vues.filter(z => z.f < 0).length, 'étiquettes d\'axe des zones en jeu');
  fills.length = 0;
  T.dessine(G, avec({ cassees: false }));
  assert.equal(fills.reduce((s, f) => s + f.n, 0) <= vues.filter(z => z.f < 0).length * 2, true, 'zones cassées masquées');
  fills.length = 0;
  frais().dessine(G, defaut);
  assert.equal(fills.length, 0, 'rien avant la fin du calcul');
}

// 8. Detection timeframe: on a 2H chart with the minute sessions of the page (RAW_SESS), zones are found on
// 45-minute bars, the same as on a 45-minute chart, and drawn from the 2H candle holding their base. The
// live session growing minute by minute gives the same zones as a fresh compute.
{
  const SESS = R.map((s, k) => ({ date: JOURS[k], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const k = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== k) out.push({ _date: s.date, m: k, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const H2 = agr(SESS, 120), M45 = agr(SESS, 45);
  const vue = net(tout(frais(), g(M45, { tf: 45 }), avec({ unite: 0 })).Z);
  assert.ok(vue.length > 0, 'des zones en 45 min');
  const T = frais({ RAW_SESS: SESS }), G2 = g(H2, { tf: 120 });
  assert.deepEqual(net(tout(T, G2).Z), vue, 'graphe 2H : zones de 45 min');
  assert.equal(tout(frais({ RAW_SESS: SESS }), G2, avec({ unite: 0 })).Z.length, net(tout(frais(), G2, avec({ unite: 0 })).Z).length, 'unité « Graphe » : bougies du graphe');
  assert.deepEqual(net(tout(frais({ RAW_SESS: SESS }), g(M45, { tf: 30 }), avec({ unite: 45 })).Z), net(tout(frais(), g(M45, { tf: 30 })).Z), 'unité plus grande que le graphe : bougies du graphe');
  // Drawing: each zone starts at the 2H candle holding its first base bar.
  const fills = [], ctx = { save() {}, restore() {}, beginPath() {}, rect(x, y, w, h) { fills.push(x); }, fill() {} };
  T.dessine(g(H2, { tf: 120, ctx }), avec({ cassees: true }));
  const deb = vue.map(z => H2.findLastIndex(b => b._date < M45[z.a]._date || (b._date === M45[z.a]._date && b.m <= M45[z.a].m)));
  assert.ok(deb.every(i => fills.includes(i)), 'zones posées sur la bougie 2H de leur base');
  // Live: the last session grows minute by minute, the chart's last 2H candle with it.
  const V = SESS.map((s, k) => k < SESS.length - 1 ? s : { date: s.date, bars: s.bars.slice(0, 600) });
  const L = frais({ RAW_SESS: V });
  for (let m = 600; m < SESS.at(-1).bars.length; m += 7) {
    V.at(-1).bars = SESS.at(-1).bars.slice(0, m);
    L.calcul(g(agr(V, 120), { tf: 120 }), defaut);
  }
  V.at(-1).bars = SESS.at(-1).bars;
  assert.deepEqual(net(tout(L, G2).Z), vue, 'séance du direct minute par minute');
}

// 9. Automatic timeframe: about 3/8 of the chart's, the nearest usual one (45 min on 2H, 20 on 1H, 90 on 4H,
// none below a 5-minute chart); several timeframes: the automatic one, two steps finer, and the chart.
{
  const { uniteAuto, unites } = E.outils;
  assert.deepEqual([240, 120, 60, 30, 15, 5, 1].map(uniteAuto), [90, 45, 20, 10, 5, 0, 0], 'unité auto');
  assert.deepEqual(Array.from(unites({ tf: 120 }, { unite: 'multi' })), [20, 45, 0], 'plusieurs unités en 2H');
  assert.deepEqual(Array.from(unites({ tf: 5 }, { unite: 'multi' })), [0], 'plusieurs unités sous 5 min : le graphe');
  assert.deepEqual(Array.from(unites({ tf: '1000t' }, { unite: 'auto' })), [0], 'ticks : le graphe');
  const SESS = R.map((s, k) => ({ date: JOURS[k], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const k = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== k) out.push({ _date: s.date, m: k, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const seul = U => net(tout(frais(), g(agr(SESS, U), { tf: U }), avec({ unite: 0 })).Z);
  assert.deepEqual(net(tout(frais({ RAW_SESS: SESS }), g(agr(SESS, 60), { tf: 60 })).Z), seul(20), 'graphe 1H : 20 min');
  const T = frais({ RAW_SESS: SESS }), G2 = g(agr(SESS, 120), { tf: 120 }), P = tout(T, G2, avec({ unite: 'multi' }));
  assert.deepEqual(Array.from(P.etats, e => e.U), [20, 45, 0], 'trois unités');
  assert.deepEqual(Array.from(P.etats, e => net(e.Z)), [seul(20), seul(45), seul(120)], 'chaque unité comme seule');
  const textes = [], ctx = { save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} };
  T.dessine(g(agr(SESS, 120), { tf: 120, ctx, y: v => -v * 20, texte: (x, y, t) => textes.push(t) }), avec({ unite: 'multi' }));
  assert.ok(['20m', '45m', '2h'].every(u => textes.some(t => t.endsWith(' ' + u))), 'unité dans l\'étiquette');
}

// 11. Contract roll (TT does not join contracts: price jumps by the spread between them). A zone still in
// play when the contract changes carries on, its bounds shifted by the spread TT measured (HFQRoulement),
// at its birth price before; without a measured spread, zones stop at the bar before, like on a gap. No
// base, departure, average range or swing is read across the switch; a bar holding both contracts is
// neutral. Brute force: the zones of one continuous contract (prices before the shift), cut into
// stretches at each roll for detection, lives running across.
const ROULE = (liste, extra = {}) => frais(Object.assign({ HFQRoulement: { liste: () => liste.slice() } }, extra));
const netR = Z => Array.from(Z, z => Object.assign(net([z])[0], { e: z.e, R: Array.from(z.R || [], p => [p[0], p[1]]) }));
// Prices of B shifted from each roll's bar i on by its spread (or by `saut` when it is not measured).
const decale = (B, rolls) => B.map((b, i) => { const e = rolls.reduce((s, x) => s + (i >= x.i ? (x.e ?? x.saut) : 0), 0);
  return e ? Object.assign({}, b, { o: b.o + e, h: b.h + e, l: b.l + e, c: b.c + e }) : b; });
// rolls: [{i first bar of the new contract, e spread, mixte: bar i - 1 holds both contracts}].
function attenduRoul(B, rolls, r = defaut) {
  const C = B.slice(0, -1), mix = new Set(rolls.filter(x => x.mixte).map(x => x.i - 1));
  const keep = C.map((b, i) => i).filter(i => !mix.has(i)), bornes = [0, ...rolls.map(x => x.i), Infinity], Z = [];
  for (let s = 0; s + 1 < bornes.length; s++) {
    // Zones born on a later contract: bounds at that contract's prices.
    const o = keep.slice(keep.indexOf(bornes[s])), at = j => j < 0 ? -1 : o[j], b0 = rolls.reduce((t, x) => t + (x.i <= bornes[s] ? x.e : 0), 0);
    for (const z of ref(o.map(i => C[i]), r, 0, false)) {
      const y = Object.assign({}, z, { a: at(z.a), d: at(z.d), k: at(z.k), t: at(z.t), f: at(z.f), hi: z.hi + b0, lo: z.lo + b0 });
      if (y.k >= bornes[s + 1]) continue;
      let e = 0; const R = [];
      for (const x of rolls) if (x.i > bornes[s] && (y.f < 0 || y.f >= x.i)) { e += x.e; R.push([x.i, e]); }
      Z.push(Object.assign(y, { e, R }));
    }
  }
  return Z;
}
// Roll entry as the hub gives it: session date and minutes ET (18:00 ET the day before = -360).
const entree = (B, i, e, vers = 'ESH7') => ({ jour: B[i]._date, seance: B[i]._date, min_et: -360 + B[i].m, de: 'ESZ6', vers, ecart: e, minutes: e === null ? null : 1200 });
{
  // Two measured rolls: at a session open crossed by a zone, then halfway through the rest of the
  // longest life among zones crossing it, so that one zone is shifted twice whatever the archive holds.
  const Z0 = zones(bars), fin = z => z.f < 0 ? N - 2 : z.f, s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const s0 = [s1, s2, s2 + R[2].bars.length].find(s => Z0.some(z => z.k < s - 1 && fin(z) > s + 4));
  assert.ok(s0, 'une zone en jeu à travers une ouverture de séance');
  const i2 = Math.floor((s0 + Math.max(...Z0.filter(z => z.k < s0 - 1).map(fin))) / 2);
  const rolls = [{ i: s0, e: 65.25 }, { i: i2, e: -60.75 }];
  const B = decale(bars, rolls), liste = rolls.map(x => entree(B, x.i, x.e));
  const Z = netR(tout(ROULE(liste), g(B)).Z);
  assert.deepEqual(Z, attenduRoul(bars, rolls), 'deux roulements mesurés');
  assert.ok(Z.some(z => z.R.length === 2 && z.e === 4.5), 'zone décalée deux fois, écarts cumulés');
  assert.ok(!Z.some(z => [z.d, z.k].some(i => i === s0 || i === i2)), 'la bougie de bascule ne crée pas de zone');
  // Without roll data, the jump is read as a market move: other zones.
  const sans = net(tout(frais(), g(B)).Z);
  assert.notDeepEqual(sans, net(Z), 'sans roulement, le saut change les zones');
  for (const extra of [{}, { HFQRoulement: { liste() { throw new Error('x'); } } }, { HFQRoulement: {} }])
    assert.deepEqual(net(tout(frais(extra), g(B)).Z), sans, 'pas de roulement lisible : l\'étude d\'avant');
  assert.deepEqual(net(tout(ROULE(rolls.map(x => entree(B, x.i, x.e, 'NQH7'))), g(B)).Z), sans, 'roulement d\'une autre racine ignoré');
  // Tick chart (no bar duration): same zones, the roll falls on the bar starting at its minute.
  assert.deepEqual(netR(tout(ROULE(liste), g(B, { tf: '500t' })).Z), attenduRoul(bars, rolls), 'graphe en ticks');
  // Spread not measured: zones in play stop at the bar before, nothing read across, like a gap.
  const nul = [{ i: s0, e: null, saut: 65.25 }], Bn = decale(bars, nul);
  const Zn = net(tout(ROULE(nul.map(x => entree(Bn, x.i, null))), g(Bn)).Z);
  assert.deepEqual(Zn, attendu(Bn, [s0]), 'écart non mesuré : arrêt à la bascule');
  assert.ok(Zn.some(z => z.u && z.f === s0 - 1), 'zones arrêtées à la barre d\'avant');
  // Bar by bar across the second roll, the live bar flat then whole; history inserted in the middle;
  // the roll list arriving after a first computation: all equal to a fresh compute.
  const T = ROULE(liste), K = Math.min(N - 600, i2 - 100), P = B.slice(0, K);
  tout(T, g(P));
  for (let k = K; k < N; k++) {
    P.push(Object.assign({}, B[k], { h: B[k].o, l: B[k].o, c: B[k].o }));
    tout(T, g(P));
    P[k] = B[k];
    tout(T, g(P));
  }
  assert.deepEqual(netR(tout(T, g(P)).Z), attenduRoul(bars, rolls), 'roulement barre par barre');
  const U = ROULE(liste);
  tout(U, g(B.filter(b => b._date !== B[s0]._date)));
  assert.deepEqual(netR(tout(U, g(B)).Z), attenduRoul(bars, rolls), 'historique inséré au milieu');
  const L = [], V = ROULE(L);
  tout(V, g(B));
  L.push(...liste);
  assert.deepEqual(netR(tout(V, g(B)).Z), attenduRoul(bars, rolls), 'liste des roulements arrivée après le calcul');
  // Drawing: a zone crossing a roll in two pieces, birth price up to the roll bar, shifted from it on,
  // cut at the left edge of that bar where TT draws its line (x: i => i, so half a bar before i).
  const rects = [], ctx = { save() {}, restore() {}, beginPath() {}, rect(x, y, w, h) { rects.push([x, y, w, h]); }, fill() {} };
  const etiq = [], G = g(B, { ctx, y: v => -v, etiquette: (p, o) => etiq.push(p) });
  T.dessine(G, avec({ axe: true }));
  const z = Z.find(y => y.R.length && (y.f < 0 || y.f > y.R[0][0] + 1));
  assert.ok(z, 'une zone décalée qui dure après la bascule');
  const i1 = z.R[0][0] - 0.5, z1 = z.hi + z.R[0][1];
  assert.ok(rects.some(q => q[1] === -z.hi && q[0] + q[2] === i1) && rects.some(q => q[1] === -z1 && q[0] === i1), 'deux morceaux, de part et d\'autre de la bascule');
  assert.ok(!rects.some(q => (q[1] === -z1 || q[1] === -z.hi) && q[0] < i1 && q[0] + q[2] > i1), 'aucun morceau à travers la bascule');
  const enJeu = Z.filter(y => y.f < 0);
  assert.deepEqual(etiq.slice().sort(), enJeu.map(y => (y.dem ? y.hi : y.lo) + y.e).sort(), 'étiquettes d\'axe au prix décalé');
}

// 12. Contract roll on the detection timeframe: minutes of the page shifted from minute M of a session
// (60 for NQ on 2026-12-16, 19:00 ET), a 2H chart searched on 20 and 45 minutes. The 45-minute bar and
// the 2H candle holding minute M hold both contracts: neutral, the new contract starts on the next one.
// M is the first one inside both bars where a 45-minute zone is in play and lasts past the next 2H candle.
{
  const E = 281.25;
  const SESSu = R.map((s, k) => ({ date: JOURS[k], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const k = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== k) out.push({ _date: s.date, m: k, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const pos = (B, U, d, M) => { const i = B.findIndex(b => b._date === d && b.m >= M); return { i, e: E, mixte: B[i - 1]._date === d && B[i - 1].m + U > M }; };
  const B45 = agr(SESSu, 45), Z0 = net(tout(frais(), g(B45, { tf: 45 })).Z);
  let d2, M;
  for (const d of JOURS.slice(1)) for (let m = 5; m < 1380 && !d2; m += 5) {
    const i = m % 45 && m % 120 ? pos(B45, 45, d, m).i : -1, t2 = Math.ceil(m / 120) * 120;
    if (i > 0 && Z0.some(z => z.k < i - 1 && (z.f < 0 || B45[z.f]._date > d || B45[z.f].m >= t2 + 120))) { d2 = d; M = m; }
  }
  assert.ok(d2, 'une zone de 45 min en jeu à un point de bascule');
  const SESS = SESSu.map(s => ({ date: s.date, bars: s.bars.map(b => s.date > d2 || (s.date === d2 && b.m >= M) ? { m: b.m, o: b.o + E, h: b.h + E, l: b.l + E, c: b.c + E } : b) }));
  const liste = [{ jour: d2, seance: d2, min_et: -360 + M, de: 'ESZ6', vers: 'ESH7', ecart: E, minutes: 1199 }];
  const voulu = U => { const Bu = agr(SESSu, U), x = pos(Bu, U, d2, M); return { x, Z: attenduRoul(Bu, [x]) }; };
  const [v20, v45, v120] = [20, 45, 120].map(voulu);
  assert.ok(v45.x.mixte && v120.x.mixte, 'bascule dans une barre en 45 min et 2H');
  const H2 = agr(SESS, 120), G2 = g(H2, { tf: 120 }), M45k = i => B45[i];
  const T = ROULE(liste, { RAW_SESS: SESS });
  const Z45 = netR(tout(T, G2).Z);
  assert.deepEqual(Z45, v45.Z, 'unité auto 45 min : barre mixte neutre');
  assert.deepEqual(netR(tout(ROULE(liste), g(agr(SESS, 45), { tf: 45 })).Z), v45.Z, 'graphe 45 min, même roulement');
  const P = tout(ROULE(liste, { RAW_SESS: SESS }), G2, avec({ unite: 'multi' }));
  assert.deepEqual(Array.from(P.etats, e => netR(e.Z)), [v20.Z, v45.Z, v120.Z], 'plusieurs unités : chaque unité avec son roulement');
  assert.deepEqual(netR(tout(ROULE(liste, { RAW_SESS: SESS }), G2, avec({ unite: 0 })).Z), v120.Z, 'unité « Graphe » : bougie 2H mixte neutre');
  // Drawn on the 2H chart: the shift starts on the first 2H candle of the new contract, TT's line.
  const rects = [], ctx = { save() {}, restore() {}, beginPath() {}, rect(x, y, w, h) { rects.push([x, y, w, h]); }, fill() {} };
  T.dessine(g(H2, { tf: 120, ctx, y: v => -v }), defaut);
  const trait = H2.findIndex(b => b._date === d2 && b.m >= M), z = Z45.find(y => y.R.length === 1 && (y.f < 0 || H2.findLastIndex(b => b._date < M45k(y.f)._date || (b._date === M45k(y.f)._date && b.m <= M45k(y.f).m)) > trait));
  assert.equal(H2[trait].m, Math.ceil(M / 120) * 120, 'trait de TT sur la bougie 2H suivante');
  assert.ok(rects.some(q => q[1] === -(z.hi + E) && q[0] === trait - 0.5) && rects.some(q => q[1] === -z.hi && q[0] + q[2] === trait - 0.5), 'zone de 45 min coupée au trait de TT');
}

// 13. Contract roll, cases the blocks above leave out: the hub's list as it really comes (an unmeasured
// roll older than the chart, oldest first or not, a contract symbol on the chart), two rolls on one bar
// that cancel out, a roll inside a bar on a tick chart and on a minute chart, an RTH chart crossing a
// roll set at 18:00 ET the evening before, a roll at a session open on the detection timeframe (the
// real NQ and ES case of 2026-12-10), order blocks without a measured spread.
{
  const Z0 = zones(bars), fin = z => z.f < 0 ? N - 2 : z.f, s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const s0 = [s1, s2, s2 + R[2].bars.length].find(s => Z0.some(z => z.k < s - 1 && fin(z) > s + 4));
  assert.ok(s0, 'une zone en jeu à travers une ouverture de séance (13)');
  const E1 = 65.25, rolls = [{ i: s0, e: E1 }], B = decale(bars, rolls), voulu = attenduRoul(bars, rolls);
  // Real list shape: the 2026-09-10 roll had no measured spread and lies before the first bar.
  const vieux = { jour: '2026-09-10', seance: '2026-09-10', min_et: -360, de: 'ESU6', vers: 'ESZ6', ecart: null, minutes: null };
  const liste = [vieux, entree(B, s0, E1)];
  assert.deepEqual(netR(tout(ROULE(liste), g(B)).Z), voulu, 'liste du hub : roulement sans écart avant la première barre sans effet');
  assert.deepEqual(netR(tout(ROULE(liste.slice().reverse()), g(B)).Z), voulu, 'liste dans le désordre');
  assert.deepEqual(netR(tout(ROULE(liste), g(B, { sym: 'ESH7' })).Z), voulu, 'graphe sur un nom de contrat');
  assert.deepEqual(net(tout(ROULE([]), g(bars)).Z), zones(bars), 'liste vide : l\'étude d\'avant');
  // Two rolls on the same bar summing to zero: no step, no shift, detection still cut there.
  const nulle = [entree(bars, s0, 10.25), entree(bars, s0, -10.25)];
  const Zz = tout(ROULE(nulle), g(bars)).Z;
  assert.deepEqual(net(Zz), net(attenduRoul(bars, [{ i: s0, e: 0 }])), 'somme nulle : détection coupée');
  assert.ok(Zz.every(z => !z.e && !(z.R && z.R.length)), 'somme nulle : pas de palier');
  // Roll inside a bar (half a minute after its start): that bar holds both contracts and is neutral,
  // the new contract starts on the next one. Minute chart and tick chart (bar end = next bar start).
  const y = Z0.find(z => fin(z) - z.k > 40 && bars[z.k + 20]._date === bars[z.k + 19]._date);
  assert.ok(y, 'une zone longue pour une bascule au milieu');
  // The mixed bar opens on the old contract and closes on the new one, its high on the new one too.
  const im = y.k + 20, rm = [{ i: im, e: E1, mixte: true }], Bm = decale(bars, rm).map((b, i) => i !== im - 1 ? b : Object.assign({}, b, { h: b.h + E1, c: b.c + E1 }));
  const lm = [Object.assign(entree(Bm, im - 1, E1), { min_et: -360 + Bm[im - 1].m + 0.5 })];
  for (const tf of [1, '500t']) assert.deepEqual(netR(tout(ROULE(lm), g(Bm, { tf })).Z), attenduRoul(bars, rm), 'bascule dans une barre, tf ' + tf);
  // RTH chart: the roll at 18:00 ET the evening before falls on the first RTH bar of that session.
  const rth = bars.filter(b => b.m >= 930 && b.m < 1320).map(b => Object.assign({}, b, { m: b.m - 930 }));
  const Zr0 = zones(rth, defaut, { seance: 'rth' }), finR = z => z.f < 0 ? rth.length - 2 : z.f;
  const ir = JOURS.slice(1).map(d => rth.findIndex(b => b._date === d)).find(i => i > 0 && Zr0.some(z => z.k < i - 1 && finR(z) > i + 4));
  assert.ok(ir, 'une zone RTH en jeu à travers une ouverture');
  const rr = [{ i: ir, e: E1 }], Br = decale(rth, rr), lr = [Object.assign(entree(Br, ir, E1), { min_et: -360 })];
  const Zr = netR(tout(ROULE(lr), g(Br, { seance: 'rth' })).Z);
  assert.deepEqual(Zr, attenduRoul(rth, rr), 'graphe RTH : décalage à la première barre de la séance');
  assert.ok(Zr.some(z => z.R.length === 1 && z.R[0][0] === ir), 'graphe RTH : zone décalée');
  // Detection timeframe, roll at the session open (18:00 ET, min_et -360, as the hub gives NQ and ES on
  // 2026-12-10), the user's 1H chart searched on 20 minutes: no mixed bar, zones shifted from the first
  // 20-minute bar, step on the first 1H candle of the session.
  const SESSu = R.map((s, k) => ({ date: JOURS[k], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const k = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== k) out.push({ _date: s.date, m: k, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const B20 = agr(SESSu, 20), Z20 = net(tout(frais(), g(B20, { tf: 20 })).Z), fin20 = z => z.f < 0 ? B20.length - 2 : z.f;
  const d0 = JOURS.slice(1).find(d => { const i = B20.findIndex(b => b._date === d); return Z20.some(z => z.k < i - 1 && fin20(z) > i + 4); });
  assert.ok(d0, 'une zone de 20 min en jeu à travers une ouverture');
  const SESS = SESSu.map(s => s.date < d0 ? s : { date: s.date, bars: s.bars.map(b => ({ m: b.m, o: b.o + E1, h: b.h + E1, l: b.l + E1, c: b.c + E1 })) });
  const l0 = [vieux, { jour: d0, seance: d0, min_et: -360, de: 'ESZ6', vers: 'ESH7', ecart: E1, minutes: 1400 }];
  const i20 = B20.findIndex(b => b._date === d0), H1 = agr(SESS, 60), T2 = ROULE(l0, { RAW_SESS: SESS, SESSION_START_MIN: -360 });
  const Zu = netR(tout(T2, g(H1, { tf: 60 })).Z);
  assert.deepEqual(Zu, attenduRoul(B20, [{ i: i20, e: E1 }]), 'unité auto 20 min, roulement à l\'ouverture');
  const rects = [], ctx = { save() {}, restore() {}, beginPath() {}, rect(x, y, w, h) { rects.push([x, y, w, h]); }, fill() {} };
  T2.dessine(g(H1, { tf: 60, ctx, y: v => -v }), defaut);
  const trait = H1.findIndex(b => b._date === d0), zx = Zu.find(z => z.R.length === 1);
  assert.ok(zx && rects.some(q => q[1] === -zx.hi && q[0] + q[2] === trait - 0.5) && rects.some(q => q[1] === -(zx.hi + E1) && q[0] === trait - 0.5), 'palier sur la première bougie 1H de la séance');
  // Order blocks, spread not measured: blocks in play stop at the bar before, swings start again.
  const ob = avec({ methode: 'lux' }), Zo = net(tout(frais(), g(bars), ob).Z);
  const yo = Zo.find(z => fin(z) - z.k > 20), io = yo.k + 10, ro = [{ i: io, e: null, saut: E1 }], Bo = decale(bars, ro);
  const Zon = net(tout(ROULE([entree(Bo, io, null)]), g(Bo), ob).Z);
  assert.ok(Zon.some(z => z.k < io && z.f === io - 1 && z.u), 'blocs d\'ordres arrêtés à la barre d\'avant');
  assert.deepEqual(Zon.filter(z => z.k < io), Zo.filter(z => z.k < io).map(z => z.f >= 0 && z.f < io ? z : Object.assign({}, z, { f: io - 1, u: true, t: z.t >= 0 && z.t < io ? z.t : -1 })), 'blocs d\'ordres sans écart : rien lu après la bascule');
  assert.ok(!Zon.some(z => z.k >= io && z.a < io), 'aucun bloc à travers la bascule sans écart');
  // Order blocks, measured spread: a swing high of the old contract still unbroken at the roll is not
  // carried over (the shifted closes would break it at once and make a block out of the old contract).
  let sh = null, os = 0, ip = -1;
  for (let i = 10; i < N - 1 && ip < 0; i++) {
    const p = bars[i - 10], s = bars.slice(i - 9, i + 1);
    if (s.every(q => q.h < p.h) && os !== 1) { os = 1; sh = { p: p.h, x: false }; }
    else if (s.every(q => q.l > p.l) && os !== -1) os = -1;
    if (sh && !sh.x && bars[i].c > sh.p) sh.x = true;
    if (i > 2000 && sh && !sh.x && bars[i + 1]._date === bars[i]._date) ip = i + 1;
  }
  assert.ok(ip > 0, 'un sommet de swing en attente');
  const Bp = decale(bars, [{ i: ip, e: E1 }]), Zp = net(tout(ROULE([entree(Bp, ip, E1)]), g(Bp), ob).Z);
  assert.ok(!Zp.some(z => z.k >= ip && z.a < ip), 'blocs d\'ordres : swings de l\'ancien contrat oubliés au roulement');
}

// 10. Order blocks (LuxAlgo's Order Blocks & Breaker Blocks rules, no breakers): a swing high is bar
// i - L above the L bars after it (lows mirrored), highs and lows alternating; on the first close above
// the last swing high, the block is the bar with the lowest low between the swing and the break bar
// (earliest on ties), its whole range; ended when a body goes beyond its far edge.
{
  // coupes: contract rolls, where swings start again (blocks in play carry on).
  const obRef = (B, L, coupes = []) => {
    const Z = []; let sh = null, sl = null, os = 0, seg = 0;
    const bloc = (s, i, up) => { let k = s + 1 < i ? i - 1 : s;
      for (let j = k; j > s; j--) if (up ? B[j].l <= B[k].l : B[j].h >= B[k].h) k = j;
      Z.push({ a: k, d: k, k: i, hi: B[k].h, lo: B[k].l, dem: up, typ: 'OB', t: -1, f: -1, u: false }); };
    for (let i = 0; i < B.length - 1; i++) {
      const b = B[i];
      if (coupes.includes(i)) { sh = sl = null; os = 0; seg = i; }
      for (const z of Z) if (z.f < 0 && z.k < i) {
        if (z.dem ? Math.min(b.o, b.c) < z.lo : Math.max(b.o, b.c) > z.hi) { z.f = i; continue; }
        if (z.t < 0 && (z.dem ? b.l <= z.hi : b.h >= z.lo)) z.t = i;
      }
      if (i - L >= seg) { const p = B[i - L], s = B.slice(i - L + 1, i + 1);
        if (s.every(q => q.h < p.h) && os !== 1) { os = 1; sh = { i: i - L, p: p.h, x: false }; }
        else if (s.every(q => q.l > p.l) && os !== -1) { os = -1; sl = { i: i - L, p: p.l, x: false }; } }
      if (sh && !sh.x && b.c > sh.p) { sh.x = true; bloc(sh.i, i, true); }
      if (sl && !sl.x && b.c < sl.p) { sl.x = true; bloc(sl.i, i, false); }
    }
    return Z;
  };
  for (const L of [10, 4]) {
    const Z = zones(bars, avec({ methode: 'lux', swing: L }));
    assert.deepEqual(Z, obRef(bars, L), 'blocs d\'ordres, swing ' + L);
    assert.ok(Z.some(z => z.dem) && Z.some(z => !z.dem) && Z.some(z => z.f >= 0), 'blocs haussiers, baissiers, invalidés');
  }
  // Same incremental reading as base + departure: bar by bar equals one pass.
  const T = frais(), K = N - 400, B = bars.slice(0, K);
  tout(T, g(B), avec({ methode: 'lux' }));
  for (let k = K; k < N; k++) { B.push(bars[k]); T.calcul(g(B), avec({ methode: 'lux' })); }
  assert.deepEqual(net(tout(T, g(B), avec({ methode: 'lux' })).Z), obRef(bars, 10), 'blocs d\'ordres barre par barre');
  // Contract roll: blocks in play shifted by the spread, swings start again on the new contract.
  const y = obRef(bars, 10).find(z => (z.f < 0 ? N - 2 : z.f) - z.k > 20);
  const i1 = y.k + 10, rolls = [{ i: i1, e: 65.25 }], liste = [entree(bars, i1, 65.25)];
  const Zr = netR(tout(ROULE(liste), g(decale(bars, rolls)), avec({ methode: 'lux' })).Z);
  const voulu = obRef(bars, 10, [i1]).map(z => Object.assign(z, z.k < i1 && (z.f < 0 || z.f >= i1) ? { e: 65.25, R: [[i1, 65.25]] } : { e: 0, R: [] },
    z.k >= i1 ? { hi: z.hi + 65.25, lo: z.lo + 65.25 } : {}));
  assert.deepEqual(Zr, voulu, 'blocs d\'ordres au roulement');
  assert.ok(Zr.some(z => z.R.length), 'bloc décalé');
}

// 7. Cost: cold pass over six times the archive, never three frames over 8 ms in a row, then warm
// frames on a live tick, with contract rolls.
{
  const B = Array.from({ length: 6 }, () => bars).flat().map((b, i) => Object.assign({}, b, { _date: '2026-11-05', m: i }));
  const ctx = { save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} };
  // Four rolls on the way, measured or not, so their reading counts in the cost.
  const T = ROULE([5000, 12000, 20000, 33000].map((m, k) => ({ seance: '2026-11-05', min_et: m - 360, de: 'ESZ6', vers: 'ESH7', ecart: k === 2 ? null : 10.25 }))), G = g(B, { ctx, premiere: B.length - 300, derniere: B.length - 1 });
  let suite = 0, pire = 0, images = 0;
  for (; images < 1e4; images++) {
    const t = performance.now(); T.dessine(G, defaut); const d = performance.now() - t;
    pire = Math.max(pire, d); suite = d > 8 ? suite + 1 : 0;
    assert.ok(suite < 3, 'trois images de suite au-dessus de 8 ms');
    if (T.calcul(G, defaut).pret) break;
  }
  const t = performance.now();
  for (let k = 0; k < 50; k++) { B[B.length - 1] = Object.assign({}, B.at(-1), { c: B.at(-1).c + (k % 3) * 0.25 }); T.dessine(G, defaut); }
  const chaud = (performance.now() - t) / 50;
  assert.ok(chaud < 1, 'image chaude ' + chaud.toFixed(3) + ' ms');
  console.log('OK | froid', images + 1, 'images sur', B.length, 'barres, pire', pire.toFixed(1), 'ms, chaud', chaud.toFixed(3), 'ms');
}

// 14. Live on the roll: the bar in progress is the first one of the new contract (the evening of the
// roll, here on a minute chart; the same happens on the detection timeframe and on 1H to 4H charts).
// Zones still in play are drawn over it at their shifted price, not at the old contract's 65 points
// away, and without a measured spread they are not drawn over it at all (before 2026-12-23 the shift
// only came once that bar was closed).
{
  const Z0 = zones(bars), fin = z => z.f < 0 ? N - 2 : z.f, s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const s0 = [s1, s2, s2 + R[2].bars.length].find(s => Z0.some(z => z.k < s - 1 && fin(z) > s + 4));
  assert.ok(s0, 'une zone en jeu à travers une ouverture de séance (14)');
  const E1 = 65.25, over = (Q, x) => Q.filter(q => q[0] <= x && q[0] + q[2] > x).map(q => -q[1]);
  const dessin = (T, G, r = defaut) => { const Q = [], ctx = { save() {}, restore() {}, beginPath() {}, rect(x, y, w, h) { Q.push([x, y, w, h]); }, fill() {} };
    tout(T, G, r); T.dessine(Object.assign(G, { ctx, y: v => -v }), r); return Q; };
  // Minute chart: bars up to s0, the live one being the first bar of the new contract.
  const B = decale(bars, [{ i: s0, e: E1 }]).slice(0, s0 + 1), T = ROULE([entree(B, s0, E1)]);
  const Q = dessin(T, g(B)), enJeu = T.calcul(g(B), defaut).Z.filter(z => z.f < 0 && z.k < s0);
  assert.ok(enJeu.length, 'des zones en jeu au début du nouveau contrat');
  const vus = over(Q, s0);
  const faux = enJeu.filter(z => vus.includes(z.hi) || !vus.includes(z.hi + E1));
  const Bn = decale(bars, [{ i: s0, e: null, saut: E1 }]).slice(0, s0 + 1), Tn = ROULE([entree(Bn, s0, null)]);
  const vn = over(dessin(Tn, g(Bn)), s0), restees = enJeu.filter(z => vn.includes(z.hi));
  assert.deepEqual({ decalees: enJeu.length - faux.length, ancien_prix: faux.length, sans_ecart_dessinees: restees.length }, { decalees: enJeu.length, ancien_prix: 0, sans_ecart_dessinees: 0 },
    'barre en cours du nouveau contrat : zones en jeu au prix décalé, aucune sans écart mesuré');
}

// 15. Contract roll on charts whose bars are not minutes. Renko or range: the price jump lays bricks all
// at the time of the first tick of the new contract; they are neutral (none tests, breaks or builds a
// zone) but the last one, which goes on with the trades after it. 2-second chart: minutes summed by steps of
// 2/60 are a hair off the whole minute (11.999999999999968 for 12); the roll still falls on its bar.
{
  const Z0 = zones(bars), fin = z => z.f < 0 ? N - 2 : z.f, s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const s0 = [s1, s2, s2 + R[2].bars.length].find(s => Z0.some(z => z.k < s - 1 && fin(z) > s + 4));
  assert.ok(s0, 'une zone en jeu à travers une ouverture de séance (15)');
  const E1 = 65.25, rolls = [{ i: s0, e: E1 }], B = decale(bars, rolls), k = 12, c0 = bars[s0 - 1].c;
  // k bricks of 5.25 points up from the old close at the time of bar s0, then bar s0 itself at that time:
  // the last brick of the jump, carried on by the trades after it (TT's renko), read.
  const br = Array.from({ length: k }, (_, j) => ({ _date: B[s0]._date, m: B[s0].m, o: c0 + 5.25 * j, h: c0 + 5.25 * (j + 1), l: c0 + 5.25 * j, c: c0 + 5.25 * (j + 1) }));
  const Bk = [...B.slice(0, s0), ...br, ...B.slice(s0)];
  const sh = i => i < s0 ? i : i + k, shf = i => i < 0 ? -1 : sh(i);
  const voulu = attenduRoul(bars, rolls).map(z => Object.assign({}, z, { a: sh(z.a), d: sh(z.d), k: sh(z.k), t: shf(z.t), f: shf(z.f), R: z.R.map(p => [p[0] === s0 ? s0 : sh(p[0]), p[1]]) }));
  const Zk = netR(tout(ROULE([entree(B, s0, E1)]), g(Bk, { tf: '4rk' })).Z);
  assert.ok(Zk.some(z => z.R.length === 1 && z.R[0][0] === s0 && (z.f < 0 || z.f > s0 + k)), 'renko : une zone décalée qui dure après le saut');
  assert.deepEqual(Zk, voulu, 'renko : briques du saut neutres');
  // A single brick at that time is read as usual (minute chart already covered above): same as block 11.
  assert.deepEqual(netR(tout(ROULE([entree(B, s0, E1)]), g(B, { tf: '4rk' })).Z), attenduRoul(bars, rolls), 'renko sans saut de briques');
  // 2-second chart over the first session: bar j at 2j seconds, minutes summed (noisy) or exact.
  const S0 = bars.slice(0, R[0].bars.length);
  let acc = 0; const Bn = S0.map((b, j) => { if (j) acc += 2 / 60; return Object.assign({}, b, { m: acc }); });
  const Z2 = zones(Bn, defaut, { tf: '2s' }), fin2 = z => z.f < 0 ? Bn.length - 2 : z.f;
  const i2 = Bn.findIndex((b, j) => j && !(j % 30) && -360 + b.m !== -360 + 2 * j / 60 && Z2.some(z => z.k < j - 1 && fin2(z) > j + 4));
  assert.ok(i2 > 0, 'une minute faussée par la somme, une zone en jeu');
  const r2 = [{ i: i2, e: E1 }], B2 = decale(Bn, r2), l2 = [{ jour: B2[i2]._date, seance: B2[i2]._date, min_et: -360 + 2 * i2 / 60, de: 'ESZ6', vers: 'ESH7', ecart: E1, minutes: 1200 }];
  assert.deepEqual(netR(tout(ROULE(l2), g(B2, { tf: '2s' })).Z), attenduRoul(Bn, r2), 'graphe 2s : bascule à sa barre malgré l\'arrondi');
}

// 16. Second reading of the roll (2026-12-23). Live on the detection timeframe: a 2H chart searched on
// 45 minutes, roll at a 2H candle start inside a 45-minute bar; while that bar forms, zones in play are
// already drawn shifted from TT's line, exactly as once it is closed, and not at all without a spread.
// Renko bricks of the jump arriving one by one: same as read at once. Tick bars sharing the time of the
// first new-contract bar are ordinary bars. A missing business day before the live first bar of the new
// contract stops the zones, it does not shift them.
{
  const E1 = 65.25, over = (Q, x) => Q.filter(q => q[0] <= x && q[0] + q[2] > x).map(q => -q[1]);
  const dessin = (T, G, r = defaut) => { const Q = [], ctx = { save() {}, restore() {}, beginPath() {}, rect(x, y, w, h) { Q.push([x, y, w, h]); }, fill() {} };
    tout(T, G, r); T.dessine(Object.assign(G, { ctx, y: v => -v }), r); return Q; };
  const SESSu = R.map((s, k) => ({ date: JOURS[k], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const k = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== k) out.push({ _date: s.date, m: k, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const B45 = agr(SESSu, 45), Z45 = net(tout(frais(), g(B45, { tf: 45 })).Z);
  let d2, M;
  for (const d of JOURS.slice(1)) for (let m = 120; m < 1320 && !d2; m += 120) {
    const i = m % 45 ? B45.findIndex(b => b._date === d && b.m + 45 > m) : -1;
    if (i > 0 && Z45.some(z => z.k < i - 1 && (z.f < 0 || z.f > i + 2))) { d2 = d; M = m; }
  }
  assert.ok(d2, 'une zone de 45 min en jeu à un début de bougie 2H dans une barre de 45 min');
  const shift = (e, fin) => SESSu.map(s => ({ date: s.date, bars: s.bars.filter(b => s.date < d2 || (s.date === d2 && b.m < fin)).map(b => s.date > d2 || (s.date === d2 && b.m >= M) ? { m: b.m, o: b.o + e, h: b.h + e, l: b.l + e, c: b.c + e } : b) })).filter(s => s.date <= d2);
  const vu = (e, fin) => { const SESS = shift(e ?? E1, fin), H2 = agr(SESS, 120), liste = [{ jour: d2, seance: d2, min_et: -360 + M, de: 'ESZ6', vers: 'ESH7', ecart: e, minutes: 1199 }];
    const T = ROULE(liste, { RAW_SESS: SESS }), Q = dessin(T, g(H2, { tf: 120 })), trait = H2.findIndex(b => b._date === d2 && b.m === M);
    return { Q, trait, Z: T.calcul(g(H2, { tf: 120 }), defaut).Z }; };
  const enCours = vu(E1, M + 5), clos = vu(E1, Math.ceil(M / 45) * 45 + 5);
  const jeu = Array.from(enCours.Z).filter(z => z.f < 0);
  assert.ok(jeu.length, 'des zones en jeu à la bascule');
  assert.deepEqual(over(enCours.Q, enCours.trait).sort(), jeu.map(z => z.hi + E1).sort(), 'barre de 45 min mixte en cours : zones décalées dès le trait de TT');
  assert.deepEqual(over(enCours.Q, enCours.trait).sort(), over(clos.Q, clos.trait).filter(y => jeu.some(z => z.hi + E1 === y)).sort(), 'même dessin une fois la barre close');
  const nul = vu(null, M + 5);
  assert.deepEqual(over(nul.Q, nul.trait).filter(y => jeu.some(z => z.hi === y || z.hi + E1 === y)), [], 'sans écart : zones arrêtées avant le trait');
  // Renko bricks of the jump (block 15's chart), one by one: same as at once.
  const Z0 = zones(bars), fin = z => z.f < 0 ? N - 2 : z.f, s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const s0 = [s1, s2, s2 + R[2].bars.length].find(s => Z0.some(z => z.k < s - 1 && fin(z) > s + 4));
  const B = decale(bars, [{ i: s0, e: E1 }]), k = 12, c0 = bars[s0 - 1].c, liste = [entree(B, s0, E1)];
  const br = Array.from({ length: k }, (_, j) => ({ _date: B[s0]._date, m: B[s0].m, o: c0 + 5.25 * j, h: c0 + 5.25 * (j + 1), l: c0 + 5.25 * j, c: c0 + 5.25 * (j + 1) }));
  const Bk = [...B.slice(0, s0), ...br, ...B.slice(s0)];
  const neuf = netR(tout(ROULE(liste), g(Bk, { tf: '4rk' })).Z), T = ROULE(liste);
  for (let j = s0 - 2; j <= s0 + k + 3; j++) tout(T, g(Bk.slice(0, j), { tf: '4rk' }));
  assert.deepEqual(netR(tout(T, g(Bk, { tf: '4rk' })).Z), neuf, 'renko : briques arrivées une à une');
  // Tick bars: two bars at the time of bar s0, both closing under a shifted demand zone in play: it breaks.
  const y = Z0.find(z => z.dem && z.k < s0 - 1 && fin(z) > s0 + 4) || Z0.find(z => z.k < s0 - 1 && fin(z) > s0 + 4);
  const cb = y.dem ? y.lo - 1 : y.hi + 1, du = { _date: bars[s0]._date, m: bars[s0].m, o: cb, h: cb, l: cb, c: cb };
  const bD = [...bars.slice(0, s0), du, du, ...bars.slice(s0)], rD = [{ i: s0, e: E1 }], BD = decale(bD, rD);
  const ZD = netR(tout(ROULE([entree(BD, s0, E1)]), g(BD, { tf: '4t' })).Z);
  assert.deepEqual(ZD, attenduRoul(bD, rD), 'ticks : barres de même heure lues');
  assert.ok(ZD.some(z => z.a === y.a && z.f === s0 + 1), 'ticks : la zone casse sur les deux barres');
  // Missing business day before the roll session, live on its first bar: zones in play stop.
  const sansJ = bars.filter(b => b._date !== JOURS[1]), i0 = sansJ.findIndex(b => b._date === JOURS[2]);
  const Bj = decale(sansJ, [{ i: i0, e: E1 }]).slice(0, i0 + 1), Tj = ROULE([entree(Bj, i0, E1)]);
  const etiq = [], Qj = dessin(Tj, g(Bj, { etiquette: p => etiq.push(p) }), avec({ axe: true }));
  const jj = Array.from(Tj.calcul(g(Bj), defaut).Z).filter(z => z.f < 0);
  assert.ok(jj.length, 'des zones en jeu avant le jour manquant');
  assert.deepEqual(over(Qj, i0).filter(v => jj.some(z => z.hi === v || z.hi + E1 === v)), [], 'jour manquant puis roulement : zones arrêtées');
  assert.deepEqual(etiq, [], 'jour manquant puis roulement : aucune étiquette');
}

// 17. Third reading of the roll (2026-12-23): the bar in progress, read only once closed, is drawn as
// the read will leave it. In replay the roll list already holds rolls to come: a mixed live bar on the
// detection timeframe changes nothing before the chart reaches the roll. A gap before the bar in
// progress stops the zones in play, roll or not (a measured spread of zero, a roll already passed on a
// mixed bar); while TT's holes are read for it, nothing is drawn.
{
  const E1 = 65.25, over = (Q, x) => Q.filter(q => q[0] <= x && q[0] + q[2] > x).map(q => -q[1]);
  const dessin = (T, G, r = defaut) => { const Q = [], E = [], L = [], ctx = { save() {}, restore() {}, beginPath() {}, rect(x, y, w, h) { Q.push([x, y, w, h]); }, fill() {} };
    tout(T, G, r); T.dessine(Object.assign(G, { ctx, y: v => -v, etiquette: p => E.push(p), texte: (x, y, s) => L.push(s) }), r); return { Q, E, L }; };
  const enJeu = (T, G) => Array.from(T.calcul(G, defaut).Z).filter(z => z.f < 0);
  const SESSu = R.map((s, k) => ({ date: JOURS[k], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const k = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== k) out.push({ _date: s.date, m: k, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const B45 = agr(SESSu, 45), Z45 = net(tout(frais(), g(B45, { tf: 45 })).Z);
  let d2, M, i45;
  for (const d of JOURS.slice(1)) for (let m = 120; m < 1320 && !d2; m += 120) {
    const i = m % 45 ? B45.findIndex(b => b._date === d && b.m + 45 > m) : -1;
    if (i > 0 && Z45.some(z => z.k < i - 1 && (z.f < 0 || z.f > i + 2))) { d2 = d; M = m; i45 = i; }
  }
  assert.ok(d2, 'une zone de 45 min en jeu à un début de bougie 2H dans une barre de 45 min (17)');
  const roll = e => [{ jour: d2, seance: d2, min_et: -360 + M, de: 'ESZ6', vers: 'ESH7', ecart: e, minutes: 1199 }];
  // Replay 20 minutes before the roll: labels at birth prices, with or without a spread.
  const tot = SESSu.filter(s => s.date <= d2).map(s => s.date < d2 ? s : { date: s.date, bars: s.bars.filter(b => b.m < M - 20) }), H2 = agr(tot, 120);
  for (const e of [E1, null]) {
    const T = ROULE(roll(e), { RAW_SESS: tot }), D = dessin(T, g(H2, { tf: 120 }), avec({ axe: true })), jeu = enJeu(T, g(H2, { tf: 120 }));
    assert.ok(jeu.length, 'des zones en jeu avant la bascule');
    assert.deepEqual(D.E.slice().sort(), jeu.map(z => z.dem ? z.hi : z.lo).sort(), 'replay : roulement à venir sans effet, écart ' + e);
  }
  // 45-minute chart, roll inside bar i45, bar i45 + 1 missing, bar i45 + 2 in progress: zones stop.
  const B = decale(B45, [{ i: i45 + 1, e: E1 }]), Bt = [...B.slice(0, i45 + 1), B[i45 + 2]], Tt = ROULE(roll(E1));
  const Dt = dessin(Tt, g(Bt, { tf: 45 }), avec({ axe: true })), jt = enJeu(Tt, g(Bt, { tf: 45 }));
  assert.ok(jt.length, 'des zones en jeu avant le trou');
  assert.deepEqual(over(Dt.Q, i45 + 1).filter(v => jt.some(z => z.hi === v || z.hi + E1 === v)), [], 'roulement passé puis trou : zones arrêtées');
  assert.deepEqual(Dt.E, [], 'roulement passé puis trou : aucune étiquette');
  // Missing business day, then a roll with a measured spread of zero at the open of the live bar.
  const sansJ = bars.filter(b => b._date !== JOURS[1]), i0 = sansJ.findIndex(b => b._date === JOURS[2]), Bj = sansJ.slice(0, i0 + 1);
  const Tj = ROULE([entree(Bj, i0, 0)]), Dj = dessin(Tj, g(Bj), avec({ axe: true })), jj = enJeu(Tj, g(Bj));
  assert.ok(jj.length, 'des zones en jeu avant le jour manquant (17)');
  assert.deepEqual(over(Dj.Q, i0).filter(v => jj.some(z => z.hi === v)), [], 'écart nul après un jour manquant : zones arrêtées');
  // Tick chart, live first bar of a session, TT's holes for it still read: nothing drawn, then a hole
  // [0, 6] before it stops the zones, or none and they are drawn shifted.
  const d3 = JOURS[2], i3 = bars.findIndex(b => b._date === d3), B3 = decale(bars, [{ i: i3, e: E1 }]).slice(0, i3 + 1);
  B3[i3] = Object.assign({}, B3[i3], { m: 7 });
  for (const trous of [[[0, 6]], []]) {
    let rep = null;
    const T = ROULE([Object.assign(entree(B3, i3, E1), { min_et: -360 })], { HFQLiveSeed: { ticksJour: ({ day }) => ({ then(f) { if (day === d3) rep = () => f({ ok: true, trous }); else f({ ok: true, trous: [] }); } }) } });
    const G = () => g(B3, { tf: '500t' }), D = dessin(T, G(), avec({ axe: true }));
    assert.ok(D.L.includes('masqué : lecture des trous en cours') && !D.Q.length && !D.E.length, 'trous de la barre en cours en lecture : rien dessiné');
    rep();
    const D2 = dessin(T, G(), avec({ axe: true })), j3 = enJeu(T, G());
    assert.ok(j3.length, 'des zones en jeu à l\'ouverture');
    const vus = over(D2.Q, i3).filter(v => j3.some(z => z.hi === v || z.hi + E1 === v)).sort();
    assert.deepEqual(vus, trous.length ? [] : j3.map(z => z.hi + E1).sort(), trous.length ? 'trou au début : zones arrêtées' : 'pas de trou : zones décalées');
  }
}

// 18. Fourth reading (2026-12-23), the memory of the bar in progress. Replay stepping back before the
// first tick of the roll minute (TT's provisional candle, `_trou` and `_enCours`), then forward again:
// labels shifted again. Tick chart: TT answers « still being read » for the live session (retried after
// 15 s), then whole: zones shifted once the answer comes, as in a fresh compute.
{
  const E1 = 65.25, over = (Q, x) => Q.filter(q => q[0] <= x && q[0] + q[2] > x).map(q => -q[1]);
  const dessin = (T, G, r = avec({ axe: true })) => { const Q = [], E = [], ctx = { save() {}, restore() {}, beginPath() {}, rect(x, y, w, h) { Q.push([x, y, w, h]); }, fill() {} };
    tout(T, G, r); T.dessine(Object.assign(G, { ctx, y: v => -v, etiquette: p => E.push(p) }), r); return { Q, E: E.sort() }; };
  const Z0 = zones(bars), fin = z => z.f < 0 ? N - 2 : z.f, s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const s0 = [s1, s2, s2 + R[2].bars.length].find(s => Z0.some(z => z.k < s - 1 && fin(z) > s + 4));
  const B = decale(bars, [{ i: s0, e: E1 }]).slice(0, s0 + 1), T = ROULE([entree(B, s0, E1)]);
  const jeu = Array.from(tout(T, g(B)).Z).filter(z => z.f < 0), decal = jeu.map(z => (z.dem ? z.hi : z.lo) + E1).sort();
  assert.ok(jeu.length, 'des zones en jeu au roulement (18)');
  assert.deepEqual(dessin(T, g(B)).E, decal, 'replay : étiquettes décalées sur la barre du roulement');
  const prov = [...B.slice(0, s0), Object.assign({}, B[s0], { _trou: true, _enCours: true, h: B[s0].o, l: B[s0].o, c: B[s0].o })];
  assert.deepEqual(dessin(T, g(prov)).E, jeu.map(z => z.dem ? z.hi : z.lo).sort(), 'replay : bougie provisoire, roulement pas encore lu');
  assert.deepEqual(dessin(T, g(B)).E, decal, 'replay : retour sur la barre du roulement, étiquettes décalées');
  // Tick chart, live first bar of a session: « still being read », then whole after the 15 s retry.
  const d3 = JOURS[2], i3 = bars.findIndex(b => b._date === d3), B3 = decale(bars, [{ i: i3, e: E1 }]).slice(0, i3 + 1);
  let t = 1e6, appels = 0;
  const T3 = ROULE([Object.assign(entree(B3, i3, E1), { min_et: -360 })], { performance: { now: () => t },
    HFQLiveSeed: { ticksJour: ({ day }) => ({ then(f) { f(day !== d3 ? { ok: true, trous: [] } : ++appels === 1 ? { ok: false, enCours: true } : { ok: true, trous: [] }); } }) } });
  const G3 = () => g(B3, { tf: '500t' }), j3 = Array.from(tout(T3, G3()).Z).filter(z => z.f < 0);
  assert.ok(j3.length, 'des zones en jeu à l\'ouverture (18)');
  dessin(T3, G3());
  t += 16000;
  const D3 = dessin(T3, G3());
  assert.ok(appels >= 2, 'trous de la séance relus après 15 s');
  assert.deepEqual(over(D3.Q, i3).filter(v => j3.some(z => z.hi === v || z.hi + E1 === v)).sort(), j3.map(z => z.hi + E1).sort(), 'réponse complète : zones décalées');
}

// 19. Fifth reading (2026-12-23): a bar closing while TT still answers « being read » for its session
// is not read as a gap; the study waits, masked, and once the answer is whole the zones are those of a
// fresh compute, shifted at the roll.
{
  const E1 = 65.25, d3 = JOURS[2], i3 = bars.findIndex(b => b._date === d3), B3 = decale(bars, [{ i: i3, e: E1 }]).slice(0, i3 + 3);
  const liste = [Object.assign(entree(B3, i3, E1), { min_et: -360 })], G3 = () => g(B3, { tf: '500t' });
  let t = 1e6, appels = 0;
  const T = ROULE(liste, { performance: { now: () => t },
    HFQLiveSeed: { ticksJour: ({ day }) => ({ then(f) { f(day !== d3 ? { ok: true, trous: [] } : ++appels === 1 ? { ok: false, enCours: true } : { ok: true, trous: [] }); } }) } });
  const C = tout(T, G3());
  assert.ok(C.attente && !C.pret, 'séance encore en lecture : étude en attente');
  t += 16000;
  const neuf = netR(tout(ROULE(liste), G3()).Z), Z = netR(tout(T, G3()).Z);
  assert.ok(appels >= 2, 'séance relue après 15 s (19)');
  assert.deepEqual(Z, neuf, 'réponse complète : zones d\'un calcul neuf');
  assert.ok(Z.some(z => z.f < 0 && z.R.length === 1 && z.R[0][0] === i3), 'une zone en jeu décalée au roulement');
}

// 20. Sixth reading (2026-12-23). Renko: the last brick of the jump goes on with the trades after it;
// closing under a shifted demand zone with the next bar, it breaks it. Replay on the detection
// timeframe: the minutes of the replay stop at the last whole minute, while the chart's candle of the
// new contract is already forming: labels shifted from that candle on. TT's « being read » answer
// wakes the study up when it may be asked again.
{
  const E1 = 65.25, Z0 = zones(bars), fin = z => z.f < 0 ? N - 2 : z.f, s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const s0 = [s1, s2, s2 + R[2].bars.length].find(s => Z0.some(z => z.dem && z.k < s - 1 && fin(z) > s + 4));
  assert.ok(s0, 'une zone de demande en jeu à travers une ouverture (20)');
  const y = Z0.find(z => z.dem && z.k < s0 - 1 && fin(z) > s0 + 4), cb = y.lo - 1;
  const bb = bars.map((b, i) => i === s0 || i === s0 + 1 ? Object.assign({}, b, { c: cb, l: Math.min(b.l, cb), h: Math.max(b.h, cb) }) : b);
  const rolls = [{ i: s0, e: E1 }], B = decale(bb, rolls), k = 12, c0 = bb[s0 - 1].c;
  const br = Array.from({ length: k }, (_, j) => ({ _date: B[s0]._date, m: B[s0].m, o: c0 + 5.25 * j, h: c0 + 5.25 * (j + 1), l: c0 + 5.25 * j, c: c0 + 5.25 * (j + 1) }));
  const Bk = [...B.slice(0, s0), ...br, ...B.slice(s0)], sh = i => i < s0 ? i : i + k, shf = i => i < 0 ? -1 : sh(i);
  const voulu = attenduRoul(bb, rolls).map(z => Object.assign({}, z, { a: sh(z.a), d: sh(z.d), k: sh(z.k), t: shf(z.t), f: shf(z.f), R: z.R.map(p => [p[0] === s0 ? s0 : sh(p[0]), p[1]]) }));
  const Zk = netR(tout(ROULE([entree(B, s0, E1)]), g(Bk, { tf: '4rk' })).Z);
  assert.deepEqual(Zk, voulu, 'renko : dernière brique du saut lue');
  assert.ok(Zk.some(z => z.a === y.a && z.dem && z.f === sh(s0 + 1)), 'renko : la zone casse sur la dernière brique et la suivante');
  // Replay, 1H chart searched on 20 minutes, roll at the session open: the minutes stop before it.
  const SESSu = R.map((s, q) => ({ date: JOURS[q], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const q = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== q) out.push({ _date: s.date, m: q, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const B20 = agr(SESSu, 20), Z20 = net(tout(frais(), g(B20, { tf: 20 })).Z), fin20 = z => z.f < 0 ? B20.length - 2 : z.f;
  const d0 = JOURS.slice(1).find(d => { const i = B20.findIndex(b => b._date === d); return Z20.some(z => z.k < i - 1 && fin20(z) > i + 4); });
  const avantD0 = SESSu.filter(s => s.date < d0), premier = SESSu.find(s => s.date === d0).bars[0];
  const H1 = [...agr(avantD0, 60), { _date: d0, m: 0, o: premier.o + E1, h: premier.h + E1, l: premier.l + E1, c: premier.c + E1 }];
  const T = ROULE([{ jour: d0, seance: d0, min_et: -360, de: 'ESZ6', vers: 'ESH7', ecart: E1, minutes: 1400 }], { caSessJouees: () => avantD0, SESSION_START_MIN: -360 });
  const E = [], G = g(H1, { tf: 60, ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} }, etiquette: p => E.push(p) });
  tout(T, G, avec({ axe: true })); T.dessine(G, avec({ axe: true }));
  const jeu = Array.from(T.calcul(G, avec({ axe: true })).Z).filter(z => z.f < 0);
  assert.ok(jeu.length, 'des zones de 20 min en jeu au roulement');
  assert.deepEqual(E.sort(), jeu.map(z => (z.dem ? z.hi : z.lo) + E1).sort(), 'replay sur l\'unité de détection : étiquettes décalées dès la bougie du nouveau contrat');
  // « Being read »: a redraw is scheduled past the 15 s retry.
  const minuteries = [], d3 = JOURS[2], B3 = bars.slice(0, bars.findIndex(b => b._date === d3) + 2);
  const T3 = frais({ setTimeout: (f, ms) => minuteries.push(ms), HFQLiveSeed: { ticksJour: ({ day }) => ({ then(f) { f(day !== d3 ? { ok: true, trous: [] } : { ok: false, enCours: true }); } }) } });
  tout(T3, g(B3, { tf: '500t' }));
  assert.ok(minuteries.some(ms => ms > 15000), 'réveil programmé après la réponse provisoire');
}

// 21. Seventh reading (2026-12-23), replay on 20 minutes under a 1H chart, the minutes one behind the
// chart: a 20-minute bar whose end the chart's candle has passed is closed and read; a missing business
// day between it and the candle stops the zones; the replay's provisional candle before its first
// trade does not reach the roll. Each drawn as once the minute arrives.
{
  const E1 = 65.25;
  const SESSu = R.map((s, q) => ({ date: JOURS[q], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const q = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== q) out.push({ _date: s.date, m: q, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const sh = b => ({ m: b.m, o: b.o + E1, h: b.h + E1, l: b.l + E1, c: b.c + E1 });
  // Labels on the 1H chart whose last candle is the new contract's first, minutes up to `jusque`.
  const etiq = (S, d0, jusque, prov = false) => {
    const premier = S.find(s => s.date === d0).bars[0], av = S.filter(s => s.date < d0);
    const H1 = [...agr(av, 60), Object.assign({ _date: d0 }, sh(premier), prov ? { _trou: true, _enCours: true } : {})];
    const T = ROULE([{ jour: d0, seance: d0, min_et: -360, de: 'ESZ6', vers: 'ESH7', ecart: E1, minutes: 1400 }], { caSessJouees: () => jusque, SESSION_START_MIN: -360 });
    const E = [], G = g(H1, { tf: 60, ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} }, etiquette: p => E.push(p) });
    tout(T, G, avec({ axe: true })); T.dessine(G, avec({ axe: true }));
    return { E: E.sort(), jeu: Array.from(T.calcul(G, avec({ axe: true })).Z).filter(z => z.f < 0) };
  };
  const avecMinute = (S, d0) => [...S.filter(s => s.date < d0), { date: d0, bars: [sh(S.find(s => s.date === d0).bars[0])] }];
  // The last 20-minute bar of the day before closes, with the one before it, under a demand zone in play.
  const d0 = JOURS[2], dv = JOURS[1], B20 = agr(SESSu.filter(s => s.date <= dv), 20), Z20 = net(tout(frais(), g(B20, { tf: 20 })).Z);
  const y = Z20.find(z => z.dem && z.f < 0 && z.k < B20.length - 3);
  assert.ok(y, 'une zone de demande en jeu à la fin de la veille');
  const S2 = SESSu.map(s => s.date !== dv ? s : { date: s.date, bars: s.bars.map((b, j) => {
    const last = s.bars.at(-1).m, w = Math.floor(last / 20) * 20, f1 = s.bars.findLast(x => x.m < w);
    return b === s.bars.at(-1) || b === f1 ? Object.assign({}, b, { c: y.lo - 1, l: Math.min(b.l, y.lo - 1) }) : b; }) });
  const lag = etiq(S2, d0, S2.filter(s => s.date < d0)), plein = etiq(S2, d0, avecMinute(S2, d0));
  assert.ok(!plein.jeu.some(z => z.a === y.a && z.dem), 'la zone casse sur les deux dernières barres de la veille');
  assert.deepEqual(lag.E, plein.E, 'minutes en retard : dernière barre de la veille lue, même dessin');
  // Missing business day between the last minutes and the chart's candle.
  const q3 = [2, 3].find(q => JOURS[q] && net(tout(frais(), g(agr(SESSu.filter(s => s.date < JOURS[q - 1]), 20), { tf: 20 })).Z).some(z => z.f < 0));
  assert.ok(q3, 'une séance après laquelle une zone reste en jeu');
  const d3 = JOURS[q3], S3 = SESSu.filter(s => s.date !== JOURS[q3 - 1]), l3 = etiq(S3, d3, S3.filter(s => s.date < d3)), p3 = etiq(S3, d3, avecMinute(S3, d3));
  assert.ok(l3.jeu.length, 'des zones en jeu avant le jour manquant (21)');
  assert.deepEqual(l3.E, p3.E, 'minutes en retard et jour manquant : même dessin');
  assert.deepEqual(l3.E, [], 'jour manquant : aucune étiquette');
  // Provisional candle before its first trade: labels still at birth prices.
  const l4 = etiq(SESSu, d0, SESSu.filter(s => s.date < d0), true);
  assert.ok(l4.jeu.length, 'des zones en jeu à la bougie provisoire');
  assert.deepEqual(l4.E, l4.jeu.map(z => z.dem ? z.hi : z.lo).sort(), 'bougie provisoire : roulement pas encore atteint');
}

// 22. Eighth reading (2026-12-23): one study through the replay's provisional candle, its first trade,
// then stepping back before it: labels at birth prices, shifted, at birth prices again.
{
  const E1 = 65.25, d0 = JOURS[2];
  const SESSu = R.map((s, q) => ({ date: JOURS[q], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const q = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== q) out.push({ _date: s.date, m: q, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const av = SESSu.filter(s => s.date < d0), p0 = SESSu.find(s => s.date === d0).bars[0];
  const T = ROULE([{ jour: d0, seance: d0, min_et: -360, de: 'ESZ6', vers: 'ESH7', ecart: E1, minutes: 1400 }], { caSessJouees: () => av, SESSION_START_MIN: -360 });
  const vu = prov => { const H1 = [...agr(av, 60), Object.assign({ _date: d0, m: 0, o: p0.o + E1, h: p0.h + E1, l: p0.l + E1, c: p0.c + E1 }, prov ? { _trou: true, _enCours: true } : {})];
    const E = [], G = g(H1, { tf: 60, ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} }, etiquette: p => E.push(p) });
    tout(T, G, avec({ axe: true })); T.dessine(G, avec({ axe: true })); return { E: E.sort(), jeu: Array.from(T.calcul(G, avec({ axe: true })).Z).filter(z => z.f < 0) }; };
  const a = vu(true), b = vu(false), c = vu(true);
  assert.ok(a.jeu.length, 'des zones en jeu (22)');
  const nais = a.jeu.map(z => z.dem ? z.hi : z.lo).sort();
  assert.deepEqual([a.E, b.E, c.E], [nais, a.jeu.map(z => (z.dem ? z.hi : z.lo) + E1).sort(), nais], 'même étude : provisoire, premier échange, retour avant');
}

// 23. Ninth reading (2026-12-23). Replay start, nothing played yet (caSessJouees empty): nothing read
// from RAW_SESS, which holds what comes next. 2H chart searched on 30 minutes, roll without a spread at
// 19:00 ET inside the 18:00 candle: once the first 30-minute bar of the new contract forms, zones in play
// are stopped, as once it closes.
{
  const E1 = 65.25;
  const SESSu = R.map((s, q) => ({ date: JOURS[q], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const q = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== q) out.push({ _date: s.date, m: q, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const dessin = (T, H, tf, r) => { const E = [], G = g(H, { tf, ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} }, etiquette: p => E.push(p) });
    tout(T, G, r); T.dessine(G, r); return { E: E.sort(), jeu: Array.from(T.calcul(G, r).Z).filter(z => z.f < 0) }; };
  // Replay start: the chart shows its first candle, the minutes list is empty.
  const d1 = JOURS[1], liste = [{ jour: d1, seance: d1, min_et: -360, de: 'ESZ6', vers: 'ESH7', ecart: E1, minutes: 1400 }];
  const SESS = SESSu.map(s => s.date < d1 ? s : { date: s.date, bars: s.bars.map(b => ({ m: b.m, o: b.o + E1, h: b.h + E1, l: b.l + E1, c: b.c + E1 })) });
  const H0 = agr(SESS, 60).slice(0, 1), r0 = dessin(ROULE(liste, { caSessJouees: () => [], RAW_SESS: SESS, SESSION_START_MIN: -360 }), H0, 60, avec({ axe: true }));
  assert.deepEqual([r0.E, r0.jeu.length], [[], 0], 'début du replay : rien lu de la suite');
  // 30-minute detection, roll without a spread at minute 60 of a session crossed by a zone in play.
  const B30 = agr(SESSu, 30), Z30 = net(tout(frais(), g(B30, { tf: 30 })).Z);
  const d2 = JOURS.slice(1).find(d => { const i = B30.findIndex(b => b._date === d && b.m === 60); return i > 0 && Z30.some(z => z.k < i - 1 && (z.f < 0 || z.f > i + 1)); });
  assert.ok(d2, 'une zone de 30 min en jeu à 19:00 ET');
  const l2 = [{ jour: d2, seance: d2, min_et: -300, de: 'ESZ6', vers: 'ESH7', ecart: null, minutes: null }];
  const jusque = fin => SESSu.filter(s => s.date <= d2).map(s => s.date < d2 ? s : { date: s.date, bars: s.bars.filter(b => b.m < fin) });
  const vu = fin => { const S = jusque(fin); return dessin(ROULE(l2, { RAW_SESS: S, SESSION_START_MIN: -360 }), agr(S, 120), 120, avec({ axe: true, unite: 30 })); };
  const avantR = vu(55), enCours = vu(65), clos = vu(95);
  assert.ok(avantR.jeu.length && avantR.E.length, 'des zones en jeu avant 19:00 ET');
  assert.deepEqual(enCours.E, clos.E, 'barre de 30 min du nouveau contrat en cours : même dessin qu\'une fois close');
  assert.ok(!avantR.E.some(p => enCours.E.includes(p)), 'sans écart : zones arrêtées dès la barre en cours');
}

// 24. Tenth reading (2026-12-23): 2H chart, automatic 45 minutes, roll without a spread inside a
// 45-minute bar and a 2H candle (19:00 ET in the 18:45 bar in the reading, here the first such minute
// crossed by a zone in play): from the first minute of the new contract, zones in play stop as they
// will once that bar closes.
{
  const SESSu = R.map((s, q) => ({ date: JOURS[q], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const q = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== q) out.push({ _date: s.date, m: q, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const B45 = agr(SESSu, 45), Z45 = net(tout(frais(), g(B45, { tf: 45 })).Z);
  let d2, M;
  for (const d of JOURS.slice(1)) for (let m = 5; m < 1300 && !d2; m += 5) {
    const i = m % 45 && m % 120 ? B45.findIndex(b => b._date === d && b.m + 45 > m) : -1;
    if (i > 0 && Z45.some(z => z.k < i - 1 && (z.f < 0 || z.f > i + 1))) { d2 = d; M = m; }
  }
  assert.ok(d2, 'une zone de 45 min en jeu à une bascule dans une barre de 45 min (24)');
  const l2 = [{ jour: d2, seance: d2, min_et: -360 + M, de: 'ESZ6', vers: 'ESH7', ecart: null, minutes: null }], fin45 = Math.ceil(M / 45) * 45;
  const jusque = fin => SESSu.filter(s => s.date <= d2).map(s => s.date < d2 ? s : { date: s.date, bars: s.bars.filter(b => b.m < fin) });
  const vu = fin => { const S = jusque(fin), E = [], G = g(agr(S, 120), { tf: 120, ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} }, etiquette: p => E.push(p) }), T = ROULE(l2, { RAW_SESS: S, SESSION_START_MIN: -360 });
    tout(T, G, avec({ axe: true })); T.dessine(G, avec({ axe: true })); return E.sort(); };
  const avantR = vu(M), enCours = vu(Math.min(M + 6, fin45)), clos = vu(fin45 + 5);
  assert.ok(avantR.length, 'des étiquettes avant 19:00 ET (24)');
  assert.deepEqual(enCours, clos, 'barre de 45 min mixte en cours : arrêt dès la première minute du nouveau contrat');
}

// 25. Tenth reading (2026-12-23): range bars of real trades at the jump's time, after the bricks, going
// back down under a shifted demand zone in play: read, the zone breaks on the second.
{
  const E1 = 65.25, Z0 = zones(bars), fin = z => z.f < 0 ? N - 2 : z.f, s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const s0 = [s1, s2, s2 + R[2].bars.length].find(s => Z0.some(z => z.dem && z.k < s - 1 && fin(z) > s + 4));
  const y = Z0.find(z => z.dem && z.k < s0 - 1 && fin(z) > s0 + 4), B = decale(bars, [{ i: s0, e: E1 }]), k = 12, c0 = bars[s0 - 1].c;
  const br = Array.from({ length: k }, (_, j) => ({ _date: B[s0]._date, m: B[s0].m, o: c0 + 5.25 * j, h: c0 + 5.25 * (j + 1), l: c0 + 5.25 * j, c: c0 + 5.25 * (j + 1) }));
  const cb = y.lo + E1 - 1, x = { _date: B[s0]._date, m: B[s0].m, o: cb + 1, h: cb + 1, l: cb, c: cb };
  assert.ok(cb < br.at(-1).c, 'les vraies barres reculent après les briques');
  const Bx = [...B.slice(0, s0), ...br, x, Object.assign({}, x), ...B.slice(s0)];
  const Zx = Array.from(tout(ROULE([entree(B, s0, E1)]), g(Bx, { tf: '1rng' })).Z);
  assert.ok(Zx.some(z => z.a === y.a && z.dem && z.f === s0 + k + 1), 'range : vraies barres à l\'heure du saut lues, la zone casse');
  assert.ok(!Zx.some(z => z.k >= s0 && z.k < s0 + k), 'range : aucune zone née des briques du saut');
}

// 26. Eleventh reading (2026-12-23). One study through the 45-minute bar of block 24's roll, minute by
// minute: stopped from the first minute of the new contract. Range chart, the jump inside a mixed bar:
// the real bars after it, going down at one instant under a shifted demand zone, are read (the jump's
// direction is the measured spread's, not that of the first bar after the mixed one).
{
  const E1 = 65.25;
  const SESSu = R.map((s, q) => ({ date: JOURS[q], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const q = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== q) out.push({ _date: s.date, m: q, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const B45 = agr(SESSu, 45), Z45 = net(tout(frais(), g(B45, { tf: 45 })).Z);
  let d2, M;
  for (const d of JOURS.slice(1)) for (let m = 5; m < 1300 && !d2; m += 5) {
    const i = m % 45 && m % 120 ? B45.findIndex(b => b._date === d && b.m + 45 > m) : -1;
    if (i > 0 && Z45.some(z => z.k < i - 1 && (z.f < 0 || z.f > i + 1))) { d2 = d; M = m; }
  }
  const fin45 = Math.ceil(M / 45) * 45, S = SESSu.filter(s => s.date <= d2).map(s => s.date < d2 ? s : { date: s.date, bars: s.bars.filter(b => b.m < fin45 + 5) });
  const vivant = S.map(s => s.date < d2 ? s : { date: s.date, bars: [] }), cur = vivant.at(-1), src = S.at(-1).bars;
  const T = ROULE([{ jour: d2, seance: d2, min_et: -360 + M, de: 'ESZ6', vers: 'ESH7', ecart: null, minutes: null }], { RAW_SESS: vivant, SESSION_START_MIN: -360 });
  const vu = () => { const E = [], G = g(agr(vivant, 120), { tf: 120, ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} }, etiquette: p => E.push(p) });
    tout(T, G, avec({ axe: true })); T.dessine(G, avec({ axe: true })); return E.sort(); };
  let a6 = null;
  for (const b of src) { cur.bars.push(b); const E = vu(); if (b.m === Math.min(M + 6, fin45 - 1)) a6 = E; }
  assert.ok(a6, 'minute de contrôle atteinte');
  assert.deepEqual(a6, vu(), 'même étude minute par minute : arrêt dès le nouveau contrat');
  // Range chart, the jump inside bar s0 - 1 (it starts on the old contract and closes on the new one).
  const Z0 = zones(bars), fin = z => z.f < 0 ? N - 2 : z.f, s1 = R[0].bars.length, s2 = s1 + R[1].bars.length;
  const s0 = [s1, s2, s2 + R[2].bars.length].find(s => Z0.some(z => z.dem && z.k < s - 1 && fin(z) > s + 4));
  const y = Z0.find(z => z.dem && z.k < s0 - 1 && fin(z) > s0 + 4), B = decale(bars, [{ i: s0, e: E1 }]), c0 = bars[s0 - 1].c;
  const mx = Object.assign({}, bars[s0 - 1], { c: c0 + E1, h: Math.max(bars[s0 - 1].h, c0 + E1) }), t1 = { _date: bars[s0 - 1]._date, m: bars[s0 - 1].m + 1 / 60 };
  const cb = y.lo + E1 - 1, x1 = Object.assign({}, t1, { o: cb + 0.5, h: cb + 0.5, l: cb, c: cb }), x2 = Object.assign({}, t1, { o: cb, h: cb, l: cb - 0.25, c: cb - 0.25 });
  const Bm = [...B.slice(0, s0 - 1), mx, x1, x2, Object.assign({}, B[s0], t1), ...B.slice(s0 + 1)];
  const lm = [Object.assign(entree(B, s0 - 1, E1), { min_et: -360 + bars[s0 - 1].m + 0.5 / 60 })];
  const Zm = Array.from(tout(ROULE(lm), g(Bm, { tf: '1rng' })).Z);
  assert.ok(Zm.some(z => z.a === y.a && z.dem && z.f === s0 + 1), 'range, saut dans une barre mixte : vraies barres lues, la zone casse');
}

// 27. Twelfth reading (2026-12-23). Detection timeframe: a session whose first minute comes late inside
// its first bar (4H chart on 90 minutes, first minute at 19:00 ET, in the reading; here a 1H chart on
// 20 minutes, first minute at 18:15, the first 20-minute bar still opening at 18:00) is a gap, seen at the
// minute: zones in play stop before it, nothing is shifted across it. Tick chart switched from RTH to ETH
// while TT's answer for RTH is pending: arriving late, it does not overwrite the ETH holes.
{
  const E1 = 65.25;
  const SESSu = R.map((s, q) => ({ date: JOURS[q], bars: s.bars.map(b => ({ m: b.m, o: b.o, h: b.h, l: b.l, c: b.c })) }));
  const agr = (S, U) => S.flatMap(s => { const out = []; for (const b of s.bars) { const q = Math.floor(b.m / U) * U, c = out.at(-1);
    if (!c || c.m !== q) out.push({ _date: s.date, m: q, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; });
  const A20 = agr(SESSu, 20), Z20 = net(tout(frais(), g(A20, { tf: 20 })).Z);
  const q = [1, 2, 3].find(k => { const i = A20.findIndex(b => b._date === JOURS[k]); return i > 0 && Z20.some(z => z.k < i - 1 && (z.f < 0 || z.f > i + 1)); });
  assert.ok(q, 'une zone de 20 min en jeu à travers une ouverture (27)');
  const d = JOURS[q], S = SESSu.map(s => s.date < d ? s : { date: s.date, bars: s.bars.filter(b => s.date > d || b.m >= 15).map(b => ({ m: b.m, o: b.o + E1, h: b.h + E1, l: b.l + E1, c: b.c + E1 })) });
  const T = ROULE([{ jour: d, seance: d, min_et: -345, de: 'ESZ6', vers: 'ESH7', ecart: E1, minutes: 1300 }], { RAW_SESS: S, SESSION_START_MIN: -360 });
  const Z = Array.from(tout(T, g(agr(S, 60), { tf: 60 })).Z), i0 = agr(S, 20).findIndex(b => b._date === d);
  assert.ok(Z.some(z => z.k < i0 && z.u && z.f === i0 - 1), 'ouverture en retard : zones arrêtées avant la séance');
  assert.ok(!Z.some(z => z.k < i0 && (z.f < 0 || z.f >= i0)), 'ouverture en retard : aucune zone décalée à travers');
  // RTH then ETH on one tick chart, answers arriving in the other order.
  const d3 = JOURS[2], att = { rth: [], eth: [] };
  const lent = { HFQLiveSeed: { ticksJour: ({ day, session }) => ({ then(f) { if (day !== d3) f({ ok: true, trous: [] }); else att[session].push(f); } }) } };
  const T2 = frais(lent), Grth = g(bars, { tf: '500t', seance: 'rth' }), Geth = g(bars, { tf: '500t' });
  tout(T2, Grth); tout(T2, Geth);
  assert.deepEqual([att.rth.length, att.eth.length], [1, 1], 'les deux réponses en attente');
  const k3 = bars.findIndex(b => b._date === d3) + 200;
  att.eth.forEach(f => f({ ok: true, trous: [[bars[k3 - 1].m + 0.5, bars[k3].m]] })); att.rth.forEach(f => f({ ok: true, trous: [] }));
  assert.deepEqual(net(tout(T2, Geth).Z), attendu(bars, [k3]), 'réponse RTH tardive : trous ETH gardés');
}
