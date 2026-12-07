// Banc de mesure du coût par image de toutes les études (footprint : premiere = 0, derniere = n − 1,
// canvas factice) : 1er appel à froid, puis 50 images chaudes après rattrapage ; somme des médianes à la fin.
// Usage : node tests/mesure_etudes.mjs   (SEANCES=tout pour toute l'archive, GET_RAPIDE=1 sans reparse des réglages)
// Référence 2026-11-05 : 7,2 ms par image avant les correctifs cvd_div/absorption/profil_periode/composites/vwap_pro, 3,9 ms après.
// Per-frame cost of every third-party study of turning_trade_lab on a footprint chart
// (premiere = 0, derniere = n - 1), on real ES one-minute sessions of the archive.
// Read-only: nothing in the repo is touched.
//
// Run: node mesure_etudes.mjs            (last 4 sessions of the archive)
//      SEANCES=tout node mesure_etudes.mjs   (every session of the archive)
//      SANS_GARDE=1 ...                  (skip TT's loop-guard rewrite of the sources)
//
// The fake chart mirrors `pe()` of payload/hfq-ext.js: a fresh `g` and a fresh settings
// object per frame (TT builds both every frame), `niveaux(i)` allocating a reader per call,
// `trait` walking its points into the canvas, a canvas that does nothing, 1000 x 600 px
// showing the last VIS bars. The sources go through `HFQExt.armer` so every loop pays the
// `__hfqBoucle` guard as in TT. `HFQExt.etudes()` reparses a settings JSON per `get()` as TT does.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const RACINE = path.resolve(import.meta.dirname, '..');
const PAYLOAD = process.env.TT_PAYLOAD || '/usr/lib/TurningTrade Terminal/payload';
const DATA = process.env.TT_DATA || path.join(process.env.HOME, '.local/share/TurningTrade');
const FICHIERS = fs.readdirSync(path.join(RACINE, 'extensions')).filter(f => /\.js$/.test(f)).sort();
const W = 1000, H = 600, VIS = 200, N_IMAGES = 50, RATTRAPAGE = 150;

// ── Data: footprint bars (`_sd`, no `_date`) ─────────────────────────────────────────────
const db = JSON.parse(fs.readFileSync(path.join(DATA, '_footprint_db_rec_ES.json'), 'utf8'));
const sessions = process.env.SEANCES === 'tout' ? db.sessions : db.sessions.slice(-(+process.env.SEANCES || 4));
const bars = [];
for (const s of sessions) for (const b of s.bars) bars.push(Object.assign({ _sd: s.date, v: b.lv.reduce((a, l) => a + (l[1] || 0) + (l[2] || 0), 0) }, b));
const n = bars.length;
const vis = bars.slice(n - VIS);
const pHaut = Math.max(...vis.map(b => b.h)) + 2, pBas = Math.min(...vis.map(b => b.l)) - 2;
const cw = W / VIS;
const xOf = i => (i - (n - VIS)) * cw + cw / 2;      // last VIS bars across the frame, like footprint.html's xOf
const p2y = v => (pHaut - v) * H / (pHaut - pBas);
const y2p = y => pHaut - y * (pHaut - pBas) / H;

// ── Level reader and empty tape, copied from hfq-ext.js (Xe, ze) ─────────────────────────
const Ve = { n: 0, prix: () => 0, bid: () => 0, ask: () => 0, delta: () => 0, volume: () => 0, deltaTotal: () => 0, poc: () => null, haut: () => null, bas: () => null };
function Xe(e) {
  if (!e || !e.length) return Ve;
  const t = e.length;
  return { n: t, prix: k => e[k][0], bid: k => e[k][1] || 0, ask: k => e[k][2] || 0, delta: k => (e[k][2] || 0) - (e[k][1] || 0),
    volume() { let s = 0; for (let r = 0; r < t; r++) s += (e[r][1] || 0) + (e[r][2] || 0); return s; },
    deltaTotal() { let s = 0; for (let r = 0; r < t; r++) s += (e[r][2] || 0) - (e[r][1] || 0); return s; },
    poc() { let i = -1, m = -1; for (let k = 0; k < t; k++) { const a = (e[k][1] || 0) + (e[k][2] || 0); if (a > m) { m = a; i = k; } } return i < 0 ? null : e[i][0]; },
    haut() { let m = -1 / 0; for (let k = 0; k < t; k++) if (e[k][0] > m) m = e[k][0]; return isFinite(m) ? m : null; },
    bas() { let m = 1 / 0; for (let k = 0; k < t; k++) if (e[k][0] < m) m = e[k][0]; return isFinite(m) ? m : null; } };
}
const SANS_TAPE = { n: 0, t: () => 0, prix: () => 0, taille: () => 0, achat: () => false, avant: () => -1 };

