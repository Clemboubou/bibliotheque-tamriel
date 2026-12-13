/* Bibliothèque de Tamriel — application du site (agent 29-developpeur).
   Hors ligne, en file:// : pas de fetch(). Les données arrivent par des balises <script> qui appellent
   BT.index(), BT.oeuvre() et BT.fragment(). Aucune dépendance. */
"use strict";

/* ====================================================================== */
/* Chargement des données                                                  */
/* ====================================================================== */
const BT = (window.BT = {
  donnees: null,
  oeuvres: new Map(),     // n → œuvre complète
  fragments: new Map(),   // clé → { mot: postings }
  attentes: new Map(),    // src → Promise
  index(d) { this.donnees = d; demarrer(); },
  oeuvre(n, d) { this.oeuvres.set(n, d); },
  fragment(k, d) { this.fragments.set(k, d); },
});

function charger(src) {
  if (BT.attentes.has(src)) return BT.attentes.get(src);
  const p = new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = src; s.async = true;
    s.onload = () => ok();
    s.onerror = () => { BT.attentes.delete(src); ko(new Error("introuvable : " + src)); };
    document.head.appendChild(s);
  });
  BT.attentes.set(src, p);
  return p;
}
async function chargerOeuvre(n) {
  if (!BT.oeuvres.has(n)) await charger(`data/o/${n}.js`);
  return BT.oeuvres.get(n);
}
async function chargerFragment(k) {
  if (!BT.fragments.has(k)) await charger(`data/r/f-${k}.js`);
  return BT.fragments.get(k) || {};
}

/* ====================================================================== */
/* Outils                                                                  */
/* ====================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ico = (n, cls = "") => `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${n}"></use></svg>`;
/* Illustrations officielles (concept art, écrans de chargement, cartes de Legends) hébergées par UESP,
   choisies dans donnees/illustrations/choix.json, servies en WebP 960/1600/2560 depuis assets/illus/ */
const ILLUS = () => window.BT_ILLUS || {};
function illus(cle, cls = "", sizes = "100vw") {
  const x = ILLUS()[cle]; if (!x) return "";
  const t = x.t.filter((n) => n), plus = t[t.length - 1];
  const srcset = t.map((n) => `assets/illus/${cle}-${n}.webp ${Math.min(n, x.w)}w`).join(", ");
  const moyen = t.includes(1600) ? 1600 : plus;
  return `<figure class="illus ${cls}"><img src="assets/illus/${cle}-${moyen}.webp" srcset="${srcset}" sizes="${sizes}" alt="${esc(x.l)}" width="${x.w}" height="${x.h}" loading="lazy" decoding="async" style="object-position:${esc(x.f || "50% 50%")}">`
    + `<figcaption>${esc(x.l)} <span class="illus-src">· <a href="${esc(x.p)}" target="_blank" rel="noopener">UESP</a></span></figcaption></figure>`;
}
window.BTillus = illus;
/* Hauteur réelle de l'en-tête collant (un ou deux rangs selon l'écran) : --h-entete, pour tout ce qui colle dessous */
document.addEventListener("DOMContentLoaded", () => {
  const ent = document.querySelector(".entete-site"); if (!ent) return;
  const maj = () => document.documentElement.style.setProperty("--h-entete", ent.offsetHeight + "px");
  maj(); if (window.ResizeObserver) new ResizeObserver(maj).observe(ent);
});
/* Accueil : l'illustration d'accueil remplace la carte en biais du bandeau, si elle existe */
document.addEventListener("DOMContentLoaded", () => {
  const x = ILLUS().accueil, h = document.getElementById("accueil-hero");
  if (x && h) { h.classList.add("avec-illus"); // adresse absolue : une url() dans une variable se résout depuis la feuille de style qui l'emploie (assets/), pas depuis la page
    h.style.setProperty("--illus-accueil", `url("${new URL(`assets/illus/accueil-${x.t.includes(2560) && innerWidth > 1600 ? 2560 : x.t.includes(1600) ? 1600 : x.t[x.t.length - 1]}.webp`, location.href).href}")`); h.style.setProperty("--illus-focal", x.f || "50% 50%"); }
});
const nf = new Intl.NumberFormat("fr-FR");
const stocke = {
  lire(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
  ecrire(k, v) { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } },
};
// Même normalisation que outils/site/rendu.mjs
function normaliser(s) {
  return String(s).toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "");
}
const motsDe = (s) => normaliser(s).split(/[^a-z0-9]+/).filter((m) => m.length >= 2 && m.length <= 32);
const pluriel = (n, un, plusieurs) => `${nf.format(n)} ${n > 1 ? plusieurs : un}`;

/* ====================================================================== */
/* État global dérivé de l'index                                           */
/* ====================================================================== */
const I = {}; // tables prêtes à l'emploi

function preparer() {
  const d = BT.donnees;
  I.n = d.o.length;
  I.o = d.o;
  I.parId = new Map(d.o.map((r, n) => [r[0], n]));
  I.jeux = d.jeux.map(([code, lib, parent], i) => ({ i, code, lib, parent }));
  I.jeuParCode = new Map(I.jeux.map((j) => [j.code, j]));
  I.enfantsJeu = I.jeux.map((j) => I.jeux.filter((x) => x.parent === j.i).map((x) => x.i));
  I.contenus = d.contenus.map(([jeu, code, lib], i) => ({ i, jeu, code, lib, cle: I.jeux[jeu].code + "/" + code }));
  I.types = d.types.map(([code, lib], i) => ({ i, code, lib }));
  I.sujets = d.sujets.map(([code, lib, parent, variantes], i) => ({ i, code, lib, parent, variantes: variantes ? variantes.split("|") : [] }));
  I.enfantsSujet = I.sujets.map(() => []);
  for (const s of I.sujets) if (s.parent >= 0) I.enfantsSujet[s.parent].push(s.i);
  I.epoques = d.epoques.map(([code, lib, variantes], i) => ({ i, code, lib, variantes: variantes ? variantes.split("|") : [] }));
  I.auteurs = d.auteurs.map(([en, fr], i) => ({ i, en, fr: fr || en }));
  I.series = d.series.map(([id, fr, en], i) => ({ i, id, titre: fr || en, en, volumes: [] }));
  I.serieParId = new Map(I.series.map((s) => [s.id, s]));
  I.statutsFr = [
    { i: 0, code: "officiel", lib: "Français officiel", court: "FR", cls: "officiel" },
    { i: 1, code: "fan", lib: "Traduction de fans", court: "FR fans", cls: "fan" },
    { i: 2, code: "non-officiel-projet", lib: "Traduction non officielle", court: "FR non off.", cls: "projet" },
    { i: 3, code: "absent", lib: "Sans français", court: "", cls: "absent" },
  ];
  // par œuvre : jeux avec leurs parents, sujets avec leurs ancêtres
  I.jeuxAnc = new Array(I.n);
  I.sujAnc = new Array(I.n);
  for (let n = 0; n < I.n; n++) {
    const r = I.o[n];
    const js = new Set();
    for (const j of r[9]) { js.add(j); if (I.jeux[j].parent >= 0) js.add(I.jeux[j].parent); }
    I.jeuxAnc[n] = [...js];
    const ss = new Set();
    for (let s of r[7]) while (s >= 0 && !ss.has(s)) { ss.add(s); s = I.sujets[s].parent; }
    I.sujAnc[n] = [...ss];
    if (r[4] >= 0) I.series[r[4]].volumes.push(n);
  }
  for (const s of I.series) s.volumes.sort((a, b) => I.o[a][5] - I.o[b][5] || a - b);
  I.recherche = d.recherche;
  I.stop = new Set(d.recherche.stop);
  I.cles = d.recherche.cles;
}

// Chaînes de recherche des titres : construites à la première frappe
let botte = null;
function bottes() {
  if (botte) return botte;
  botte = new Array(I.n);
  for (let n = 0; n < I.n; n++) {
    const r = I.o[n];
    const a = r[3] >= 0 ? I.auteurs[r[3]] : null;
    const s = r[4] >= 0 ? I.series[r[4]] : null;
    botte[n] = {
      titre: normaliser(r[1] + " \u0001 " + r[2] + " \u0001 " + r[14]),
      reste: normaliser((a ? a.en + " " + a.fr : "") + " \u0001 " + (s ? s.titre + " " + s.en : "")),
    };
  }
  return botte;
}

const titreDe = (n) => I.o[n][1] || I.o[n][2];
const enDe = (n) => (I.o[n][1] && I.o[n][1] !== I.o[n][2] ? I.o[n][2] : "");

