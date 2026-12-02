/* Energiedagboek — alle gegevens blijven lokaal op het toestel (localStorage). */
'use strict';

const VERSIE = '0.3.1';
const OPSLAG_SLEUTEL = 'energiedagboek.v1';

const DELEN = [
  { key: 'vm', label: 'Voormiddag', kort: 'VM' },
  { key: 'nm', label: 'Namiddag', kort: 'NM' },
  { key: 'av', label: 'Avond', kort: 'AV' },
];

// Kleurblokken van 4 op de schaal 0–24 (laatste blok 20–24 bevat 5 waarden).
const BLOKKEN = [
  { min: 0,  max: 3,  kleur: '#111111', tekst: '#ffffff', naam: 'zwart' },
  { min: 4,  max: 7,  kleur: '#d62828', tekst: '#ffffff', naam: 'rood' },
  { min: 8,  max: 11, kleur: '#f28c18', tekst: '#111111', naam: 'oranje' },
  { min: 12, max: 15, kleur: '#8ecae6', tekst: '#111111', naam: 'lichtblauw' },
  { min: 16, max: 19, kleur: '#98d9a8', tekst: '#111111', naam: 'lichtgroen' },
  { min: 20, max: 24, kleur: '#1b7a3e', tekst: '#ffffff', naam: 'donkergroen' },
];
const blokVan = (v) => BLOKKEN[Math.min(5, Math.floor(v / 4))];
const kleurVan = (v) => (v == null ? null : blokVan(v).kleur);

const WEEKDAGEN = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];

/* ------------------------------------------------------------------ */
/* Datum-hulpjes (lokale tijd, formaat JJJJ-MM-DD)                     */
/* ------------------------------------------------------------------ */
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ontleed = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plusDagen = (s, n) => { const d = ontleed(s); d.setDate(d.getDate() + n); return iso(d); };
const vandaag = () => iso(new Date());
const weekdagIdx = (s) => (ontleed(s).getDay() + 6) % 7; // ma = 0
const datumLang = (s) => ontleed(s).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const datumKort = (s) => ontleed(s).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' });
function dagenTussen(van, tot) {
  const uit = [];
  for (let d = van; d <= tot; d = plusDagen(d, 1)) uit.push(d);
  return uit;
}

/* ------------------------------------------------------------------ */
/* Opslag                                                             */
/* ------------------------------------------------------------------ */
let data = laad();

function laad() {
  try {
    const ruw = localStorage.getItem(OPSLAG_SLEUTEL);
    if (ruw) {
      const d = JSON.parse(ruw);
      if (d && typeof d.dagen === 'object') return d;
    }
  } catch (e) { console.warn('Laden mislukt', e); }
  return { versie: 1, dagen: {}, meta: {} };
}
function bewaar() {
  try {
    localStorage.setItem(OPSLAG_SLEUTEL, JSON.stringify(data));
    return true;
  } catch (e) {
    alert('Opslaan mislukt: ' + e.message);
    return false;
  }
}
function dag(s) { return data.dagen[s] || { vm: null, nm: null, av: null, notitie: '' }; }
function zetDag(s, veranderingen) {
  const huidig = { ...dag(s), ...veranderingen, gewijzigd: new Date().toISOString() };
  const leeg = DELEN.every((d) => huidig[d.key] == null) && !(huidig.notitie || '').trim() && !(huidig.medicatie || []).length;
  if (leeg) delete data.dagen[s]; else data.dagen[s] = huidig;
  return bewaar();
}
function dagGemiddelde(e) {
  const w = DELEN.map((d) => e[d.key]).filter((v) => v != null);
  return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
}

function instellingen() {
  if (!data.instellingen) data.instellingen = { middelen: [], redenen: ['Hoofdpijn', 'Pijn', 'Onrust', 'Slaapproblemen'] };
  return data.instellingen;
}
const medTekst = (m) => `${m.naam} ${fmtGetal(m.hoeveelheid)} ${m.eenheid}`.trim();
const fmtGetal = (v) => (v == null || v === '' ? '' : Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 2, useGrouping: false }));

// Vraag Safari om de opslag niet automatisch op te ruimen.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

/* ------------------------------------------------------------------ */
/* Navigatie tussen tabbladen                                          */
/* ------------------------------------------------------------------ */
const TITELS = { dag: 'Vandaag', stats: 'Statistiek', ai: 'AI-analyse', meer: 'Meer' };
let huidigeView = 'dag';
document.querySelectorAll('.tabbar button').forEach((b) =>
  b.addEventListener('click', () => toonView(b.dataset.view)));

function toonView(v) {
  huidigeView = v;
  document.querySelectorAll('.view').forEach((s) => s.classList.toggle('actief', s.id === 'view-' + v));
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('actief', b.dataset.view === v));
  verbergTip();
  if (v === 'dag') tekenDag();
  if (v === 'stats') tekenStats();
  if (v === 'ai') tekenAI();
  if (v === 'meer') tekenMeer();
  zetTitel();
  window.scrollTo(0, 0);
}
function zetTitel() {
  let t = TITELS[huidigeView];
  if (huidigeView === 'dag' && gekozenDatum !== vandaag()) t = 'Dagboek';
  document.getElementById('titel').textContent = t;
}

/* ------------------------------------------------------------------ */
/* DAG-scherm                                                         */
/* ------------------------------------------------------------------ */
let gekozenDatum = vandaag();
const elDagdelen = document.getElementById('dagdelen');
const elNotitie = document.getElementById('notitie');
const elOpgeslagen = document.getElementById('opgeslagen');

// Kleurverloop van de schuifbalk met harde grenzen per blok.
(function zetSchaalVerloop() {
  const stops = BLOKKEN.map((b, i) => {
    const van = i === 0 ? 0 : ((b.min - 0.5) / 24) * 100;
    const tot = i === BLOKKEN.length - 1 ? 100 : ((b.max + 0.5) / 24) * 100;
    return `${b.kleur} ${van.toFixed(2)}% ${tot.toFixed(2)}%`;
  });
  document.documentElement.style.setProperty('--schaalverloop', `linear-gradient(90deg, ${stops.join(', ')})`);
})();

// Bouw de drie dagdeel-kaarten één keer op.
DELEN.forEach((d) => {
  const k = document.createElement('div');
  k.className = 'kaart dagdeel';
  k.innerHTML = `
    <div class="kop">
      <h2>${d.label}</h2>
      <span class="waarde" id="w-${d.key}"></span>
    </div>
    <div class="schuifrij">
      <button type="button" data-stap="-1" aria-label="${d.label} min één">−</button>
      <div class="schuif" id="s-${d.key}">
        <div class="spoor"></div>
        <input type="range" min="0" max="24" step="1" aria-label="Energie ${d.label}">
      </div>
      <button type="button" data-stap="1" aria-label="${d.label} plus één">+</button>
    </div>
    <div class="schaalticks"><span>0</span><span>4</span><span>8</span><span>12</span><span>16</span><span>20</span><span>24</span></div>
    <button type="button" class="wis" hidden>Score wissen</button>`;
  elDagdelen.appendChild(k);

  const range = k.querySelector('input[type=range]');
  range.addEventListener('input', () => { zetDag(gekozenDatum, { [d.key]: Number(range.value) }); toonDagdeel(d.key); tekenMini(); });
  k.querySelectorAll('[data-stap]').forEach((b) => b.addEventListener('click', () => {
    const nu = dag(gekozenDatum)[d.key];
    const nieuw = nu == null ? 12 : Math.max(0, Math.min(24, nu + Number(b.dataset.stap)));
    zetDag(gekozenDatum, { [d.key]: nieuw }); toonDagdeel(d.key); tekenMini();
  }));
  k.querySelector('.wis').addEventListener('click', () => { zetDag(gekozenDatum, { [d.key]: null }); toonDagdeel(d.key); tekenMini(); });
});

function toonDagdeel(key) {
  const v = dag(gekozenDatum)[key];
  const w = document.getElementById('w-' + key);
  const s = document.getElementById('s-' + key);
  const range = s.querySelector('input');
  const wis = s.closest('.kaart').querySelector('.wis');
  if (v == null) {
    w.textContent = 'nog niet ingevuld';
    w.className = 'waarde leeg';
    w.style.background = ''; w.style.color = '';
    s.classList.add('leeg');
    range.value = 12;
    wis.hidden = true;
  } else {
    const b = blokVan(v);
    w.textContent = v;
    w.className = 'waarde';
    w.style.background = b.kleur; w.style.color = b.tekst;
    s.classList.remove('leeg');
    range.value = v;
    wis.hidden = false;
  }
}