// ── Canvas that does nothing ──────────────────────────────────────────────────────────────
const noop = () => {};
const ctxBase = {};
for (const m of ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'rect', 'arc', 'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'setLineDash', 'translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform', 'bezierCurveTo', 'quadraticCurveTo', 'ellipse', 'drawImage']) ctxBase[m] = noop;
ctxBase.getLineDash = () => [];
ctxBase.measureText = s => ({ width: 6 * String(s).length });
ctxBase.createLinearGradient = () => ({ addColorStop: noop });
// Canvas calls are counted per frame: under WebKitGTK they are the real cost a no-op canvas hides.
const cvs = { ops: 0, fillRect: 0, fill: 0, stroke: 0, fillText: 0, lineTo: 0 };
function razCvs() { for (const k in cvs) cvs[k] = 0; }
const compte = {};
for (const m in ctxBase) { const f = ctxBase[m]; compte[m] = m in cvs ? (...a) => { cvs.ops++; cvs[m]++; return f(...a); } : (...a) => { cvs.ops++; return f(...a); }; }
const ctx = new Proxy(compte, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => (t[k] = v, true) });

// ── TT's loop guard: load hfq-ext.js alone to get `armer` (source rewrite) and `__hfqBoucle` ──
let armer = s => s, hfqBoucle = () => true;
if (!process.env.SANS_GARDE) {
  const w = { console, performance, setTimeout, clearTimeout, queueMicrotask, location: { search: '' }, localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    addEventListener: noop, removeEventListener: noop, document: { addEventListener: noop } };
  w.window = w; w.self = w;
  vm.runInContext(fs.readFileSync(path.join(PAYLOAD, 'hfq-ext.js'), 'utf8'), vm.createContext(w));
  armer = s => w.HFQExt.armer(s);
  hfqBoucle = w.__hfqBoucle;
}