/* ====================================================================== */
/* Thème                                                                   */
/* ====================================================================== */
function themeActuel() {
  const t = document.documentElement.getAttribute("data-theme");
  if (t) return t;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
$("#theme")?.addEventListener("click", () => {
  const t = themeActuel() === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", t);
  stocke.ecrire("bt-theme", t);
});

/* ====================================================================== */
/* Routeur (hash, compatible file://)                                      */
/* ====================================================================== */
function lireRoute() {
  const h = decodeURIComponent(location.hash.replace(/^#/, "")) || "/";
  const [chemin, qs] = h.split("?");
  return { chemin, p: new URLSearchParams(qs || "") };
}
const memScroll = new Map();
let vueActuelle = null;

function afficherVue(id) {
  for (const v of $$(".vue")) v.hidden = v.id !== id;
  for (const a of $$(".nav a")) a.toggleAttribute("aria-current", false);
  const nav = id === "vue-catalogue" ? "catalogue" : id === "vue-series" ? "series" : id === "vue-recit" ? "encyclo" : id === "vue-atlas" ? "atlas" : null;
  if (nav) $(`.nav a[data-nav="${nav}"]`)?.setAttribute("aria-current", "page");
  vueActuelle = id;
}

function router() {
  const { chemin, p } = lireRoute();
  const avant = vueActuelle;
  if (avant === "vue-catalogue") { memScroll.set("catalogue", scrollY); dernierCatalogue = paramsDepuisEtat(); }
  fermerFiltres();
  if (chemin.startsWith("/o/")) {
    afficherVue("vue-lecteur");
    ouvrirOeuvre(chemin.slice(3), p);
  } else if (chemin === "/series") {
    afficherVue("vue-series");
    pageSeries();
    scrollTo(0, 0);
  } else if (/^\/(recit|entite|entites)(\/|$)/.test(chemin)) {
    afficherVue("vue-recit");
    if (BT.routeEncyclo) BT.routeEncyclo(chemin);
  } else if (/^\/carte(\/|$)/.test(chemin)) {
    afficherVue("vue-atlas");
    if (BT.routeAtlas) BT.routeAtlas(chemin);
  } else if (chemin.startsWith("/serie/")) {
    afficherVue("vue-series");
    pageSerie(chemin.slice(7));
    scrollTo(0, 0);
  } else {
    afficherVue("vue-catalogue");
    const memes = avant && avant !== "vue-catalogue" && (location.hash || "#/") === dernierCatalogue && $("#liste").childElementCount;
    if (memes) requestAnimationFrame(() => scrollTo(0, memScroll.get("catalogue") || 0));
    else { appliquerParams(p); if (avant !== "vue-catalogue") scrollTo(0, 0); }
    document.title = "Bibliothèque de Tamriel";
  }
}

/* ====================================================================== */
/* Catalogue : état, filtres, recherche                                    */
/* ====================================================================== */
const etat = {
  q: "", mode: "t", tri: "titre",
  f: { jeu: new Set(), contenu: new Set(), type: new Set(), sujet: new Set(), epoque: new Set(), auteur: new Set(), fr: new Set() },
  ouverts: new Set(),        // nœuds dépliés dans les arbres
  plusAuteurs: false, rechercheAuteur: "",
};
const FACETTES = ["jeu", "contenu", "type", "sujet", "epoque", "auteur", "fr"];

// URL ⇄ état
function paramsDepuisEtat() {
  const p = new URLSearchParams();
  if (etat.q) p.set("q", etat.q);
  if (etat.mode !== "t") p.set("m", etat.mode);
  if (etat.tri !== "titre") p.set("tri", etat.tri);
  const code = { jeu: (i) => I.jeux[i].code, contenu: (i) => I.contenus[i].cle, type: (i) => I.types[i].code, sujet: (i) => I.sujets[i].code, epoque: (i) => I.epoques[i].code, auteur: (i) => i, fr: (i) => I.statutsFr[i].code };
  for (const k of FACETTES) if (etat.f[k].size) p.set(k, [...etat.f[k]].map(code[k]).join(","));
  const s = p.toString();
  return s ? "#/?" + s : "#/";
}
function appliquerParams(p) {
  etat.q = p.get("q") || "";
  etat.mode = p.get("m") === "x" ? "x" : "t";
  etat.tri = p.get("tri") || "titre";
  const lire = (k, f) => new Set((p.get(k) || "").split(",").filter(Boolean).map(f).filter((x) => x !== undefined && x >= 0));
  etat.f.jeu = lire("jeu", (c) => I.jeuParCode.get(c)?.i);
  etat.f.contenu = lire("contenu", (c) => I.contenus.find((x) => x.cle === c)?.i);
  etat.f.type = lire("type", (c) => I.types.find((x) => x.code === c)?.i);
  etat.f.sujet = lire("sujet", (c) => I.sujets.find((x) => x.code === c)?.i);
  etat.f.epoque = lire("epoque", (c) => I.epoques.find((x) => x.code === c)?.i);
  etat.f.auteur = lire("auteur", (c) => (+c < I.auteurs.length ? +c : undefined));
  etat.f.fr = lire("fr", (c) => I.statutsFr.find((x) => x.code === c)?.i);
  // déplier les branches des éléments choisis
  for (const s of etat.f.sujet) { let x = I.sujets[s].parent; while (x >= 0) { etat.ouverts.add("s" + x); x = I.sujets[x].parent; } }
  for (const c of etat.f.contenu) etat.ouverts.add("j" + I.contenus[c].jeu);
  const q = $("#q");
  if (q.value !== etat.q) q.value = etat.q;
  for (const b of $$(".bascule [data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === etat.mode));
  $("#tri").value = etat.tri;
  calculer();
}
function majUrl() { history.replaceState(null, "", paramsDepuisEtat()); }

// Correspondance d'une œuvre avec une facette
function passe(n, k) {
  const sel = etat.f[k];
  if (!sel.size) return true;
  const r = I.o[n];
  switch (k) {
    case "jeu": {
      for (const j of I.jeuxAnc[n]) if (sel.has(j)) return true;
      // un contenu coché sans son jeu suffit aussi
      return etat.f.contenu.size ? r[10].some((c) => etat.f.contenu.has(c)) : false;
    }
    case "contenu": {
      if (r[10].some((c) => sel.has(c))) return true;
      // si le jeu du contenu est coché, la facette « jeu » s'en occupe
      return false;
    }
    case "type": return sel.has(r[6]);
    case "sujet": return I.sujAnc[n].some((s) => sel.has(s));
    case "epoque": return sel.has(r[8]);
    case "auteur": return sel.has(r[3]);
    case "fr": return sel.has(r[11]);
  }
  return true;
}
// Jeu et contenu forment une seule facette « où » : OU entre eux
function passeOu(n) {
  if (!etat.f.jeu.size && !etat.f.contenu.size) return true;
  const r = I.o[n];
  for (const j of I.jeuxAnc[n]) if (etat.f.jeu.has(j)) return true;
  return r[10].some((c) => etat.f.contenu.has(c));
}
function passeTout(n, sauf) {
  if (sauf !== "jeu" && !passeOu(n)) return false;
  for (const k of ["type", "sujet", "epoque", "auteur", "fr"]) if (k !== sauf && !passe(n, k)) return false;
  return true;
}

// Recherche dans les titres : chaque mot doit apparaître ; rang 0 = début du titre, 1 = dans le titre, 2 = auteur/série
function chercherTitres(q) {
  const termes = normaliser(q).split(/[^a-z0-9]+/).filter(Boolean);
  if (!termes.length) return null;
  const b = bottes();
  const debut = normaliser(q).trim();
  const rangs = [[], [], []];
  for (let n = 0; n < I.n; n++) {
    const { titre, reste } = b[n];
    let dansTitre = true, partout = true;
    for (const t of termes) {
      if (!titre.includes(t)) { dansTitre = false; if (!reste.includes(t)) { partout = false; break; } }
    }
    if (!partout) continue;
    if (dansTitre && (titre.startsWith(debut) || titre.includes("\u0001 " + debut))) rangs[0].push(n);
    else if (dansTitre) rangs[1].push(n);
    else rangs[2].push(n);
  }
  return { liste: rangs.flat(), termes };
}

// Recherche plein texte : fragments chargés à la demande
function cleFragment(mot) {
  let best = null;
  for (const k of I.cles) if (mot.startsWith(k) && (!best || k.length > best.length)) best = k;
  return best;
}
function decoder(p) {
  const [tous, forts] = p.split("!");
  const lire = (s) => { const out = []; let x = 0; for (const d of s.split(".")) { x += parseInt(d, 36); out.push(x); } return out; };
  return { tous: lire(tous), forts: forts ? lire(forts) : [] };
}
async function chercherTextes(q) {
  const brut = q.trim();
  const phrases = [...brut.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  let termes = motsDe(brut);
  const ignores = termes.filter((t) => I.stop.has(t));
  termes = [...new Set(termes.filter((t) => !I.stop.has(t)))];
  if (!termes.length) return { liste: [], termes: [], ignores, vide: true };
  const prefixeDernier = !/[\s"]$/.test(q) && termes[termes.length - 1].length >= 3;
  let ensemble = null;
  const score = new Map();
  for (let i = 0; i < termes.length; i++) {
    const t = termes[i];
    const prefixe = prefixeDernier && i === termes.length - 1;
    // fragments à charger : celui du mot, ou tous ceux qui commencent par le mot (préfixe)
    const cles = new Set();
    const k = cleFragment(t);
    if (k) cles.add(k);
    if (prefixe) for (const c of I.cles) if (c.startsWith(t)) cles.add(c);
    const docs = new Set();
    let nbMots = 0;
    for (const c of cles) {
      const frag = await chargerFragment(c);
      if (prefixe) {
        for (const [m, p] of Object.entries(frag)) if (m.startsWith(t) && nbMots++ < 400) {
          const d = decoder(p); for (const x of d.tous) docs.add(x); for (const x of d.forts) score.set(x, (score.get(x) || 0) + 1);
        }
      } else if (frag[t]) {
        const d = decoder(frag[t]); for (const x of d.tous) docs.add(x); for (const x of d.forts) score.set(x, (score.get(x) || 0) + 1);
      }
    }
    ensemble = ensemble ? new Set([...ensemble].filter((x) => docs.has(x))) : docs;
    if (!ensemble.size) break;
  }
  const liste = [...ensemble].sort((a, b) => (score.get(b) || 0) - (score.get(a) || 0) || a - b);
  return { liste, termes, ignores, phrases, prefixe: prefixeDernier };
}

let jeton = 0;
let resultat = { liste: [], termes: [] };
async function calculer() {
  const mon = ++jeton;
  let base = null, info = {};
  if (etat.q.trim()) {
    if (etat.mode === "x") {
      $("#compte").innerHTML = `<span class="charge">Recherche dans les textes…</span>`;
      info = await chercherTextes(etat.q);
      if (mon !== jeton) return;
      base = info.liste;
    } else {
      info = chercherTitres(etat.q) || {};
      base = info.liste;
    }
  }
  const cand = base || Array.from({ length: I.n }, (_, i) => i);
  let liste = cand.filter((n) => passeTout(n));
  if (etat.tri !== "titre" && !(etat.q && etat.mode === "x" && etat.tri === "titre")) {
    const cmp = {
      jeu: (a, b) => (I.o[a][9][0] ?? 99) - (I.o[b][9][0] ?? 99) || a - b,
      long: (a, b) => I.o[b][12] - I.o[a][12] || a - b,
      court: (a, b) => I.o[a][12] - I.o[b][12] || a - b,
    }[etat.tri];
    if (cmp) liste = [...liste].sort(cmp);
  }
  resultat = { liste, termes: info.termes || [], ignores: info.ignores || [], plein: etat.mode === "x" && !!etat.q.trim(), cand };
  dessinerFacettes(cand);
  dessinerActifs();
  dessinerSuggestions();
  dessinerListe(true);
}

/* ---------- Facettes ---------- */
function compter(cand, k, cle) {
  const c = new Map();
  for (const n of cand) {
    if (!passeTout(n, k === "contenu" ? "jeu" : k)) continue;
    for (const x of cle(n)) c.set(x, (c.get(x) || 0) + 1);
  }
  return c;
}
function opt(k, i, lib, n, { enfants = "", deplier = null, coche = false } = {}) {
  const id = `f-${k}-${i}`;
  const btn = deplier
    ? `<button type="button" class="deplier" data-deplier="${deplier.cle}" aria-expanded="${deplier.ouvert}" aria-label="Déplier ${esc(lib)}">${ico("chevron-down")}</button>`
    : `<span class="deplier-vide"></span>`;
  return `<li><div class="opt${coche ? " coche" : ""}">${btn}<label for="${id}"><input type="checkbox" id="${id}" data-f="${k}" data-i="${i}"${coche ? " checked" : ""}><span class="lib">${esc(lib)}</span><span class="n">${n ? nf.format(n) : ""}</span></label></div>${enfants}</li>`;
}
function facette(titre, k, corps, actif) {
  return `<section class="facette" data-facette="${k}"><h3>${titre}${actif ? `<button type="button" data-effacer="${k}">effacer</button>` : ""}</h3>${corps}</section>`;
}
function dessinerFacettes(cand) {
  const h = [];
  // Jeux (arbre : jeu → extensions → contenus d'Online, etc.)
  const cJeu = compter(cand, "jeu", (n) => I.jeuxAnc[n]);
  const cCont = compter(cand, "contenu", (n) => I.o[n][10]);
  const brancheJeu = (j) => {
    const enf = I.enfantsJeu[j.i].filter((e) => cJeu.get(e) || etat.f.jeu.has(e));
    const cts = I.contenus.filter((c) => c.jeu === j.i && (cCont.get(c.i) || etat.f.contenu.has(c.i))).sort((a, b) => a.lib.localeCompare(b.lib, "fr"));
    const ouvert = etat.ouverts.has("j" + j.i);
    let sous = "";
    if ((enf.length || cts.length) && ouvert) {
      sous = `<ul class="opts">${enf.map((e) => brancheJeu(I.jeux[e])).join("")}${cts.map((c) => opt("contenu", c.i, c.lib, cCont.get(c.i), { coche: etat.f.contenu.has(c.i) })).join("")}</ul>`;
    }
    return opt("jeu", j.i, j.lib, cJeu.get(j.i), { enfants: sous, coche: etat.f.jeu.has(j.i), deplier: enf.length || cts.length ? { cle: "j" + j.i, ouvert } : null });
  };
  const racines = I.jeux.filter((j) => j.parent < 0 && (cJeu.get(j.i) || etat.f.jeu.has(j.i)));
  h.push(facette("Jeu", "jeu", `<ul class="opts">${racines.map(brancheJeu).join("")}</ul>`, etat.f.jeu.size || etat.f.contenu.size));
  // Types
  const cType = compter(cand, "type", (n) => [I.o[n][6]]);
  const types = I.types.filter((t) => cType.get(t.i) || etat.f.type.has(t.i)).sort((a, b) => (cType.get(b.i) || 0) - (cType.get(a.i) || 0));
  if (types.length) h.push(facette("Type", "type", `<ul class="opts">${types.map((t) => opt("type", t.i, t.lib, cType.get(t.i), { coche: etat.f.type.has(t.i) })).join("")}</ul>`, etat.f.type.size));
  // Sujets (arbre, remontée aux parents)
  const cSuj = compter(cand, "sujet", (n) => I.sujAnc[n]);
  const brancheSujet = (s) => {
    const enf = I.enfantsSujet[s.i].filter((e) => cSuj.get(e) || etat.f.sujet.has(e)).sort((a, b) => I.sujets[a].lib.localeCompare(I.sujets[b].lib, "fr"));
    const ouvert = etat.ouverts.has("s" + s.i);
    const sous = enf.length && ouvert ? `<ul class="opts">${enf.map((e) => brancheSujet(I.sujets[e])).join("")}</ul>` : "";
    return opt("sujet", s.i, s.lib, cSuj.get(s.i), { enfants: sous, coche: etat.f.sujet.has(s.i), deplier: enf.length ? { cle: "s" + s.i, ouvert } : null });
  };
  const rs = I.sujets.filter((s) => s.parent < 0 && (cSuj.get(s.i) || etat.f.sujet.has(s.i)));
  if (rs.length) h.push(facette("Sujet", "sujet", `<ul class="opts">${rs.map(brancheSujet).join("")}</ul>`, etat.f.sujet.size));
  // Époques (dans l'ordre chronologique)
  const cEp = compter(cand, "epoque", (n) => [I.o[n][8]]);
  const eps = I.epoques.filter((e) => cEp.get(e.i) || etat.f.epoque.has(e.i));
  if (eps.length) h.push(facette("Époque", "epoque", `<ul class="opts">${eps.map((e) => opt("epoque", e.i, e.lib, cEp.get(e.i), { coche: etat.f.epoque.has(e.i) })).join("")}</ul>`, etat.f.epoque.size));
  // Français
  const cFr = compter(cand, "fr", (n) => [I.o[n][11]]);
  const frs = I.statutsFr.filter((s) => cFr.get(s.i) || etat.f.fr.has(s.i));
  h.push(facette("Français", "fr", `<ul class="opts">${frs.map((s) => opt("fr", s.i, s.lib, cFr.get(s.i), { coche: etat.f.fr.has(s.i) })).join("")}</ul>`, etat.f.fr.size));
  // Auteurs : les plus fréquents, et une recherche
  const cAut = compter(cand, "auteur", (n) => (I.o[n][3] >= 0 ? [I.o[n][3]] : []));
  const qa = normaliser(etat.rechercheAuteur.trim());
  let auts = [...cAut.keys()].filter((a) => !qa || normaliser(I.auteurs[a].en + " " + I.auteurs[a].fr).includes(qa));
  auts.sort((a, b) => cAut.get(b) - cAut.get(a) || I.auteurs[a].en.localeCompare(I.auteurs[b].en));
  const max = etat.plusAuteurs ? 60 : 8;
  const choisis = [...etat.f.auteur].filter((a) => !auts.slice(0, max).includes(a));
  const lignesA = [...choisis, ...auts.slice(0, max)].map((a) => opt("auteur", a, I.auteurs[a].fr, cAut.get(a), { coche: etat.f.auteur.has(a) })).join("");
  h.push(facette("Auteur", "auteur",
    `<input class="champ-auteur" id="champ-auteur" type="search" placeholder="Chercher un auteur" value="${esc(etat.rechercheAuteur)}" aria-label="Chercher un auteur"><ul class="opts">${lignesA}</ul>` +
    (auts.length > max ? `<button type="button" class="plus" data-plus-auteurs>${etat.plusAuteurs ? "" : `${nf.format(auts.length - max)} de plus`}</button>` : ""), etat.f.auteur.size));
  const zone = $("#facettes");
  const focusAuteur = document.activeElement?.id === "champ-auteur";
  const pos = focusAuteur ? document.activeElement.selectionStart : 0;
  const defil = $("#filtres").scrollTop;
  zone.innerHTML = h.join("");
  $("#filtres").scrollTop = defil;
  if (focusAuteur) { const c = $("#champ-auteur"); c.focus(); c.setSelectionRange(pos, pos); }
  const nb = FACETTES.reduce((s, k) => s + etat.f[k].size, 0);
  $("#nb-filtres").hidden = !nb;
  $("#nb-filtres").textContent = nb;
}

function libelleFiltre(k, i) {
  return { jeu: () => I.jeux[i].lib, contenu: () => I.jeux[I.contenus[i].jeu].lib + " : " + I.contenus[i].lib, type: () => I.types[i].lib, sujet: () => I.sujets[i].lib, epoque: () => I.epoques[i].lib, auteur: () => I.auteurs[i].fr, fr: () => I.statutsFr[i].lib }[k]();
}
function dessinerActifs() {
  const h = [];
  for (const k of FACETTES) for (const i of etat.f[k]) h.push(`<button type="button" class="puce" data-retirer="${k}:${i}" aria-label="Retirer le filtre ${esc(libelleFiltre(k, i))}">${esc(libelleFiltre(k, i))}${ico("x")}</button>`);
  if (h.length > 1) h.push(`<button type="button" class="puce tout" data-tout-effacer>Tout effacer</button>`);
  $("#actifs").innerHTML = h.join("");
}

// Suggestions : la recherche ressemble à un jeu, un sujet, une époque ou un auteur → filtre en un clic
function dessinerSuggestions() {
  const z = $("#suggestions");
  const q = normaliser(etat.q.trim());
  if (q.length < 3) { z.hidden = true; return; }
  const s = [];
  const essai = (libs) => libs.some((l) => { const x = normaliser(l); return x === q || (q.length >= 4 && x.startsWith(q)); });
  for (const e of I.epoques) if (essai([e.lib, ...e.variantes, e.code.replace(/-/g, " ")]) && !etat.f.epoque.has(e.i)) s.push(["epoque", e.i, e.lib]);
  for (const j of I.jeux) if (essai([j.lib]) && !etat.f.jeu.has(j.i)) s.push(["jeu", j.i, j.lib]);
  for (const x of I.sujets) if (essai([x.lib, ...x.variantes]) && !etat.f.sujet.has(x.i)) s.push(["sujet", x.i, x.lib]);
  for (const t of I.types) if (essai([t.lib]) && !etat.f.type.has(t.i)) s.push(["type", t.i, t.lib]);
  const lst = s.slice(0, 5);
  z.hidden = !lst.length;
  z.innerHTML = lst.length ? `<span>Filtrer :</span>` + lst.map(([k, i, l]) => `<button type="button" class="puce" data-suggestion="${k}:${i}">${ico("check")}${esc(l)}</button>`).join("") : "";
}

/* ---------- Liste des résultats (affichage progressif) ---------- */
const PAS = 60;            // lignes par page : le DOM n'en porte jamais plus
let affiches = 0;
let pageListe = 0;
let observateur = null;
function ligneHtml(n) {
  const r = I.o[n];
  const meta = [];
  if (r[3] >= 0) meta.push(esc(I.auteurs[r[3]].fr));
  if (r[6] >= 0) meta.push(esc(I.types[r[6]].lib));
  const jeux = r[9].filter((j) => !r[9].includes(I.jeux[j].parent)).map((j) => I.jeux[j].lib);
  if (jeux.length) meta.push(esc(jeux.length > 3 ? jeux.slice(0, 3).join(", ") + "…" : jeux.join(", ")));
  const st = I.statutsFr[r[11]];
  const fr = st.court ? `<span class="l-fr"><span class="etiquette ${st.cls}" title="${esc(st.lib)}">${esc(st.court)}</span></span>` : "";
  const vol = ""; // le numéro de volume est déjà dans le titre ; l'ordre de la série est sur sa page
  const en = enDe(n);
  const q = resultat.plein && resultat.termes.length ? "?q=" + encodeURIComponent(resultat.termes.join(" ")) : "";
  return `<li><a class="fiche-lien" href="#/o/${encodeURIComponent(r[0])}${q}" data-n="${n}">
<span class="l-titre">${vol}${esc(titreDe(n))}${en ? `<span class="l-en" lang="en">${esc(en)}</span>` : ""}</span>${fr}
<span class="l-meta">${meta.join('<span class="sep">·</span>')}</span>${resultat.plein ? `<p class="l-extrait" data-extrait="${n}"></p>` : ""}</a></li>`;
}
function dessinerListe(reinit) {
  const ol = $("#liste");
  const { liste } = resultat;
  if (reinit) pageListe = 0;
  else if (reinit === false) return; // ancien appel « afficher la suite » : la pagination le remplace
  const debut = pageListe * PAS, fin = Math.min(liste.length, debut + PAS);
  ol.innerHTML = liste.slice(debut, fin).map(ligneHtml).join("");
  ol.start = debut + 1;
  if (resultat.plein) for (let k = debut; k < fin; k++) remplirExtrait(liste[k]);
  affiches = fin;
  dessinerPagination();
  if (reinit) {
    const n = liste.length;
    let txt = `<strong>${nf.format(n)}</strong> ${n > 1 ? "œuvres" : "œuvre"}`;
    if (resultat.ignores?.length) txt += ` <span class="ign">· mots trop courants ignorés : ${esc(resultat.ignores.join(", "))}</span>`;
    $("#compte").innerHTML = txt;
    $("#voir-resultats").textContent = n ? `Voir ${pluriel(n, "œuvre", "œuvres")}` : "Aucune œuvre";
    const vide = $("#vide");
    vide.hidden = n > 0;
    if (!n) {
      vide.innerHTML = etat.q && etat.mode === "t"
        ? `Aucun titre ne correspond. <button type="button" class="puce" data-mode-x>${ico("search")}Chercher dans les textes</button>`
        : FACETTES.some((k) => etat.f[k].size) ? `Aucune œuvre ne correspond. <button type="button" class="puce" data-tout-effacer>Retirer les filtres</button>` : "Aucune œuvre ne correspond.";
    }
  }
}
function dessinerPagination() {
  const nav = $("#pagination"); if (!nav) return;
  const pages = Math.ceil(resultat.liste.length / PAS);
  nav.hidden = pages <= 1;
  if (pages <= 1) { nav.innerHTML = ""; return; }
  nav.innerHTML = `<button type="button" class="bouton-trait" data-page="${pageListe - 1}"${pageListe ? "" : " disabled"}>${ico("chevron-left")}<span>Précédente</span></button>
<span class="page-pos" aria-live="polite">Page ${nf.format(pageListe + 1)} sur ${nf.format(pages)}</span>
<button type="button" class="bouton-trait" data-page="${pageListe + 1}"${pageListe + 1 < pages ? "" : " disabled"}><span>Suivante</span>${ico("chevron-right")}</button>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("#pagination [data-page]"); if (!b || b.disabled) return;
  pageListe = +b.dataset.page;
  dessinerListe(null);
  $("#compte")?.scrollIntoView({ block: "start" });
});
function installerObservateur() {
  observateur = new IntersectionObserver((e) => {
    if (e[0].isIntersecting && vueActuelle === "vue-catalogue" && affiches < resultat.liste.length) dessinerListe(false);
  }, { rootMargin: "800px" });
  observateur.observe($("#sentinelle"));
}

// Extraits de la recherche plein texte (le texte de l'œuvre est chargé pour l'occasion)
const fileExtraits = [];
let extraitsEnCours = 0;
function remplirExtrait(n) { fileExtraits.push(n); pomperExtraits(); }
function pomperExtraits() {
  while (extraitsEnCours < 4 && fileExtraits.length) {
    const n = fileExtraits.shift();
    const el = $(`[data-extrait="${n}"]`);
    if (!el) continue;
    extraitsEnCours++;
    const termes = resultat.termes;
    chargerOeuvre(n).then((o) => {
      if (o) el.innerHTML = extrait(o, termes);
    }).catch(() => {}).finally(() => { extraitsEnCours--; pomperExtraits(); });
  }
}
const textesBruts = new WeakMap();
function brutDe(t) {
  if (textesBruts.has(t)) return textesBruts.get(t);
  const tmp = document.createElement("div");
  tmp.innerHTML = t.html.replace(/<\/(p|div|h\d|li)>|<br>/g, " $&").replace(/<section class="footnotes">[\s\S]*$/, "");
  for (const x of tmp.querySelectorAll(".illus")) x.remove();
  const s = tmp.textContent.replace(/\s+/g, " ").trim();
  textesBruts.set(t, s);
  return s;
}
// Normalisation caractère par caractère, avec la table des positions d'origine (pour surligner)
function normaliserAvecPositions(s) {
  let out = "";
  const pos = [];
  for (let i = 0; i < s.length; i++) {
    const n = normaliser(s[i]);
    for (let k = 0; k < n.length; k++) { out += n[k]; pos.push(i); }
  }
  pos.push(s.length);
  return { out, pos };
}
function trouver(s, termes) {
  const { out, pos } = normaliserAvecPositions(s);
  const res = [];
  for (const t of termes) {
    const re = new RegExp("(?<![a-z0-9])" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    let m;
    while ((m = re.exec(out))) {
      let fin = m.index + t.length;
      // étendre au mot entier (recherche par préfixe)
      while (fin < out.length && /[a-z0-9]/.test(out[fin])) fin++;
      res.push([pos[m.index], pos[fin]]);
    }
  }
  return res.sort((a, b) => a[0] - b[0]);
}
function extrait(o, termes) {
  const textes = Object.values(o.textes).sort((a, b) => (a.langue === "fr" ? -1 : 1) - (b.langue === "fr" ? -1 : 1));
  for (const t of textes) {
    const s = brutDe(t);
    const occ = trouver(s, termes);
    if (!occ.length) continue;
    const [a] = occ[0];
    let d = Math.max(0, a - 90), f = Math.min(s.length, a + 170);
    if (d > 0) d = s.indexOf(" ", d) + 1;
    const morceau = occ.filter(([x, y]) => x >= d && y <= f);
    let h = d > 0 ? "… " : "", c = d;
    for (const [x, y] of morceau) { if (x < c) continue; h += esc(s.slice(c, x)) + "<mark>" + esc(s.slice(x, y)) + "</mark>"; c = y; }
    h += esc(s.slice(c, f)) + (f < s.length ? " …" : "");
    return `<span lang="${t.langue}">${h}</span>`;
  }
  return "";
}

/* ---------- Évènements du catalogue ---------- */
let minuteur = null;
function brancherCatalogue() {
  const q = $("#q");
  q.addEventListener("input", () => {
    etat.q = q.value;
    clearTimeout(minuteur);
    minuteur = setTimeout(() => { majUrl(); calculer(); }, etat.mode === "x" ? 280 : 60);
  });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { clearTimeout(minuteur); majUrl(); calculer(); } });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && vueActuelle === "vue-catalogue" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) { e.preventDefault(); q.focus(); }
    if (e.key === "Escape") fermerFiltres();
  });
  for (const b of $$(".bascule [data-mode]")) b.addEventListener("click", () => changerMode(b.dataset.mode));
  $("#tri").addEventListener("change", (e) => { etat.tri = e.target.value; majUrl(); calculer(); });
  $("#ouvrir-filtres").addEventListener("click", () => document.body.classList.add("filtres-ouverts"));
  $("#fermer-filtres").addEventListener("click", fermerFiltres);
  $("#voir-resultats").addEventListener("click", fermerFiltres);
  const vue = $("#vue-catalogue");
  vue.addEventListener("change", (e) => {
    const c = e.target.closest("input[data-f]");
    if (!c) return;
    const k = c.dataset.f, i = +c.dataset.i;
    if (c.checked) etat.f[k].add(i); else etat.f[k].delete(i);
    // cocher un parent rend ses enfants cochés inutiles
    if (k === "sujet" && c.checked) for (const s of [...etat.f.sujet]) { let x = I.sujets[s].parent; while (x >= 0) { if (x === i) etat.f.sujet.delete(s); x = I.sujets[x].parent; } }
    majUrl(); calculer();
  });
  vue.addEventListener("input", (e) => {
    if (e.target.id === "champ-auteur") { etat.rechercheAuteur = e.target.value; dessinerFacettes(resultat.cand); }
  });
  vue.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.deplier) {
      const k = t.dataset.deplier;
      if (etat.ouverts.has(k)) etat.ouverts.delete(k); else etat.ouverts.add(k);
      dessinerFacettes(resultat.cand);
      $(`[data-deplier="${k}"]`)?.focus();
    } else if (t.dataset.effacer) { const k = t.dataset.effacer; etat.f[k].clear(); if (k === "jeu") etat.f.contenu.clear(); majUrl(); calculer(); }
    else if (t.dataset.retirer) { const [k, i] = t.dataset.retirer.split(":"); etat.f[k].delete(+i); majUrl(); calculer(); }
    else if (t.hasAttribute("data-tout-effacer")) { for (const k of FACETTES) etat.f[k].clear(); majUrl(); calculer(); }
    else if (t.hasAttribute("data-plus-auteurs")) { etat.plusAuteurs = true; dessinerFacettes(resultat.cand); }
    else if (t.dataset.suggestion) { const [k, i] = t.dataset.suggestion.split(":"); etat.f[k].add(+i); etat.q = ""; $("#q").value = ""; majUrl(); calculer(); }
    else if (t.hasAttribute("data-mode-x")) changerMode("x");
  });
}
function changerMode(m) {
  etat.mode = m;
  for (const b of $$(".bascule [data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === m));
  $("#q").placeholder = m === "x" ? "Un mot, un nom, une phrase…" : "Titre, auteur, série…";
  majUrl(); calculer();
  $("#q").focus();
}
function fermerFiltres() { document.body.classList.remove("filtres-ouverts"); }

/* ====================================================================== */
/* Lecteur                                                                 */
/* ====================================================================== */
const SITES = { uesp: "UESP", fandomfr: "Wiki The Elder Scrolls FR", "fichiers-online": "Fichiers du jeu Online", autre: "Autre source" };
const BADGES = {
  officiel: ["officiel", "Français officiel"],
  fan: ["fan", "Traduction de fans"],
  "non-officiel-projet": ["projet", "Traduction non officielle"],
};
const lect = {
  n: -1, o: null, v: 0,
  langue: stocke.lire("bt-langue", "fr"),
  taille: parseFloat(stocke.lire("bt-taille", "1.2")) || 1.2,
  diff: null, // clé de texte comparée
  q: "",
};
document.documentElement.style.setProperty("--taille-texte", lect.taille + "rem");

const libJeu = (code) => I.jeuParCode.get(code)?.lib || code;
function libVersion(v, o) {
  // libellé court d'une version : le jeu ; s'il a plusieurs versions, leur contenu ou, à défaut, un numéro
  const memes = o.versions.filter((x) => x.jeu === v.jeu);
  if (memes.length < 2) return libJeu(v.jeu);
  const c = v.contenu && v.contenu !== "base" ? I.contenus.find((x) => x.code === v.contenu && I.jeux[x.jeu].code === v.jeu)?.lib : null;
  const cs = memes.map((x) => x.contenu || "");
  if (c && cs.filter((x) => x === v.contenu).length === 1) return libJeu(v.jeu) + " · " + c;
  return libJeu(v.jeu) + " " + (memes.indexOf(v) + 1);
}

async function ouvrirOeuvre(id, p) {
  const n = I.parId.get(id);
  const vue = $("#vue-lecteur");
  if (n === undefined) {
    vue.innerHTML = `<div class="lecteur"><p class="vide">Cette œuvre n'est pas dans la bibliothèque.<br><a href="#/">Retour au catalogue</a></p></div>`;
    return;
  }
  lect.q = p.get("q") || "";
  const changement = lect.n !== n;
  if (changement) {
    lect.n = n; lect.diff = null;
    vue.innerHTML = `<div class="lecteur"><div class="titre-oeuvre"><h1>${esc(titreDe(n))}</h1></div></div>`;
    document.title = titreDe(n) + " · Bibliothèque de Tamriel";
    scrollTo(0, 0);
  }
  let o;
  try { o = await chargerOeuvre(n); } catch { vue.innerHTML = `<div class="lecteur"><p class="vide">Le texte de cette œuvre est introuvable (data/o/${n}.js).</p></div>`; return; }
  if (lect.n !== n) return;
  lect.o = o;
  const v = p.get("v");
  lect.v = v !== null && o.versions[+v] ? +v : versionParDefaut(o);
  dessinerLecteur();
  if (lect.q && changement) surlignerRecherche();
}
// Version ouverte par défaut : celle qui porte les textes « principal » de la fiche, en évitant les
// extraits et le contenu coupé ; à égalité, la plus récente.
function versionParDefaut(o) {
  let mieux = o.versions.length - 1, note = -99;
  o.versions.forEach((v, i) => {
    const s = (v.texte_en && v.texte_en === o.principal?.en ? 2 : 0) + (o.principal?.fr && v.texte_fr === o.principal.fr ? 2 : 0)
      + (v.texte_fr ? 1 : 0) - (v.extrait ? 5 : 0) - (v.coupe ? 2 : 0); // un extrait ne passe jamais devant un texte complet
    if (s >= note) { note = s; mieux = i; }
  });
  return mieux;
}

function textesDeVersion(o, v) {
  const en = v.texte_en || o.principal?.en || null;
  let fr = v.texte_fr || null, frAilleurs = null;
  if (!fr && o.principal?.fr) { fr = o.principal.fr; frAilleurs = o.versions.find((x) => x.texte_fr === fr) || null; }
  return { en, fr, frAilleurs };
}

function dessinerLecteur() {
  const o = lect.o, n = lect.n, r = I.o[n];
  const v = o.versions[lect.v];
  const { en, fr, frAilleurs } = textesDeVersion(o, v);
  let langue = lect.langue;
  if (!fr) langue = "en";
  if (!en && langue !== "fr") langue = "fr";
  const tFr = fr ? o.textes[fr] : null, tEn = en ? o.textes[en] : null;
  // en-tête
  const s = r[4] >= 0 ? I.series[r[4]] : null;
  const posSerie = s ? s.volumes.indexOf(n) : -1;
  const titre = o.titre_fr || o.titre_en;
  const titreV = (langue === "en" ? v.titre_en : v.titre_fr) || null;
  const badge = tFr ? BADGES[tFr.statut] || BADGES.fan : null;
  const reperes = [];
  if (badge) reperes.push(`<span class="badge ${badge[0]}">${ico(badge[0] === "officiel" ? "check" : "languages")}${badge[1]}</span>`);
  else reperes.push(`<span class="badge absent">Pas de traduction française</span>`);
  if (r[6] >= 0) reperes.push(`<a class="puce" href="#/?type=${I.types[r[6]].code}">${esc(I.types[r[6]].lib)}</a>`);
  if (r[8] >= 0) reperes.push(`<a class="puce" href="#/?epoque=${I.epoques[r[8]].code}">${esc(I.epoques[r[8]].lib)}</a>`);
  const auteur = r[3] >= 0 ? I.auteurs[r[3]] : null;
  const h = [];
  h.push(`<div class="lecteur">`);
  h.push(`<button type="button" class="retour" data-retour>${ico("arrow-left")}Catalogue</button>`);
  h.push(`<header class="titre-oeuvre">`);
  if (s) h.push(`<a class="ligne-serie" href="#/serie/${encodeURIComponent(s.id)}">${esc(s.titre)} · volume ${posSerie + 1} sur ${s.volumes.length}</a>`);
  h.push(`<h1>${esc(titre)}</h1>`);
  if (o.titre_fr && o.titre_en !== o.titre_fr) h.push(`<p class="t-en" lang="en">${esc(o.titre_en)}</p>`);
  h.push(auteur ? `<p class="t-auteur">par <a href="#/?auteur=${r[3]}">${esc(auteur.fr)}</a></p>` : `<p class="t-auteur" style="color:var(--encre-3);font-style:italic">Auteur inconnu</p>`);
  h.push(`<div class="filet-orne" aria-hidden="true">✦</div>`);
  h.push(`<div class="t-reperes">${reperes.join("")}</div>`);
  h.push(`</header>`);
  // barre : versions, langue, taille
  // jusqu'à 6 versions : des boutons (une liste déroulante sur téléphone au-delà de 3) ; au-delà : la liste
  const choix = `<label class="visuel-cache" for="choix-version">Version</label><select id="choix-version">${o.versions.map((x, i) => `<option value="${i}"${i === lect.v ? " selected" : ""}>${esc(libVersion(x, o))}</option>`).join("")}</select>`;
  const versions = o.versions.length > 1
    ? (o.versions.length > 6
      ? `<div class="versions">${choix}</div>`
      : `<div class="versions${o.versions.length > 3 ? " beaucoup" : ""}" role="group" aria-label="Version du jeu">${o.versions.map((x, i) => `<button type="button" data-version="${i}" aria-pressed="${i === lect.v}" title="${esc(x.titre_fr || x.titre_en)}">${esc(libVersion(x, o))}</button>`).join("")}${o.versions.length > 3 ? choix : ""}</div>`)
    : `<div class="versions"><span class="version-seule">${esc(libVersion(v, o))}</span></div>`;
  h.push(`<div class="barre">${versions}<span class="sep-v"></span>
<div class="bascule" role="group" aria-label="Langue">
<button type="button" data-langue="fr" aria-pressed="${langue === "fr"}"${fr ? "" : " disabled"}>FR</button>
<button type="button" data-langue="en" aria-pressed="${langue === "en"}"${en ? "" : " disabled"}>EN</button>
<button type="button" data-langue="2" aria-pressed="${langue === "2"}"${fr && en ? "" : " disabled"} title="Côte à côte">${ico("columns-2")}<span class="visuel-cache">Côte à côte</span></button>
</div>
<span class="taille"><button type="button" class="bouton-ico" data-taille="-1" aria-label="Texte plus petit">${ico("a-arrow-down")}</button><button type="button" class="bouton-ico" data-taille="1" aria-label="Texte plus grand">${ico("a-arrow-up")}</button></span></div>`);
  // texte(s)
  h.push(`<div class="corps"><div class="page-texte">`);
  if (v.coupe || o.coupe) h.push(`<p class="avis coupe">Contenu coupé : présent dans les fichiers du jeu, absent du jeu final.</p>`);
  if (lect.diff) h.push(htmlDiff(o, v, langue === "fr" ? fr : en));
  else {
    const avisFr = [];
    if (langue !== "en" && frAilleurs && frAilleurs !== v) avisFr.push(`Pas de français pour ${esc(libVersion(v, o))} : voici celui de ${esc(libVersion(frAilleurs, o))}.`);
    if (langue !== "en" && tFr?.jeu_incertain) avisFr.push(`On ne sait pas de quel jeu vient ce texte français.`);
    if (langue !== "en" && tFr?.incomplet) avisFr.push(`Texte français incomplet à la source.`);
    if (avisFr.length) h.push(`<p class="avis">${avisFr.join(" ")}</p>`);
    // Lettrine du français (MISE_EN_PAGE § 3.7) : si l'anglais de cette version en a une et si le français
    // commence par un paragraphe ; pas quand ce paragraphe s'ouvre sur une ligne courte (un titre suivi d'un saut).
    const lettrineFr = tEn && tFr && /^(<div class="entete">[\s\S]*?<\/div>\n?)?<p><span class="lettrine">/.test(tEn.html)
      && tFr.html.startsWith("<p>") && !/^<p>[^<]{0,60}<br>/.test(tFr.html);
    const manuscrite = v.police === "manuscrite" ? " manuscrite" : "";
    const bloc = (t, l, lettrine) => `<div class="texte${manuscrite}${lettrine ? " lettrine-fr" : ""}" lang="${l}">${t.html}</div>`;
    if (langue === "2") {
      h.push(`<div class="colonnes deux"><div class="colonne"><p class="langue">Français</p>${bloc(tFr, "fr", lettrineFr)}</div><div class="colonne"><p class="langue">English</p>${bloc(tEn, "en")}</div></div>`);
    } else {
      const t = langue === "fr" ? tFr : tEn;
      h.push(`<div class="colonnes"><div class="colonne">${t ? bloc(t, langue, langue === "fr" && lettrineFr) : `<p class="vide">Aucun texte.</p>`}<p class="fin" aria-hidden="true">⁂</p></div></div>`);
    }
  }
  h.push(`</div>`);
  h.push(`<aside class="marge" aria-label="Cette version dans le jeu">${htmlMarge(o, v, langue, { en, fr })}</aside>`);
  h.push(`</div>`);
  // navigation dans la série
  if (s && s.volumes.length > 1) {
    const prec = s.volumes[posSerie - 1], suiv = s.volumes[posSerie + 1];
    h.push(`<nav class="navserie" aria-label="Volumes de la série">
${prec !== undefined ? `<a href="#/o/${encodeURIComponent(I.o[prec][0])}" rel="prev">${ico("chevron-left")}<span>${esc(titreDe(prec))}</span></a>` : "<span></span>"}
<a class="milieu" href="#/serie/${encodeURIComponent(s.id)}">${posSerie + 1} / ${s.volumes.length}</a>
${suiv !== undefined ? `<a class="suiv" href="#/o/${encodeURIComponent(I.o[suiv][0])}" rel="next"><span>${esc(titreDe(suiv))}</span>${ico("chevron-right")}</a>` : "<span></span>"}
</nav>`);
  }
  h.push(`</div>`);
  const vue = $("#vue-lecteur");
  vue.innerHTML = h.join("");
  if (langue !== lect.langue) { /* langue imposée par l'absence de texte : on ne change pas la préférence */ }
}

function htmlMarge(o, v, langue, { en, fr }) {
  const h = [];
  const dl = [];
  const jeu = libJeu(v.jeu);
  const parent = I.jeuParCode.get(v.jeu)?.parent;
  dl.push(`<dt>Jeu</dt><dd>${esc(parent >= 0 ? I.jeux[parent].lib + " · " + jeu : jeu)}</dd>`);
  const cont = v.contenu && v.contenu !== "base" ? I.contenus.find((x) => x.code === v.contenu && I.jeux[x.jeu].code === v.jeu)?.lib || v.contenu : null;
  if (cont) dl.push(`<dt>Contenu</dt><dd>${esc(cont)}</dd>`);
  if (v.collection) dl.push(`<dt>Collection</dt><dd lang="en">${esc(v.collection)}</dd>`);
  if (v.zone) dl.push(`<dt>Zone</dt><dd lang="en">${esc(v.zone)}</dd>`);
  const titreJeu = [v.titre_fr, v.titre_en].filter(Boolean);
  if (titreJeu.length && (v.titre_fr || o.titre_fr) !== (o.titre_fr || o.titre_en) || (v.titre_en !== o.titre_en)) dl.push(`<dt>Titre dans ce jeu</dt><dd>${titreJeu.map((t, i) => `<span${i ? ' class="en" lang="en"' : ""}>${esc(t)}</span>`).join("<br>")}</dd>`);
  const lieux = v.ou_le_trouver?.fr?.length ? v.ou_le_trouver.fr : v.ou_le_trouver?.en || [];
  if (lieux.length) dl.push(`<dt>Où le trouver${v.ou_le_trouver?.fr?.length ? "" : ' <small>(en anglais)</small>'}</dt><dd><ul${v.ou_le_trouver?.fr?.length ? "" : ' lang="en"'}>${lieux.slice(0, 12).map((l) => `<li>${esc(l)}</li>`).join("")}${lieux.length > 12 ? `<li>et ${lieux.length - 12} autres lieux</li>` : ""}</ul></dd>`);
  if (v.quete) dl.push(`<dt>Quête</dt><dd lang="en">${esc(v.quete)}</dd>`);
  if (v.competence) dl.push(`<dt>Compétence</dt><dd>${esc(v.competence.fr || v.competence.en)}</dd>`);
  if (v.sort) dl.push(`<dt>Sort</dt><dd>${esc(v.sort.fr || v.sort.en)}</dd>`);
  if (v.extrait) dl.push(`<dt>Extrait</dt><dd>Ce jeu ne contient qu'une partie du texte.</dd>`);
  if (v.ids?.length) dl.push(`<dt>Identifiant</dt><dd class="ids">${v.ids.map(esc).join(", ")}</dd>`);
  h.push(`<section><h2>Dans ce jeu</h2><dl>${dl.join("")}</dl></section>`);
  // différences entre jeux
  const cle = langue === "fr" ? fr : en;
  const champ = langue === "fr" ? "texte_fr" : "texte_en";
  const autres = [];
  const vus = new Set([cle]);
  o.versions.forEach((x, i) => { if (x[champ] && !vus.has(x[champ])) { vus.add(x[champ]); autres.push([i, x]); } });
  if (autres.length && cle) {
    h.push(`<section><h2>Variantes</h2><p style="margin:0">Le texte ${langue === "fr" ? "français" : "anglais"} n'est pas le même dans tous les jeux.</p><div class="comparer">${autres.map(([i, x]) => `<button type="button" class="puce" data-comparer="${x[champ]}" aria-pressed="${lect.diff === x[champ]}">${ico("git-compare")}Comparer avec ${esc(libVersion(x, o))}</button>`).join("")}</div></section>`);
  }
  // œuvre : sujets, liens
  const r = I.o[lect.n];
  if (r[7].length) h.push(`<section><h2>Sujets</h2><div class="puces">${r[7].map((s) => `<a class="puce" href="#/?sujet=${I.sujets[s].code}">${esc(I.sujets[s].lib)}</a>`).join("")}</div></section>`);
  if (o.liens?.length) {
    const LIB = { "traduction-de": "Traduction de", "variante-de": "Variante de", "suite-de": "Suite de", "extrait-de": "Extrait de", "voir-aussi": "Voir aussi" };
    h.push(`<section><h2>Liens</h2><ul>${o.liens.map((l) => { const m = I.parId.get(l.id); return `<li>${LIB[l.type] || ""} ${m !== undefined ? `<a href="#/o/${encodeURIComponent(l.id)}">${esc(titreDe(m))}</a>` : esc(l.id)}</li>`; }).join("")}</ul></section>`);
  }
  // sources de cette version (et du texte français affiché)
  const idx = new Set(v.sources || []);
  for (const k of [en, fr]) if (k && o.textes[k]?.source !== undefined) idx.add(o.textes[k].source);
  const src = [...idx].map((i) => o.sources[i]).filter(Boolean);
  if (src.length) h.push(`<section><h2>Sources</h2><ul>${src.map((s) => `<li><a class="lien-ext" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(SITES[s.site] || s.site)}${ico("external-link")}</a><br><span style="font-size:.85em;color:var(--encre-3)">${esc(s.titre)}</span></li>`).join("")}</ul></section>`);
  return h.join("");
}

/* ---------- Différences entre deux textes (mots, algorithme de Myers) ---------- */
function jetons(t) {
  const tmp = document.createElement("div");
  tmp.innerHTML = t.html.replace(/<section class="footnotes">[\s\S]*$/, "").replace(/<\/(p|div|h\d|li)>|<br>/g, "$&\n");
  for (const x of tmp.querySelectorAll(".illus")) x.remove();
  const s = tmp.textContent.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
  return s.match(/\n+|[^\s]+\s*/g) || [];
}
function myers(a, b, maxD = 6000) {
  const N = a.length, M = b.length, MAX = Math.min(N + M, maxD);
  const ka = a.map((x) => x.trim()), kb = b.map((x) => x.trim());
  const V = new Int32Array(2 * MAX + 2); const traces = [];
  for (let d = 0; d <= MAX; d++) {
    traces.push(V.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && V[MAX + k - 1] < V[MAX + k + 1]) ? V[MAX + k + 1] : V[MAX + k - 1] + 1;
      let y = x - k;
      while (x < N && y < M && ka[x] === kb[y]) { x++; y++; }
      V[MAX + k] = x;
      if (x >= N && y >= M) {
        // remonter le chemin
        const ops = [];
        let cx = N, cy = M;
        for (let dd = d; dd > 0; dd--) {
          const Vp = traces[dd]; const kk = cx - cy;
          const prevK = kk === -dd || (kk !== dd && Vp[MAX + kk - 1] < Vp[MAX + kk + 1]) ? kk + 1 : kk - 1;
          const px = Vp[MAX + prevK], py = px - prevK;
          while (cx > px && cy > py) { ops.push(["=", a[--cx]]); cy--; }
          if (cx === px) ops.push(["+", b[--cy]]); else ops.push(["-", a[--cx]]);
        }
        while (cx > 0 && cy > 0) { ops.push(["=", a[--cx]]); cy--; }
        return ops.reverse();
      }
    }
  }
  return null;
}
function htmlDiff(o, v, cle) {
  const autre = lect.diff;
  const ta = o.textes[autre], tb = o.textes[cle];
  if (!ta || !tb) return "";
  const vA = o.versions.find((x) => x.texte_en === autre || x.texte_fr === autre);
  const ja = jetons(ta), jb = jetons(tb);
  const ops = myers(ja, jb);
  const tete = `<div class="diff-tete"><span><del>${esc(libVersion(vA, o))}</del> → <ins>${esc(libVersion(v, o))}</ins></span><button type="button" class="puce" data-comparer="">${ico("x")}Fermer la comparaison</button></div>`;
  const change = ops ? ops.filter((x) => x[0] !== "=").length : Infinity;
  // Textes trop différents (deux traductions, un extrait) : on les montre côte à côte plutôt qu'un mot à mot illisible
  if (change > 0.45 * (ja.length + jb.length)) {
    const raison = Math.min(ja.length, jb.length) < 0.6 * Math.max(ja.length, jb.length) ? "L'un des deux n'est qu'une partie du texte." : "Ce sont plutôt deux rédactions différentes.";
    return tete + `<p class="avis">Ces deux textes sont trop différents pour une comparaison mot à mot. ${raison}</p>
<div class="colonnes deux"><div class="colonne"><p class="langue">${esc(libVersion(vA, o))}</p><div class="texte" lang="${ta.langue}">${ta.html}</div></div><div class="colonne"><p class="langue">${esc(libVersion(v, o))}</p><div class="texte" lang="${tb.langue}">${tb.html}</div></div></div>`;
  }
  let h = "", cur = null, buf = "";
  const vider = () => { if (buf) h += cur === "+" ? `<ins>${esc(buf)}</ins>` : cur === "-" ? `<del>${esc(buf)}</del>` : esc(buf); buf = ""; };
  for (const [op, t] of ops) { if (op !== cur) { vider(); cur = op; } buf += t; }
  vider();
  const nb = ops.filter((x) => x[0] !== "=").length;
  return tete + `<div class="colonnes"><div class="colonne"><div class="diff" lang="${tb.langue}">${h}</div>${nb ? "" : `<p class="avis">Aucune différence de mots (seulement la mise en forme).</p>`}</div></div>`;
}

/* ---------- Surlignage des mots cherchés ---------- */
function surlignerRecherche() {
  const termes = motsDe(lect.q).filter((t) => !I.stop.has(t));
  if (!termes.length) return;
  let premier = null;
  for (const zone of $$("#vue-lecteur .texte")) {
    const marcheur = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT);
    const noeuds = [];
    while (marcheur.nextNode()) noeuds.push(marcheur.currentNode);
    for (const nd of noeuds) {
      const occ = trouver(nd.nodeValue, termes);
      if (!occ.length) continue;
      const frag = document.createDocumentFragment();
      let c = 0;
      for (const [a, b] of occ) {
        if (a < c) continue;
        frag.append(nd.nodeValue.slice(c, a));
        const m = document.createElement("mark"); m.textContent = nd.nodeValue.slice(a, b); frag.append(m);
        if (!premier) premier = m;
        c = b;
      }
      frag.append(nd.nodeValue.slice(c));
      nd.replaceWith(frag);
    }
  }
  if (premier) setTimeout(() => premier.scrollIntoView({ block: "center" }), 50);
}

/* ---------- Évènements du lecteur ---------- */
function brancherLecteur() {
  const vue = $("#vue-lecteur");
  vue.addEventListener("click", (e) => {
    // renvois internes du texte (ancres, notes) : ne pas toucher au routeur
    const a = e.target.closest('.texte a[href^="#"]');
    if (a && !a.getAttribute("href").startsWith("#/")) {
      e.preventDefault();
      const cible = document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1)));
      if (cible) { cible.scrollIntoView({ block: "center", behavior: "smooth" }); cible.classList.add("vise"); }
      return;
    }
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-retour")) {
      location.hash = dernierCatalogue || "#/";
    } else if (b.dataset.version !== undefined) {
      lect.v = +b.dataset.version; lect.diff = null;
      history.replaceState(null, "", `#/o/${encodeURIComponent(lect.o.id)}?v=${lect.v}`);
      dessinerLecteur();
    } else if (b.dataset.langue) {
      lect.langue = b.dataset.langue; lect.diff = null; stocke.ecrire("bt-langue", lect.langue); dessinerLecteur();
      if (lect.q) surlignerRecherche();
    } else if (b.dataset.taille) {
      lect.taille = Math.min(1.7, Math.max(0.95, +(lect.taille + 0.1 * +b.dataset.taille).toFixed(2)));
      document.documentElement.style.setProperty("--taille-texte", lect.taille + "rem");
      stocke.ecrire("bt-taille", String(lect.taille));
    } else if (b.dataset.comparer !== undefined) {
      lect.diff = b.dataset.comparer && lect.diff !== b.dataset.comparer ? b.dataset.comparer : null;
      if (lect.diff && lect.langue === "2") lect.langue = "fr";
      dessinerLecteur();
      $(".page-texte")?.scrollIntoView({ block: "start" });
    }
  });
  vue.addEventListener("change", (e) => {
    if (e.target.id === "choix-version") {
      lect.v = +e.target.value; lect.diff = null;
      history.replaceState(null, "", `#/o/${encodeURIComponent(lect.o.id)}?v=${lect.v}`);
      dessinerLecteur();
    }
  });
}
// Retour : revient au catalogue tel qu'on l'a laissé (filtres, recherche, position)
let dernierCatalogue = "#/";