function tekenDag() {
  const e = dag(gekozenDatum);
  const t = vandaag();
  document.getElementById('datumtekst').textContent = gekozenDatum === t ? 'Vandaag · ' + datumKort(t) : datumLang(gekozenDatum);
  document.getElementById('datumkiezer').value = gekozenDatum;
  document.getElementById('naarvandaag').hidden = gekozenDatum === t;
  document.getElementById('volgende').disabled = gekozenDatum >= t;
  DELEN.forEach((d) => toonDagdeel(d.key));
  if (document.activeElement !== elNotitie) elNotitie.value = e.notitie || '';
  elOpgeslagen.textContent = '';
  medFormOpen = false;
  tekenMed();
  tekenMini();
  zetTitel();
}

function gaNaar(s) { slaNotitieNuOp(); gekozenDatum = s; tekenDag(); }
document.getElementById('vorige').addEventListener('click', () => gaNaar(plusDagen(gekozenDatum, -1)));
document.getElementById('volgende').addEventListener('click', () => { if (gekozenDatum < vandaag()) gaNaar(plusDagen(gekozenDatum, 1)); });
document.getElementById('naarvandaag').addEventListener('click', () => gaNaar(vandaag()));
document.getElementById('datumkiezer').addEventListener('change', (ev) => { if (ev.target.value) gaNaar(ev.target.value > vandaag() ? vandaag() : ev.target.value); });

// Notities: automatisch opslaan terwijl je typt.
let notitieTimer = null;
let notitieDatum = null;
elNotitie.addEventListener('input', () => {
  notitieDatum = gekozenDatum;
  elOpgeslagen.textContent = 'Bezig…';
  clearTimeout(notitieTimer);
  notitieTimer = setTimeout(slaNotitieNuOp, 500);
});
function slaNotitieNuOp() {
  if (notitieDatum == null) return;
  clearTimeout(notitieTimer);
  if (zetDag(notitieDatum, { notitie: elNotitie.value })) elOpgeslagen.textContent = 'Opgeslagen ✓';
  notitieDatum = null;
}
elNotitie.addEventListener('blur', slaNotitieNuOp);
document.addEventListener('visibilitychange', () => { if (document.hidden) slaNotitieNuOp(); });

function tekenMini() {
  const el = document.getElementById('minioverzicht');
  const t = vandaag();
  const eind = gekozenDatum > plusDagen(t, -7) ? t : plusDagen(gekozenDatum, 7);
  el.innerHTML = '';
  dagenTussen(plusDagen(eind, -13), eind).forEach((s) => {
    const e = dag(s);
    const b = document.createElement('button');
    b.type = 'button';
    if (s === gekozenDatum) b.classList.add('huidig');
    b.setAttribute('aria-label', datumLang(s));
    b.innerHTML = DELEN.map((d) => `<span class="cel" style="${e[d.key] != null ? 'background:' + kleurVan(e[d.key]) : ''}"></span>`).join('') +
      `<span class="dg">${ontleed(s).getDate()}</span><span class="mdot${(e.medicatie || []).length ? '' : ' uit'}"></span>`;
    b.addEventListener('click', () => gaNaar(s));
    el.appendChild(b);
  });
}


/* ------------------------------------------------------------------ */
/* MEDICATIE indien nodig                                              */
/* ------------------------------------------------------------------ */
let medFormOpen = false;
let medKeuze = { middelId: null, reden: null };
const nieuwId = () => Math.random().toString(36).slice(2, 10);

function tekenMed() {
  const lijst = dag(gekozenDatum).medicatie || [];
  const { middelen, redenen } = instellingen();
  const elLijst = document.getElementById('medlijst');
  const elForm = document.getElementById('medformulier');

  elLijst.innerHTML = lijst.length
    ? `<ul class="medlijst">${lijst.map((m, i) => `
        <li><div><b>${escapeHtml(medTekst(m))}</b>${m.reden ? ` · ${escapeHtml(m.reden)}` : ''}${m.toelichting ? `<div class="klein" style="margin:2px 0 0">${escapeHtml(m.toelichting)}</div>` : ''}</div>
        <button type="button" class="wegknop" data-i="${i}" aria-label="Verwijder">✕</button></li>`).join('')}</ul>`
    : `<p class="klein" style="margin-top:0">Niets genoteerd voor deze dag.</p>`;
  elLijst.querySelectorAll('.wegknop').forEach((b) => b.addEventListener('click', () => {
    if (!confirm('Deze inname verwijderen?')) return;
    const nieuw = [...lijst]; nieuw.splice(Number(b.dataset.i), 1);
    zetDag(gekozenDatum, { medicatie: nieuw }); tekenMed(); tekenMini();
  }));

  if (!middelen.length) {
    elForm.innerHTML = `<p class="klein">Stel eerst je middelen in.</p><div class="knoppen"><button type="button" id="naarmedinst">Middelen instellen</button></div>`;
    document.getElementById('naarmedinst').addEventListener('click', () => { toonView('meer'); document.getElementById('medinstellingen').scrollIntoView(); });
    return;
  }
  if (!medFormOpen) {
    elForm.innerHTML = `<div class="knoppen"><button type="button" id="medplus">+ Inname toevoegen</button></div>`;
    document.getElementById('medplus').addEventListener('click', () => {
      medFormOpen = true;
      medKeuze = { middelId: middelen.some((m) => m.id === medKeuze.middelId) ? medKeuze.middelId : middelen[0].id, reden: null };
      tekenMed();
    });
    return;
  }
  const gekozen = middelen.find((m) => m.id === medKeuze.middelId) || middelen[0];
  elForm.innerHTML = `
    <div class="medform">
      <div class="lbl">Middel</div>
      <div class="chips wrap">${middelen.map((m) => `<button type="button" data-m="${m.id}" class="${m.id === gekozen.id ? 'aan' : ''}">${escapeHtml(m.naam)}</button>`).join('')}</div>
      <div class="lbl">Hoeveelheid</div>
      <div class="dosisrij"><input type="text" inputmode="decimal" id="meddosis" value="${fmtGetal(gekozen.standaard)}" placeholder="0"><span>${escapeHtml(gekozen.eenheid || '')}</span></div>
      <div class="lbl">Reden</div>
      <div class="chips wrap">${redenen.map((r) => `<button type="button" data-r="${escapeHtml(r)}" class="${r === medKeuze.reden ? 'aan' : ''}">${escapeHtml(r)}</button>`).join('')}</div>
      <input type="text" id="medtoelichting" placeholder="Toelichting (optioneel)">
      <div class="knoppen">
        <button type="button" id="medannuleer">Annuleren</button>
        <button type="button" class="primair" id="medbewaar">Bewaren</button>
      </div>
    </div>`;
  elForm.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { medKeuze.middelId = b.dataset.m; tekenMed(); }));
  elForm.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
    medKeuze.reden = medKeuze.reden === b.dataset.r ? null : b.dataset.r;
    elForm.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('aan', x.dataset.r === medKeuze.reden));
  }));
  document.getElementById('medannuleer').addEventListener('click', () => { medFormOpen = false; tekenMed(); });
  document.getElementById('medbewaar').addEventListener('click', () => {
    const ruw = document.getElementById('meddosis').value.replace(',', '.').trim();
    const dosis = ruw === '' ? null : Number(ruw);
    if (ruw !== '' && (Number.isNaN(dosis) || dosis < 0)) { alert('Vul een geldige hoeveelheid in, bv. 500 of 0,5.'); return; }
    const item = { middelId: gekozen.id, naam: gekozen.naam, eenheid: gekozen.eenheid || '', hoeveelheid: dosis, reden: medKeuze.reden, toelichting: document.getElementById('medtoelichting').value.trim() };
    zetDag(gekozenDatum, { medicatie: [...(dag(gekozenDatum).medicatie || []), item] });
    medFormOpen = false; tekenMed(); tekenMini();
  });
}

