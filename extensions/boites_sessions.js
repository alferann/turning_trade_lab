// Boites de sessions : chaque session du monde de TT (Tokyo, Londres, New
// York, cloture) dans une boite de son haut a son bas, de sa premiere a sa
// derniere barre, a sa couleur, comme l'indicateur Sessions de TradingView.
// Heures, noms et couleurs viennent du panneau Sessions du monde de TT,
// comme niveaux_sessions.js (choix de l'utilisateur, 2026-12-07) : chaque
// session court jusqu'au debut de la suivante. En option : nom, traits
// d'ouverture et de cloture, amplitude en ticks, VWAP de la session.
//
// Une barre appartient a la session qui contient son milieu, comme sur les
// bandes de TT. La derniere session du graphe est en cours et grandit avec
// la derniere barre.
//
// Rien n'est tire de donnees manquantes : une session prise en cours, coupee
// avant sa fin ou trouee n'a pas de boite.
(function(){

var ET = 'America/New_York';
// ponytail: minute ET de l'ouverture du graphe, 18:00 en ETH et 09:30 en RTH (ES, NQ).
var OUVERTURE = {eth:1080, rth:570};
// ponytail: duree de la seance du graphe en minutes, 23 h en ETH et 6 h 30 en RTH (ES, NQ) ; au-dela, la pause.
var DUREE = {eth:1380, rth:390};
// Memes defauts que hfq-sessions-monde.js, que le footprint ne charge pas.
var DEFAUTS = [
  {id:'asie', nom:'Tokyo',    h:18, m:0,  tz:ET,              col:'#4bd48e'},
  {id:'eu',   nom:'Londres',  h:8,  m:0,  tz:'Europe/London', col:'#5cb0ff'},
  {id:'us',   nom:'New York', h:9,  m:30, tz:ET,              col:'#e0e6ec'},
  {id:'fin',  nom:'Clôture',  h:16, m:0,  tz:ET,              col:'#b98bff'}
];
// ponytail: budget du premier passage par image ; la suite aux images suivantes.
var BUDGET_MS = 4;
// `n` prochaine barre a lire pour de bon (la derniere se relit a chaque
// passage sur une copie), `vu` taille du graphe au dernier passage, `j` index
// de seance du graphe de la derniere barre lue, `cour` la session en cours,
// `L` les sessions closes, `pret` l'historique rattrape.
var ETAT = {sig:'', n:0, vu:0, j:0, prev:null, ip:-1, F:{}, cour:null, L:[], pret:false};

// Anglais : nom, description, reglages et textes du canevas.
var DESC = 'Chaque session du monde de TT (Tokyo, Londres, New York, clôture) dans une boîte de son haut à son bas, à sa couleur ; en option son nom, ses traits d\'ouverture et de clôture, son amplitude en ticks et son VWAP.';
var DESC_EN = 'Each of TT\'s world sessions (Tokyo, London, New York, close) in a box from its high to its low, in its colour; optionally its name, open and close lines, range in ticks and VWAP.';
var EN = {
  'Boîtes de sessions':'Session Boxes',
  'Session de Tokyo':'Tokyo session', 'Session de Londres':'London session', 'Session de New York':'New York session', 'Session de clôture':'Close session',
  'Opacité des boîtes':'Box opacity', 'Noms des sessions':'Session names', 'Traits d\'ouverture et de clôture':'Open and close lines',
  'Amplitude en ticks':'Range in ticks', 'VWAP de la session':'Session VWAP'
};
EN[DESC] = DESC_EN;
EN[DESC + ' (extensions/boites_sessions.js)'] = DESC_EN + ' (extensions/boites_sessions.js)';

// Le panneau d'etudes s'ouvre dans la fenetre du terminal, au-dessus des
// graphes : le dictionnaire s'enregistre dans chaque fenetre parente.
function anglais(D){
  var w = typeof window !== 'undefined' ? window : null;
  for(var n = 0; w && n < 8; n++){
    try{ if(w.HFQI18n) w.HFQI18n.dict('en', D); }catch(_){}
    try{ w = w.parent !== w ? w.parent : null; }catch(_){ w = null; }
  }
}
// Textes du canevas et des notifications, que HFQI18n ne voit pas.
function tr(s){ return typeof HFQI18n !== 'undefined' && HFQI18n.t ? HFQI18n.t(s) : s; }

anglais(EN);

// Une session modifiee dans TT reclasse toutes les barres.
try{
  if(typeof HFQSessionsMonde !== 'undefined' && HFQSessionsMonde.suivre) HFQSessionsMonde.suivre(function(){
    ETAT.sig = '';
    redessiner();
  });
}catch(_){}

function aujourdhui(){ return new Date().toISOString().slice(0, 10); }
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
// Jours ouvres strictement entre deux dates de seance : une seance manque entre elles.
function ouvresEntre(a, b){
  var d = Date.parse(String(a).slice(0, 10)), f = Date.parse(String(b).slice(0, 10)), n = 0;
  if(!(d < f)) return 0;
  for(d += 864e5; d < f; d += 864e5) if(ouvre(d)) n++;
  return n;
}
// Trou de donnees, en minutes : plus de 10 minutes sans barre au-dela d'une
// barre, le seuil des marques « sans donnee » de TT (HFQLiveSeed.trouEntre).
// Sur ticks, volume ou range, l'ecart entre deux barres est la duree d'une
// barre, pas un trou (une barre de 12 000 ticks d'ES dure jusqu'a 99 min la
// nuit) : la tolerance ne sert pas, les trous se lisent chez TT (trousTicks).
function tolere(g){ return typeof g.tf === 'number' ? Math.max(1, g.tf) + 10 : 60; }
// Trous d'une seance d'un graphe en ticks, volume ou range, lus chez TT : la
// page pour la seance du direct (subGap, subTrous de candles.html et
// footprint.html), le memo de HFQLiveSeed.ticksJour pour les jours passes.
// {ok, t:[[m0, m1], ...]} en minutes de seance, bornes incluses ; null tant
// que la reponse n'est pas la (session masquee), et tout se relit a son
// arrivee (signature de l'etat effacee). Sans HFQLiveSeed (banc), aucun trou
// connu. Un rachat en cours chez le courtier se redemande 15 s plus tard.
var TROUS = {cle:'', J:{}};
function trousTicks(g, date, vif){
  var cle = [g.sym, g.seance].join('|');
  if(TROUS.cle !== cle){ TROUS.cle = cle; TROUS.J = {}; }
  if(vif){
    var gap = -1, t = [];
    try{ if(typeof subGap === 'function') gap = subGap(); if(typeof subTrous === 'function') t = (subTrous() || []).slice(); }catch(_){}
    if(gap >= 0) t.push([0, gap]);
    return {ok:true, t:t};
  }
  var J = TROUS.J[date];
  if(J && J.exp && maintenant() > J.exp) J = undefined;
  if(J !== undefined) return J;
  var LS = typeof HFQLiveSeed !== 'undefined' ? HFQLiveSeed : null;
  if(!LS || typeof LS.ticksJour !== 'function' || !date) return (TROUS.J[date] = {ok:true, t:[]});
  TROUS.J[date] = null;
  // Reponse rendue dans l'appel (memo synchrone, banc) : servie tout de suite,
  // rien a relire ; sinon tout se relit a son arrivee.
  var sync = true, fini = function(r){
    TROUS.J[date] = r && r.ok ? {ok:r.complet !== false || (r.trous || []).length > 0, t:r.trous || []}
      : r && r.enCours ? {ok:false, t:[], exp:maintenant() + 15000} : {ok:false, t:[]};
    if(!sync){ ETAT.sig = ''; redessiner(); }
  };
  try{ LS.ticksJour({sym:g.sym, day:date, session:g.seance, attendre:false}).then(fini, function(){ fini(null); }); }
  catch(_){ fini(null); }
  sync = false;
  return TROUS.J[date];
}
// Seance du direct : celle de la derniere barre quand la page est en direct
// (LIVE_ON de candles.html et footprint.html).
function enDirect(g, b){
  try{ var der = g.barre((g.n | 0) - 1); return !!(typeof LIVE_ON !== 'undefined' && LIVE_ON && der && String(der._date || der._sd || '') === String(b._date || b._sd || '')); }catch(_){ return false; }
}
// Minute de seance sans la pause : la queue d'une session ouverte la veille
// reprend ou la seance du graphe s'arretait.
function minute(x, dur){ return x < 1440 ? Math.min(x, dur) : x - 1440 + dur; }
// Cle d'une barre, pour reconnaitre la derniere lue a son index.
function cleBarre(b){ return b ? (b._date || '') + ':' + b.m : ''; }
function maintenant(){ return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
function redessiner(){
  try{ if(typeof setTimeout !== 'undefined' && HFQExt.redessiner) setTimeout(function(){ HFQExt.redessiner(); }, 0); }catch(_){}
}

var DECAL = {};
// Decalage d'un fuseau par rapport a UTC, en minutes, a midi UTC de la date.
function decalage(tz, date){
  var cle = tz + '|' + date;
  if(DECAL[cle] != null) return DECAL[cle];
  var d = new Date(date + 'T12:00:00Z'), v;
  try{
    var p = new Intl.DateTimeFormat('en-US', {timeZone:tz, hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit'}).formatToParts(d), o = {};
    for(var i = 0; i < p.length; i++) o[p[i].type] = p[i].value;
    v = Math.round((Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute) - d.getTime()) / 60000);
  }catch(_){ v = tz === ET ? -300 : 0; }
  DECAL[cle] = v;
  return v;
}

// Minute de la journee New York d'une heure locale (minutes) dans un fuseau.
function versET(min, tz, date){
  return ((min - decalage(tz, date) + decalage(ET, date)) % 1440 + 1440) % 1440;
}

// Sessions d'une date, en minutes de seance du graphe [a, b) : celles de TT,
// sinon DEFAUTS. `table()` et non `bornes()` : une session decochee dans TT
// (« Compter cette session ») compte quand meme, seules les cases de l'etude
// choisissent ce qui s'affiche. Chacune court jusqu'a la suivante ; une fin
// avant le debut passe le minuit de seance (b > 1440).
function fenetres(date, ouv){
  var L = null;
  try{
    if(typeof HFQSessionsMonde !== 'undefined') L = HFQSessionsMonde.table().map(function(s){ return {id:s.id, nom:s.nom, col:s.col, d:HFQSessionsMonde.debutET(s, date) / 60}; });
  }catch(_){ L = null; }
  if(!L) L = DEFAUTS.map(function(s){ return {id:s.id, nom:s.nom, col:s.col, d:versET(s.h * 60 + s.m, s.tz, date)}; });
  L.sort(function(a, b){ return a.d - b.d; });
  L.forEach(function(s, k){ s.f = L[(k + 1) % L.length].d; });
  return L.map(function(s){
    var a = (s.d - ouv + 1440) % 1440, b = (s.f - ouv + 1440) % 1440;
    return {id:s.id, nom:s.nom, col:s.col, a:a, b:b <= a ? b + 1440 : b};
  });
}


// Date de seance d'une barre : `_date` sur les bougies, `_sd` sur le footprint.
function dateDe(b){ return String(b._date || b._sd || '').slice(0, 10); }

// Classe une barre dans sa session et l'y ajoute. Une session se reconnait a
// son id et a la seance du graphe ou elle s'ouvre (`j`, moins un dans la
// queue d'une session ouverte la veille). Elle est complete (`ok`) si sa
// premiere barre suit son debut, sa derniere precede sa fin (a sa cloture)
// et deux barres ne s'ecartent pas de plus de P.tol minutes, sans barre de
// comblement ; sur ticks, volume ou range (P.ticks), si aucun trou connu de
// TT ne touche sa fenetre.
// Fin d'une session en minutes du graphe, ramenee a la cloture anticipee du CME le jour ou
// elle tombe avant (une session US un lendemain de Thanksgiving finit a 13:15 ET, pas 16:00).
function fin(s, q, date, P){
  var b = minute(s.b, P.dur), c = q ? null : clotureCME(date);
  return c === null ? b : Math.min(b, (c - P.ouv + 1440) % 1440);
}
function lit(S, b, i, j, P){
  var date = dateDe(b) || aujourdhui();
  var F = S.F[date] || (S.F[date] = fenetres(date, P.ouv).sort(function(x, y){ return x.a - y.a; }));
  var m = +b.m + P.demi, s = null, q = 0;
  for(var k = 0; k < F.length && !s; k++){
    if(m >= F[k].a && m < F[k].b) s = F[k];
    else if(m + 1440 >= F[k].a && m + 1440 < F[k].b){ s = F[k]; q = 1; }
  }
  if(!s) return;
  var cle = s.id + ':' + (j - q);
  if(!S.cour || S.cour.cle !== cle){
    if(S.cour && S.cour.i0 >= 0){
      if(!P.ticks && S.cour.b - S.cour.t > P.tol) S.cour.ok = false;
      S.L.push(S.cour);
    }
    S.cour = {id:s.id, cle:cle, nom:s.nom, col:s.col, a:minute(s.a, P.dur), b:fin(s, q, date, P), t:-1, ok:true,
      i0:-1, i1:-1, h:-Infinity, l:Infinity, o:NaN, c:NaN, sv:0, spv:0};
  }
  var c = S.cour;
  if(b._trou){ c.ok = false; return; }
  // Les barres tombent avant la pause : seule la queue d'une session ouverte la veille passe par minute().
  var t = q ? m + P.dur : m;
  if(P.ticks){
    var T = trousTicks(P.g, date, enDirect(P.g, b)), wa = q ? s.a - 1440 : s.a, wb = q ? s.b - 1440 : s.b;
    if(!T || !T.ok || T.t.some(function(h){ return h[0] < wb && h[1] >= wa; })) c.ok = false;
  }
  else if(t - (c.t < 0 ? c.a : c.t) > P.tol) c.ok = false;
  c.t = t;
  if(c.i0 < 0){ c.i0 = i; c.o = +b.o; }
  c.i1 = i; c.c = +b.c;
  if(b.h > c.h) c.h = +b.h;
  if(b.l < c.l) c.l = +b.l;
  // VWAP : volume de chaque niveau du footprint, sinon (H+L+C)/3 au volume de la barre.
  var lv = b.lv;
  if(lv && lv.length) for(k = 0; k < lv.length; k++){ var v = (lv[k][1] || 0) + (lv[k][2] || 0); c.sv += v; c.spv += lv[k][0] * v; }
  else if(b.v > 0){ c.sv += +b.v; c.spv += (+b.h + +b.l + +b.c) / 3 * b.v; }
}

// Index de seance du graphe d'une barre : un jour ouvre sans seance en saute un.
function seanceDe(S, b){
  if(!S.prev) return 0;
  var d = dateDe(b), p = dateDe(S.prev);
  return S.j + (d && p ? (d !== p ? 1 + ouvresEntre(p, d) : 0) : +b.m < +S.prev.m ? 1 : 0);
}

// Incremental : les barres closes ne se lisent qu'une fois ; la derniere, qui
// grossit encore, se lit a chaque passage sur une copie de la session en
// cours (le VWAP ne la compte qu'une fois). Un graphe qui raccourcit, une
// autre serie ou une derniere barre lue qui n'est plus a son index (barres
// inserees plus tot) repart de zero ; la lecture s'etale sur plusieurs images
// au-dela de BUDGET_MS. Rend {pret, occ}, sessions closes puis en cours.
function calcul(g, r){
  var S = ETAT, n = g.n | 0, b0 = n ? g.barre(0) : null, b;
  var sig = [g.sym, g.tf, g.seance, g.tick, cleBarre(b0)].join('|');
  if(sig !== S.sig || n < S.vu || (S.prev && cleBarre(g.barre(S.ip)) !== cleBarre(S.prev))){
    S.sig = sig; S.n = 0; S.j = 0; S.prev = null; S.ip = -1; S.F = {}; S.cour = null; S.L = []; S.pret = false;
  }
  S.vu = n;
  // Milieu de la barre sur les unites de temps en minutes, comme les bandes de TT.
  var P = {ouv:OUVERTURE[g.seance] != null ? OUVERTURE[g.seance] : 1080, demi:typeof g.tf === 'number' ? g.tf / 2 : 0,
    dur:DUREE[g.seance] || 1380, tol:tolere(g), ticks:typeof g.tf !== 'number', g:g};
  for(var i = S.n, t0 = maintenant(); i < n - 1; i++){
    if(!(i & 255) && i > S.n && maintenant() - t0 > BUDGET_MS){ S.n = i; redessiner(); return {pret:false, occ:[]}; }
    if(!(b = g.barre(i))) continue;
    var j = seanceDe(S, b);
    lit(S, b, i, j, P);
    S.j = j; S.prev = b; S.ip = i;
  }
  S.n = Math.max(S.n, n - 1); S.pret = true;
  var V = {F:S.F, L:S.L.slice(), cour:S.cour ? Object.assign({}, S.cour) : null};
  if(n && (b = g.barre(n - 1))) lit(V, b, n - 1, seanceDe(S, b), P);
  return {pret:true, occ:V.cour && V.cour.i0 >= 0 ? V.L.concat([V.cour]) : V.L};
}

function trait(g, x0, x1, p, col, o){
  var y = g.y(p);
  g.trait([[x0, y], [x1, y]], Object.assign({couleur:col}, o));
}

HFQExt.etude({
  id:'boites-sessions',
  nom:'Boîtes de sessions',
  famille:'Niveaux',
  desc:DESC,
  graphes:['bougies','footprint'],
  reglages:[
    {k:'asie', label:'Session de Tokyo', type:'check', defaut:true},
    {k:'eu', label:'Session de Londres', type:'check', defaut:true},
    {k:'us', label:'Session de New York', type:'check', defaut:true},
    {k:'fin', label:'Session de clôture', type:'check', defaut:false},
    {k:'opac', label:'Opacité des boîtes', type:'number', defaut:0.15, min:0, max:1, pas:0.05},
    {k:'noms', label:'Noms des sessions', type:'check', defaut:false},
    {k:'oc', label:'Traits d\'ouverture et de clôture', type:'check', defaut:false},
    {k:'plage', label:'Amplitude en ticks', type:'check', defaut:false},
    {k:'vwap', label:'VWAP de la session', type:'check', defaut:false}
  ],
  calcul:calcul,
  outils:{fenetres:fenetres},
  dessine:function(g, r){
    var S = calcul(g, r), F = g.cadre, e = g.echelle || 1, c = g.ctx, n = g.n | 0, tick = g.tick || 0.25;
    if(!S.pret || !n) return;
    // Largeur d'une barre : les boites vont du bord gauche de la premiere au bord droit de la derniere.
    var pas = n > 1 ? Math.abs(g.x(1) - g.x(0)) : 6 * e;
    S.occ.forEach(function(o){
      if(!r[o.id] || !o.ok) return;
      var x0 = g.x(o.i0) - pas / 2, x1 = g.x(o.i1) + pas / 2;
      if(x1 < F.gauche || x0 > F.droite) return;
      var yh = g.y(o.h), yl = g.y(o.l), yt = Math.min(yh, yl), yb = Math.max(yh, yl);
      if(c && +r.opac > 0){
        c.save(); c.globalAlpha = Math.min(1, +r.opac); c.fillStyle = o.col;
        c.fillRect(x0, yt, x1 - x0, yb - yt);
        c.restore();
      }
      if(r.oc){
        trait(g, x0, x1, o.o, o.col, {opacite:0.8, pointille:[6, 4]});
        trait(g, x0, x1, o.c, o.col, {opacite:0.8, pointille:[2, 3]});
      }
      if(r.vwap && o.sv > 0) trait(g, x0, x1, o.spv / o.sv, o.col, {opacite:0.9, epaisseur:1.5});
      if(r.noms) g.texte(x0 + 3 * e, yt - 3 * e, tr(o.nom), {couleur:o.col, taille:10, base:'bottom'});
      if(r.plage) g.texte(x0 + 3 * e, yb + 3 * e, Math.round((o.h - o.l) / tick) + ' t', {couleur:o.col, taille:10, base:'top'});
    });
  }
});

})();