/* ====================================================================== */
/* Séries                                                                  */
/* ====================================================================== */
let filtreSeries = "";
function pageSeries() {
  const vue = $("#vue-series");
  const q = normaliser(filtreSeries.trim());
  const liste = I.series.filter((s) => s.volumes.length && (!q || normaliser(s.titre + " " + s.en).includes(q)))
    .sort((a, b) => normaliser(a.titre).replace(/^(the|le|la|les|l')\s*/, "").localeCompare(normaliser(b.titre).replace(/^(the|le|la|les|l')\s*/, ""), "fr", { numeric: true }));
  document.title = "Séries · Bibliothèque de Tamriel";
  const jeuxDe = (s) => [...new Set(s.volumes.flatMap((n) => I.o[n][9]).filter((j) => I.jeux[j].parent < 0))].map((j) => I.jeux[j].lib);
  const lignes = liste.map((s) => `<li><a href="#/serie/${encodeURIComponent(s.id)}"><span><span class="s-titre">${esc(s.titre)}</span>${s.titre !== s.en ? `<span class="l-en" lang="en">${esc(s.en)}</span>` : ""}<span class="l-meta">${esc(jeuxDe(s).join(", "))}</span></span><span class="n"><span class="n-chiffre">${s.volumes.length}</span> ${s.volumes.length > 1 ? "volumes" : "volume"}</span></a></li>`).join("");
  if (!$("#filtre-series")) {
    vue.innerHTML = `${arcanaeumHtml()}<div class="page-series" id="toutes-series"><div class="series-gauche"><h1>Toutes les séries</h1><p class="sous">${pluriel(I.series.filter((s) => s.volumes.length).length, "série", "séries")}, dans l'ordre des volumes</p>
<input class="champ-auteur" id="filtre-series" type="search" placeholder="Chercher une série" aria-label="Chercher une série"></div><ul class="series-liste" id="series-liste"></ul></div>`;
    $("#filtre-series").addEventListener("input", (e) => { filtreSeries = e.target.value; pageSeries(); });
    arcanaeumBrancher();
  } else arcanaeumCadrer(false);
  $("#series-liste").innerHTML = lignes || `<li class="vide">Aucune série.</li>`;
}
/* ---------------------------------------------------------------------- */
/* L'Arcanaeum : la salle des séries, en point and click.
   Image officielle d'Online (« Coldharbour Arcanaeum Furnishing Pack », boutique à couronnes, UESP),
   agrandie ×2 par Real-ESRGAN pour rester nette au zoom. Chaque meuble range une famille de séries ;
   un clic fait voler la caméra jusqu'au meuble (transition en légère perspective), l'étagère s'ouvre à côté. */