function tekenMedInstellingen() {
  const inst = instellingen();
  const el = document.getElementById('medinstellingen');
  el.innerHTML = `
    <h2>Medicatie: middelen</h2>
    ${inst.middelen.length ? `<ul class="medlijst">${inst.middelen.map((m) => `
      <li><div><b>${escapeHtml(m.naam)}</b> <span class="klein">standaard ${m.standaard != null ? fmtGetal(m.standaard) + ' ' : ''}${escapeHtml(m.eenheid || '')}</span></div>
      <button type="button" class="wegknop" data-weg-m="${m.id}" aria-label="Verwijder ${escapeHtml(m.naam)}">✕</button></li>`).join('')}</ul>` : '<p class="klein" style="margin-top:0">Nog geen middelen.</p>'}
    <div class="nieuwrij">
      <input type="text" id="nm-naam" placeholder="Naam middel">
      <input type="text" inputmode="decimal" id="nm-dosis" placeholder="Dosis">
      <input type="text" id="nm-eenheid" value="mg" placeholder="eenheid">
    </div>
    <div class="knoppen"><button type="button" id="nm-voegtoe">Middel toevoegen</button></div>

    <h2 style="margin-top:20px">Medicatie: redenen</h2>
    <div class="chips wrap">${inst.redenen.map((r, i) => `<button type="button" class="aan" data-weg-r="${i}">${escapeHtml(r)} ✕</button>`).join('')}</div>
    <div class="nieuwrij"><input type="text" id="nr-naam" placeholder="Nieuwe reden"></div>
    <div class="knoppen"><button type="button" id="nr-voegtoe">Reden toevoegen</button></div>
    <p class="klein">Verwijder je een middel of reden, dan blijven eerder genoteerde innames gewoon bewaard.</p>`;

  el.querySelectorAll('[data-weg-m]').forEach((b) => b.addEventListener('click', () => {
    const m = inst.middelen.find((x) => x.id === b.dataset.wegM);
    if (!confirm(`"${m.naam}" uit de lijst halen?`)) return;
    inst.middelen = inst.middelen.filter((x) => x.id !== m.id); bewaar(); tekenMedInstellingen();
  }));
  el.querySelectorAll('[data-weg-r]').forEach((b) => b.addEventListener('click', () => {
    const r = inst.redenen[Number(b.dataset.wegR)];
    if (!confirm(`Reden "${r}" uit de lijst halen?`)) return;
    inst.redenen.splice(Number(b.dataset.wegR), 1); bewaar(); tekenMedInstellingen();
  }));
  document.getElementById('nm-voegtoe').addEventListener('click', () => {
    const naam = document.getElementById('nm-naam').value.trim();
    if (!naam) { alert('Geef het middel een naam.'); return; }
    const ruw = document.getElementById('nm-dosis').value.replace(',', '.').trim();
    const standaard = ruw === '' || Number.isNaN(Number(ruw)) ? null : Number(ruw);
    inst.middelen.push({ id: nieuwId(), naam, eenheid: document.getElementById('nm-eenheid').value.trim(), standaard });
    bewaar(); tekenMedInstellingen();
  });
  document.getElementById('nr-voegtoe').addEventListener('click', () => {
    const r = document.getElementById('nr-naam').value.trim();
    if (!r || inst.redenen.includes(r)) return;
    inst.redenen.push(r); bewaar(); tekenMedInstellingen();
  });
}

/* ------------------------------------------------------------------ */
/* Periodekeuze (gedeeld door Statistiek en AI)                       */
/* ------------------------------------------------------------------ */
const PERIODES = [
  { id: '7', label: '7 dagen' },
  { id: '30', label: '30 dagen' },
  { id: '90', label: '3 maanden' },
  { id: '365', label: '1 jaar' },
  { id: 'alles', label: 'Alles' },
  { id: 'eigen', label: 'Zelf kiezen' },
];
let periode = { id: '30', van: plusDagen(vandaag(), -29), tot: vandaag() };

function berekenPeriode() {
  const t = vandaag();
  if (periode.id === 'eigen') return { van: periode.van <= periode.tot ? periode.van : periode.tot, tot: periode.van <= periode.tot ? periode.tot : periode.van };
  if (periode.id === 'alles') {
    const sleutels = Object.keys(data.dagen).sort();
    return { van: sleutels[0] || t, tot: t };
  }
  return { van: plusDagen(t, -(Number(periode.id) - 1)), tot: t };
}

function tekenPeriodeKeuze(houder, naWijziging) {
  const p = berekenPeriode();
  houder.innerHTML = `
    <div class="chips">${PERIODES.map((x) => `<button type="button" data-p="${x.id}" class="${periode.id === x.id ? 'aan' : ''}">${x.label}</button>`).join('')}</div>
    ${periode.id === 'eigen' ? `<div class="eigenperiode"><input type="date" data-k="van" value="${p.van}"> tot <input type="date" data-k="tot" value="${p.tot}"></div>` : ''}
    <p class="periodetekst">${datumKort(p.van)} ${ontleed(p.van).getFullYear()} – ${datumKort(p.tot)} ${ontleed(p.tot).getFullYear()} · ${dagenTussen(p.van, p.tot).length} dagen</p>`;
  houder.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.p === 'eigen' && periode.id !== 'eigen') { const h = berekenPeriode(); periode = { id: 'eigen', van: h.van, tot: h.tot }; }
    else periode = { ...periode, id: b.dataset.p };
    naWijziging();
  }));
  houder.querySelectorAll('input[type=date]').forEach((i) => i.addEventListener('change', () => {
    if (i.value) { periode[i.dataset.k] = i.value; naWijziging(); }
  }));
}

