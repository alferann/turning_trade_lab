// Points pivots : PP, R1 a R3 et S1 a S3 journaliers, hebdomadaires et
// mensuels, calcules sur le haut, le bas, la cloture (et l'ouverture pour
// DeMark) de la periode precedente, traces en marches sur les barres de
// chaque periode. Formule au choix : classique, Fibonacci, Camarilla, Woodie,
// DeMark. Une sous-section par periode, ouverte par une case a cocher, avec
// sa couleur et son opacite.
//
// Les periodes se lisent sur la date de seance des barres : le footprint ne
// datant pas les siennes, il n'y a la que les pivots journaliers. Une semaine
// ou un mois precedent qui n'est pas charge en entier (chaque jour ouvre, du
// premier au dernier) ne donne pas de pivots, ni une veille qui ne couvre pas
// sa seance (historique en ticks encore en cours de chargement, debut
// d'historique en pleine seance) ou qui n'est pas le jour ouvre d'avant.
(function(){

// ponytail: minutes de seance de RTH (09:30 a 16:00 ET) sur un graphe ETH ouvert a 18:00 ET (ES, NQ).
var RTH = [930, 1320];
// ponytail: duree de la seance du graphe en minutes, 23 h en ETH et 6 h 30 en RTH (ES, NQ).
var DUREE = {eth:1380, rth:390};
// Une seance est complete si ses barres partent dans la premiere heure et
// vont jusqu'a 4 h de la fin : une cloture anticipee de jour ferie passe.
var MARGE = [60, 240];
// Un jour des fichiers, en barres d'une minute, va jusqu'a 3 min de la fin :
// sinon un fichier coupe des heures avant la cloture passait pour complet
// (2026-12-21, relecture de vwap_precedent.js qui en est la copie).
var MARGE_FICHIER = 3;
// Dessin du mois au jour, pour que le journalier passe au-dessus.
var PERIODES = [{k:'mois', p:'m'}, {k:'sem', p:'w'}, {k:'jour', p:''}];
var FILET = ' ────────────────────';
var SEANCES = {sig:'', gen:0, n:0, der:'', J:[], prev:null, sess:0, trous:[]}, CACHE = {cle:'', P:null};

// Anglais : nom, description, reglages et options tels que le panneau les affiche.
var DESC = 'PP, R1 à R3, S1 à S3 journaliers, hebdomadaires et mensuels, formule classique, Fibonacci, Camarilla, Woodie ou DeMark, une couleur par période.';
var DESC_EN = 'Daily, weekly and monthly PP, R1 to R3, S1 to S3, classic, Fibonacci, Camarilla, Woodie or DeMark formula, one color per period.';
var EN = {
  'Points pivots Pro':'Pivot Points Pro', 'Variante':'Variant',
  'Calcul sur RTH seul (graphe ETH)':'Computed on RTH only (ETH chart)',
  'Étiquettes sur le graphe':'Labels on the chart'
};
EN['Pivots journaliers' + FILET] = 'Daily pivots' + FILET;
EN['Pivots hebdomadaires' + FILET] = 'Weekly pivots' + FILET;
EN['Pivots mensuels' + FILET] = 'Monthly pivots' + FILET;
EN[DESC] = DESC_EN;
EN[DESC + ' (extensions/pivots.js)'] = DESC_EN + ' (extensions/pivots.js)';

// Etiquettes d'axe posees une fois l'image de la page finie : hfq-ext.js
// rogne le dessin des etudes au cadre du graphe, qui s'arrete au bord de la
// gouttiere des prix (right = axisLeft) ; le prix, et le nom en « Intitule dans
// la gouttiere », y etaient coupes.
// ponytail: microtache comme devant() de confluence.js, appel direct sans canevas (bancs) ; a retirer si HFQExt cesse de rogner g.etiquette.
var ETIQ_AXE = null;
function etiqAxe(g, p, o){
  var c = g.ctx;
  if(!c || !c.getTransform) return g.etiquette(p, o);
  if(!ETIQ_AXE){
    ETIQ_AXE = {c:c, T:c.getTransform(), L:[]};
    Promise.resolve().then(function(){
      var D = ETIQ_AXE;
      ETIQ_AXE = null;
      D.c.save();
      try{
        D.c.setTransform(D.T);
        for(var i = 0; i < D.L.length; i++) D.L[i][0].etiquette(D.L[i][1], D.L[i][2]);
      }catch(_){}
      D.c.restore();
    });
  }
  ETIQ_AXE.L.push([g, p, o]);
}

// Le panneau d'etudes s'ouvre dans la fenetre du terminal, au-dessus des
// graphes : le dictionnaire s'enregistre dans chaque fenetre parente.
function anglais(D){
  var w = typeof window !== 'undefined' ? window : null;
  for(var n = 0; w && n < 8; n++){
    try{ if(w.HFQI18n) w.HFQI18n.dict('en', D); }catch(_){}
    try{ w = w.parent !== w ? w.parent : null; }catch(_){ w = null; }
  }
}
anglais(EN);

// Semaine ISO d'une date AAAA-MM-JJ, en cle triable.
function semaine(cle){
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(cle);
  if(!m) return '';
  var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  var j = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - j);
  var an = d.getUTCFullYear();
  var num = Math.ceil(((d - Date.UTC(an, 0, 1)) / 86400000 + 1) / 7);
  return an + '-' + (num < 10 ? '0' : '') + num;
}

// Date AAAA-MM-JJ en millisecondes UTC, null si la cle n'est pas une date.
function jour(cle){
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(cle);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
}

// Jours de fermeture complete du CME (Jour de l'An, Vendredi saint, Noel,
// reports compris), lus dans le calendrier de TT (HFQSessions.feriesUS) ; les
// seances ecourtees restent ouvrees. Sans ce calendrier, tout jour de semaine l'est.
var FERMES = {};
function ouvre(ms){
  var d = new Date(ms), an = d.getUTCFullYear();
  if(!(d.getUTCDay() % 6)) return false;
  if(!FERMES[an]){
    FERMES[an] = {};
    try{ HFQSessions.feriesUS(an).forEach(function(f){ if(f.type === 'ferme') FERMES[an][f.date] = 1; }); }catch(_){}
  }
  return !FERMES[an][d.toISOString().slice(0, 10)];
}

// Cloture anticipee du CME, en minutes ET depuis minuit, null un jour plein : 13:00 les jours
// `reduit` du calendrier de TT (Labor Day, Thanksgiving...), 13:15 le lendemain de Thanksgiving
// et le 24 decembre, que ce calendrier n'ecourte pas : sans eux, la seance du Black Friday du
// 27/11/2026 passait pour coupee (2026-12-09).
// ponytail: indices du CME ; un 3 juillet ecourte certaines annees n'y est pas.
var REDUITS = {};
function clotureCME(date){
  date = String(date).slice(0, 10);
  var an = date.slice(0, 4), d = new Date(Date.parse(date));
  if(!REDUITS[an]){
    REDUITS[an] = {};
    try{ HFQSessions.feriesUS(+an).forEach(function(f){ if(f.type === 'reduit') REDUITS[an][f.date] = 1; }); }catch(_){}
  }
  if(REDUITS[an][date]) return 780;
  if(!(d.getUTCDay() % 6)) return null;
  if(date.slice(5) === '12-24') return 795;
  return d.getUTCMonth() === 10 && d.getUTCDay() === 5 && REDUITS[an][new Date(d.getTime() - 864e5).toISOString().slice(0, 10)] ? 795 : null;
}
// Fin de seance en minutes depuis l'ouverture : `dur`, ou la cloture anticipee du CME, minute 1140 ou
// 1155 sur ETH, 210 ou 225 sur RTH. Sans elle, la marge de 4 h masquait le Labor Day (2026-11-04), puis
// en 45 min, 2H et 4H le lendemain de Thanksgiving et le 24 decembre (2026-12-20).
function finSeance(date, dur){
  var c = clotureCME(date);
  return c === null ? dur : Math.min(dur, dur <= 390 ? c - 570 : c + 360);
}

// Jours ouvres strictement entre deux dates : une seance manque entre elles.
function ouvresEntre(a, b){
  var d = jour(a), f = jour(b), n = 0;
  if(d === null || f === null) return 0;
  for(d += 864e5; d < f; d += 864e5) if(ouvre(d)) n++;
  return n;
}

// Jours ouvres de la semaine ou du mois d'une date : une periode close en
// compte autant de seances si elle est chargee de son premier jour a son dernier.
function ouvres(T, date){
  var t = jour(date), x = new Date(t), d, fin, n = 0;
  if(T === 'sem'){ d = t - ((x.getUTCDay() + 6) % 7) * 864e5; fin = d + 5 * 864e5; }
  else { d = Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1); fin = Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 1); }
  for(; d < fin; d += 864e5) if(ouvre(d)) n++;
  return n;
}

