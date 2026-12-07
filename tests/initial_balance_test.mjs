// Self-check for extensions/initial_balance.js: high and low of the first N minutes of the
// current session (RTH 09:30 ET or ETH 18:00 ET), developing during the window, hidden on
// missing data, optional overnight high and low, on real ES minute bars baked by Turning Trade.
// Run: node tests/initial_balance_test.mjs   (from the repo root; TT_DATA overrides the data folder)
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RACINE, 'extensions/initial_balance.js'), 'utf8');
const DB = path.join(process.env.TT_DATA || path.join(process.env.HOME, '.local/share/TurningTrade'), '_footprint_db_rec_ES.json');

const defs = [];
const ctx = vm.createContext({ HFQExt: { etude(d) { defs.push(d); return true; } }, console, LIVE_ON: false, subGap: () => -1, subTrous: () => [] });
vm.runInContext(SRC, ctx);
assert.equal(defs.length, 1);
const E = defs[0];
assert.equal(E.id, 'initial-balance', 'id stable');
assert.equal(E.famille, 'Niveaux');
const defaut = Object.fromEntries(E.reglages.map(x => [x.k, x.defaut]));
const avec = o => Object.assign({}, defaut, o);

// Last two sessions of the archive that reach 16:00 ET (m = 1320 on an ETH chart): the archive
// grows live, so the last one may hold only its Asia session.
const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
const pleines = db.sessions.filter(s => s.bars.length && s.bars[0].m <= 5 && s.bars.at(-1).m >= 1320).slice(-2);
assert.equal(pleines.length, 2, 'deux séances pleines dans l\'archive');
const [veille, jour] = pleines;
const avecDate = (s, champ = '_date') => s.bars.map(b => Object.assign({ [champ]: s.date }, b));
const histo = [...avecDate(veille), ...avecDate(jour)];
// Reference range over the last session's bars only.
const ref = (B, a, b) => { const W = B.filter(x => !x._trou && (x._date || x._sd) === jour.date && x.m >= a && x.m < b); return { h: Math.max(...W.map(x => x.h)), l: Math.min(...W.map(x => x.l)), i0: B.indexOf(W[0]) }; };

// Fake chart: 2 px per bar, prices projected as is.
const graphe = (B, o = {}) => {
  const traits = [], textes = [], rects = [], tags = [];
  return Object.assign({ n: B.length, tick: 0.25, echelle: 1, premiere: 0, derniere: B.length - 1, seance: 'eth', tf: 1, sym: 'ES',
    cadre: { gauche: 0, droite: 1e6, haut: -1e9, bas: 1e9 }, barre: i => B[i], x: i => i * 2, y: v => v,
    ctx: { save() {}, restore() {}, fillRect(x, y, w, h) { rects.push({ x, y, w, h, c: this.fillStyle, a: this.globalAlpha }); } },
    etiquette(p, opt) { tags.push({ p, opt }); }, tags,
    trait(p, opt) { traits.push({ p: Array.from(p, q => [...q]), opt: Object.assign({}, opt) }); }, texte(x, y, t, opt) { textes.push({ x, y, t, opt }); },
    traits, textes, rects }, o);
};
// A fresh copy of the study per case: its cache is keyed on the bar count and the last bar,
// and these cases remove bars in the middle without changing either.
const frais = () => { const d = []; vm.runInContext(SRC, Object.assign(ctx, { HFQExt: { etude(x) { d.push(x); return true; } } })); return d[0]; };
const calc = (B, r = {}, o = {}) => frais().calcul(graphe(B, o), avec(r));

// 1. Full session on an ETH minute chart: the RTH IB of the last session only, closed.
{
  const R = calc(histo), x = ref(histo, 930, 990);
  assert.deepEqual([R.ib.h, R.ib.l, R.ib.i0], [x.h, x.l, x.i0], 'IB 09:30-10:30 de la dernière séance');
  assert.ok(x.i0 >= avecDate(veille).length, 'pas la séance d\'avant');
  assert.equal(R.ib.forme, false);
  assert.equal(R.ib.raison, undefined);
  const R30 = calc(histo, { minutes: 30 }), x30 = ref(histo, 930, 960);
  assert.deepEqual([R30.ib.h, R30.ib.l], [x30.h, x30.l], 'opening range de 30 min');
  const Re = calc(histo, { seance: 'eth' }), xe = ref(histo, 0, 60);
  assert.ok(xe.i0 >= avecDate(veille).length);
  assert.deepEqual([Re.ib.h, Re.ib.l, Re.ib.i0], [xe.h, xe.l, xe.i0], 'première heure de l\'ETH, 18:00-19:00');
  const Ro = calc(histo, { ov: true }), xo = ref(histo, 0, 930);
  assert.deepEqual([Ro.ov.h, Ro.ov.l, Ro.ov.i0], [xo.h, xo.l, xo.i0], 'OVH/OVL 18:00-09:30');
  assert.equal(Ro.raisonOv, null);
}