/* ------------------------------------------------------------------ */
/* Statistiek-hulpjes                                                 */
/* ------------------------------------------------------------------ */
const som = (a) => a.reduce((x, y) => x + y, 0);
const gem = (a) => (a.length ? som(a) / a.length : null);
function mediaan(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function sd(a) {
  if (a.length < 2) return null;
  const g = gem(a); return Math.sqrt(som(a.map((x) => (x - g) ** 2)) / (a.length - 1));
}
const fmtKort = (v) => (Number.isInteger(v) ? String(v) : fmt(v));
const fmt = (v, d = 1) => (v == null || Number.isNaN(v) ? '–' : v.toLocaleString('nl-BE', { minimumFractionDigits: d, maximumFractionDigits: d }));

function verzamel(p) {
  const dagen = dagenTussen(p.van, p.tot);
  const rijen = dagen.map((s) => {
    const e = data.dagen[s] || {};
    return { datum: s, med: e.medicatie || [], vm: e.vm ?? null, nm: e.nm ?? null, av: e.av ?? null, notitie: e.notitie || '', gem: e.vm != null || e.nm != null || e.av != null ? dagGemiddelde(e) : null };
  });
  return rijen;
}

/* ------------------------------------------------------------------ */
/* STATISTIEK-scherm                                                  */
/* ------------------------------------------------------------------ */
let reeksKeuze = 'gem';
let zoekwoord = '';

function tekenStats() {
  tekenPeriodeKeuze(document.querySelector('#view-stats .periodekeuze'), tekenStats);
  const p = berekenPeriode();
  const rijen = verzamel(p);
  const el = document.getElementById('statsinhoud');
  const ingevuld = rijen.filter((r) => r.gem != null);

  if (!ingevuld.length) {
    el.innerHTML = `<div class="kaart leeg-melding">Nog geen scores in deze periode.<br>Vul enkele dagen in, of laad voorbeelddata via <b>Meer</b>.</div>`;
    return;
  }

  const perDeel = {};
  DELEN.forEach((d) => { perDeel[d.key] = rijen.map((r) => r[d.key]).filter((v) => v != null); });
  const alle = DELEN.flatMap((d) => perDeel[d.key]);
  const dagGem = ingevuld.map((r) => r.gem);

  const tegel = (lbl, v) => `<div class="tegel"><div class="lbl">${lbl}</div><div class="getal">${v != null ? `<span class="stip" style="background:${kleurVan(Math.round(v))}"></span>` : ''}${fmt(v)}</div></div>`;

  el.innerHTML = `
    <div class="kaart" id="rapportkaart"></div>

    <div class="kaart">
      <h2>Samenvatting</h2>
      <div class="tegels">
        <div class="tegel"><div class="lbl">Dagen met score</div><div class="getal">${ingevuld.length}<span class="klein" style="margin:0;font-weight:400">/ ${rijen.length}</span></div></div>
        ${tegel('Gemiddelde (alle scores)', gem(alle))}
        ${DELEN.map((d) => tegel(d.label, gem(perDeel[d.key]))).join('')}
      </div>
    </div>

    <div class="kaart">
      <h2>Verloop</h2>
      <div class="chips" id="reekschips">
        ${[['gem', 'Daggemiddelde'], ...DELEN.map((d) => [d.key, d.label])].map(([k, l]) => `<button type="button" data-r="${k}" class="${reeksKeuze === k ? 'aan' : ''}">${l}</button>`).join('')}
      </div>
      <div class="grafiek" id="g-verloop"></div>
      <div class="legendrij"><span><i></i>${reeksKeuze === 'gem' ? 'Daggemiddelde' : DELEN.find((d) => d.key === reeksKeuze).label}</span>${rijen.length >= 14 ? '<span><i class="stippel"></i>7-daags voortschrijdend gemiddelde</span>' : ''}${rijen.some((r) => r.med.length) ? '<span>◆ medicatie genomen</span>' : ''}</div>
      <p class="klein">Bolletjes hebben de kleur van hun blok. Tik op de grafiek voor details.</p>
    </div>

    <div class="kaart">
      <h2>Kalender</h2>
      <div class="grafiek" id="g-kalender"></div>
      <p class="klein">Elk vakje is een dag, met van boven naar onder voormiddag, namiddag en avond. Een wit bolletje rechtsboven betekent: medicatie genomen.</p>
    </div>

    <div class="kaart">
      <h2>Tijd per kleurblok</h2>
      <div class="grafiek" id="g-verdeling"></div>
    </div>

    <div class="kaart">
      <h2>Per weekdag</h2>
      <div class="grafiek" id="g-weekdag"></div>
      <p class="klein">Gemiddelde dagscore per weekdag. Het getal onder de balk is het aantal dagen.</p>
    </div>

    <div class="kaart">
      <h2>Cijfers per dagdeel</h2>
      <table>
        <thead><tr><th></th><th>n</th><th>gem.</th><th>mediaan</th><th>min</th><th>max</th><th>sd</th></tr></thead>
        <tbody>
          ${[...DELEN.map((d) => [d.label, perDeel[d.key]]), ['Daggemiddelde', dagGem]].map(([l, a]) => `
            <tr><td>${l}</td><td>${a.length}</td><td>${fmt(gem(a))}</td><td>${fmt(mediaan(a))}</td><td>${a.length ? fmtKort(Math.min(...a)) : '–'}</td><td>${a.length ? fmtKort(Math.max(...a)) : '–'}</td><td>${fmt(sd(a))}</td></tr>`).join('')}
        </tbody>
      </table>
      <p class="klein">sd = standaardafwijking: hoe sterk je scores schommelen.</p>
    </div>

    <div id="medstats"></div>

    <div class="kaart">
      <h2>Woorden in je notities</h2>
      <p class="klein" style="margin-top:0">Woorden die op minstens 3 dagen voorkomen, met het verschil in daggemiddelde ten opzichte van dagen zonder dat woord. Dit is verkennend: het toont samenhang, geen oorzaak.</p>
      <div id="woordlijsten" style="margin-top:12px"></div>
      <label class="veld">Zoek een woord of stukje tekst
        <input type="search" id="zoekwoord" placeholder="bv. sport, slecht geslapen, koffie" value="${zoekwoord.replace(/"/g, '&quot;')}">
      </label>
      <div class="zoekres" id="zoekresultaat"></div>
    </div>`;

  el.querySelectorAll('#reekschips button').forEach((b) => b.addEventListener('click', () => { reeksKeuze = b.dataset.r; tekenStats(); }));
  document.getElementById('g-verloop').innerHTML = '';
  grafiekVerloop(document.getElementById('g-verloop'), rijen, reeksKeuze);
  grafiekKalender(document.getElementById('g-kalender'), rijen);
  grafiekVerdeling(document.getElementById('g-verdeling'), perDeel);
  grafiekWeekdag(document.getElementById('g-weekdag'), ingevuld);
  tekenMedStats(rijen, ingevuld);
  tekenRapportKaart();
  tekenWoorden(ingevuld);
  const zoek = document.getElementById('zoekwoord');
  zoek.addEventListener('input', () => { zoekwoord = zoek.value; tekenZoek(ingevuld); });
  tekenZoek(ingevuld);
}

/* ---------- woordanalyse ---------- */
const STOPWOORDEN = new Set(('de het een en van ik je jij hij zij ze we wij mijn mij me is was ben bent zijn waren heb hebt heeft hadden had ' +
  'in op aan met voor naar uit om te tot bij als dan dat die dit deze er niet geen wel ook nog maar of want omdat door over ' +
  'zo al heel erg veel wat wie hoe waar toen nu even toch weer meer minder beetje echt gewoon vandaag gisteren morgen ' +
  'avond voormiddag namiddag middag ochtend dag goed slecht beter wat wordt werd worden kan kon kunnen moet moest moeten ' +
  'zal zou zouden ga gaat gaan ging gingen doe doet deed gedaan mee af nadat terwijl na sinds hun haar hem ons onze jullie ' +
  'u uw zich zelf iets niets alles allemaal enkel alleen paar keer uur uren').split(/\s+/));

function woordenVan(tekst) {
  return new Set((tekst.toLowerCase().match(/[a-zà-ÿ]+(?:-[a-zà-ÿ]+)*/g) || []).filter((w) => w.length >= 3 && !STOPWOORDEN.has(w)));
}

function tekenWoorden(ingevuld) {
  const el = document.getElementById('woordlijsten');
  const metNotitie = ingevuld.filter((r) => r.notitie.trim());
  const tel = new Map();
  metNotitie.forEach((r) => woordenVan(r.notitie).forEach((w) => {
    if (!tel.has(w)) tel.set(w, []);
    tel.get(w).push(r.gem);
  }));
  const totaal = som(ingevuld.map((r) => r.gem));
  const resultaten = [];
  tel.forEach((waarden, w) => {
    if (waarden.length < 3 || waarden.length > ingevuld.length - 2) return;
    const met = gem(waarden);
    const zonder = (totaal - som(waarden)) / (ingevuld.length - waarden.length);
    resultaten.push({ w, n: waarden.length, verschil: met - zonder });
  });
  if (!resultaten.length) {
    el.innerHTML = `<p class="klein" style="margin:0">Nog te weinig notities in deze periode om woorden te vergelijken.</p>`;
    return;
  }
  resultaten.sort((a, b) => b.verschil - a.verschil);
  const hoog = resultaten.filter((r) => r.verschil > 0).slice(0, 6);
  const laag = resultaten.filter((r) => r.verschil < 0).slice(-6).reverse();
  const lijst = (a) => a.length ? `<ol>${a.map((r) => `<li>${r.w} <span class="d">${r.verschil > 0 ? '+' : ''}${fmt(r.verschil)} · ${r.n}×</span></li>`).join('')}</ol>` : '<p class="klein">–</p>';
  el.innerHTML = `<div class="woorden"><div><h3>Bij hogere energie</h3>${lijst(hoog)}</div><div><h3>Bij lagere energie</h3>${lijst(laag)}</div></div>`;
}

const vergelijkRij = (lbl, a) => `<tr><td>${lbl}</td><td>${a.length}</td>${DELEN.map((d) => `<td>${fmt(gem(a.map((r) => r[d.key]).filter((v) => v != null)))}</td>`).join('')}<td><b>${fmt(gem(a.map((r) => r.gem)))}</b></td></tr>`;

function tekenMedStats(rijen, ingevuld, el = document.getElementById('medstats')) {
  const innames = rijen.flatMap((r) => r.med.map((m) => ({ ...m, datum: r.datum })));
  if (!innames.length) { el.innerHTML = ''; return; }
  const medDagen = rijen.filter((r) => r.med.length);
  // per middel (op naam, zodat ook oudere innames meetellen)
  const perMiddel = new Map();
  innames.forEach((m) => {
    const k = m.naam + '|' + m.eenheid;
    if (!perMiddel.has(k)) perMiddel.set(k, { naam: m.naam, eenheid: m.eenheid, n: 0, dagen: new Set(), doses: [] });
    const x = perMiddel.get(k); x.n++; x.dagen.add(m.datum); if (m.hoeveelheid != null) x.doses.push(m.hoeveelheid);
  });
  const perReden = new Map();
  innames.forEach((m) => { const r = m.reden || 'geen reden'; perReden.set(r, (perReden.get(r) || 0) + 1); });

  const vorigeMed = new Set(medDagen.map((r) => plusDagen(r.datum, 1)));
  const met = ingevuld.filter((r) => r.med.length);
  const zonder = ingevuld.filter((r) => !r.med.length);
  const dagNa = ingevuld.filter((r) => vorigeMed.has(r.datum));

  el.innerHTML = `
    <div class="kaart">
      <h2>Medicatie indien nodig</h2>
      <div class="tegels">
        <div class="tegel"><div class="lbl">Dagen met medicatie</div><div class="getal">${medDagen.length}<span class="klein" style="margin:0;font-weight:400">/ ${rijen.length}</span></div></div>
        <div class="tegel"><div class="lbl">Innames</div><div class="getal">${innames.length}</div></div>
      </div>
      <table style="margin-top:12px">
        <thead><tr><th>Middel</th><th>innames</th><th>dagen</th><th>totaal</th><th>gem./keer</th></tr></thead>
        <tbody>${[...perMiddel.values()].map((x) => `<tr><td>${escapeHtml(x.naam)}</td><td>${x.n}</td><td>${x.dagen.size}</td><td>${x.doses.length ? fmtGetal(som(x.doses)) + ' ' + escapeHtml(x.eenheid) : '–'}</td><td>${x.doses.length ? fmtGetal(Math.round(gem(x.doses) * 100) / 100) : '–'}</td></tr>`).join('')}</tbody>
      </table>
      <h3 class="subkop">Redenen</h3>
      <table><tbody>${[...perReden.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => `<tr><td>${escapeHtml(r)}</td><td>${n}×</td></tr>`).join('')}</tbody></table>
      <h3 class="subkop">Energie en medicatie</h3>
      <table><thead><tr><th></th><th>dagen</th><th>VM</th><th>NM</th><th>AV</th><th>dag</th></tr></thead>
        <tbody>${vergelijkRij('Dagen met', met)}${vergelijkRij('Dagen zonder', zonder)}${vergelijkRij('Dag erna', dagNa)}</tbody></table>
      <p class="klein">Let op: medicatie neem je vaak <i>omdat</i> je je minder goed voelt. Lagere scores op die dagen zeggen dus niet dat de medicatie je energie verlaagt. De rij “Dag erna” helpt om het verloop te zien.</p>
    </div>`;
}

function tekenZoek(ingevuld) {
  const el = document.getElementById('zoekresultaat');
  const q = zoekwoord.trim().toLowerCase();
  if (!q) { el.innerHTML = ''; return; }
  const met = ingevuld.filter((r) => r.notitie.toLowerCase().includes(q));
  const zonder = ingevuld.filter((r) => !r.notitie.toLowerCase().includes(q));
  if (!met.length) { el.innerHTML = `<p class="klein">“${escapeHtml(zoekwoord)}” komt in deze periode niet voor in dagen met een score.</p>`; return; }
  const rij = vergelijkRij;
  el.innerHTML = `<table><thead><tr><th></th><th>dagen</th><th>VM</th><th>NM</th><th>AV</th><th>dag</th></tr></thead>
    <tbody>${rij('Met “' + escapeHtml(zoekwoord) + '”', met)}${rij('Zonder', zonder)}</tbody></table>`;
}

/* ------------------------------------------------------------------ */
/* Grafieken (eigen SVG, werkt offline)                               */
/* ------------------------------------------------------------------ */
const SVGNS = 'http://www.w3.org/2000/svg';
function svg(w, h) {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  return s;
}
function el(naam, attrs = {}, ouder) {
  const e = document.createElementNS(SVGNS, naam);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (ouder) ouder.appendChild(e);
  return e;
}
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

/* tooltip */
const tip = document.getElementById('tooltip');
function toonTip(html, x, y) {
  tip.innerHTML = html; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let left = x - r.width / 2; left = Math.max(8, Math.min(window.innerWidth - r.width - 8, left));
  let top = y - r.height - 14; if (top < 8) top = y + 18;
  tip.style.left = left + 'px'; tip.style.top = top + 'px';
}
function verbergTip() { tip.hidden = true; }
document.addEventListener('scroll', verbergTip, { passive: true });
document.addEventListener('click', (e) => { if (!e.target.closest('.grafiek')) verbergTip(); });
const sw = (v) => (v == null ? '<span class="sw" style="background:transparent"></span>' : `<span class="sw" style="background:${kleurVan(Math.round(v))}"></span>`);
function tipDag(r) {
  const t = `<b>${ontleed(r.datum).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' })}</b><br>` +
    DELEN.map((d) => `${sw(r[d.key])}${d.kort}: ${r[d.key] ?? '–'}`).join('<br>') +
    (r.gem != null ? `<br>Gemiddeld: ${fmt(r.gem)}` : '') +
    (r.med.length ? `<br>◆ ${r.med.map((m) => escapeHtml(medTekst(m))).join(', ')}` : '');
  const n = r.notitie.trim();
  return t + (n ? `<br><i>${escapeHtml(n.length > 90 ? n.slice(0, 90) + '…' : n)}</i>` : '');
}

/* Lijngrafiek van één reeks over de tijd */
function grafiekVerloop(houder, rijen, sleutel) {
  const W = 340, H = 216, L = 26, R = 8, T = 8, B = 28;
  const s = svg(W, H);
  const x = (i) => L + (rijen.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (rijen.length - 1));
  const y = (v) => T + (1 - v / 24) * (H - T - B);

  // achtergrondbanden per kleurblok (zacht)
  BLOKKEN.forEach((b, i) => {
    const top = y(i === BLOKKEN.length - 1 ? 24 : b.max + 0.5);
    const bot = y(i === 0 ? 0 : b.min - 0.5);
    el('rect', { x: L, y: top, width: W - L - R, height: bot - top, fill: b.kleur, opacity: 0.09 }, s);
  });
  [0, 4, 8, 12, 16, 20, 24].forEach((v) => {
    el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'rooster' }, s);
    const t = el('text', { x: L - 5, y: y(v) + 3, 'text-anchor': 'end' }, s); t.textContent = v;
  });
  el('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'as' }, s);

  // x-labels: begin, midden, eind
  const labelIdx = rijen.length <= 1 ? [0] : [0, Math.floor((rijen.length - 1) / 2), rijen.length - 1];
  labelIdx.forEach((i, k) => {
    const t = el('text', { x: x(i), y: H - 6, 'text-anchor': k === 0 && labelIdx.length > 1 ? 'start' : k === labelIdx.length - 1 && labelIdx.length > 1 ? 'end' : 'middle' }, s);
    t.textContent = datumKort(rijen[i].datum);
  });

  const waarden = rijen.map((r) => r[sleutel]);
  // lijn (met onderbrekingen waar niets is ingevuld)
  let d = ''; let pen = false;
  waarden.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; });
  if (d) el('path', { d, class: 'lijn' }, s);

  // 7-daags voortschrijdend gemiddelde
  if (rijen.length >= 14) {
    let d2 = ''; let pen2 = false;
    waarden.forEach((_, i) => {
      const venster = waarden.slice(Math.max(0, i - 6), i + 1).filter((v) => v != null);
      if (venster.length < 4) { pen2 = false; return; }
      d2 += (pen2 ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(gem(venster)).toFixed(1); pen2 = true;
    });
    if (d2) el('path', { d: d2, class: 'gemlijn' }, s);
  }

  // ruitjes onder de x-as op dagen met medicatie
  rijen.forEach((r, i) => { if (r.med.length) { const cx = x(i), cy = y(0) + 6; el('path', { d: `M${cx} ${cy - 3.5}L${cx + 3.5} ${cy}L${cx} ${cy + 3.5}L${cx - 3.5} ${cy}Z`, fill: 'var(--tekst)' }, s); } });

  const puntR = rijen.length > 120 ? 2.5 : rijen.length > 45 ? 3.5 : 4.5;
  waarden.forEach((v, i) => { if (v != null) el('circle', { cx: x(i), cy: y(v), r: puntR, fill: kleurVan(Math.round(v)), class: 'punt' }, s); });

  // aanraaklaag met kruislijn
  const kruis = el('line', { y1: T, y2: H - B, class: 'kruis', visibility: 'hidden' }, s);
  const vlak = el('rect', { x: L, y: 0, width: W - L - R, height: H, class: 'hit' }, s);
  function toon(ev) {
    const pt = s.getBoundingClientRect();
    const sx = ((ev.clientX - pt.left) / pt.width) * W;
    const i = rijen.length === 1 ? 0 : Math.max(0, Math.min(rijen.length - 1, Math.round(((sx - L) / (W - L - R)) * (rijen.length - 1))));
    kruis.setAttribute('x1', x(i)); kruis.setAttribute('x2', x(i)); kruis.setAttribute('visibility', 'visible');
    toonTip(tipDag(rijen[i]), ev.clientX, pt.top + (y(waarden[i] ?? 12) / H) * pt.height);
  }
  vlak.addEventListener('pointerdown', toon);
  vlak.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' || ev.buttons) toon(ev); });
  vlak.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') { verbergTip(); kruis.setAttribute('visibility', 'hidden'); } });
  houder.appendChild(s);
}

