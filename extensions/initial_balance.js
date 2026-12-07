// Initial Balance : haut et bas des N premieres minutes de la seance en cours,
// RTH (09:30 ET, l'IB au sens propre a 60 min, l'opening range en dessous) ou
// ETH (18:00 ET), avec la zone entre les deux et, en option, le haut et le bas
// de la nuit (OVH, OVL : 18:00 a 09:30 ET). Seance en cours seulement.
//
// Remplace l'exemple « Plage de la premiere heure » de TT (exemple.js), qui ne
// lisait que la premiere seance de l'historique et comptait sa premiere heure
// depuis l'ouverture du graphe, 18:00 ET sur un graphe ETH.
//
// Pendant la fenetre, la plage se trace en formation (tirets, attenuee). Une
// fenetre que le graphe ne tient pas en entier (prise en retard, barre de
// comblement, trou) est masquee, raison en legende.
(function(){

var STYLES = [['plein','Plein'],['tirets','Tirets'],['points','Pointillés']];
var POINTILLE = {plein:null, tirets:[6,4], points:[2,3]};
var FILET = ' ────────────────────';
// ponytail: 09:30 ET en minutes depuis l'ouverture 18:00 ET d'un graphe ETH (ES, NQ et le CME en general).
var RTH0 = 930;
// Ecart toléré en minutes entre deux barres d'un graphe en temps, au-dela de
// sa duree, seuil de HFQLiveSeed.trouEntre ; une heure pour un debut de
// fenetre sur ticks, volume ou range, dont les barres durent ce que dure le marche.
var TOL = 10, TOL_TICKS = 60;
// Attenuation de la plage en formation.
var FORME = 0.55;

// Anglais : nom, description, reglages, options et textes du canevas.
var DESC = 'Haut et bas des N premières minutes de la séance en cours, RTH (Initial Balance, opening range) ou ETH, avec la zone, en formation pendant la fenêtre ; haut et bas de la nuit (OVH, OVL) en option. Masqué si la fenêtre n\'est pas chargée en entier.';
var DESC_EN = 'High and low of the first N minutes of the current session, RTH (Initial Balance, opening range) or ETH, with the zone, developing during the window; overnight high and low (OVH, OVL) as an option. Hidden if the window is not fully loaded.';
var EN = {
  'Initial Balance':'Initial Balance', 'Étiquettes d\'axe':'Axis labels', 'Séance de référence':'Reference session', 'RTH (09:30 ET)':'RTH (09:30 ET)', 'ETH (18:00 ET)':'ETH (18:00 ET)',
  'Durée (minutes)':'Duration (minutes)', 'Noms des niveaux':'Level names', 'IBH / IBL':'IBH / IBL', 'ORH / ORL':'ORH / ORL',
  'Style':'Style', 'Étiquettes à gauche':'Labels on the left', 'Prix dans les étiquettes':'Prices in labels', 'Légende':'Legend',
  'en formation':'developing', 'jusqu\'à':'until',
  'Initial Balance : pas encore ouverte, début à':'Initial Balance: not open yet, starts at',
  'Initial Balance : ETH indisponible sur un graphe RTH':'Initial Balance: ETH unavailable on an RTH chart',
  'Initial Balance : séance sans date':'Initial Balance: session without a date',
  'masqué : fenêtre prise en retard':'hidden: window loaded late', 'masqué : unité plus large que la fenêtre':'hidden: bar size does not fit the window',
  'masqué : données manquantes dans la fenêtre':'hidden: missing data in the window',
  'masqué : lecture des trous en cours':'hidden: reading data gaps',
  'OVH/OVL masqués : nuit incomplète':'OVH/OVL hidden: incomplete overnight',
  'OVH/OVL : graphe ETH seulement':'OVH/OVL: ETH chart only'
};
EN['Haut de la plage' + FILET] = 'Range high' + FILET;
EN['Bas de la plage' + FILET] = 'Range low' + FILET;
EN['Zone de la plage' + FILET] = 'Range zone' + FILET;
EN['Haut et bas de la nuit (OVH, OVL)' + FILET] = 'Overnight high and low (OVH, OVL)' + FILET;
EN[DESC] = DESC_EN;
EN[DESC + ' (extensions/initial_balance.js)'] = DESC_EN + ' (extensions/initial_balance.js)';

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
// HH:MM ET d'une minute de seance comptee depuis 18:00 ET.
function heure(m){ var t = (1080 + m) % 1440; return (t / 60 | 0) + ':' + ('0' + t % 60).slice(-2); }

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

// Plage des barres de la seance [s0, n) dont la minute tombe dans [a, b) :
// {h, l, i0, forme, raison}. `forme` : la derniere barre est encore dans la
// fenetre. Complete si la premiere barre part dans la tolerance, sans barre de
// comblement ni ecart au-dela de la duree d'une barre, et, close, si la
// derniere barre lue couvre la fin de la fenetre ; sur ticks, volume ou range,
// aucun trou connu de TT ne touche la fenetre.
function plage(g, s0, n, a, b, date, tf){
  var P = null, prec = null, trou = false, der = g.barre(n - 1), tol = tf ? Math.max(TOL, tf) : TOL_TICKS;
  for(var i = s0; i < n; i++){
    var x = g.barre(i);
    if(!x) continue;
    var m = +x.m;
    // Barre de comblement dans la fenetre, ou entre deux de ses barres.
    if(x._trou){ if(!(m >= b) && (P || m >= a)) trou = true; continue; }
    if(!(m >= a && m < b)){ if(P) break; continue; }
    if(!P) P = {h:x.h, l:x.l, i0:i, m0:m};
    else { if(x.h > P.h) P.h = x.h; if(x.l < P.l) P.l = x.l; }
    if(tf && prec !== null && m - prec > tf + TOL) trou = true;
    prec = m;
  }
  if(!P) return null;
  P.forme = +der.m < b;
  // Barres alignees sur l'ouverture du graphe : une barre a cheval sur une borne melerait d'autres prix.
  if(tf && (a % tf || (b - a) % tf)) P.raison = 'masqué : unité plus large que la fenêtre';
  else if(P.m0 > a + tol) P.raison = 'masqué : fenêtre prise en retard';
  else if(trou || (tf && !P.forme && prec < b - tf - TOL)) P.raison = 'masqué : données manquantes dans la fenêtre';
  else if(!tf){
    var T = trousTicks(g, date);
    if(!T) P.raison = 'masqué : lecture des trous en cours';
    else if(!T.ok) P.raison = 'masqué : données manquantes dans la fenêtre';
    else for(var k = 0; k < T.t.length; k++) if(T.t[k][0] < b && T.t[k][1] > a) P.raison = 'masqué : données manquantes dans la fenêtre';
  }
  return P;
}

// Plage de la seance en cours et, en option, la nuit : {ib, ov, raison, raisonOv, a, b}.
// Mise en cache tant que le graphe, la derniere barre et les reglages ne bougent pas.
// ponytail: cle sur le nombre de barres et la derniere ; une barre inseree par TT change le nombre, une barre remplacee au milieu a nombre egal passerait.
var CACHE = {cle:'', R:null};
function calcul(g, r){
  var n = g.n | 0, der = n ? g.barre(n - 1) : null;
  if(!der) return {raison:null};
  var cle = [n, dateDe(der), der.m, der.h, der.l, g.seance, g.tf, r.seance, r.minutes, r.ov].join('|');
  if(cle === CACHE.cle) return CACHE.R;
  var R = {ib:null, ov:null, raison:null, raisonOv:null}, date = dateDe(der), rthG = g.seance === 'rth', tf = dureeTf(g.tf);
  var M = Math.max(1, Math.min(390, +r.minutes || 60));
  if(!date) R.raison = 'Initial Balance : séance sans date';
  else if(r.seance === 'eth' && rthG) R.raison = 'Initial Balance : ETH indisponible sur un graphe RTH';
  else {
    // Debut de la seance en cours : meme date, minutes qui ne reculent pas (footprint).
    var s0 = n - 1;
    while(s0 > 0){ var p = g.barre(s0 - 1); if(!p || dateDe(p) !== date || +p.m > +g.barre(s0).m) break; s0--; }
    R.a = r.seance === 'eth' || rthG ? 0 : RTH0; R.b = R.a + M;
    R.ib = plage(g, s0, n, R.a, R.b, date, tf);
    if(!R.ib) R.raison = 'Initial Balance : pas encore ouverte, début à';
    if(r.ov){
      if(rthG) R.raisonOv = 'OVH/OVL : graphe ETH seulement';
      else { R.ov = plage(g, s0, n, 0, RTH0, date, tf); if(R.ov && R.ov.raison) R.raisonOv = 'OVH/OVL masqués : nuit incomplète'; }
    }
  }
  CACHE.cle = cle; CACHE.R = R;
  return R;
}

function sousSection(k, label, couleur, style, ep, op){
  return [{k:k, label:label + FILET, type:'check', defaut:k !== 'ov'},
    {k:k + 'C', label:'Couleur', type:'color', defaut:couleur},
    {k:k + 'T', label:'Style', type:'select', defaut:style, options:STYLES},
    {k:k + 'E', label:'Épaisseur', type:'number', defaut:ep, min:0.5, max:5, pas:0.5},
    {k:k + 'O', label:'Opacité', type:'number', defaut:op, min:0.05, max:1, pas:0.05}];
}

HFQExt.etude({
  id:'initial-balance',
  nom:'Initial Balance',
  famille:'Niveaux',
  desc:DESC,
  graphes:['bougies','footprint'],
  reglages:[
    {k:'seance', label:'Séance de référence', type:'select', defaut:'rth', options:[['rth','RTH (09:30 ET)'],['eth','ETH (18:00 ET)']]},
    {k:'minutes', label:'Durée (minutes)', type:'number', defaut:60, min:1, max:390, pas:1},
    {k:'noms', label:'Noms des niveaux', type:'select', defaut:'ib', options:[['ib','IBH / IBL'],['or','ORH / ORL']]}
  ].concat(sousSection('haut', 'Haut de la plage', '#4fd6e0', 'plein', 1.5, 0.9),
    sousSection('bas', 'Bas de la plage', '#4fd6e0', 'plein', 1.5, 0.9),
    [{k:'zone', label:'Zone de la plage' + FILET, type:'check', defaut:true},
     {k:'zoneC', label:'Couleur', type:'color', defaut:'#4fd6e0'},
     {k:'zoneO', label:'Opacité', type:'number', defaut:0.08, min:0, max:1, pas:0.01}],
    sousSection('ov', 'Haut et bas de la nuit (OVH, OVL)', '#b98bff', 'tirets', 1, 0.8),
    [{k:'etiq', label:'Étiquettes à gauche', type:'check', defaut:true},
     {k:'etiqPrix', label:'Prix dans les étiquettes', type:'check', defaut:true},
     {k:'axe', label:'Étiquettes d\'axe', type:'check', defaut:false},
     {k:'legende', label:'Légende', type:'check', defaut:true}]),
  calcul:calcul,
  outils:{dateDe:dateDe, dureeTf:dureeTf, heure:heure},

  dessine:function(g, r){
    var R = calcul(g, r), F = g.cadre, e = g.echelle || 1, c = g.ctx, t = +g.tick || 0.25;
    var dec = (String(t).split('.')[1] || '').length, leg = [];
    var nom = r.noms === 'or' ? ['ORH', 'ORL'] : ['IBH', 'IBL'];
    var lignes = function(P, niv, attenue){
      var x0 = g.x(P.i0);
      if(!(x0 < F.droite)) return;
      var xe = Math.max(x0, F.gauche) + 3 * e;
      niv.forEach(function(v){
        if(!r[v.k]) return;
        var y = g.y(v.p), op = +r[v.k + 'O'] * (attenue ? FORME : 1);
        if(!(y >= F.haut && y <= F.bas)) return;
        g.trait([[x0, y], [F.droite, y]], {couleur:r[v.k + 'C'], epaisseur:+r[v.k + 'E'] || 1, opacite:op,
          pointille:attenue ? POINTILLE.tirets : POINTILLE[r[v.k + 'T']] || null});
        if(r.axe && g.etiquette) etiqAxe(g, v.p, {couleur:r[v.k + 'C'], texte:v.nom});
        if(r.etiq) g.texte(xe, y - 2 * e, v.nom + (r.etiqPrix ? ' ' + v.p.toFixed(dec) : ''), {couleur:r[v.k + 'C'], opacite:op, taille:10, base:'bottom'});
      });
    };
    if(R.ov && !R.ov.raison) lignes(R.ov, [{k:'ov', nom:'OVH', p:R.ov.h}, {k:'ov', nom:'OVL', p:R.ov.l}], R.ov.forme);
    var P = R.ib;
    if(P && !P.raison){
      var x0 = g.x(P.i0);
      if(r.zone && c && x0 < F.droite){
        var ya = g.y(P.h), yb = g.y(P.l), xg = Math.max(x0, F.gauche);
        c.save(); c.globalAlpha = +r.zoneO * (P.forme ? FORME : 1); c.fillStyle = r.zoneC;
        c.fillRect(xg, Math.min(ya, yb), F.droite - xg, Math.abs(yb - ya)); c.restore();
      }
      lignes(P, [{k:'haut', nom:nom[0], p:P.h}, {k:'bas', nom:nom[1], p:P.l}], P.forme);
      if(P.forme) leg.push(nom[0] + '/' + nom[1] + ' ' + tr('en formation') + ', ' + tr('jusqu\'à') + ' ' + heure(rthDebut(g) + R.b) + ' ET');
    }
    else if(P && P.raison) leg.push(nom[0] + '/' + nom[1] + ' ' + tr(P.raison));
    else if(R.raison) leg.push(tr(R.raison) + (R.b != null ? ' ' + heure(rthDebut(g) + R.a) + ' ET' : ''));
    if(R.raisonOv) leg.push(tr(R.raisonOv));
    if(r.legende) for(var k = 0; k < leg.length; k++)
      g.texte(F.gauche + 10 * e, F.bas - (24 + 13 * k) * e, leg[k], {couleur:'#8a929c', taille:10});
  }
});

// Minute 0 d'un graphe RTH : 09:30 ET, soit RTH0 apres 18:00.
function rthDebut(g){ return g.seance === 'rth' ? RTH0 : 0; }

})();