// 2. During the window the range is developing; before it, nothing but the legend.
{
  const cut = m => histo.filter((b, i) => i < avecDate(veille).length || b.m <= m);
  const B = cut(950), R = calc(B), x = ref(B, 930, 990);
  assert.deepEqual([R.ib.h, R.ib.l, R.ib.forme], [x.h, x.l, true], 'IB en formation à 09:50');
  const R0 = calc(cut(900));
  assert.equal(R0.ib, null, 'avant 09:30 : rien');
  assert.match(R0.raison, /pas encore ouverte/);
  assert.equal(calc(cut(900), { ov: true }).ov.forme, true, 'nuit en formation');
}

// 3. Missing data hides the range: window entered late, gap inside, filler bar inside.
{
  const sans = f => histo.filter(b => !(b._date === jour.date && f(b.m)));
  assert.match(calc(sans(m => m >= 930 && m < 945)).ib.raison, /retard/, 'début de fenêtre absent');
  assert.match(calc(sans(m => m >= 950 && m < 965)).ib.raison, /manquantes/, 'trou de 15 min dans la fenêtre');
  const T = histo.map(b => b._date === jour.date && b.m === 960 ? Object.assign({}, b, { _trou: true, lv: [] }) : b);
  assert.match(calc(T).ib.raison, /manquantes/, 'barre de comblement dans la fenêtre');
  const apres = histo.map(b => b._date === jour.date && b.m === 1000 ? Object.assign({}, b, { _trou: true, lv: [] }) : b);
  assert.equal(calc(apres).ib.raison, undefined, 'un trou après la fenêtre ne la masque pas');
  assert.match(calc(sans(m => m >= 10 && m < 30), { ov: true }).raisonOv, /incomplète/, 'nuit trouée : OVH/OVL masqués');
}

// 4. RTH chart (m from 09:30), unit wider than the window, footprint dates (`_sd`).
{
  const rth = s => s.bars.filter(b => b.m >= 930 && b.m < 1320).map(b => Object.assign({ _date: s.date }, b, { m: b.m - 930 }));
  const B = [...rth(veille), ...rth(jour)], R = calc(B, {}, { seance: 'rth' }), x = ref(B, 0, 60);
  assert.deepEqual([R.ib.h, R.ib.l], [x.h, x.l], 'graphe RTH : IB depuis la minute 0');
  assert.match(calc(B, { seance: 'eth' }, { seance: 'rth' }).raison, /ETH indisponible/);
  assert.match(calc(B, { ov: true }, { seance: 'rth' }).raisonOv, /graphe ETH seulement/);
  const H = histo.filter(b => b.m % 60 === 0);
  assert.match(calc(H, {}, { tf: 60 }).ib.raison, /unité plus large/, 'barres d\'une heure à cheval sur 09:30');
  const S = [...avecDate(veille, '_sd'), ...avecDate(jour, '_sd')], Rs = calc(S);
  assert.deepEqual([Rs.ib.h, Rs.ib.l], [ref(histo, 930, 990).h, ref(histo, 930, 990).l], 'footprint : date par _sd');
}

// 5. Tick charts: no gap test between bars, TT's known holes decide (live page here).
{
  const B = histo.filter(b => b._date !== jour.date || b.m % 3 === 0), o = { tf: '1000t' };
  ctx.LIVE_ON = true; ctx.subTrous = () => [];
  assert.equal(calc(B, {}, o).ib.raison, undefined, 'barres espacées sur ticks : pas un trou');
  ctx.subTrous = () => [[935, 945]];
  assert.match(calc(B, { minutes: 59 }, o).ib.raison, /manquantes/, 'trou connu de TT dans la fenêtre');
  ctx.subTrous = () => [[1100, 1110]];
  assert.equal(calc(B, { minutes: 58 }, o).ib.raison, undefined, 'trou connu hors fenêtre');
  ctx.LIVE_ON = false; ctx.subTrous = () => [];
}