/* Kalender: één rij per week, elke dag = 3 strookjes */
function grafiekKalender(houder, rijen) {
  const eerste = rijen[0].datum;
  const start = plusDagen(eerste, -weekdagIdx(eerste));
  const laatste = rijen[rijen.length - 1].datum;
  const weken = Math.ceil((dagenTussen(start, laatste).length) / 7);
  const W = 340, L = 44, T = 16, gap = 3;
  const cw = (W - L - gap * 6) / 7, ch = 30;
  const H = T + weken * (ch + gap);
  const s = svg(W, H);
  WEEKDAGEN.forEach((w, i) => { const t = el('text', { x: L + i * (cw + gap) + cw / 2, y: 10, 'text-anchor': 'middle' }, s); t.textContent = w; });
  const perDatum = Object.fromEntries(rijen.map((r) => [r.datum, r]));
  let vorigeMaand = -1;
  for (let wk = 0; wk < weken; wk++) {
    const maandag = plusDagen(start, wk * 7);
    const yy = T + wk * (ch + gap);
    const m = ontleed(maandag).getMonth();
    if (m !== vorigeMaand) {
      const t = el('text', { x: 0, y: yy + ch / 2 + 3 }, s);
      t.textContent = ontleed(maandag).toLocaleDateString('nl-BE', { month: 'short' });
      vorigeMaand = m;
    }
    for (let i = 0; i < 7; i++) {
      const datum = plusDagen(maandag, i);
      const r = perDatum[datum];
      const xx = L + i * (cw + gap);
      if (!r) continue;
      const g = el('g', {}, s);
      DELEN.forEach((d, j) => {
        const v = r[d.key];
        el('rect', { x: xx, y: yy + j * (ch / 3), width: cw, height: ch / 3 - 1, rx: 2, fill: v == null ? 'var(--rooster)' : kleurVan(v) }, g);
      });
      if (r.med.length) el('circle', { cx: xx + cw - 5, cy: yy + 5, r: 3, fill: '#ffffff', stroke: '#111111', 'stroke-width': 1.5 }, g);
      const hit = el('rect', { x: xx, y: yy, width: cw, height: ch, class: 'hit' }, g);
      hit.addEventListener('click', (ev) => { ev.stopPropagation(); const b = hit.getBoundingClientRect(); toonTip(tipDag(r), b.left + b.width / 2, b.top); });
    }
  }
  houder.appendChild(s);
}