// Niveaux d'une periode a partir du haut, du bas, de la cloture et de l'ouverture de la precedente.
function niveaux(f, H, L, C, O){
  var E = H - L, pp;
  if(f === 'demark'){
    var X = C < O ? H + 2 * L + C : C > O ? 2 * H + L + C : H + L + 2 * C;
    return [['S1', X / 2 - H], ['PP', X / 4], ['R1', X / 2 - L]];
  }
  if(f === 'camarilla'){
    var q = 1.1 * E;
    return [['S3', C - q / 4], ['S2', C - q / 6], ['S1', C - q / 12], ['PP', (H + L + C) / 3], ['R1', C + q / 12], ['R2', C + q / 6], ['R3', C + q / 4]];
  }
  pp = f === 'woodie' ? (H + L + 2 * C) / 4 : (H + L + C) / 3;
  if(f === 'fibonacci') return [['S3', pp - E], ['S2', pp - 0.618 * E], ['S1', pp - 0.382 * E], ['PP', pp], ['R1', pp + 0.382 * E], ['R2', pp + 0.618 * E], ['R3', pp + E]];
  return [['S3', L - 2 * (H - pp)], ['S2', pp - E], ['S1', 2 * pp - H], ['PP', pp], ['R1', 2 * pp - L], ['R2', pp + E], ['R3', H + 2 * (pp - L)]];
}