const ARC = { W: 1600, H: 900, k: 1, tx: 0, ty: 0, ouvert: null, pret: false };
const ARC_MEUBLES = [
  // x, y, l, h en % de l'image ; jeux : séries dont le plus ancien jeu est l'un d'eux ; online : quart alphabétique des séries d'Online
  { id: "pile", nom: "La pile des anciens", x: 15.5, y: 64, l: 10.5, h: 11, jeux: ["arena", "daggerfall", "battlespire", "redguard", "shadowkey"] },
  { id: "morrowind", nom: "Morrowind", x: 9.5, y: 43, l: 11.5, h: 22, jeux: ["morrowind"] },
  { id: "oblivion", nom: "Oblivion", dedans: true, x: 21, y: 30, l: 12, h: 38, jeux: ["oblivion", "oblivion-mobile"] },
  { id: "online-1", nom: "Online", x: 31, y: 43, l: 9, h: 21, online: 0 },
  { id: "toutes", nom: "Toutes les séries", x: 40.5, y: 37.5, l: 14.5, h: 27, toutes: true },
  { id: "online-2", nom: "Online", x: 55.5, y: 43, l: 9, h: 21, online: 1 },
  { id: "skyrim", nom: "Skyrim", dedans: true, x: 64.5, y: 30, l: 10.5, h: 38, jeux: ["skyrim", "stormhold", "dawnstar"] },
  { id: "online-3", nom: "Online", x: 75, y: 43, l: 14, h: 22, online: 2 },
  { id: "online-4", nom: "Online", x: 69, y: 66.5, l: 10, h: 9, online: 3 },
];
const cleTri = (t) => normaliser(t).replace(/^(the|le|la|les|l')\s*/, "");
function arcanaeumRanger() {
  if (ARC.rang) return ARC.rang;
  const ordre = I.jeux.filter((j) => j.parent < 0).map((j) => j.i);
  const premier = (s) => { const js = new Set(s.volumes.flatMap((n) => I.jeuxAnc[n]).map((j) => (I.jeux[j].parent >= 0 ? I.jeux[j].parent : j))); return ordre.find((j) => js.has(j)); };
  const series = I.series.filter((s) => s.volumes.length).sort((a, b) => cleTri(a.titre).localeCompare(cleTri(b.titre), "fr", { numeric: true }));
  const rang = new Map(ARC_MEUBLES.map((m) => [m.id, []]));
  const online = [];
  for (const s of series) {
    const code = I.jeux[premier(s)]?.code;
    const m = ARC_MEUBLES.find((m) => m.jeux?.includes(code));
    if (m) rang.get(m.id).push(s); else online.push(s);
  }
  const q = Math.ceil(online.length / 4);
  for (let k = 0; k < 4; k++) {
    const part = online.slice(k * q, (k + 1) * q), m = ARC_MEUBLES.find((x) => x.online === k);
    rang.set(m.id, part);
    if (part.length) m.sous = `${part[0].titre.replace(/^(the|le|la|les|l')\s*/i, "")[0].toUpperCase()} – ${part[part.length - 1].titre.replace(/^(the|le|la|les|l')\s*/i, "")[0].toUpperCase()}`;
  }
  rang.set("toutes", series);
  return (ARC.rang = rang);
}
function arcanaeumHtml() {
  const rang = arcanaeumRanger();
  const zones = ARC_MEUBLES.map((m) => `<button type="button" class="arc-meuble${m.toutes ? " arc-toutes" : ""}${m.dedans ? " arc-dedans" : ""}" data-meuble="${m.id}" style="left:${m.x}%;top:${m.y}%;width:${m.l}%;height:${m.h}%" aria-label="${esc(m.nom)}${m.sous ? " " + m.sous : ""} : ${rang.get(m.id).length} séries"><span class="arc-nom"><span>${esc(m.nom)}</span>${m.sous ? `<em>${esc(m.sous)}</em>` : ""}<small>${rang.get(m.id).length} séries</small></span></button>`).join("");
  return `<section class="arcanaeum" id="arcanaeum" aria-label="L'Arcanaeum : la salle des séries">
<div class="arc-scene" id="arc-scene"><div class="arc-camera" id="arc-camera">
<img class="arc-image" src="assets/illus/arcanaeum-2880.webp" alt="Une bibliothèque de Coldharbour : rayonnages, deux tours à livres, un grand sceau au centre, une pile de livres et des coffres" width="1600" height="900" decoding="async">
${zones}</div>
<header class="salle-tete"><p class="surtitre">Séries</p><h1>L'Arcanaeum</h1><p class="arc-aide">Chaque meuble range une famille de séries. Choisis-en un.<span class="arc-aide-glisse"> Fais glisser la salle pour voir les autres.</span></p></header>
<p class="arc-credit">Image : « Coldharbour Arcanaeum Furnishing Pack », The Elder Scrolls Online (boutique à couronnes) · <a href="https://en.uesp.net/wiki/File:ON-crown_store-Coldharbour_Arcanaeum_Furnishing_Pack.jpg" target="_blank" rel="noopener">UESP</a> · agrandie ×2 pour le zoom</p>
<div class="arc-etagere" id="arc-etagere" hidden role="dialog" aria-labelledby="arc-etagere-titre">
<div class="arc-etagere-tete"><button type="button" class="arc-retour" data-arc-retour>${ico("arrow-left")}<span>La salle</span></button></div>
<h2 id="arc-etagere-titre"></h2><p class="arc-etagere-sous"></p><ol class="arc-livres" id="arc-livres"></ol></div>
</div></section>`;
}
function arcanaeumZone() { const sc = $("#arc-scene"); return sc ? { w: sc.clientWidth, h: sc.clientHeight, sc } : null; }
// cadrage de la salle : la bande des meubles (x 8–92 %, y 26–80 %) toujours entière, l'image couvre la scène quand c'est possible
function arcanaeumVueSalle() {
  const z = arcanaeumZone(); if (!z) return null;
  const bw = 0.84 * ARC.W, bh = 0.54 * ARC.H;
  const kBande = Math.min(z.w / bw, z.h / bh), kCouvre = Math.max(z.w / ARC.W, z.h / ARC.H);
  // écran en hauteur (téléphone, tablette) : la salle remplit la moitié de la hauteur et on la fait glisser du doigt
  ARC.glisse = z.h > z.w;
  const k = ARC.glisse ? Math.min(kCouvre, 0.6 * z.h / bh) : Math.max(Math.min(kBande, kCouvre * 1.3), Math.min(kCouvre, kBande));
  const cx = ARC.glisse ? ARC.cxGlisse ?? 0.5 * ARC.W : 0.5 * ARC.W, cy = 0.53 * ARC.H;
  let tx = z.w / 2 - cx * k, ty = z.h / 2 - cy * k;
  // pas de vide au bord si l'image est assez grande
  if (ARC.W * k >= z.w) tx = Math.min(0, Math.max(z.w - ARC.W * k, tx));
  if (ARC.H * k >= z.h) ty = Math.min(0, Math.max(z.h - ARC.H * k, ty));
  return { k, tx, ty };
}
function arcanaeumVueMeuble(m) {
  const z = arcanaeumZone(); if (!z) return null;
  const etroit = z.h > z.w;
  // grand écran : le meuble dans les 55 % de gauche, l'étagère à droite ; téléphone : le meuble en haut, l'étagère en bas
  const zw = etroit ? z.w : z.w * 0.55, zh = etroit ? z.h * 0.42 : z.h;
  const mw = (m.l / 100) * ARC.W, mh = (m.h / 100) * ARC.H;
  const base = arcanaeumVueSalle().k;
  const k = Math.min(zw * 0.82 / mw, zh * 0.8 / mh, base * 4);
  const cx = ((m.x + m.l / 2) / 100) * ARC.W, cy = ((m.y + m.h / 2) / 100) * ARC.H;
  return { k, tx: zw / 2 - cx * k, ty: zh / 2 - cy * k };
}
const arcT = (v) => `translate(${v.tx}px, ${v.ty}px) scale(${v.k})`;
function arcanaeumAller(v, anime = true) {
  const cam = $("#arc-camera"); if (!cam || !v) return Promise.resolve();
  const de = { k: ARC.k, tx: ARC.tx, ty: ARC.ty };
  Object.assign(ARC, v);
  // les étiquettes des meubles gardent une taille lisible quel que soit le zoom (au moins 0,85 × leur taille)
  cam.style.setProperty("--inv", String(Math.max(0.85, 1 / v.k)));
  const fin = arcT(v);
  if (!anime || matchMedia("(prefers-reduced-motion: reduce)").matches || !cam.animate) { cam.style.transform = fin; return Promise.resolve(); }
  // vol de caméra : on recule un peu et on s'incline pendant le trajet, puis on se pose (façon Google Maps, sans flou)
  const recul = Math.min(de.k, v.k) * 0.9;
  const mi = { k: recul, tx: (de.tx + v.tx) / 2 + ((de.k + v.k) / 2 - recul) * ARC.W / 2, ty: (de.ty + v.ty) / 2 + ((de.k + v.k) / 2 - recul) * ARC.H / 2 };
  const a = cam.animate([
    { transform: `perspective(1600px) ${arcT(de)} rotateX(0deg)` },
    { transform: `perspective(1600px) ${arcT(mi)} rotateX(7deg)`, offset: 0.45 },
    { transform: `perspective(1600px) ${fin} rotateX(0deg)` },
  ], { duration: 1150, easing: "cubic-bezier(.55, 0, .25, 1)" });
  cam.style.transform = fin;
  return a.finished.catch(() => {});
}
function arcanaeumCadrer(anime) {
  const m = ARC.ouvert && ARC_MEUBLES.find((x) => x.id === ARC.ouvert);
  arcanaeumAller(m ? arcanaeumVueMeuble(m) : arcanaeumVueSalle(), anime);
}
function arcanaeumOuvrir(id) {
  const m = ARC_MEUBLES.find((x) => x.id === id); if (!m) return;
  if (m.toutes) { const t = $("#toutes-series"); t?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); setTimeout(() => $("#filtre-series")?.focus({ preventScroll: true }), 500); return; }
  ARC.ouvert = id;
  const ar = $("#arcanaeum"); ar.dataset.ouvert = id;
  const series = arcanaeumRanger().get(id);
  const jeuxDe = (s) => [...new Set(s.volumes.flatMap((n) => I.o[n][9]).map((j) => (I.jeux[j].parent >= 0 ? I.jeux[j].parent : j)))].map((j) => I.jeux[j].lib);
  $("#arc-etagere-titre").textContent = m.nom;
  $(".arc-etagere-sous").textContent = `${m.sous ? m.sous + " · " : ""}${pluriel(series.length, "série", "séries")}`;
  $("#arc-livres").innerHTML = series.map((s) => `<li><a href="#/serie/${encodeURIComponent(s.id)}"><span class="arc-vol">${s.volumes.length}</span><span><span class="s-titre">${esc(s.titre)}</span>${s.titre !== s.en ? `<span class="l-en" lang="en">${esc(s.en)}</span>` : ""}<span class="l-meta">${esc(jeuxDe(s).join(", "))}</span></span></a></li>`).join("");
  const et = $("#arc-etagere"); et.hidden = false; et.scrollTop = 0;
  window.BTSons?.jouer("ouvre", 200);
  if (ARC.hdPrete && ARC.img) ARC.img.src = ARC.hd.src;
  arcanaeumAller(arcanaeumVueMeuble(m)).then(() => { if (ARC.ouvert === id) et.classList.add("visible"); });
  requestAnimationFrame(() => et.classList.add("visible"));
}
function arcanaeumFermer() {
  if (!ARC.ouvert) return;
  ARC.ouvert = null;
  const ar = $("#arcanaeum"); delete ar.dataset.ouvert;
  const et = $("#arc-etagere"); et.classList.remove("visible"); setTimeout(() => { if (!ARC.ouvert) et.hidden = true; }, 300);
  window.BTSons?.jouer("ferme", 200);
  arcanaeumAller(arcanaeumVueSalle()).then(() => { if (!ARC.ouvert && ARC.img) ARC.img.src = "assets/illus/arcanaeum-2880.webp"; });
}
function arcanaeumBrancher() {
  ARC.ouvert = null; ARC.cxGlisse = null;
  const ar = $("#arcanaeum"); if (!ar) return;
  // glisser pour parcourir la salle quand elle déborde (écran en hauteur)
  const sc = $("#arc-scene", ar), cam = $("#arc-camera", ar);
  let tenu = null, aGlisse = false;
  sc.addEventListener("pointerdown", (e) => {
    if (!ARC.glisse || ARC.ouvert || e.target.closest(".arc-etagere") || e.button > 0) return;
    tenu = { x: e.clientX, tx: ARC.tx, id: e.pointerId }; aGlisse = false;
  });
  sc.addEventListener("pointermove", (e) => {
    if (!tenu || e.pointerId !== tenu.id) return;
    const dx = e.clientX - tenu.x;
    if (!aGlisse && Math.abs(dx) < 8) return;
    if (!aGlisse) { aGlisse = true; sc.setPointerCapture(e.pointerId); sc.classList.add("glisse"); }
    const z = arcanaeumZone();
    ARC.tx = Math.min(0, Math.max(z.w - ARC.W * ARC.k, tenu.tx + dx));
    ARC.cxGlisse = (z.w / 2 - ARC.tx) / ARC.k;
    cam.style.transform = arcT(ARC);
  });
  const lacher = () => { if (!tenu) return; tenu = null; sc.classList.remove("glisse"); };
  sc.addEventListener("pointerup", lacher); sc.addEventListener("pointercancel", lacher);
  sc.addEventListener("click", (e) => { if (aGlisse) { e.stopPropagation(); e.preventDefault(); aGlisse = false; } }, true);
  ar.addEventListener("click", (e) => {
    const b = e.target.closest(".arc-meuble");
    if (b) { if (ARC.ouvert === b.dataset.meuble) return; arcanaeumOuvrir(b.dataset.meuble); return; }
    if (e.target.closest("[data-arc-retour]")) { arcanaeumFermer(); return; }
    if (ARC.ouvert && !e.target.closest(".arc-etagere") && e.target.closest(".arc-scene")) arcanaeumFermer();
  });
  // l'original (2880 px, net) sert pour la salle ; la version agrandie (5760 px) seulement de près, sur un meuble
  const img = $(".arc-image", ar);
  ARC.img = img; ARC.hd = new Image(); ARC.hdPrete = false;
  ARC.hd.onload = () => { ARC.hdPrete = true; if (ARC.ouvert) img.src = ARC.hd.src; };
  setTimeout(() => { ARC.hd.src = "assets/illus/arcanaeum-5760.webp"; }, 1200);
  arcanaeumAller(arcanaeumVueSalle(), false);
  if (!ARC.obs && window.ResizeObserver) { ARC.obs = new ResizeObserver(() => arcanaeumCadrer(false)); }
  ARC.obs?.disconnect(); ARC.obs?.observe($("#arc-scene"));
}
addEventListener("keydown", (e) => { if (e.key === "Escape" && ARC.ouvert && vueActuelle === "vue-series") arcanaeumFermer(); });

function pageSerie(id) {
  const vue = $("#vue-series");
  const s = I.serieParId.get(id);
  if (!s) { vue.innerHTML = `<div class="page-series"><p class="vide">Série inconnue. <a href="#/series">Toutes les séries</a></p></div>`; return; }
  document.title = s.titre + " · Bibliothèque de Tamriel";
  const vols = s.volumes.map((n, k) => {
    const r = I.o[n]; const st = I.statutsFr[r[11]];
    return `<li><a href="#/o/${encodeURIComponent(r[0])}"><span class="num">${k + 1}</span><span><span class="l-titre">${esc(titreDe(n))}</span>${enDe(n) ? `<span class="l-en" lang="en">${esc(enDe(n))}</span>` : ""}</span>${st.court ? `<span class="etiquette ${st.cls}" title="${esc(st.lib)}">${st.court}</span>` : "<span></span>"}</a></li>`;
  }).join("");
  vue.innerHTML = `<div class="page-series"><a class="retour" href="#/series">${ico("arrow-left")}Séries</a>
<h1>${esc(s.titre)}</h1>${s.titre !== s.en ? `<p class="sous" lang="en">${esc(s.en)}</p>` : `<p class="sous"></p>`}
<ol class="volumes">${vols}</ol></div>`;
}

/* ====================================================================== */
/* Démarrage                                                               */
/* ====================================================================== */
let demarre = false;
function demarrer() {
  if (demarre || !BT.donnees) return;
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", demarrer, { once: true }); return; }
  demarre = true;
  const t0 = performance.now();
  preparer();
  $("#pied-echantillon").hidden = !BT.donnees.echantillon;
  brancherCatalogue();
  brancherLecteur();
  installerObservateur();
  window.addEventListener("hashchange", () => {
    router();
  });
  router();
  window.__btPret = performance.now() - t0;
  document.documentElement.dataset.pret = "1";
  dispatchEvent(new Event("bt-pret"));
}

/* ====================================================================== */
/* Livre : le texte d'une œuvre est lu en pages qui se tournent (deux pages sur grand écran, une sur mobile) */
const LIVRE = { cur: null };
const MOUVEMENT_REDUIT = matchMedia("(prefers-reduced-motion: reduce)");

// Instant (0 à 1) où une courbe cubic-bezier(x1,y1,x2,y2) atteint la moitié de sa progression, c'est-à-dire la feuille à 90°.
function tempsMiRotation([x1, y1, x2, y2]) {
  const b = (s, a, c) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * c + s * s * s;
  let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (b(m, y1, y2) < 0.5) lo = m; else hi = m; }
  return Math.min(0.95, Math.max(0.05, b((lo + hi) / 2, x1, x2)));
}