/* Gestapelde horizontale balken: aandeel per kleurblok */
function grafiekVerdeling(houder, perDeel) {
  const reeksen = [...DELEN.map((d) => [d.label, perDeel[d.key]]), ['Alles samen', DELEN.flatMap((d) => perDeel[d.key])]];
  const W = 340, L = 78, R = 4, bh = 22, gap = 12;
  const H = reeksen.length * (bh + gap) + 18;
  const s = svg(W, H);
  reeksen.forEach(([lbl, a], ri) => {
    const yy = ri * (bh + gap);
    const t = el('text', { x: 0, y: yy + bh / 2 + 4 }, s); t.textContent = lbl;
    if (!a.length) return;
    let xx = L;
    BLOKKEN.forEach((b) => {
      const n = a.filter((v) => v >= b.min && v <= b.max).length;
      if (!n) return;
      const breed = (n / a.length) * (W - L - R);
      const r = el('rect', { x: xx, y: yy, width: Math.max(0, breed - 2), height: bh, rx: 3, fill: b.kleur }, s);
      const pct = Math.round((n / a.length) * 100);
      if (breed > 30) { const tt = el('text', { x: xx + breed / 2 - 1, y: yy + bh / 2 + 4, 'text-anchor': 'middle', style: `fill:${b.tekst};font-weight:600` }, s); tt.textContent = pct + '%'; }
      const hit = el('rect', { x: xx, y: yy, width: breed, height: bh, class: 'hit' }, s);
      hit.addEventListener('click', (ev) => { ev.stopPropagation(); const bb = r.getBoundingClientRect(); toonTip(`<b>${lbl}</b><br><span class="sw" style="background:${b.kleur}"></span>${b.min}–${b.max} (${b.naam})<br>${n} keer · ${pct}%`, bb.left + bb.width / 2, bb.top); });
      xx += breed;
    });
  });
  // schaal-legende onderaan
  const ly = reeksen.length * (bh + gap) + 2;
  const lw = (W - L - R) / 6;
  BLOKKEN.forEach((b, i) => {
    el('rect', { x: L + i * lw, y: ly, width: 10, height: 10, rx: 2, fill: b.kleur }, s);
    const t = el('text', { x: L + i * lw + 13, y: ly + 9 }, s); t.textContent = `${b.min}–${b.max}`;
  });
  houder.appendChild(s);
}

/* Balken per weekdag */
function grafiekWeekdag(houder, ingevuld) {
  const W = 340, H = 170, L = 26, R = 4, T = 14, B = 34;
  const s = svg(W, H);
  const y = (v) => T + (1 - v / 24) * (H - T - B);
  [0, 8, 16, 24].forEach((v) => {
    el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'rooster' }, s);
    const t = el('text', { x: L - 5, y: y(v) + 3, 'text-anchor': 'end' }, s); t.textContent = v;
  });
  const kol = (W - L - R) / 7;
  const bw = Math.min(28, kol - 10);
  WEEKDAGEN.forEach((w, i) => {
    const a = ingevuld.filter((r) => weekdagIdx(r.datum) === i).map((r) => r.gem);
    const cx = L + kol * i + kol / 2;
    const t = el('text', { x: cx, y: H - 18, 'text-anchor': 'middle', style: 'font-weight:600' }, s); t.textContent = w;
    const tn = el('text', { x: cx, y: H - 5, 'text-anchor': 'middle' }, s); tn.textContent = a.length;
    if (!a.length) return;
    const g = gem(a);
    const h = y(0) - y(g);
    // afgeronde bovenkant, vlak op de basislijn
    const r = Math.min(4, bw / 2, h);
    const x0 = cx - bw / 2, y0 = y(g);
    el('path', { d: `M${x0} ${y(0)}V${y0 + r}Q${x0} ${y0} ${x0 + r} ${y0}H${x0 + bw - r}Q${x0 + bw} ${y0} ${x0 + bw} ${y0 + r}V${y(0)}Z`, fill: kleurVan(Math.round(g)), stroke: 'rgba(127,127,127,.35)', 'stroke-width': 0.5 }, s);
    const tv = el('text', { x: cx, y: y0 - 4, 'text-anchor': 'middle', style: 'fill:var(--tekst)' }, s); tv.textContent = fmt(g);
    const hit = el('rect', { x: cx - kol / 2, y: T, width: kol, height: H - T - B, class: 'hit' }, s);
    hit.addEventListener('click', (ev) => { ev.stopPropagation(); const bb = hit.getBoundingClientRect(); toonTip(`<b>${w}</b> · ${a.length} dagen<br>Gemiddeld ${fmt(g)} · mediaan ${fmt(mediaan(a))}`, bb.left + bb.width / 2, bb.top + 20); });
  });
  el('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'as' }, s);
  houder.appendChild(s);
}

/* ------------------------------------------------------------------ */
/* AI-scherm                                                          */
/* ------------------------------------------------------------------ */
function maakPrompt() {
  const p = berekenPeriode();
  const rijen = verzamel(p).filter((r) => r.gem != null || r.notitie.trim() || r.med.length);
  const metNotities = document.getElementById('ai-notities').checked;
  const metMed = document.getElementById('ai-medicatie').checked && rijen.some((r) => r.med.length);
  const focus = document.getElementById('ai-focus').value.trim();

  const kopregels = [
    'Ik houd een energiedagboek bij. Per dagdeel (VM = voormiddag, NM = namiddag, AV = avond) geef ik mijn energieniveau een score van 0 (helemaal leeg) tot 24 (topenergie). '
      + 'De schaal is ingedeeld in kleurblokken: 0–3 zwart, 4–7 rood, 8–11 oranje, 12–15 lichtblauw, 16–19 lichtgroen, 20–24 donkergroen.',
    metNotities ? 'Per dag schrijf ik ook vrije notities.' : 'Ik deel de scores zonder notities.',
    metMed ? 'Ik noteer ook medicatie die ik "indien nodig" neem (middel, hoeveelheid, reden). Houd er rekening mee dat ik die vaak neem omdat ik me minder goed voel: kijk dus ook naar de energie op de dag erna en wees voorzichtig met oorzaak en gevolg.' : '',
    '',
    `Periode: ${p.van} tot ${p.tot} (${dagenTussen(p.van, p.tot).length} dagen, waarvan ${rijen.filter((r) => r.gem != null).length} met scores).`,
    '',
    'Analyseer deze gegevens voor mij, in het Nederlands:',
    '1. Beschrijf de belangrijkste patronen in mijn energie (per dagdeel, per weekdag, trends over de tijd, schommelingen).',
    metNotities ? '2. Zoek verbanden tussen wat ik in mijn notities schrijf (activiteiten, slaap, voeding, gebeurtenissen, stemming…) en mijn energiescores, ook met een vertraging van een dag.' : '2. Wijs op opvallende dagen of reeksen.',
    '3. Formuleer enkele voorzichtige hypotheses en geef aan hoe sterk het bewijs is (aantal dagen, mogelijke toeval of andere verklaringen).',
    '4. Stel concrete dingen voor die ik de komende weken kan noteren of uitproberen om die hypotheses te toetsen.',
    'Wees eerlijk als de gegevens te beperkt zijn om iets te besluiten. Geef geen medische diagnose.',
  ];
  if (focus) kopregels.push('', 'Mijn specifieke vraag of focus: ' + focus);
  kopregels.push('', 'Gegevens (datum; weekdag; VM; NM; AV' + (metMed ? '; medicatie' : '') + (metNotities ? '; notitie' : '') + '). Een lege waarde betekent niet ingevuld:');

  const regels = rijen.map((r) => {
    const delen = [r.datum, WEEKDAGEN[weekdagIdx(r.datum)], r.vm ?? '', r.nm ?? '', r.av ?? ''];
    if (metMed) delen.push(r.med.map((m) => medTekst(m) + (m.reden ? ` (reden: ${m.reden}${m.toelichting ? ', ' + m.toelichting : ''})` : m.toelichting ? ` (${m.toelichting})` : '')).join(', '));
    if (metNotities) delen.push(r.notitie.replace(/\s*\n\s*/g, ' / ').trim());
    return delen.join('; ');
  });
  return { tekst: kopregels.join('\n') + '\n' + regels.join('\n'), aantal: rijen.length };
}

