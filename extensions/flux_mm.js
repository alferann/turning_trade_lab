// Flux de moyennes mobiles : une MM rapide (20) et une MM lente (50) sur les
// clotures. Flux haussier tant que la rapide est au-dessus de la lente : les
// deux MM et la zone entre elles prennent la couleur haussiere, la couleur
// baissiere sinon ; la couleur change au point exact du croisement.
// Rien sur donnees manquantes : une barre de comblement, un ecart dans la
// seance, une seance coupee ou entamee en retard, un jour ouvre absent ou un
// trou connu de TT (ticks, volume, range) coupe les MM, qui repartent de zero
// apres le trou et ne reparaissent qu'une fois leur fenetre pleine.
(function(){

var TOL = 10, TOL_TICKS = 60;

var DESC = 'Deux moyennes mobiles, rapide et lente : flux haussier quand la rapide est au-dessus de la lente (MM et zone en vert), baissier sinon (en rouge). Masquées sur données manquantes, elles repartent après le trou.';
var DESC_EN = 'Two moving averages, fast and slow: bullish flow while the fast one is above the slow one (averages and zone in green), bearish otherwise (in red). Hidden on missing data, they restart after the gap.';
var EN = {
  'Flux de moyennes mobiles':'Moving Average Flow', 'Type de moyenne':'Average type', 'Simple':'Simple',
  'Exponentielle':'Exponential', 'Pondérée':'Weighted', 'Période rapide':'Fast period', 'Période lente':'Slow period',
  'Couleur haussière':'Bullish color', 'Couleur baissière':'Bearish color', 'Épaisseur des MM':'Average width',
  'Opacité des MM':'Average opacity', 'Zone entre les MM':'Zone between averages', 'Opacité de la zone':'Zone opacity'
};
EN[DESC] = DESC_EN;
EN[DESC + ' (extensions/flux_mm.js)'] = DESC_EN + ' (extensions/flux_mm.js)';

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

function dateDe(b){ return b ? String(b._date || b._sd || '').slice(0, 10) : ''; }
function cleBarre(b){ return b ? dateDe(b) + ':' + b.m : ''; }
function dureeTf(tf){
  if(typeof tf === 'number' && tf > 0) return tf;
  var m = /^(\d+)s$/.exec(String(tf || ''));
  return m ? +m[1] / 60 : null;
}

// Trous connus de TT sur ticks, volume et range, en minutes de seance (copie de
// niveaux_sessions.js) : la seance du direct par subGap/subTrous de la page,
// une seance passee par HFQLiveSeed.ticksJour (en direct, les seances d'avant
// celle de la derniere barre aussi).
var TROUS = {cle:'', J:{}};
function maintenant(){ return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
function redessiner(){
  try{ if(typeof setTimeout !== 'undefined' && HFQExt.redessiner) setTimeout(function(){ HFQExt.redessiner(); }, 0); }catch(_){}
}
function enDirect(){ try{ return typeof LIVE_ON !== 'undefined' && !!LIVE_ON; }catch(_){ return false; } }
function trousTicks(g, date){
  var cle = [g.sym, g.seance].join('|');
  if(TROUS.cle !== cle){ TROUS.cle = cle; TROUS.J = {}; }
  if(enDirect() && date === C.jour){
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
    if(!sync){ C.n = 0; redessiner(); }
  };
  try{ LS.ticksJour({sym:g.sym, day:date, session:g.seance, attendre:false}).then(fini, function(){ fini(null); }); }
  catch(_){ fini(null); }
  sync = false;
  return TROUS.J[date];
}

// Jours de fermeture complete du CME, lus dans HFQSessions.feriesUS ; jours
// ecourtes (type `reduit`) : cloture a 13:00 ET.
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
function ouvresEntre(a, b){
  var d = Date.parse(a), f = Date.parse(b), n = 0;
  if(!(d < f)) return 0;
  for(d += 864e5; d < f; d += 864e5) if(ouvre(d)) n++;
  return n;
}
// Fin de la seance du graphe en minutes : 23 h en ETH, 6 h 30 en RTH, 13:00 ET les jours ecourtes.
function finSeance(g, date){
  var court = !!feries(+String(date).slice(0, 4)).reduit[date];
  return g.seance === 'rth' ? (court ? 210 : 390) : (court ? 1140 : 1380);
}

// Donnee manquante entre deux barres valides : ecart dans la seance (au-dela
// d'une barre plus 10 min en minutes ; trou connu de TT sur ticks, en attente
// compris), ou changement de seance sans que la precedente aille a sa fin, que
// la suivante parte de son ouverture, ou avec un jour ouvre absent entre elles.
// ponytail: sur ticks, la fin d'une seance n'est jugee qu'a 60 min pres ; une barre lente de la nuit peut durer plus.
function rupture(g, p, b, tf){
  var dp = dateDe(p), d = dateDe(b), tol = tf ? tf + TOL : TOL_TICKS;
  if(dp === d){
    if(+b.m < +p.m) return true;
    if(tf) return +b.m - +p.m > tol;
    var T = trousTicks(g, d);
    return !T || !T.ok || T.t.some(function(h){ return h[0] < +b.m && h[1] > +p.m; });
  }
  return !dp || !d || +p.m + (tf || 0) < finSeance(g, dp) - tol || +b.m > tol || ouvresEntre(dp, d) > 0;
}

// Etat par barre : `run` premier index du troncon continu (-1 sur une barre
// inutilisable), `f` et `s` les MM rapide et lente (NaN tant que la fenetre
// n'est pas pleine). Mis a jour depuis la derniere barre tant que celle d'avant
// reste a son index, recalcule sinon (historique insere par TT, reglages).
var C = {n:0, sig:'', der:'', x:[], run:[], f:[], s:[]};
function mm(type, P, i){
  var x = C.x, A = type === 'f' ? C.f : C.s, k = i - C.run[i] + 1, j, t = 0;
  if(C.run[i] < 0 || k < P) return NaN;
  if(C.type === 'ema' && k > P) return A[i - 1] + 2 / (P + 1) * (x[i] - A[i - 1]);
  if(C.type === 'wma'){ var w = 0; for(j = 0; j < P; j++){ t += x[i - j] * (P - j); w += P - j; } return t / w; }
  for(j = 0; j < P; j++) t += x[i - j];
  return t / P;
}
function calcul(g, r){
  var n = g.n | 0, tf = dureeTf(g.tf);
  var Pf = Math.max(1, Math.round(+r.rapide) || 20), Ps = Math.max(1, Math.round(+r.lente) || 50);
  var sig = [g.sym, g.tf, g.seance, r.type, Pf, Ps].join('|'), i0 = 0;
  if(sig === C.sig && C.n > 1 && n >= C.n && cleBarre(g.barre(C.n - 2)) === C.der) i0 = C.n - 1;
  C.sig = sig; C.type = r.type; C.jour = n ? dateDe(g.barre(n - 1)) : '';
  for(var i = i0; i < n; i++){
    var b = g.barre(i), p = i ? g.barre(i - 1) : null;
    C.x[i] = b ? +b.c : NaN;
    if(!b || b._trou || !isFinite(C.x[i])) C.run[i] = -1;
    else C.run[i] = p && C.run[i - 1] >= 0 && !rupture(g, p, b, tf) ? C.run[i - 1] : i;
    C.f[i] = mm('f', Pf, i);
    C.s[i] = mm('s', Ps, i);
  }
  C.x.length = C.run.length = C.f.length = C.s.length = n;
  C.n = n; C.der = n > 1 ? cleBarre(g.barre(n - 2)) : '';
  return C;
}

HFQExt.etude({
  id:'flux-mm',
  nom:'Flux de moyennes mobiles',
  famille:'Prix',
  desc:DESC,
  graphes:['bougies'],

  reglages:[
    {k:'type',   label:'Type de moyenne',    type:'select', defaut:'sma', options:[['sma','Simple'],['ema','Exponentielle'],['wma','Pondérée']]},
    {k:'rapide', label:'Période rapide',     type:'number', defaut:20, min:1, max:1000, pas:1},
    {k:'lente',  label:'Période lente',      type:'number', defaut:50, min:1, max:1000, pas:1},
    {k:'hausseC', label:'Couleur haussière', type:'color',  defaut:'#26a69a'},
    {k:'baisseC', label:'Couleur baissière', type:'color',  defaut:'#ef5350'},
    {k:'ep',     label:'Épaisseur des MM',   type:'number', defaut:1.5, min:0.5, max:5, pas:0.5},
    {k:'op',     label:'Opacité des MM',     type:'number', defaut:1, min:0, max:1, pas:0.05},
    {k:'zone',   label:'Zone entre les MM',  type:'check',  defaut:true},
    {k:'zoneO',  label:'Opacité de la zone', type:'number', defaut:0.2, min:0, max:1, pas:0.05}
  ],

  calcul:calcul,

  // Un sous-chemin par troncon entre deux barres voisines, coupe au croisement :
  // un remplissage et deux traces par couleur.
  // ponytail: rapide egale a la lente = flux baissier, cas d'egalite exacte des moyennes.
  dessine:function(g, r){
    var S = calcul(g, r), c = g.ctx;
    if(!c || !S.n) return;
    var deb = Math.max(1, (g.premiere | 0) - 1), fin = Math.min((g.derniere | 0) + 1, S.n - 1);
    var P = {h:{z:[], f:[], s:[]}, b:{z:[], f:[], s:[]}};
    var x0 = null, f0, s0, d0;
    for(var i = deb - 1; i <= fin; i++){
      if(!(S.f[i] === S.f[i] && S.s[i] === S.s[i])){ x0 = null; continue; }
      var x1 = g.x(i), f1 = g.y(S.f[i]), s1 = g.y(S.s[i]), d1 = S.f[i] - S.s[i];
      if(x0 !== null && S.run[i] === S.run[i - 1]){
        var k0 = d0 > 0 ? 'h' : 'b', k1 = d1 > 0 ? 'h' : 'b';
        if(k0 === k1) morceau(P[k0], x0, f0, s0, x1, f1, s1);
        else {
          var t = d0 / (d0 - d1), xm = x0 + t * (x1 - x0), ym = f0 + t * (f1 - f0);
          morceau(P[k0], x0, f0, s0, xm, ym, ym);
          morceau(P[k1], xm, ym, ym, x1, f1, s1);
        }
      }
      x0 = x1; f0 = f1; s0 = s1; d0 = d1;
    }
    c.save();
    try{
      [['h', r.hausseC || '#26a69a'], ['b', r.baisseC || '#ef5350']].forEach(function(k){
        var T = P[k[0]], j;
        c.fillStyle = c.strokeStyle = k[1];
        if(r.zone && +r.zoneO > 0 && T.z.length){
          c.globalAlpha = Math.min(1, +r.zoneO);
          c.beginPath();
          for(j = 0; j < T.z.length; j += 8){
            c.moveTo(T.z[j], T.z[j + 1]); c.lineTo(T.z[j + 2], T.z[j + 3]);
            c.lineTo(T.z[j + 4], T.z[j + 5]); c.lineTo(T.z[j + 6], T.z[j + 7]); c.closePath();
          }
          c.fill();
        }
        if(+r.op > 0){
          c.globalAlpha = Math.min(1, +r.op); c.lineWidth = (+r.ep || 1.5) * (g.echelle || 1);
          c.lineCap = 'round'; c.setLineDash && c.setLineDash([]);
          [T.f, T.s].forEach(function(L){
            if(!L.length) return;
            c.beginPath();
            for(j = 0; j < L.length; j += 4){ c.moveTo(L[j], L[j + 1]); c.lineTo(L[j + 2], L[j + 3]); }
            c.stroke();
          });
        }
      });
    }catch(_){}
    c.restore();
  }
});

// Troncon de x0 a x1 : la zone (quadrilatere rapide puis lente) et un segment par MM.
function morceau(T, x0, f0, s0, x1, f1, s1){
  T.z.push(x0, f0, x1, f1, x1, s1, x0, s0);
  T.f.push(x0, f0, x1, f1);
  T.s.push(x0, s0, x1, s1);
}

})();
