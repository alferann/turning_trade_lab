// Self-check for extensions/vwap_precedent.js: the prior session's VWAP on real ES bars baked by Turning Trade,
// cross-checked against extensions/vwap_pro.js loaded in the same bench (pdVWAP, pwVWAP, pmVWAP equal to the last
// DVWAP, wVWAP, mVWAP point of the previous period, source auto); weeks, months, completeness, early closes, cache,
// footprint and completion from the files on synthetic sessions (the archive changes as TT rewrites it, so nothing
// below depends on which days it holds).
// Run: node tests/vwap_precedent_test.mjs   (from the repo root; TT_DATA overrides the data folder)
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RACINE, 'extensions/vwap_precedent.js'), 'utf8');
const SRC_PRO = fs.readFileSync(path.join(RACINE, 'extensions/vwap_pro.js'), 'utf8');
// TT's market calendar (hfq-sessions.js): full CME closures (New Year, Good Friday, Christmas) are no missing day.
const HFQSessions = (() => { const c = {}; vm.runInContext(fs.readFileSync(path.join(process.env.TT_PAYLOAD || '/usr/lib/TurningTrade Terminal/payload', 'hfq-sessions.js'), 'utf8'), vm.createContext(c)); return c.HFQSessions; })();
const DB = path.join(process.env.TT_DATA || path.join(process.env.HOME, '.local/share/TurningTrade'), '_footprint_db_rec_ES.json');

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
const bars = [];
for (const s of db.sessions) for (const b of s.bars) bars.push(Object.assign({ _date: s.date, v: (b.lv || []).reduce((a, l) => a + (l[1] || 0) + (l[2] || 0), 0) }, b));
const N = bars.length;

const defs = [];
vm.runInContext(SRC, vm.createContext({ HFQExt: { etude(d) { defs.push(d); return true; } }, console, HFQSessions }));
assert.equal(defs.length, 1);
const E = defs[0];
assert.equal(E.id, 'vwap_precedent', 'id stable');
assert.equal(E.nom, 'VWAP précédent');
assert.equal(E.famille, 'Niveaux');
assert.deepEqual([...E.graphes], ['bougies', 'footprint']);
const defaut = Object.fromEntries(E.reglages.map(x => [x.k, x.defaut]));
const avec = o => Object.assign({}, defaut, o);

// VWAP Pro in its own context, its six instances: A daily, C weekly, D monthly, source auto by default.
const pros = [];
vm.runInContext(SRC_PRO, vm.createContext({ HFQExt: { etude(d) { pros.push(d); return true; } }, console, HFQSessions }));
const PRO = Object.fromEntries([['jour', 'vwap-pro-a'], ['sem', 'vwap-pro-c'], ['mois', 'vwap-pro-d']].map(([t, id]) => {
  const d = pros.find(x => x.id === id), r = Object.fromEntries(d.reglages.map(x => [x.k, x.defaut]));
  assert.equal(r.src, 'auto', id + ' : source auto par défaut');
  return [t, G => d.calcul(G, r)];
}));

const niveaux = e => !e || !e.length ? { n: 0, prix: () => 0, bid: () => 0, ask: () => 0 } : { n: e.length, prix: k => e[k][0], bid: k => e[k][1] || 0, ask: k => e[k][2] || 0 };
const rec = [], tags = [];
let nsym = 0;
const g = (B = bars, seance = 'eth', premiere = B.length - 300, sym = 'S' + nsym++) => ({ n: B.length, premiere, derniere: B.length - 1, tick: 0.25, seance, sym, tf: 1, echelle: 1,
  cadre: { gauche: 0, droite: 1e6, haut: 0, bas: 500 }, barre: i => B[i] || null, niveaux: i => niveaux(B[i] && B[i].lv), x: i => i, y: v => v,
  trait(p, o) { rec.push({ k: 'trait', p, o }); }, texte(x, y, s, o) { rec.push({ k: 'texte', x, y, s, o }); }, ligne() {}, zone() {}, etiquette(p, o) { tags.push({ p, o }); } });

