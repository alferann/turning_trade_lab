// Self-check for extensions/ouverture_cloture.js on real ES bars baked by Turning Trade: the day's open
// and the previous close (the day's own once closed), ETH or RTH, against the bars themselves; sessions
// not loaded at their bounds, a missing business day, a reduced CME session (early closes missing from
// TT's calendar included), footprint, RTH chart,
// tick chart and drawing.
// Run: node tests/ouverture_cloture_test.mjs   (from the repo root; TT_DATA overrides the data folder,
// TT_PAYLOAD the payload folder)
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RACINE, 'extensions/ouverture_cloture.js'), 'utf8');
const PAYLOAD = process.env.TT_PAYLOAD || '/usr/lib/TurningTrade Terminal/payload';
const HFQSessions = (() => { const c = {}; vm.runInContext(fs.readFileSync(path.join(PAYLOAD, 'hfq-sessions.js'), 'utf8'), vm.createContext(c)); return c.HFQSessions; })();
const DB = path.join(process.env.TT_DATA || path.join(process.env.HOME, '.local/share/TurningTrade'), '_footprint_db_rec_ES.json');

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
// Whole sessions of the archive (18:00 to 17:00 ET, no hole over 10 minutes), redated on business days
// from Thursday 2026-11-05 so the chart crosses a weekend.
const pleine = s => s.bars[0].m === 0 && s.bars[s.bars.length - 1].m >= 1379 && s.bars.every((b, k) => !k || b.m - s.bars[k - 1].m <= 11);
const R5 = db.sessions.filter(pleine).slice(-5);
assert.ok(R5.length >= 4, 'au moins quatre séances pleines dans l\'archive');
const ouvres = (d, n) => { const out = []; for (let t = Date.parse(d); out.length < n; t += 864e5) if (new Date(t).getUTCDay() % 6) out.push(new Date(t).toISOString().slice(0, 10)); return out; };
const JOURS = ouvres('2026-11-05', R5.length);
const seance = (k, date = JOURS[k], garde = () => true) => R5[k].bars.filter(garde).map(b => Object.assign({ _date: date }, b));

// A fresh copy of the study per case: its cache keys on the bar count and the last bar.
function frais() {
  const defs = [];
  vm.runInContext(SRC, vm.createContext({ HFQExt: { etude(d) { defs.push(d); return true; }, redessiner() {} }, performance, console, HFQSessions }));
  return defs[0];
}
const E = frais();
assert.equal(E.id, 'ouverture-cloture', 'id stable');
const defaut = Object.fromEntries(E.reglages.map(x => [x.k, x.defaut]));
const avec = o => Object.assign({}, defaut, o);
const g = (B, extra = {}) => Object.assign({ n: B.length, premiere: 0, derniere: B.length - 1, tick: 0.25, seance: 'eth', sym: 'ES', tf: 1, echelle: 1,
  cadre: { gauche: 0, droite: 1000, haut: -1e9, bas: 1e9 }, barre: i => B[i] || null, x: i => i, y: v => v, trait() {}, texte() {} }, extra);
const calc = (B, r = defaut, extra) => { const R = frais().calcul(g(B, extra), r); return { ouv: R.ouv && { p: R.ouv.p, i: R.ouv.i }, clo: R.clo && { p: R.clo.p, i: R.clo.i, nom: R.clo.nom }, raisonO: R.raisonO, raisonC: R.raisonC }; };
const ou = (B, pred) => B.findIndex(pred);
const dernier = (B, pred) => B.findLastIndex(pred);

// 1. ETH, live day cut at 12:30 ET: open of its first bar, close of the previous session's last bar,
// drawn from the day's first bar.
const veille = seance(2), jour = seance(3, JOURS[3], b => b.m < 1110), B1 = [...seance(1), ...veille, ...jour];
const i0 = B1.length - jour.length;
assert.deepEqual(calc(B1), { ouv: { p: jour[0].o, i: i0 }, clo: { p: veille.at(-1).c, i: i0, nom: 'Clôture veille' }, raisonO: null, raisonC: null }, 'ETH : ouverture et clôture de la veille');

