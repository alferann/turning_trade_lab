// Self-check for extensions/pivots.js: daily pivots on real ES bars baked by Turning Trade,
// weekly, monthly and session completeness on synthetic sessions (the archive changes as TT
// rewrites it, so nothing below depends on which days it holds).
// Run: node tests/pivots_test.mjs   (from the repo root; TT_DATA overrides the data folder)
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RACINE, 'extensions/pivots.js'), 'utf8');
// TT's market calendar (hfq-sessions.js): full CME closures (New Year, Good Friday, Christmas) are no missing day.
const HFQSessions = (() => { const c = {}; vm.runInContext(fs.readFileSync(path.join(process.env.TT_PAYLOAD || '/usr/lib/TurningTrade Terminal/payload', 'hfq-sessions.js'), 'utf8'), vm.createContext(c)); return c.HFQSessions; })();
const DB = path.join(process.env.TT_DATA || path.join(process.env.HOME, '.local/share/TurningTrade'), '_footprint_db_rec_ES.json');

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
const bars = [];
for (const s of db.sessions) for (const b of s.bars) bars.push(Object.assign({ _date: s.date }, b));
const N = bars.length;

const defs = [];
vm.runInContext(SRC, vm.createContext({ HFQExt: { etude(d) { defs.push(d); return true; } }, console, HFQSessions }));
assert.equal(defs.length, 1);
const E = defs[0];
assert.equal(E.id, 'pivots', 'id stable');
assert.equal(E.nom, 'Points pivots Pro', 'named apart from TT 1.0 built-in study');
const defaut = Object.fromEntries(E.reglages.map(x => [x.k, x.defaut]));
const avec = o => Object.assign({}, defaut, o);

const rec = [], tags = [];
const g = (B = bars, seance = 'eth', premiere = B.length - 300) => ({ n: B.length, premiere, derniere: B.length - 1, tick: 0.25, seance, sym: 'ES', tf: 1, echelle: 1,
  cadre: { gauche: 0, droite: 1e6, haut: 0, bas: 500 }, barre: i => B[i] || null, x: i => i, y: v => v,
  trait(p, o) { rec.push({ k: 'trait', p, o }); }, texte(x, y, s, o) { rec.push({ k: 'texte', x, y, s, o }); }, ligne() {}, zone() {}, etiquette(p, o) { tags.push({ p, o }); } });

const proche = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, msg + ' : ' + a + ' vs ' + b);
const hlc = bs => ({ H: Math.max(...bs.map(b => b.h)), L: Math.min(...bs.map(b => b.l)), C: bs[bs.length - 1].c, O: bs[0].o });
const prix = niv => Object.fromEntries(niv.map(([n, p]) => [n, p]));
// End of an ETH session in chart minutes: 13:00 ET on the CME's reduced days (feriesUS type `reduit`, Thanksgiving), else 17:00 ET.
const reduits = new Set([...new Set(db.sessions.map(s => +s.date.slice(0, 4)))].flatMap(an => Array.from(HFQSessions.feriesUS(an)).filter(f => f.type === 'reduit').map(f => f.date)));
const finETH = date => reduits.has(date) ? 1140 : 1380;
// Same rule as the study on a one-minute ETH session: bars from the first hour to 4 h before its end.
const complete = s => s.bars.length > 0 && s.bars[0].m <= 60 && s.bars[s.bars.length - 1].m >= finETH(s.date) - 240;
const rthDe = s => s.bars.filter(b => b.m >= 930 && b.m < 1320);
const completeRth = bs => bs.length > 0 && bs[0].m <= 930 + 60 && bs[bs.length - 1].m >= 1320 - 240;
// No weekday strictly between two session dates: the previous session is the previous weekday.
const contigus = (a, b) => { for (let d = new Date(a + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1) < new Date(b + 'T00:00:00Z');) if (d.getUTCDay() % 6) return false; return true; };
const veille = k => k > 0 && complete(db.sessions[k - 1]) && contigus(db.sessions[k - 1].date, db.sessions[k].date);
// Last archive session of at least 300 bars (the drawing cases frame its last 300 bars and expect one day) whose
// previous one is the previous weekday and covers its session (and its RTH window): the reference day below.
const K = db.sessions.findLastIndex((s, k) => s.bars.length >= 300 && veille(k) && completeRth(rthDe(db.sessions[k - 1])));
assert.ok(K > 0, 'une séance de l\'archive avec une veille complète');
// That day and its previous session only: with the whole archive, a complete previous week or month would draw too.
const barsK = bars.filter(b => b._date === db.sessions[K - 1].date || b._date === db.sessions[K].date), finK = barsK.length;

// 1. Formulas, by hand for H 110, L 90, C 105, O 95.
{
  const f = x => prix(E.outils.niveaux(x, 110, 90, 105, 95));
  const attendu = {
    classique: { PP: 305 / 3, R1: 113.3333333, S1: 93.3333333, R2: 121.6666667, S2: 81.6666667, R3: 133.3333333, S3: 73.3333333 },
    fibonacci: { PP: 305 / 3, R1: 109.3066667, S1: 94.0266667, R2: 114.0266667, S2: 89.3066667, R3: 121.6666667, S3: 81.6666667 },
    camarilla: { PP: 305 / 3, R1: 106.8333333, S1: 103.1666667, R2: 108.6666667, S2: 101.3333333, R3: 110.5, S3: 99.5 },
    woodie: { PP: 102.5, R1: 115, S1: 95, R2: 122.5, S2: 82.5, R3: 135, S3: 75 },
    demark: { PP: 103.75, R1: 117.5, S1: 97.5 }
  };
  for (const [nom, A] of Object.entries(attendu)) {
    const R = f(nom);
    assert.deepEqual(Object.keys(R).sort(), Object.keys(A).sort(), nom + ' : niveaux');
    for (const k in A) assert.ok(Math.abs(R[k] - A[k]) < 1e-6, nom + ' ' + k + ' : ' + R[k] + ' vs ' + A[k]);
  }
  // DeMark switches on the close against the open.
  proche(prix(E.outils.niveaux('demark', 110, 90, 95, 105)).PP, (110 + 180 + 95) / 4, 'DeMark, clôture sous l\'ouverture');
  proche(prix(E.outils.niveaux('demark', 110, 90, 100, 100)).PP, (110 + 90 + 200) / 4, 'DeMark, clôture égale');
}

