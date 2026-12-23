// VWAP precedent : le VWAP final de la seance, de la semaine ISO et du mois
// precedents (pdVWAP, pwVWAP, pmVWAP), en ligne horizontale sur les barres de
// chaque periode, en marches comme les pivots. Calcule comme VWAP Pro avec sa
// source par defaut : volume par prix du footprint quand la barre en a, sinon
// (H+L+C)/3 x volume. La ligne tombe donc sur le dernier point de la courbe
// DVWAP, wVWAP ou mVWAP de VWAP Pro de la periode d'avant. Une sous-section par
// periode, ouverte par une case a cocher, avec sa couleur et son opacite.
//
// Les periodes se lisent sur la date de seance des barres (`_date` des bougies,
// `_sd` du footprint). Une semaine ou un mois precedent qui n'est pas charge en
// entier (chaque jour ouvre, du premier au dernier) ne donne rien, ni une
// veille qui ne couvre pas sa seance (historique en ticks encore en cours de
// chargement, debut d'historique en pleine seance) ou qui n'est pas le jour
// ouvre d'avant. Ce qui manque avant la premiere periode du graphe se lit dans
// le fichier minute des bougies, puis dans l'archive par jour du hub.
(function(){

// ponytail: duree de la seance du graphe en minutes, 23 h en ETH et 6 h 30 en RTH (ES, NQ).
var DUREE = {eth:1380, rth:390};
// ponytail: minutes de seance de RTH (09:30 a 16:00 ET) comptees depuis 18:00 ET, pour lire l'archive (ETH) sur un graphe RTH.
var RTH = [930, 1320];
// Une seance du graphe est complete si ses barres partent dans la premiere heure
// (strictement, comme VWAP Pro) et vont jusqu'a 4 h de la fin : la derniere
// bougie 4H ou 2H s'ouvre bien avant la cloture. Un jour des fichiers, en barres
// d'une minute, doit aller jusqu'a 3 min de la fin : sinon un fichier coupe des
// heures avant la cloture passait pour complet (relecture du 2026-12-21).
var MARGE = [60, 240], MARGE_FICHIER = 3;
// Dessin du mois au jour, pour que le journalier passe au-dessus.
var PERIODES = [{k:'mois', nom:'pmVWAP'}, {k:'sem', nom:'pwVWAP'}, {k:'jour', nom:'pdVWAP'}];
var FILET = ' ────────────────────';
var SEANCES = {sig:'', gen:0, n:0, der:'', J:[], prev:null, sess:0, trous:[]}, CACHE = {cle:'', P:null};
// ponytail: budget du calcul a froid par image, comme vwap_pro.js : lire le volume par prix d'un footprint
// entier (82 000 barres) prenait 94 ms d'un coup, et un mois de fichiers minute 17 ms (2026-12-21) ; la suite aux images suivantes.
var BUDGET_MS = 4;
// Echeance du calcul en cours (0 : aucune, bancs et calcul()), et vrai si un jour des fichiers a ete remis a l'image suivante.
var ECHEANCE = 0, REPORTE = false;
function maintenant(){ return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }

// Anglais : nom, description, reglages et options tels que le panneau les affiche.
var DESC = 'VWAP final de la séance, de la semaine et du mois précédents (pdVWAP, pwVWAP, pmVWAP), en niveau horizontal sur chaque période, une couleur par période.';
var DESC_EN = 'Final VWAP of the previous session, week and month (pdVWAP, pwVWAP, pmVWAP), as a horizontal level over each period, one color per period.';
var EN = {
  'VWAP précédent':'Prior VWAP', 'Étiquettes sur le graphe':'Labels on the chart', 'Étiquettes d\'axe':'Axis labels'
};
EN['VWAP de la séance précédente' + FILET] = 'Prior session VWAP' + FILET;
EN['VWAP de la semaine précédente' + FILET] = 'Prior week VWAP' + FILET;
EN['VWAP du mois précédent' + FILET] = 'Prior month VWAP' + FILET;
EN[DESC] = DESC_EN;
EN[DESC + ' (extensions/vwap_precedent.js)'] = DESC_EN + ' (extensions/vwap_precedent.js)';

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

// Met a jour une periode avec une barre, comme VWAP Pro en source `auto` :
// volume par prix (bid + ask de `lv`) si la barre en a, sinon (H+L+C)/3 x
// volume ; barres de comblement ignorees. Les sommes gardent a part la
// derniere barre (v1, pv1) : relue quand elle a grossi, elle remplace sa
// contribution d'avant au lieu de compter deux fois, et l'ordre des additions
// reste celui d'un calcul neuf.
function ajoute(p, b, i){
  p.fin = i;
  if(i !== p.i1){ p.V0 += p.v1; p.PV0 += p.pv1; p.i1 = i; }
  var v = 0, pv = 0, lv = b.lv, w, k;
  if(!b._trou){
    if(p.m0 === null) p.m0 = +b.m;
    p.m1 = +b.m;
    if(lv && lv.length){
      for(k = 0; k < lv.length; k++){ w = (lv[k][1] || 0) + (lv[k][2] || 0); if(w > 0){ v += w; pv += lv[k][0] * w; } }
    } else { w = +b.v || 0; v = w; pv = (b.h + b.l + b.c) / 3 * w; }
  }
  p.v1 = v; p.pv1 = pv;
  p.V = p.V0 + v; p.PV = p.PV0 + pv;
}

function periode(cle, debut, deb, date){ return {cle:cle, debut:debut, date:date || debut, deb:deb, fin:deb, nb:0, V:0, PV:0, V0:0, PV0:0, i1:-1, v1:0, pv1:0, m0:null, m1:null, complet:true, niv:null}; }

// VWAP d'une periode, null sans volume.
function vwap(p){ return p && p.V > 0 ? p.PV / p.V : null; }

// Vrai si les barres comptees de la seance couvrent la fenetre f [debut, fin) en minutes, fin ramenee a la cloture anticipee du CME.
// `fin` : marge de fin, MARGE[1] par defaut (graphe), MARGE_FICHIER pour un jour des fichiers.
function complete(p, f, fin){ return p.m0 !== null && p.m0 < f[0] + MARGE[0] && p.m1 >= finSeance(p.date, f[1]) - (fin === undefined ? MARGE[1] : fin); }

// Date de seance AAAA-MM-JJ d'une barre : `_date` des bougies, sinon `_sd`,
// que le footprint pose sur ses barres sans les dater.
function dateDe(b){ return b ? String(b._date || b._sd || '').slice(0, 10) : ''; }
function cleBarre(b){ return b ? dateDe(b) + ':' + b.m : ''; }

// --- Completion par les fichiers (reprise de pivots.js) ---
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
// fichier est un jour calendaire UTC (00:00Z a 24:00Z), pas une seance : la
// seance d'une date commence la veille a 18:00 ET, dans le fichier de la
// veille, et le fichier d'une date finit par les premieres heures de la
// seance suivante.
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
// Date de seance et minute de l'heure UTC d'un horodatage, lues une fois par
// heure : New York est a un nombre entier d'heures d'UTC, et Intl par barre
// coutait 10 a 20 ms par jour d'archive, de quoi suspendre l'etude quand le
// mois precedent entier s'y lit.
var HEURES = {};
function heureET(t){
  var h = Math.floor(t / 3600), x = HEURES[h];
  if(!x) x = HEURES[h] = {d:dateSeanceET(h * 3600), m:minuteET(h * 3600)};
  return x;
}
function convertir(J, date){
  var bars = [];
  for(var n = 0; n < J.length; n++){
    var j = J[n];
    if(!j || !Array.isArray(j.bars) || j.complete === false) return null;
    for(var i = 0; i < j.bars.length; i++){
      var b = j.bars[i], t = +b.t, x = heureET(t), L, lv, q;
      if(x.d !== date) continue;
      L = b.ladder || []; lv = [];
      for(q = 0; q < L.length; q++) lv.push([+L[q][0], +L[q][1] || 0, +L[q][2] || 0]);
      bars.push({m:x.m + Math.floor((t - Math.floor(t / 3600) * 3600) / 60), o:+b.o, h:+b.h, l:+b.l, c:+b.c, v:+b.v || 0, lv:lv});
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
// Seance de l'archive (minutes depuis 18:00 ET) ramenee a une seance RTH : barres
// de 09:30 a 16:00 ET seules, minutes comptees depuis 09:30 comme sur le graphe.
function versRth(s){
  var bars = [];
  for(var i = 0; i < s.bars.length; i++){ var b = s.bars[i]; if(b.m >= RTH[0] && b.m < RTH[1]) bars.push(Object.assign({}, b, {m:b.m - RTH[0]})); }
  return {date:s.date, bars:bars};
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

// Periode assemblee jour par jour : la seance du graphe quand elle couvre sa
// fenetre, sinon le fichier minute, sinon l'archive par jour. {p, attente} :
// p null si un jour manque ou est incomplet, attente tant qu'un fichier se lit.
var FICH = {};
function periodeFichiers(g, J, dates, f, cle){
  // SEANCES.gen : la periode prend d'abord les seances du graphe, a relire quand elles changent (relecture du 2026-12-21).
  var k = [g.sym, g.seance, cle, GEN, SEANCES.gen].join('|'), c = FICH[k];
  if(c) return c;
  var p = periode(cle, dates[0] || '', -1, dates[0] || ''), attente = false, ok = dates.length > 0;
  for(var i = 0; i < dates.length && ok; i++){
    var d = dates[i], s = null, j, q;
    for(j = 0; j < J.length; j++) if(J[j].date === d){ s = J[j]; break; }
    if(s && !complete(s, f)) s = null;
    if(!s){
      var M = minutes(g), src = M && M.pret ? M.S[d] : null;
      if(M && !M.pret) attente = true;
      else if(!src){
        var H = jourHist(g.sym, d);
        if(!H.pret) attente = true;
        else if(H.s) src = g.seance === 'rth' ? H.rth || (H.rth = versRth(H.s)) : H.s;
      }
      // Sommes du jour gardees sur sa source : chaque fichier arrive change GEN
      // et refait la periode, sans relire les barres des jours deja lus.
      if(src && src.bars){
        if(!src._vp){
          // Budget de l'image epuise : ce jour se lira a la suivante, rien n'est mis en cache.
          if(ECHEANCE && maintenant() > ECHEANCE){ REPORTE = true; return {p:null, attente:true}; }
          src._vp = periode(d, d, 0, d);
          for(q = 0; q < src.bars.length; q++) ajoute(src._vp, src.bars[q], q);
        }
        s = complete(src._vp, f, MARGE_FICHIER) ? src._vp : null;
      }
    }
    if(!s){ ok = false; break; }
    p.nb++;
    p.V += s.V;
    p.PV += s.PV;
  }
  return FICH[k] = {p:ok && !attente ? p : null, attente:attente && ok};
}

// Seances du graphe, barre de debut et de fin, sommes du VWAP. Incremental :
// si le graphe a seulement grandi, la derniere barre connue est reprise et
// seules les nouvelles sont lues. Si elle n'est plus a son index (barres
// inserees plus tot, comme l'historique en ticks qui se remplit), tout repart
// de zero ; `gen` change alors pour vider le cache. Passee l'echeance `fin`, la
// lecture s'arrete et S.n dit jusqu'ou elle est allee : l'appel suivant reprend la.
function seances(S, g, fin){
  var n = g.n | 0, b0 = n ? g.barre(0) : null, b;
  var sig = [g.sym, g.tf, g.seance, cleBarre(b0)].join('|');
  // Un bloc de comblement (_trou) que TT remplace sur place par les vraies barres
  // ne change ni leur nombre ni la derniere : ses index sont gardes et relus
  // (relecture du 2026-12-21). Pas la bougie provisoire du rejeu (_enCours),
  // qui devient reelle a chaque cloture : elle remettrait tout a zero.
  var comble = false;
  for(var t = 0; t < S.trous.length && !comble; t++){ b = g.barre(S.trous[t]); comble = !b || !b._trou; }
  if(comble || sig !== S.sig || n < S.n || (S.n && cleBarre(g.barre(S.n - 1)) !== S.der)){ S.sig = sig; S.gen++; S.n = 0; S.der = ''; S.J = []; S.prev = null; S.sess = 0; S.trous = []; }
  var J = S.J, prev = S.prev, sess = S.sess;
  if(S.n > 0 && J.length && (b = g.barre(S.n - 1))){ ajoute(J[J.length - 1], b, S.n - 1); prev = b; }
  for(var i = S.n; i < n; i++){
    if(fin && !(i & 255) && i > S.n && maintenant() > fin) break;
    b = g.barre(i);
    if(!b) continue;
    // Nouvelle seance au changement de date de seance, comme VWAP Pro, ou quand m retombe sur une barre sans date.
    var d = b._date || b._sd;
    if(!prev || (d ? d !== (prev._date || prev._sd) : +b.m < +prev.m)){
      if(prev) sess++;
      var date = dateDe(b);
      J.push(periode('j' + sess, date, i, date));
    }
    ajoute(J[J.length - 1], b, i);
    // ponytail: la bougie provisoire du rejeu (_trou et _enCours) n'est pas gardee, la derniere barre etant relue a chaque appel ; une provisoire qui cesse d'etre la derniere en restant un comblement echappe au controle.
    if(b._trou && !b._enCours) S.trous.push(i);
    prev = b;
  }
  S.n = i; S.prev = prev; S.sess = sess; S.der = cleBarre(prev);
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
    if(s.m0 === null) continue;
    if(p.m0 === null) p.m0 = s.m0;
    p.V += s.V;
    p.PV += s.PV;
  }
  return out;
}

// Vrai si la semaine ou le mois a est celui qui precede immediatement p : une
// semaine ou un mois absent du graphe ne passe pas sa periode a la suivante
// (relecture du 2026-12-21).
function suit(T, cleDe, a, p){ var av = joursAvant(T, p.debut); return av.length > 0 && cleDe(av[0]) === a.cle; }

// Periodes de chaque type et VWAP final de la precedente. Le niveau de la
// periode en cours ne depend pas de ses propres barres : il ne se recalcule
// qu'a chaque nouvelle barre ou fichier arrive. Avec une echeance `fin`
// (dessin), null tant que les barres du graphe ne sont pas toutes lues.
function calcul(g, r, fin){
  var J = seances(SEANCES, g, fin);
  if(SEANCES.n < (g.n | 0)) return null;
  var cle = SEANCES.sig + '|' + SEANCES.gen + '|' + SEANCES.n + '|' + GEN;
  if(cle === CACHE.cle) return CACHE.P;
  ECHEANCE = fin || 0; REPORTE = false;
  var f = [0, DUREE[g.seance] || DUREE.eth];
  for(var j = 0; j < J.length; j++) J[j].complet = complete(J[j], f);
  var CLE = {sem:semaine, mois:function(d){ return d.slice(0, 7); }};
  var P = {jour:J, sem:regroupe(J, CLE.sem), mois:regroupe(J, CLE.mois)};
  // Une periode precedente incomplete ne donne rien : seance qui ne couvre pas
  // sa fenetre ou qui n'est pas le jour ouvre d'avant, semaine ou mois qui
  // contient une seance incomplete ou qui n'a pas tous ses jours ouvres.
  for(var T in P) for(var k = 0; k < P[T].length; k++){
    var a = P[T][k - 1];
    P[T][k].niv = !a || a.m0 === null || !a.complet || (T === 'jour' ? ouvresEntre(a.date, P[T][k].date) : a.nb < ouvres(T, a.debut) || !suit(T, CLE[T], a, P[T][k])) ? null : vwap(a);
  }
  // Par les fichiers : la premiere periode du graphe recoit le VWAP de celle
  // d'avant, et la deuxieme celui de la premiere quand le graphe l'a prise en
  // cours de route (jours d'avant sa premiere barre lus dans les fichiers).
  for(T in P){
    var L = P[T], d0 = L.length ? L[0].date : '', R;
    if(!d0) continue;
    if(L[0].niv === null){
      R = periodeFichiers(g, J, joursAvant(T, d0), f, T + '|avant|' + d0);
      if(R.p) L[0].niv = vwap(R.p);
    }
    if(L.length > 1 && L[1].niv === null){
      R = periodeFichiers(g, J, T === 'jour' ? [d0] : joursDe(T, d0), f, T + '|premiere|' + d0);
      if(R.p && (T === 'jour' ? !ouvresEntre(d0, L[1].date) : suit(T, CLE[T], L[0], L[1]))) L[1].niv = vwap(R.p);
    }
  }
  // Un jour des fichiers remis a l'image suivante : pas de cache, la suite au prochain dessin.
  CACHE.cle = REPORTE ? '' : cle; CACHE.P = P; ECHEANCE = 0;
  return P;
}

// Premier index de [deb, fin] dont l'abscisse atteint x, fin + 1 sinon : g.x
// croit avec l'index. Le footprint passe tout l'historique dans
// premiere..derniere, pas seulement les barres a l'ecran (borne de vwap_pro.js).
function borne(g, deb, fin, x){
  while(deb <= fin){ var m = (deb + fin) >> 1; if(g.x(m) < x) deb = m + 1; else fin = m - 1; }
  return deb;
}

function sousSection(k, label, couleur){
  return [{k:k, label:label + FILET, type:'check', defaut:true}, {k:k + 'C', label:'Couleur', type:'color', defaut:couleur},
    {k:k + 'O', label:'Opacité', type:'number', defaut:1, min:0.05, max:1, pas:0.05}];
}

var def = {
  id:'vwap_precedent',
  nom:'VWAP précédent',
  famille:'Niveaux',
  desc:DESC,
  graphes:['bougies','footprint'],
  reglages:[
    {k:'etiq', label:'Étiquettes sur le graphe', type:'check', defaut:true},
    {k:'axe', label:'Étiquettes d\'axe', type:'check', defaut:false},
    {k:'epais', label:'Épaisseur', type:'number', defaut:1.5, min:0.5, max:4, pas:0.5}
  ].concat(sousSection('jour', 'VWAP de la séance précédente', '#ffd166'), sousSection('sem', 'VWAP de la semaine précédente', '#4fd6e0'), sousSection('mois', 'VWAP du mois précédent', '#b184e0')),
  calcul:function(g, r){ return calcul(g, r); },
  outils:{ouvres:ouvres, ouvresEntre:ouvresEntre, semaine:semaine, complete:complete, finSeance:finSeance, joursDe:joursDe, joursAvant:joursAvant, minuteET:minuteET},
  dessine:function(g, r){
    // Rien n'est dessine tant que le calcul a froid n'a pas rattrape le graphe.
    var P = calcul(g, r, maintenant() + BUDGET_MS), F = g.cadre, e = g.echelle || 1;
    if(!P || REPORTE) redessiner();
    if(!P) return;
    var deb = Math.max(0, g.premiere | 0), fin = Math.min(g.derniere | 0, (g.n | 0) - 1);
    if(fin < deb) return;
    // Une barre de part et d'autre du cadre : le footprint passe tout l'historique.
    deb = Math.max(deb, borne(g, deb, fin, F.gauche) - 1);
    fin = Math.min(fin, borne(g, deb, fin, F.droite));
    if(fin < deb) return;
    var ep = Math.max(0.5, +r.epais || 1.5);
    for(var t = 0; t < PERIODES.length; t++){
      var T = PERIODES[t], L = P[T.k], col = r[T.k + 'C'], op = +r[T.k + 'O'];
      if(!r[T.k]) continue;
      for(var k = 0; k < L.length; k++){
        var p = L[k], der = k === L.length - 1;
        if(p.niv === null || p.fin < deb || p.deb > fin) continue;
        // La periode en cours se prolonge jusqu'au bord droit.
        var x0 = g.x(Math.max(p.deb, deb)), x1 = der ? F.droite : g.x(Math.min(p.fin, fin)), y = g.y(p.niv);
        g.trait([[x0, y], [x1, y]], {couleur:col, opacite:op, epaisseur:ep});
        if(r.etiq) g.texte(Math.max(x0, F.gauche) + 3 * e, y - 2 * e, T.nom, {couleur:col, opacite:op, taille:10, base:'bottom'});
        if(r.axe && der && g.etiquette) etiqAxe(g, p.niv, {couleur:col, texte:T.nom});
      }
    }
  }
};

HFQExt.etude(def);

})();
