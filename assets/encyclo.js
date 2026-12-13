/* Bibliothèque de Tamriel — encyclopédie : récit chronologique, entités, tiroir, progression, confort de lecture.
   Chargé après app.js, dont il reprend les outils ($, $$, esc, ico, normaliser, stocke, charger, afficherVue).
   Données : data/encyclo.js (léger, au départ), data/c/<id>.js (un chapitre), data/e/<id>.js (une entité).
   Routes (hash, compatibles file://) :
     #/recit                    sommaire du récit, par ère
     #/recit/<chapitre>         un chapitre
     #/recit/<chapitre>/<bloc>  un chapitre, à un bloc précis (reprise de lecture)
     #/entite/<id>              fiche complète d'une entité
     #/entites                  toutes les entités, par type */
"use strict";
(() => {
  const E = { d: null, chapitres: new Map(), entites: new Map(), chParId: new Map(), enParId: new Map(), pret: false };
  BT.encyclo = (d) => {
    E.d = d;
    d.chapitres.forEach((c, k) => { c.k = k; E.chParId.set(c.id, c); });
    for (const e of d.entites) { E.enParId.set(e.id, e); e.cleNorm = [...new Set((e.cles || [e.nom]).map(normaliser))]; }
    E.pret = true;
  };
  BT.chapitre = (id, d) => E.chapitres.set(id, d);
  BT.entite = (id, d) => E.entites.set(id, d);
  BT.routeEncyclo = (chemin) => route(chemin);

  const chargerChapitre = async (id) => { if (!E.chapitres.has(id)) await charger(`data/c/${id}.js`); return E.chapitres.get(id); };
  const chargerEntite = async (id) => { if (!E.entites.has(id)) await charger(`data/e/${id}.js`); return E.entites.get(id); };
  const eres = () => E.d.eres;
  const ereDe = (id) => eres().find((x) => x.id === id) || { nom: id, court: id };
  const typeDe = (t) => E.d.types[t] || t;
  const TYPE_SING = { dieu: "Dieu ou esprit", daedra: "Prince daedra", peuple: "Peuple", personnage: "Personnage", lieu: "Lieu", faction: "Faction", artefact: "Artefact", concept: "Concept", evenement: "Événement" };
  const ICO_TYPE = { dieu: "sparkles", daedra: "flame", peuple: "users", personnage: "user", lieu: "mountain", faction: "landmark", artefact: "gem", concept: "lightbulb", evenement: "swords" };
  const ICO_CERT = { canon: "shield-check", peuple: "users", deduction: "lightbulb", horsjeu: "pen-tool", theorie: "message-circle-question" };
  const vue = () => $("#vue-recit");
  // Outils partagés avec l'atlas (atlas.js)
  BT.enc = { E, badge: (c, p) => badge(c, p), citation: (s) => citation(s), ereDe: (id) => ereDe(id), eres: () => eres() };

  /* ------------------------------------------------------------------ */
  /* Progression : localStorage, toujours sous try/catch                 */
  /* ------------------------------------------------------------------ */
  const CLE_PROG = "bt-recit-progression";
  function lireProg() {
    try {
      const p = JSON.parse(stocke.lire(CLE_PROG, "null"));
      if (p && typeof p === "object" && p.chapitres && typeof p.chapitres === "object") return p;
    } catch { /* données abîmées : on repart de zéro */ }
    return { v: 1, chapitres: {}, dernier: null };
  }
  let prog = lireProg();
  const sauver = () => stocke.ecrire(CLE_PROG, JSON.stringify(prog));
  const etatDe = (id) => prog.chapitres[id]?.etat || "alire";
  const ETATS = { alire: { lib: "À lire", ico: "circle" }, encours: { lib: "En cours", ico: "circle-dot" }, lu: { lib: "Lu", ico: "circle-check" } };
  function marquer(id, etat) {
    const c = (prog.chapitres[id] ||= {});
    if (etat === "lu" || c.etat !== "lu") c.etat = etat;
    c.t = Date.now();
    sauver();
  }
  function noterPosition(ch, bloc, p) {
    prog.dernier = { chapitre: ch, bloc, p, t: Date.now() };
    const c = (prog.chapitres[ch] ||= { etat: "encours" });
    c.bloc = bloc; c.p = p;
    sauver();
  }
  function etatArc(ere) {
    const ids = E.d.chapitres.filter((c) => c.ere === ere).map((c) => c.id);
    const etats = ids.map(etatDe);
    if (etats.every((x) => x === "lu")) return "lu";
    if (etats.some((x) => x !== "alire")) return "encours";
    return "alire";
  }
  function exporter() {
    const blob = new Blob([JSON.stringify({ ...prog, export: new Date().toISOString(), site: "Bibliothèque de Tamriel" }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `progression-recit-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function importer(fichier, message) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const p = JSON.parse(String(r.result));
        if (!p || typeof p.chapitres !== "object") throw new Error("format");
        const propre = { v: 1, chapitres: {}, dernier: null };
        for (const [id, c] of Object.entries(p.chapitres)) if (E.chParId.has(id) && ETATS[c?.etat]) propre.chapitres[id] = { etat: c.etat, bloc: c.bloc, p: c.p, t: c.t };
        if (p.dernier && E.chParId.has(p.dernier.chapitre)) propre.dernier = p.dernier;
        prog = propre; sauver();
        message("Progression importée.");
        if (vueActuelle === "vue-recit") route(lireRoute().chemin);
        majAccueil();
      } catch { message("Ce fichier n'est pas une progression valide. Rien n'a changé."); }
    };
    r.onerror = () => message("Lecture du fichier impossible.");
    r.readAsText(fichier);
  }

  /* ------------------------------------------------------------------ */
  /* Rendu commun                                                       */
  /* ------------------------------------------------------------------ */
  function badge(cert, peuple) {
    const c = E.d.certitudes[cert]; if (!c) return "";
    return `<span class="badge-cert cert-${cert}" title="${esc(c.aide)}">${ico(ICO_CERT[cert])}<span>${esc(c.lib)}${cert === "peuple" && peuple ? ` : ${esc(peuple)}` : ""}</span></span>`;
  }
  function citation(s) {
    const fr = s.fr && s.fr.texte ? s.fr.texte : (typeof s.fr === "string" ? s.fr : "");
    const corps = fr ? `<p>${esc(fr)}</p>` : `<p lang="en">${esc(s.en)}</p><p class="cit-note">Pas encore de traduction française de ce passage.</p>`;
    return `<figure class="citation"><blockquote>${corps}</blockquote><figcaption>${lienOeuvre(s)}</figcaption></figure>`;
  }
  function lienOeuvre(s) {
    return `<a href="#/o/${encodeURIComponent(s.oeuvre)}">${ico("book-open")}<span>${esc(s.titre || s.titreEn || s.oeuvre)}</span></a>`;
  }
  function sourcesHtml(sources, { ouvert = false } = {}) {
    if (!sources?.length) return "";
    const cit = sources.filter((s) => s.citer);
    const autres = sources;
    const oeuvres = [...new Map(autres.map((s) => [s.oeuvre, s])).values()];
    return `${cit.map(citation).join("")}
<details class="sources"${ouvert ? " open" : ""}><summary>${ico("scroll-text")}<span>Sources dans les jeux (${oeuvres.length})</span></summary>
<ul>${autres.map((s) => `<li>${lienOeuvre(s)}<span class="src-extrait" lang="en">« ${esc(s.en)} »</span></li>`).join("")}</ul></details>`;
  }
  function blocHtml(b, prefixe = "b-") {
    const paras = b.html;
    return `<section class="bloc" id="${prefixe}${esc(b.id)}" data-bloc="${esc(b.id)}">
<div class="bloc-tete">${b.titre ? `<h2>${esc(b.titre)}</h2>` : ""}${badge(b.certitude, b.peuple)}</div>
${b.reference ? `<p class="bloc-ref">${ico("info")}<span>${esc(b.reference)}</span></p>` : ""}
<div class="bloc-texte">${paras}</div>
${(b.versions || []).map((v) => `<details class="version"><summary>${ico("users")}<span>Autre version : ${esc(v.peuple)}</span></summary><div class="bloc-texte">${v.html}</div>${sourcesHtml(v.sources)}</details>`).join("")}
${sourcesHtml(b.sources)}
</section>`;
  }
  const cible = (id) => (E.chParId.has(id) ? { href: `#/recit/${id}`, titre: E.chParId.get(id).titre, chapitre: true } : E.enParId.has(id) ? { href: `#/entite/${id}`, titre: E.enParId.get(id).nom, e: id } : null);
  function lienVers(id, texte, cls = "") {
    const c = cible(id); if (!c) return "";
    return `<a class="${cls}" href="${c.href}"${c.e ? ` data-e="${esc(c.e)}"` : ""}>${esc(texte || c.titre)}</a>`;
  }

  /* ------------------------------------------------------------------ */
  /* Pages                                                               */
  /* ------------------------------------------------------------------ */
  let observateur = null;
  async function route(chemin) {
    // Même chapitre déjà affiché (retour depuis le tiroir, ou ancre de bloc) : on ne redessine pas.
    const [, r0, r1, r2] = chemin.split("/");
    const affiche = $(".recit[data-chapitre]", vue());
    if (r0 === "recit" && r1 && affiche && affiche.dataset.chapitre === r1 && arretSuivi) {
      if (r2 && T.pile.length === 0) { const b = document.getElementById("b-" + r2); if (b && Math.abs(b.getBoundingClientRect().top) > innerHeight) b.scrollIntoView({ block: "start" }); }
      return;
    }
    fermerTiroir({ sansHistoire: true });
    if (observateur) { observateur.disconnect(); observateur = null; }
    if (arretSuivi) arretSuivi();
    if (!E.pret) { vue().innerHTML = `<div class="recit"><p class="vide">L'encyclopédie n'est pas encore construite.</p></div>`; return; }
    const parts = chemin.split("/").filter(Boolean);
    try {
      if (parts[0] === "recit" && parts[1]) await pageChapitre(parts[1], parts[2]);
      else if (parts[0] === "recit") pageSommaire();
      else if (parts[0] === "entite" && parts[1]) await pageEntite(parts[1]);
      else pageEntites();
    } catch (e) {
      vue().innerHTML = `<div class="recit"><p class="vide">Page introuvable. <a href="#/recit">Retour au récit</a></p></div>`;
    }
    $(".nav a[data-nav='encyclo']")?.setAttribute("aria-current", "page");
  }

  function carteReprise() {
    const d = prog.dernier; const c = d && E.chParId.get(d.chapitre);
    if (!c) return "";
    const bloc = c.blocs.find((b) => b.id === d.bloc);
    return `<a class="reprendre" href="#/recit/${c.id}${bloc ? "/" + bloc.id : ""}">${ico("bookmark")}<span><span class="reprendre-lib">Reprendre où j'étais</span><span class="reprendre-ou">${esc(c.titre)}${bloc?.titre ? ` · ${esc(bloc.titre)}` : ""}</span></span>${ico("arrow-right")}</a>`;
  }

  function pageSommaire() {
    document.title = "Le récit · Bibliothèque de Tamriel";
    const arcs = eres().map((er) => {
      const chs = E.d.chapitres.filter((c) => c.ere === er.id);
      if (!chs.length) return "";
      const ea = etatArc(er.id);
      return `<section class="arc" aria-labelledby="arc-${er.id}">
${window.BTillus ? BTillus("ere-" + er.id, "illus-ere", "(min-width: 64rem) 55vw, 100vw") : ""}
<div class="arc-tete"><h2 id="arc-${er.id}">${esc(er.nom)}</h2><span class="etat etat-${ea}">${ico(ETATS[ea].ico)}<span>${ETATS[ea].lib}</span></span></div>
<ol class="arc-liste">${chs.map((c) => {
        const et = etatDe(c.id);
        return `<li><a href="#/recit/${c.id}"><span class="ch-num">${c.ordre}</span><span class="ch-txt"><span class="ch-titre">${esc(c.titre)}</span><span class="ch-date">${esc(c.date.texte)}</span></span><span class="etat etat-${et}">${ico(ETATS[et].ico)}<span>${ETATS[et].lib}</span></span></a></li>`;
      }).join("")}</ol></section>`;
    }).join("");
    vue().innerHTML = `<div class="sommaire sommaire-recit"><div class="sommaire-gauche">
<h1>L'histoire de Tamriel</h1>
<p class="sommaire-intro">Du commencement du monde à la Quatrième Ère, dans l'ordre. Chaque phrase s'appuie sur les livres des jeux. Les mots soulignés ouvrent une fiche sans quitter la lecture.</p>
${carteReprise()}
${frise("ancre")}
<p class="sommaire-liens"><a href="#/entites">${ico("list-ordered")}<span>Toutes les fiches (personnages, lieux, dieux…)</span></a></p>
</div><div class="sommaire-droite">
${arcs}
<section class="legende" aria-labelledby="legende-titre"><h2 id="legende-titre">Ce que disent les badges</h2>
<ul>${Object.entries(E.d.certitudes).map(([k, c]) => `<li>${badge(k)}<span>${esc(c.aide)}</span></li>`).join("")}</ul></section>
<section class="progression" aria-labelledby="prog-titre"><h2 id="prog-titre">Ma progression</h2>
<p>Elle reste dans ce navigateur. Pour la garder ou la changer d'ordinateur, enregistre-la dans un fichier.</p>
<div class="prog-actions">
<button type="button" class="bouton-fort" id="prog-exporter">${ico("download")}<span>Enregistrer dans un fichier</span></button>
<label class="bouton-trait" id="prog-importer-lib">${ico("upload")}<span>Charger un fichier</span><input type="file" id="prog-importer" accept=".json,application/json" class="visuel-cache"></label>
</div><p class="prog-message" id="prog-message" role="status"></p></section>
</div></div>`;
    const msg = (t) => { $("#prog-message").textContent = t; };
    $("#prog-exporter").addEventListener("click", () => { try { exporter(); msg("Fichier enregistré."); } catch { msg("Enregistrement impossible dans ce navigateur."); } });
    $("#prog-importer").addEventListener("change", (e) => { const f = e.target.files?.[0]; if (f) importer(f, msg); e.target.value = ""; });
    scrollTo(0, 0);
  }

  async function pageChapitre(id, blocId) {
    const leger = E.chParId.get(id);
    if (!leger) throw new Error("chapitre inconnu");
    const c = await chargerChapitre(id);
    document.title = `${c.titre} · Le récit · Bibliothèque de Tamriel`;
    const er = ereDe(c.ere);
    const suivant = c.suivant && E.chParId.get(c.suivant);
    const precedent = E.d.chapitres[leger.k - 1];
    const pistes = (c.pistes || []).slice(0, 3).map((p) => {
      const ci = cible(p.cible); if (!ci) return "";
      return `<a class="piste" href="${ci.href}"${ci.e ? ` data-e="${esc(ci.e)}"` : ""}><span class="piste-type">${esc(E.d.typesPiste[p.type] || p.type)}</span><span class="piste-txt">${esc(p.texte || ci.titre)}</span></a>`;
    }).join("");
    vue().innerHTML = `<article class="recit" data-chapitre="${esc(c.id)}" data-ere="${esc(c.ere)}">${window.BTillus ? BTillus("ch-" + c.id, "illus-ch") : ""}<div class="ch-cote">
<nav class="fil" aria-label="Fil d'Ariane"><a href="#/recit">Le récit</a><span aria-hidden="true">›</span><span>${esc(er.nom)}</span></nav>
<div class="outils-lecture"><button type="button" class="bouton-trait" data-concentration aria-pressed="${document.documentElement.classList.contains("concentration")}">${ico("eye")}<span>Concentration</span></button></div>
<header class="ch-tete"><p class="ch-ere">${esc(c.date.texte)}</p><h1>${esc(c.titre)}</h1>${c.chapeau ? `<p class="chapeau">${esc(c.chapeau)}</p>` : ""}
${c.cassure ? `<p class="bloc-ref">${ico("info")}<span>Ce chapitre traverse une Cassure du Dragon : les dates y sont incertaines.</span></p>` : ""}</header></div><div class="ch-corps">
${c.blocs.map((b) => blocHtml(b)).join("")}
<footer class="ch-fin" id="ch-fin">
${suivant ? `<a class="suite" href="#/recit/${suivant.id}"><span class="suite-lib">Suite</span><span class="suite-titre">${esc(suivant.titre)}</span>${ico("arrow-right")}</a>`
        : `<a class="suite" href="#/recit"><span class="suite-lib">Fin du récit</span><span class="suite-titre">Retour au sommaire</span>${ico("arrow-right")}</a>`}
${pistes ? `<div class="pistes" aria-label="Pour aller plus loin">${pistes}</div>` : ""}
${precedent ? `<p class="ch-prec"><a href="#/recit/${precedent.id}">${ico("arrow-left")}<span>Chapitre précédent : ${esc(precedent.titre)}</span></a></p>` : ""}
</footer></div></article>`;
    marquer(c.id, "encours");
    // Placement : bloc demandé, sinon haut de page
    const paraMemo = prog.dernier?.chapitre === c.id && prog.dernier.bloc === blocId ? prog.dernier.p : null;
    requestAnimationFrame(() => {
      const b = blocId && document.getElementById("b-" + blocId);
      if (b) {
        const p = paraMemo != null ? $$(".bloc-texte > p", b)[paraMemo] : null;
        (p || b).scrollIntoView({ block: "start" });
        (p || b).classList.add("repere"); setTimeout(() => (p || b).classList.remove("repere"), 2200);
      } else scrollTo(0, 0);
      suivreLecture(c);
    });
  }

  // Suivi de lecture : le paragraphe qui passe la ligne de lecture (35 % du haut de l'écran) est noté.
  // La fin du chapitre visible = « Lu ». Rien n'est compté ni affiché pendant la lecture.
  let arretSuivi = null;
  function suivreLecture(c) {
    if (arretSuivi) arretSuivi();
    const paras = $$(".recit .bloc > .bloc-texte > p");
    let dernierNote = "", minuteur = 0, cadre = 0;
    const noter = () => {
      cadre = 0;
      if (vueActuelle !== "vue-recit" || !paras.length || !document.contains(paras[0])) { if (arretSuivi) arretSuivi(); return; }
      const ligne = innerHeight * 0.35;
      let courant = paras[0];
      for (const p of paras) { if (p.getBoundingClientRect().top <= ligne) courant = p; else break; }
      if (!courant) return;
      const bloc = courant.closest(".bloc");
      const k = $$(".bloc-texte > p", bloc).indexOf(courant);
      const cle = bloc.dataset.bloc + ":" + k;
      if (cle === dernierNote) return;
      dernierNote = cle;
      clearTimeout(minuteur);
      minuteur = setTimeout(() => {
        noterPosition(c.id, bloc.dataset.bloc, k);
        if (T.histoire || !tiroir()?.hidden) return; // tiroir ouvert : l'URL ne bouge pas
        try { history.replaceState(history.state, "", `#/recit/${c.id}/${bloc.dataset.bloc}`); } catch { /* file:// strict */ }
      }, 200);
    };
    const auDefilement = () => { if (!cadre) cadre = requestAnimationFrame(noter); };
    addEventListener("scroll", auDefilement, { passive: true });
    const fin = $("#ch-fin");
    // « Lu » quand la fin du chapitre remonte dans la moitié haute de l'écran : le dernier bloc est derrière.
    observateur = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) marquer(c.id, "lu"); }, { rootMargin: "0px 0px -50% 0px" });
    if (fin) observateur.observe(fin);
    arretSuivi = () => { removeEventListener("scroll", auDefilement); clearTimeout(minuteur); if (cadre) cancelAnimationFrame(cadre); arretSuivi = null; };
    noter();
  }

  function blocEntite(e, { complet }) {
    const leger = E.enParId.get(e.id) || e;
    const alias = [...new Set([...(e.alias?.fr || []), ...(e.alias?.en || [])])].filter((a) => a !== e.nom);
    const apparait = (leger.apparait || []).map((a) => { const c = E.chParId.get(a.chapitre); return c ? `<li><a href="#/recit/${c.id}/${a.bloc}">${esc(c.titre)}</a></li>` : ""; }).join("");
    const dejaCites = new Set((leger.apparait || []).map((a) => a.chapitre));
    const voir = (e.voir || []).filter((v) => !dejaCites.has(v)).map((v) => { const l = lienVers(v, null); return l ? `<li>${l}</li>` : ""; }).join("");
    return `<p class="e-type">${ico(ICO_TYPE[e.type] || "info")}<span>${esc(TYPE_SING[e.type] || typeDe(e.type))}</span></p>
<${complet ? "h1" : "h2"} class="e-nom" id="${complet ? "entite-titre" : "tiroir-titre"}">${esc(e.nom)}</${complet ? "h1" : "h2"}>
${e.sousTitre ? `<p class="e-sous">${esc(e.sousTitre)}</p>` : ""}
${alias.length ? `<p class="e-alias">Aussi appelé : ${alias.map(esc).join(", ")}</p>` : ""}
${complet ? `</div><div class="e-corps">` : ""}<div class="e-resume"><p>${e.resume}</p></div>
${e.sources ? sourcesHtml(e.sources, { ouvert: false }) : ""}
${complet && e.blocs?.length ? e.blocs.map((b) => blocHtml(b, "eb-")).join("") : ""}
${apparait ? `<h3 class="e-rub">Dans le récit</h3><ul class="e-liste">${apparait}</ul>` : ""}
${voir ? `<h3 class="e-rub">Voir aussi</h3><ul class="e-liste">${voir}</ul>` : ""}${complet ? "</div>" : ""}`;
  }

  async function pageEntite(id) {
    if (!E.enParId.has(id)) throw new Error("entité inconnue");
    const e = await chargerEntite(id);
    document.title = `${e.nom} · Bibliothèque de Tamriel`;
    vue().innerHTML = `<article class="recit entite-page" aria-labelledby="entite-titre">
<div class="e-cote"><nav class="fil" aria-label="Fil d'Ariane"><a href="#/recit">Le récit</a><span aria-hidden="true">›</span><a href="#/entites">Fiches</a><span aria-hidden="true">›</span><span>${esc(e.nom)}</span></nav>
${blocEntite(e, { complet: true })}</article>`;
    scrollTo(0, 0);
  }

  function pageEntites() {
    document.title = "Fiches · Bibliothèque de Tamriel";
    const groupes = Object.keys(E.d.types).map((t) => {
      const liste = E.d.entites.filter((e) => e.type === t).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
      if (!liste.length) return "";
      return `<section class="arc"><div class="arc-tete"><h2>${ico(ICO_TYPE[t])}<span>${esc(E.d.types[t])}</span></h2></div>
<ul class="fiches-liste">${liste.map((e) => `<li><a href="#/entite/${e.id}" data-e="${e.id}">${esc(e.nom)}</a>${e.sousTitre ? `<span class="fiche-sous">${esc(e.sousTitre)}</span>` : ""}</li>`).join("")}</ul></section>`;
    }).join("");
    vue().innerHTML = `<div class="sommaire sommaire-fiches"><div class="sommaire-gauche"><nav class="fil" aria-label="Fil d'Ariane"><a href="#/recit">Le récit</a><span aria-hidden="true">›</span><span>Fiches</span></nav>
<h1>Toutes les fiches</h1><p class="sommaire-intro">${E.d.entites.length} fiches. Un clic ouvre le résumé à côté ; la fiche complète est en bas du résumé.</p></div><div class="sommaire-droite">${groupes}</div></div>`;
    scrollTo(0, 0);
  }

  /* ------------------------------------------------------------------ */
  /* Tiroir latéral : s'ouvre sur un mot, se referme sur le même mot     */
  /* ------------------------------------------------------------------ */
  const T = { pile: [], origine: null, histoire: false };
  function tiroir() { return $("#tiroir"); }
  const special = (id) => (id.startsWith("@") ? BT.tiroirSpecial?.(id) || null : null);
  const nomPile = (id) => E.enParId.get(id)?.nom || special(id)?.nom || id;
  async function ouvrirTiroir(id, origine, { empiler = true } = {}) {
    const sp = special(id);
    if (!sp && !E.enParId.has(id)) return false;
    const el = tiroir();
    const ouvert = !el.hidden;
    if (!ouvert) {
      T.origine = origine || document.activeElement;
      T.pile = [];
      try { history.pushState({ tiroir: true }, "", location.href); T.histoire = true; } catch { T.histoire = false; }
    }
    if (empiler) { const k = T.pile.indexOf(id); if (k >= 0) T.pile.length = k; T.pile.push(id); }
    dessinerTiroir(sp ? { special: id, ...sp } : E.enParId.get(id));
    el.hidden = false;
    document.documentElement.classList.add("tiroir-ouvert");
    $(".tiroir-corps", el).scrollTop = 0;
    $("#tiroir-fermer").focus({ preventScroll: true });
    if (sp) return true;
    try { const e = await chargerEntite(id); if (T.pile[T.pile.length - 1] === id && !el.hidden) dessinerTiroir(e); } catch { /* le résumé léger suffit */ }
    return true;
  }
  function dessinerTiroir(e) {
    const el = tiroir();
    const fil = T.pile.slice(-4).map((pid, k, arr) => {
      const n = nomPile(pid);
      return k === arr.length - 1 ? `<span aria-current="true">${esc(n)}</span>` : `<button type="button" class="fil-bouton" data-pile="${esc(pid)}">${esc(n)}</button><span aria-hidden="true">›</span>`;
    }).join("");
    $(".tiroir-fil", el).innerHTML = fil;
    if (e.special) { $(".tiroir-corps", el).innerHTML = e.html; return; }
    $(".tiroir-corps", el).innerHTML = `${blocEntite(e, { complet: false })}
${BT.extraTiroir?.(e.id) || ""}
<p class="tiroir-pied"><a class="bouton-trait" href="#/entite/${esc(e.id)}">${ico("book-text")}<span>Fiche complète</span></a></p>`;
  }
  function fermerTiroir({ sansHistoire = false } = {}) {
    const el = tiroir();
    if (!el || el.hidden) return;
    el.hidden = true;
    document.documentElement.classList.remove("tiroir-ouvert");
    const o = T.origine; T.origine = null; T.pile = [];
    if (T.histoire && !sansHistoire) { T.histoire = false; try { history.back(); } catch { /* rien */ } }
    T.histoire = false;
    if (o && document.contains(o)) {
      o.focus({ preventScroll: true });
      const r = o.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) o.scrollIntoView({ block: "center" });
      o.classList.add("repere"); setTimeout(() => o.classList.remove("repere"), 1600);
    }
  }
  BT.ouvrirTiroir = ouvrirTiroir;
  BT.fermerTiroir = fermerTiroir;
  BT.tiroirOuvert = () => !!tiroir() && !tiroir().hidden;
  addEventListener("popstate", () => {
    const el = tiroir();
    if (el && !el.hidden) { T.histoire = false; fermerTiroir({ sansHistoire: true }); }
  });

  /* ------------------------------------------------------------------ */
  /* Confort de lecture                                                  */
  /* ------------------------------------------------------------------ */
  const CLE_CONFORT = "bt-confort";
  const TAILLES = [0.9, 1, 1.12, 1.25, 1.4, 1.6];
  const POLICES = { serif: "Sérif", sans: "Sans sérif", lisible: "Très lisible" };
  function lireConfort() {
    try { const c = JSON.parse(stocke.lire(CLE_CONFORT, "{}")); return c && typeof c === "object" ? c : {}; } catch { return {}; }
  }
  // la concentration ne survit pas à la visite : rouvrir le site montre toujours les menus
  let confort = { taille: 1, espace: "normal", police: "serif", ...lireConfort(), concentration: false };
  function appliquerConfort() {
    const h = document.documentElement;
    confort.taille = Math.max(0, Math.min(TAILLES.length - 1, Number(confort.taille) || 0));
    h.style.setProperty("--e-echelle", TAILLES[confort.taille]);
    h.dataset.espace = confort.espace === "aere" ? "aere" : "normal";
    h.dataset.police = POLICES[confort.police] ? confort.police : "serif";
    h.classList.toggle("concentration", !!confort.concentration);
    for (const b of $$("[data-concentration]")) b.setAttribute("aria-pressed", String(!!confort.concentration));
    const pan = $("#confort"); if (!pan) return;
    $("#confort-taille").textContent = Math.round(TAILLES[confort.taille] * 100) + " %";
    for (const b of $$("[data-espace]", pan)) b.setAttribute("aria-pressed", String(b.dataset.espace === h.dataset.espace));
    for (const b of $$("[data-police]", pan)) b.setAttribute("aria-pressed", String(b.dataset.police === h.dataset.police));
    const th = h.getAttribute("data-theme") || "auto";
    for (const b of $$("[data-theme-choix]", pan)) b.setAttribute("aria-pressed", String(b.dataset.themeChoix === th));
  }
  const sauverConfort = () => { stocke.ecrire(CLE_CONFORT, JSON.stringify(confort)); appliquerConfort(); };
  function basculerConcentration() { confort.concentration = !confort.concentration; sauverConfort(); }
  function brancherConfort() {
    const btn = $("#confort-bouton"), pan = $("#confort");
    if (!btn || !pan) return;
    const fermer = () => { pan.hidden = true; btn.setAttribute("aria-expanded", "false"); };
    btn.addEventListener("click", () => { const o = pan.hidden; pan.hidden = !o; btn.setAttribute("aria-expanded", String(o)); if (o) $("button", pan)?.focus(); });
    pan.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "confort-moins") confort.taille--;
      else if (b.id === "confort-plus") confort.taille++;
      else if (b.dataset.espace) confort.espace = b.dataset.espace;
      else if (b.dataset.police) confort.police = b.dataset.police;
      else if (b.dataset.themeChoix) {
        const t = b.dataset.themeChoix;
        if (t === "auto") { document.documentElement.removeAttribute("data-theme"); stocke.ecrire("bt-theme", "auto"); }
        else { document.documentElement.setAttribute("data-theme", t); stocke.ecrire("bt-theme", t); }
      } else if (b.id === "confort-concentration") return; // basculé par le gestionnaire commun [data-concentration]
      else if (b.id === "confort-fermer") { fermer(); btn.focus(); return; }
      else if (b.id === "confort-defaut") confort = { taille: 1, espace: "normal", police: "serif", concentration: false };
      sauverConfort();
    });
    document.addEventListener("click", (e) => { if (!pan.hidden && !pan.contains(e.target) && !btn.contains(e.target)) fermer(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pan.hidden) { fermer(); btn.focus(); } });
    appliquerConfort();
  }

  /* ------------------------------------------------------------------ */
  /* Recherche bilingue : fiches et chapitres avant les textes          */
  /* ------------------------------------------------------------------ */
  function chercher(q) {
    const n = normaliser(q.trim()).replace(/\s+/g, " ");
    if (n.length < 2) return { entites: [], chapitres: [] };
    const score = (cles) => {
      let s = 0;
      for (const c of cles) {
        if (c === n) s = Math.max(s, 4);
        else if (c.startsWith(n)) s = Math.max(s, 3);
        else if (c.split(/[\s'-]+/).some((m) => m.startsWith(n))) s = Math.max(s, 2);
        else if (n.length >= 3 && c.includes(n)) s = Math.max(s, 1);
      }
      return s;
    };
    const entites = E.d.entites.map((e) => ({ e, s: score(e.cleNorm) })).filter((x) => x.s).sort((a, b) => b.s - a.s || a.e.nom.localeCompare(b.e.nom, "fr")).slice(0, 6).map((x) => x.e);
    const chapitres = E.d.chapitres.map((c) => ({ c, s: score([normaliser(c.titre)]) || (n.length >= 3 && normaliser(c.chapeau || "").includes(n) ? 1 : 0) })).filter((x) => x.s).sort((a, b) => b.s - a.s || a.c.ordre - b.c.ordre).slice(0, 3).map((x) => x.c);
    return { entites, chapitres };
  }
  BT.chercherEncyclo = chercher;
  function majRechercheEncyclo() {
    const boite = $("#encyclo-trouve"), q = $("#q");
    if (!boite || !q || !E.pret) return;
    const { entites, chapitres } = chercher(q.value);
    if (!entites.length && !chapitres.length) { boite.hidden = true; boite.innerHTML = ""; return; }
    boite.innerHTML = `<p class="trouve-titre">${ico("book-text")}<span>Dans l'encyclopédie</span></p><ul>
${entites.map((e) => `<li><a href="#/entite/${e.id}"><span class="trouve-nom">${esc(e.nom)}</span><span class="trouve-type">${esc(TYPE_SING[e.type] || e.type)}</span></a></li>`).join("")}
${chapitres.map((c) => `<li><a href="#/recit/${c.id}"><span class="trouve-nom">${esc(c.titre)}</span><span class="trouve-type">Chapitre ${c.ordre}</span></a></li>`).join("")}</ul>`;
    boite.hidden = false;
  }

  /* ------------------------------------------------------------------ */
  /* Accueil « cockpit » : frise des ères, récit, fiches, puis les œuvres */
  /* ------------------------------------------------------------------ */
  let ereChoisie = null, typeChoisi = "personnage";
  function frise(mode) {
    return `<nav class="frise" aria-label="Les six ères">${eres().map((er) => {
      const n = E.d.chapitres.filter((c) => c.ere === er.id).length, ea = etatArc(er.id);
      const attr = mode === "choix" ? `data-ere-choix="${er.id}" aria-pressed="${er.id === ereChoisie}"` : `data-ere-ancre="${er.id}"`;
      return `<button type="button" class="ere-onglet" data-ere="${er.id}" ${attr}><span class="ere-sigle">${esc(er.court)}</span><span class="ere-nom">${esc(er.nom)}</span><span class="ere-meta"><span class="ere-n">${n} chapitre${n > 1 ? "s" : ""}</span><span class="ere-etat">${ETATS[ea].lib}</span></span></button>`;
    }).join("")}</nav>`;
  }
  function majCockpit() {
    const z = $("#cockpit"); if (!z || !E.pret) return;
    const q = $("#q")?.value.trim();
    const cacher = vueActuelle && vueActuelle !== "vue-catalogue" || !!q || location.hash.includes("?");
    z.hidden = cacher;
    const hero = $("#accueil-hero"); if (hero) hero.hidden = cacher;
    if (cacher) return;
    if (!ereChoisie) ereChoisie = (prog.dernier && E.chParId.get(prog.dernier.chapitre)?.ere) || eres()[0].id;
    const er = ereDe(ereChoisie);
    const chs = E.d.chapitres.filter((c) => c.ere === ereChoisie);
    const types = Object.keys(E.d.types).filter((t) => E.d.entites.some((e) => e.type === t));
    const tousType = E.d.entites.filter((e) => e.type === typeChoisi).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    const MAX_FICHES = 12; // l'accueil reste court : les œuvres doivent rester visibles
    const fiches = tousType.slice(0, MAX_FICHES);
    const nOeuvres = BT.donnees?.n;
    z.innerHTML = `${frise("choix")}
<div class="portes">
<section class="porte porte-recit" data-ere="${ereChoisie}" aria-labelledby="porte-recit">
  <div class="porte-tete"><h2 id="porte-recit">${ico("scroll-text")}<span>Le récit · ${esc(er.nom)}</span></h2><a class="porte-lien" href="#/recit">Tout le récit</a></div>
  <ol class="porte-chapitres">${chs.map((c) => { const et = etatDe(c.id); return `<li><a href="#/recit/${c.id}"><span class="ch-num">${c.ordre}</span><span class="ch-txt"><span class="ch-titre">${esc(c.titre)}</span><span class="ch-date">${esc(c.date.texte)}</span></span><span class="etat etat-${et}">${ico(ETATS[et].ico)}<span>${ETATS[et].lib}</span></span></a></li>`; }).join("")}</ol>
</section>
<section class="porte porte-fiches" aria-labelledby="porte-fiches">
  <div class="porte-tete"><h2 id="porte-fiches">${ico("book-text")}<span>Les fiches</span></h2><a class="porte-lien" href="#/entites">Les ${E.d.entites.length} fiches</a></div>
  <div class="types" role="group" aria-label="Type de fiche">${types.map((t) => `<button type="button" class="type-choix" data-type-choix="${t}" aria-pressed="${t === typeChoisi}">${ico(ICO_TYPE[t])}<span>${esc(E.d.types[t])}</span></button>`).join("")}</div>
  <ul class="porte-fiches-liste">${fiches.map((e) => `<li><a href="#/entite/${e.id}" data-e="${e.id}"${e.sousTitre ? ` title="${esc(e.sousTitre)}"` : ""}><span class="fiche-nom">${esc(e.nom)}</span></a></li>`).join("")}</ul>
  ${tousType.length > MAX_FICHES ? `<p class="porte-plus"><a href="#/entites">${ico("arrow-right")}<span>Les ${tousType.length} fiches « ${esc(E.d.types[typeChoisi])} »</span></a></p>` : ""}
</section>
</div>
<h2 class="porte-oeuvres">${ico("library")}<span>Les œuvres</span>${nOeuvres ? `<span class="porte-n">${new Intl.NumberFormat("fr-FR").format(nOeuvres)} textes des jeux</span>` : ""}</h2>`;
  }

  // Grain de parchemin ou de pierre : une tuile 128 × 128 calculée une seule fois, opacité ≈ 0,04.
  function grain() {
    try {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const x = c.getContext("2d"), im = x.createImageData(128, 128);
      for (let i = 0; i < im.data.length; i += 4) { const v = (Math.random() * 255) | 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 10; }
      x.putImageData(im, 0, 0);
      document.documentElement.style.setProperty("--grain", `url(${c.toDataURL()})`);
    } catch { /* pas de canvas : fond uni */ }
  }

  /* ------------------------------------------------------------------ */
  /* Accueil : « Reprendre où j'étais »                                  */
  /* ------------------------------------------------------------------ */
  function majAccueil() {
    const zone = $("#accueil-reprise"); if (!zone || !E.pret) return;
    const html = carteReprise();
    const lire = html || `<a class="reprendre decouvrir" href="#/recit">${ico("scroll-text")}<span><span class="reprendre-lib">Lire l'histoire de Tamriel</span><span class="reprendre-ou">Du commencement à Bordeciel, en ${E.d.chapitres.length} chapitres</span></span>${ico("arrow-right")}</a>`;
    zone.innerHTML = `<div class="accueil-duo">${lire}<a class="porte-atlas" href="#/carte" aria-label="Atlas de Tamriel : explorer la carte">
<div class="mini-carte" data-mini-carte aria-hidden="true"></div>
<span class="porte-atlas-texte"><span class="porte-atlas-titre">${ico("map")}<span>Atlas de Tamriel</span></span><span class="porte-atlas-sous">Provinces, villes, continents</span></span></a></div>`;
    zone.hidden = false;
    document.dispatchEvent(new Event("bt-accueil"));
  }

  /* ------------------------------------------------------------------ */
  /* Branchements                                                        */
  /* ------------------------------------------------------------------ */
  function brancher() {
    brancherConfort();
    document.addEventListener("click", (e) => {
      const a = e.target.closest("a[data-e]");
      if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        const dansTiroir = !!a.closest("#tiroir");
        ouvrirTiroir(a.dataset.e, dansTiroir ? T.origine : a);
        return;
      }
      if (e.target.closest("#tiroir-fermer")) { fermerTiroir(); return; }
      const f = e.target.closest(".fil-bouton[data-pile]");
      if (f) { ouvrirTiroir(f.dataset.pile, null); return; }
      if (e.target.closest("[data-concentration]")) { basculerConcentration(); return; }
      const t = tiroir();
      if (t && !t.hidden && !t.contains(e.target) && !e.target.closest("#confort, #confort-bouton, .atlas")) fermerTiroir({ sansHistoire: !!e.target.closest("a[href]") });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && tiroir() && !tiroir().hidden) { e.preventDefault(); fermerTiroir(); }
    });
    // Liens du tiroir vers une autre page : on ferme sans revenir en arrière dans l'historique.
    tiroir()?.addEventListener("click", (e) => { const a = e.target.closest("a[href]:not([data-e])"); if (a) { T.histoire = false; } });
    $("#concentration-sortir")?.addEventListener("click", basculerConcentration);
    document.addEventListener("click", (e) => {
      const ec = e.target.closest("[data-ere-choix]");
      if (ec) { ereChoisie = ec.dataset.ereChoix; majCockpit(); $(`[data-ere-choix="${ereChoisie}"]`)?.focus(); return; }
      const tc = e.target.closest("[data-type-choix]");
      if (tc) { typeChoisi = tc.dataset.typeChoix; majCockpit(); $(`[data-type-choix="${typeChoisi}"]`)?.focus(); return; }
      const an = e.target.closest("[data-ere-ancre]");
      if (an) document.getElementById("arc-" + an.dataset.ereAncre)?.scrollIntoView({ block: "start" });
      if (e.target.closest("#facettes, #actifs, [data-tout-effacer]")) setTimeout(majCockpit, 0);
    });
    $("#facettes")?.addEventListener("change", () => setTimeout(majCockpit, 0));
    $("#q")?.addEventListener("input", majCockpit);
    grain();
    $("#q")?.addEventListener("input", majRechercheEncyclo);
    addEventListener("hashchange", () => { if (arretSuivi && !/^#\/recit\//.test(location.hash)) arretSuivi(); T.histoire = false; fermerTiroir({ sansHistoire: true }); setTimeout(() => { majRechercheEncyclo(); majAccueil(); majCockpit(); }, 0); });
    majAccueil();
    setTimeout(majCockpit, 0);
    addEventListener("bt-pret", majCockpit);
    setTimeout(majRechercheEncyclo, 0);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", brancher, { once: true });
  else brancher();
})();