function tekenAI() {
  tekenPeriodeKeuze(document.querySelector('#view-ai .periodekeuze'), tekenAI);
  const { tekst, aantal } = maakPrompt();
  document.getElementById('ai-voorbeeld').textContent = tekst;
  document.getElementById('ai-kopieer').disabled = !aantal;
  document.getElementById('ai-status').textContent = aantal ? `${aantal} dagen met gegevens · ${tekst.length.toLocaleString('nl-BE')} tekens` : 'Geen gegevens in deze periode.';
}
document.getElementById('ai-notities').addEventListener('change', tekenAI);
document.getElementById('ai-medicatie').addEventListener('change', tekenAI);
document.getElementById('ai-focus').addEventListener('input', () => { document.getElementById('ai-voorbeeld').textContent = maakPrompt().tekst; });
document.getElementById('ai-kopieer').addEventListener('click', async () => {
  const { tekst } = maakPrompt();
  const st = document.getElementById('ai-status');
  try {
    await navigator.clipboard.writeText(tekst);
    st.textContent = 'Gekopieerd ✓. Tik op "Open Claude" en plak de tekst in een nieuw gesprek.';
  } catch {
    // Reserve: selecteer de tekst zodat je hem zelf kunt kopiëren.
    const d = document.querySelector('#view-ai details'); d.open = true;
    const r = document.createRange(); r.selectNodeContents(document.getElementById('ai-voorbeeld'));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    st.textContent = 'Automatisch kopiëren lukte niet. De tekst is geselecteerd: kies "Kopieer".';
  }
});

/* ------------------------------------------------------------------ */
/* MEER-scherm: backup, legende, demo, wissen                         */
/* ------------------------------------------------------------------ */
function tekenMeer() {
  tekenMedInstellingen();
  document.getElementById('legende').innerHTML = BLOKKEN.map((b) =>
    `<div><b style="background:${b.kleur};color:${b.tekst}">${b.min}–${b.max}</b>${b.naam}</div>`).join('');
  const lb = data.meta && data.meta.laatsteBackup;
  const aantal = Object.keys(data.dagen).length;
  document.getElementById('laatstebackup').textContent = `${aantal} dagen opgeslagen. ` + (lb ? `Laatste backup: ${new Date(lb).toLocaleString('nl-BE')}.` : 'Nog nooit een backup gemaakt.');
  document.getElementById('versie').textContent = `Energiedagboek versie ${VERSIE}`;
}