// 2. RTH on the ETH chart: 09:30 open, previous day's 16:00 close; before 09:30, no open yet.
{
  const r = avec({ seance: 'rth' }), o = ou(B1, (b, k) => k >= i0 && b.m >= 930), c = dernier(veille, b => b.m < 1320);
  assert.deepEqual(calc(B1, r), { ouv: { p: B1[o].o, i: o }, clo: { p: veille[c].c, i: o, nom: 'Clôture veille' }, raisonO: null, raisonC: null }, 'RTH sur graphe ETH');
  const avant = B1.filter((b, k) => k < i0 || b.m < 600);
  assert.deepEqual(calc(avant, r), { ouv: null, clo: { p: veille[c].c, i: i0, nom: 'Clôture veille' }, raisonO: 'ouverture : pas encore ouverte', raisonC: null }, 'RTH pas encore ouverte');
  // After 16:00 the RTH day is closed: its own close, from its last bar.
  const apres = [...seance(2), ...seance(3, JOURS[3], b => b.m < 1340)], f = dernier(apres, b => b._date === JOURS[3] && b.m < 1320);
  assert.deepEqual(calc(apres, r).clo, { p: apres[f].c, i: f, nom: 'Clôture du jour' }, 'RTH close : clôture du jour');
}

// 3. A closed day (history ends at 17:00 ET, not live): the day's own close. Weekend: Monday's previous
// close is Friday's.
{
  const B = [...seance(0), ...seance(1)];
  assert.deepEqual(calc(B).clo, { p: B.at(-1).c, i: B.length - 1, nom: 'Clôture du jour' }, 'jour clos');
  assert.equal(new Date(JOURS[2]).getUTCDay(), 1, 'le troisième jour est un lundi');
  const L = [...seance(1), ...seance(2, JOURS[2], b => b.m < 600)];
  assert.deepEqual(calc(L).clo, { p: seance(1).at(-1).c, i: seance(1).length, nom: 'Clôture veille' }, 'lundi : clôture du vendredi');
}

// 4. Nothing from missing data: a missing business day, a previous session cut before its close,
// a day joined late, a filler bar at the open.
{
  const manque = [...seance(1), ...seance(3, JOURS[3], b => b.m < 1110)];
  assert.equal(calc(manque).raisonC, 'clôture masquée : jour ouvré manquant', 'jour ouvré manquant');
  assert.equal(calc(manque).clo, null);
  const coupee = [...seance(2, JOURS[2], b => b.m < 1350), ...jour];
  assert.deepEqual([calc(coupee).clo, calc(coupee).raisonC], [null, 'clôture masquée : séance incomplète ou absente'], 'veille coupée avant sa clôture');
  const tard = [...veille, ...jour.slice(20)];
  assert.deepEqual([calc(tard).ouv, calc(tard).raisonO], [null, 'ouverture masquée : séance prise en retard'], 'séance prise en retard');
  assert.ok(calc(tard).clo, 'la clôture de la veille reste');
  const comble = [...veille, Object.assign({}, jour[0], { _trou: true, lv: [] }), ...jour.slice(1)];
  assert.equal(calc(comble).ouv, null, 'barre de comblement à l\'ouverture');
  assert.equal(calc(jour).raisonC, 'clôture masquée : séance incomplète ou absente', 'pas de veille sur le graphe');
}