// ── Fake fetch: the one-minute file from the payload, the per-day archive from _hist/ ─────
const fetches = [];
function fetchFaux(f) {
  f = String(f); fetches.push(f);
  const nom = f.replace(/^.*\//, '').replace(/\?.*$/, '');
  if (/\.json\.gz$/.test(f)) {
    const p = path.join(DATA, '_hist', nom);
    if (!fs.existsSync(p)) return Promise.resolve({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) });
    return Promise.resolve({ ok: true, status: 200, arrayBuffer: async () => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
  }
  const p = path.join(PAYLOAD, nom);
  if (!fs.existsSync(p)) return Promise.resolve({ ok: false, status: 404, json: async () => null });
  return Promise.resolve({ ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) });
}

// ── Settings store shared by all contexts, reparsed per get() like TT's A() ───────────────
const tousDefs = [];   // {def, fichier}
let reglagesJSON = '{}';
const compteurs = { etudes: 0, get: 0, redessiner: 0, inventaire: 0 };
const defaut = def => Object.fromEntries((def.reglages || []).map(x => [x.k, x.defaut]));
function etudesStub() {
  compteurs.etudes++;
  const A = JSON.parse(reglagesJSON);
  return tousDefs.map(({ def }) => ({ id: 'ext:' + def.id, name: def.nom, group: def.famille || 'Extensions', desc: def.desc || '',
    get: () => true, set: noop, hidden: { get: () => false, set: noop }, place: null,
    params: (def.reglages || []).map(x => ({ k: x.k, label: x.label || x.k, type: x.type || 'number', min: x.min, max: x.max, step: x.pas, options: x.options,
      // GET_RAPIDE=1: no reparse per get(), to weigh what the settings reread costs.
      get: process.env.GET_RAPIDE ? () => { compteurs.get++; return x.defaut; } : () => { compteurs.get++; const r = JSON.parse(reglagesJSON)[def.id] || {}; return r[x.k] !== undefined ? r[x.k] : x.defaut; }, set: noop })) }));
}

// ── One context per file, with the globals of TT's footprint page ────────────────────────
const payloadSrc = Object.fromEntries(['hfq-sessions.js', 'hfq-contract.js', 'hfq-va.js', 'hfq-composite-vp.js'].map(f => [f, fs.readFileSync(path.join(PAYLOAD, f), 'utf8')]));
class Notification { constructor() {} static requestPermission() { return Promise.resolve('granted'); } }
Notification.permission = 'granted';
function charger(fichier) {
  const src = fs.readFileSync(path.join(RACINE, 'extensions', fichier), 'utf8');
  const defs = [];
  const c = { console, performance, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, setImmediate, Blob, Response, DecompressionStream, TextDecoder, TextEncoder,
    fetch: fetchFaux, Notification, localStorage: { getItem: () => null, setItem: noop, removeItem: noop }, addEventListener: noop, removeEventListener: noop, dispatchEvent: noop,
    location: { search: '', href: 'footprint.html' }, navigator: { language: 'fr-FR' },
    document: { addEventListener: noop, removeEventListener: noop, querySelector: () => null, createElement: () => ({ style: {}, getContext: () => ctx, appendChild: noop, remove: noop }), head: { appendChild: noop }, body: { appendChild: noop } },
    __hfqBoucle: hfqBoucle,
    HFQExt: { etude(d) { defs.push(d); return true; }, etudes: etudesStub, redessiner() { compteurs.redessiner++; return true; }, inventaire() { compteurs.inventaire++; return { etudes: [] }; }, BUDGET_MS: 8 },
    HFQSymGuard: { histFile: (t, s) => '/' + t + (s === 'ES' ? '' : '_' + s) + '.json', expected: () => 'ES' },
    HFQLiveSeed: { ticksJour: () => ({ then(f) { f({ ok: true, complet: true, trous: [] }); } }) } };
  c.window = c; c.self = c; c.globalThis = c;
  const vc = vm.createContext(c);
  for (const f in payloadSrc) vm.runInContext(payloadSrc[f], vc, { filename: f });
  // Footprint page: TT's volume-profile panels (two session panes open, rolling pane closed) and fpVppBundle.
  const VP = c.HFQCompositeVP;
  const last = sessions[sessions.length - 1];
  c.HFQVPPanels = { _dev: { panes: () => [{ id: 'vp1', scope: 'session', on: true, days: 90, st: { vaPct: 0.7 }, title: 'Delta' }, { id: 'vp2', scope: 'session', on: true, days: 90, st: { vaPct: 0.7 }, title: 'Volume' }, { id: 'vp3', scope: 'rolling', on: false, days: 40, st: { vaPct: 0.7 } }] } };
  c.fpVppBundle = (scope, opt) => {
    if (!VP) return null;
    if (scope === 'rolling') return VP.buildRollingFromSessions(sessions, { tick: 0.25, days: opt && opt.days || 20 });
    return VP.buildFromBars(scope === 'visible' ? vis : last.bars, { tick: 0.25, mode: scope });
  };
  const src2 = armer(src);
  vm.runInContext(src2, vc, { filename: fichier });
  for (const d of defs) tousDefs.push({ def: d, fichier });
  return defs;
}

// ── Fake g, built fresh per frame like pe() ──────────────────────────────────────────────
const cpt = { barre: 0, niveaux: 0, x: 0, y: 0, pts: 0, trait: 0, texte: 0, ligne: 0, zone: 0 };
function razCpt() { for (const k in cpt) cpt[k] = 0; }
function faireG(def, etat, r) {
  const a = { gauche: 0, droite: W, haut: 0, bas: H, largeur: W, hauteur: H };
  const d = (p) => { p = p || {}; ctx.strokeStyle = p.couleur || '#8a929c'; ctx.fillStyle = p.couleur || '#8a929c'; ctx.lineWidth = p.epaisseur || 1; ctx.globalAlpha = p.opacite == null ? 1 : p.opacite; ctx.setLineDash(p.pointille ? [4, 4] : []); };
  let y = p2y;
  if (def.sousGraphe) {
    // dessinerPane: auto scale fed by every g.y call, from the previous frame's extent, 6 % padding.
    let mn = etat.ech ? etat.ech.min : 0, mx = etat.ech ? etat.ech.max : 1;
    if (mx - mn < 1e-9) { const e = Math.max(1e-6, Math.abs(mx) * .01); mn -= e; mx += e; }
    const o = (mx - mn) * .06; mn -= o; mx += o;
    let lo = 1 / 0, hi = -1 / 0;
    const hb = H * 0.24;
    y = v => { const u = +v; if (isFinite(u)) { if (u < lo) lo = u; if (u > hi) hi = u; } etat.lo = lo; etat.hi = hi; return hb - (u - mn) / (mx - mn) * hb; };
    etat.min = mn; etat.max = mx;
    a.bas = hb; a.hauteur = hb;
  }
  // A study not admitted on the footprint (poc_barre: candles only) gets the candle chart's scope: the bars on screen.
  const fp = !def.graphes || def.graphes.indexOf('footprint') >= 0;
  const g = { graphe: fp ? 'footprint' : 'bougies', barres: bars, n, premiere: fp ? 0 : n - VIS, derniere: n - 1,
    barre(i) { cpt.barre++; return bars[i]; },
    tick: 0.25, sym: 'ES', seance: 'eth', tf: 1, echelle: 1,
    get prints() { return SANS_TAPE; },
    niveaux(i) { cpt.niveaux++; const b = bars[i]; return Xe(b && b.lv); },
    prixCourant: bars[n - 1].c,
    x: i => { cpt.x++; return xOf(i); }, y: v => { cpt.y++; return y(v); }, prix: y2p, cadre: a,
    trait(s, f) { cpt.trait++; if (!s || s.length < 2) return; d(f); ctx.beginPath(); let p = false; for (const m of s) { cpt.pts++; if (!m || !isFinite(m[0]) || !isFinite(m[1])) { p = false; continue; } if (p) ctx.lineTo(m[0], m[1]); else { ctx.moveTo(m[0], m[1]); p = true; } } ctx.stroke(); },
    ligne(s, f) { cpt.ligne++; const _ = y(s); if (isFinite(_)) { d(f); ctx.beginPath(); ctx.moveTo(a.gauche, _); ctx.lineTo(a.droite, _); ctx.stroke(); } },
    zone(s, f, _) { cpt.zone++; const p = y(s), m = y(f); if (isFinite(p) && isFinite(m)) { d(_); ctx.fillRect(a.gauche, Math.min(p, m), a.largeur, Math.abs(m - p)); } },
    texte(x, yy, s, p) { cpt.texte++; d(p); ctx.font = '10px Avenir'; ctx.fillText(String(s), x, yy); },
    etiquette: noop, demanderMarge: noop, ctx, reglages: r };
  if (def.sousGraphe) { g.min = etat.min; g.max = etat.max; g.valeur = y2p; }
  return g;
}

const yieldLoop = () => new Promise(r => setImmediate(r));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const max = a => a.length ? Math.max(...a) : NaN;
const f1 = v => (isFinite(v) ? v.toFixed(2) : '-').padStart(7);

// One frame: fresh settings, fresh g, timed like We() in hfq-ext.js.
function image(def, etat) {
  const r = defaut(def);
  const g = faireG(def, etat, r);
  const t0 = performance.now();
  let err = null;
  try { ctx.save(); def.dessine(g, r); ctx.restore(); } catch (e) { err = e; }
  const ms = performance.now() - t0;
  if (def.sousGraphe) etat.ech = isFinite(etat.lo) && isFinite(etat.hi) ? { min: etat.lo, max: etat.hi } : null;
  return { ms, err };
}

async function mesurer(def, fichier) {
  const etat = {}, res = { id: def.id, fichier, graphes: (def.graphes || ['tous']).join('/'), sousGraphe: !!def.sousGraphe, erreurs: [] };
  // Phase 1: 50 frames in a row, the first one cold.
  const brut = [];
  for (let k = 0; k < N_IMAGES; k++) { const { ms, err } = image(def, etat); brut.push(ms); if (err) res.erreurs.push(String(err && err.message || err)); await yieldLoop(); }
  res.froid = brut[0]; res.brutMed = med(brut.slice(1)); res.brutMax = max(brut.slice(1)); res.brutSup8 = brut.slice(1).filter(v => v > 8).length;
  // Phase 2: catch-up (spread cold computes, pending fetches, redraw requests), not reported.
  await sleep(50);
  const ratt = [];
  for (let k = 0; k < RATTRAPAGE; k++) { const { ms } = image(def, etat); ratt.push(ms); if (k % 10 === 9) await sleep(2); else await yieldLoop(); }
  await sleep(50);
  res.rattMax = max(ratt); res.rattSup8 = ratt.filter(v => v > 8).length;
  // Phase 3: 50 hot frames, with the call counters.
  const chaud = [];
  const c0 = { ...compteurs }; razCpt(); razCvs();
  for (let k = 0; k < N_IMAGES; k++) { const { ms, err } = image(def, etat); chaud.push(ms); if (err) res.erreurs.push(String(err && err.message || err)); await yieldLoop(); }
  res.chaudMed = med(chaud); res.chaudMax = max(chaud); res.chaudSup8 = chaud.filter(v => v > 8).length;
  res.parImage = Object.fromEntries(Object.entries(cpt).map(([k, v]) => [k, v / N_IMAGES]));
  res.canvas = Object.fromEntries(Object.entries(cvs).map(([k, v]) => [k, Math.round(v / N_IMAGES)]));
  res.etudesParImage = (compteurs.etudes - c0.etudes) / N_IMAGES; res.getParImage = (compteurs.get - c0.get) / N_IMAGES;
  res.redessParImage = (compteurs.redessiner - c0.redessiner) / N_IMAGES; res.inventaire = compteurs.inventaire - c0.inventaire;
  return res;
}

// ── Main ─────────────────────────────────────────────────────────────────────────────────
console.log(`Archive ES : ${sessions.length} séances (${sessions[0].date} → ${sessions[sessions.length - 1].date}), ${n} barres, footprint premiere=0 derniere=${n - 1}, cadre ${W}x${H} px, ${VIS} barres à l'écran, prix ${pBas}–${pHaut}, garde de boucle ${process.env.SANS_GARDE ? 'non' : 'oui'}`);
const parFichier = {};
for (const f of FICHIERS) {
  try { parFichier[f] = charger(f); } catch (e) { console.log(`${f} : chargement impossible (${e && e.message})`); parFichier[f] = []; }
}
reglagesJSON = JSON.stringify(Object.fromEntries(tousDefs.map(({ def }) => [def.id, defaut(def)])));
console.log(`${tousDefs.length} études chargées depuis ${FICHIERS.length} fichiers ; JSON des réglages ${reglagesJSON.length} octets\n`);

const resultats = [];
for (const f of FICHIERS) for (const def of parFichier[f]) {
  try { resultats.push(await mesurer(def, f)); } catch (e) { resultats.push({ id: def.id, fichier: f, erreurs: ['mesure impossible : ' + (e && e.message)] }); }
}
resultats.sort((a, b) => (b.chaudMed || 0) - (a.chaudMed || 0));
const ent = ['étude', 'fichier', 'graphes', 'froid', 'brut méd', 'brut max', 'chaud méd', 'chaud max', '>8 chaud', 'barre/img', 'niv/img', 'x/img', 'y/img', 'pts/img', 'etudes()/img', 'get()/img', 'canvas/img', 'fillRect', 'fill', 'stroke', 'fillText'];
console.log(ent.map((h, k) => k < 3 ? h.padEnd(k === 0 ? 20 : k === 1 ? 20 : 18) : h.padStart(k < 9 ? 10 : k < 17 ? 12 : 9)).join(''));
let somme = 0;
for (const r of resultats) {
  const p = r.parImage || {}, c = r.canvas || {};
  if (r.graphes && r.graphes.indexOf('footprint') >= 0 && isFinite(r.chaudMed)) somme += r.chaudMed;
  console.log([r.id.padEnd(20), r.fichier.padEnd(20), (r.graphes || '').padEnd(18), f1(r.froid).padStart(10), f1(r.brutMed).padStart(10), f1(r.brutMax).padStart(10), f1(r.chaudMed).padStart(10), f1(r.chaudMax).padStart(10),
    String(r.chaudSup8 ?? '-').padStart(10), String(p.barre ?? '-').padStart(12), String(p.niveaux ?? '-').padStart(12), String(p.x ?? '-').padStart(12), String(p.y ?? '-').padStart(12), String(p.pts ?? '-').padStart(12),
    String(r.etudesParImage ?? '-').padStart(12), String(r.getParImage ?? '-').padStart(12), String(c.ops ?? '-').padStart(12), String(c.fillRect ?? '-').padStart(9), String(c.fill ?? '-').padStart(9), String(c.stroke ?? '-').padStart(9), String(c.fillText ?? '-').padStart(9)].join(''));
  if (r.erreurs && r.erreurs.length) console.log('    erreurs : ' + [...new Set(r.erreurs)].slice(0, 3).join(' | '));
  if (r.rattSup8) console.log(`    rattrapage : ${r.rattSup8} image(s) > 8 ms sur ${RATTRAPAGE}, max ${r.rattMax.toFixed(1)} ms`);
}
console.log(`\nSomme des médianes chaudes des études admises sur le footprint, toutes allumées : ${somme.toFixed(2)} ms par image (canvas factice).`);
console.log(`\nfetch servis : ${[...new Set(fetches)].length} distincts (${fetches.length} appels)` + (fetches.length ? ' : ' + [...new Set(fetches)].slice(0, 6).join(', ') + (new Set(fetches).size > 6 ? ' …' : '') : ''));
console.log('froid = 1er appel ; brut = appels 2 à 50 à la suite ; chaud = 50 appels après ' + RATTRAPAGE + ' images de rattrapage et retour de fetch ; compteurs = moyenne par image chaude.');
