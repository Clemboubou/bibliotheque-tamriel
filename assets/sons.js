/* Bibliothèque de Tamriel — sons d'interface discrets (Web Audio), tirés de Skyrim (« Skyrim - Sounds.bsa », outils/sons/bsa.py).
   Volume bas, un seul son à la fois par famille, rien avant le premier geste de l'utilisateur (règle des navigateurs).
   Coupables dans le panneau de confort (« Sons »), réglage gardé dans localStorage « bt-sons ». */
(() => {
  "use strict";
  const VOLUME = 0.16;
  const SONS = {
    onglet: ["onglet"], bouton: ["bouton"], boutonOff: ["bouton-off"], survol: ["carte-survol"],
    ouvre: ["panneau-ouvre"], ferme: ["panneau-ferme"], livre: ["livre-ouvre"], page: ["page-1", "page-2", "page-3"], valider: ["valider"],
  };
  let actif = localStorage.getItem("bt-sons") !== "0";
  // Web Audio : sons décodés une fois depuis window.BT_SONS (base64, assets/sons-donnees.js), aucune requête
  const tampons = new Map(), dernier = new Map();
  let ctx = null;
  function contexte() {
    if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  function tampon(nom) {
    if (!tampons.has(nom)) {
      const b64 = window.BT_SONS?.[nom], c = contexte();
      if (!b64 || !c) return Promise.resolve(null);
      const octets = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
      tampons.set(nom, c.decodeAudioData(octets.buffer).catch(() => null));
    }
    return tampons.get(nom);
  }
  function jouer(famille, ecart = 90) {
    if (!actif || !navigator.userActivation?.hasBeenActive && navigator.userActivation) return;
    const t = performance.now();
    if (t - (dernier.get(famille) || 0) < ecart) return;
    dernier.set(famille, t);
    const liste = SONS[famille], nom = liste[(Math.random() * liste.length) | 0];
    tampon(nom).then((buf) => {
      const c = contexte(); if (!buf || !c) return;
      const src = c.createBufferSource(), g = c.createGain();
      g.gain.value = famille === "survol" ? VOLUME * 0.7 : VOLUME;
      src.buffer = buf; src.connect(g).connect(c.destination); src.start();
    });
  }
  window.BTSons = { jouer };

  // Bascule dans le panneau de confort
  function majBascule() {
    const b = document.getElementById("confort-sons");
    if (b) { b.setAttribute("aria-pressed", String(actif)); b.querySelector("span").textContent = actif ? "Sons : activés" : "Sons : coupés"; }
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#confort-sons")) { actif = !actif; localStorage.setItem("bt-sons", actif ? "1" : "0"); majBascule(); if (actif) jouer("bouton"); return; }
    const el = e.target.closest("a, button, [role=button], summary, label.bouton-trait");
    if (!el || el.disabled) return;
    if (el.closest(".nav")) return jouer("onglet");
    if (el.classList.contains("intro-bouton")) return jouer("valider");
    if (el.closest(".at-svg")) return; // la carte a ses propres sons (panneau)
    if (el.closest(".arc-meuble, [data-arc-retour]")) return; // la salle des séries joue ses propres sons
    if (el.matches("a[href^='#/o/']")) return; // le livre s'ouvre avec son propre son
    if (el.matches("[aria-pressed='true']")) return jouer("boutonOff");
    jouer(el.tagName === "A" ? "onglet" : "bouton");
  }, true);

  // Atlas : survol d'une région ou d'un écusson (une fois par région)
  let regionSurvolee = null;
  document.addEventListener("pointerover", (e) => {
    const r = e.target.closest?.(".at-region, .at-blason, .at-ville, .at-continent");
    const id = r ? (r.dataset.region || r.dataset.ville || r.textContent) : null;
    if (id && id !== regionSurvolee && !r.closest(".mini-carte")) jouer("survol", 220);
    regionSurvolee = id;
  });

  // Panneau latéral (tiroir) : ouverture et fermeture
  const brancherTiroir = () => {
    const t = document.getElementById("tiroir"); if (!t) return;
    let ouvert = !t.hidden;
    new MutationObserver(() => { if (t.hidden !== !ouvert) { ouvert = !t.hidden; jouer(ouvert ? "ouvre" : "ferme", 200); } })
      .observe(t, { attributes: true, attributeFilter: ["hidden"] });
  };
  // Lecteur : ouverture d'une œuvre, puis chaque page tournée
  let posPage = "";
  addEventListener("hashchange", () => { if (/^#\/o\//.test(location.hash)) jouer("livre", 300); });
  new MutationObserver(() => {
    const p = document.querySelector("#vue-lecteur .livre-pos");
    const v = p?.textContent || "";
    if (v && posPage && v !== posPage) jouer("page", 120);
    posPage = v;
  }).observe(document.getElementById("vue-lecteur") || document.body, { subtree: true, childList: true, characterData: true });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { brancherTiroir(); majBascule(); });
  else { brancherTiroir(); majBascule(); }
})();