// Met a jour une periode avec une barre : max, min et derniere cloture se
// reprennent sans dommage sur une barre deja vue qui a grossi.
function ajoute(p, b, i, rth){
  p.fin = i;
  if(b._trou || (rth && (+b.m < RTH[0] || +b.m >= RTH[1]))) return;
  if(p.O === null){ p.O = b.o; p.m0 = +b.m; }
  p.m1 = +b.m;
  p.C = b.c;
  if(b.h > p.H) p.H = b.h;
  if(b.l < p.L) p.L = b.l;
}

function periode(cle, debut, deb, date){ return {cle:cle, debut:debut, date:date || debut, deb:deb, fin:deb, nb:0, H:-Infinity, L:Infinity, O:null, C:null, m0:null, m1:null, complet:true, niv:null}; }

// Vrai si les barres comptees de la seance couvrent la fenetre f [debut, fin) en minutes, fin ramenee a 13:00 ET un jour ecourte.
// `fin` : marge de fin, MARGE[1] par defaut (graphe), MARGE_FICHIER pour un jour des fichiers.
function complete(p, f, fin){ return p.O !== null && p.m0 <= f[0] + MARGE[0] && p.m1 >= finSeance(p.date, f[1]) - (fin === undefined ? MARGE[1] : fin); }

function cleBarre(b){ return b ? (b._date || '') + ':' + b.m : ''; }