class Livre {
  constructor(el, flux) {
    this.el = el; this.flux = flux; this.vue = el.querySelector(".livre-vue"); this.fen = el.querySelector(".livre-fenetre");
    this.s = 0; this.anim = false; this.fraction = 0;
    this.pos = el.querySelector(".livre-pos");
    this.prec = el.querySelector(".livre-prec"); this.suiv = el.querySelector(".livre-suiv");
    for (const b of el.querySelectorAll(".livre-prec, .livre-bord.g")) b.addEventListener("click", () => this.tourner(-1));
    for (const b of el.querySelectorAll(".livre-suiv, .livre-bord.d")) b.addEventListener("click", () => this.tourner(1));
    let x0 = null;
    this.vue.addEventListener("pointerdown", (e) => { x0 = e.clientX; });
    this.vue.addEventListener("pointerup", (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 60) this.tourner(e.clientX < x0 ? 1 : -1); x0 = null; });
    this.ro = new ResizeObserver(() => { if (!document.contains(this.el)) return this.ro.disconnect(); if (this.largeur !== this.el.clientWidth) this.mesurer(true); });
    this.ro.observe(this.el);
    // renvois internes (livres-jeux, notes) : on tourne jusqu'à la page de la cible au lieu de défiler
    this.flux.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || a.getAttribute("href").startsWith("#/")) return;
      e.preventDefault(); e.stopPropagation();
      const c = document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1)));
      if (c) this.montrer(c);
    });
    this.mesurer(false);
    LIVRE.cur = this;
    // mot cherché : ouvrir le livre à la page du premier surlignage
    setTimeout(() => { const m = this.flux.querySelector("mark"); if (m && this.s === 0 && document.contains(this.el)) this.montrer(m, true); }, 350);
  }

  // Calcule la taille du livre, répartit le texte en colonnes (une colonne = une page) et compte les pages.
  mesurer(garder) {
    if (garder && this.nbSpreads > 1) this.fraction = this.s / (this.nbSpreads - 1);
    this.largeur = this.el.clientWidth;
    const dispo = Math.max(280, this.largeur - 28);
    this.double = dispo >= 760;
    const S = this.double ? Math.min(dispo, 1080) : Math.min(dispo, 560);
    const H = Math.max(460, Math.min(innerHeight - 200, 780));
    const pad = this.double ? 44 : 26;
    const Wp = this.double ? S / 2 : S, Wc = Wp - 2 * pad, G = 2 * pad, Hc = H - 2 * pad - 14;
    Object.assign(this, { S, H, pad, Wp, Wc, G, Hc });
    this.el.classList.toggle("simple", !this.double);
    this.vue.style.cssText = `--S:${S}px;--H:${H}px;--pad:${pad}px;width:${S}px;height:${H}px`;
    Object.assign(this.fen.style, { left: pad + "px", top: pad + "px", width: S - 2 * pad + "px", height: Hc + "px" });
    Object.assign(this.flux.style, { height: Hc + "px", width: S - 2 * pad + "px", columnCount: this.double ? 2 : 1, columnGap: G + "px", columnFill: "auto", transform: "" });
    const colonnes = Math.max(1, Math.round((this.flux.scrollWidth + G) / (Wc + G)));
    this.nbCols = colonnes; this.parSpread = this.double ? 2 : 1;
    this.nbSpreads = Math.max(1, Math.ceil(colonnes / this.parSpread));
    this.aller(Math.min(this.nbSpreads - 1, Math.round(this.fraction * (this.nbSpreads - 1))));
  }

  // spread qui contient un élément du texte (le rectangle du flux suit sa translation, l'écart donne la colonne)
  montrer(el, sansAnim) {
    const x = el.getBoundingClientRect().left - this.flux.getBoundingClientRect().left;
    const s = Math.min(this.nbSpreads - 1, Math.floor(Math.floor((x + 2) / (this.Wc + this.G)) / this.parSpread));
    el.classList.add("vise");
    if (s === this.s) return;
    if (sansAnim) this.aller(s); else this.tourner(s > this.s ? 1 : -1, s);
  }

  nums(s) { // numéros de pages (colonne = page) pour un spread
    const a = s * this.parSpread + 1, b = a + 1;
    return this.double ? [a <= this.nbCols ? a : "", b <= this.nbCols ? b : ""] : [a, ""];
  }

  majPieds(s) {
    const [g, d] = this.nums(s);
    this.el.querySelector(".livre-num.g").textContent = g; this.el.querySelector(".livre-num.d").textContent = d;
    this.pos.textContent = this.double && d !== "" ? `Pages ${g}–${d} sur ${this.nbCols}` : `Page ${g} sur ${this.nbCols}`;
    this.prec.disabled = s <= 0; this.suiv.disabled = s >= this.nbSpreads - 1;
    this.el.querySelector(".livre-bord.g").hidden = s <= 0; this.el.querySelector(".livre-bord.d").hidden = s >= this.nbSpreads - 1;
  }

  aller(s) {
    this.s = s; this.fraction = this.nbSpreads > 1 ? s / (this.nbSpreads - 1) : 0;
    this.flux.style.transform = `translateX(${-s * this.S}px)`;
    this.majPieds(s);
  }

  // copie du texte, décalée sur le spread voulu (pour la feuille qui se tourne)
  copie(s, decalage) {
    const f = this.fen.cloneNode(true); f.classList.add("snap");
    f.style.left = this.pad + decalage + "px";
    const fl = f.querySelector(".livre-flux"); fl.style.transform = `translateX(${-s * this.S}px)`; fl.style.willChange = "auto";
    return f;
  }
  pied(n, cote) { const e = document.createElement("span"); e.className = "livre-num " + cote; e.textContent = n; return e; }
  calque(cls, gauche, largeur) { const c = document.createElement("div"); c.className = cls; Object.assign(c.style, { left: gauche + "px", width: largeur + "px" }); return c; }

  tourner(dir, cible) {
    const nw = cible ?? this.s + dir;
    if (this.anim || nw < 0 || nw >= this.nbSpreads) return;
    if (MOUVEMENT_REDUIT.matches) { this.aller(nw); return; }
    this.anim = true;
    const old = this.s, { Wp, S } = this, fin = [];
    const [og, od] = this.nums(old), [ng, nd] = this.nums(nw);
    const feuille = document.createElement("div"); feuille.className = "livre-feuille " + (dir > 0 ? "avant" : "arriere");
    const av = document.createElement("div"), ar = document.createElement("div"); av.className = "face av"; ar.className = "face ar";
    if (this.double) {
      if (dir > 0) { // la page de droite se tourne vers la gauche
        const calque = this.calque("livre-calque", 0, Wp); calque.append(this.copie(old, 0), this.pied(og, "g")); fin.push(calque);
        Object.assign(feuille.style, { left: Wp + "px", width: Wp + "px", transformOrigin: "left center" });
        av.append(this.copie(old, -Wp), this.pied(od, "d")); ar.append(this.copie(nw, 0), this.pied(ng, "g"));
      } else { // la page de gauche se tourne vers la droite
        const calque = this.calque("livre-calque", Wp, Wp); calque.append(this.copie(old, -Wp), this.pied(od, "d")); fin.push(calque);
        Object.assign(feuille.style, { left: "0px", width: Wp + "px", transformOrigin: "right center" });
        av.append(this.copie(old, 0), this.pied(og, "g")); ar.append(this.copie(nw, -Wp), this.pied(nd, "d"));
      }
      this.flux.style.transform = `translateX(${-nw * S}px)`; // dessous : le nouveau spread
    } else {
      Object.assign(feuille.style, { left: "0px", width: S + "px", transformOrigin: "left center" });
      if (dir > 0) { av.append(this.copie(old, 0), this.pied(og, "g")); this.flux.style.transform = `translateX(${-nw * S}px)`; }
      else { av.append(this.copie(nw, 0), this.pied(ng, "g")); }
    }
    feuille.append(av, ar); this.vue.append(...fin, feuille);
    this.vue.classList.add("tourne");
    this.majPieds(nw); // numéros et indicateur de la nouvelle page dès le début du tournage
    const depart = dir > 0 || this.double ? 0 : -180, arrivee = dir > 0 ? -180 : this.double ? 180 : 0;
    // Une seule face est visible à la fois : on ne se fie pas au masquage de la face arrière (backface-visibility),
    // qui laisse apparaître le texte à l'envers sur certains navigateurs. La face change exactement à 90°.
    const DUREE = 800, ease = [0.5, 0.05, 0.25, 1], t50 = tempsMiRotation(ease);
    const premiere = Math.abs(depart) < 90 ? av : ar, seconde = premiere === av ? ar : av;
    premiere.style.visibility = "visible"; seconde.style.visibility = "hidden";
    feuille.style.transform = `rotateY(${depart}deg)`; feuille.getBoundingClientRect();
    const rot = feuille.animate([{ transform: `rotateY(${depart}deg)` }, { transform: `rotateY(${arrivee}deg)` }], { duration: DUREE, easing: `cubic-bezier(${ease.join(",")})`, fill: "forwards" });
    const cache = (v1, v2) => [{ visibility: v1, offset: 0 }, { visibility: v1, offset: t50 }, { visibility: v2, offset: t50 }, { visibility: v2, offset: 1 }];
    premiere.animate(cache("visible", "hidden"), { duration: DUREE, easing: "linear", fill: "forwards" });
    seconde.animate(cache("hidden", "visible"), { duration: DUREE, easing: "linear", fill: "forwards" });
    let fini = false;
    const nettoyer = () => {
      if (fini) return; fini = true;
      this.aller(nw); feuille.remove(); for (const c of fin) c.remove();
      this.vue.classList.remove("tourne"); this.anim = false;
    };
    rot.onfinish = nettoyer;
    setTimeout(nettoyer, DUREE + 700);
  }
}