// 6. Drawing: high and low from the window's first bar to the right edge, labels on the left
//    above the line, zone from the same bar; developing range dashed and dimmed; OR names.
{
  const g = graphe(histo), x = ref(histo, 930, 990);
  E.dessine(g, avec({ ov: true }));
  const hb = g.traits.filter(t => t.opt.couleur === defaut.hautC);
  assert.deepEqual(hb.map(t => t.p).sort(), [[[x.i0 * 2, x.h], [1e6, x.h]], [[x.i0 * 2, x.l], [1e6, x.l]]].sort(), 'haut et bas jusqu\'au bord droit');
  assert.ok(hb.every(t => t.opt.pointille === null && t.opt.opacite === defaut.hautO), 'plage close : trait plein');
  const et = g.textes.map(t => t.t);
  assert.ok(et.includes('IBH ' + x.h.toFixed(2)) && et.includes('IBL ' + x.l.toFixed(2)), 'étiquettes avec le prix');
  assert.ok(et.some(t => t.startsWith('OVH ')) && et.some(t => t.startsWith('OVL ')), 'OVH/OVL');
  assert.ok(g.textes.filter(t => /^IB/.test(t.t)).every(t => t.x === x.i0 * 2 + 3 && t.opt.base === 'bottom'), 'à gauche, au-dessus du trait');
  assert.deepEqual(g.rects.map(r => [r.x, r.y, r.w, r.h, r.c]), [[x.i0 * 2, x.l, 1e6 - x.i0 * 2, x.h - x.l, defaut.zoneC]], 'zone depuis la première barre');

  const B = histo.filter((b, i) => i < avecDate(veille).length || b.m <= 950), gf = graphe(B);
  E.dessine(gf, avec({ noms: 'or', minutes: 30 }));
  const tf = gf.traits.filter(t => t.opt.couleur === defaut.hautC);
  assert.ok(tf.length === 2 && tf.every(t => t.opt.pointille && t.opt.opacite < defaut.hautO), 'en formation : tirets atténués');
  assert.ok(gf.textes.some(t => t.t.startsWith('ORH ')) && gf.textes.some(t => /en formation, jusqu'à 10:00 ET/.test(t.t)), 'noms ORH/ORL, légende');
  assert.ok(gf.rects[0].a < defaut.zoneO, 'zone atténuée');

  assert.equal(g.tags.length, 0, 'étiquettes d\'axe décochées par défaut');
  const ga = graphe(histo);
  E.dessine(ga, avec({ ov: true, axe: true }));
  assert.deepEqual(ga.tags.map(t => t.opt.texte).sort(), ['IBH', 'IBL', 'OVH', 'OVL'], 'étiquettes d\'axe IBH, IBL, OVH, OVL');
  assert.ok(ga.tags.some(t => t.opt.texte === 'IBH' && t.p === x.h && t.opt.couleur === defaut.hautC), 'IBH au prix du haut');
  const gs = graphe(histo);
  E.dessine(gs, avec({ haut: false, zone: false, etiq: false, legende: false }));
  assert.ok(gs.traits.length === 1 && !gs.rects.length && !gs.textes.length, 'tout se décoche');
}

// 7. Cost: the session is scanned once per change of the last bar, then served from the cache.
{
  let lus = 0;
  const g = graphe(histo, { barre: i => { lus++; return histo[i]; } });
  E.dessine(g, avec({ minutes: 61 })); const froid = lus;
  E.dessine(g, avec({ minutes: 61 }));
  assert.equal(lus - froid, 1, 'image suivante servie du cache, la dernière barre seule relue pour la clé');
  const t0 = performance.now(); for (let k = 0; k < 20; k++) E.calcul(graphe(histo), avec({ minutes: 62 + k })); const ms = (performance.now() - t0) / 20;
  assert.ok(ms < 4, 'calcul à froid : ' + ms.toFixed(2) + ' ms');
  console.log('OK initial_balance | séance ' + jour.date + ' IB ' + ref(histo, 930, 990).l + '–' + ref(histo, 930, 990).h + ' | froid ' + ms.toFixed(2) + ' ms, ' + froid + ' barres lues');
}