// --- Completion par les fichiers (2026-11-04, demande de l'utilisateur) ---
// Un graphe en ticks ne tient que ses dernieres seances, et le mois precedent
// n'y est jamais entier : la veille, la semaine ou le mois qui precede la
// premiere periode du graphe, et les jours qui manquent a cette premiere
// periode, se lisent dans le fichier minute des bougies (vingt-quatre seances
// glissantes), puis, pour les jours plus anciens, dans l'archive minute par
// jour que le hub sert en gzip (_hist/profile_<ROOT>_<date>.json.gz). Un jour
// absent ou incomplet masque la periode : rien sur des donnees manquantes.
function redessiner(){
  try{ if(typeof setTimeout !== 'undefined' && HFQExt.redessiner) setTimeout(function(){ HFQExt.redessiner(); }, 0); }catch(_){}
}
// Change a chaque fichier arrive : les caches qui en dependent se recalculent.
var GEN = 0;
function racine(sym){ return String(sym || '').toUpperCase().replace(/[FGHJKMNQUVXZ]\d{1,2}$/, ''); }
function iso(ms){ return new Date(ms).toISOString().slice(0, 10); }

// Fichier minute des bougies, lu une fois par fetch : seances par date.
var MINUTES = {};
function minutes(g){
  var f;
  try{ f = HFQSymGuard.histFile(g.seance === 'rth' ? '_footprint' : '_footprint_eth', g.sym); }catch(_){ return null; }
  if(!MINUTES[f]){
    var M = MINUTES[f] = {pret:false, S:{}}, fini = function(){ M.pret = true; GEN++; redessiner(); };
    try{
      fetch(f, {cache:'no-cache'}).then(function(rep){ return rep.json(); })
        .then(function(j){ if(j && Array.isArray(j.sessions)) j.sessions.forEach(function(x){ M.S[String(x.date || '').slice(0, 10)] = x; }); fini(); }, fini);
    }catch(_){ M.pret = true; }
  }
  return MINUTES[f];
}

// Minute depuis 18:00 ET d'un horodatage unix en secondes, heure d'ete comprise.
var FMT = null;
function minuteET(t){
  if(!FMT) FMT = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York', hour12:false, hour:'2-digit', minute:'2-digit'});
  var h = 0, mi = 0;
  FMT.formatToParts(new Date(t * 1000)).forEach(function(x){ if(x.type === 'hour') h = +x.value % 24; else if(x.type === 'minute') mi = +x.value; });
  return (h >= 18 ? h - 18 : h + 6) * 60 + mi;
}