document.getElementById('exporteer').addEventListener('click', async () => {
  slaNotitieNuOp();
  const naam = `energiedagboek-backup-${vandaag()}.json`;
  const inhoud = JSON.stringify({ ...data, geexporteerd: new Date().toISOString() }, null, 2);
  const bestand = new File([inhoud], naam, { type: 'application/json' });
  const st = document.getElementById('backupstatus');
  try {
    if (navigator.canShare && navigator.canShare({ files: [bestand] })) {
      await navigator.share({ files: [bestand], title: 'Energiedagboek backup' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(bestand); a.download = naam; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    data.meta = { ...(data.meta || {}), laatsteBackup: new Date().toISOString() };
    bewaar(); tekenMeer();
    st.textContent = 'Backup gemaakt ✓';
  } catch (e) {
    if (e.name !== 'AbortError') st.textContent = 'Backup mislukt: ' + e.message;
  }
});

// Voegt een dag uit een backup samen met wat er al staat, zonder iets te wissen.
function voegDagSamen(bestaand, nieuw) {
  if (!bestaand) return nieuw;
  const uit = { ...bestaand };
  DELEN.forEach((dl) => { if (nieuw[dl.key] != null) uit[dl.key] = nieuw[dl.key]; });
  const n1 = (bestaand.notitie || '').trim(), n2 = (nieuw.notitie || '').trim();
  uit.notitie = !n2 || n1.includes(n2) ? n1 : !n1 || n2.includes(n1) ? n2 : n1 + '\n' + n2;
  const sleutel = (m) => [m.naam, m.hoeveelheid, m.reden, m.toelichting].join('|');
  const med = [...(bestaand.medicatie || [])];
  (nieuw.medicatie || []).forEach((m) => { if (!med.some((x) => sleutel(x) === sleutel(m))) med.push(m); });
  uit.medicatie = med;
  if (!nieuw.demo) delete uit.demo;
  return uit;
}

document.getElementById('importeer').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  const st = document.getElementById('backupstatus');
  try {
    const d = JSON.parse(await f.text());
    if (!d || typeof d.dagen !== 'object') throw new Error('Dit is geen geldig backupbestand.');
    const n = Object.keys(d.dagen).length;
    const keuze = confirm(`Bestand met ${n} dagen gevonden.\n\nOK = samenvoegen met wat er nu staat. Scores uit het bestand vullen aan of vervangen, notities en medicatie worden toegevoegd. Niets wordt gewist.\nAnnuleren = niets doen.`);
    if (!keuze) return;
    for (const s in d.dagen) data.dagen[s] = voegDagSamen(data.dagen[s], d.dagen[s]);
    if (d.instellingen) {
      const inst = instellingen();
      (d.instellingen.middelen || []).forEach((m) => { if (!inst.middelen.some((x) => x.id === m.id || x.naam === m.naam)) inst.middelen.push(m); });
      (d.instellingen.redenen || []).forEach((r) => { if (!inst.redenen.includes(r)) inst.redenen.push(r); });
    }
    bewaar(); tekenMeer();
    st.textContent = `${n} dagen teruggezet ✓`;
  } catch (e) {
    st.textContent = 'Terugzetten mislukt: ' + e.message;
  }
});

document.getElementById('wisalles').addEventListener('click', () => {
  if (!confirm('Weet je zeker dat je ALLE scores en notities wilt wissen? Dit kan niet ongedaan gemaakt worden.')) return;
  if (!confirm('Laatste kans: heb je een backup? Alles wissen?')) return;
  data = { versie: 1, dagen: {}, meta: {}, instellingen: data.instellingen };
  bewaar(); tekenMeer();
});

/* Voorbeelddata om te testen */
document.getElementById('demo').addEventListener('click', () => {
  const zinnen = {
    goed: ['Goed geslapen, 8 uur.', 'Ochtendwandeling gemaakt.', 'Gesport: fietsen.', 'Rustige werkdag.', 'Leuk afgesproken met vrienden.', 'Gezond gegeten.'],
    slecht: ['Slecht geslapen.', 'Veel vergaderingen.', 'Hoofdpijn in de namiddag.', 'Laat opgebleven.', 'Drukke dag, veel stress.', 'Te veel koffie.'],
  };
  let n = 0;
  for (let i = 59; i >= 0; i--) {
    const s = plusDagen(vandaag(), -i);
    if (data.dagen[s] && !data.dagen[s].demo) continue; // eigen gegevens niet overschrijven
    if (Math.random() < 0.08) continue; // af en toe een vergeten dag
    const wd = weekdagIdx(s);
    const sport = Math.random() < 0.35;
    const slaap = Math.random() < 0.25;
    let basis = 13 + (wd >= 5 ? 3 : 0) + (sport ? 3 : 0) - (slaap ? 6 : 0) + (Math.random() * 4 - 2);
    const r = (v) => Math.max(0, Math.min(24, Math.round(v + (Math.random() * 4 - 2))));
    const notitie = [
      slaap ? 'Slecht geslapen.' : (Math.random() < 0.4 ? 'Goed geslapen.' : ''),
      sport ? 'Gesport: ' + (Math.random() < 0.5 ? 'fietsen.' : 'zwemmen.') : '',
      basis < 11 ? zinnen.slecht[Math.floor(Math.random() * zinnen.slecht.length)] : zinnen.goed[Math.floor(Math.random() * zinnen.goed.length)],
    ].filter(Boolean).join(' ');
    const medicatie = basis < 12 && Math.random() < 0.5 ? [{ middelId: null, naam: 'Voorbeeldmiddel', eenheid: 'mg', hoeveelheid: Math.random() < 0.5 ? 500 : 1000, reden: slaap ? 'Slaapproblemen' : 'Hoofdpijn', toelichting: '' }] : [];
    data.dagen[s] = { vm: r(basis + 1), nm: r(basis - 2), av: r(basis - 3 + (sport ? 2 : 0)), notitie, medicatie, demo: true, gewijzigd: new Date().toISOString() };
    n++;
  }
  bewaar(); tekenMeer();
  alert(`${n} dagen voorbeelddata geladen. Kijk bij Statistiek en AI.`);
});
document.getElementById('demoweg').addEventListener('click', () => {
  let n = 0;
  for (const s in data.dagen) if (data.dagen[s].demo) { delete data.dagen[s]; n++; }
  bewaar(); tekenMeer();
  alert(`${n} dagen voorbeelddata gewist.`);
});


/* ------------------------------------------------------------------ */
/* PDF-RAPPORT (via het afdrukvenster van iOS → bewaren als PDF)      */
/* ------------------------------------------------------------------ */
const RAPPORT_ONDERDELEN = [
  ['samenvatting', 'Samenvatting en cijfers'],
  ['grafieken', 'Grafieken'],
  ['medicatie', 'Medicatie'],
  ['dagen', 'Dag-per-dag overzicht'],
  ['notities', 'Notities in het dagoverzicht'],
];
let rapportOpen = false;
function rapportOpties() {
  const inst = instellingen();
  if (!inst.rapport) inst.rapport = { samenvatting: true, grafieken: true, medicatie: true, dagen: true, notities: false };
  return inst.rapport;
}

function tekenRapportKaart() {
  const el = document.getElementById('rapportkaart');
  if (!el) return;
  if (!rapportOpen) {
    el.innerHTML = `<div class="kaartkop"><h2 style="margin:0">PDF-rapport</h2><button type="button" id="rapportopen">Maken…</button></div>
      <p class="klein">Een overzicht van de gekozen periode om te bewaren of te delen.</p>`;
    document.getElementById('rapportopen').addEventListener('click', () => { rapportOpen = true; tekenRapportKaart(); });
    return;
  }
  const o = rapportOpties();
  const p = berekenPeriode();
  el.innerHTML = `<h2>PDF-rapport</h2>
    <p class="klein" style="margin-top:0">Periode: ${datumKort(p.van)} ${ontleed(p.van).getFullYear()} – ${datumKort(p.tot)} ${ontleed(p.tot).getFullYear()}. Kies hierboven een andere periode als je wilt.</p>
    ${RAPPORT_ONDERDELEN.map(([k, l]) => `<label class="vink"><input type="checkbox" data-o="${k}" ${o[k] ? 'checked' : ''} ${k === 'notities' && !o.dagen ? 'disabled' : ''}> ${l}</label>`).join('')}
    <div class="knoppen">
      <button type="button" id="rapportsluit">Annuleren</button>
      <button type="button" class="primair" id="rapportmaak">Maak PDF</button>
    </div>
    <p class="klein">Het afdrukvenster opent. Tik daar rechtsboven op het deel-icoon en kies <b>Bewaar in Bestanden</b>, of deel de PDF via Mail of WhatsApp.</p>`;
  el.querySelectorAll('[data-o]').forEach((c) => c.addEventListener('change', () => { o[c.dataset.o] = c.checked; bewaar(); tekenRapportKaart(); }));
  document.getElementById('rapportsluit').addEventListener('click', () => { rapportOpen = false; tekenRapportKaart(); });
  document.getElementById('rapportmaak').addEventListener('click', maakRapport);
}

function bouwRapport() {
  const o = rapportOpties();
  const p = berekenPeriode();
  const rijen = verzamel(p);
  const ingevuld = rijen.filter((r) => r.gem != null);
  const perDeel = {};
  DELEN.forEach((d) => { perDeel[d.key] = rijen.map((r) => r[d.key]).filter((v) => v != null); });
  const dagGem = ingevuld.map((r) => r.gem);
  const vak = (v) => (v == null ? '<td class="rv"></td>' : `<td class="rv" style="background:${blokVan(v).kleur};color:${blokVan(v).tekst}">${v}</td>`);
  const vakGem = (v) => (v == null ? '<td class="rv"></td>' : `<td class="rv" style="background:${blokVan(Math.round(v)).kleur};color:${blokVan(Math.round(v)).tekst}">${fmt(v)}</td>`);

  const r = document.getElementById('rapport');
  r.innerHTML = `
    <header class="rkop">
      <h1>Energiedagboek</h1>
      <p>${datumLang(p.van)} – ${datumLang(p.tot)} · ${rijen.length} dagen, waarvan ${ingevuld.length} met scores</p>
      <p class="rlegende">Schaal 0–24: ${BLOKKEN.map((b) => `<span><i style="background:${b.kleur}"></i>${b.min}–${b.max}</span>`).join('')}</p>
    </header>
    ${o.samenvatting ? `
    <section class="rsectie">
      <h2>Samenvatting</h2>
      <table class="rtabel">
        <thead><tr><th></th><th>n</th><th>gemiddelde</th><th>mediaan</th><th>min</th><th>max</th><th>sd</th></tr></thead>
        <tbody>${[...DELEN.map((d) => [d.label, perDeel[d.key]]), ['Daggemiddelde', dagGem]].map(([l, a]) => `
          <tr><td>${l}</td><td>${a.length}</td>${vakGem(gem(a))}<td>${fmt(mediaan(a))}</td><td>${a.length ? fmtKort(Math.min(...a)) : '–'}</td><td>${a.length ? fmtKort(Math.max(...a)) : '–'}</td><td>${fmt(sd(a))}</td></tr>`).join('')}</tbody>
      </table>
      <h3>Gemiddelde per weekdag</h3>
      <table class="rtabel"><thead><tr>${WEEKDAGEN.map((w) => `<th>${w}</th>`).join('')}</tr></thead>
        <tbody><tr>${WEEKDAGEN.map((_, i) => vakGem(gem(ingevuld.filter((x) => weekdagIdx(x.datum) === i).map((x) => x.gem)))).join('')}</tr></tbody></table>
    </section>` : ''}
    ${o.grafieken && ingevuld.length ? `
    <section class="rsectie grafiek"><h2>Verloop daggemiddelde</h2><div id="r-verloop"></div>
      <p class="rklein">Lijn: daggemiddelde${rijen.length >= 14 ? ' · stippellijn: 7-daags gemiddelde' : ''}${rijen.some((x) => x.med.length) ? ' · ◆ medicatie genomen' : ''}</p></section>
    <section class="rsectie grafiek"><h2>Tijd per kleurblok</h2><div id="r-verdeling"></div></section>
    <section class="rsectie grafiek rkal"><h2>Kalender</h2><div id="r-kalender"></div>
      <p class="rklein">Per dag van boven naar onder: voormiddag, namiddag, avond. Wit bolletje: medicatie genomen.</p></section>` : ''}
    ${o.medicatie ? '<div id="r-med"></div>' : ''}
    ${o.dagen ? `
    <section class="rsectie-los">
      <h2>Dag per dag</h2>
      <table class="rtabel rdagen">
        <thead><tr><th>Datum</th><th>VM</th><th>NM</th><th>AV</th><th>Gem.</th><th>Medicatie</th>${o.notities ? '<th>Notitie</th>' : ''}</tr></thead>
        <tbody>${rijen.filter((x) => x.gem != null || x.med.length || (o.notities && x.notitie.trim())).map((x) => `
          <tr><td class="rdatum">${WEEKDAGEN[weekdagIdx(x.datum)]} ${ontleed(x.datum).toLocaleDateString('nl-BE', { day: 'numeric', month: 'numeric', year: '2-digit' })}</td>
          ${vak(x.vm)}${vak(x.nm)}${vak(x.av)}<td>${x.gem != null ? fmt(x.gem) : ''}</td>
          <td class="rtekst">${x.med.map((m) => escapeHtml(medTekst(m)) + (m.reden ? ` <span class="rgrijs">(${escapeHtml(m.reden)})</span>` : '')).join('<br>')}</td>
          ${o.notities ? `<td class="rtekst">${escapeHtml(x.notitie)}</td>` : ''}</tr>`).join('')}</tbody>
      </table>
    </section>` : ''}
    <footer class="rvoet">Gemaakt op ${new Date().toLocaleString('nl-BE')} met Energiedagboek ${VERSIE}</footer>`;

  if (o.grafieken && ingevuld.length) {
    grafiekVerloop(document.getElementById('r-verloop'), rijen, 'gem');
    grafiekVerdeling(document.getElementById('r-verdeling'), perDeel);
    grafiekKalender(document.getElementById('r-kalender'), rijen);
  }
  if (o.medicatie) {
    tekenMedStats(rijen, ingevuld, document.getElementById('r-med'));
    const k = document.querySelector('#r-med .kaart');
    if (k) k.className = 'rsectie';
  }
}

function maakRapport() {
  slaNotitieNuOp();
  bouwRapport();
  const p = berekenPeriode();
  const oudeTitel = document.title;
  document.title = `Energiedagboek ${p.van} tot ${p.tot}`; // wordt de bestandsnaam van de PDF
  setTimeout(() => {
    window.print();
    setTimeout(() => { document.title = oudeTitel; }, 1000);
  }, 50);
}

/* ------------------------------------------------------------------ */
/* Start                                                              */
/* ------------------------------------------------------------------ */
// Als de app 's nachts openstaat en een nieuwe dag begint, spring naar vandaag.
let laatsteVandaag = vandaag();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && vandaag() !== laatsteVandaag) {
    if (gekozenDatum === laatsteVandaag) gekozenDatum = vandaag();
    laatsteVandaag = vandaag();
    if (huidigeView === 'dag') tekenDag();
  }
});

tekenDag();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker niet geregistreerd', e));
}