const proche = (a, b, msg) => assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-6, msg + ' : ' + a + ' vs ' + b);
// Brute-force VWAP, source auto: per-price volume (bid + ask) when the bar has levels, else (H+L+C)/3 × volume; filler bars skipped.
const brute = bs => { let V = 0, PV = 0; for (const b of bs) { if (b._trou) continue; if (b.lv && b.lv.length) for (const [p, bid, ask] of b.lv) { V += bid + ask; PV += p * (bid + ask); } else { V += b.v || 0; PV += (b.h + b.l + b.c) / 3 * (b.v || 0); } } return PV / V; };
// Same rule as the study on a one-minute ETH session: bars from the first hour to 4 h before its end (CME early close included).
const complete = s => s.bars.length > 0 && s.bars[0].m <= 60 && s.bars[s.bars.length - 1].m >= E.outils.finSeance(s.date, 1380) - 240;
const contigus = (a, b) => E.outils.ouvresEntre(a, b) === 0;
const veille = k => k > 0 && complete(db.sessions[k - 1]) && contigus(db.sessions[k - 1].date, db.sessions[k].date);

// Synthetic weekday sessions; each bar has two price levels, every seventh minute none (then (H+L+C)/3 × v).
const jours = (de, a) => { const out = []; for (let d = new Date(de + 'T00:00:00Z'); d <= new Date(a + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) out.push(d.toISOString().slice(0, 10)); return out; };
const barre = (date, s, m) => { const b = 7000 + 15 * s + 20 * Math.sin(s + m / 200), p = Math.round(b * 4) / 4; return { _date: date, m, o: b, h: b + 1, l: b - 1, c: b + 0.25, v: 6 + (m % 4), lv: m % 7 === 3 ? [] : [[p - 0.25, 1 + (m % 3), 2], [p, 3, 1 + (m % 5)]] }; };
// One-minute ETH sessions, 1380 bars each.
const minutes = dates => dates.flatMap((date, s) => Array.from({ length: 1380 }, (_, m) => barre(date, s, m)));
// Three bars per session (18:00, 05:30, 16:59 ET): enough to cover the session, cheap for months of data.
const synth = dates => dates.flatMap((date, s) => [0, 690, 1379].map(m => barre(date, s + m / 1000, m)));
const versFp = B => B.map(b => { const c = Object.assign({ _sd: b._date }, b); delete c._date; return c; });
const T = { jour: 'pdVWAP', sem: 'pwVWAP', mois: 'pmVWAP' };

// 1. Daily on real ES bars: each session carries the VWAP of the previous one if that one is the previous weekday and
// covers its session, nothing otherwise; equal to VWAP Pro's last DVWAP point of the previous session.
let controles = 0;
{
  const G = g(), P = E.calcul(G, defaut), C = PRO.jour(G);
  assert.equal(P.jour.length, db.sessions.length, 'une période par séance');
  assert.equal(P.jour[0].niv, null, 'pas de veille pour la première séance');
  let i0 = 0;
  db.sessions.forEach((s, k) => {
    assert.equal(P.jour[k].deb, i0, 'début de séance ' + s.date); i0 += s.bars.length;
    if (!k) return;
    if (!veille(k)) return assert.equal(P.jour[k].niv, null, 'veille incomplète ou manquante, rien le ' + s.date);
    proche(P.jour[k].niv, brute(bars.slice(P.jour[k - 1].deb, P.jour[k].deb)), 'pdVWAP ' + s.date);
    proche(P.jour[k].niv, C.vwap[P.jour[k].deb - 1], 'pdVWAP = dernier DVWAP de VWAP Pro, ' + s.date);
    controles++;
  });
  // Weeks and months the archive holds whole, if any: same as VWAP Pro's last point of the previous one.
  for (const t of ['sem', 'mois']) {
    const W = PRO[t](G);
    for (const p of P[t]) if (p.niv !== null && p.deb > 0) { proche(p.niv, W.vwap[p.deb - 1], t + ' ' + p.cle + ' = VWAP Pro'); controles++; }
  }
}

// 2. Weeks and months on synthetic sessions, candles then footprint (session date in _sd): each level equals VWAP Pro's
// last point of the previous period and the brute VWAP of its bars. Sept 1 2026 is a Tuesday: ISO week 36 opens
// Monday Aug 31, so September is whole from Sept 1 but week 36 is not.
{
  const B = synth(jours('2026-09-01', '2026-11-13'));
  for (const [nom, X] of [['bougies', B], ['footprint', versFp(B)]]) {
    const G = g(X), P = E.calcul(G, defaut);
    assert.deepEqual(Array.from(P.mois, p => p.cle + ':' + (p.niv !== null)), ['2026-09:false', '2026-10:true', '2026-11:true'], nom + ' : mois');
    assert.equal(P.sem[0].cle, '2026-36');
    assert.deepEqual(Array.from(P.sem, p => p.niv !== null), [false, false, ...Array(P.sem.length - 2).fill(true)], nom + ' : semaine 36 entamée, rien pour la 37, puis toutes');
    for (const t of ['jour', 'sem', 'mois']) {
      const W = PRO[t](G);
      P[t].forEach((p, k) => {
        if (p.niv === null) return;
        proche(p.niv, W.vwap[p.deb - 1], nom + ' ' + T[t] + ' ' + p.cle + ' = dernier point de VWAP Pro');
        proche(p.niv, brute(B.slice(P[t][k - 1].deb, p.deb)), nom + ' ' + T[t] + ' ' + p.cle + ' brut');
        controles++;
      });
    }
  }
  // Data starting on Sept 2: September is incomplete, October gets nothing.
  assert.equal(E.calcul(g(B.filter(b => b._date > '2026-09-01')), defaut).mois[1].niv, null, 'mois précédent incomplet : masqué');
}

// 3. Incomplete previous session: nothing from a session cut at its start or end; an early close at 14:00 still counts.
{
  const d = jours('2026-10-05', '2026-10-08'), B = minutes(d);
  const sauf = f => B.filter(b => b._date !== d[1] || f(b));
  const jour = bs => E.calcul(g(bs), defaut).jour;
  assert.ok(jour(B).slice(1).every(p => p.niv !== null), 'séances pleines : niveau partout');
  let J = jour(sauf(b => b.m >= 300));
  assert.ok(J[1].niv !== null && J[2].niv === null && J[3].niv !== null, 'veille commencée à 23:00 : rien');
  assert.equal(jour(sauf(b => b.m < 600))[2].niv, null, 'veille arrêtée à 03:59 : rien');
  const X = sauf(b => b.m < 1200);
  proche(jour(X)[2].niv, brute(X.filter(b => b._date === d[1])), 'clôture anticipée à 14:00 : niveau gardé');
  assert.deepEqual([[0, 1380], [1379, 1380]].map(([a, b]) => E.outils.complete({ m0: a, m1: b - 1, date: '2026-10-06' }, [0, b])), [true, false], 'complete()');
  // A week holding an incomplete session gives nothing to the next one.
  const S = synth(jours('2026-09-07', '2026-10-02')), coupe = S.filter(b => !(b._date === '2026-09-16' && b.m > 0));
  assert.deepEqual(Array.from(E.calcul(g(coupe), defaut).sem, p => p.cle + ':' + (p.niv !== null)), ['2026-37:false', '2026-38:true', '2026-39:false', '2026-40:true'], 'semaine 38 entamée : rien pour la 39');
}

// 4. Missing data: a weekday missing between two loaded sessions, TT's filler block, a week or month short of a weekday.
{
  const d = jours('2026-10-05', '2026-10-16'), B = synth(d), sans = j => B.filter(b => b._date !== j);
  const P = bs => E.calcul(g(bs), defaut);
  const etat = L => Array.from(L, p => p.debut + ':' + (p.niv !== null));
  assert.deepEqual(etat(P(sans('2026-10-07')).jour).slice(1, 4), ['2026-10-06:true', '2026-10-08:false', '2026-10-09:true'], 'mercredi manquant : rien jeudi');
  assert.equal(P(sans('2026-10-09')).jour.find(p => p.debut === '2026-10-12').niv, null, 'vendredi manquant : rien lundi');
  proche(P(B).jour.find(p => p.debut === '2026-10-12').niv, brute(B.filter(b => b._date === '2026-10-09')), 'week-end : le lundi prend le vendredi');
  assert.deepEqual(Array.from(P(versFp(sans('2026-10-07'))).jour, p => p.niv !== null).slice(1, 4), [true, false, true], 'footprint : mercredi manquant vu par _sd');
  // TT's filler block for a missing day: bars dated that day, m 0, _trou, no levels; skipped in the sums too.
  const trou = B.filter(b => b._date < '2026-10-07').concat(Array.from({ length: 8 }, () => ({ _trou: true, _date: '2026-10-07', m: 0, o: 7000, h: 7000, l: 7000, c: 7000, v: 5, lv: [] })), B.filter(b => b._date > '2026-10-07'));
  assert.deepEqual(etat(P(trou).jour).slice(2, 4), ['2026-10-07:true', '2026-10-08:false'], 'bloc de comblement : rien le lendemain');
  const tq = trou.map(b => b._date === '2026-10-06' && b.m === 690 ? Object.assign({}, b, { _trou: true }) : b);
  proche(P(tq).jour.find(p => p.debut === '2026-10-07').niv, brute(tq.filter(b => b._date === '2026-10-06')), 'barre _trou hors des sommes');
  // Weeks: one complete (Oct 5-9), the next one short of a day.
  const S = synth(jours('2026-10-05', '2026-10-30')), sem = bs => Array.from(P(bs).sem, p => p.cle + ':' + (p.niv !== null));
  assert.deepEqual(sem(S), ['2026-41:false', '2026-42:true', '2026-43:true', '2026-44:true'], 'semaines pleines');
  for (const manque of ['2026-10-14', '2026-10-16', '2026-10-12'])
    assert.deepEqual(sem(S.filter(b => b._date !== manque)), ['2026-41:false', '2026-42:true', '2026-43:false', '2026-44:true'], 'semaine 42 sans le ' + manque + ' : rien pour la 43');
  // Months: September complete gives October its level, unless a September weekday is missing.
  const M = synth(jours('2026-09-01', '2026-10-09')), mois = bs => P(bs).mois[1].niv;
  assert.ok(mois(M) !== null, 'septembre complet');
  assert.equal(mois(M.filter(b => b._date !== '2026-09-15')), null, 'septembre sans le 15 : rien en octobre');
  assert.equal(mois(M.filter(b => b._date !== '2026-09-30')), null, 'septembre sans son dernier jour : rien en octobre');
  // A full CME closure (Good Friday 2026-04-03) is no missing day: Monday gets Thursday's VWAP, the short week is whole.
  const GF = jours('2026-03-30', '2026-04-17').filter(x => x !== '2026-04-03'), Q = P(synth(GF));
  proche(Q.jour.find(p => p.debut === '2026-04-06').niv, brute(synth(GF).filter(b => b._date === '2026-04-02')), 'lundi après le Vendredi saint : VWAP du jeudi');
  assert.ok(Q.sem.find(p => p.cle === '2026-15').niv !== null, 'semaine du Vendredi saint complète');
}

// 5. CME early closes on two-hour candles: 13:00 ET on Thanksgiving, 13:15 the day after and on Dec 24 (Dec 25 is
// closed), so the last candle opens at minute 1080. The session is whole; an ordinary day ending there is cut.
{
  const deuxH = (dates, fins) => minutes(dates).filter(b => b.m % 120 === 0 && b.m < (fins[b._date] || 1380));
  const lit = B => { const P = E.calcul(Object.assign(g(B, 'eth', 0), { tf: 120 }), defaut); return { jour: d => P.jour.find(p => p.date === d).niv, sem: d => P.sem.find(p => p.cle === E.outils.semaine(d)).niv }; };
  assert.deepEqual([E.outils.finSeance('2026-11-26', 1380), E.outils.finSeance('2026-11-27', 1380), E.outils.finSeance('2026-12-24', 1380), E.outils.finSeance('2026-11-24', 1380)], [1140, 1155, 1155, 1380], 'fins de séance écourtées');
  const nov = jours('2026-11-16', '2026-12-01'), fetes = { '2026-11-26': 1140, '2026-11-27': 1155 };
  const N2 = lit(deuxH(nov, fetes)), D2 = lit(deuxH(jours('2026-12-14', '2026-12-29').filter(d => d !== '2026-12-25'), { '2026-12-24': 1155 }));
  assert.ok(N2.jour('2026-11-27') !== null && N2.jour('2026-11-30') !== null && N2.sem('2026-11-30') !== null, 'Thanksgiving et lendemain en 2H : niveau du jour et de la semaine suivante');
  assert.ok(D2.jour('2026-12-28') !== null && D2.sem('2026-12-28') !== null, '24 décembre en 2H : niveau du 28 et de sa semaine');
  const X2 = lit(deuxH(nov, Object.assign({ '2026-11-24': 1155 }, fetes)));
  assert.ok(X2.jour('2026-11-25') === null && X2.sem('2026-11-30') === null, 'jour ordinaire coupé à 13:15 en 2H : masqué');
}

// 6. Incremental cache. The last bar grows (twice, same bar count), then a new session opens: its level counts the
// grown bar once, and everything equals a fresh computation.
{
  const B = minutes(jours('2026-10-12', '2026-10-16')), e = B.findIndex(b => b._date === '2026-10-16') - 1;
  const grossie = k => Object.assign({}, B[e], { lv: B[e].lv.map(l => [l[0], l[1] + 50 * k, l[2] + 30 * k]) });
  const sym = 'INC';
  E.calcul(g(B.slice(0, e + 1), 'eth', 0, sym), defaut);
  E.calcul(g(B.slice(0, e).concat([grossie(1)]), 'eth', 0, sym), defaut);
  E.calcul(g(B.slice(0, e).concat([grossie(2)]), 'eth', 0, sym), defaut);
  const plein = B.slice(0, e).concat([grossie(3), B[e + 1]]);
  const t0 = performance.now(), P = E.calcul(g(plein, 'eth', 0, sym), defaut), pas = performance.now() - t0;
  proche(P.jour.at(-1).niv, brute(plein.filter(b => b._date === '2026-10-15')), 'barre grossie comptée une fois');
  assert.deepEqual(JSON.parse(JSON.stringify(P)), JSON.parse(JSON.stringify(E.calcul(g(plein), defaut))), 'incrémental = calcul complet');
  assert.ok(pas < 1, 'nouvelle barre en moins d\'une ms : ' + pas.toFixed(3));
  // Bars inserted before the last one read (a middle session filled in): the cache starts over.
  const d = jours('2026-10-05', '2026-10-09'), C = minutes(d), trou = C.filter(b => b._date !== d[2]);
  E.calcul(g(trou, 'eth', 0, 'INS'), defaut);
  const Q = E.calcul(g(C, 'eth', 0, 'INS'), defaut);
  assert.deepEqual(Array.from(Q.jour, p => p.cle + ':' + p.deb), d.map((_, k) => 'j' + k + ':' + 1380 * k), 'séances retrouvées après insertion');
  assert.deepEqual(JSON.parse(JSON.stringify(Q)), JSON.parse(JSON.stringify(E.calcul(g(C), defaut))), 'insertion = calcul complet');
  proche(Q.jour[3].niv, brute(C.filter(b => b._date === d[2])), 'la séance insérée donne son VWAP au lendemain');
  // Same bar count, other bars: the cache must not serve the old result.
  const d6 = jours('2026-10-05', '2026-10-12'), D = minutes(d6), avant = D.filter(b => b._date !== d6[2]), apres = D.filter(b => b._date !== d6[5]);
  E.calcul(g(avant, 'eth', 0, 'MEM'), defaut);
  assert.deepEqual(JSON.parse(JSON.stringify(E.calcul(g(apres, 'eth', 0, 'MEM'), defaut))), JSON.parse(JSON.stringify(E.calcul(g(apres), defaut))), 'même nombre de barres, autre contenu');
}

// 7. Drawing: one segment per period, colour of the period, monthly first, current period to the right edge.
{
  const B = synth(jours('2026-09-01', '2026-10-16')), n = B.length, debut = B.findIndex(b => b._date === '2026-10-12');
  const col = { jourC: '#000001', semC: '#000002', moisC: '#000003' };
  rec.length = 0; tags.length = 0; E.dessine(g(B, 'eth', debut, 'DES'), avec(col));
  const Tr = rec.filter(x => x.k === 'trait');
  assert.deepEqual([...new Set(Tr.map(t => t.o.couleur))], ['#000003', '#000002', '#000001'], 'mois, semaine puis jour');
  assert.deepEqual(['#000003', '#000002', '#000001'].map(c => Tr.filter(t => t.o.couleur === c).length), [1, 1, 5], 'mois et semaine en cours, cinq séances visibles');
  assert.ok(Tr.every(t => t.p[0][1] === t.p[1][1]), 'traits horizontaux');
  const P = E.calcul(g(B, 'eth', debut, 'DES'), defaut);
  assert.deepEqual(Tr.filter(t => t.o.couleur !== '#000001').map(t => t.p[0][1]), [P.mois.at(-1).niv, P.sem.at(-1).niv], 'au niveau de la période précédente');
  assert.ok(Tr.filter(t => t.o.couleur !== '#000001').every(t => t.p[0][0] === debut && t.p[1][0] === 1e6), 'période en cours jusqu\'au bord droit');
  assert.ok(Tr.filter(t => t.o.couleur === '#000001').slice(0, -1).every(t => t.p[1][0] < n), 'séances passées bornées à leurs barres');
  assert.ok(Tr.every(t => t.o.epaisseur === 1.5 && t.o.opacite === 1), 'épaisseur et opacité par défaut');
  assert.deepEqual([...new Set(rec.filter(x => x.k === 'texte').map(x => x.s))], ['pmVWAP', 'pwVWAP', 'pdVWAP'], 'étiquettes sur le graphe');
  assert.equal(tags.length, 0, 'étiquettes d\'axe décochées par défaut');
  rec.length = 0; E.dessine(g(B, 'eth', debut, 'DES'), avec({ ...col, axe: true, etiq: false, epais: 3, semO: 0.4 }));
  assert.deepEqual(tags.map(t => t.o.texte + ':' + t.p), [['pmVWAP', P.mois.at(-1).niv], ['pwVWAP', P.sem.at(-1).niv], ['pdVWAP', P.jour.at(-1).niv]].map(x => x.join(':')), 'étiquettes d\'axe : période en cours seule');
  assert.equal(rec.filter(x => x.k === 'texte').length, 0, 'sans étiquettes sur le graphe');
  assert.ok(rec.every(x => x.o.epaisseur === 3), 'épaisseur');
  assert.ok(rec.filter(x => x.o.couleur === '#000002').every(x => x.o.opacite === 0.4) && rec.filter(x => x.o.couleur !== '#000002').every(x => x.o.opacite === 1), 'opacité hebdo seule');
  rec.length = 0; E.dessine(g(B, 'eth', debut, 'DES'), avec({ jour: false, sem: false }));
  assert.deepEqual(rec.map(x => x.k), ['trait', 'texte'], 'mensuel seul');
  // Settings panel: shared settings, then one sub-section per period opened by a checkbox, then its colour and opacity.
  assert.deepEqual(Array.from(E.reglages, x => x.k), ['etiq', 'axe', 'epais', 'jour', 'jourC', 'jourO', 'sem', 'semC', 'semO', 'mois', 'moisC', 'moisO']);
  assert.deepEqual(['etiq', 'axe', 'jour', 'sem', 'mois'].map(k => defaut[k]), [true, false, true, true, true], 'cases par défaut');
  assert.ok(['jour', 'sem', 'mois'].every(k => E.reglages.find(x => x.k === k).label.endsWith('────')), 'filet des sous-sections');
}

// A clock for a study context that moves 1 ms each time it is read.
const horloge = () => { let t = 0; return { now: () => ++t }; };
// Frames until the study draws: it reads the chart within a time budget per frame, drawing nothing until caught up.
// TT suspends a study after three frames in a row over 8 ms: that rule, not a worst case a GC pause would break.
const images = (G, r = defaut) => { const ms = []; do { rec.length = 0; tags.length = 0; const t0 = performance.now(); E.dessine(G, r); ms.push(performance.now() - t0); } while (!rec.length && ms.length < 500); return ms; };
const suspendue = ms => ms.some((_, k) => k >= 2 && ms[k] > 8 && ms[k - 1] > 8 && ms[k - 2] > 8);

// 8. Footprint: premiere 0, derniere n − 1 (the whole history), a 1000 px frame showing the last 200 bars; weeks and
// months from _sd. Only the periods in the frame are drawn, and g.x is called a bounded number of times.
{
  const B = versFp(minutes(jours('2026-09-21', '2026-11-04'))), n = B.length, VIS = 200, cw = 1000 / VIS;
  let nx = 0;
  const G = Object.assign(g(B, 'eth', 0, 'FP'), { cadre: { gauche: 0, droite: 1000, haut: 0, bas: 600 }, x: i => { nx++; return (i - (n - VIS)) * cw + cw / 2; } });
  assert.equal(G.derniere, n - 1);
  const ms = images(G);
  assert.ok(!suspendue(ms), 'footprint : jamais trois images de suite au-delà de 8 ms : ' + ms.map(v => v.toFixed(1)).join(' '));
  const P = E.calcul(G, defaut);
  assert.ok(P.sem.at(-1).niv !== null && P.mois.at(-1).niv !== null, 'footprint : semaine et mois par _sd');
  proche(P.mois.at(-1).niv, brute(B.filter(b => b._sd.startsWith('2026-10'))), 'footprint : pmVWAP de novembre sur octobre');
  nx = 0; rec.length = 0; E.dessine(G, defaut);
  const Tr = rec.filter(x => x.k === 'trait');
  assert.equal(Tr.length, 3, 'footprint : la séance, la semaine et le mois en cours seuls dans le cadre');
  assert.ok(Tr.every(t => t.p[0][0] >= -cw && t.p[1][0] === 1000), 'footprint : traits dans le cadre');
  assert.ok(nx < 100, 'footprint : g.x appelé ' + nx + ' fois');
  const t1 = performance.now(); for (let k = 0; k < 50; k++) E.dessine(G, defaut); const chaud = (performance.now() - t1) / 50;
  assert.ok(chaud < 0.5, 'footprint : image chaude ' + chaud.toFixed(3) + ' ms');
}

// 9. Budget: the whole real ES archive cold (tens of thousands of bars with their price levels), read over several
// frames within the per-frame budget, then the same result as a computation in one go; cached frames after.
let mesure;
{
  const G = g(bars, 'eth', N - 300, 'MES'), ms = images(G);
  assert.ok(!suspendue(ms), 'jamais trois images de suite au-delà de 8 ms : ' + ms.map(v => v.toFixed(1)).join(' '));
  assert.ok(rec.length > 0, 'dessin une fois le graphe lu');
  const t1 = performance.now(); for (let k = 0; k < 50; k++) E.dessine(G, defaut); const chaud = (performance.now() - t1) / 50;
  assert.ok(chaud < 0.5, 'image chaude ' + chaud.toFixed(3) + ' ms');
  assert.deepEqual(JSON.parse(JSON.stringify(E.calcul(G, defaut))), JSON.parse(JSON.stringify(E.calcul(g(), defaut))), 'lu en plusieurs images = calcul d\'un coup');
  mesure = { images: ms.length, max: Math.max(...ms), chaud };
  // Deterministic: a clock that moves 1 ms per reading. The study reads a few hundred bars per frame and resumes.
  const defsH = [];
  vm.runInContext(SRC, vm.createContext({ HFQExt: { etude(d) { defsH.push(d); return true; } }, console, HFQSessions, performance: horloge() }));
  const GH = g(bars, 'eth', N - 300, 'HOR'), mh = (() => { let k = 0; do { rec.length = 0; defsH[0].dessine(GH, defaut); k++; } while (!rec.length && k < 2000); return k; })();
  assert.ok(mh > 10 && rec.length > 0, 'horloge factice : ' + mh + ' images pour lire le graphe');
  assert.deepEqual(JSON.parse(JSON.stringify(defsH[0].calcul(GH, defaut))), JSON.parse(JSON.stringify(E.calcul(g(), defaut))), 'horloge factice : même résultat');
  mesure.horloge = mh;
}

// 10. Completion from the files: a tick chart holding only its last sessions gets the previous day, week and month
//     from the candles' minute file, then from the hub's per-day gzip archive for older days; masked while a file is
//     in flight, and when a day is missing or incomplete there. On an RTH chart, the archive's 09:30-16:00 bars only.
{
  const zlib = await import('node:zlib');
  const FICHIERS = {}, attente = [], appels = [];
  // The gzip archive goes through web streams: give the pending reads a few turns of the loop.
  const servir = async () => { while (attente.length) attente.shift()(); for (let k = 0; k < 10; k++) await new Promise(r => setTimeout(r, 2)); };
  const charger = (hists, perf) => { const d = []; vm.runInContext(SRC, vm.createContext({ HFQExt: { etude(x) { d.push(x); return true; }, redessiner() {} }, console, HFQSessions, Blob, Response, DecompressionStream, setTimeout, ...(perf ? { performance: perf } : {}),
    HFQSymGuard: { histFile: (t, s) => t + '_' + s + '.json' },
    fetch(f) { appels.push(f); return new Promise(ok => attente.push(() => ok(f.endsWith('.json.gz') ? (f in hists ? { ok: true, arrayBuffer: async () => zlib.gzipSync(Buffer.from(JSON.stringify(hists[f]))) } : { ok: false }) : { ok: true, json: () => JSON.parse(JSON.stringify(FICHIERS[f])) }))); } })); return d[0]; };
  // Sessions as the minute file holds them, parsed afresh for each request as fetch does.
  const enSeances = B => ({ sessions: B.reduce((S, b) => { (S.at(-1) && S.at(-1).date === b._date ? S.at(-1) : (S.push({ date: b._date, bars: [] }), S.at(-1))).bars.push(b); return S; }, []) });
  // The hub's archive is cut by UTC calendar day, not by session (EDT until 2026-11-01, EST after); `incomplets` flagged complete:false.
  const t18 = date => { const [y, mo, d] = date.split('-').map(Number); return Date.UTC(y, mo - 1, d - 1, date < '2026-11-01' ? 22 : 23, 0) / 1000; };
  const archives = (sessions, incomplets = []) => { const F = {}; for (const s of sessions) for (const b of s.bars) { const t = t18(s.date) + 60 * b.m, day = new Date(t * 1000).toISOString().slice(0, 10); (F[day] ??= { day, complete: !incomplets.includes(day), bars: [] }).bars.push({ t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, ladder: (b.lv || []).map(l => [l[0], l[1], l[2], 0]) }); } return F; };
  const enHists = (sym, F) => Object.fromEntries(Object.entries(F).map(([d, f]) => ['/_hist/profile_' + sym + '_' + d + '.json.gz', f]));
  const lire = async (X, G) => { for (let k = 0; k < 3; k++) { X.calcul(G, defaut); await servir(); } return X.calcul(G, defaut); };

  const oct = minutes(jours('2026-10-01', '2026-10-30')), octobre = enSeances(oct), nov = minutes(jours('2026-11-02', '2026-11-04'));
  // The minute file starts on 2 October, the archive holds 1 October (the eve's file opens its session).
  FICHIERS['_footprint_eth_T9.json'] = { sessions: octobre.sessions.slice(1) };
  const H9 = enHists('T9', archives(octobre.sessions.slice(0, 2)));
  const F = charger(H9), G = Object.assign(g(nov, 'eth', 0, 'T9'), { tf: '1000t' });
  let P = F.calcul(G, defaut);
  assert.deepEqual([P.mois[0].niv, P.sem[0].niv, P.jour[0].niv], [null, null, null], 'fichiers pas encore lus : masqué');
  P = await lire(F, G);
  proche(P.mois[0].niv, brute(oct), 'pmVWAP de novembre sur octobre entier, 1er octobre lu dans l\'archive');
  proche(P.sem[0].niv, brute(oct.filter(b => b._date >= '2026-10-26')), 'pwVWAP de la semaine 45 sur la 44, fichier minute');
  proche(P.jour[0].niv, brute(oct.filter(b => b._date === '2026-10-30')), 'pdVWAP du 2 novembre sur le 30 octobre');
  assert.ok(P.jour[1].niv !== null && P.jour[2].niv !== null, 'les séances suivantes gardent leur niveau du graphe');
  assert.equal(appels.filter(f => f.endsWith('.json.gz')).length, 2, 'deux fichiers demandés à l\'archive : la veille et le jour');
  // Chart joined on Wednesday: its week comes from the files for the next periods.
  P = await lire(F, Object.assign(g(nov.filter(b => b._date >= '2026-11-04'), 'eth', 0, 'T9'), { tf: '1000t' }));
  proche(P.sem[0].niv, brute(oct.filter(b => b._date >= '2026-10-26')), 'mercredi seul : semaine 44 par les fichiers');
  // RTH chart: minute file of RTH sessions (m from 09:30), the archive's ETH day cut to 09:30-16:00.
  const rth = B => B.filter(b => b.m >= 930 && b.m < 1320).map(b => Object.assign({}, b, { m: b.m - 930 }));
  FICHIERS['_footprint_T9.json'] = enSeances(rth(oct.filter(b => b._date > '2026-10-01')));
  P = await lire(F, Object.assign(g(rth(nov), 'rth', 0, 'T9'), { tf: '1000t' }));
  proche(P.mois[0].niv, brute(rth(oct)), 'graphe RTH : octobre en RTH, 1er octobre de l\'archive ramené à 09:30-16:00');
  // Drawing with a clock moving 1 ms per reading: the month's days are summed a few per frame, then pmVWAP is drawn
  // at the level a computation in one go gives. Reading the chart and the two fetch rounds alone take 6 frames.
  {
    const X = charger(H9, horloge()), GX = Object.assign(g(nov, 'eth', 0, 'T9'), { tf: '1000t' });
    let k = 0, m = null;
    for (; k < 200 && !m; k++) { rec.length = 0; X.dessine(GX, defaut); await servir(); m = rec.find(x => x.k === 'texte' && x.s === 'pmVWAP'); }
    assert.ok(m && k > 7, 'horloge factice : pmVWAP tracé après ' + k + ' images');
    proche(m.y + 2, brute(oct), 'horloge factice : pmVWAP sur octobre entier');
  }
  // An incomplete archive day masks the month; a missing one too. The week and the eve, in the minute file, stay.
  for (const [nom, hists] of [['incomplet', enHists('T9', archives(octobre.sessions.slice(0, 2), ['2026-10-01']))], ['absent', {}]]) {
    const Q = await lire(charger(hists), G);
    assert.equal(Q.mois[0].niv, null, '1er octobre ' + nom + ' : mois masqué');
    assert.ok(Q.sem[0].niv !== null && Q.jour[0].niv !== null, nom + ' : semaine et veille, dans le fichier minute, tracées');
  }
}

const P = E.calcul(g(), defaut), last = P.jour.findLast(p => p.niv !== null);
console.log('OK', N, 'barres ES,', db.sessions.length, 'séances,', P.jour.filter(p => p.niv !== null).length, 'avec pdVWAP', last ? '| pdVWAP du ' + last.date + ' ' + last.niv.toFixed(2) : '',
  '|', controles, 'niveaux égaux à VWAP Pro | archive lue en', mesure.images, 'images, au plus', mesure.max.toFixed(2), 'ms, chaud', mesure.chaud.toFixed(3), 'ms | horloge factice :', mesure.horloge, 'images');