// Date de seance (AAAA-MM-JJ) d'un horodatage unix en secondes : la seance
// ouverte a 18:00 ET porte la date du lendemain.
var FMTJ = null;
function dateSeanceET(t){
  if(!FMTJ) FMTJ = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'});
  var y = '', mo = '', d = '';
  FMTJ.formatToParts(new Date((t + 6 * 3600) * 1000)).forEach(function(x){ if(x.type === 'year') y = x.value; else if(x.type === 'month') mo = x.value; else if(x.type === 'day') d = x.value; });
  return y + '-' + mo + '-' + d;
}
// Fichier de l'archive, lu une fois : {pret, j, puis}, j le
// JSON ou null s'il manque, puis les suites a appeler a l'arrivee. Chaque
// fichier est un jour calendaire UTC (00:00Z a 24:00Z), pas une seance
// (2026-11-04) : la seance d'une date commence la veille a 18:00 ET, dans le
// fichier de la veille, et le fichier d'une date finit par les premieres
// heures de la seance suivante.
var FICHIERS = {};
function fichier(sym, date){
  var k = racine(sym) + '|' + date, F = FICHIERS[k];
  if(F) return F;
  F = FICHIERS[k] = {pret:false, j:null, puis:[]};
  var fini = function(){ F.pret = true; var L = F.puis; F.puis = []; for(var i = 0; i < L.length; i++) L[i](); };
  try{
    fetch('/_hist/profile_' + racine(sym) + '_' + date + '.json.gz', {cache:'no-cache'})
      .then(function(rep){ if(!rep.ok) throw new Error('absent'); return rep.arrayBuffer(); })
      .then(function(buf){ return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json(); })
      .then(function(j){ F.j = j; fini(); }, fini);
  }catch(_){ fini(); }
  return F;
}
// Barres de la seance `date` parmi celles des fichiers J, par date de seance,
// au format des seances du fichier minute ({date, bars:[{m, o, h, l, c, v,
// lv}]}) ; null si un fichier manque ou est incomplet.
function convertir(J, date){
  var bars = [];
  for(var n = 0; n < J.length; n++){
    var j = J[n];
    if(!j || !Array.isArray(j.bars) || j.complete === false) return null;
    for(var i = 0; i < j.bars.length; i++){
      var b = j.bars[i], L, lv, q;
      if(dateSeanceET(+b.t) !== date) continue;
      L = b.ladder || []; lv = [];
      for(q = 0; q < L.length; q++) lv.push([+L[q][0], +L[q][1] || 0, +L[q][2] || 0]);
      bars.push({m:minuteET(+b.t), o:+b.o, h:+b.h, l:+b.l, c:+b.c, v:+b.v || 0, lv:lv});
    }
  }
  return bars.length ? {date:date, bars:bars} : null;
}
// Seance d'une date assemblee depuis les fichiers de la veille et du jour,
// lue une fois : {pret, s}.
var HIST = {};
function jourHist(sym, date){
  var k = racine(sym) + '|' + date, J = HIST[k];
  if(J) return J;
  J = HIST[k] = {pret:false, s:null};
  var A = fichier(sym, iso(jour(date) - 864e5)), B = fichier(sym, date);
  var fini = function(){ if(!A.pret || !B.pret) return; J.s = convertir([A.j, B.j], date); J.pret = true; };
  if(A.pret && B.pret){ fini(); return J; }
  var puis = function(){ if(J.pret) return; fini(); if(J.pret){ GEN++; redessiner(); } };
  if(!A.pret) A.puis.push(puis);
  if(!B.pret) B.puis.push(puis);
  return J;
}

// Jours ouvres de la semaine ou du mois d'une date, ou la veille ouvree ('jour').
function joursDe(T, date){
  var t = jour(date), out = [], d, fin, x;
  if(t === null) return out;
  if(T === 'jour'){ for(d = t - 864e5; d > t - 15 * 864e5; d -= 864e5) if(ouvre(d)) return [iso(d)]; return out; }
  x = new Date(t);
  if(T === 'sem'){ d = t - ((x.getUTCDay() + 6) % 7) * 864e5; fin = d + 5 * 864e5; }
  else { d = Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1); fin = Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 1); }
  for(; d < fin; d += 864e5) if(ouvre(d)) out.push(iso(d));
  return out;
}
// Jours ouvres de la periode qui precede celle de la date.
function joursAvant(T, date){
  if(T === 'jour') return joursDe('jour', date);
  var t = jour(date), x = new Date(t), d = T === 'sem' ? t - ((x.getUTCDay() + 6) % 7) * 864e5 : Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1);
  return joursDe(T, iso(d - 864e5));
}

// Seance de l'archive (minutes depuis 18:00 ET) ramenee a une seance RTH : barres
// de 09:30 a 16:00 ET seules, minutes comptees depuis 09:30 comme sur le graphe
// RTH (2026-12-21 : la journee ETH entiere entrait dans les pivots).
function versRth(s){
  var bars = [];
  for(var i = 0; i < s.bars.length; i++){ var b = s.bars[i]; if(b.m >= RTH[0] && b.m < RTH[1]) bars.push(Object.assign({}, b, {m:b.m - RTH[0]})); }
  return {date:s.date, bars:bars};
}

