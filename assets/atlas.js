/* Bibliothèque de Tamriel — Atlas : carte interactive de Tamriel et des continents de Nirn.
   Fond : la carte du monde de The Elder Scrolls Online (image locale assets/carte/fond-tamriel.webp, mer
   passée en bleu nuit). Provinces, villes et écussons en SVG par-dessus, calés sur cette carte par
   outils/carte/officielle.py. Aucune requête réseau : compatible file://.
   Chargé après app.js et encyclo.js, dont il reprend les outils ($, $$, esc, ico, charger, afficherVue, BT.enc).
   Données : data/atlas.js (contours + régions + villes + citations vérifiées + écussons), chargé à la demande.
   Routes (hash) :
     #/carte                     Tamriel entier
     #/carte/<région>            une province, une île ou un continent (zoom + tiroir)
     #/carte/<région>/<ville>    une ville ou un lieu */
"use strict";
(() => {
  const A = {
    d: null, promesse: null, parId: new Map(), villeParId: new Map(),
    vb: [0, 0, 2048, 2048], anim: 0, region: null, ville: null, survol: null,
    racine: null, svg: null, boite: null, bulle: null, mini: null, n: new Map(), TOUT: null,
  };
  const FOND = "assets/carte/fond-tamriel.webp";
  BT.atlas = (d) => {
    A.d = d;
    const [x, y, w, h] = d.geo.vue;
    A.TOUT = { x, y, width: w, height: h };
    for (const r of [...d.regions, ...d.continents]) A.parId.set(r.id, r);
    for (const c of d.continents) [c.x, c.y] = d.geo.continents[c.id] || [c.x, c.y];
    for (const r of d.regions) for (const v of r.villes) {
      [v.x, v.y] = d.geo.villes[v.id] || [v.x, v.y];
      A.villeParId.set(v.id, { ...v, region: r.id });
    }
  };
  const charge = () => (A.promesse ||= charger("data/atlas.js").then(() => A.d));
  const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const enc = () => BT.enc;
  const NATURE = { province: "Province", ile: "Île", continent: "Continent" };
  const blason = (id, cls = "") => A.d.blasons[id] ? `<svg class="${cls}" viewBox="0 0 512 512" aria-hidden="true" focusable="false"><path d="${A.d.blasons[id]}"/></svg>` : "";

  /* ------------------------------------------------------------------ */
  /* Dessin de la carte                                                  */
  /* ------------------------------------------------------------------ */
  // Médaillon (écusson + nom) : dessiné à taille d'écran fixe (--u), comme les villes.
  function medaillon(id, nom, petit) {
    return `<g class="at-m"><circle class="md-halo" r="30"/><circle class="md-fond" r="23"/><circle class="md-anneau" r="19.5"/>
<use href="#bl-${id}" x="-12.5" y="-12.5" width="25" height="25" class="md-icone"/>
<text class="md-nom${petit ? " petit" : ""}" y="${petit ? 39 : 41}" text-anchor="middle">${esc(nom)}</text></g>`;
  }
  function marqueVille(v, r) {
    if (v.rang >= 5) return "";
    const ancre = A.d.geo.ancres?.[v.id] || v.ancre || "d";
    const tx = ancre === "g" ? -11 : ancre === "h" || ancre === "b" ? 0 : 11, ty = ancre === "h" ? -12 : ancre === "b" ? 22 : 4;
    const anc = ancre === "g" ? "end" : ancre === "h" || ancre === "b" ? "middle" : "start";
    const marque = v.rang === 4 ? `<circle class="vl-fond" r="5.5"/><path class="vl-lieu" d="M0-3.2L3.2 0L0 3.2L-3.2 0Z"/>`
      : v.rang === 1 ? `<circle class="vl-fond" r="8"/><path class="vl-etoile" d="M0-6L1.5-1.5L6 0L1.5 1.5L0 6L-1.5 1.5L-6 0L-1.5-1.5Z"/>`
      : `<circle class="vl-fond" r="${v.rang === 2 ? 6 : 4.8}"/><circle class="vl-point" r="${v.rang === 2 ? 2.4 : 1.8}"/>`;
    return `<g class="at-ville rang-${v.rang}" data-ville="${v.id}" transform="translate(${v.x} ${v.y})" role="button" tabindex="-1" aria-label="${esc(v.nom)}${v.rang === 4 ? ", lieu" : ", ville"} de ${esc(r.nom)}">
<g class="at-m"><circle class="at-cible" r="13"/>${marque}<text x="${tx}" y="${ty}" text-anchor="${anc}">${esc(v.nom)}</text></g></g>`;
  }
  const vb0 = () => [A.TOUT.x, A.TOUT.y, A.TOUT.width, A.TOUT.height];
  function svgCarte({ mini = false } = {}) {
    const g = A.d.geo;
    const regions = A.d.regions.map((r) => `<g class="at-region" data-region="${r.id}" style="--teinte:${r.teinte}"${mini ? "" : ` role="button" tabindex="0" aria-label="${esc(r.nom)} : ${esc(NATURE[r.nature] || "Région").toLowerCase()}, ${esc(r.peuple)}"`}><path d="${g.regions[r.id] || ""}"/></g>`).join("");
    const image = `<image class="at-fond" href="${FOND}" x="0" y="0" width="2048" height="2048" preserveAspectRatio="none"/>`;
    if (mini) {
      return `<svg class="at-svg at-mini" viewBox="${vb0().join(" ")}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
<rect class="at-mer" x="-1000" y="-1000" width="4048" height="4048"/>${image}<g class="at-regions">${regions}</g></svg>`;
    }
    const symboles = Object.entries(A.d.blasons).map(([id, d]) => `<symbol id="bl-${id}" viewBox="0 0 512 512"><path d="${d}"/></symbol>`).join("");
    const medaillons = A.d.regions.map((r) => {
      const [x, y] = g.etiquettes[r.id];
      return `<g class="at-blason" data-region="${r.id}" transform="translate(${x} ${y})" aria-hidden="true">${medaillon(r.id, r.nom, r.nature === "ile")}</g>`;
    }).join("");
    const mers = A.d.mers.map((m, k) => {
      const [x, y] = g.mers[k] || [m.x, m.y];
      return `<text class="at-mer-nom" x="${x}" y="${y}" text-anchor="middle" style="font-size:${(26 * (m.taille || 1)).toFixed(1)}px"${m.angle ? ` transform="rotate(${m.angle} ${x} ${y})"` : ""}>${esc(m.nom)}</text>`;
    }).join("");
    const villes = A.d.regions.map((r) => `<g class="at-villes-region" data-region="${r.id}">${r.villes.map((v) => marqueVille(v, r)).join("")}</g>`).join("");
    const FLECHE = { nord: "M0-34L6-27H-6Z", sud: "M0 34L6 27H-6Z", est: "M34 0L27 6V-6Z", ouest: "M-34 0L-27 6V-6Z" };
    const continents = A.d.continents.map((c) => `<g class="at-continent" data-region="${c.id}" transform="translate(${c.x} ${c.y})" role="button" tabindex="0" aria-label="${esc(c.nom)} : continent au-delà des mers, ${esc(c.peuple)}">
<g class="at-m"><circle class="at-cible" r="34"/><path class="md-fleche" d="${FLECHE[c.direction] || FLECHE.nord}"/><circle class="md-fond" r="19"/><circle class="md-anneau" r="16"/>
<use href="#bl-${c.id}" x="-10" y="-10" width="20" height="20" class="md-icone"/><text class="md-nom petit" y="35" text-anchor="middle">${esc(c.nom)}</text></g></g>`).join("");
    return `<svg class="at-svg" viewBox="${vb0().join(" ")}" preserveAspectRatio="xMidYMid meet" role="group" aria-labelledby="atlas-titre" focusable="false">
<defs>${symboles}</defs>
<rect class="at-mer" x="-2000" y="-2000" width="6048" height="6048"/>
${image}
<g class="at-regions">${regions}</g>
<path class="at-contour" d="" pathLength="1" aria-hidden="true"/>
<g class="at-noms" aria-hidden="true">${mers}</g>
<g class="at-blasons">${medaillons}</g>
<g class="at-villes">${villes}</g>
<g class="at-continents">${continents}</g>
</svg>`;
  }

  /* ------------------------------------------------------------------ */
  /* Vue                                                                 */
  /* ------------------------------------------------------------------ */
  function page() {
    const v = $("#vue-atlas");
    const regionsListe = (filtre) => A.d.regions.filter(filtre).map((r) => `<li><button type="button" class="atlas-puce" data-region-choix="${r.id}" style="--teinte:${r.teinte}">${blason(r.id, "puce-blason")}<span>${esc(r.nom)}</span><span class="puce-peuple">${esc(r.peuple)}</span></button></li>`).join("");
    v.innerHTML = `<div class="atlas" data-entree="1">
<div class="atlas-carte">
  ${svgCarte()}
  <div class="atlas-tete">
    <h1 id="atlas-titre">Atlas de Tamriel</h1>
    <p class="atlas-fil" aria-live="polite"></p>
  </div>
  <div class="atlas-outils" role="toolbar" aria-label="Commandes de la carte" aria-orientation="vertical">
    <button type="button" class="atlas-rail" data-at="tamriel" title="Tamriel entier" aria-label="Tamriel entier">${ico("map")}</button>
    <button type="button" class="atlas-rail" data-at="plus" title="Zoomer" aria-label="Zoomer">${ico("plus")}</button>
    <button type="button" class="atlas-rail" data-at="moins" title="Dézoomer" aria-label="Dézoomer">${ico("minus")}</button>
  </div>
  <div class="atlas-bulle" role="tooltip" hidden></div>
  <p class="atlas-note">Fond : carte du monde de <i>The Elder Scrolls Online</i>. Villes placées d'après la carte de <i>The Elder Scrolls Anthology</i> : positions approchées.</p>
  <p class="atlas-tourner" aria-hidden="true">${ico("rotate-ccw")}<span>Tournez l'appareil pour une vue plus large</span></p>
  <div class="atlas-intro" hidden>
    <div class="intro-boite">
      <p class="intro-sur">Explorez et découvrez</p>
      <p class="intro-titre">Tamriel</p>
      <span class="intro-filet" aria-hidden="true"></span>
      <p class="intro-texte">Onze provinces et îles, cinq continents au-delà des mers. Choisissez une terre pour lire son histoire.</p>
      <button type="button" class="intro-bouton" data-at="entrer">Commencer à explorer</button>
    </div>
  </div>
</div>
<p class="atlas-masquee">La carte est masquée en mode concentration. Les régions restent accessibles ci-dessous.</p>
<nav class="atlas-index" aria-label="Régions de la carte">
  <div><h2>Provinces</h2><ul>${regionsListe((r) => r.nature === "province")}</ul></div>
  <div><h2>Îles</h2><ul>${regionsListe((r) => r.nature === "ile")}</ul></div>
  <div><h2>Au-delà des mers</h2><ul>${A.d.continents.map((c) => `<li><button type="button" class="atlas-puce" data-region-choix="${c.id}">${blason(c.id, "puce-blason")}<span>${esc(c.nom)}</span><span class="puce-peuple">${esc(c.peuple)}</span></button></li>`).join("")}</ul></div>
</nav>
<p class="atlas-credits">Écussons : icônes de <a href="https://game-icons.net" rel="noopener">game-icons.net</a> (Lorc, Delapouite), licence CC BY 3.0 ; symboles choisis pour ce site, pas des blasons officiels. Cartes © ZeniMax Media / Bethesda Softworks, via UESP.</p>
</div>`;
    A.racine = $(".atlas", v); A.svg = $(".at-svg", v); A.boite = $(".atlas-carte", v); A.bulle = $(".atlas-bulle", v);
    const ent = $(".entete-site");
    if (ent) document.documentElement.style.setProperty("--h-entete", ent.offsetHeight + "px");
    brancherCarte();
    if (!reduit()) setTimeout(() => A.racine && delete A.racine.dataset.entree, 2600); else delete A.racine.dataset.entree;
  }
  // Écran d'accueil de la carte (une fois par session, seulement sur #/carte)
  function intro(montrer) {
    const el = $(".atlas-intro", A.racine); if (!el) return;
    el.hidden = !montrer;
    A.racine.classList.toggle("en-intro", montrer);
    if (montrer) setTimeout(() => $(".intro-bouton", el)?.focus({ preventScroll: true }), 50);
  }
  function entrer(clavier = false) {
    try { sessionStorage.setItem("bt-atlas-intro", "1"); } catch { /* stockage refusé */ }
    intro(false);
    A.racine.dataset.entree = "1";
    if (!reduit()) setTimeout(() => A.racine && delete A.racine.dataset.entree, 2600); else delete A.racine.dataset.entree;
    if (clavier) $(".at-region", A.svg)?.focus({ preventScroll: true });
  }
  const introVue = () => { try { return sessionStorage.getItem("bt-atlas-intro") === "1"; } catch { return true; } };

  /* ------------------------------------------------------------------ */
  /* Cadrage, zoom et déplacement                                        */
  /* ------------------------------------------------------------------ */
  function appliquer(vb) {
    A.vb = vb;
    A.svg.setAttribute("viewBox", vb.map((n) => n.toFixed(2)).join(" "));
    const w = A.svg.clientWidth || 1, h = A.svg.clientHeight || 1;
    const u = Math.max(vb[2] / w, vb[3] / h);
    A.svg.style.setProperty("--u", u.toFixed(4));
    A.racine.classList.toggle("zoom-proche", vb[2] < 1100);
  }
  // Largeur de carte visible : le tiroir ouvert en cache la droite sur grand écran.
  function zone() {
    const r = A.boite.getBoundingClientRect();
    let uw = r.width;
    const t = $("#tiroir");
    if (t && !t.hidden && innerWidth >= 900) { const gauche = innerWidth - t.offsetWidth; if (gauche > r.left + 280 && gauche < r.right) uw = gauche - r.left; }
    return { w: r.width || 1, h: r.height || 1, uw };
  }
  // Tamriel entier : marge plus large en portrait, pour que les écussons des bords (Yokuda, Akavir, Archipel) restent entiers
  const margeTout = () => { const { h, uw } = zone(); return uw < 520 ? 0.2 : h > uw ? 0.13 : 0.05; };
  function cadre(b, marge = 0.1, remplir = 1) {
    const { w, h, uw } = zone();
    const bw = b.width * (1 + 2 * marge), bh = b.height * (1 + 2 * marge);
    // remplir > 1 : sur un écran en portrait, on rapproche un peu au lieu de laisser du vide en haut et en bas
    const s = Math.min(uw / bw, h / bh) * Math.max(1, Math.min(remplir, (h / bh) / (uw / bw)));
    const vw = w / s, vh = h / s;
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    return [cx - (uw / 2) / s, cy - vh / 2, vw, vh];
  }
  function aller(vb, duree = 900) {
    cancelAnimationFrame(A.anim);
    A.racine.classList.add("en-vol");
    const fin = () => { A.racine.classList.remove("en-vol"); };
    if (reduit() || !duree) { appliquer(vb); fin(); return Promise.resolve(); }
    const de = [...A.vb], t0 = performance.now();
    const c0 = [de[0] + de[2] / 2, de[1] + de[3] / 2], c1 = [vb[0] + vb[2] / 2, vb[1] + vb[3] / 2];
    const l0 = Math.log(de[2]), l1 = Math.log(vb[2]), ratio = vb[3] / vb[2];
    return new Promise((ok) => {
      const pas = (t) => {
        const k = Math.min(1, (t - t0) / duree), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const lw = Math.exp(l0 + (l1 - l0) * e), lh = lw * ratio;
        const cx = c0[0] + (c1[0] - c0[0]) * e, cy = c0[1] + (c1[1] - c0[1]) * e;
        appliquer([cx - lw / 2, cy - lh / 2, lw, lh]);
        if (k < 1) A.anim = requestAnimationFrame(pas); else { appliquer(vb); fin(); ok(); }
      };
      A.anim = requestAnimationFrame(pas);
    });
  }
  function borner(vb) {
    // 560 unités = 1120 px du fond 4096 : jamais plus de ×1,3 d'agrandissement sur un écran de 1440 px
    const w = Math.min(Math.max(vb[2], 560), 3400), h = w * (vb[3] / vb[2]);
    const cx = Math.min(Math.max(vb[0] + vb[2] / 2, 0), 2048), cy = Math.min(Math.max(vb[1] + vb[3] / 2, 100), 1900);
    return [cx - w / 2, cy - h / 2, w, h];
  }
  function zoomer(f, px, py) {
    const r = A.svg.getBoundingClientRect(), [x, y, w, h] = A.vb, u = Math.max(w / r.width, h / r.height);
    // point sous le curseur, en unités de carte (le cadrage « meet » centre le contenu)
    const ox = (r.width - w / u) / 2, oy = (r.height - h / u) / 2;
    const mx = x + ((px ?? r.left + r.width / 2) - r.left - ox) * u, my = y + ((py ?? r.top + r.height / 2) - r.top - oy) * u;
    return borner([mx - (mx - x) * f, my - (my - y) * f, w * f, h * f]);
  }
  const boiteRegion = (id) => {
    const el = $(`.at-region[data-region="${id}"] path`, A.svg) || $(`.at-continent[data-region="${id}"]`, A.svg);
    try { return el.getBBox(); } catch { return A.TOUT; }
  };

  /* ------------------------------------------------------------------ */
  /* Choix d'une région, d'une ville                                     */
  /* ------------------------------------------------------------------ */
  const parentDe = (r) => (r?.parent ? A.parId.get(r.parent) : null);
  function majFil() {
    const r = A.parId.get(A.region), p = parentDe(r), v = A.ville && A.villeParId.get(A.ville);
    const morceaux = [`<button type="button" class="fil-bouton" data-at="tamriel">Tamriel</button>`];
    if (p) morceaux.push(`<button type="button" class="fil-bouton" data-region-choix="${p.id}">${esc(p.nom)}</button>`);
    if (r) morceaux.push(v ? `<button type="button" class="fil-bouton" data-region-choix="${r.id}">${esc(r.nom)}</button>` : `<span aria-current="true">${esc(r.nom)}</span>`);
    if (v) morceaux.push(`<span aria-current="true">${esc(v.nom)}</span>`);
    $(".atlas-fil", A.racine).innerHTML = morceaux.join(`<span aria-hidden="true">›</span>`);
    document.title = `${v ? v.nom + " · " : ""}${r ? r.nom + " · " : ""}Atlas · Bibliothèque de Tamriel`;
  }
  function majUrl() {
    const h = `#/carte${A.region ? "/" + A.region : ""}${A.ville ? "/" + A.ville : ""}`;
    if (location.hash !== h) try { history.replaceState(history.state, "", h); } catch { /* file:// strict */ }
  }
  function marquerChoix() {
    const r = A.parId.get(A.region), p = parentDe(r);
    const famille = new Set([A.region, p?.id, ...A.d.regions.filter((x) => x.parent && x.parent === A.region).map((x) => x.id)].filter(Boolean));
    A.racine.toggleAttribute("data-choix", !!A.region);
    for (const el of $$(".at-region, .at-continent, .at-blason", A.svg)) {
      el.classList.toggle("choisie", el.dataset.region === A.region);
      el.classList.toggle("famille", famille.has(el.dataset.region));
    }
    const contour = $(".at-contour", A.svg), forme = $(`.at-region[data-region="${A.region}"] path`, A.svg);
    contour.setAttribute("d", forme ? forme.getAttribute("d") : "");
    contour.classList.remove("trace"); void contour.getBBox?.(); if (forme) contour.classList.add("trace");
    for (const g of $$(".at-villes-region", A.svg)) {
      const on = r && r.nature !== "continent" && famille.has(g.dataset.region);
      g.classList.toggle("visible", !!on);
      g.classList.toggle("secondaire", !!on && g.dataset.region !== A.region);
      $$(".at-ville", g).forEach((el, k) => { el.setAttribute("tabindex", on ? "0" : "-1"); el.style.setProperty("--k", k); });
    }
    for (const el of $$(".at-ville", A.svg)) el.classList.toggle("active", el.dataset.ville === A.ville);
    for (const b of $$("[data-region-choix]", A.racine)) b.setAttribute("aria-pressed", String(b.dataset.regionChoix === A.region));
    majFil();
  }
  async function choisirRegion(id, { tiroir = true, duree = 950, origine = null } = {}) {
    const r = A.parId.get(id); if (!r) return;
    if (!$(".atlas-intro", A.racine)?.hidden) intro(false);
    A.region = id; A.ville = null;
    marquerChoix(); majUrl();
    if (tiroir && r.entite) await BT.ouvrirTiroir(r.entite, origine || $(`[data-region="${id}"][role="button"]`, A.svg));
    if (r.nature === "continent") {
      const b = boiteRegion(id);
      await aller(cadre({ x: Math.min(Math.max(b.x - 360, -200), 2048 - 520), y: Math.min(Math.max(b.y - 260, 0), 2048 - 560), width: 760, height: 560 }, 0), duree);
    } else await aller(cadre(boiteRegion(id), r.nature === "ile" ? 0.22 : 0.08), duree);
  }
  async function choisirVille(id, { tiroir = true, duree = 750, origine = null } = {}) {
    const v = A.villeParId.get(id); if (!v) return;
    if (A.region !== v.region) {
      const p = parentDe(A.parId.get(v.region));
      if (!(p && A.region === p.id)) await choisirRegion(v.region, { tiroir: false, duree });
    }
    A.ville = id; marquerChoix(); majUrl();
    if (tiroir) await BT.ouvrirTiroir(v.entite || "@v:" + id, origine || $(`.at-ville[data-ville="${id}"]`, A.svg));
  }
  function tamriel({ duree = 950 } = {}) {
    A.region = null; A.ville = null;
    marquerChoix(); majUrl();
    if (BT.tiroirOuvert?.()) BT.fermerTiroir({ sansHistoire: true });
    return aller(cadre(A.TOUT, margeTout()), duree);
  }

  /* ------------------------------------------------------------------ */
  /* Tiroir : fiche de ville, et compléments pour une région             */
  /* ------------------------------------------------------------------ */
  const nf = new Intl.NumberFormat("fr-FR");
  function texteRegion(r) {
    if (!r.sujet || !BT.donnees) return null;
    if (!A.n.has(r.sujet)) {
      const k = BT.donnees.sujets.findIndex((s) => s[0] === r.sujet);
      A.n.set(r.sujet, k < 0 ? 0 : BT.donnees.o.reduce((s, o) => s + (o[7].includes(k) ? 1 : 0), 0));
    }
    return A.n.get(r.sujet);
  }
  function listeVilles(r, active) {
    const vs = r.villes.filter((v) => v.rang < 5);
    if (!vs.length) return "";
    return `<ul class="atlas-villes-liste">${vs.map((v) => `<li><button type="button" class="atlas-puce petite${v.id === active ? " active" : ""}" data-ville-choix="${v.id}"><span class="puce-ville rang-${v.rang}" aria-hidden="true"></span><span>${esc(v.nom)}</span></button></li>`).join("")}</ul>`;
  }
  function chapitresDe(r) {
    const { E } = enc();
    const ids = new Set([r.entite, ...r.liees, ...(r.villes || []).map((v) => v.entite)].filter(Boolean));
    for (const x of A.d.regions) if (x.parent === r.id) { ids.add(x.entite); for (const l of x.liees) ids.add(l); }
    const vus = new Map();
    for (const id of ids) for (const a of E.enParId.get(id)?.apparait || []) if (!vus.has(a.chapitre)) vus.set(a.chapitre, a);
    return [...vus.values()].map((a) => ({ c: E.chParId.get(a.chapitre), a })).filter((x) => x.c).sort((x, y) => x.c.ordre - y.c.ordre);
  }
  function chronologie(r) {
    const { ereDe } = enc();
    const chs = chapitresDe(r);
    if (!chs.length) return `<p class="atlas-vide">Aucun chapitre du récit ne se passe encore ici.</p>`;
    const presentes = [...new Set(chs.map((x) => x.c.ere))];
    const filtre = presentes.includes(A.ere) ? A.ere : "";
    const liste = chs.filter((x) => !filtre || x.c.ere === filtre);
    return `<div class="atlas-eres" role="group" aria-label="Filtrer par ère">
<button type="button" class="atlas-ere" data-ere-filtre="" aria-pressed="${!filtre}">Toutes</button>${presentes.map((e) => `<button type="button" class="atlas-ere" data-ere="${e}" data-ere-filtre="${e}" aria-pressed="${filtre === e}">${esc(ereDe(e).court)}</button>`).join("")}</div>
<ol class="atlas-chapitres">${liste.map(({ c, a }) => `<li data-ere="${c.ere}"><a href="#/recit/${c.id}/${a.bloc}"><span class="ch-ere">${esc(ereDe(c.ere).court)}</span><span class="ch-txt"><span class="ch-titre">${esc(c.titre)}</span><span class="ch-date">${esc(c.date?.texte || "")}</span></span></a></li>`).join("")}</ol>`;
  }
  function liees(r) {
    const { E } = enc();
    const ids = [...new Set(r.liees)].filter((id) => E.enParId.has(id) && id !== r.entite);
    if (!ids.length) return "";
    const mono = (nom) => nom.replace(/^(le |la |les |l')/i, "").trim().charAt(0).toUpperCase();
    return `<h3 class="e-rub">Figures, factions et lieux liés</h3><ul class="atlas-liees">${ids.map((id) => { const nom = E.enParId.get(id).nom; return `<li><a href="#/entite/${id}" data-e="${id}"><span class="liee-mono" aria-hidden="true">${esc(mono(nom))}</span><span>${esc(nom)}</span></a></li>`; }).join("")}</ul>`;
  }
  // Carte d'identité façon « fiche de région » : écusson, nature, chiffres tirés des données du site.
  function identite(r) {
    const villes = (r.villes || []).filter((v) => v.rang < 5).length;
    const ch = chapitresDe(r).length, n = texteRegion(r);
    const cases = [["Peuple", r.peuple], ["Nature", NATURE[r.nature] || "Région"]];
    if (r.nature !== "continent") cases.push(["Villes et lieux", nf.format(villes)]);
    cases.push(["Chapitres du récit", nf.format(ch)]);
    if (n) cases.push(["Textes liés", nf.format(n)]);
    return `<div class="atlas-identite">${blason(r.id, "id-blason")}<p class="id-sous">${esc(NATURE[r.nature] || "Région")}${r.en && r.en !== r.nom ? ` · <span lang="en">${esc(r.en)}</span>` : ""}</p></div>
<dl class="atlas-stats">${cases.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join("")}</dl>`;
  }
  function extraRegion(r) {
    const dansAtlas = vueActuelle === "vue-atlas";
    const n = texteRegion(r);
    const enfants = A.d.regions.filter((x) => x.parent === r.id);
    return `<section class="atlas-extra" data-atlas-region="${r.id}">
${window.BTillus ? BTillus("rg-" + r.id, "illus-tiroir", "(min-width: 40rem) 34rem, 100vw") : ""}
${identite(r)}
<p class="atlas-cert">${enc().badge("canon")}<span>Résumé tiré des textes des jeux (sources ci-dessus).</span></p>
${!dansAtlas ? `<p><a class="bouton-trait" href="#/carte/${r.id}">${ico("map")}<span>Voir sur la carte</span></a></p>` : ""}
${r.sujet ? `<p class="atlas-action"><a class="bouton-fort" href="#/?sujet=${encodeURIComponent(r.sujet)}">${ico("library")}<span>Voir les textes liés à cette région${n ? ` (${nf.format(n)})` : ""}</span></a></p>` : ""}
${r.villes.length ? `<h3 class="e-rub">À retrouver : ${esc(r.nom)}</h3>${listeVilles(r, A.ville)}` : ""}
${enfants.map((x) => `<h3 class="e-rub">${esc(x.nom)}</h3><p><button type="button" class="atlas-puce petite" data-region-choix="${x.id}">${blason(x.id, "puce-blason")}<span>Explorer ${esc(x.nom)}</span></button></p>`).join("")}
<h3 class="e-rub">Chronologie locale</h3><div class="atlas-chrono">${chronologie(r)}</div>
${liees(r)}
</section>`;
  }
  // Compléments ajoutés au tiroir d'une fiche quand elle correspond à une région de l'atlas
  BT.extraTiroir = (id) => {
    if (!A.d) return "";
    const r = [...A.d.regions, ...A.d.continents].find((x) => x.entite === id);
    return r ? extraRegion({ villes: [], ...r }) : "";
  };
  // Fiche d'une ville sans fiche d'encyclopédie (identifiant « @v:<ville> »)
  BT.tiroirSpecial = (id) => {
    if (!A.d || !id.startsWith("@v:")) return null;
    const v = A.villeParId.get(id.slice(3)); if (!v) return null;
    const r = A.parId.get(v.region);
    const { badge, citation } = enc();
    const autres = { ...r, villes: r.villes.filter((x) => x.id !== v.id) };
    const html = `<p class="e-type">${ico(v.rang === 4 ? "landmark" : "map-pin")}<span>${v.rang === 4 ? "Lieu" : "Ville"} · ${esc(r.nom)}</span></p>
<h2 class="e-nom" id="tiroir-titre">${esc(v.nom)}</h2>
${v.en && v.en !== v.nom ? `<p class="e-sous" lang="en">${esc(v.en)}</p>` : ""}
${v.sources.length ? `<div class="atlas-cert">${badge("canon")}<span>Citation exacte d'un texte des jeux.</span></div>${v.sources.map(citation).join("")}` : `<p class="atlas-vide">Aucune citation retenue pour ce lieu pour l'instant.</p>`}
<p class="atlas-n">${ico("book-open")}<span>${v.n ? `${nf.format(v.n)} œuvre${v.n > 1 ? "s" : ""} nomme${v.n > 1 ? "nt" : ""} ce lieu.` : "Aucune œuvre ne nomme ce lieu."}</span></p>
${v.n ? `<p class="atlas-action"><a class="bouton-fort" href="#/?q=${encodeURIComponent(v.nom)}&m=x">${ico("search")}<span>Lire les textes qui le nomment</span></a></p>` : ""}
${autres.villes.length ? `<h3 class="e-rub">Ailleurs : ${esc(r.nom)}</h3>${listeVilles(autres, null)}` : ""}
<p><button type="button" class="atlas-puce petite" data-region-choix="${r.id}">${ico("arrow-left")}<span>${esc(r.nom)}</span></button></p>`;
    return { nom: v.nom, html };
  };

  /* ------------------------------------------------------------------ */
  /* Événements                                                          */
  /* ------------------------------------------------------------------ */
  function survoler(id) {
    if (A.survol === id) return;
    A.survol = id;
    for (const el of $$(".at-region, .at-blason", A.svg)) el.classList.toggle("survol", el.dataset.region === id);
  }
  function bulle(el, x, y) {
    const b = A.bulle; if (!b) return;
    if (!el) { b.hidden = true; survoler(null); return; }
    const id = el.dataset.region, r = id && A.parId.get(id), v = el.dataset.ville && A.villeParId.get(el.dataset.ville);
    if (!r && !v) { b.hidden = true; survoler(null); return; }
    survoler(r && r.nature !== "continent" ? id : null);
    if (v) b.innerHTML = `<div><strong>${esc(v.nom)}</strong><span>${v.rang === 4 ? "Lieu" : "Ville"} · ${esc(A.parId.get(v.region).nom)}</span></div>`;
    else {
      const nv = (r.villes || []).filter((x) => x.rang < 5).length;
      b.innerHTML = `${blason(r.id, "bulle-blason")}<div><strong>${esc(r.nom)}</strong><span>${esc(r.peuple)}</span><em>${r.nature === "continent" ? "Au-delà des mers" : `${nv} ${nv > 1 ? "villes et lieux" : "lieu"}`} · ${A.region === r.id ? "région choisie" : "cliquer pour explorer"}</em></div>`;
    }
    b.hidden = false;
    const c = A.boite.getBoundingClientRect();
    const bx = Math.min(Math.max(x - c.left + 18, 8), c.width - b.offsetWidth - 8), by = Math.min(Math.max(y - c.top + 18, 8), c.height - b.offsetHeight - 8);
    b.style.transform = `translate(${bx}px, ${by}px)`;
  }
  const cible = (t) => t.closest(".at-ville, .at-continent, .at-region, .at-blason");
  function brancherCarte() {
    const svg = A.svg;
    let glisse = null, deplace = false, doigts = new Map(), pince = null;
    svg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      doigts.set(e.pointerId, [e.clientX, e.clientY]);
      if (doigts.size === 2) { const [a, b] = [...doigts.values()]; pince = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), vb: [...A.vb] }; glisse = null; return; }
      glisse = { x: e.clientX, y: e.clientY, vb: [...A.vb], id: e.pointerId };
      deplace = false;
    });
    svg.addEventListener("pointermove", (e) => {
      if (doigts.has(e.pointerId)) doigts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pince && doigts.size === 2) {
        const [a, b] = [...doigts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        A.vb = pince.vb; appliquer(zoomer(pince.d / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)); deplace = true; return;
      }
      if (glisse && glisse.id === e.pointerId) {
        const dx = e.clientX - glisse.x, dy = e.clientY - glisse.y;
        if (!deplace && Math.hypot(dx, dy) < 6) return;
        if (!deplace) { deplace = true; try { svg.setPointerCapture(e.pointerId); } catch { /* rien */ } A.racine.classList.add("glisse"); cancelAnimationFrame(A.anim); }
        const r = svg.getBoundingClientRect(), u = Math.max(glisse.vb[2] / r.width, glisse.vb[3] / r.height);
        appliquer(borner([glisse.vb[0] - dx * u, glisse.vb[1] - dy * u, glisse.vb[2], glisse.vb[3]]));
        bulle(null);
        return;
      }
      if (e.pointerType === "mouse") bulle(cible(e.target), e.clientX, e.clientY);
    });
    const lacher = (e) => { doigts.delete(e.pointerId); if (doigts.size < 2) pince = null; if (glisse?.id === e.pointerId) glisse = null; A.racine.classList.remove("glisse"); };
    svg.addEventListener("pointerup", lacher);
    svg.addEventListener("pointercancel", lacher);
    svg.addEventListener("pointerleave", () => bulle(null));
    svg.addEventListener("click", (e) => {
      if (deplace) { deplace = false; e.stopPropagation(); return; }
      const el = cible(e.target);
      if (el?.dataset.ville) { choisirVille(el.dataset.ville, { origine: el }); return; }
      if (el?.dataset.region) { choisirRegion(el.dataset.region, { origine: $(`[data-region="${el.dataset.region}"][role="button"]`, svg) || el }); return; }
      if (e.target.closest(".at-mer, .at-fond") && A.region) tamriel();
    });
    svg.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const v = e.target.closest(".at-ville"), r = e.target.closest(".at-region, .at-continent");
      if (!v && !r) return;
      e.preventDefault();
      if (v) choisirVille(v.dataset.ville, { origine: v }); else choisirRegion(r.dataset.region, { origine: r });
    });
    svg.addEventListener("focusin", (e) => {
      const el = e.target.closest(".at-region, .at-ville, .at-continent"); if (!el) return;
      const id = el.dataset.region, ancre = id && !el.dataset.ville ? $(`.at-blason[data-region="${id}"]`, svg) || el : el;
      const b = ancre.getBoundingClientRect(); bulle(el, b.left + b.width / 2, b.top + Math.min(b.height / 2, 40));
    });
    svg.addEventListener("focusout", () => bulle(null));
    svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      cancelAnimationFrame(A.anim);
      appliquer(zoomer(Math.exp(Math.max(-0.6, Math.min(0.6, e.deltaY * 0.0016))), e.clientX, e.clientY));
    }, { passive: false });
    new ResizeObserver(() => { if (!A.svg?.isConnected || vueActuelle !== "vue-atlas") return; recadrer(0); }).observe(A.boite);
  }
  function recadrer(duree = 600) {
    if (!A.svg) return Promise.resolve();
    // carte masquée (mode concentration, vue cachée) : rien à cadrer, sinon le cadre vaut NaN
    if (!A.svg.clientWidth || !A.svg.clientHeight) return Promise.resolve();
    if (A.region) {
      const r = A.parId.get(A.region);
      if (r.nature === "continent") return Promise.resolve();
      return aller(cadre(boiteRegion(A.region), r.nature === "ile" ? 0.22 : 0.08), duree);
    }
    return aller(cadre(A.TOUT, margeTout()), duree);
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-at]");
    if (a && A.racine?.contains(a)) {
      const quoi = a.dataset.at;
      if (quoi === "entrer") entrer(e.detail === 0);
      else if (quoi === "tamriel") tamriel();
      else aller(zoomer(quoi === "plus" ? 0.6 : 1 / 0.6), 350);
      return;
    }
    const rc = e.target.closest("[data-region-choix]");
    if (rc) {
      e.preventDefault();
      const id = rc.dataset.regionChoix;
      if (vueActuelle !== "vue-atlas") { location.hash = "#/carte/" + id; return; }
      choisirRegion(id, { origine: rc.closest("#tiroir") ? null : rc });
      return;
    }
    const vc = e.target.closest("[data-ville-choix]");
    if (vc) {
      e.preventDefault();
      const id = vc.dataset.villeChoix;
      if (vueActuelle !== "vue-atlas") { const v = A.villeParId.get(id); location.hash = `#/carte/${v.region}/${id}`; return; }
      choisirVille(id, { origine: vc.closest("#tiroir") ? null : vc });
      return;
    }
    const ef = e.target.closest("[data-ere-filtre]");
    if (ef) {
      A.ere = ef.dataset.ereFiltre;
      const sec = ef.closest(".atlas-extra"), r = sec && A.parId.get(sec.dataset.atlasRegion);
      if (r) { $(".atlas-chrono", sec).innerHTML = chronologie(r); $(`[data-ere-filtre="${A.ere}"]`, sec)?.focus(); }
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || vueActuelle !== "vue-atlas" || !A.racine) return;
    if (!$(".atlas-intro", A.racine)?.hidden) { entrer(true); return; }
    if (A.ville) { A.ville = null; marquerChoix(); majUrl(); return; }
    if (A.region) tamriel();
  });

  /* ------------------------------------------------------------------ */
  /* Route                                                               */
  /* ------------------------------------------------------------------ */
  BT.routeAtlas = async (chemin) => {
    const [, , rid, vid] = chemin.split("/");
    const v = $("#vue-atlas");
    if (!A.d) v.innerHTML = `<div class="atlas"><p class="atlas-vide">Chargement de la carte…</p></div>`;
    try { await charge(); } catch { v.innerHTML = `<div class="atlas"><p class="atlas-vide">La carte n'est pas construite.</p></div>`; return; }
    const neuf = !A.svg || !A.svg.isConnected;
    if (neuf) { page(); scrollTo(0, 0); }
    $(".nav a[data-nav='atlas']")?.setAttribute("aria-current", "page");
    // Même région déjà affichée (retour arrière depuis le tiroir) : on garde la vue.
    if (!neuf && rid === A.region && (vid || null) === A.ville) return;
    if (!neuf && rid === A.region && !vid) { A.ville = null; marquerChoix(); return; }
    if (neuf) { appliquer(cadre(A.TOUT, margeTout())); if (!rid && !introVue()) intro(true); }
    const ouvrir = neuf; // l'arrivée sur un lien profond ouvre la fiche ; la navigation interne non
    setTimeout(async () => {
      if (vid && A.villeParId.has(vid)) await choisirVille(vid, { tiroir: ouvrir, duree: neuf ? 1200 : 750 });
      else if (rid && A.parId.has(rid)) await choisirRegion(rid, { tiroir: ouvrir, duree: neuf ? 1200 : 950 });
      else if (!neuf) await tamriel();
      else { A.region = null; marquerChoix(); document.title = "Atlas · Bibliothèque de Tamriel"; }
    }, neuf && !reduit() ? 380 : 0);
  };

  /* ------------------------------------------------------------------ */
  /* Accueil : vignette de la carte                                      */
  /* ------------------------------------------------------------------ */
  async function majMini() {
    const place = $("[data-mini-carte]"); if (!place) return;
    try { await charge(); } catch { return; }
    if (!A.mini) { const t = document.createElement("template"); t.innerHTML = svgCarte({ mini: true }); A.mini = t.content.firstElementChild; }
    if (place.firstElementChild !== A.mini) place.replaceChildren(A.mini);
  }
  document.addEventListener("bt-accueil", () => {
    const go = () => majMini();
    if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 800 }); else setTimeout(go, 60);
  });
})();
