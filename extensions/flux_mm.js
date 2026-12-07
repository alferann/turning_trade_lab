// Flux de moyennes mobiles : une MM rapide (20) et une MM lente (50) sur les
// clotures. Flux haussier tant que la rapide est au-dessus de la lente : les
// deux MM et la zone entre elles prennent la couleur haussiere, la couleur
// baissiere sinon ; la couleur change au point exact du croisement.
// Trous de donnees, comme les moyennes de TT (choix de l'utilisateur,
// 2026-12-07) : les MM suivent les barres sans coupure ni remise a zero, a
// travers changements de seance, ecarts et jours manquants. Les barres de
// comblement de TT (`_trou`) ne comptent pas : la fenetre prend les P
// dernieres vraies clotures et le trait enjambe le comblement.
(function(){

var DESC = 'Deux moyennes mobiles, rapide et lente : flux haussier quand la rapide est au-dessus de la lente (MM et zone en vert), baissier sinon (en rouge). Continues à travers les trous, comme les moyennes de Turning Trade.';
var DESC_EN = 'Two moving averages, fast and slow: bullish flow while the fast one is above the slow one (averages and zone in green), bearish otherwise (in red). Carried on across gaps, like Turning Trade\'s own averages.';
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

// Etat : `x` les vraies clotures a la suite, `k[i]` le rang de la barre i parmi
// elles (-1 sur une barre de comblement), `F` et `S` les MM rapide et lente par
// rang, `f` et `s` par barre (NaN tant que la fenetre n'est pas pleine). Mis a
// jour depuis la derniere barre tant que celle d'avant reste a son index,
// recalcule sinon (historique insere par TT, reglages).
var C = {n:0, sig:'', der:'', x:[], k:[], F:[], S:[], f:[], s:[]};
function mm(A, P, k){
  var x = C.x, j, t = 0;
  if(k < 0 || k + 1 < P) return NaN;
  if(C.type === 'ema' && k + 1 > P) return A[k - 1] + 2 / (P + 1) * (x[k] - A[k - 1]);
  if(C.type === 'wma'){ var w = 0; for(j = 0; j < P; j++){ t += x[k - j] * (P - j); w += P - j; } return t / w; }
  for(j = 0; j < P; j++) t += x[k - j];
  return t / P;
}
function calcul(g, r){
  var n = g.n | 0;
  var Pf = Math.max(1, Math.round(+r.rapide) || 20), Ps = Math.max(1, Math.round(+r.lente) || 50);
  var sig = [g.sym, g.tf, g.seance, r.type, Pf, Ps].join('|'), i0 = 0;
  if(sig === C.sig && C.n > 1 && n >= C.n && cleBarre(g.barre(C.n - 2)) === C.der) i0 = C.n - 1;
  C.sig = sig; C.type = r.type;
  // Rang de la prochaine vraie cloture : apres la derniere vraie barre avant i0.
  var k = 0;
  for(var j = i0 - 1; j >= 0; j--) if(C.k[j] >= 0){ k = C.k[j] + 1; break; }
  C.x.length = C.F.length = C.S.length = k;
  for(var i = i0; i < n; i++){
    var b = g.barre(i), c = b ? +b.c : NaN;
    if(!b || b._trou || !isFinite(c)){ C.k[i] = -1; C.f[i] = C.s[i] = NaN; continue; }
    C.x[k] = c; C.k[i] = k;
    C.f[i] = C.F[k] = mm(C.F, Pf, k);
    C.s[i] = C.S[k] = mm(C.S, Ps, k);
    k++;
  }
  C.k.length = C.f.length = C.s.length = n;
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

  // Un sous-chemin par troncon entre deux barres qui ont leurs MM (les barres de
  // comblement enjambees), coupe au croisement : un remplissage et deux traces par couleur.
  // ponytail: rapide egale a la lente = flux baissier, cas d'egalite exacte des moyennes.
  dessine:function(g, r){
    var S = calcul(g, r), c = g.ctx;
    if(!c || !S.n) return;
    var deb = Math.max(1, (g.premiere | 0) - 1), fin = Math.min((g.derniere | 0) + 1, S.n - 1);
    var P = {h:{z:[], f:[], s:[]}, b:{z:[], f:[], s:[]}};
    var x0 = null, f0, s0, d0;
    for(var i = deb - 1; i <= fin; i++){
      if(!(S.f[i] === S.f[i] && S.s[i] === S.s[i])){ if(S.k[i] >= 0) x0 = null; continue; }
      var x1 = g.x(i), f1 = g.y(S.f[i]), s1 = g.y(S.s[i]), d1 = S.f[i] - S.s[i];
      if(x0 !== null){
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