// Periode assemblee jour par jour : la seance du graphe quand elle couvre sa
// fenetre, sinon le fichier minute, sinon l'archive par jour. {p, attente} :
// p null si un jour manque ou est incomplet, attente tant qu'un fichier se lit.
var FICH = {};
function periodeFichiers(g, J, dates, rth, f, cle){
  // SEANCES.gen : la periode prend d'abord les seances du graphe, a relire quand elles changent.
  var k = [g.sym, g.seance, cle, rth, GEN, SEANCES.gen].join('|'), c = FICH[k];
  if(c) return c;
  var p = periode(cle, dates[0] || '', -1, dates[0] || ''), attente = false, ok = dates.length > 0;
  for(var i = 0; i < dates.length && ok; i++){
    var d = dates[i], s = null, j, q;
    for(j = 0; j < J.length; j++) if(J[j].date === d){ s = J[j]; break; }
    if(s && !(s.O !== null && complete(s, f))) s = null;
    if(!s){
      var M = minutes(g), src = M && M.pret ? M.S[d] : null;
      if(M && !M.pret) attente = true;
      else if(!src){ var H = jourHist(g.sym, d); if(!H.pret) attente = true; else src = g.seance === 'rth' && H.s ? H.rth || (H.rth = versRth(H.s)) : H.s; }
      if(src && src.bars){
        s = periode(d, d, 0, d);
        for(q = 0; q < src.bars.length; q++) ajoute(s, src.bars[q], q, rth);
        if(!complete(s, f, MARGE_FICHIER)) s = null;
      }
    }
    if(!s){ ok = false; break; }
    p.nb++;
    if(p.O === null) p.O = s.O;
    p.C = s.C;
    if(s.H > p.H) p.H = s.H;
    if(s.L < p.L) p.L = s.L;
  }
  return FICH[k] = {p:ok && !attente ? p : null, attente:attente && ok};
}

// Seances du graphe, barre de debut et de fin, haut, bas, ouverture et
// cloture. Incremental : si le graphe a seulement grandi, la derniere barre
// connue est reprise et seules les nouvelles sont lues. Si elle n'est plus a
// son index (barres inserees plus tot, comme l'historique en ticks qui se
// remplit), tout repart de zero ; `gen` change alors pour vider le cache.
function seances(S, g, rth){
  var n = g.n | 0, b0 = n ? g.barre(0) : null, b;
  var sig = [g.sym, g.tf, g.seance, rth, cleBarre(b0)].join('|');
  // Un bloc de comblement (_trou) que TT remplace sur place par les vraies barres
  // ne change ni leur nombre ni la derniere : ses index sont gardes et relus
  // (2026-12-21). Pas la bougie provisoire du rejeu (_enCours), qui devient
  // reelle a chaque cloture et se relit comme derniere barre.
  var comble = false;
  for(var t = 0; t < S.trous.length && !comble; t++){ b = g.barre(S.trous[t]); comble = !b || !b._trou; }
  if(comble || sig !== S.sig || n < S.n || (S.n && cleBarre(g.barre(S.n - 1)) !== S.der)){ S.sig = sig; S.gen++; S.n = 0; S.der = ''; S.J = []; S.prev = null; S.sess = 0; S.trous = []; }
  var J = S.J, prev = S.prev, sess = S.sess;
  if(S.n > 0 && J.length && (b = g.barre(S.n - 1))){ ajoute(J[J.length - 1], b, S.n - 1, rth); prev = b; }
  for(var i = S.n; i < n; i++){
    b = g.barre(i);
    if(!b) continue;
    if(!prev || (b._date != null ? b._date !== prev._date : +b.m < +prev.m)){
      if(prev) sess++;
      // Date de seance : `_date` des bougies, sinon `_sd`, que le footprint pose
      // sur ses barres sans les dater ; elle ne sert qu'a voir une veille manquante.
      var date = String(b._date || b._sd || '').slice(0, 10);
      J.push(periode('j' + sess, b._date ? date : '', i, date));
    }
    ajoute(J[J.length - 1], b, i, rth);
    // ponytail: une provisoire qui cesse d'etre la derniere en restant un comblement echappe au controle.
    if(b._trou && !b._enCours) S.trous.push(i);
    prev = b;
  }
  S.n = n; S.prev = prev; S.sess = sess; S.der = cleBarre(prev);
  return J;
}