// 2. Daily on real ES bars: each session carries the pivots of the previous one if that one
// is the previous weekday and covers its session, none otherwise; the first session has none.
{
  const P = E.calcul(g(), defaut);
  assert.equal(P.jour.length, db.sessions.length, 'une période par séance');
  assert.equal(P.jour[0].niv, null, 'pas de veille pour la première séance');
  let i0 = 0;
  db.sessions.forEach((s, k) => {
    assert.equal(P.jour[k].deb, i0, 'début de séance ' + s.date); i0 += s.bars.length;
    assert.equal(P.jour[k].fin, i0 - 1, 'fin de séance ' + s.date);
    if (!k) return;
    if (!veille(k)) return assert.equal(P.jour[k].niv, null, 'veille incomplète ou manquante, rien le ' + s.date);
    const v = hlc(db.sessions[k - 1].bars), R = prix(P.jour[k].niv);
    proche(R.PP, (v.H + v.L + v.C) / 3, 'PP ' + s.date);
    proche(R.R1, 2 * R.PP - v.L, 'R1 ' + s.date);
    proche(R.S3, v.L - 2 * (v.H - R.PP), 'S3 ' + s.date);
  });
}

// 3. RTH only on an ETH chart: the previous session's 09:30-16:00 bars.
{
  const P = E.calcul(g(), avec({ rth: true }));
  const v = hlc(rthDe(db.sessions[K - 1]));
  proche(prix(P.jour[K].niv).PP, (v.H + v.L + v.C) / 3, 'PP sur RTH');
  assert.notEqual(prix(P.jour[K].niv).PP, prix(E.calcul(g(), defaut).jour[K].niv).PP, 'RTH change le résultat');
}

// 4. Footprint-like bars without _date: sessions split where m falls back, daily only.
{
  const sans = bars.map(b => { const c = Object.assign({}, b); delete c._date; return c; });
  const P = E.calcul(g(sans), defaut);
  assert.equal(P.jour.length, db.sessions.length, 'séances retrouvées sans date');
  proche(prix(P.jour[K].niv).PP, prix(E.calcul(g(), defaut).jour[K].niv).PP, 'même PP sans date');
  assert.equal(P.sem.length + P.mois.length, 0, 'ni semaine ni mois sans date');
}