function livrifierTout() {
  const vue = document.getElementById("vue-lecteur"); if (!vue) return;
  const col = vue.querySelector(".colonnes:not(.deux):not(.livre-actif) > .colonne"); if (!col) return;
  const texte = col.querySelector(".texte"); if (!texte) return;
  col.parentElement.classList.add("livre-actif");
  const flux = document.createElement("div"); flux.className = "livre-flux";
  flux.append(texte); const fin = col.querySelector(".fin"); if (fin) flux.append(fin);
  col.textContent = "";
  const livre = document.createElement("div"); livre.className = "livre";
  livre.innerHTML = `<div class="livre-cadre"><div class="livre-vue">
    <div class="livre-fond"><i class="pg g"></i><i class="pg d"></i><i class="dos"></i></div>
    <div class="livre-fenetre"></div>
    <span class="livre-num g"></span><span class="livre-num d"></span>
    <button type="button" class="livre-bord g" aria-label="Page précédente"></button>
    <button type="button" class="livre-bord d" aria-label="Page suivante"></button></div></div>
    <div class="livre-barre"><button type="button" class="livre-prec" aria-label="Page précédente">${ico("chevron-left")}</button>
    <span class="livre-pos" aria-live="polite"></span>
    <button type="button" class="livre-suiv" aria-label="Page suivante">${ico("chevron-right")}</button></div>`;
  livre.querySelector(".livre-fenetre").append(flux);
  col.append(livre);
  new Livre(livre, flux);
}
{
  const racine = document.getElementById("vue-lecteur");
  if (racine) new MutationObserver(() => livrifierTout()).observe(racine, { childList: true, subtree: true });
  addEventListener("keydown", (e) => {
    const l = LIVRE.cur;
    if (!l || vueActuelle !== "vue-lecteur" || !document.contains(l.el) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); l.tourner(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); l.tourner(-1); }
  });
  // changement de taille du texte (boutons A↓ A↑) : on repagine
  new MutationObserver(() => { const l = LIVRE.cur; if (l && document.contains(l.el)) l.mesurer(true); }).observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class", "data-taille"] });
  addEventListener("resize", () => { const l = LIVRE.cur; if (l && document.contains(l.el)) l.mesurer(true); });
}