// Semaines ou mois : les seances datees regroupees par cle.
function regroupe(J, cleDe){
  var out = [], p = null;
  for(var k = 0; k < J.length; k++){
    var s = J[k], c = s.debut && cleDe(s.debut);
    if(!c) continue;
    if(!p || p.cle !== c) out.push(p = periode(c, s.debut, s.deb));
    p.fin = s.fin;
    p.nb++;
    if(!s.complet) p.complet = false;
    if(s.O === null) continue;
    if(p.O === null) p.O = s.O;
    p.C = s.C;
    if(s.H > p.H) p.H = s.H;
    if(s.L < p.L) p.L = s.L;
  }
  return out;
}

// Vrai si la semaine ou le mois a est celui qui precede immediatement p : une
// semaine ou un mois absent du graphe ne passe pas ses pivots au suivant (2026-12-21).
function suit(T, cleDe, a, p){ var av = joursAvant(T, p.debut); return av.length > 0 && cleDe(av[0]) === a.cle; }

// Periodes de chaque type et niveaux tires de la precedente. Les pivots de
// la periode en cours ne dependent pas de ses propres barres : ils ne se
// recalculent qu'a chaque nouvelle barre ou changement de formule.
function calcul(g, r){
  var rth = !!r.rth && g.seance === 'eth', J = seances(SEANCES, g, rth);
  var cle = SEANCES.sig + '|' + SEANCES.gen + '|' + SEANCES.n + '|' + r.formule + '|' + GEN;
  if(cle === CACHE.cle) return CACHE.P;
  var f = rth ? RTH : [0, DUREE[g.seance] || DUREE.eth];
  for(var j = 0; j < J.length; j++) J[j].complet = complete(J[j], f);
  var CLE = {sem:semaine, mois:function(d){ return d.slice(0, 7); }};
  var P = {jour:J, sem:regroupe(J, CLE.sem), mois:regroupe(J, CLE.mois)};
  // Une periode precedente incomplete ne donne pas de pivots : seance qui ne
  // couvre pas sa fenetre ou qui n'est pas le jour ouvre d'avant, semaine ou
  // mois qui contient une seance incomplete ou qui n'a pas tous ses jours ouvres.
  for(var T in P) for(var k = 0; k < P[T].length; k++){
    var a = P[T][k - 1];
    P[T][k].niv = !a || a.O === null || !a.complet || (T === 'jour' ? ouvresEntre(a.date, P[T][k].date) : a.nb < ouvres(T, a.debut) || !suit(T, CLE[T], a, P[T][k])) ? null : niveaux(r.formule, a.H, a.L, a.C, a.O);
  }
  // Par les fichiers : la premiere periode du graphe recoit les pivots de celle
  // d'avant, et la deuxieme ceux de la premiere quand le graphe l'a prise en
  // cours de route (jours d'avant sa premiere barre lus dans les fichiers).
  for(T in P){
    var L = P[T], d0 = L.length ? L[0].date : '', R;
    if(!d0) continue;
    if(!L[0].niv){
      R = periodeFichiers(g, J, joursAvant(T, d0), rth, f, T + '|avant|' + d0);
      if(R.p) L[0].niv = niveaux(r.formule, R.p.H, R.p.L, R.p.C, R.p.O);
    }
    if(L.length > 1 && !L[1].niv){
      R = periodeFichiers(g, J, T === 'jour' ? [d0] : joursDe(T, d0), rth, f, T + '|premiere|' + d0);
      if(R.p && (T === 'jour' ? !ouvresEntre(d0, L[1].date) : suit(T, CLE[T], L[0], L[1]))) L[1].niv = niveaux(r.formule, R.p.H, R.p.L, R.p.C, R.p.O);
    }
  }
  CACHE.cle = cle; CACHE.P = P;
  return P;
}