// Synthetic weekday sessions of three bars spread over the ETH session (18:00, 05:30, 16:59 ET), prices drifting with the session index.
const jours = (de, a) => { const out = []; for (let d = new Date(de + 'T00:00:00Z'); d <= new Date(a + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) out.push(d.toISOString().slice(0, 10)); return out; };
const synth = dates => dates.flatMap((date, s) => [0, 690, 1379].map((m, k) => { const b = 100 + 3 * Math.sin(s) + k; return { _date: date, m, o: b, h: b + 2 + (s % 5), l: b - 1 - (s % 3), c: b + 1, v: 1, lv: [] }; }));
// Synthetic one-minute ETH sessions, 1380 bars each, every session at its own price level.
const minutes = dates => dates.flatMap((date, s) => Array.from({ length: 1380 }, (_, m) => { const b = 7000 + 15 * s + 20 * Math.sin(s + m / 200); return { _date: date, m, o: b, h: b + 1, l: b - 1, c: b + 0.25, v: 1, lv: [] }; }));
const de = (B, f) => hlc(B.filter(f));

// 5. Week and month completeness. Sept 1 2026 is a Tuesday, ISO week 36 opens Monday Aug 31.
{
  assert.deepEqual(['2026-09-01', '2026-10-30', '2026-11-02', '2026-02-10'].map(d => E.outils.ouvres('mois', d)), [22, 22, 21, 20], 'jours ouvrés du mois');
  assert.equal(E.outils.ouvres('sem', '2026-09-01'), 5, 'cinq jours ouvrés par semaine');
  assert.deepEqual([['2026-10-16', '2026-10-19'], ['2026-10-19', '2026-10-22'], ['2026-10-22', '2026-10-26'], ['', '2026-10-26']].map(([a, b]) => E.outils.ouvresEntre(a, b)), [0, 2, 1, 0], 'jours ouvrés manquants entre deux séances');

  const B = synth(jours('2026-09-01', '2026-10-16'));
  const P = E.calcul(g(B), defaut);
  assert.deepEqual(Array.from(P.mois, p => p.cle), ['2026-09', '2026-10']);
  const sept = de(B, b => b._date < '2026-10'), oct = prix(P.mois[1].niv);
  proche(oct.PP, (sept.H + sept.L + sept.C) / 3, 'mPP d\'octobre sur septembre complet');
  assert.equal(P.sem[0].cle, '2026-36');
  assert.equal(P.sem[1].niv, null, 'semaine 36 ouverte un mardi : pas de pivots pour la 37');
  const s37 = de(B, b => E.outils.semaine(b._date) === '2026-37');
  proche(prix(P.sem[2].niv).PP, (s37.H + s37.L + s37.C) / 3, 'wPP de la semaine 38');
  assert.ok(P.sem.slice(2).every(p => p.niv), 'toutes les semaines suivantes');

  // Data starting on Sept 2: September is incomplete, October gets no monthly pivots.
  assert.equal(E.calcul(g(B.filter(b => b._date > '2026-09-01')), defaut).mois[1].niv, null, 'mois précédent incomplet : masqué');
}

// 6. Drawing: one segment per level and period, colour of the period, monthly first, current period to the right edge.
{
  rec.length = 0; E.dessine(g(barsK), defaut);
  let T = rec.filter(x => x.k === 'trait');
  assert.equal(T.length, 7, 'veille seule sur une séance visible');
  assert.ok(T.every(t => t.o.couleur === defaut.jourC), 'couleur journalière');
  const x0 = Math.max(finK - 300, finK - db.sessions[K].bars.length);
  assert.ok(T.every(t => t.p[1][0] === 1e6 && t.p[0][0] === x0), 'séance en cours jusqu\'au bord droit');
  assert.equal(T.filter(t => t.o.epaisseur === 1.5).length, 1, 'PP plus épais');
  assert.deepEqual(rec.filter(x => x.k === 'texte').map(x => x.s).sort(), ['PP', 'R1', 'R2', 'R3', 'S1', 'S2', 'S3']);

  // Settings shared with TT 1.0's points-pivots.js: level count, thickness, tick rounding, gutter tags.
  assert.ok(T.every(t => t.p[0][1] % 0.25 === 0), 'niveaux au pas de l\'instrument');
  assert.deepEqual(tags.map(t => t.o.texte).sort(), ['PP', 'R1', 'R2', 'R3', 'S1', 'S2', 'S3'], 'gouttière : période en cours');
  assert.deepEqual(tags.map(t => t.p).sort(), T.map(t => t.p[0][1]).sort(), 'gouttière : mêmes prix que les traits');
  rec.length = 0; tags.length = 0; E.dessine(g(barsK), avec({ niveaux: '1', etiquettes: false }));
  assert.deepEqual(rec.filter(x => x.k === 'texte').map(x => x.s).sort(), ['PP', 'R1', 'S1'], 'R1 et S1 seuls');
  assert.equal(tags.length, 0, 'sans étiquettes de gouttière');
  rec.length = 0; E.dessine(g(barsK), avec({ epais: 2 }));
  assert.deepEqual([...new Set(rec.filter(x => x.k === 'trait').map(t => t.o.epaisseur))].sort(), [2, 3], 'épaisseur, PP 1,5 fois');

  rec.length = 0; E.dessine(g(barsK), avec({ etiq: false }));
  assert.equal(rec.filter(x => x.k === 'texte').length, 0, 'sans étiquettes');
  rec.length = 0; E.dessine(g(barsK), avec({ jour: false }));
  assert.equal(rec.length, 0, 'journalier décoché');

  const B = synth(jours('2026-09-01', '2026-10-16')), n = B.length, debut = B.findIndex(b => b._date === '2026-10-12');
  const col = { jourC: '#000001', semC: '#000002', moisC: '#000003' };
  rec.length = 0; E.dessine(g(B, 'eth', debut), avec(col));
  T = rec.filter(x => x.k === 'trait');
  assert.deepEqual([...new Set(T.map(t => t.o.couleur))], ['#000003', '#000002', '#000001'], 'mois, semaine puis jour');
  assert.equal(T.filter(t => t.o.couleur === '#000003').length, 7, 'mois en cours');
  assert.equal(T.filter(t => t.o.couleur === '#000002').length, 7, 'semaine en cours');
  assert.equal(T.filter(t => t.o.couleur === '#000001').length, 5 * 7, 'cinq séances visibles');
  assert.ok(rec.some(x => x.k === 'texte' && x.s === 'mPP') && rec.some(x => x.k === 'texte' && x.s === 'wR3'), 'préfixes w et m');
  const jour = T.filter(t => t.o.couleur === '#000001');
  assert.ok(jour.slice(0, -7).every(t => t.p[1][0] < n), 'séances passées bornées à leurs barres');

  rec.length = 0; E.dessine(g(B, 'eth', debut), avec({ ...col, sem: false, mois: false, formule: 'demark' }));
  assert.equal(rec.filter(x => x.k === 'trait').length, 5 * 3, 'DeMark : PP, R1, S1');

  rec.length = 0; E.dessine(g(B, 'eth', debut), avec({ ...col, semO: 0.4 }));
  assert.ok(rec.filter(x => x.o.couleur === '#000002').every(x => x.o.opacite === 0.4), 'opacité hebdo, trait et étiquette');
  assert.ok(rec.filter(x => x.o.couleur !== '#000002').every(x => x.o.opacite === 1), 'autres périodes opaques');

  // Settings panel: one sub-section per period, opened by a checkbox, then its colour and opacity.
  assert.deepEqual(Array.from(E.reglages.filter(x => x.type === 'check'), x => x.k), ['rth', 'etiquettes', 'etiq', 'jour', 'sem', 'mois']);
  assert.deepEqual(['jour', 'sem', 'mois'].map(k => E.reglages[E.reglages.findIndex(x => x.k === k) + 1].k), ['jourC', 'semC', 'moisC']);
  assert.deepEqual(['jour', 'sem', 'mois'].map(k => E.reglages[E.reglages.findIndex(x => x.k === k) + 2].k), ['jourO', 'semO', 'moisO']);
}

// 7. Incremental: the last known bar grows, then a new session opens; same pivots as from scratch.
{
  const B = synth(jours('2026-09-01', '2026-10-16')), e = B.findIndex(b => b._date === '2026-10-16') - 1;
  const plein = B.slice(0, e + 2); plein[e] = Object.assign({}, B[e], { h: 200 });
  const sur = (bs, sym) => Object.assign(g(bs), { sym });
  E.calcul(sur(B.slice(0, e + 1), 'INC'), defaut);
  const t0 = performance.now(), P = E.calcul(sur(plein, 'INC'), defaut), pas = performance.now() - t0;
  const veille = hlc(plein.filter(b => b._date === '2026-10-15'));
  assert.equal(veille.H, 200);
  proche(prix(P.jour[P.jour.length - 1].niv).PP, (veille.H + veille.L + veille.C) / 3, 'barre grossie reprise');
  assert.deepEqual(JSON.parse(JSON.stringify(P)), JSON.parse(JSON.stringify(E.calcul(sur(plein, 'NEUF'), defaut))), 'incrémental = calcul complet');
  assert.ok(pas < 1, 'nouvelle barre en moins d\'une ms : ' + pas.toFixed(3));
}

// 8. Budget: one-minute ETH sessions as deep as TT's ES history (19 sessions), cold compute once, then cached frames.
{
  const B = minutes(jours('2026-09-22', '2026-10-16'));
  const G = Object.assign(g(B), { sym: 'MES' }), r = avec({ formule: 'fibonacci' });
  const t0 = performance.now(); E.dessine(G, r); const froid = performance.now() - t0;
  const t1 = performance.now(); for (let k = 0; k < 50; k++) E.dessine(G, r); const chaud = (performance.now() - t1) / 50;
  assert.ok(froid < 8 && chaud < 1, 'budget 8 ms, mesuré froid ' + froid.toFixed(2) + ' chaud ' + chaud.toFixed(3));
  const P = E.calcul(g(), defaut), ref = prix(P.jour[K].niv);
  console.log('OK', N, 'barres ES,', db.sessions.length, 'séances,', P.jour.filter(p => p.niv).length, 'avec pivots | PP du', db.sessions[K].date, ref.PP.toFixed(2), 'R1', ref.R1.toFixed(2), 'S1', ref.S1.toFixed(2),
    '|', B.length, 'barres synthétiques, froid', froid.toFixed(2), 'ms, chaud', chaud.toFixed(3), 'ms');
}

// 9. Incomplete previous session: no pivots from a session cut at its start or end (history
// starting mid-session, tick history still loading), an early holiday close still counts.
{
  const d = jours('2026-10-05', '2026-10-08'), B = minutes(d);
  const sauf = f => B.filter(b => b._date !== d[1] || f(b));
  const jour = (bs, r = defaut) => E.calcul(Object.assign(g(bs), { sym: 'CPL' }), r).jour;
  assert.ok(jour(B).slice(1).every(p => p.niv), 'séances pleines : pivots partout');
  let J = jour(sauf(b => b.m >= 300));
  assert.ok(J[1].niv && !J[2].niv && J[3].niv, 'veille commencée à 23:00 : rien');
  J = jour(sauf(b => b.m < 600));
  assert.equal(J[2].niv, null, 'veille arrêtée à 03:59 : rien');
  J = jour(sauf(b => b.m < 1200));
  const v = hlc(B.filter(b => b._date === d[1] && b.m < 1200));
  proche(prix(J[2].niv).PP, (v.H + v.L + v.C) / 3, 'clôture anticipée à 14:00 : pivots gardés');
  const rth = sauf(b => b.m < 1050 || b.m >= 1320);
  assert.ok(jour(rth)[2].niv && !jour(rth, avec({ rth: true }))[2].niv, 'RTH seul : veille coupée à 11:30 masquée');
  assert.deepEqual([[0, 1380], [1379, 1380]].map(([a, b]) => E.outils.complete({ O: 1, m0: a, m1: b - 1 }, [0, b])), [true, false], 'complete()');

  // A week holding an incomplete session gives no pivots to the next one.
  const S = synth(jours('2026-09-07', '2026-10-02')), coupe = S.filter(b => !(b._date === '2026-09-16' && b.m > 0));
  const sem = E.calcul(Object.assign(g(coupe), { sym: 'SEM' }), defaut).sem;
  assert.deepEqual(Array.from(sem, p => p.cle + ':' + !!p.niv), ['2026-37:false', '2026-38:true', '2026-39:false', '2026-40:true'], 'semaine 38 entamée : pas de pivots pour la 39');
}

// 10. Bars inserted before the last one read (tick history filling a missing day): the cache
// starts over and gives what a fresh computation gives, no ghost sessions.
{
  const d = jours('2026-10-05', '2026-10-09'), B = minutes(d), trou = B.filter(b => b._date !== d[2]);
  const sur = bs => Object.assign(g(bs), { sym: 'INS' });
  E.calcul(sur(trou), defaut);
  const P = E.calcul(sur(B), defaut);
  assert.deepEqual(Array.from(P.jour, p => p.cle + ':' + p.deb), d.map((_, k) => 'j' + k + ':' + 1380 * k), 'séances retrouvées après insertion');
  assert.deepEqual(JSON.parse(JSON.stringify(P)), JSON.parse(JSON.stringify(E.calcul(Object.assign(g(B), { sym: 'NEUF2' }), defaut))), 'insertion = calcul complet');
  // Same bar count, other bars (a day filled in, the last one dropped): the cache must not serve the old result.
  const d6 = jours('2026-10-05', '2026-10-12'), C = minutes(d6), avant = C.filter(b => b._date !== d6[2]), apres = C.filter(b => b._date !== d6[5]);
  E.calcul(sur(avant), defaut);
  assert.deepEqual(JSON.parse(JSON.stringify(E.calcul(sur(apres), defaut))), JSON.parse(JSON.stringify(E.calcul(Object.assign(g(apres), { sym: 'NEUF3' }), defaut))), 'même nombre de barres, autre contenu');
}

// 11. Missing data: a weekday missing between two loaded sessions (tick history without TT's filler
// bars, footprint), TT's filler block for a missing day, a week or month short of one weekday.
{
  const d = jours('2026-10-05', '2026-10-16'), B = minutes(d), sans = jour => B.filter(b => b._date !== jour);
  // A symbol per chart: two charts with the same bar count and the same end bars share the cache key.
  let nc = 0;
  const jour = bs => E.calcul(Object.assign(g(bs), { sym: 'MQ' + nc++ }), defaut).jour;
  // Wednesday Oct 7 missing: Thursday gets nothing from Tuesday, Friday gets Thursday's pivots.
  let J = jour(sans('2026-10-07'));
  assert.deepEqual(Array.from(J, p => p.debut + ':' + !!p.niv).slice(1, 4), ['2026-10-06:true', '2026-10-08:false', '2026-10-09:true'], 'mercredi manquant : rien jeudi');
  // Monday after a weekend is contiguous; Monday after a missing Friday is not.
  J = jour(sans('2026-10-09'));
  assert.equal(J.find(p => p.debut === '2026-10-12').niv, null, 'vendredi manquant : rien lundi');
  assert.ok(jour(B).find(p => p.debut === '2026-10-12').niv, 'week-end : lundi garde ses pivots');
  // Footprint bars carry no _date; TT puts the session date in _sd, which is enough to see the gap.
  const fp = sans('2026-10-07').map(b => { const c = Object.assign({ _sd: b._date }, b); delete c._date; return c; });
  J = jour(fp);
  assert.deepEqual(Array.from(J, p => !!p.niv).slice(1, 4), [true, false, true], 'footprint : mercredi manquant vu par _sd');
  assert.equal(E.calcul(Object.assign(g(fp), { sym: 'MQF2' }), defaut).sem.length, 0, 'footprint : toujours ni semaine ni mois');
  // TT's filler block for a missing day: bars dated that day, m 0, _trou, no levels.
  const trou = B.filter(b => b._date < '2026-10-07').concat(Array.from({ length: 8 }, () => ({ _trou: true, _date: '2026-10-07', m: 0, o: 7000, h: 7000, l: 7000, c: 7000, lv: [] })), B.filter(b => b._date > '2026-10-07'));
  J = jour(trou);
  assert.deepEqual(Array.from(J, p => p.debut + ':' + !!p.niv).slice(2, 4), ['2026-10-07:true', '2026-10-08:false'], 'bloc de comblement : rien le lendemain');
  // Weeks: one complete (Oct 5-9), the next one short of a day, mid-week, Friday or Monday.
  const S = synth(jours('2026-10-05', '2026-10-30')), sem = bs => Array.from(E.calcul(Object.assign(g(bs), { sym: 'SM' + nc++ }), defaut).sem, p => p.cle + ':' + !!p.niv);
  assert.deepEqual(sem(S), ['2026-41:false', '2026-42:true', '2026-43:true', '2026-44:true'], 'semaines pleines');
  for (const manque of ['2026-10-14', '2026-10-16', '2026-10-12'])
    assert.deepEqual(sem(S.filter(b => b._date !== manque)), ['2026-41:false', '2026-42:true', '2026-43:false', '2026-44:true'], 'semaine 42 sans le ' + manque + ' : rien pour la 43');
  assert.deepEqual([sem(B), sem(trou)], [['2026-41:false', '2026-42:true'], ['2026-41:false', '2026-42:false']], 'semaine avec un bloc de comblement : rien pour la suivante');
  // Months: September complete gives October its pivots, unless a September weekday is missing.
  const M = synth(jours('2026-09-01', '2026-10-09')), mois = bs => E.calcul(Object.assign(g(bs), { sym: 'MO' + nc++ }), defaut).mois[1].niv;
  assert.ok(mois(M), 'septembre complet');
  assert.equal(mois(M.filter(b => b._date !== '2026-09-15')), null, 'septembre sans le 15 : rien en octobre');
  assert.equal(mois(M.filter(b => b._date !== '2026-09-30')), null, 'septembre sans son dernier jour : rien en octobre');
  // A full CME closure (Good Friday 2026-04-03, TT's calendar) is no missing day: Monday keeps Thursday's pivots,
  // the short week and April without it are complete.
  assert.deepEqual([E.outils.ouvres('mois', '2026-04-10'), E.outils.ouvres('sem', '2026-04-01'), E.outils.ouvres('sem', '2027-12-22'), E.outils.ouvresEntre('2026-04-02', '2026-04-06')], [21, 4, 4, 0], 'fermetures du CME');
  const P = jours('2026-03-30', '2026-05-08').filter(d => d !== '2026-04-03');
  assert.ok(jour(minutes(P.slice(0, 6))).find(p => p.debut === '2026-04-06').niv, 'lundi après le Vendredi saint : pivots du jeudi');
  assert.ok(sem(synth(P.slice(0, 10))).includes('2026-15:true'), 'semaine du Vendredi saint complète');
  const MG = E.calcul(Object.assign(g(synth(P)), { sym: 'GF' }), defaut).mois;
  assert.ok(MG[1].niv === null && MG[2].cle === '2026-05' && MG[2].niv, 'mars partiel : rien en avril ; avril sans le Vendredi saint complet : pivots de mai');
}

// 6c. A reduced session (Labor Day, Thanksgiving: the CME closes at 13:00 ET, last bar at minute 1139) is complete,
//     read in TT's calendar (feriesUS type `reduit`): its week gives pivots. The same last bar on an ordinary day masks.
{
  assert.deepEqual([E.outils.finSeance('2026-09-07', 1380), E.outils.finSeance('2026-09-08', 1380), E.outils.finSeance('2026-11-26', 390)], [1140, 1380, 210], 'fin de séance écourtée');
  const court = (B, date) => B.map(b => b._date === date && b.m === 1379 ? Object.assign({}, b, { m: 1139 }) : b);
  const B = synth(jours('2026-09-01', '2026-09-14')), w38 = E.outils.semaine('2026-09-14');
  assert.ok(E.calcul(Object.assign(g(court(B, '2026-09-07'), 'eth', 0), { sym: 'LD1' }), defaut).sem.find(w => w.cle === w38).niv, 'Labor Day fini à 12:59 ET : semaine 37 complète, pivots de la 38');
  assert.equal(E.calcul(Object.assign(g(court(B, '2026-09-08'), 'eth', 0), { sym: 'LD2' }), defaut).sem.find(w => w.cle === w38).niv, null, 'jour ordinaire fini à 12:59 ET : semaine masquée');
}

// 6d. CME early closes on two-hour candles: 13:00 ET on Thanksgiving, 13:15 the day after and on Dec 24 (Dec 25 is
// closed), so the last candle opens at minute 1080. The session is whole; an ordinary day ending there is cut.
{
  const deuxH = (dates, fins) => minutes(dates).filter(b => b.m % 120 === 0 && b.m < (fins[b._date] || 1380));
  const lit = (B, sym) => { const P = E.calcul(Object.assign(g(B, 'eth', 0), { sym, tf: 120 }), defaut); return { jour: d => P.jour.find(p => p.date === d).niv, sem: d => P.sem.find(p => p.cle === E.outils.semaine(d)).niv }; };
  const nov = jours('2026-11-16', '2026-12-01'), fetes = { '2026-11-26': 1140, '2026-11-27': 1155 };
  const N2 = lit(deuxH(nov, fetes), 'EC1'), D2 = lit(deuxH(jours('2026-12-14', '2026-12-29').filter(d => d !== '2026-12-25'), { '2026-12-24': 1155 }), 'EC2');
  assert.ok(N2.jour('2026-11-27') && N2.jour('2026-11-30') && N2.sem('2026-11-30'), 'Thanksgiving et lendemain en 2H : pivots du jour et de la semaine suivante');
  assert.ok(D2.jour('2026-12-28') && D2.sem('2026-12-28'), '24 décembre en 2H : pivots du 28 et de sa semaine');
  const X2 = lit(deuxH(nov, Object.assign({ '2026-11-24': 1155 }, fetes)), 'EC3');
  assert.ok(X2.jour('2026-11-25') === null && X2.sem('2026-11-30') === null, 'jour ordinaire coupé à 13:15 en 2H : masqué');
}

// 7. Completion from the files: a tick chart holding only its last sessions gets the previous day, week
//    and month from the candles' minute file, then from the hub's per-day gzip archive for older days;
//    masked while a file is in flight, and when a day is missing or incomplete there.
{
  const zlib = await import('node:zlib');
  const FICHIERS = {}, HISTS = {}, attente = [], appels = [];
  // The gzip archive goes through web streams: give the pending reads a few turns of the loop.
  const servir = async () => { while (attente.length) attente.shift()(); for (let k = 0; k < 10; k++) await new Promise(r => setTimeout(r, 2)); };
  const defs2 = [];
  vm.runInContext(SRC, vm.createContext({ HFQExt: { etude(d) { defs2.push(d); return true; }, redessiner() {} }, console, HFQSessions, Blob, Response, DecompressionStream, setTimeout,
    HFQSymGuard: { histFile: (t, s) => t + '_' + s + '.json' },
    fetch(f) { appels.push(f); return new Promise(ok => attente.push(() => ok(f.endsWith('.json.gz')
      ? (f in HISTS ? { ok: true, arrayBuffer: async () => zlib.gzipSync(Buffer.from(JSON.stringify(HISTS[f]))) } : { ok: false })
      : { ok: true, json: () => FICHIERS[f] }))); } }));
  const F = defs2[0];
  // One-minute sessions as the files hold them.
  const fichier = dates => ({ sessions: minutes(dates).reduce((S, b) => { (S.at(-1) && S.at(-1).date === b._date ? S.at(-1) : (S.push({ date: b._date, bars: [] }), S.at(-1))).bars.push(b); return S; }, []) });
  // The hub's archive is cut by UTC calendar day, not by session: the eve's 18:00 ET opening lands in the eve's file and
  // a day's file ends with the first hours of the next session. One file per UTC day the sessions touch (EDT until
  // 2026-11-01, EST after), `incomplets` the days flagged complete:false.
  const t18 = date => { const [y, mo, d] = date.split('-').map(Number); return Date.UTC(y, mo - 1, d - 1, date < '2026-11-01' ? 22 : 23, 0) / 1000; };
  const archives = (sessions, incomplets = []) => { const F = {}; for (const s of sessions) for (const b of s.bars) { const t = t18(s.date) + 60 * b.m, day = new Date(t * 1000).toISOString().slice(0, 10); (F[day] ??= { day, complete: !incomplets.includes(day), bars: [] }).bars.push({ t, o: b.o, h: b.h, l: b.l, c: b.c, v: 0, ladder: (b.lv || []).map(l => [l[0], l[1], l[2], 0]) }); } return F; };
  const enHists = (sym, F) => Object.fromEntries(Object.entries(F).map(([d, f]) => ['/_hist/profile_' + sym + '_' + d + '.json.gz', f]));
  assert.deepEqual([...F.outils.joursDe('mois', '2026-11-04')].slice(0, 2), ['2026-11-02', '2026-11-03'], 'jours ouvrés du mois');
  assert.equal(F.outils.joursAvant('mois', '2026-11-04').at(-1), '2026-10-30', 'le mois d\'avant finit le 30 octobre');
  assert.deepEqual([...F.outils.joursAvant('sem', '2026-11-04')], ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30'], 'la semaine d\'avant');
  assert.deepEqual([...F.outils.joursAvant('jour', '2026-11-02')], ['2026-10-30'], 'la veille ouvrée d\'un lundi');
  assert.equal(F.outils.minuteET(Date.UTC(2026, 8, 30, 22, 0) / 1000), 0, '18:00 EDT : minute 0');
  assert.equal(F.outils.minuteET(Date.UTC(2026, 10, 3, 23, 0) / 1000), 0, '18:00 EST : minute 0');
  assert.equal(F.outils.minuteET(Date.UTC(2026, 9, 1, 20, 59) / 1000), 1379, '16:59 EDT : minute 1379');

  const octobre = fichier(jours('2026-10-01', '2026-10-30')), nov = synth(jours('2026-11-02', '2026-11-04'));
  // The minute file starts on 2 October, the archive holds 1 October.
  FICHIERS['_footprint_eth_T9.json'] = { sessions: octobre.sessions.slice(1) };
  // The eve's file (30 September) opens the session of 1 October; the 1 October file ends with the evening of the 2nd.
  const F9 = enHists('T9', archives(octobre.sessions.slice(0, 2)));
  assert.ok(F9['/_hist/profile_T9_2026-09-30.json.gz'] && F9['/_hist/profile_T9_2026-10-01.json.gz'].bars.at(-1).t > t18('2026-10-02'), 'fixture : jours calendaires UTC');
  Object.assign(HISTS, F9);
  const G = Object.assign(g(nov), { sym: 'T9', tf: '1000t' });
  let P = F.calcul(G, defaut);
  assert.deepEqual([P.mois[0].niv, P.sem[0].niv, P.jour[0].niv], [null, null, null], 'fichiers pas encore lus : masqué');
  // The archive is asked only once the minute file is read: one round per file, as the chart redraws in TT.
  const lire = async (X, G, r) => { for (let k = 0; k < 3; k++) { X.calcul(G, r); await servir(); } return X.calcul(G, r); };
  P = await lire(F, G, defaut);
  const barsDe = f => octobre.sessions.filter(f).flatMap(s => s.bars);
  const oct = hlc(barsDe(() => true)), s44 = hlc(barsDe(s => s.date >= '2026-10-26')), v = hlc(barsDe(s => s.date === '2026-10-30'));
  proche(prix(P.mois[0].niv).PP, (oct.H + oct.L + oct.C) / 3, 'mPP de novembre sur octobre entier, 1er octobre lu dans l\'archive');
  proche(prix(P.sem[0].niv).PP, (s44.H + s44.L + s44.C) / 3, 'wPP de la semaine 45 sur la 44, lue dans le fichier minute');
  proche(prix(P.jour[0].niv).PP, (v.H + v.L + v.C) / 3, 'PP du 2 novembre sur le 30 octobre');
  assert.ok(P.jour[1].niv && P.jour[2].niv, 'les séances suivantes gardent leurs pivots du graphe');
  assert.ok(appels.filter(f => f.endsWith('.json.gz')).length === 2, 'deux fichiers demandés à l\'archive : la veille et le jour');
  // Chart joined on Wednesday: its week and its first session come from the files for the next periods.
  const mer = Object.assign(g(nov.filter(b => b._date >= '2026-11-04')), { sym: 'T9', tf: '1000t' });
  P = await lire(F, mer, defaut);
  proche(prix(P.sem[0].niv).PP, (s44.H + s44.L + s44.C) / 3, 'mercredi seul : semaine 44 par les fichiers');
  // RTH only: file bars outside 09:30-16:00 are left out.
  const octR = hlc(barsDe(() => true).filter(b => b.m >= 930 && b.m < 1320));
  proche(prix((await lire(F, G, avec({ rth: true }))).mois[0].niv).PP, (octR.H + octR.L + octR.C) / 3, 'RTH seul sur les fichiers');
  // An incomplete archive day masks the month; a missing one too.
  const defs3 = [];
  const charger = (hists) => { const d = []; vm.runInContext(SRC, vm.createContext({ HFQExt: { etude(x) { d.push(x); return true; }, redessiner() {} }, console, HFQSessions, Blob, Response, DecompressionStream, setTimeout,
    HFQSymGuard: { histFile: (t, s) => t + '_' + s + '.json' },
    fetch(f) { return new Promise(ok => attente.push(() => ok(f.endsWith('.json.gz') ? (f in hists ? { ok: true, arrayBuffer: async () => zlib.gzipSync(Buffer.from(JSON.stringify(hists[f]))) } : { ok: false }) : { ok: true, json: () => FICHIERS[f] }))); } })); return d[0]; };
  for (const [nom, hists] of [['incomplet', enHists('T9', archives(octobre.sessions.slice(0, 2), ['2026-10-01']))], ['absent', {}]]) {
    const X = charger(hists), Q = await lire(X, G, defaut);
    assert.equal(Q.mois[0].niv, null, '1er octobre ' + nom + ' : mois masqué');
    assert.ok(Q.sem[0].niv && Q.jour[0].niv, nom + ' : semaine et veille, dans le fichier minute, tracées');
  }
  const enSeances = B => ({ sessions: B.reduce((S, b) => { (S.at(-1) && S.at(-1).date === b._date ? S.at(-1) : (S.push({ date: b._date, bars: [] }), S.at(-1))).bars.push(b); return S; }, []) });
  const novM = minutes(jours('2026-11-02', '2026-11-04'));
  // Chart's first session joined at 14:00 ET, the minute file holding that day up to 13:59 only: neither covers the
  // session, so the next one gets nothing (a file day cut hours before the close passed for complete).
  FICHIERS['_footprint_eth_TQ.json'] = enSeances(novM.filter(b => b._date > '2026-11-02' || b.m < 1200));
  const Pq = await lire(charger({}), Object.assign(g(novM.filter(b => b._date > '2026-11-02' || b.m >= 1200)), { sym: 'TQ', tf: '1000t' }), defaut);
  assert.equal(Pq.jour[1].niv, null, 'jour du fichier arrêté 3 h avant la clôture : rien');
  // Week joined on Tuesday, Monday in the minute file, Wednesday missing then inserted in the chart: computed again.
  const W = synth(jours('2026-11-02', '2026-11-09')), FW = charger({}), GW = B => Object.assign(g(B), { sym: 'TW', tf: '1000t' });
  FICHIERS['_footprint_eth_TW.json'] = enSeances(W.filter(b => b._date === '2026-11-02'));
  assert.equal((await lire(FW, GW(W.filter(b => b._date !== '2026-11-02' && b._date !== '2026-11-04')), defaut)).sem[1].niv, null, 'mercredi manquant : rien');
  const s45 = hlc(W.filter(b => b._date < '2026-11-09'));
  proche(prix((await lire(FW, GW(W.filter(b => b._date !== '2026-11-02')), defaut)).sem[1].niv).PP, (s45.H + s45.L + s45.C) / 3, 'mercredi inséré : semaine 45 entière');
  // RTH chart: minute file of RTH sessions (m from 09:30), the archive's ETH day cut to 09:30-16:00 (before, the whole
  // ETH day of 1 October went into October's pivots).
  const rth = B => B.filter(b => b.m >= 930 && b.m < 1320).map(b => Object.assign({}, b, { m: b.m - 930 }));
  const octM = octobre.sessions.flatMap(s => s.bars);
  FICHIERS['_footprint_T9.json'] = enSeances(rth(octM.filter(b => b._date > '2026-10-01')));
  // 1 October in the archive with a low at 19:40 ET, outside RTH: it must not reach October's pivots.
  const creux = { date: '2026-10-01', bars: octobre.sessions[0].bars.map(b => b.m === 100 ? Object.assign({}, b, { l: b.l - 500 }) : b) };
  const oR = hlc(rth(octM));
  proche(prix((await lire(charger(enHists('T9', archives([creux, octobre.sessions[1]]))), Object.assign(g(rth(novM), 'rth'), { sym: 'T9', tf: '1000t' }), defaut)).mois[0].niv).PP, (oR.H + oR.L + oR.C) / 3, 'graphe RTH : 1er octobre de l\'archive ramené à 09:30-16:00');
}

// 12. A whole week or month absent from the chart gives nothing to the next one, never the pivots of the one before
// the gap. A missing day TT fills in place (filler bars become real, same count, same last bar) is computed again;
// the replay's provisional candle (_trou and _enCours) turning real does not start everything over.
{
  const S = synth(jours('2026-10-05', '2026-10-30')).filter(b => b._date < '2026-10-12' || b._date > '2026-10-16');
  assert.deepEqual(Array.from(E.calcul(g(S), defaut).sem, p => p.cle + ':' + !!p.niv), ['2026-41:false', '2026-43:false', '2026-44:true'], 'semaine 42 absente : rien pour la 43');
  const M = synth(jours('2026-09-01', '2026-12-04')).filter(b => !b._date.startsWith('2026-10'));
  assert.deepEqual(Array.from(E.calcul(g(M), defaut).mois, p => p.cle + ':' + !!p.niv), ['2026-09:false', '2026-11:false', '2026-12:true'], 'octobre absent : rien pour novembre');
  const B = minutes(jours('2026-10-05', '2026-10-12')).filter(b => b.m % 120 === 0);
  const trou = B.map(b => b._date === '2026-10-07' ? Object.assign({}, b, { _trou: true }) : b);
  const lit = (X, sym = 'TROU') => JSON.parse(JSON.stringify(E.calcul(Object.assign(g(X), { sym, tf: 120 }), defaut)));
  assert.equal(lit(trou).jour[3].niv, null, 'mercredi comblé : rien jeudi');
  assert.deepEqual(lit(B), lit(B, 'TROU2'), 'comblement remplacé sur place : calcul neuf');
  const der = Object.assign({}, B.at(-1), { m: B.at(-1).m + 120 }), G = X => Object.assign(g(X), { sym: 'TROU3', tf: 120 });
  const R1 = E.calcul(G(B.concat([Object.assign({}, der, { _trou: true, _enCours: true })])), defaut);
  assert.equal(E.calcul(G(B.concat([der])), defaut), R1, 'bougie provisoire du rejeu devenue réelle : cache gardé');
}

