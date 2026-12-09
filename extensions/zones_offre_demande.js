// Zones d'offre et de demande, modele base + depart (RBR, DBR, RBD, DBD) :
// 1 a N bougies de base (corps au plus une part de leur range) suivies d'une
// jambe de depart : 1 a J bougies de meme sens, corps au-dela de la meme part,
// dont la cloture s'eloigne de la base d'au moins k fois le range moyen (une
// jambe de plusieurs bougies, 2026-12-09 : sur un graphe 2H, le depart d'une
// zone tient souvent en deux bougies dont aucune, seule, ne suffit). La zone
// nait a la bougie qui atteint ce seuil. Depart haussier : zone de
// demande, du plus haut corps de la base a sa plus basse meche ; baissier :
// zone d'offre, du plus bas corps a la plus haute meche. Zone prolongee
// jusqu'a la premiere cloture au-dela de son bord distal ; touchee sans etre
// cassee, elle est testee et s'attenue a partir du contact. Barres closes
// seulement. Demandee par l'utilisateur le 2026-12-08.
//
// Rien n'est tire de donnees manquantes : une barre de comblement, un ecart
// au-dela de la duree d'une barre, un jour ouvre manquant, une seance coupee
// ou entamee en retard (trous connus de TT sur ticks, volume et range)
// arretent toutes les zones en cours a la barre d'avant ; une base, un depart
// ou un range moyen ne se prennent qu'apres le dernier trou.
(function(){

// Ecart tolere en minutes au-dela de la duree d'une barre, seuil de HFQLiveSeed.trouEntre.
var TOL = 10;
var BUDGET_MS = 4;

var DESC = 'Zones d\'offre et de demande, modèle base + départ (RBR, DBR, RBD, DBD) : bougies de base suivies d\'une jambe de départ impulsive. Zone prolongée jusqu\'à la première clôture au-delà de son bord distal, atténuée une fois testée.';
var DESC_EN = 'Supply and demand zones, base + departure model (RBR, DBR, RBD, DBD): base candles followed by an impulsive departure leg. A zone runs until the first close beyond its distal edge, dimmed once tested.';
var EN = {
  'Zones d\'offre et de demande':'Supply & Demand Zones', 'Période du range moyen':'Average range period',
  'Départ minimal (× range moyen)':'Minimum departure (× average range)', 'Corps de base maximal (% du range)':'Maximum base body (% of range)',
  'Bougies de base au plus':'Maximum base candles', 'Bougies de départ au plus':'Maximum departure candles', 'Couleur demande':'Demand color', 'Couleur offre':'Supply color',
  'Opacité des zones':'Zone opacity', 'Opacité des zones testées':'Tested zone opacity', 'Zones cassées':'Broken zones',
  'Type de motif':'Pattern type', 'Étiquettes d\'axe':'Axis labels', 'Légende':'Legend',
  'Zone de demande':'Demand zone', 'Zone d\'offre':'Supply zone', 'calcul en cours':'computing', 'masqué : lecture des trous en cours':'hidden: reading data gaps'
};
EN[DESC] = DESC_EN;
EN[DESC + ' (extensions/zones_offre_demande.js)'] = DESC_EN + ' (extensions/zones_offre_demande.js)';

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
anglais(EN);

// Etiquettes d'axe posees une fois l'image de la page finie : hfq-ext.js
// rogne le dessin des etudes au cadre du graphe, qui s'arrete au bord de la
// gouttiere des prix (copie de ouverture_cloture.js).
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

function dateDe(b){ return b ? String(b._date || b._sd || '').slice(0, 10) : ''; }
function cleBarre(b){ return b ? dateDe(b) + ':' + b.m : ''; }
// Duree d'une barre en minutes sur un graphe en temps, null sur ticks, volume ou range.
function dureeTf(tf){
  if(typeof tf === 'number' && tf > 0) return tf;
  var m = /^(\d+)s$/.exec(String(tf || ''));
  return m ? +m[1] / 60 : null;
}
function maintenant(){ return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
function redessiner(){
  try{ if(typeof setTimeout !== 'undefined' && HFQExt.redessiner) setTimeout(function(){ HFQExt.redessiner(); }, 0); }catch(_){}
}
// Seance du direct : celle de la derniere barre quand la page est en direct.
function enDirect(g, d){
  try{ return typeof LIVE_ON !== 'undefined' && !!LIVE_ON && dateDe(g.barre((g.n | 0) - 1)) === d; }catch(_){ return false; }
}

// Trous connus de TT sur ticks, volume et range, en minutes de seance (copie de
// niveaux_sessions.js) : la seance du direct par subGap/subTrous de la page,
// relue a chaque barre lue,
// une seance passee par HFQLiveSeed.ticksJour. null tant que la reponse manque.
var TROUS = {cle:'', J:{}};
function trousTicks(g, date){
  var cle = [g.sym, g.seance].join('|');
  if(TROUS.cle !== cle){ TROUS.cle = cle; TROUS.J = {}; }
  if(enDirect(g, date)){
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
    if(!sync) redessiner();
  };
  try{ LS.ticksJour({sym:g.sym, day:date, session:g.seance, attendre:false}).then(fini, function(){ fini(null); }); }
  catch(_){ fini(null); }
  sync = false;
  return TROUS.J[date];
}

// Jours de fermeture complete du CME (HFQSessions.feriesUS) ; jours ecourtes : clotureCME.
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
// Fin de seance en minutes du graphe : 17:00 ET sur ETH, 16:00 sur RTH, plus tot les jours ecourtes.
function finSeance(g, date){
  var c = clotureCME(date);
  return g.seance === 'rth' ? (c !== null ? c - 570 : 390) : (c !== null ? c + 360 : 1380);
}
// Trou entre la barre p et la barre b (b comprise) : jour ouvre manquant, seance
// coupee ou entamee en retard, ecart au-dela d'une barre ; sur ticks, volume ou
// range, trou connu de TT. null tant que les trous de TT se lisent.
function sautEntre(g, p, b, tf, Td){
  var d = dateDe(b), dp = dateDe(p), nv = d !== dp;
  if(nv && ouvresEntre(dp, d)) return true;
  if(tf) return nv ? +p.m + tf < finSeance(g, dp) - TOL || +b.m > TOL : +b.m - +p.m > tf + TOL;
  var T = Td[d] !== undefined ? Td[d] : (Td[d] = trousTicks(g, d));
  // ponytail: les trous du direct apparus apres la lecture d'une barre ne la relisent pas ; ils tombent sur les barres a venir.
  if(T === null) return null;
  var a0 = nv ? 0 : +p.m;
  return !T.ok || T.t.some(function(h){ return h[1] > a0 && h[0] <= +b.m; });
}
function base(x, Q){ return Math.abs(x.c - x.o) <= Q * (x.h - x.l); }

// Etat : `k` barres closes lues, `P` sommes cumulees des ranges, `Z` toutes les
// zones {a premiere barre de base, d depart, hi, lo, dem, typ, t premier test,
// f fin (cassure ou trou), u fin sur trou}, `act` celles encore en jeu, `seg`
// premiere barre apres le dernier trou. Lecture incrementale a BUDGET_MS par
// image, reprise tant que la derniere barre lue reste a son index.
var C = null;
function neuf(sig){ C = {sig:sig, k:0, der:'', P:[0], Z:[], act:[], seg:0, pret:false, attente:false}; }
function fermer(i){
  for(var j = 0; j < C.act.length; j++){ C.act[j].f = i; C.act[j].u = true; }
  C.act = [];
}
function vie(b, i){
  for(var j = C.act.length - 1; j >= 0; j--){
    var z = C.act[j];
    if(z.dem ? b.c < z.lo : b.c > z.hi){ z.f = i; C.act.splice(j, 1); continue; }
    if(z.t < 0 && (z.dem ? b.l <= z.hi : b.h >= z.lo)) z.t = i;
  }
}
// Zone dont la jambe de depart atteint son seuil a la barre close k : pour
// chaque debut s de jambe (s..k de meme sens, aucune bougie de base), base de 1
// a M bougies avant s, cloture de k au-dela de la base d'au moins K fois le
// range moyen des A barres avant s, seuil pas encore atteint avant k.
function detecte(g, k, A, K, Q, M, J){
  var bk = g.barre(k), up = bk.c > bk.o, s, j, x;
  for(s = k; s > k - J && s - A >= C.seg; s--){
    x = g.barre(s);
    if(!(x.h - x.l > 0) || base(x, Q) || (x.c > x.o) !== up) return;
    var a = s;
    while(a - 1 >= C.seg && s - a <= M && base(g.barre(a - 1), Q)) a--;
    // Base vide, trop longue, ou qui touche le dernier trou (son debut est inconnu).
    if(a === s || s - a > M || a - 1 < C.seg) continue;
    var hi = -Infinity, lo = Infinity, ch = -Infinity, cl = Infinity;
    for(j = a; j < s; j++){
      x = g.barre(j);
      hi = Math.max(hi, x.h); lo = Math.min(lo, x.l);
      ch = Math.max(ch, x.o, x.c); cl = Math.min(cl, x.o, x.c);
    }
    var seuil = K * (C.P[s] - C.P[s - A]) / A, ecart = function(c){ return up ? c - hi : lo - c; };
    if(ecart(bk.c) < seuil) continue;
    for(j = s; j < k && ecart(g.barre(j).c) < seuil; j++);
    if(j < k) continue;
    x = g.barre(a - 1);
    var z = {a:a, d:s, k:k, hi:up ? ch : hi, lo:up ? lo : cl, dem:up, typ:(x.c > x.o ? 'R' : 'D') + 'B' + (up ? 'R' : 'D'), t:-1, f:-1, u:false};
    C.Z.push(z); C.act.push(z);
  }
}
function calcul(g, r){
  var n = g.n | 0, tf = dureeTf(g.tf);
  var A = Math.max(1, Math.round(+r.atr) || 14), K = +r.depart || 1.5, Q = (+r.corps || 60) / 100, M = Math.max(1, Math.round(+r.baseMax) || 3);
  var J = Math.max(1, Math.round(+r.jambe) || 3), sig = [g.sym, g.tf, g.seance, A, K, Q, M, J].join('|');
  if(!C || C.sig !== sig || n - 1 < C.k || (C.k > 0 && cleBarre(g.barre(C.k - 1)) !== C.der)) neuf(sig);
  var t0 = maintenant(), Td = {}, s0 = C.k, i;
  C.attente = false;
  for(i = C.k; i < n - 1; i++){
    if(i > s0 && !(i & 31) && maintenant() - t0 > BUDGET_MS) break;
    var b = g.barre(i), p = i > 0 ? g.barre(i - 1) : null;
    var trou = !b || b._trou || !(isFinite(b.o) && isFinite(b.h) && isFinite(b.l) && isFinite(b.c));
    var saut = !trou && p && !p._trou ? sautEntre(g, p, b, tf, Td) : false;
    if(saut === null){ C.attente = true; break; }
    if(trou || saut){ fermer(i - 1); C.seg = trou ? i + 1 : i; }
    C.P[i + 1] = C.P[i] + (trou ? 0 : b.h - b.l);
    if(!trou){ vie(b, i); detecte(g, i, A, K, Q, M, J); }
    C.k = i + 1; C.der = cleBarre(b);
  }
  C.pret = C.k >= n - 1;
  if(!C.pret && !C.attente) redessiner();
  return C;
}

HFQExt.etude({
  id:'zones-offre-demande',
  nom:'Zones d\'offre et de demande',
  famille:'Niveaux',
  desc:DESC,
  graphes:['bougies'],
  reglages:[
    {k:'atr',      label:'Période du range moyen',             type:'number', defaut:14, min:2, max:200, pas:1},
    {k:'depart',   label:'Départ minimal (× range moyen)',     type:'number', defaut:1.5, min:0.5, max:10, pas:0.1},
    {k:'corps',    label:'Corps de base maximal (% du range)', type:'number', defaut:60, min:10, max:90, pas:5},
    {k:'baseMax',  label:'Bougies de base au plus',            type:'number', defaut:3, min:1, max:10, pas:1},
    {k:'jambe',    label:'Bougies de départ au plus',          type:'number', defaut:3, min:1, max:10, pas:1},
    {k:'demandeC', label:'Couleur demande',                    type:'color',  defaut:'#26a69a'},
    {k:'offreC',   label:'Couleur offre',                      type:'color',  defaut:'#ef5350'},
    {k:'op',       label:'Opacité des zones',                  type:'number', defaut:0.25, min:0, max:1, pas:0.05},
    {k:'opTeste',  label:'Opacité des zones testées',          type:'number', defaut:0.1, min:0, max:1, pas:0.05},
    {k:'cassees',  label:'Zones cassées',                      type:'check',  defaut:true},
    {k:'noms',     label:'Type de motif',                      type:'check',  defaut:true},
    {k:'axe',      label:'Étiquettes d\'axe',                  type:'check',  defaut:false},
    {k:'legende',  label:'Légende',                            type:'check',  defaut:true}
  ],
  calcul:calcul,

  // Un chemin par couleur et opacite : partie fraiche de la base au premier
  // test, partie testee ensuite, jusqu'a la fin de la zone ou au bord droit.
  dessine:function(g, r){
    var S = calcul(g, r), F = g.cadre, e = g.echelle || 1, c = g.ctx;
    var leg = S.attente ? 'masqué : lecture des trous en cours' : !S.pret ? 'calcul en cours' : '';
    if(r.legende && leg) g.texte(F.gauche + 10 * e, F.bas - 24 * e, tr(leg), {couleur:'#8a929c', taille:10});
    if(!S.pret || !c) return;
    var prem = g.premiere | 0, der = g.derniere | 0, op = +r.op, opT = +r.opTeste;
    var L = {dF:[], dT:[], oF:[], oT:[]}, noms = [], z, j;
    for(j = 0; j < S.Z.length; j++){
      z = S.Z[j];
      if(z.a > der || (z.f >= 0 && (z.f < prem || !r.cassees))) continue;
      var yh = g.y(z.hi), yb = g.y(z.lo);
      if(yb < F.haut || yh > F.bas) continue;
      var xa = g.x(z.a), x0 = Math.max(F.gauche, xa), xe = z.f >= 0 ? Math.min(g.x(z.f), F.droite) : F.droite;
      var xt = z.t >= 0 ? Math.min(Math.max(g.x(z.t), x0), xe) : xe, h = Math.max(1, yb - yh), k = z.dem ? 'd' : 'o';
      if(xt > x0) L[k + 'F'].push(x0, yh, xt - x0, h);
      if(xe > xt) L[k + 'T'].push(xt, yh, xe - xt, h);
      if(r.noms && xa >= F.gauche && h >= 9 * e) noms.push([xa + 2 * e, yh + 1 * e, z.typ, k]);
      if(r.axe && z.f < 0 && g.etiquette) etiqAxe(g, z.dem ? z.hi : z.lo, {couleur:z.dem ? r.demandeC : r.offreC, texte:tr(z.dem ? 'Zone de demande' : 'Zone d\'offre')});
    }
    c.save();
    try{
      [['dF', r.demandeC, op], ['dT', r.demandeC, opT], ['oF', r.offreC, op], ['oT', r.offreC, opT]].forEach(function(s){
        var R = L[s[0]];
        if(!R.length || !(s[2] > 0)) return;
        c.fillStyle = s[1]; c.globalAlpha = Math.min(1, s[2]);
        c.beginPath();
        for(var q = 0; q < R.length; q += 4) c.rect(R[q], R[q + 1], R[q + 2], R[q + 3]);
        c.fill();
      });
    }catch(_){}
    c.restore();
    for(j = 0; j < noms.length; j++)
      g.texte(noms[j][0], noms[j][1], noms[j][2], {couleur:noms[j][3] === 'd' ? r.demandeC : r.offreC, taille:9, base:'top'});
  }
});

})();
