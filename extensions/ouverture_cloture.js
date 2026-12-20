// Ouverture et cloture du jour : un trait a l'ouverture de la seance du jour
// et un trait a la cloture de la seance precedente, prolonges jusqu'au bord
// droit ; une fois la seance du jour close, le second passe a sa propre
// cloture. Seance ETH (18:00 ET) ou RTH (09:30 a 16:00 ET, 13:00 les jours
// ecourtes du CME). Demandee par l'utilisateur le 2026-12-07.
//
// Rien n'est tire de donnees manquantes : une ouverture prise en retard, une
// veille coupee avant sa cloture ou un jour ouvre manquant entre les deux
// masquent le trait concerne, raison en legende.
(function(){

var STYLES = [['plein','Plein'],['tirets','Tirets'],['points','Pointillés']];
var POINTILLE = {plein:null, tirets:[6,4], points:[2,3]};
var FILET = ' ────────────────────';
// ponytail: 09:30 et 16:00 ET en minutes depuis l'ouverture 18:00 ET d'un graphe ETH (ES, NQ et le CME en general).
var RTH0 = 930, RTH1 = 1320;
// Ecart tolere en minutes au-dela de la duree d'une barre, seuil de
// HFQLiveSeed.trouEntre ; une heure sur ticks, volume ou range.
var TOL = 10, TOL_TICKS = 60;

// Anglais : nom, description, reglages, options et textes du canevas.
var DESC = 'Un trait à l\'ouverture de la séance du jour et un à la clôture de la séance précédente (à celle du jour une fois close), ETH ou RTH, jusqu\'au bord droit. Masqué si la séance n\'est pas chargée à ses bornes.';
var DESC_EN = 'A line at the open of the day\'s session and one at the previous session\'s close (the day\'s own once closed), ETH or RTH, to the right edge. Hidden if the session is not loaded at its bounds.';
var EN = {
  'Ouverture et clôture du jour':'Daily Open/Close', 'Étiquettes d\'axe':'Axis labels', 'Séance de référence':'Reference session',
  'RTH (09:30 ET)':'RTH (09:30 ET)', 'ETH (18:00 ET)':'ETH (18:00 ET)', 'Style':'Style', 'Étiquettes à gauche':'Labels on the left',
  'Prix dans les étiquettes':'Prices in labels', 'Légende':'Legend',
  'Ouverture':'Open', 'Clôture veille':'Previous close', 'Clôture du jour':'Day close',
  'ouverture : pas encore ouverte':'open: not open yet', 'ouverture masquée : séance prise en retard':'open hidden: session loaded late',
  'clôture masquée : séance incomplète ou absente':'close hidden: session incomplete or missing',
  'clôture masquée : jour ouvré manquant':'close hidden: missing business day',
  'masqué : lecture des trous en cours':'hidden: reading data gaps',
  'séance sans date':'session without a date'
};
EN['Ouverture du jour' + FILET] = 'Day open' + FILET;
EN['Clôture' + FILET] = 'Close' + FILET;
EN[DESC] = DESC_EN;
EN[DESC + ' (extensions/ouverture_cloture.js)'] = DESC_EN + ' (extensions/ouverture_cloture.js)';

// Le panneau d'etudes s'ouvre dans la fenetre du terminal, au-dessus des
// graphes : le dictionnaire s'enregistre dans chaque fenetre parente.
function anglais(D){
  var w = typeof window !== 'undefined' ? window : null;
  for(var n = 0; w && n < 8; n++){
    try{ if(w.HFQI18n) w.HFQI18n.dict('en', D); }catch(_){}
    try{ w = w.parent !== w ? w.parent : null; }catch(_){ w = null; }
  }
}
function tr(s){ return typeof HFQI18n !== 'undefined' && HFQI18n.t ? HFQI18n.t(s) : s; }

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

anglais(EN);

// Date de seance d'une barre : `_date` sur les bougies, `_sd` sur le footprint.
function dateDe(b){ return b ? String(b._date || b._sd || '').slice(0, 10) : ''; }
// Duree d'une barre en minutes sur un graphe en temps, null sur ticks, volume ou range.
function dureeTf(tf){
  if(typeof tf === 'number' && tf > 0) return tf;
  var m = /^(\d+)s$/.exec(String(tf || ''));
  return m ? +m[1] / 60 : null;
}

// Trous connus de TT sur ticks, volume et range, en minutes de seance (copie de
// niveaux_sessions.js) : la seance du direct par subGap/subTrous de la page,
// une seance passee (replay) par HFQLiveSeed.ticksJour.
var TROUS = {cle:'', J:{}};
function maintenant(){ return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
function redessiner(){
  try{ if(typeof setTimeout !== 'undefined' && HFQExt.redessiner) setTimeout(function(){ HFQExt.redessiner(); }, 0); }catch(_){}
}
function enDirect(){ try{ return typeof LIVE_ON !== 'undefined' && !!LIVE_ON; }catch(_){ return false; } }
function trousTicks(g, date){
  var cle = [g.sym, g.seance].join('|');
  if(TROUS.cle !== cle){ TROUS.cle = cle; TROUS.J = {}; }
  if(enDirect()){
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
  var sync = true, fini = function(r){
    TROUS.J[date] = r && r.ok ? {ok:r.complet !== false || (r.trous || []).length > 0, t:r.trous || []}
      : r && r.enCours ? {ok:false, t:[], exp:maintenant() + 15000} : {ok:false, t:[]};
    if(!sync){ CACHE.cle = ''; redessiner(); }
  };
  try{ LS.ticksJour({sym:g.sym, day:date, session:g.seance, attendre:false}).then(fini, function(){ fini(null); }); }
  catch(_){ fini(null); }
  sync = false;
  return TROUS.J[date];
}

// Jours de fermeture complete du CME, lus dans HFQSessions.feriesUS ; sans ce
// calendrier, tout jour de semaine est ouvre. Jours ecourtes (type `reduit`) :
// cloture a 13:00 ET.
var FERIES = {};
function feries(an){
  if(!FERIES[an]){
    FERIES[an] = {ferme:{}, reduit:{}};
    try{ HFQSessions.feriesUS(an).forEach(function(f){ if(FERIES[an][f.type]) FERIES[an][f.type][f.date] = 1; }); }catch(_){}
  }
  return FERIES[an];
}
function ouvre(ms){
  var d = new Date(ms);
  return !!(d.getUTCDay() % 6) && !feries(d.getUTCFullYear()).ferme[d.toISOString().slice(0, 10)];
}
// Jours ouvres strictement entre deux dates de seance : une seance manque entre elles.
function ouvresEntre(a, b){
  var d = Date.parse(a), f = Date.parse(b), n = 0;
  if(!(d < f)) return 0;
  for(d += 864e5; d < f; d += 864e5) if(ouvre(d)) n++;
  return n;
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
// Fenetre de la seance de reference en minutes du graphe : [a, b). Un graphe RTH n'a que la RTH.
function fenetre(g, r, date){
  var c = clotureCME(date);
  if(g.seance === 'rth') return {a:0, b:c !== null ? c - 570 : 390};
  return r.seance === 'rth' ? {a:RTH0, b:c !== null ? c + 360 : RTH1} : {a:0, b:c !== null ? c + 360 : 1380};
}
// Debut de la seance du graphe qui finit a l'index `i` : meme date, minutes qui ne reculent pas.
function debut(g, i){
  var d = dateDe(g.barre(i));
  while(i > 0){ var p = g.barre(i - 1); if(!p || dateDe(p) !== d || +p.m > +g.barre(i).m) break; i--; }
  return i;
}
// Un trou connu de TT (ticks, volume, range) touche-t-il [a, b] ? null tant que la reponse manque.
function troue(g, date, a, b){
  var T = trousTicks(g, date);
  if(!T) return null;
  return !T.ok || T.t.some(function(h){ return h[0] <= b && h[1] >= a; });
}

// {ouv:{p, i}, clo:{p, i, jour}, raisonO, raisonC} ; i : barre d'ou part le trait.
// Mise en cache tant que le graphe, la derniere barre et les reglages ne bougent pas.
// ponytail: cle sur le nombre de barres et la derniere ; une barre inseree par TT change le nombre, une barre remplacee au milieu a nombre egal passerait.
var CACHE = {cle:'', R:null};
function calcul(g, r){
  var n = g.n | 0, der = n ? g.barre(n - 1) : null;
  if(!der) return {};
  var cle = [n, dateDe(der), der.m, der.c, g.seance, g.tf, r.seance].join('|');
  if(cle === CACHE.cle) return CACHE.R;
  var R = {ouv:null, clo:null, raisonO:null, raisonC:null}, date = dateDe(der), tf = dureeTf(g.tf), tol = tf ? tf + TOL : TOL_TICKS;
  if(!date) R.raisonO = 'séance sans date';
  else {
    var s0 = debut(g, n - 1), W = fenetre(g, r, date), i, b, o = -1, f = -1;
    for(i = s0; i < n; i++){
      b = g.barre(i);
      if(!b || +b.m < W.a || +b.m >= W.b) continue;
      if(o < 0) o = i;
      f = i;
    }
    // Ouverture : premiere barre de la fenetre, a moins de `tol` de son debut, pas une barre de comblement.
    var t = o >= 0 && !tf ? troue(g, date, W.a, W.a + tol) : false;
    if(o < 0) R.raisonO = 'ouverture : pas encore ouverte';
    else if(t === null) R.raisonO = 'masqué : lecture des trous en cours';
    else if(t || +g.barre(o).m > W.a + tol || g.barre(o)._trou) R.raisonO = 'ouverture masquée : séance prise en retard';
    else R.ouv = {p:+g.barre(o).o, i:o};
    // Seance du jour close : une barre la suit, ou, hors direct, sa derniere barre atteint la cloture.
    var close = f >= 0 && (f < n - 1 || (!enDirect() && +g.barre(f).m + (tf || 0) >= W.b));
    if(close) R.clo = cloture(g, f, W, date, tf, 'Clôture du jour');
    else {
      // Veille : la seance du graphe qui precede, jour ouvre suivant compris.
      var p = s0 > 0 ? g.barre(s0 - 1) : null, dp = p ? dateDe(p) : '';
      if(!p || !dp) R.raisonC = 'clôture masquée : séance incomplète ou absente';
      else if(ouvresEntre(dp, date)) R.raisonC = 'clôture masquée : jour ouvré manquant';
      else {
        var Wp = fenetre(g, r, dp), q = s0 - 1, p0 = debut(g, q);
        while(q >= p0 && +g.barre(q).m >= Wp.b) q--;
        R.clo = q >= p0 && +g.barre(q).m >= Wp.a ? cloture(g, q, Wp, dp, tf, 'Clôture veille') : {raison:'clôture masquée : séance incomplète ou absente'};
        if(R.clo && !R.clo.raison) R.clo.i = R.ouv ? R.ouv.i : s0;
      }
    }
    if(R.clo && R.clo.raison){ R.raisonC = R.clo.raison; R.clo = null; }
  }
  CACHE.cle = cle; CACHE.R = R;
  return R;
}
// Cloture d'une seance dont `q` est la derniere barre dans la fenetre W : la fin de sa barre
// tombe a moins de TOL minutes de la fin de la fenetre (TOL_TICKS pour son debut sur ticks,
// volume ou range, ou aucun trou connu de TT ne doit toucher la derniere heure), et ce n'est
// pas une barre de comblement.
function cloture(g, q, W, date, tf, nom){
  var b = g.barre(q), raison = 'clôture masquée : séance incomplète ou absente';
  if(b._trou || W.b - (+b.m + (tf || 0)) > (tf ? TOL : TOL_TICKS)) return {raison:raison};
  if(!tf){ var t = troue(g, date, W.b - TOL_TICKS, W.b); if(t !== false) return {raison:t === null ? 'masqué : lecture des trous en cours' : raison}; }
  return {p:+b.c, i:q, nom:nom};
}

function sousSection(k, label, couleur, style, ep, op){
  return [{k:k, label:label + FILET, type:'check', defaut:true},
    {k:k + 'C', label:'Couleur', type:'color', defaut:couleur},
    {k:k + 'T', label:'Style', type:'select', defaut:style, options:STYLES},
    {k:k + 'E', label:'Épaisseur', type:'number', defaut:ep, min:0.5, max:5, pas:0.5},
    {k:k + 'O', label:'Opacité', type:'number', defaut:op, min:0.05, max:1, pas:0.05}];
}

HFQExt.etude({
  id:'ouverture-cloture',
  nom:'Ouverture et clôture du jour',
  famille:'Niveaux',
  desc:DESC,
  graphes:['bougies','footprint'],
  reglages:[
    {k:'seance', label:'Séance de référence', type:'select', defaut:'eth', options:[['eth','ETH (18:00 ET)'],['rth','RTH (09:30 ET)']]}
  ].concat(sousSection('ouv', 'Ouverture du jour', '#e0c341', 'plein', 1.5, 0.9),
    sousSection('clo', 'Clôture', '#b0b8c4', 'tirets', 1.5, 0.9),
    [{k:'etiq', label:'Étiquettes à gauche', type:'check', defaut:true},
     {k:'etiqPrix', label:'Prix dans les étiquettes', type:'check', defaut:true},
     {k:'axe', label:'Étiquettes d\'axe', type:'check', defaut:false},
     {k:'legende', label:'Légende', type:'check', defaut:true}]),
  calcul:calcul,
  outils:{fenetre:fenetre, dateDe:dateDe},

  dessine:function(g, r){
    var R = calcul(g, r), F = g.cadre, e = g.echelle || 1, t = +g.tick || 0.25;
    var dec = (String(t).split('.')[1] || '').length, leg = [];
    [['ouv', R.ouv, 'Ouverture'], ['clo', R.clo, R.clo && R.clo.nom]].forEach(function(L){
      var k = L[0], v = L[1];
      if(!v || !r[k]) return;
      var x0 = g.x(v.i), y = g.y(v.p);
      if(!(x0 < F.droite) || !(y >= F.haut && y <= F.bas)) return;
      var nom = tr(L[2]), col = r[k + 'C'], op = +r[k + 'O'];
      g.trait([[x0, y], [F.droite, y]], {couleur:col, epaisseur:+r[k + 'E'] || 1, opacite:op, pointille:POINTILLE[r[k + 'T']] || null});
      if(r.axe && g.etiquette) etiqAxe(g, v.p, {couleur:col, texte:nom});
      if(r.etiq) g.texte(Math.max(x0, F.gauche) + 3 * e, y - 2 * e, nom + (r.etiqPrix ? ' ' + v.p.toFixed(dec) : ''), {couleur:col, opacite:op, taille:10, base:'bottom'});
    });
    if(R.raisonO && r.ouv) leg.push(tr(R.raisonO));
    if(R.raisonC && r.clo) leg.push(tr(R.raisonC));
    if(r.legende) for(var k = 0; k < leg.length; k++)
      g.texte(F.gauche + 10 * e, F.bas - (24 + 13 * k) * e, leg[k], {couleur:'#8a929c', taille:10});
  }
});

})();