function sousSection(k, label, couleur){
  return [{k:k, label:label + FILET, type:'check', defaut:true}, {k:k + 'C', label:'Couleur', type:'color', defaut:couleur},
    {k:k + 'O', label:'Opacité', type:'number', defaut:1, min:0.05, max:1, pas:0.05}];
}

var def = {
  id:'pivots',
  nom:'Points pivots Pro',
  famille:'Niveaux',
  desc:DESC,
  graphes:['bougies','footprint'],
  reglages:[
    // Libelles, options et defauts communs alignes sur l'etude « Points pivots » de TT 1.0 (points-pivots.js) ;
    // les cles d'avant (formule, etiq) restent, pour garder les reglages enregistres.
    {k:'formule', label:'Variante', type:'select', defaut:'classique', options:[['classique','Classique'],['fibonacci','Fibonacci'],['camarilla','Camarilla'],['woodie','Woodie'],['demark','DeMark']]},
    {k:'niveaux', label:'Résistances et supports', type:'select', defaut:'3', options:[['1','R1 et S1'],['2','R1 à R2, S1 à S2'],['3','R1 à R3, S1 à S3']]},
    {k:'rth', label:'Calcul sur RTH seul (graphe ETH)', type:'check', defaut:false},
    {k:'etiquettes', label:'Étiquettes dans la gouttière', type:'check', defaut:true},
    {k:'etiq', label:'Étiquettes sur le graphe', type:'check', defaut:true},
    {k:'epais', label:'Épaisseur', type:'number', defaut:1, min:0.5, max:3, pas:0.5}
  ].concat(sousSection('jour', 'Pivots journaliers', '#5aa9e6'), sousSection('sem', 'Pivots hebdomadaires', '#ffb347'), sousSection('mois', 'Pivots mensuels', '#e0567f')),
  calcul:calcul,
  outils:{niveaux:niveaux, ouvres:ouvres, ouvresEntre:ouvresEntre, semaine:semaine, complete:complete, finSeance:finSeance, joursDe:joursDe, joursAvant:joursAvant, minuteET:minuteET},
  dessine:function(g, r){
    var P = calcul(g, r), F = g.cadre, e = g.echelle || 1;
    var deb = Math.max(0, g.premiere | 0), fin = Math.min(g.derniere | 0, (g.n | 0) - 1);
    if(fin < deb) return;
    // Niveaux au pas de l'instrument et R/S limites au nombre choisi, comme l'etude de TT.
    var tk = g.tick > 0 ? g.tick : 0, nR = Math.max(1, Math.min(3, Math.round(+r.niveaux || 3)));
    var ep = Math.max(0.5, +r.epais || 1);
    for(var t = 0; t < PERIODES.length; t++){
      var T = PERIODES[t], L = P[T.k], col = r[T.k + 'C'], op = +r[T.k + 'O'];
      if(!r[T.k]) continue;
      for(var k = 0; k < L.length; k++){
        var p = L[k];
        if(!p.niv || p.fin < deb || p.deb > fin) continue;
        // La periode en cours se prolonge jusqu'au bord droit.
        var x0 = g.x(Math.max(p.deb, deb)), x1 = k === L.length - 1 ? F.droite : g.x(Math.min(p.fin, fin));
        for(var j = 0; j < p.niv.length; j++){
          var nom = p.niv[j][0];
          if(nom !== 'PP' && +nom.charAt(1) > nR) continue;
          var prix = tk ? Math.round(p.niv[j][1] / tk) * tk : p.niv[j][1], y = g.y(prix);
          g.trait([[x0, y], [x1, y]], {couleur:col, opacite:op, epaisseur:nom === 'PP' ? 1.5 * ep : ep});
          if(r.etiq) g.texte(Math.max(x0, F.gauche) + 3 * e, y - 2 * e, T.p + nom, {couleur:col, opacite:op, taille:10, base:'bottom'});
          if(r.etiquettes !== false && k === L.length - 1 && g.etiquette) etiqAxe(g, prix, {couleur:col, texte:T.p + nom});
        }
      }
    }
  }
};

HFQExt.etude(def);

})();
