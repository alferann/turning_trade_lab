// Noeuds du profil de volume : HVN, LVN, ledges et shelves detectes sur le
// profil que dessinent les panneaux de profil de volume de TT (SVP seance,
// CVP fenetre visible, CMP composite N seances), traces en zones sur le graphe.
//
// Le profil vient de la fonction qui alimente ces panneaux (caVppBundle sur
// les bougies, fpVppBundle sur le footprint) : memes rangees, meme pas que ce
// que TT affiche. Les seuils se comptent en rangees, parce que TT regroupe les
// ticks pour qu'un profil tienne en 320 rangees environ.
//
// HVN : sommet du profil lisse dont la proeminence depasse une part du POC.
// LVN : creux dont les deux murs montent a un multiple du creux. Ledge :
// rupture nette, le volume moyen de quelques rangees d'un cote de la limite
// vaut un multiple de celui de l'autre cote. Shelf : palier plat adosse a un
// ledge, du cote epais.
//
// Rien n'est tire d'un profil que le graphe ne charge pas en entier : seance
// prise en cours, tronquee ou comblee par TT, composite qui compte moins de
// seances que demande ou qui contient une seance du graphe chargee en partie.
// Le profil est masque et la raison s'affiche en haut a gauche.
(function(){

// ponytail: seuils fixes en part du volume du POC : profondeur mini d'un LVN,
// volume mini du cote epais d'un ledge et d'un shelf. A regler si le bruit gene.
var LVN_PROF = 0.10, EPAIS = 0.25;
// ponytail: un profil de seance ou visible se recalcule a chaque barre, et au
// plus toutes les 300 ms quand seule la barre en cours bouge. Le composite
// (0,6 s pour 90 seances dans le constructeur de TT) une fois par seance du
// graphe ; sur le footprint, qui ne date pas ses barres, une fois par graphe.
var VIF_MS = 300;
// ponytail: le composite se relit aussi quand des barres sont inserees avant
// la derniere lue (historique en ticks qui se remplit), mais au plus une fois
// par minute : chaque relecture fige le graphe 0,6 s, et le remplissage dure.
var INSERE_MS = 60000;
// Vrai si l'image precedente a recalcule un profil. TT suspend une etude
// au-dela de 8 ms sur trois images d'affilee ; son constructeur de profil
// prend 5 a 7 ms sur une seance d'ES, bien plus sur une fenetre visible tres
// dezoomee. Apres une image froide, la suivante se sert du cache.
var FROIDE = false;
var COURT = {session:'SVP', visible:'CVP', rolling:'CMP'};
// ponytail: duree de la seance du graphe en minutes, 23 h en ETH et 6 h 30 en RTH (ES, NQ).
var DUREE = {eth:1380, rth:390};
// Une seance est complete si ses barres partent dans la premiere heure et,
// close, vont jusqu'a 4 h de la fin (regle de pivots.js).
var MARGE = [60, 240];
var FILET = ' ────────────────────';
var CACHE = {};

// Cle d'une barre, pour reconnaitre la derniere lue a son index.
function cleBarre(b){ return b ? (b._date || '') + ':' + b.m : ''; }

// Anglais : nom, description, reglages, options et textes du canevas.
var DESC = 'HVN, LVN, ledges et shelves détectés sur les panneaux de profil de volume du graphe (séance, fenêtre visible, composite), tracés en zones.';
var DESC_EN = 'HVN, LVN, ledges and shelves detected on the chart\'s volume profile panels (session, visible window, composite), drawn as zones.';
var EN = {
  'Étiquettes d\'axe':'Axis labels', 
  'Nœuds du profil de volume':'Volume profile nodes', 'Profil analysé':'Profile analyzed',
  'Panneaux de profil ouverts':'Open profile panels', 'Séance (SVP)':'Session (SVP)',
  'Fenêtre visible (CVP)':'Visible window (CVP)', 'Composite N séances (CMP)':'Composite N sessions (CMP)',
  'Lissage (rangées)':'Smoothing (rows)', 'Opacité des zones':'Zone opacity', 'Légende':'Legend',
  'Proéminence mini (% du POC)':'Minimum prominence (% of POC)', 'Murs mini (× le creux)':'Minimum walls (× the trough)',
  'Rapport mini côté épais / côté mince':'Minimum thick side / thin side ratio', 'Rangées comparées de chaque côté':'Rows compared on each side',
  'Hauteur mini (rangées)':'Minimum height (rows)', 'Écart toléré sur le palier (%)':'Tolerated spread on the plateau (%)',
  'Ledge haut':'Upper ledge', 'Ledge bas':'Lower ledge',
  'Nœuds VP : aucun panneau de profil ouvert':'VP nodes: no profile panel open',
  'Nœuds VP : profil de volume indisponible sur ce graphe':'VP nodes: volume profile unavailable on this chart',
  'Nœuds VP : séance chargée en partie':'VP nodes: session partly loaded',
  'Nœuds VP : composite chargé en partie':'VP nodes: composite partly loaded'
};
EN['HVN : nœuds de volume élevé' + FILET] = 'HVN: high volume nodes' + FILET;
EN['LVN : nœuds de volume faible' + FILET] = 'LVN: low volume nodes' + FILET;
EN['Ledges : ruptures nettes' + FILET] = 'Ledges: sharp breaks' + FILET;
EN['Shelves : paliers adossés à un ledge' + FILET] = 'Shelves: plateaus backed by a ledge' + FILET;
EN[DESC] = DESC_EN;
EN[DESC + ' (extensions/noeuds_volume.js)'] = DESC_EN + ' (extensions/noeuds_volume.js)';

// Le panneau d'etudes s'ouvre dans la fenetre du terminal, au-dessus des
// graphes : le dictionnaire s'enregistre dans chaque fenetre parente.
function anglais(D){
  var w = typeof window !== 'undefined' ? window : null;
  for(var n = 0; w && n < 8; n++){
    try{ if(w.HFQI18n) w.HFQI18n.dict('en', D); }catch(_){}
    try{ w = w.parent !== w ? w.parent : null; }catch(_){ w = null; }
  }
}
// Textes du canevas, que HFQI18n ne voit pas.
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

// Moyenne glissante triangulaire sur L rangees de chaque cote.
function lisser(v, L){
  var n = v.length, s = new Array(n);
  for(var i = 0; i < n; i++){
    var a = 0, w = 0;
    for(var k = -L; k <= L; k++){
      var j = i + k;
      if(j < 0 || j >= n) continue;
      a += (L + 1 - Math.abs(k)) * v[j];
      w += L + 1 - Math.abs(k);
    }
    s[i] = a / w;
  }
  return s;
}

// Noeuds d'un profil TT {prices, vols, tick}, prix croissants. Les prix sans
// volume manquent au profil : on les remet a zero pour garder un pas regulier.
function detecter(P, r){
  var out = {hvn:[], lvn:[], ledge:[], shelf:[]};
  var t = +P.tick, src = P.prices || [], i, j;
  if(!(t > 0) || src.length < 5) return out;
  var n = Math.round((src[src.length - 1] - src[0]) / t) + 1, x = new Array(n), v = new Array(n);
  for(i = 0; i < n; i++){ x[i] = src[0] + i * t; v[i] = 0; }
  for(i = 0; i < src.length; i++) v[Math.round((src[i] - src[0]) / t)] += +P.vols[i] || 0;
  var L = Math.max(0, r.lissage | 0), s = lisser(v, L), mx = 0, vmx = 0;
  for(i = 0; i < n; i++){ if(s[i] > mx) mx = s[i]; if(v[i] > vmx) vmx = v[i]; }
  if(!(mx > 0)) return out;
  var at = function(k){ return k < 0 || k >= n ? 0 : s[k]; };
  var pic = function(k){ return s[k] > at(k - 1) && s[k] >= at(k + 1); };
  var creux = function(k){ return k > 0 && k < n - 1 && s[k] < s[k - 1] && s[k] <= s[k + 1]; };
  var zone = function(type, k, a, b){ return {type:type, prix:x[k], bas:x[a] - t / 2, haut:x[b] + t / 2}; };
  var C = [], a, b;

  for(i = 0; i < n; i++){
    if(pic(i)){
      // Proeminence : hauteur au-dessus du plus haut des deux cols qui menent
      // a un sommet plus haut ; le bord du profil compte pour zero.
      var cg = s[i], cd = s[i];
      for(j = i - 1; j >= 0 && s[j] <= s[i]; j--) cg = Math.min(cg, s[j]);
      if(j < 0) cg = 0;
      for(j = i + 1; j < n && s[j] <= s[i]; j++) cd = Math.min(cd, s[j]);
      if(j >= n) cd = 0;
      var prom = s[i] - Math.max(cg, cd);
      if(prom >= r.hvnProm / 100 * mx) C.push({i:i, hvn:true, seuil:s[i] - prom / 2});
    } else if(creux(i)){
      // Murs : le plus haut de chaque cote avant de retomber sous le creux.
      var mg = s[i], md = s[i];
      for(j = i - 1; j >= 0 && s[j] >= s[i]; j--) mg = Math.max(mg, s[j]);
      for(j = i + 1; j < n && s[j] >= s[i]; j++) md = Math.max(md, s[j]);
      var mur = Math.min(mg, md);
      if(mur >= r.lvnMur * s[i] && mur - s[i] >= LVN_PROF * mx) C.push({i:i, hvn:false, seuil:s[i] + (mur - s[i]) / 2});
    }
  }

  // Zones : jusqu'a mi-proeminence (mi-profondeur pour un LVN), a travers
  // les creux et bosses mineurs, sans atteindre un noeud retenu de l'autre
  // type ni passer le col (la crete) qui separe deux noeuds de meme type.
  for(var c = 0; c < C.length; c++){
    var o = C[c], lim = [0, n - 1];
    for(var d = -1; d <= 1; d += 2){
      var w = C[c + d];
      if(!w) continue;
      var bord = w.i;
      // Un creux se juge contre le HVN voisin, pas contre un mur plus haut
      // derriere lui : sinon la zone avale des rangees plus epaisses que ce HVN.
      if(!o.hvn && w.hvn) o.seuil = Math.min(o.seuil, s[o.i] + (s[w.i] - s[o.i]) / 2);
      if(w.hvn === o.hvn) for(bord = o.i + d, j = bord; j !== w.i; j += d) if(o.hvn ? s[j] < s[bord] : s[j] > s[bord]) bord = j;
      lim[(d + 1) / 2] = bord - d;
    }
    var dedans = function(k){ return o.hvn ? s[k] >= o.seuil : s[k] <= o.seuil; };
    for(a = o.i; a > lim[0] && dedans(a - 1); a--);
    for(b = o.i; b < lim[1] && dedans(b + 1); b++);
    out[o.hvn ? 'hvn' : 'lvn'].push(zone(o.hvn ? 'hvn' : 'lvn', o.i, a, b));
  }

  // Ledges sur le volume brut, que le lissage emousserait : limite entre les
  // rangees i et i+1, k rangees de chaque cote, on garde le meilleur rapport
  // a k rangees pres.
  var k = Math.max(1, r.ledgeK | 0), q = [], dessous = [];
  for(i = k - 1; i <= n - k - 1; i++){
    var A = 0, B = 0;
    for(j = 0; j < k; j++){ A += v[i - j]; B += v[i + 1 + j]; }
    q[i] = Math.max(A, B) >= EPAIS * vmx * k ? Math.max(A, B) / Math.max(Math.min(A, B), 1) : 0;
    dessous[i] = A > B;
  }
  for(i = k - 1; i <= n - k - 1; i++){
    if(!(q[i] >= r.ledgeRatio)) continue;
    var meilleur = true;
    for(j = Math.max(k - 1, i - k); j <= Math.min(n - k - 1, i + k); j++) if(q[j] > q[i] || (q[j] === q[i] && j < i)) meilleur = false;
    if(!meilleur) continue;
    out.ledge.push({type:'ledge', prix:x[i] + t / 2, dessous:dessous[i]});

    // Shelf : palier plat cote epais. Les L premieres rangees, melangees au
    // cote mince par le lissage, ne jugent pas la planeite mais en font partie.
    var sens = dessous[i] ? -1 : 1, pied = dessous[i] ? i : i + 1, deb = pied + sens * L;
    if(deb < 0 || deb >= n) continue;
    var lo = s[deb], hi = s[deb], som = s[deb], nb = 1, fin = deb;
    for(j = deb + sens; j >= 0 && j < n; j += sens){
      var l2 = Math.min(lo, s[j]), h2 = Math.max(hi, s[j]);
      if(h2 - l2 > r.shelfTol / 100 * (som + s[j]) / (nb + 1)) break;
      lo = l2; hi = h2; som += s[j]; nb++; fin = j;
    }
    if(Math.abs(fin - pied) + 1 < r.shelfMin || som / nb < EPAIS * mx) continue;
    var z = zone('shelf', pied, Math.min(pied, fin), Math.max(pied, fin)), fondu = false;
    // Un palier borde de deux ledges se trouve deux fois : on fond.
    for(j = 0; j < out.shelf.length; j++){
      var deja = out.shelf[j];
      if(z.bas < deja.haut && z.haut > deja.bas){ deja.bas = Math.min(deja.bas, z.bas); deja.haut = Math.max(deja.haut, z.haut); fondu = true; }
    }
    if(!fondu) out.shelf.push(z);
  }
  return out;
}

// Panneaux de profil du graphe : la liste complete quand TT l'expose (elle
// porte le nombre de seances du composite), sinon la disposition publique.
function panneaux(){
  var V = typeof window !== 'undefined' ? window.HFQVPPanels : null, L = null;
  try{ L = V && V._dev && V._dev.panes ? V._dev.panes() : V && V.layout ? (V.layout() || {}).panes : null; }catch(_){ L = null; }
  return Array.isArray(L) ? L : [];
}

function fournisseur(){
  var W = typeof window !== 'undefined' ? window : {};
  return typeof W.caVppBundle === 'function' ? W.caVppBundle : typeof W.fpVppBundle === 'function' ? W.fpVppBundle : null;
}

// Portees a analyser : celles des panneaux ouverts, ou celle du reglage meme
// sans panneau. Deux panneaux de meme portee (le preset par defaut de TT en
// ouvre deux sur la seance) donnent le meme profil : un seul calcul.
function portees(r){
  var P = panneaux(), out = [], vu = {};
  for(var i = 0; i < P.length; i++){
    var p = P[i];
    if(!p || !COURT[p.scope] || (r.source === 'tous' ? p.on === false : p.scope !== r.source)) continue;
    var days = p.scope === 'rolling' ? (+p.days || 90) : 0, cle = p.scope + days;
    if(vu[cle]) continue;
    vu[cle] = 1;
    out.push({scope:p.scope, days:days, cle:cle});
  }
  // ponytail: composite sans panneau sur 90 seances, le defaut de TT.
  if(r.source !== 'tous' && !out.length) out.push({scope:r.source, days:r.source === 'rolling' ? 90 : 0, cle:r.source + (r.source === 'rolling' ? 90 : 0)});
  return out;
}

var DETECTION = ['lissage', 'hvnProm', 'lvnMur', 'ledgeRatio', 'ledgeK', 'shelfMin', 'shelfTol'];

// Meme seance que la barre p : meme date sur les bougies, minutes qui ne
// repartent pas en arriere sur le footprint qui ne date pas ses barres.
function suite(p, b){ return !!(p && b) && (b._date != null ? b._date === p._date : +b.m >= +p.m); }
function debut(g, i){ while(i > 0 && suite(g.barre(i - 1), g.barre(i))) i--; return i; }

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
// Fin de la seance qui porte la barre b, en minutes du graphe : 18:00 ET y vaut 0 sur ETH, 09:30 sur RTH.
function finSeance(g, b){
  var rth = g.seance === 'rth', c = clotureCME(b._date || b._sd || '');
  return c === null ? (rth ? DUREE.rth : DUREE.eth) : rth ? c - 570 : c + 360;
}

// Vrai si la seance [a, z] est chargee en entier : premiere barre dans l'heure
// qui suit l'ouverture et, si une seance la suit, derniere barre a moins de 4 h
// de la fin. Le bloc dont TT comble un jour absent est une seance a part, toute
// a la minute 0 : il echoue sur la fin. Pas de test de `_trou` dans la seance :
// en rejeu, TT le pose sur la barre en cours.
function entiere(g, a, z){
  return +g.barre(a).m <= MARGE[0] && (z === (g.n | 0) - 1 || +g.barre(z).m >= finSeance(g, g.barre(z)) - MARGE[1]);
}

// Seance du profil SVP : celle de la derniere barre a l'ecran, comme TT. Le
// footprint passe tout l'historique : la derniere barre visible se cherche sur g.x.
function seanceVue(g){
  var deb = Math.max(0, g.premiere | 0), fin = Math.min(g.derniere | 0, (g.n | 0) - 1), lo = deb, hi = fin;
  while(lo <= hi){ var m = (lo + hi) >> 1; if(g.x(m) <= g.cadre.droite) lo = m + 1; else hi = m - 1; }
  var z = Math.max(deb, lo - 1);
  while(z < (g.n | 0) - 1 && suite(g.barre(z), g.barre(z + 1))) z++;
  return [debut(g, z), z];
}

// Raison de masquer un profil que le graphe ne charge pas en entier, null
// s'il l'est. Seance : celle du SVP. Composite : TT dit combien de seances il
// a trouvees (`days`) sur combien demandees (`daysAsked`) ; les seances du
// graphe depuis sa premiere date doivent etre entieres, celle en cours partie
// de son ouverture. Une seance comblee par TT (jour absent du graphe) n'y est pas.
// ponytail: sur le footprint, sans dates, seule la seance en cours est verifiee ; les jours passes du composite y viennent de l'archive journaliere de TT.
function manque(g, scope, b){
  var n = g.n | 0, S;
  if(!n || scope === 'visible') return null;
  if(scope === 'session'){ S = seanceVue(g); return entiere(g, S[0], S[1]) ? null : ['Nœuds VP : séance chargée en partie', '']; }
  if(!b) return null;
  if(b.days < b.daysAsked) return ['Nœuds VP : composite chargé en partie', b.days + '/' + b.daysAsked];
  for(var z = n - 1; z >= 0; z = S - 1){
    S = debut(g, z);
    var d = g.barre(S)._date;
    if(d && b.dateFrom && d < b.dateFrom) break;
    if(!g.barre(S)._trou && !entiere(g, S, z)) return ['Nœuds VP : composite chargé en partie', d || ''];
    if(!d) break;
  }
  return null;
}

function profil(g, por, fn, r, froide){
  var n = g.n | 0, last = n ? g.barre(n - 1) : null, base = [g.sym, g.tf, g.seance].join('|');
  var fixe = por.scope === 'rolling' ? last && last._date || '' : n + (por.scope === 'visible' ? ':' + g.premiere + ':' + g.derniere : '');
  var vif = last ? [last.c, last.v, g.niveaux(n - 1).n].join('|') : '';
  var C = CACHE[por.cle], t = Date.now();
  // Seance et fenetre visible changent de cle avec `n` ; le composite, lui, ne voit une insertion qu'a sa derniere barre lue deplacee.
  var insere = C && por.scope === 'rolling' && C.n > 0 && n >= C.n && cleBarre(g.barre(C.n - 1)) !== C.der && t - C.t >= INSERE_MS;
  var perime = C && (C.fixe !== fixe || insere || (C.vif !== vif && por.scope !== 'rolling' && t - C.t >= VIF_MS));
  if(!C || C.base !== base || (perime && !froide)){
    // Une seance incomplete ne demande meme pas son profil a TT.
    var b = null, raison = por.scope === 'session' ? manque(g, por.scope, null) : null;
    if(!raison){
      try{ b = fn(por.scope, {days:por.days || 90}); }catch(_){ b = null; }
      raison = manque(g, por.scope, b);
    }
    C = CACHE[por.cle] = {base:base, fixe:fixe, vif:vif, t:t, n:n, der:cleBarre(last), P:b && b.profile || null, raison:raison, cleR:'', N:null};
    FROIDE = true;
  }
  var cleR = DETECTION.map(function(k){ return r[k]; }).join('|');
  if(C.cleR !== cleR){ C.cleR = cleR; C.N = C.P ? detecter(C.P, r) : null; }
  return C;
}

// Liste des profils suivis et de leurs noeuds, ou la raison de l'absence.
function calcul(g, r){
  var fn = fournisseur();
  if(!fn) return {raison:'Nœuds VP : profil de volume indisponible sur ce graphe', profils:[]};
  var S = portees(r), out = [], froide = FROIDE;
  FROIDE = false;
  if(!S.length) return {raison:'Nœuds VP : aucun panneau de profil ouvert', profils:[]};
  for(var i = 0; i < S.length; i++){
    var C = profil(g, S[i], fn, r, froide), nom = COURT[S[i].scope] + (S[i].days ? ' ' + S[i].days : '');
    if(C.raison) out.push({nom:nom, noeuds:null, raison:C.raison[0], detail:C.raison[1]});
    else if(C.N) out.push({nom:nom, noeuds:C.N});
  }
  return {raison:null, profils:out};
}

function sousSection(k, label, reglages, couleur){
  return [{k:k, label:label + FILET, type:'check', defaut:true}].concat(reglages, [{k:k + 'C', label:'Couleur', type:'color', defaut:couleur}]);
}

var def = {
  id:'noeuds-volume',
  nom:'Nœuds du profil de volume',
  famille:'Profil',
  desc:DESC,
  graphes:['bougies','footprint'],
  reglages:[
    {k:'source', label:'Profil analysé', type:'select', defaut:'tous', options:[['tous','Panneaux de profil ouverts'],['session','Séance (SVP)'],['visible','Fenêtre visible (CVP)'],['rolling','Composite N séances (CMP)']]},
    {k:'lissage', label:'Lissage (rangées)', type:'number', defaut:2, min:0, max:8, pas:1},
    {k:'opac', label:'Opacité des zones', type:'number', defaut:0.1, min:0, max:0.5, pas:0.02},
    {k:'etiq', label:'Étiquettes', type:'check', defaut:true},
    {k:'axe', label:'Étiquettes d\'axe', type:'check', defaut:false},
    {k:'legende', label:'Légende', type:'check', defaut:true}
  ].concat(
    sousSection('hvn', 'HVN : nœuds de volume élevé', [{k:'hvnProm', label:'Proéminence mini (% du POC)', type:'number', defaut:15, min:1, max:100, pas:1}], '#ff8c0a'),
    sousSection('lvn', 'LVN : nœuds de volume faible', [{k:'lvnMur', label:'Murs mini (× le creux)', type:'number', defaut:2, min:1.2, max:20, pas:0.1}], '#9a6fd0'),
    sousSection('ledge', 'Ledges : ruptures nettes', [
      {k:'ledgeRatio', label:'Rapport mini côté épais / côté mince', type:'number', defaut:2, min:1.2, max:10, pas:0.1},
      {k:'ledgeK', label:'Rangées comparées de chaque côté', type:'number', defaut:3, min:1, max:12, pas:1}], '#7fb0d8'),
    sousSection('shelf', 'Shelves : paliers adossés à un ledge', [
      {k:'shelfMin', label:'Hauteur mini (rangées)', type:'number', defaut:4, min:2, max:40, pas:1},
      {k:'shelfTol', label:'Écart toléré sur le palier (%)', type:'number', defaut:25, min:5, max:60, pas:1}], '#4bd48e')),
  calcul:calcul,
  outils:{detecter:detecter, lisser:lisser, manque:manque},
  dessine:function(g, r){
    var R = calcul(g, r), F = g.cadre, e = g.echelle || 1, etiq = [];
    if(R.raison){ if(r.legende) g.texte(F.gauche + 8 * e, F.haut + 14 * e, tr(R.raison), {couleur:'#8a929c', taille:10}); return; }
    var suffixe = R.profils.length > 1, ligne = 0;
    for(var p = 0; p < R.profils.length; p++){
      var N = R.profils[p].noeuds, nom = suffixe ? ' · ' + R.profils[p].nom : '';
      // Profil masque : sa raison, une ligne par profil, a la place de ses noeuds.
      if(!N){
        if(r.legende) g.texte(F.gauche + 8 * e, F.haut + (14 + 13 * ligne++) * e, tr(R.profils[p].raison) + (R.profils[p].detail ? ' (' + R.profils[p].detail + ')' : '') + nom, {couleur:'#8a929c', taille:10});
        continue;
      }
      // Des zones larges aux traits fins, pour que les ledges restent au-dessus.
      var types = ['shelf', 'hvn', 'lvn', 'ledge'];
      for(var t = 0; t < types.length; t++){
        var T = types[t], L = N[T], col = r[T + 'C'];
        if(!r[T]) continue;
        for(var i = 0; i < L.length; i++){
          var z = L[i], y = g.y(z.prix);
          if(T === 'ledge'){
            if(y < F.haut || y > F.bas) continue;
            g.ligne(z.prix, {couleur:col, epaisseur:1.5, opacite:0.9});
            etiq.push({y:y, p:z.prix, s:tr(z.dessous ? 'Ledge haut' : 'Ledge bas') + nom, col:col});
            continue;
          }
          var y0 = g.y(z.haut), y1 = g.y(z.bas);
          if(Math.max(y0, y1) < F.haut || Math.min(y0, y1) > F.bas) continue;
          if(r.opac > 0) g.zone(z.bas, z.haut, {couleur:col, opacite:r.opac});
          if(T !== 'shelf') g.ligne(z.prix, {couleur:col, opacite:0.6, pointille:T === 'lvn' ? [4, 3] : null});
          etiq.push({y:T === 'shelf' ? (y0 + y1) / 2 : y, p:T === 'shelf' ? (z.haut + z.bas) / 2 : z.prix, s:(T === 'shelf' ? 'Shelf' : T.toUpperCase()) + nom, col:col});
        }
      }
    }
    if(r.axe && g.etiquette) for(var a = 0; a < etiq.length; a++) if(etiq[a].y >= F.haut && etiq[a].y <= F.bas) etiqAxe(g, etiq[a].p, {couleur:etiq[a].col, texte:etiq[a].s});
    if(!r.etiq) return;
    // Etiquettes au bord droit ; une etiquette trop proche de la precedente saute.
    etiq.sort(function(a, b){ return a.y - b.y; });
    for(var k = 0, dernier = -Infinity; k < etiq.length; k++){
      if(etiq[k].y < F.haut || etiq[k].y > F.bas || etiq[k].y - dernier < 11 * e) continue;
      dernier = etiq[k].y;
      g.texte(F.droite - 4 * e, etiq[k].y, etiq[k].s, {couleur:etiq[k].col, taille:10, align:'right'});
    }
  }
};

HFQExt.etude(def);

})();
