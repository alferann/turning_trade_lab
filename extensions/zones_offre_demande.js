// Zones d'offre et de demande, modele base + depart (RBR, DBR, RBD, DBD) :
// 1 a N bougies de base (corps au plus une part de leur range) suivies d'une
// jambe de depart : 1 a J bougies de meme sens, corps au-dela de la meme part,
// dont la cloture s'eloigne de la base d'au moins k fois le range moyen (une
// jambe de plusieurs bougies, 2026-12-09 : sur un graphe 2H, le depart d'une
// zone tient souvent en deux bougies dont aucune, seule, ne suffit). La zone
// nait a la bougie qui atteint ce seuil. Depart haussier : zone de
// demande, du plus haut corps de la base a sa plus basse meche ; baissier :
// zone d'offre, du plus bas corps a la plus haute meche. Zone prolongee
// jusqu'a deux clotures de suite au-dela de son bord distal (une seule jusqu'au
// 2026-12-09, changement demande par l'utilisateur) ; touchee sans etre
// cassee, elle est testee et s'attenue a partir du contact. Barres closes
// seulement. Demandee par l'utilisateur le 2026-12-08.
//
// Rien n'est tire de donnees manquantes : une barre de comblement, un ecart
// au-dela de la duree d'une barre, un jour ouvre manquant, une seance coupee
// ou entamee en retard (trous connus de TT sur ticks, volume et range)
// arretent toutes les zones en cours a la barre d'avant ; une base, un depart
// ou un range moyen ne se prennent qu'apres le dernier trou.
//
// Roulement d'echeance (2026-12-23, choix de l'utilisateur) : TT ne raccorde pas les contrats, le
// prix saute de l'ecart entre les deux echeances. Une zone encore en jeu au passage d'un contrat au
// suivant continue, bornes decalees de l'ecart que TT a mesure (HFQRoulement), dessinee a son prix
// d'origine avant la bascule ; sans ecart mesure, elle s'arrete a la barre d'avant, comme sur un
// trou. Ni base, ni depart, ni range moyen, ni swing ne se lisent a travers la bascule.
(function(){

// Ecart tolere en minutes au-dela de la duree d'une barre, seuil de HFQLiveSeed.trouEntre.
var TOL = 10;
var BUDGET_MS = 4;

var DESC = 'Zones d\'offre et de demande, au choix modèle base + départ (RBR, DBR, RBD, DBD) ou blocs d\'ordres de LuxAlgo. Cherchées sur une unité plus fine que le graphe (auto, fixe ou plusieurs superposées), dessinées sur ses bougies. Zone prolongée jusqu\'à sa cassure, atténuée une fois testée.';
var DESC_EN = 'Supply and demand zones, either base + departure model (RBR, DBR, RBD, DBD) or LuxAlgo order blocks. Searched on a finer timeframe than the chart (auto, fixed or several stacked), drawn on its candles. A zone runs until broken, dimmed once tested.';
var EN = {
  'Zones d\'offre et de demande':'Supply & Demand Zones', 'Période du range moyen':'Average range period',
  'Départ minimal (× range moyen)':'Minimum departure (× average range)', 'Corps de base maximal (% du range)':'Maximum base body (% of range)',
  'Bougies de base au plus':'Maximum base candles', 'Bougies de départ au plus':'Maximum departure candles', 'Couleur demande':'Demand color', 'Couleur offre':'Supply color',
  'Opacité des zones':'Zone opacity', 'Opacité des zones testées':'Tested zone opacity', 'Zones cassées':'Broken zones',
  'Type de motif':'Pattern type', 'Étiquettes d\'axe':'Axis labels', 'Légende':'Legend',
  'Unité de détection':'Detection timeframe', 'Méthode':'Method', 'Base + départ':'Base + departure',
  'Blocs d\'ordres (LuxAlgo)':'Order blocks (LuxAlgo)', 'Auto (rapport au graphe)':'Auto (ratio to chart)', 'Plusieurs unités':'Several timeframes',
  'Longueur de swing (blocs d\'ordres)':'Swing length (order blocks)', 'Graphe':'Chart', 'Clôtures de cassure':'Closes to break',
  '5 min':'5 min', '15 min':'15 min', '30 min':'30 min', '45 min':'45 min', '1 h':'1 h', '2 h':'2h',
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
  // Reponse ecrite dans le cache de sa seance : elle peut arriver apres un passage RTH / ETH.
  var J0 = TROUS.J, sync = true, fini = function(r){
    J0[date] = r && r.ok ? {ok:r.complet !== false || (r.trous || []).length > 0, t:r.trous || []}
      : r && r.enCours ? {ok:false, t:[], exp:maintenant() + 15000} : {ok:false, t:[]};
    if(r && r.enCours && typeof setTimeout === 'function') setTimeout(redessiner, 15100);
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
  // Barres de l'unite de detection : a la minute pres (une seance entamee en retard ne se voit pas a
  // l'ouverture de sa premiere barre).
  if(tf){
    var pf = p.mf != null ? +p.mf + 1 : +p.m + tf, bi = b.mi != null ? +b.mi : +b.m;
    return nv ? pf < finSeance(g, dp) - TOL || bi > TOL : bi - pf > TOL;
  }
  var T = Td[d] !== undefined ? Td[d] : (Td[d] = trousTicks(g, d));
  // ponytail: les trous du direct apparus apres la lecture d'une barre ne la relisent pas ; ils tombent sur les barres a venir.
  // Seance encore en lecture chez TT (reponse provisoire, redemandee apres 15 s) : attendre, pas un trou.
  if(T === null || T.exp) return null;
  var a0 = nv ? 0 : +p.m;
  return !T.ok || T.t.some(function(h){ return h[1] > a0 && h[0] <= +b.m; });
}
// Bougie vue depuis la cloture precedente (p, meme troncon sans trou) : un gap d'ouverture fait
// partie de son corps et de son range, comme dans le vrai range.
function vraie(x, p){ return p ? {o:p.c, h:Math.max(x.h, p.c), l:Math.min(x.l, p.c), c:x.c} : x; }
function base(x, Q, p){ x = vraie(x, p); return Math.abs(x.c - x.o) <= Q * (x.h - x.l); }

// Unite de detection (2026-12-09, demande de l'utilisateur) : sur un graphe 2H, base et depart
// tombent souvent dans la meme bougie. Les zones se cherchent alors sur des barres de U minutes
// construites depuis les seances a la minute de la page des bougies (RAW_SESS, direct compris ;
// caSessJouees les coupe a l'heure du replay), puis se replacent sur les bougies du graphe.
// Une seance garde ses barres par unite tant que sa derniere minute ne change pas.
var UNI = {memo:typeof WeakMap !== 'undefined' ? new WeakMap() : null, U:{}};
function seancesMinute(){
  // Vide au debut d'un replay : rien de joue encore, pas RAW_SESS qui tient la suite.
  try{ if(typeof caSessJouees === 'function'){ var s = caSessJouees(); if(s) return s; } }catch(_){}
  try{ if(typeof RAW_SESS !== 'undefined' && RAW_SESS && RAW_SESS.length) return RAW_SESS; }catch(_){}
  return null;
}
function agreger(S, U){
  var out = [], cur = null, B = S.bars, d = String(S.date).slice(0, 10);
  for(var i = 0; i < B.length; i++){
    var b = B[i];
    if(!b || !(isFinite(b.o) && isFinite(b.h) && isFinite(b.l) && isFinite(b.c))) continue;
    var k = Math.floor(+b.m / U) * U;
    // mi, mf : premiere et derniere minute ; tr : trou de plus de TOL minutes dans la barre.
    if(!cur || cur.m !== k){ cur = {_date:d, m:k, o:+b.o, h:+b.h, l:+b.l, c:+b.c, mi:+b.m, mf:+b.m}; out.push(cur); }
    else { if(+b.h > cur.h) cur.h = +b.h; if(+b.l < cur.l) cur.l = +b.l; cur.c = +b.c; if(+b.m - cur.mf - 1 > TOL) cur.tr = true; cur.mf = +b.m; }
  }
  return out;
}
// Serie {n, tf, seance, sym, barre} des barres de U minutes, null sans seances a la minute.
function serieUnite(g, U){
  var L = seancesMinute();
  if(!L) return null;
  var parts = [], meme = true, i, Q = UNI.U[U] || (UNI.U[U] = {parts:[], V:null});
  for(i = 0; i < L.length; i++){
    var S = L[i];
    if(!S || !S.date || !S.bars || !S.bars.length) continue;
    var n = S.bars.length, d = S.bars[n - 1], cle = n + ':' + d.m + ':' + d.h + ':' + d.l + ':' + d.c;
    var m = UNI.memo ? UNI.memo.get(S) : null;
    if(!m){ m = {}; if(UNI.memo) UNI.memo.set(S, m); }
    if(!m[U] || m[U].cle !== cle) m[U] = {cle:cle, B:agreger(S, U)};
    if(Q.parts[parts.length] !== m[U].B) meme = false;
    parts.push(m[U].B);
  }
  if(!meme || parts.length !== Q.parts.length || !Q.V || Q.V.seance !== g.seance || Q.V.sym !== g.sym){
    var B = [].concat.apply([], parts);
    Q.parts = parts;
    Q.V = {n:B.length, tf:U, seance:g.seance, sym:g.sym, barre:function(i){ return B[i] || null; }};
  }
  return Q.V;
}
// Derniere bougie du graphe qui commence au plus tard a (date, m) : celle qui contient la minute.
function indexDe(g, date, m){
  var lo = 0, hi = (g.n | 0) - 1, r = -1;
  while(lo <= hi){
    var mi = (lo + hi) >> 1, b = g.barre(mi), d = dateDe(b);
    if(b && (d < date || (d === date && +b.m <= m))){ r = mi; lo = mi + 1; } else hi = mi - 1;
  }
  return r;
}

// Unites retenues (0 = bougies du graphe). Auto : environ 3/8 de l'unite du graphe, l'unite courante
// la plus proche en rapport (45 min en 2H, 20 en 1H, 90 en 4H), calee sur les zones tracees a la main
// par l'utilisateur sur ES et NQ 2H (9 sur 9 en 45 min, 2026-12-09). Plusieurs unites : l'auto, deux
// crans plus fine, et le graphe. Une unite fixe egale ou plus grande que le graphe : le graphe.
var ECHELLE = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240];
function uniteAuto(tf){
  var c = tf * 3 / 8, u = 0;
  for(var i = 0; i < ECHELLE.length; i++)
    if(ECHELLE[i] < tf && (!u || Math.abs(Math.log(ECHELLE[i] / c)) < Math.abs(Math.log(u / c)))) u = ECHELLE[i];
  return u;
}
function unites(g, r){
  var tf = g.tf, v = r.unite;
  if(typeof tf !== 'number') return [0];
  if(v === 'auto' || v === 'multi'){
    var a = uniteAuto(tf), k = ECHELLE.indexOf(a);
    return v === 'auto' || !a ? [a] : k >= 2 ? [ECHELLE[k - 2], a, 0] : [a, 0];
  }
  v = Math.round(+v) || 0;
  return [v > 0 && v < tf ? v : 0];
}
function nomUnite(u){ return u >= 60 && !(u % 60) ? u / 60 + 'h' : u + 'm'; }

// Roulements de la racine du graphe, lus par la page dans /api/roulements (HFQRoulement, rafraichi
// toutes les 30 s) : {seance, min (minutes ET de la seance ou tombe la premiere minute du nouveau
// contrat), e (ecart nouveau - ancien, mesure par TT sur les deux echeances, null sinon)}, du plus
// ancien au plus recent. `sig` entre dans la signature de l'etat : une liste qui change recalcule tout.
// Sans HFQRoulement, ou s'il n'a rien lu : aucun roulement, l'etude d'avant.
var ROUL = {L:[], sig:''};
function racine(s){
  var t = String(s || '').toUpperCase().split('.')[0];
  try{ if(typeof HFQSymGuard !== 'undefined' && HFQSymGuard.root) return HFQSymGuard.root(t); }catch(_){}
  var m = /^([A-Z0-9]+?)[FGHJKMNQUVXZ]\d{1,2}$/.exec(t);
  return m ? m[1] : t;
}
function roulements(g){
  var L = [], rac = racine(g.sym);
  try{ if(typeof HFQRoulement !== 'undefined' && HFQRoulement.liste) L = HFQRoulement.liste() || []; }catch(_){ L = []; }
  var out = [];
  for(var i = 0; i < L.length; i++){
    var x = L[i];
    if(!x || !x.seance || !isFinite(+x.min_et) || (rac && racine(x.vers) !== rac)) continue;
    out.push({seance:String(x.seance).slice(0, 10), min:+x.min_et, e:x.ecart != null && isFinite(+x.ecart) ? +x.ecart : null});
  }
  out.sort(function(a, b){ return a.seance < b.seance ? -1 : a.seance > b.seance ? 1 : a.min - b.min; });
  var sig = out.map(function(x){ return x.seance + '@' + x.min + '=' + x.e; }).join(',');
  if(sig !== ROUL.sig) ROUL = {L:out, sig:sig};
  return ROUL;
}
// Minutes ET de l'ouverture de seance, convention des barres (`m`) et de min_et : SESSION_START_MIN
// de la page des bougies, sinon 18:00 ET la veille sur ETH, 09:30 sur RTH.
function debutSeance(g){
  try{ if(typeof SESSION_START_MIN !== 'undefined' && isFinite(SESSION_START_MIN)) return +SESSION_START_MIN; }catch(_){}
  return g.seance === 'rth' ? 570 : -360;
}
function avant(d1, m1, d2, m2){ return d1 < d2 || (d1 === d2 && m1 < m2); }

// Etat : `k` barres closes lues, `P` sommes cumulees des ranges, `Z` toutes les
// zones {a premiere barre de base, d depart, hi, lo, dem, typ, t premier test,
// f fin (cassure ou trou), u fin sur trou, e decalage cumule des roulements, R paliers [barre du
// nouveau contrat, decalage cumule, seance et minute ET du roulement]}, `act` celles encore en jeu,
// `seg` premiere barre apres le dernier trou ou roulement, `ri` prochain roulement a passer.
// Lecture incrementale a BUDGET_MS par
// image, reprise tant que la derniere barre lue reste a son index.
// Un etat par unite (ETATS), `C` celui en cours de lecture. `sw` : swings des blocs d'ordres.
var C = null, ETATS = {};
function neuf(sig){ C = {sig:sig, k:0, der:'', P:[0], Z:[], act:[], seg:0, ri:0, js:-1, jd:0, nj:-1, att:null, attK:'', sw:{os:0}, pret:false, attente:false}; }
function fermer(i){
  for(var j = 0; j < C.act.length; j++){ C.act[j].f = i; C.act[j].u = true; }
  C.act = [];
}
// Cassure : N clotures de suite au-dela du bord distal (`nc`, compteur `x`), fin a la derniere.
// Bloc d'ordres : invalide des qu'un corps passe au-dela de son bord distal, comme chez LuxAlgo.
function vie(b, i, N){
  for(var j = C.act.length - 1; j >= 0; j--){
    var z = C.act[j], hi = z.hi + z.e, lo = z.lo + z.e;
    if(z.ob){
      if(z.dem ? Math.min(b.o, b.c) < lo : Math.max(b.o, b.c) > hi){ z.f = i; C.act.splice(j, 1); continue; }
    }
    else if(z.dem ? b.c < lo : b.c > hi){ if(++z.x >= N){ z.f = i; C.act.splice(j, 1); continue; } }
    else z.x = 0;
    if(z.t < 0 && (z.dem ? b.l <= hi : b.h >= lo)) z.t = i;
  }
}
// Zone dont la jambe de depart atteint son seuil a la barre close k : pour
// chaque debut s de jambe (s..k de meme sens, aucune bougie de base), base de 1
// a M bougies avant s, cloture de k au-dela de la base d'au moins K fois le
// range moyen des A barres avant s, seuil pas encore atteint avant k.
function detecte(g, k, A, K, Q, M, J){
  var pr = function(i){ return i - 1 >= C.seg ? g.barre(i - 1) : null; };
  var bk = vraie(g.barre(k), pr(k)), up = bk.c > bk.o, s, j, x;
  for(s = k; s > k - J && s - A >= C.seg; s--){
    x = vraie(g.barre(s), pr(s));
    if(!(x.h - x.l > 0) || base(x, Q) || (x.c > x.o) !== up) return;
    var a = s;
    while(a - 1 >= C.seg && s - a <= M && base(g.barre(a - 1), Q, pr(a - 1))) a--;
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
    var z = {a:a, d:s, k:k, hi:up ? ch : hi, lo:up ? lo : cl, dem:up, typ:(x.c > x.o ? 'R' : 'D') + 'B' + (up ? 'R' : 'D'), t:-1, f:-1, u:false, x:0, e:0};
    C.Z.push(z); C.act.push(z);
  }
}
// Blocs d'ordres (methode de LuxAlgo, Order Blocks & Breaker Blocks, sans les breakers, choix de
// l'utilisateur le 2026-12-09) : un sommet de swing est confirme quand la barre i - L depasse les L
// barres qui la suivent (creux en miroir), sommets et creux en alternance. A la premiere cloture
// au-dessus du dernier sommet, le bloc haussier est la barre au plus bas creux entre ce sommet et la
// cassure, de son bas a son haut ; miroir pour le bloc baissier sous le dernier creux.
function swings(g, i, L){
  var W = C.sw, b = g.barre(i), j, p, q;
  if(i - L >= C.seg){
    p = g.barre(i - L);
    var hs = true, ls = true;
    for(j = i - L + 1; j <= i; j++){ q = g.barre(j); if(q.h >= p.h) hs = false; if(q.l <= p.l) ls = false; }
    if(hs && W.os !== 1){ W.os = 1; W.sh = {i:i - L, p:p.h, x:false}; }
    else if(ls && W.os !== -1){ W.os = -1; W.sl = {i:i - L, p:p.l, x:false}; }
  }
  if(W.sh && !W.sh.x && b.c > W.sh.p){ W.sh.x = true; bloc(g, W.sh.i, i, true); }
  if(W.sl && !W.sl.x && b.c < W.sl.p){ W.sl.x = true; bloc(g, W.sl.i, i, false); }
}
function bloc(g, s, i, up){
  var k = s + 1 < i ? i - 1 : s, j, x;
  for(j = k; j > s; j--){ x = g.barre(j); if(up ? x.l <= g.barre(k).l : x.h >= g.barre(k).h) k = j; }
  x = g.barre(k);
  var z = {a:k, d:k, k:i, hi:x.h, lo:x.l, dem:up, typ:'OB', t:-1, f:-1, u:false, x:0, e:0, ob:true};
  C.Z.push(z); C.act.push(z);
}

// Calcul de toutes les unites retenues, au budget de l'image partage. Une seule unite : son etat ;
// plusieurs : {pret, attente, etats}.
function calcul(g0, r){
  var L = unites(g0, r), t0 = maintenant(), out = [], vus = {};
  roulements(g0);
  for(var q = 0; q < L.length; q++){
    var g = L[q] > 0 ? serieUnite(g0, L[q]) || g0 : g0, u = g === g0 ? 0 : L[q];
    if(vus[u]) continue;
    vus[u] = 1;
    C = ETATS[u] || null;
    lire(g0, g, r, t0);
    C.U = u; ETATS[u] = C; out.push(C);
  }
  for(var k in ETATS) if(!vus[k]) delete ETATS[k];
  if(out.length === 1) return out[0];
  return {pret:out.every(function(e){ return e.pret; }), attente:out.some(function(e){ return e.attente; }), etats:out};
}
// Roulements passes a la barre i : ceux dont la premiere minute du nouveau contrat tombe avant la fin
// de la barre (debut de la suivante sur ticks, volume ou range). Une barre qui commence avant la
// bascule est mixte, les deux contrats dedans : elle est neutre (rien n'y est lu) et le nouveau
// contrat commence a la suivante, la barre ou TT pose son trait. Ecart mesure : les zones en jeu sont
// decalees a partir de cette barre ; sans ecart, elles s'arretent a la barre d'avant i. Dans les deux
// cas, base, depart, range moyen et swings repartent du nouveau contrat. Rend vrai si i est neutre.
// Minutes arrondies au millionieme : sur 2s, `m` vaut 59.99999999999999 pour 60.
function arrondi(x){ return Math.round(x * 1e6) / 1e6; }
// Roulements passes a la barre i depuis le rang ri, sans rien changer a l'etat.
function bascule(g, i, b, tf, RL, D0, ri){
  var d = dateDe(b), m0 = arrondi(D0 + +b.m), q = g.barre(i + 1);
  var m1 = tf ? arrondi(m0 + tf) : q && dateDe(q) === d ? arrondi(D0 + +q.m) : m0;
  var o = {ri:ri, e:0, nul:false, mixte:false, vu:null};
  while(o.ri < RL.length){
    var x = RL[o.ri];
    if(!avant(x.seance, x.min, d, m1) && avant(d, m0, x.seance, x.min)) break;
    o.vu = x; o.mixte = avant(d, m0, x.seance, x.min);
    if(x.e === null) o.nul = true; else o.e += x.e;
    o.ri++;
  }
  return o;
}
// Barres de prix (renko, range, reversal) : `js` premiere barre du nouveau contrat, voir brique().
function roule(g, i, b, tf, RL, D0){
  var o = bascule(g, i, b, tf, RL, D0, C.ri);
  if(!o.vu) return false;
  C.ri = o.ri;
  var is = o.mixte ? i + 1 : i;
  if(C.px){ C.js = is; C.jd = o.e ? Math.sign(o.e) : 0; }
  if(o.nul) fermer(i - 1);
  else if(o.e) for(var j = 0; j < C.act.length; j++){ var z = C.act[j]; z.e += o.e; (z.R || (z.R = [])).push([is, z.e, o.vu.seance, o.vu.min]); }
  C.seg = Math.max(C.seg, is); C.sw = {os:0};
  return o.mixte;
}
// Le saut de prix du roulement pose d'un coup des briques a l'heure de la premiere barre du nouveau
// contrat : neutres (`nj` la derniere lue), la detection repart apres. La derniere de cette heure se
// poursuit sur les echanges suivants : lue, comme une barre seule a cette heure. Les briques du saut
// avancent toutes dans son sens (`jd`, celui de l'ecart mesure, sinon de la premiere) ; une barre de cette heure qui recule ou
// stagne est un vrai echange, lue, et la suite aussi. Jugee a la lecture de la barre close, la suivante
// connue : meme resultat barre par barre et d'un coup. Ticks et volume n'ont pas ces briques.
// ponytail: une vraie barre du meme instant dans le sens du saut reste prise pour une brique ; seul le
// fil des echanges les separerait.
function meme(a, b){ return !!a && !!b && dateDe(a) === dateDe(b) && +a.m === +b.m; }
function brique(g, i, b){
  if(C.js < 0 || i < C.js) return false;
  var p = g.barre(i - 1);
  if(i === C.js && !C.jd) C.jd = p ? Math.sign(b.c - p.c) : 0;
  if((i === C.js || i === C.nj + 1) && C.jd && p && C.jd * (b.c - p.c) > 0 && meme(b, g.barre(C.js)) && meme(g.barre(i + 1), b)){ C.nj = i; C.seg = Math.max(C.seg, i + 1); return true; }
  C.js = -1;
  return false;
}
// Barre en cours n - 1, lue seulement a sa cloture : ce que la lecture y posera, pour le dessin.
// [premiere barre du nouveau contrat, ecart, seance, minute ET du roulement, zones arretees a la
// derniere barre lue (trou avant la barre en cours, ou roulement sans ecart)], null si rien,
// undefined tant que les trous de TT se lisent. Roulements pas encore lus que la derniere bougie du
// graphe a atteints (elle commence a la bascule ou apres) : en replay la liste connait ceux a venir, et
// sur l'unite de detection les minutes du replay n'ont pas encore la minute en cours.
// Memorise par barre en cours et derniere bougie du graphe, sur les graphes en temps seulement.
// ponytail: sur ticks, volume et range, relu a chaque image (trous du direct et reponses de TT qui
// expirent) ; un cache par etat de trousTicks si cela coute un jour.
// Toutes les barres de detection closes (nf = n, minutes du replay en retard sur le graphe) : la
// derniere bougie du graphe tient lieu de barre en cours.
function enCours(g0, g, n, nf, tf, RL, D0, Td){
  var b0 = g0.barre((g0.n | 0) - 1), bl = nf < n ? g.barre(n - 1) : b0, pl = g.barre(nf - 1);
  if(!bl || (bl._trou && nf < n) || !pl || pl._trou || !b0){ C.attK = ''; return null; }
  var cle = [n, nf, cleBarre(bl), bl.mf, cleBarre(b0), !!b0._trou, C.ri].join('|');
  if(tf && C.attK === cle) return C.att;
  var sa = bl.tr || sautEntre(g, pl, bl, tf, Td);
  if(sa === null){ C.attK = ''; return undefined; }
  var d0 = dateDe(b0), m0 = arrondi(D0 + +b0.m), e = 0, nul = false, vu = null, A = null;
  // Atteinte par la bougie du graphe (pas la provisoire du replay avant son premier echange) ou par
  // la barre de detection en cours, a sa derniere minute (`mf`).
  var dl = dateDe(bl), ml = arrondi(D0 + +(bl.mf != null ? bl.mf : bl.m)), atteint = function(x){
    return (!b0._trou && !avant(d0, m0, x.seance, x.min)) || (nf < n && !avant(dl, ml, x.seance, x.min));
  };
  for(var k = C.ri; k < RL.length && atteint(RL[k]); k++){ vu = RL[k]; if(vu.e === null) nul = true; else e += vu.e; }
  if(sa) A = [nf, 0, '', 0, true];
  else if(vu && (nul || e)) A = [nf, e, vu.seance, vu.min, nul];
  C.attK = cle;
  return A;
}
function lire(g0, g, r, t0){
  var n = g.n | 0, tf = dureeTf(g.tf), ob = r.methode === 'lux', SW = Math.max(1, Math.round(+r.swing) || 10);
  var A = Math.max(1, Math.round(+r.atr) || 14), K = +r.depart || 1.5, Q = (+r.corps || 60) / 100, M = Math.max(1, Math.round(+r.baseMax) || 5);
  var J = Math.max(1, Math.round(+r.jambe) || 3), N = Math.max(1, Math.round(+r.clotures) || 2);
  var sig = [g.sym, g.tf, g.seance, ROUL.sig].concat(ob ? ['ob', SW] : [A, K, Q, M, J, N]).join('|');
  // Derniere barre lue a sa cloture. Sur l'unite de detection, une bougie du graphe qui commence a sa
  // fin ou apres la dit close : en replay, les minutes s'arretent a la derniere minute entiere.
  var nf = n - 1, bv = g !== g0 && n > 0 ? g.barre(n - 1) : null, bc = bv ? g0.barre((g0.n | 0) - 1) : null;
  if(bv && bc && tf && !avant(dateDe(bc), arrondi(+bc.m), dateDe(bv), arrondi(+bv.m + tf))) nf = n;
  if(!C || C.sig !== sig || nf < C.k || (C.k > 0 && cleBarre(g.barre(C.k - 1)) !== C.der)) neuf(sig);
  var Td = {}, s0 = C.k, i, RL = ROUL.L, D0 = debutSeance(g0);
  C.px = /^\d+(rng|rev|rk)$/.test(String(g.tf));
  C.attente = false;
  for(i = C.k; i < nf; i++){
    if(i > s0 && !(i & 31) && maintenant() - t0 > BUDGET_MS) break;
    var b = g.barre(i), p = i > 0 ? g.barre(i - 1) : null;
    var trou = !b || b._trou || b.tr || !(isFinite(b.o) && isFinite(b.h) && isFinite(b.l) && isFinite(b.c));
    var saut = !trou && p && !p._trou ? sautEntre(g, p, b, tf, Td) : false;
    if(saut === null){ C.attente = true; break; }
    if(trou || saut){ fermer(i - 1); C.seg = trou ? i + 1 : i; C.sw = {os:0}; }
    var neutre = b && C.ri < RL.length ? roule(g, i, b, tf, RL, D0) : false;
    if(b && brique(g, i, b)) neutre = true;
    C.P[i + 1] = C.P[i] + (trou ? 0 : b.h - b.l);
    if(!trou && !neutre){ vie(b, i, N); if(ob) swings(g, i, SW); else detecte(g, i, A, K, Q, M, J); }
    C.k = i + 1; C.der = cleBarre(b);
  }
  C.pret = C.k >= nf;
  C.att = C.pret && nf > 0 ? enCours(g0, g, n, nf, tf, RL, D0, Td) : (C.attK = '', null);
  if(C.att === undefined){ C.att = null; C.pret = false; C.attente = true; }
  C.V = g === g0 ? null : g;
  if(!C.pret && !C.attente) redessiner();
}

HFQExt.etude({
  id:'zones-offre-demande',
  nom:'Zones d\'offre et de demande',
  famille:'Niveaux',
  desc:DESC,
  graphes:['bougies'],
  reglages:[
    {k:'methode',  label:'Méthode',                            type:'select', defaut:'base', options:[['base', 'Base + départ'], ['lux', 'Blocs d\'ordres (LuxAlgo)']]},
    {k:'unite',    label:'Unité de détection',                 type:'select', defaut:'auto', options:[['auto', 'Auto (rapport au graphe)'], ['multi', 'Plusieurs unités'], [0, 'Graphe'], [5, '5 min'], [15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [120, '2 h']]},
    {k:'swing',    label:'Longueur de swing (blocs d\'ordres)', type:'number', defaut:10, min:2, max:50, pas:1},
    {k:'atr',      label:'Période du range moyen',             type:'number', defaut:14, min:2, max:200, pas:1},
    {k:'depart',   label:'Départ minimal (× range moyen)',     type:'number', defaut:1.5, min:0.5, max:10, pas:0.1},
    {k:'corps',    label:'Corps de base maximal (% du range)', type:'number', defaut:60, min:10, max:90, pas:5},
    {k:'baseMax',  label:'Bougies de base au plus',            type:'number', defaut:5, min:1, max:10, pas:1},
    {k:'jambe',    label:'Bougies de départ au plus',          type:'number', defaut:3, min:1, max:10, pas:1},
    {k:'clotures', label:'Clôtures de cassure',               type:'number', defaut:2, min:1, max:5, pas:1},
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
  outils:{uniteAuto:uniteAuto, unites:unites},

  // Un chemin par couleur et opacite : partie fraiche de la base au premier
  // test, partie testee ensuite, jusqu'a la fin de la zone ou au bord droit.
  dessine:function(g, r){
    var R = calcul(g, r), F = g.cadre, e = g.echelle || 1, c = g.ctx;
    var leg = R.attente ? 'masqué : lecture des trous en cours' : !R.pret ? 'calcul en cours' : '';
    if(r.legende && leg) g.texte(F.gauche + 10 * e, F.bas - 24 * e, tr(leg), {couleur:'#8a929c', taille:10});
    if(!R.pret || !c) return;
    var prem = g.premiere | 0, der = g.derniere | 0, op = +r.op, opT = +r.opTeste, D0 = debutSeance(g);
    var ET = R.etats || [R], multi = ET.length > 1, L = {}, noms = [], z, j, q;
    // Plusieurs unites : les plus grandes d'abord, les plus fines par-dessus et plus pales, unite dans l'etiquette.
    ET = ET.slice().sort(function(a, b){ return (b.U || 1e9) - (a.U || 1e9); });
    for(q = 0; q < ET.length; q++){
      var S = ET[q], f = multi ? [1, 0.75, 0.55][q] || 0.55 : 1, nu = multi ? ' ' + nomUnite(S.U || dureeTf(g.tf)) : '';
      // Unite de detection : indices des barres de U minutes ramenes aux bougies du graphe, memorises
      // tant que le graphe et la serie ne changent pas.
      var V = S.V, M = S.M && S.M.V === V && S.M.n === g.n && S.M.der === cleBarre(g.barre((g.n | 0) - 1)) ? S.M
        : (S.M = {V:V, n:g.n, der:cleBarre(g.barre((g.n | 0) - 1)), i:{}});
      var ix = !V ? function(i){ return i; } : (function(V, M){ return function(i){
        if(i < 0) return i;
        if(M.i[i] === undefined){ var b = V.barre(i); M.i[i] = b ? Math.max(0, indexDe(g, dateDe(b), +b.m)) : 0; }
        return M.i[i];
      }; })(V, M);
      // Palier de roulement sur l'unite de detection : premiere bougie du graphe qui commence a la
      // bascule ou apres, celle du trait de TT (la bougie qui la contient melange les deux contrats).
      var ixR = !V ? function(P){ return P[0]; } : (function(M){ return function(P){
        if(P.M !== M){ var m = P[3] - D0, j = indexDe(g, P[2], m), c = g.barre(j); P.M = M; P.j = c && dateDe(c) === P[2] && +c.m === m ? j : j + 1; }
        return P.j;
      }; })(M);
      // Bord gauche d'une bougie, ou TT pose le trait du roulement.
      var gl = function(i){ var x = g.x(i); return x - (g.x(i + 1) - x) / 2; }, A = S.att;
      for(j = 0; j < S.Z.length; j++){
        z = S.Z[j];
        var za = ix(z.a), zf = z.f < 0 && A && A[4] ? ix(S.k - 1) : ix(z.f), zt = ix(z.t), nR = z.R ? z.R.length : 0;
        var nS = nR + (z.f < 0 && A && !A[4] ? 1 : 0);
        if(za > der || (zf >= 0 && (zf < prem || !r.cassees))) continue;
        var xa = g.x(za), x0 = Math.max(F.gauche, xa), xe = zf >= 0 ? Math.min(g.x(zf), F.droite) : F.droite;
        var xt = zt >= 0 ? Math.min(Math.max(g.x(zt), x0), xe) : xe, k = (z.dem ? 'd' : 'o') + q;
        // Un morceau par contrat : au prix de naissance jusqu'au premier roulement, puis decale de chaque ecart.
        for(var p = 0, pf = -1; p <= nS; p++){
          var dz = !p ? 0 : p <= nR ? z.R[p - 1][1] : z.e + A[1], pd = pf;
          pf = p < nS ? ixR(p < nR ? z.R[p] : A) : -1;
          var yh = g.y(z.hi + dz), yb = g.y(z.lo + dz);
          if(yb < F.haut || yh > F.bas) continue;
          var p0 = p ? Math.max(x0, gl(pd)) : x0, p1 = pf >= 0 ? Math.min(xe, gl(pf)) : xe, h = Math.max(1, yb - yh);
          var pt = Math.min(Math.max(xt, p0), p1);
          if(pt > p0) (L[k + 'F'] || (L[k + 'F'] = {c:z.dem ? r.demandeC : r.offreC, o:op * f, R:[]})).R.push(p0, yh, pt - p0, h);
          if(p1 > pt) (L[k + 'T'] || (L[k + 'T'] = {c:z.dem ? r.demandeC : r.offreC, o:opT * f, R:[]})).R.push(pt, yh, p1 - pt, h);
          if(!p && r.noms && xa >= F.gauche && h >= 9 * e) noms.push([xa + 2 * e, yh + 1 * e, z.typ + nu, z.dem]);
          if(p === nS && r.axe && zf < 0 && g.etiquette) etiqAxe(g, (z.dem ? z.hi : z.lo) + dz, {couleur:z.dem ? r.demandeC : r.offreC, texte:tr(z.dem ? 'Zone de demande' : 'Zone d\'offre') + nu});
        }
      }
    }
    c.save();
    try{
      for(var cle in L){
        var P = L[cle], Q = P.R;
        if(!Q.length || !(P.o > 0)) continue;
        c.fillStyle = P.c; c.globalAlpha = Math.min(1, P.o);
        c.beginPath();
        for(var w = 0; w < Q.length; w += 4) c.rect(Q[w], Q[w + 1], Q[w + 2], Q[w + 3]);
        c.fill();
      }
    }catch(_){}
    c.restore();
    for(j = 0; j < noms.length; j++)
      g.texte(noms[j][0], noms[j][1], noms[j][2], {couleur:noms[j][3] ? r.demandeC : r.offreC, taille:9, base:'top'});
  }
});

})();