// 5. Reduced CME session (Thanksgiving 2026-11-26 closes at 13:00 ET): its close is its 12:59 bar.
{
  const th = seance(2, '2026-11-26', b => b.m < 1140), ve = seance(3, '2026-11-27', b => b.m < 600);
  assert.deepEqual(calc([...th, ...ve]).clo, { p: th.at(-1).c, i: th.length, nom: 'Clôture veille' }, 'séance écourtée : clôture à 13:00');
  assert.deepEqual(calc([...th, ...ve], avec({ seance: 'rth' })).clo.p, th.at(-1).c, 'séance écourtée en RTH');
  // The day after (13:15 ET) and Christmas Eve, early closes missing from TT's calendar: the close is the
  // 13:14 bar, on the next business day and on the day itself once over; a cut at 13:00 is still incomplete.
  for (const [jour, suivant] of [['2026-11-27', '2026-11-30'], ['2026-12-24', '2026-12-28']]) {
    const bf = seance(2, jour, b => b.m < 1155), lu = seance(3, suivant, b => b.m < 600);
    assert.deepEqual(calc([...bf, ...lu]).clo, { p: bf.at(-1).c, i: bf.length, nom: 'Clôture veille' }, jour + ' : clôture à 13:15');
    assert.deepEqual(calc([...bf, ...lu], avec({ seance: 'rth' })).clo.p, bf.at(-1).c, jour + ' : clôture à 13:15 en RTH');
    assert.deepEqual(calc(bf).clo, { p: bf.at(-1).c, i: bf.length - 1, nom: 'Clôture du jour' }, jour + ' : séance du jour close');
    const coupe = seance(2, jour, b => b.m < 1140);
    assert.equal(calc([...coupe, ...lu]).raisonC, 'clôture masquée : séance incomplète ou absente', jour + ' : coupée à 13:00');
  }
}

// 6. Footprint (session date in `_sd`), RTH chart, tick chart: same levels.
{
  const fp = B1.map(b => { const c = Object.assign({ _sd: b._date }, b); delete c._date; return c; });
  assert.deepEqual(calc(fp), calc(B1), 'footprint');
  const rth = B1.filter(b => b.m >= 930 && b.m < 1320).map(b => Object.assign({}, b, { m: b.m - 930 }));
  const r = calc(rth, defaut, { seance: 'rth' }), j = rth.findIndex(b => b._date === JOURS[3]);
  assert.deepEqual(r.ouv, { p: rth[j].o, i: j }, 'graphe RTH : ouverture');
  assert.equal(r.clo.p, rth[j - 1].c, 'graphe RTH : clôture de la veille');
  assert.deepEqual(calc(rth, avec({ seance: 'rth' }), { seance: 'rth' }), r, 'graphe RTH : le réglage ETH ou RTH ne change rien');
  assert.deepEqual(calc(B1, defaut, { tf: '500t' }), calc(B1), 'graphe en ticks');
}

// 7. Drawing: one line per level from its bar to the right edge, labels with prices, legend when hidden,
// axis labels on request.
{
  const traits = [], textes = [], tags = [];
  const G = g(B1, { x: i => i - i0 + 100, trait: (p, o) => traits.push({ p, o }), texte: (x, y, s) => textes.push(s), etiquette: (p, o) => tags.push(o.texte) });
  const T = frais();
  T.dessine(G, avec({ axe: true }));
  assert.deepEqual(traits.map(t => [t.p[0][0], t.p[1][0], t.p[0][1]]), [[100, 1000, jour[0].o], [100, 1000, veille.at(-1).c]], 'deux traits jusqu\'au bord droit');
  assert.deepEqual(textes, ['Ouverture ' + jour[0].o.toFixed(2), 'Clôture veille ' + veille.at(-1).c.toFixed(2)], 'étiquettes avec prix');
  assert.deepEqual(tags, ['Ouverture', 'Clôture veille'], 'étiquettes d\'axe');
  textes.length = 0;
  frais().dessine(g([...veille, ...jour.slice(20)], { texte: (x, y, s) => textes.push(s) }), defaut);
  assert.ok(textes.includes('ouverture masquée : séance prise en retard'), 'légende du masquage');
}
console.log('OK', B1.length, 'barres | ouverture', jour[0].o, '| clôture veille', veille.at(-1).c);
