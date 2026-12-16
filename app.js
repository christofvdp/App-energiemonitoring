/*! Energiedagboek - Copyright (c) 2026 Christof Van de Putte. Alle rechten voorbehouden.
    Kopiëren, wijzigen, verspreiden of commercieel gebruik zonder schriftelijke
    toestemming is verboden. Zie LICENSE. */
/* Energiedagboek — alle gegevens blijven lokaal op het toestel (localStorage). */
'use strict';

const VERSIE = '0.28.0';
const RECHTHEBBENDE = 'Christof Van de Putte';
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
let eigenData = data;   // het eigen dagboek, ook terwijl een gedeeld dagboek open staat
let leesmodus = null;   // { id, naam, gemaakt, van, tot, inhoud } als een gedeeld dagboek open staat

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
  if (leesmodus) return true; // een gedeeld dagboek wordt nooit gewijzigd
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
  if (leesmodus) return false;
  const huidig = { ...dag(s), ...veranderingen, gewijzigd: new Date().toISOString() };
  const leeg = DELEN.every((d) => huidig[d.key] == null) && !(huidig.notitie || '').trim() && !(huidig.medicatie || []).length && huidig.alcohol == null && huidig.werk == null && huidig.slaap == null;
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
// Effect van een inname indien nodig: 0 = niet geholpen … 3 = volledig geholpen
const EFFECTEN = ['niet geholpen', 'een beetje', 'goed', 'volledig geholpen'];
const effectTekst = (m) => (m.effect == null ? '' : EFFECTEN[m.effect]);
const medVolledig = (m) => [m.reden ? `reden: ${m.reden}` : '', m.effect != null ? `effect: ${EFFECTEN[m.effect]}` : '', m.toelichting || '', m.effectNotitie ? `effect-notitie: ${m.effectNotitie}` : ''].filter(Boolean).join('; ');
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
  elNotitie.readOnly = !!leesmodus;
  elOpgeslagen.textContent = '';
  medFormOpen = false;
  tekenOntvanger();
  tekenTeller();
  tekenMed();
  tekenAlcohol();
  tekenWerk();
  tekenSlaap();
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
        <li class="medinname"><div class="medinfo"><b>${escapeHtml(medTekst(m))}</b>${m.reden ? ` · ${escapeHtml(m.reden)}` : ''}${m.toelichting ? `<div class="klein" style="margin:2px 0 0">${escapeHtml(m.toelichting)}</div>` : ''}
          <div class="effectrij"><span class="klein">Effect:</span>${EFFECTEN.map((e, k) => `<button type="button" class="effectchip e${k}${m.effect === k ? ' aan' : ''}" data-i="${i}" data-effect="${k}">${e}</button>`).join('')}</div>
          ${m.effect != null || m.effectNotitie ? `<input type="text" class="effectnotitie" data-i="${i}" value="${escapeHtml(m.effectNotitie || '')}" placeholder="Toelichting bij het effect (optioneel)">` : '<div class="klein" style="margin:2px 0 0">Nog in te vullen: tik aan hoe goed het hielp.</div>'}</div>
        <button type="button" class="wegknop" data-i="${i}" aria-label="Verwijder">✕</button></li>`).join('')}</ul>`
    : `<p class="klein" style="margin-top:0">Niets genoteerd voor deze dag.</p>`;
  const zetEffect = (i, wijziging) => {
    const nieuw = lijst.map((m, k) => (k === i ? { ...m, ...wijziging } : m));
    zetDag(gekozenDatum, { medicatie: nieuw });
  };
  elLijst.querySelectorAll('.effectchip').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.i), k = Number(b.dataset.effect);
    zetEffect(i, { effect: lijst[i].effect === k ? null : k }); tekenMed();
  }));
  elLijst.querySelectorAll('.effectnotitie').forEach((inp) => inp.addEventListener('change', () => { zetEffect(Number(inp.dataset.i), { effectNotitie: inp.value.trim() }); }));
  elLijst.querySelectorAll('.wegknop').forEach((b) => b.addEventListener('click', () => {
    if (!confirm('Deze inname verwijderen?')) return;
    const nieuw = [...lijst]; nieuw.splice(Number(b.dataset.i), 1);
    zetDag(gekozenDatum, { medicatie: nieuw }); tekenMed(); tekenMini(); tekenTeller();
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
      medKeuze = { middelId: middelen.some((m) => m.id === medKeuze.middelId) ? medKeuze.middelId : middelen[0].id, reden: null, effect: null };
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
      <div class="lbl">Effect <span class="klein">(kan ook later, als je het effect kent)</span></div>
      <div class="chips wrap">${EFFECTEN.map((e, k) => `<button type="button" class="effectchip e${k}${medKeuze.effect === k ? ' aan' : ''}" data-fe="${k}">${e}</button>`).join('')}</div>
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
  elForm.querySelectorAll('[data-fe]').forEach((b) => b.addEventListener('click', () => {
    const k = Number(b.dataset.fe);
    medKeuze.effect = medKeuze.effect === k ? null : k;
    elForm.querySelectorAll('[data-fe]').forEach((x) => x.classList.toggle('aan', Number(x.dataset.fe) === medKeuze.effect));
  }));
  document.getElementById('medannuleer').addEventListener('click', () => { medFormOpen = false; tekenMed(); });
  document.getElementById('medbewaar').addEventListener('click', () => {
    const ruw = document.getElementById('meddosis').value.replace(',', '.').trim();
    const dosis = ruw === '' ? null : Number(ruw);
    if (ruw !== '' && (Number.isNaN(dosis) || dosis < 0)) { alert('Vul een geldige hoeveelheid in, bv. 500 of 0,5.'); return; }
    const item = { id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), middelId: gekozen.id, naam: gekozen.naam, eenheid: gekozen.eenheid || '', hoeveelheid: dosis, reden: medKeuze.reden, toelichting: document.getElementById('medtoelichting').value.trim(), effect: medKeuze.effect ?? null };
    zetDag(gekozenDatum, { medicatie: [...(dag(gekozenDatum).medicatie || []), item] });
    medFormOpen = false; tekenMed(); tekenMini(); tekenTeller();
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
    <p class="klein">Verwijder je een middel of reden, dan blijven eerder genoteerde innames gewoon bewaard.</p>

    <h2 style="margin-top:20px">Teller "dagen zonder noodmedicatie"</h2>
    <label class="vink"><input type="checkbox" id="teller-tonen" ${tellerInstellingen().tonen ? 'checked' : ''}> Teller tonen op het Dag-scherm</label>
    <label class="vink"><input type="checkbox" id="teller-confetti" ${tellerInstellingen().confetti ? 'checked' : ''} ${tellerInstellingen().tonen ? '' : 'disabled'}> Confetti bij elke 5 dagen</label>
    <p class="klein">Noodmedicatie nemen wanneer het nodig is, is geen falen. Werkt de teller voor jou eerder als druk dan als steun, zet hem dan gerust uit: je gegevens en statistieken blijven gewoon bewaard.</p>`;
  document.getElementById('teller-tonen').addEventListener('change', (e) => { tellerInstellingen().tonen = e.target.checked; bewaar(); tekenMedInstellingen(); tekenTeller(); });
  document.getElementById('teller-confetti').addEventListener('change', (e) => { tellerInstellingen().confetti = e.target.checked; bewaar(); });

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
  { id: '14', label: '14 dagen' },
  { id: '30', label: '30 dagen' },
  { id: '90', label: '3 maanden' },
  { id: '365', label: '1 jaar' },
  { id: 'alles', label: 'Alles' },
  { id: 'eigen', label: 'Zelf kiezen' },
];
let periode = { id: '30', van: plusDagen(vandaag(), -29), tot: vandaag() };

function berekenPeriode() {
  const t = leesmodus && leesmodus.tot < vandaag() ? leesmodus.tot : vandaag();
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
    return { datum: s, med: e.medicatie || [], alc: e.alcohol ?? null, wk: e.werk ?? null, sl: e.slaap ?? null, vm: e.vm ?? null, nm: e.nm ?? null, av: e.av ?? null, notitie: e.notitie || '', gem: e.vm != null || e.nm != null || e.av != null ? dagGemiddelde(e) : null };
  });
  return rijen;
}

/* ------------------------------------------------------------------ */
/* STATISTIEK-scherm                                                  */
/* ------------------------------------------------------------------ */
let reeksKeuze = 'gem';
let toonAnalyse = false; // statistische analyse pas tonen na een tik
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
      <div class="lagenkeuze">${GRAFIEK_LAGEN.map(([k, l]) => `<label class="laagvink"><input type="checkbox" data-laag="${k}" ${grafiekLagen()[k] ? 'checked' : ''}><span class="laagicoon ${k}"></span>${l}</label>`).join('')}</div>
      <div class="grafiek" id="g-verloop"></div>
      ${rijen.length < 14 && grafiekLagen().gem7 ? '<p class="klein">Het 7-daags gemiddelde verschijnt vanaf een periode van 14 dagen.</p>' : ''}
      <p class="klein">Bolletjes hebben de kleur van hun blok. Tik op de grafiek voor details.</p>
      <div id="concl-trend"></div>
    </div>

    <div class="kaart" id="rapportkaart"></div>

    <div class="analyseknoppen">
      <button type="button" id="analyse-toggle" class="${toonAnalyse ? '' : 'primair'}">${toonAnalyse ? '▴ Statistische analyse verbergen' : '📊 Statistische analyse tonen'}</button>
      ${toonAnalyse ? `<button type="button" id="interp-toggle">${interpretatieOpen ? '▴ Alle interpretaties sluiten' : '🔎 Alle interpretaties openen'}</button>` : ''}
    </div>

    ${toonAnalyse ? `
    <div id="analyse">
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
      <div id="concl-weekdag"></div>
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

    <div id="artsvragen"></div>
    <div class="kaart" id="verbandkaart"></div>
    <div id="schemastats"></div>
    <div id="medstats"></div>
    <div id="slaapstats"></div>
    <div id="alcstats"></div>
    <div id="werkstats"></div>

    <div class="kaart">
      <h2>Woorden in je notities</h2>
      <p class="klein" style="margin-top:0">Woorden die op minstens 3 dagen voorkomen, met het verschil in daggemiddelde ten opzichte van dagen zonder dat woord. Dit is verkennend: het toont samenhang, geen oorzaak.</p>
      <div id="woordlijsten" style="margin-top:12px"></div>
      <label class="veld">Zoek een woord of stukje tekst
        <input type="search" id="zoekwoord" placeholder="bv. sport, slecht geslapen, koffie" value="${zoekwoord.replace(/"/g, '&quot;')}">
      </label>
      <div class="zoekres" id="zoekresultaat"></div>
    </div>
    </div>` : ''}`;

  el.querySelectorAll('#reekschips button').forEach((b) => b.addEventListener('click', () => { reeksKeuze = b.dataset.r; tekenStats(); }));
  el.querySelectorAll('[data-laag]').forEach((c) => c.addEventListener('change', () => {
    grafiekLagen()[c.dataset.laag] = c.checked; bewaar();
    const g = document.getElementById('g-verloop'); g.innerHTML = '';
    grafiekVerloop(g, rijen, reeksKeuze);
  }));
  document.getElementById('g-verloop').innerHTML = '';
  grafiekVerloop(document.getElementById('g-verloop'), rijen, reeksKeuze);
  document.getElementById('concl-trend').innerHTML = conclusieTrend(rijen.map((r) => (reeksKeuze === 'gem' ? r.gem : r[reeksKeuze])));
  tekenRapportKaart();
  document.getElementById('analyse-toggle').addEventListener('click', () => { toonAnalyse = !toonAnalyse; tekenStats(); if (toonAnalyse) document.querySelector('.analyseknoppen').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  const it = document.getElementById('interp-toggle');
  if (it) it.addEventListener('click', () => {
    interpretatieOpen = !interpretatieOpen;
    document.querySelectorAll('#statsinhoud details.conclusie').forEach((d) => { d.open = interpretatieOpen; });
    it.textContent = interpretatieOpen ? '▴ Alle interpretaties sluiten' : '🔎 Alle interpretaties openen';
  });
  if (!toonAnalyse) return; // de zware analyses alleen berekenen als ze getoond worden
  grafiekKalender(document.getElementById('g-kalender'), rijen);
  grafiekVerdeling(document.getElementById('g-verdeling'), perDeel);
  grafiekWeekdag(document.getElementById('g-weekdag'), ingevuld);
  tekenArtsVragen(rijen);
  document.getElementById('concl-weekdag').innerHTML = conclusieVergelijking({ titel: 'Conclusie: weekend tegenover weekdagen', wat: 'je energie (daggemiddelde)', labelA: 'in het weekend', labelB: 'op weekdagen', a: ingevuld.filter((r) => weekdagIdx(r.datum) >= 5).map((r) => r.gem), b: ingevuld.filter((r) => weekdagIdx(r.datum) < 5).map((r) => r.gem), valkuilen: ['derde'] });
  tekenSchemaStats(rijen);
  tekenMedStats(rijen, ingevuld);
  tekenSlaapStats(rijen, ingevuld);
  tekenAlcStats(rijen, ingevuld);
  tekenWerkStats(rijen, ingevuld);
  tekenVerbanden(rijen);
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
  el.innerHTML = `<div class="woorden"><div><h3>Bij hogere energie</h3>${lijst(hoog)}</div><div><h3>Bij lagere energie</h3>${lijst(laag)}</div></div>`
    + conclusieHTML({
      titel: 'Conclusie over de woorden',
      kern: `Er werden <b>${resultaten.length} woorden</b> vergeleken. Bij zoveel vergelijkingen duiken er altijd woorden op met een groot verschil, ook door toeval. Behandel deze lijst als ideeën om verder te bekijken (bv. als variabele bij Verbanden, waar je een betrouwbaarheidsinterval en p-waarde krijgt), niet als bevindingen.`,
      punten: [`Woorden die op weinig dagen voorkomen (bv. 3 à 5 keer), geven onbetrouwbare verschillen.`],
      valkuilen: ['meervoudig', 'woorden', 'omgekeerd', 'causaliteit', 'kleinN'],
    });
}

const vergelijkRij = (lbl, a) => `<tr><td>${lbl}</td><td>${a.length}</td>${DELEN.map((d) => `<td>${fmt(gem(a.map((r) => r[d.key]).filter((v) => v != null)))}</td>`).join('')}<td><b>${fmt(gem(a.map((r) => r.gem)))}</b></td></tr>`;

// Hoe goed helpt de noodmedicatie? Per middel en per reden.
function effectStatsHTML(innames) {
  const met = innames.filter((m) => m.effect != null);
  if (!met.length) return innames.length ? '<h3 class="subkop">Effect</h3><p class="klein">Nog geen effect ingevuld. Tik bij een inname op het Dag-scherm aan hoe goed ze hielp, ook achteraf.</p>' : '';
  const groep = (sleutel) => {
    const g = new Map();
    met.forEach((m) => { const k = sleutel(m) || 'geen reden'; if (!g.has(k)) g.set(k, []); g.get(k).push(m.effect); });
    return [...g.entries()].sort((a, b) => b[1].length - a[1].length);
  };
  const balk = (waarden) => `<div class="effectbalk">${EFFECTEN.map((_, k) => { const n = waarden.filter((v) => v === k).length; return n ? `<i class="e${k}" style="flex:${n}" title="${EFFECTEN[k]}: ${n}×"></i>` : ''; }).join('')}</div>`;
  const rij = ([k, w]) => `<tr><td>${escapeHtml(k)}${balk(w)}</td><td>${w.length}</td><td><b>${Math.round((w.filter((v) => v >= 2).length / w.length) * 100)}%</b></td></tr>`;
  const goed = met.filter((m) => m.effect >= 2).length / met.length;
  const perReden = groep((m) => m.reden);
  const vk = ['zelfrapportage', 'verwachting', 'regressie', 'derde'];
  if (met.length < 10) vk.push('kleinN');
  const slechtste = perReden.filter(([, w]) => w.length >= 3).sort((a, b) => gem(a[1]) - gem(b[1]))[0];
  return `
    <h3 class="subkop">Effect (${met.length} van ${innames.length} innames beoordeeld)</h3>
    <div class="legendrij">${EFFECTEN.map((e, k) => `<span><i class="effectleg e${k}"></i>${e}</span>`).join('')}</div>
    <table><thead><tr><th>Per middel</th><th>n</th><th>goed of volledig</th></tr></thead><tbody>${groep((m) => m.naam).map(rij).join('')}</tbody></table>
    <table style="margin-top:8px"><thead><tr><th>Per reden</th><th>n</th><th>goed of volledig</th></tr></thead><tbody>${perReden.map(rij).join('')}</tbody></table>
    ${conclusieHTML({
      titel: 'Conclusie: werkt de noodmedicatie?',
      kern: `Bij <b>${Math.round(goed * 100)}%</b> van de beoordeelde innames hielp de noodmedicatie <b>goed of volledig</b>.${slechtste && gem(slechtste[1]) < 1.5 ? ` Het minst bij <b>${escapeHtml(slechtste[0])}</b> (${Math.round((slechtste[1].filter((v) => v >= 2).length / slechtste[1].length) * 100)}% goed of volledig): dat is een onderwerp om met je arts te bespreken.` : ''}`,
      punten: [`${met.length} van de ${innames.length} innames hebben een beoordeling. ${innames.length - met.length > 0 ? 'Innames zonder beoordeling tellen niet mee; als je vooral de duidelijke gevallen beoordeelt, kan het beeld vertekend zijn.' : ''}`],
      valkuilen: vk,
    })}`;
}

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
      ${effectStatsHTML(innames)}
      <h3 class="subkop">Energie en medicatie</h3>
      <table><thead><tr><th></th><th>dagen</th><th>VM</th><th>NM</th><th>AV</th><th>dag</th></tr></thead>
        <tbody>${vergelijkRij('Dagen met', met)}${vergelijkRij('Dagen zonder', zonder)}${vergelijkRij('Dag erna', dagNa)}</tbody></table>
      ${conclusieVergelijking({ titel: 'Conclusie: energie op dagen met medicatie indien nodig', wat: 'je energie (daggemiddelde)', labelA: 'met medicatie', labelB: 'zonder', a: met.map((r) => r.gem), b: zonder.map((r) => r.gem), valkuilen: ['indicatie', 'derde', 'omgekeerd'] })}
      ${conclusieVergelijking({ titel: 'Conclusie: de dag erna', wat: 'je energie (daggemiddelde)', labelA: 'na een dag met medicatie', labelB: 'zonder medicatie de dag ervoor', a: dagNa.map((r) => r.gem), b: zonder.filter((r) => !dagNa.includes(r)).map((r) => r.gem), valkuilen: ['indicatie', 'derde', 'regressie'] })}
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
  const lees = tip.querySelector('[data-lees]');
  if (lees) lees.addEventListener('click', (ev) => { ev.stopPropagation(); toonDagDetail(lees.dataset.lees); });
  const r = tip.getBoundingClientRect();
  let left = x - r.width / 2; left = Math.max(8, Math.min(window.innerWidth - r.width - 8, left));
  let top = y - r.height - 14; if (top < 8) top = y + 18;
  tip.style.left = left + 'px'; tip.style.top = top + 'px';
}
function verbergTip() { tip.hidden = true; }
document.addEventListener('scroll', verbergTip, { passive: true });
document.addEventListener('click', (e) => { if (!e.target.closest('.grafiek') && !e.target.closest('#tooltip')) verbergTip(); });
const sw = (v) => (v == null ? '<span class="sw" style="background:transparent"></span>' : `<span class="sw" style="background:${kleurVan(Math.round(v))}"></span>`);
function tipDag(r) {
  const t = `<b>${ontleed(r.datum).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' })}</b><br>` +
    DELEN.map((d) => `${sw(r[d.key])}${d.kort}: ${r[d.key] ?? '–'}`).join('<br>') +
    (r.gem != null ? `<br>Gemiddeld: ${fmt(r.gem)}` : '') +
    (r.med.length ? `<br>💊 ${r.med.map((m) => escapeHtml(medTekst(m)) + (m.effect != null ? ` (${EFFECTEN[m.effect]})` : '')).join(', ')}` : '') +
    (r.alc != null ? `<br>Alcohol: ${fmtGetal(r.alc)} eenh.` : '') +
    (r.sl != null ? `<br>Slaap: ${r.sl}/10` : '') +
    (r.wk != null ? `<br>Werk: ${fmtUren(r.wk)}` : '') +
    vasteDosissen(r.datum).map((x) => `<br>${escapeHtml(x.middel)} ${fmtGetal(x.dosis)} ${escapeHtml(x.eenheid)}/dag`).join('');
  const n = r.notitie.trim();
  return t + (n ? `<br><i>${escapeHtml(n.length > 90 ? n.slice(0, 90) + '…' : n)}</i>` : '')
    + `<button type="button" class="tipknop" data-lees="${r.datum}">Lees meer ›</button>`;
}

/* Paneel met alles van één dag, inclusief de volledige notitie */
function toonDagDetail(datum) {
  verbergTip();
  const e = data.dagen[datum] || {};
  const p = document.getElementById('dagdetail');
  const rij = (l, v) => (v === '' || v == null ? '' : `<tr><td>${l}</td><td>${v}</td></tr>`);
  const gemD = dagGemiddelde(e);
  const vast = vasteDosissen(datum);
  p.innerHTML = `
    <div class="dd-blad" role="dialog" aria-modal="true" aria-label="Details van ${datumLang(datum)}">
      <div class="dd-kop"><h2>${datumLang(datum)}</h2><button type="button" class="wegknop" id="dd-sluit" aria-label="Sluiten">✕</button></div>
      <div class="dd-scores">${DELEN.map((d) => `<div><span class="klein">${d.label}</span><b style="${e[d.key] != null ? `background:${kleurVan(e[d.key])};color:${blokVan(e[d.key]).tekst}` : ''}">${e[d.key] ?? '–'}</b></div>`).join('')}</div>
      <table class="dd-tabel"><tbody>
        ${rij('Daggemiddelde', gemD != null ? fmt(gemD) : '')}
        ${rij('Slaap afgelopen nacht', e.slaap != null ? `${e.slaap}/10` : '')}
        ${rij('Medicatie indien nodig', (e.medicatie || []).map((m) => escapeHtml(medTekst(m)) + (m.reden ? ` (${escapeHtml(m.reden)})` : '') + (m.toelichting ? ` – ${escapeHtml(m.toelichting)}` : '') + `<br><span class="klein">Effect: ${m.effect != null ? escapeHtml(EFFECTEN[m.effect]) : 'niet ingevuld'}${m.effectNotitie ? ' – ' + escapeHtml(m.effectNotitie) : ''}</span>`).join('<br>'))}
        ${rij('Vaste medicatie', vast.map((x) => `${escapeHtml(x.middel)} ${fmtGetal(x.dosis)} ${escapeHtml(x.eenheid)}/dag`).join('<br>'))}
        ${rij('Werk', e.werk != null ? fmtUren(e.werk) : '')}
        ${rij('Alcohol', e.alcohol != null ? `${fmtGetal(e.alcohol)} eenh.` : '')}
      </tbody></table>
      <h3 class="subkop">Notitie</h3>
      <div class="dd-notitie">${(e.notitie || '').trim() ? escapeHtml(e.notitie).replace(/\n/g, '<br>') : '<span class="klein">Geen notitie voor deze dag.</span>'}</div>
      <div class="knoppen">
        ${leesmodus ? '' : '<button type="button" id="dd-ga">Naar deze dag</button>'}
        <button type="button" class="primair" id="dd-ok">Sluiten</button>
      </div>
    </div>`;
  p.hidden = false;
  document.body.classList.add('dd-open');
  const sluit = () => { p.hidden = true; document.body.classList.remove('dd-open'); };
  p.querySelector('#dd-sluit').addEventListener('click', sluit);
  p.querySelector('#dd-ok').addEventListener('click', sluit);
  p.addEventListener('click', (ev) => { if (ev.target === p) sluit(); }, { once: true });
  const ga = p.querySelector('#dd-ga');
  if (ga) ga.addEventListener('click', () => { sluit(); gekozenDatum = datum; toonView('dag'); });
}
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { const p = document.getElementById('dagdetail'); if (p && !p.hidden) { p.hidden = true; document.body.classList.remove('dd-open'); } } });

/* Lijngrafiek van één reeks over de tijd */
// Welke lagen de verloopgrafiek toont (aan te vinken boven de grafiek, onthouden)
const GRAFIEK_LAGEN = [['data', 'Alle data'], ['gem7', '7-daags gemiddelde'], ['dosis', 'Dosiswijzigingen'], ['nood', 'Noodmedicatie']];
function grafiekLagen() {
  const inst = instellingen();
  if (!inst.grafiekLagen) inst.grafiekLagen = { data: true, gem7: true, dosis: true, nood: true };
  return inst.grafiekLagen;
}
function grafiekVerloop(houder, rijen, sleutel, lagen = grafiekLagen()) {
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
  if (d && lagen.data) el('path', { d, class: 'lijn' }, s);

  // 7-daags voortschrijdend gemiddelde
  if (rijen.length >= 14 && lagen.gem7) {
    let d2 = ''; let pen2 = false;
    waarden.forEach((_, i) => {
      const venster = waarden.slice(Math.max(0, i - 6), i + 1).filter((v) => v != null);
      if (venster.length < 4) { pen2 = false; return; }
      d2 += (pen2 ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(gem(venster)).toFixed(1); pen2 = true;
    });
    if (d2) el('path', { d: d2, class: 'gemlijn' }, s);
  }

  // verticale stippellijnen bij dosiswijzigingen van vaste medicatie
  const idx = Object.fromEntries(rijen.map((r, i) => [r.datum, i]));
  if (lagen.dosis) schemaLijst().forEach((w) => {
    if (idx[w.datum] == null) return;
    const xx = x(idx[w.datum]);
    el('line', { x1: xx, x2: xx, y1: T, y2: y(0), stroke: 'var(--accent)', 'stroke-width': 1.5, 'stroke-dasharray': '2 3' }, s);
    el('path', { d: `M${xx - 4} ${T}L${xx + 4} ${T}L${xx} ${T + 6}Z`, fill: 'var(--accent)' }, s);
  });

  // lichtroze stippellijn op dagen met noodmedicatie (achter de lijn en de punten)
  const lijnLaag = s.querySelector('path.lijn, path.gemlijn');
  if (lagen.nood) rijen.forEach((r, i) => {
    if (!r.med.length) return;
    const lijn = el('line', { x1: x(i), x2: x(i), y1: T, y2: y(0), stroke: '#f4a7bb', 'stroke-width': 1.5, 'stroke-dasharray': '2 3', class: 'noodlijn' });
    if (lijnLaag) s.insertBefore(lijn, lijnLaag); else s.appendChild(lijn);
  });

  const puntR = rijen.length > 120 ? 2.5 : rijen.length > 45 ? 3.5 : 4.5;
  if (lagen.data) waarden.forEach((v, i) => { if (v != null) el('circle', { cx: x(i), cy: y(v), r: puntR, fill: kleurVan(Math.round(v)), class: 'punt' }, s); });
  if (!lagen.data && !(lagen.gem7 && rijen.length >= 14)) {
    const t = el('text', { x: (L + W - R) / 2, y: T + (H - T - B) / 2, 'text-anchor': 'middle', style: 'font-size:11px' }, s);
    t.textContent = lagen.gem7 ? 'Het 7-daags gemiddelde vraagt minstens 14 dagen' : 'Vink "Alle data" of het 7-daags gemiddelde aan';
  }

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
  // met een muis: venster verbergen bij het verlaten van de grafiek, behalve als de muis naar het venster zelf gaat (voor 'Lees meer')
  vlak.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse' && !(ev.relatedTarget && tip.contains(ev.relatedTarget))) { verbergTip(); kruis.setAttribute('visibility', 'hidden'); } });
  vlak.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' && !tip.hidden && tip.matches(':hover')) ev.stopImmediatePropagation(); }, true);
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
  const rijen = verzamel(p).filter((r) => r.gem != null || r.notitie.trim() || r.med.length || r.alc != null || r.wk != null || r.sl != null);
  const metNotities = document.getElementById('ai-notities').checked;
  const medAan = document.getElementById('ai-medicatie').checked;
  const metMed = medAan && rijen.some((r) => r.med.length);
  const metAlc = medAan && rijen.some((r) => r.alc != null);
  const metWerk = rijen.some((r) => r.wk != null);
  const metSlaap = rijen.some((r) => r.sl != null);
  const schema = medAan ? schemaLijst().filter((w) => w.datum <= p.tot) : [];
  const metKennis = document.getElementById('ai-kennis').checked;
  const focus = document.getElementById('ai-focus').value.trim();

  const kopregels = [
    ...(leesmodus ? [`Let op: dit zijn gegevens uit een gedeelde momentopname van het energiedagboek van ${leesmodus.naam || 'een patiënt'} (gedeeld op ${leesmodus.gemaakt.slice(0, 10)}). "Ik" verwijst in deze tekst naar die persoon. De lezer is een behandelaar.`, ''] : []),
    'Ik houd een energiedagboek bij. Per dagdeel (VM = voormiddag, NM = namiddag, AV = avond) geef ik mijn energieniveau een score van 0 (helemaal leeg) tot 24 (topenergie). '
      + 'De schaal is ingedeeld in kleurblokken: 0–3 zwart, 4–7 rood, 8–11 oranje, 12–15 lichtblauw, 16–19 lichtgroen, 20–24 donkergroen.',
    metNotities ? 'Per dag schrijf ik ook vrije notities.' : 'Ik deel de scores zonder notities.',
    metMed ? 'Ik noteer ook medicatie die ik "indien nodig" neem (middel, hoeveelheid, reden en het effect: niet geholpen, een beetje, goed of volledig geholpen). Bekijk ook hoe goed de noodmedicatie werkt, per reden. Houd er rekening mee dat ik die vaak neem omdat ik me minder goed voel: kijk dus ook naar de energie op de dag erna en wees voorzichtig met oorzaak en gevolg.' : '',
    '',
    `Periode: ${p.van} tot ${p.tot} (${dagenTussen(p.van, p.tot).length} dagen, waarvan ${rijen.filter((r) => r.gem != null).length} met scores).`,
    '',
    'Analyseer deze gegevens voor mij, in het Nederlands:',
    '1. Beschrijf de belangrijkste patronen in mijn energie (per dagdeel, per weekdag, trends over de tijd, schommelingen).',
    metNotities ? '2. Zoek verbanden tussen wat ik in mijn notities schrijf (activiteiten, slaap, voeding, gebeurtenissen, stemming…) en mijn energiescores, ook met een vertraging van een dag.' : '2. Wijs op opvallende dagen of reeksen.',
    '3. Formuleer enkele voorzichtige hypotheses en geef aan hoe sterk het bewijs is (aantal dagen, mogelijke toeval of andere verklaringen).',
    '4. Stel concrete dingen voor die ik de komende weken kan noteren of uitproberen om die hypotheses te toetsen.',
    '5. Sluit af met een lijst van 5 tot 8 goed geformuleerde vragen die ik aan mijn arts kan stellen. Maak ze concreet en op maat: verwijs met data en cijfers naar mijn gegevens, en waar relevant naar de achtergrondkennis. Zet bij elke vraag in één zin waarom ze belangrijk is. Formuleer ze zo dat mijn arts er gericht feedback op kan geven, want hij of zij kent mijn volledige medische situatie beter dan jij.',
    'Wees eerlijk als de gegevens te beperkt zijn om iets te besluiten. Geef geen medische diagnose en geen doseeradvies.',
  ];
  const appVragen = artsVragen(verzamel(p));
  if (appVragen.length) {
    kopregels.push('', 'De app stelde op basis van eenvoudige regels al deze vragen voor. Verbeter, schrap of vul ze aan waar nodig:');
    appVragen.forEach((v) => kopregels.push(`- ${v.vraag}`));
  }
  if (metSlaap) kopregels.push('Elke ochtend geef ik mijn slaap van de afgelopen nacht een score van 0 (heel slecht) tot 10 (uitstekend). De slaapscore bij een datum gaat over de nacht vóór die dag. Kijk naar het verband tussen slaap en energie (vooral de voormiddag), en tussen medicatie, alcohol en werk op een dag en de slaap de nacht erna.');
  if (metWerk) kopregels.push('Ik noteer ook hoeveel uur ik per dag gewerkt heb (per half uur; 0 = vrije dag, leeg = niet ingevuld). Kijk ook naar het verband tussen werkuren en energie, op dezelfde dag, de dag erna en over een week.');
  if (metAlc) kopregels.push('Ik noteer ook het aantal eenheden alcohol (standaardglazen) per dag; een lege waarde betekent niet ingevuld, 0 betekent geen alcohol.');
  if (schema.length) {
    kopregels.push('', 'Mijn vaste medicatie en dosiswijzigingen (datum: middel, dagdosis):');
    schemaLijst().filter((w) => w.datum <= p.tot).forEach((w) => {
      const v = vorigeDosis(w);
      kopregels.push(`- ${w.datum}: ${w.middel} ${fmtGetal(w.dosis)} ${w.eenheid}/dag${v != null ? ` (was ${fmtGetal(v)} ${w.eenheid}${v ? `, ${pctTekst(v, w.dosis)}` : ''})` : ' (start)'}${w.opmerking ? ' – ' + w.opmerking : ''}`);
    });
    kopregels.push('Bekijk vooral hoe mijn energie verloopt in de dagen en weken na elke dosiswijziging, in vergelijking met de week ervoor.');
  }
  if (metKennis) {
    const namen = [...schema.map((w) => w.middel), ...rijen.flatMap((r) => r.med.map((m) => m.naam))];
    const fiches = relevanteKennis(namen, metAlc);
    if (fiches.length) {
      const gebruikt = new Set();
      kopregels.push('', 'Farmacologische achtergrondkennis uit wetenschappelijke literatuur (gebruik dit om het tijdsverloop en mogelijke bijwerkingen of ontwenningsklachten te interpreteren; punten gemarkeerd als [afleiding] zijn redeneringen op basis van de bronnen, geen letterlijke bevindingen):');
      fiches.forEach((f) => {
        kopregels.push(`* ${f.naam}`);
        f.punten.forEach((pt) => { pt.bronnen.forEach((b) => gebruikt.add(b)); kopregels.push(`  - ${pt.soort === 'afleiding' ? '[afleiding] ' : ''}${pt.tekst} [${pt.bronnen.join(', ')}]`); });
      });
      kopregels.push('Bronnen:');
      [...gebruikt].forEach((b) => kopregels.push(`  [${b}] ${KENNIS.bronnen[b].apa} https://doi.org/${KENNIS.bronnen[b].doi}`));
      kopregels.push('Vermeld bij je interpretatie welke van deze kennispunten je gebruikt. Ga niet verder dan wat deze bronnen zeggen zonder dat duidelijk te zeggen, geef geen doseer- of afbouwadvies, en raad aan om bevindingen met mijn arts te bespreken.');
    }
  }
  if (focus) kopregels.push('', 'Mijn specifieke vraag of focus: ' + focus);
  kopregels.push('', 'Gegevens (datum; weekdag; VM; NM; AV' + (metMed ? '; medicatie indien nodig' : '') + (metAlc ? '; alcohol (eenheden)' : '') + (metSlaap ? '; slaap (0-10, nacht ervoor)' : '') + (metWerk ? '; werkuren' : '') + (metNotities ? '; notitie' : '') + '). Een lege waarde betekent niet ingevuld:');

  const regels = rijen.map((r) => {
    const delen = [r.datum, WEEKDAGEN[weekdagIdx(r.datum)], r.vm ?? '', r.nm ?? '', r.av ?? ''];
    if (metMed) delen.push(r.med.map((m) => medTekst(m) + (medVolledig(m) ? ` (${medVolledig(m)})` : '')).join(', '));
    if (metAlc) delen.push(r.alc ?? '');
    if (metSlaap) delen.push(r.sl ?? '');
    if (metWerk) delen.push(r.wk ?? '');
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
document.getElementById('ai-kennis').addEventListener('change', tekenAI);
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
  tekenDeelKaart();
  tekenGedeeldKaart();
  tekenSchema();
  tekenKennis();
  tekenMedInstellingen();
  document.getElementById('legende').innerHTML = BLOKKEN.map((b) =>
    `<div><b style="background:${b.kleur};color:${b.tekst}">${b.min}–${b.max}</b>${b.naam}</div>`).join('');
  const lb = data.meta && data.meta.laatsteBackup;
  const aantal = Object.keys(data.dagen).length;
  document.getElementById('laatstebackup').textContent = `${aantal} dagen opgeslagen. ` + (lb ? `Laatste backup: ${new Date(lb).toLocaleString('nl-BE')}.` : 'Nog nooit een backup gemaakt.');
  tekenSyncInfo();
  document.getElementById('versie').textContent = `Energiedagboek versie ${VERSIE} · © 2026 ${RECHTHEBBENDE}`;
  document.getElementById('copyright').textContent = `Energiedagboek © 2026 ${RECHTHEBBENDE}. Alle rechten voorbehouden.`;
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
  (nieuw.medicatie || []).forEach((m) => {
    const i = med.findIndex((x) => sleutel(x) === sleutel(m));
    if (i < 0) med.push(m);
    else if (m.effect != null || m.effectNotitie) med[i] = { ...med[i], effect: m.effect ?? med[i].effect, effectNotitie: m.effectNotitie || med[i].effectNotitie };
  });
  uit.medicatie = med;
  if (nieuw.alcohol != null) uit.alcohol = nieuw.alcohol;
  if (nieuw.werk != null) uit.werk = nieuw.werk;
  if (nieuw.slaap != null) uit.slaap = nieuw.slaap;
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
    if (d && d.soort === 'deel-v') { if (confirm('Dit is een gedeeld dagboek van iemand anders, geen backup. Wil je het openen in de leesmodus?')) await openGedeeldeGegevens(d.d); return; }
    if (d && d.soort === 'deel') {
      if (confirm('Dit is een gedeeld dagboek van iemand anders, geen backup. Wil je het openen in de leesmodus (je eigen gegevens blijven onaangeroerd)?')) bewaarGedeeld(d, true);
      return;
    }
    if (!d || typeof d.dagen !== 'object') throw new Error('Dit is geen geldig backupbestand.');
    const n = Object.keys(d.dagen).length;
    const ns = ((d.instellingen || {}).schema || []).length;
    const keuze = confirm(`Bestand met ${n} dagen${ns ? ` en ${ns} medicatiewijzigingen` : ''} gevonden.\n\nOK = samenvoegen met wat er nu staat. Scores uit het bestand vullen aan of vervangen, notities en medicatie worden toegevoegd. Niets wordt gewist.\nAnnuleren = niets doen.`);
    if (!keuze) return;
    for (const s in d.dagen) data.dagen[s] = voegDagSamen(data.dagen[s], d.dagen[s]);
    voegInstellingenSamen(d.instellingen);
    bewaar(); tekenMeer();
    st.textContent = `${n} dagen${ns ? ` en ${ns} medicatiewijzigingen` : ''} teruggezet ✓`;
  } catch (e) {
    st.textContent = 'Terugzetten mislukt: ' + e.message;
  }
});

/* ------------------------------------------------------------------ */
/* Synchroniseren tussen toestellen via één bestand in iCloud Drive    */
/* ------------------------------------------------------------------ */
// Een webpagina mag niet zelf in iCloud schrijven. Daarom: (1) het sync-bestand openen
// en samenvoegen, (2) het samengevoegde geheel terug bewaren via "Bewaar in Bestanden".
// Samenvoegen gaat per veld: de recentst gewijzigde dag wint per veld, lege velden worden
// aangevuld, notities en medicatie worden nooit weggegooid. Er wordt dus niets gewist.
const SYNC_NAAM = 'energiedagboek-sync.json';

function voegSyncDagSamen(a, b) {
  if (!a) return b;
  if (!b) return a;
  const ta = a.gewijzigd || '', tb = b.gewijzigd || '';
  const [oud, nieuw] = tb >= ta ? [a, b] : [b, a];
  const uit = { ...oud, ...nieuw };
  [...DELEN.map((d) => d.key), 'alcohol', 'werk', 'slaap'].forEach((k) => { uit[k] = nieuw[k] != null ? nieuw[k] : (oud[k] != null ? oud[k] : null); });
  const n1 = (oud.notitie || '').trim(), n2 = (nieuw.notitie || '').trim();
  uit.notitie = n1 === n2 || !n1 || n2.includes(n1) ? n2 : !n2 || n1.includes(n2) ? n1 : n1 + '\n' + n2;
  // Elke inname telt apart: twee gelijke innames op één dag blijven er twee.
  const sleutel = (m) => m.id || [m.naam, m.hoeveelheid, m.eenheid, m.reden, m.toelichting].join('|');
  const med = [...(nieuw.medicatie || [])];
  const gebruikt = new Set();
  (oud.medicatie || []).forEach((m) => {
    const i = med.findIndex((x, j) => !gebruikt.has(j) && sleutel(x) === sleutel(m));
    if (i < 0) { med.push(m); gebruikt.add(med.length - 1); return; }
    gebruikt.add(i);
    med[i] = { ...m, ...med[i], effect: med[i].effect ?? m.effect, effectNotitie: med[i].effectNotitie || m.effectNotitie };
  });
  uit.medicatie = med;
  if (!(a.demo && b.demo)) delete uit.demo;
  uit.gewijzigd = tb >= ta ? tb : ta;
  return uit;
}

// Dagen vergelijken zonder te letten op volgorde of lege velden.
const vergelijkbaar = (e) => JSON.stringify(Object.keys(e).sort().filter((k) => k !== 'gewijzigd' && e[k] != null && e[k] !== '' && !(Array.isArray(e[k]) && !e[k].length)).map((k) => [k, e[k]]));

function voegInstellingenSamen(van) {
  if (!van) return;
  const inst = instellingen();
  (van.middelen || []).forEach((m) => { if (!inst.middelen.some((x) => x.id === m.id || x.naam === m.naam)) inst.middelen.push(m); });
  (van.redenen || []).forEach((r) => { if (!inst.redenen.includes(r)) inst.redenen.push(r); });
  if (!inst.schema) inst.schema = [];
  (van.schema || []).forEach((w) => { if (!inst.schema.some((x) => x.id === w.id || (x.datum === w.datum && x.middel === w.middel))) inst.schema.push(w); });
}

function tekenSyncInfo() {
  const m = eigenData.meta || {};
  const t = (x) => new Date(x).toLocaleString('nl-BE');
  document.getElementById('laatstesync').textContent = m.syncGelezen || m.syncBewaard
    ? `Laatst geopend: ${m.syncGelezen ? t(m.syncGelezen) : 'nog nooit'}. Laatst bewaard: ${m.syncBewaard ? t(m.syncBewaard) : 'nog nooit'}.`
    : 'Nog nooit gesynchroniseerd. Begin op het toestel met de meeste gegevens met stap 2.';
}

document.getElementById('syncin').addEventListener('change', async (ev) => {
  const files = [...ev.target.files];
  ev.target.value = '';
  if (!files.length) return;
  const st = document.getElementById('syncstatus');
  if (leesmodus) { st.textContent = 'Sluit eerst het gedeelde dagboek. Synchroniseren werkt alleen met je eigen gegevens.'; return; }
  slaNotitieNuOp();
  try {
    let nieuw = 0, bijgewerkt = 0, nBestanden = 0, oudste = null;
    for (const f of files) {
      const d = JSON.parse(await f.text());
      if (!d || typeof d.dagen !== 'object' || d.soort === 'deel' || d.soort === 'deel-v') throw new Error(`"${f.name}" is geen sync- of backupbestand.`);
      for (const s in d.dagen) {
        const voor = data.dagen[s];
        const na = voegSyncDagSamen(voor, d.dagen[s]);
        if (!voor) nieuw++; else if (vergelijkbaar(voor) !== vergelijkbaar(na)) bijgewerkt++;
        data.dagen[s] = na;
      }
      voegInstellingenSamen(d.instellingen);
      if (d.geexporteerd && (!oudste || d.geexporteerd < oudste)) oudste = d.geexporteerd;
      nBestanden++;
    }
    data.meta = { ...(data.meta || {}), syncGelezen: new Date().toISOString() };
    if (!bewaar()) return;
    tekenMeer();
    st.textContent = `Stap 1 klaar ✓ ${nBestanden > 1 ? nBestanden + ' bestanden samengevoegd. ' : ''}${nieuw} ${nieuw === 1 ? 'dag' : 'dagen'} toegevoegd, ${bijgewerkt} ${bijgewerkt === 1 ? 'dag' : 'dagen'} aangevuld.`
      + (oudste ? ` Het bestand was bewaard op ${new Date(oudste).toLocaleString('nl-BE')}.` : '')
      + ' Tik nu op "2. Sync-bestand bewaren".';
  } catch (e) {
    st.textContent = 'Openen mislukt: ' + e.message + ' Er is niets veranderd.';
  }
});

document.getElementById('syncuit').addEventListener('click', async () => {
  const st = document.getElementById('syncstatus');
  if (leesmodus) { st.textContent = 'Sluit eerst het gedeelde dagboek. Synchroniseren werkt alleen met je eigen gegevens.'; return; }
  slaNotitieNuOp();
  const m = data.meta || {};
  // Wie het bestand al eens opende maar het nu (al een tijd) niet deed, krijgt eerst een waarschuwing.
  if (m.syncGelezen && Date.now() - new Date(m.syncGelezen).getTime() > 30 * 60 * 1000
    && !confirm('Je hebt stap 1 (sync-bestand openen) niet net gedaan. Als het andere toestel intussen iets bewaarde, ontbreekt dat in het nieuwe bestand (het blijft wel op dat toestel staan).\n\nOK = toch bewaren\nAnnuleren = eerst stap 1 doen')) return;
  const inhoud = JSON.stringify({ ...data, soort: 'sync', geexporteerd: new Date().toISOString() });
  const bestand = new File([inhoud], SYNC_NAAM, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [bestand] })) {
      await navigator.share({ files: [bestand], title: 'Energiedagboek sync' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(bestand); a.download = SYNC_NAAM; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    data.meta = { ...(data.meta || {}), syncBewaard: new Date().toISOString() };
    bewaar(); tekenMeer();
    st.textContent = 'Stap 2 klaar ✓ Het sync-bestand is bijgewerkt (als je "Bewaar in Bestanden" koos, met dezelfde map in iCloud Drive).';
  } catch (e) {
    if (e.name !== 'AbortError') st.textContent = 'Bewaren mislukt: ' + e.message;
  }
});

// Alles wissen kan alleen na het intikken van een willekeurige code van 6 cijfers.
document.getElementById('wisalles').addEventListener('click', () => {
  if (leesmodus) return;
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
  const lb = eigenData.meta && eigenData.meta.laatsteBackup;
  const n = Object.keys(eigenData.dagen).length;
  const el = document.getElementById('wisbevestig');
  document.getElementById('wisalles').hidden = true;
  el.innerHTML = `
    <div class="wisvak">
      <p><b>Je staat op het punt ${n} dagen met scores, notities, medicatie, alcohol en werkuren te wissen.</b> Dit kan niet ongedaan gemaakt worden.</p>
      <p class="klein">${lb ? `Je laatste backup: ${new Date(lb).toLocaleString('nl-BE')}.` : '<b>Je hebt nog nooit een backup gemaakt.</b>'} Maak eerst een backup als je je gegevens wilt bewaren.</p>
      <p>Tik deze code over om te bevestigen:</p>
      <div class="wiscode" aria-label="Bevestigingscode">${code.slice(0, 3)} ${code.slice(3)}</div>
      <input type="text" id="wiscode-in" inputmode="numeric" autocomplete="off" maxlength="7" placeholder="6 cijfers" aria-label="Code intikken">
      <div class="knoppen">
        <button type="button" id="wis-annuleer">Annuleren</button>
        <button type="button" class="rood" id="wis-definitief" disabled>Definitief wissen</button>
      </div>
    </div>`;
  const inp = document.getElementById('wiscode-in');
  const knop = document.getElementById('wis-definitief');
  const sluit = () => { el.innerHTML = ''; document.getElementById('wisalles').hidden = false; };
  inp.addEventListener('input', () => { knop.disabled = inp.value.replace(/\D/g, '') !== code; });
  inp.focus();
  document.getElementById('wis-annuleer').addEventListener('click', sluit);
  knop.addEventListener('click', () => {
    if (inp.value.replace(/\D/g, '') !== code) return;
    data = { versie: 1, dagen: {}, meta: eigenData.meta || {}, instellingen: eigenData.instellingen };
    eigenData = data;
    bewaar(); sluit(); tekenMeer();
    document.getElementById('backupstatus').textContent = 'Alle dagen zijn gewist. Je instellingen (middelen, redenen, medicatieschema) zijn bewaard.';
  });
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
    const alcohol = Math.random() < 0.7 ? (wd >= 4 && Math.random() < 0.6 ? 1 + Math.floor(Math.random() * 4) : 0) : null;
    data.dagen[s] = { vm: r(basis + 1), nm: r(basis - 2), av: r(basis - 3 + (sport ? 2 : 0)), notitie, medicatie, alcohol, slaap: Math.max(0, Math.min(10, Math.round((slaap ? 3 : 7) + (Math.random() * 3 - 1.5)))), werk: wd >= 5 ? 0 : [0, 4, 6, 7.5, 8, 8, 9.5][Math.floor(Math.random() * 7)], demo: true, gewijzigd: new Date().toISOString() };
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
/* ALCOHOL                                                            */
/* ------------------------------------------------------------------ */
function tekenAlcohol() {
  const v = dag(gekozenDatum).alcohol;
  const w = document.getElementById('alcwaarde');
  w.className = 'waarde' + (v == null ? ' leeg' : '');
  w.textContent = v == null ? 'niet ingevuld' : v === 0 ? 'geen' : fmtGetal(v);
  document.getElementById('alcwis').hidden = v == null;
}
function zetAlcohol(v) { zetDag(gekozenDatum, { alcohol: v }); tekenAlcohol(); }
document.getElementById('alcgeen').addEventListener('click', () => zetAlcohol(0));
document.getElementById('alcplus').addEventListener('click', () => zetAlcohol((dag(gekozenDatum).alcohol ?? 0) + 1));
document.getElementById('alcmin').addEventListener('click', () => zetAlcohol(Math.max(0, (dag(gekozenDatum).alcohol ?? 0) - 1)));
document.getElementById('alcwis').addEventListener('click', () => zetAlcohol(null));

function tekenAlcStats(rijen, ingevuld, el = document.getElementById('alcstats')) {
  const met = rijen.filter((r) => r.alc != null);
  if (!met.length) { el.innerHTML = ''; return; }
  const drink = met.filter((r) => r.alc > 0);
  const perDatum = Object.fromEntries(rijen.map((r) => [r.datum, r]));
  const groep = (f) => ingevuld.filter((r) => r.alc != null && f(r.alc));
  const groepNa = (f) => ingevuld.filter((r) => { const v = perDatum[plusDagen(r.datum, -1)]; return v && v.alc != null && f(v.alc); });
  const G = [['Geen (0)', (a) => a === 0], ['1–2 eenheden', (a) => a > 0 && a <= 2], ['3 of meer', (a) => a >= 3]];
  el.innerHTML = `
    <div class="kaart">
      <h2>Alcohol</h2>
      <div class="tegels">
        <div class="tegel"><div class="lbl">Drinkdagen</div><div class="getal">${drink.length}<span class="klein" style="margin:0;font-weight:400">/ ${met.length} ingevuld</span></div></div>
        <div class="tegel"><div class="lbl">Eenheden totaal</div><div class="getal">${fmtGetal(som(met.map((r) => r.alc)))}</div></div>
        <div class="tegel"><div class="lbl">Gem. per drinkdag</div><div class="getal">${drink.length ? fmt(gem(drink.map((r) => r.alc))) : '–'}</div></div>
        <div class="tegel"><div class="lbl">Gem. per week</div><div class="getal">${fmt((som(met.map((r) => r.alc)) / met.length) * 7)}</div></div>
      </div>
      <h3 class="subkop">Energie op dezelfde dag</h3>
      <table><thead><tr><th></th><th>dagen</th><th>VM</th><th>NM</th><th>AV</th><th>dag</th></tr></thead>
        <tbody>${G.map(([l, f]) => vergelijkRij(l, groep(f))).join('')}</tbody></table>
      <h3 class="subkop">Energie de dag erna</h3>
      <table><thead><tr><th>Vorige dag</th><th>dagen</th><th>VM</th><th>NM</th><th>AV</th><th>dag</th></tr></thead>
        <tbody>${G.map(([l, f]) => vergelijkRij(l, groepNa(f))).join('')}</tbody></table>
      <p class="klein kennisnoot">Volgens de literatuur verstoort alcohol vooral de tweede helft van de nacht. Een effect is dus vooral de dag erna te verwachten. Zie de kennisfiche bij Meer.</p>
      ${conclusieVergelijking({ titel: 'Conclusie: energie de dag na alcohol', wat: 'je energie (daggemiddelde)', labelA: 'na een dag met alcohol', labelB: 'na een dag zonder alcohol', a: groepNa((a) => a > 0).map((r) => r.gem), b: groepNa((a) => a === 0).map((r) => r.gem), valkuilen: ['derde', 'omgekeerd'] })}
    </div>`;
}



/* ------------------------------------------------------------------ */
/* SLAAP (score 0–10, 's ochtends voor de afgelopen nacht)            */
/* ------------------------------------------------------------------ */
function tekenSlaap() {
  const v = dag(gekozenDatum).slaap;
  const w = document.getElementById('slaapwaarde');
  w.className = 'waarde' + (v == null ? ' leeg' : '');
  w.textContent = v == null ? 'niet ingevuld' : `${v}/10`;
  document.getElementById('slaapwis').hidden = v == null || !!leesmodus;
  document.querySelectorAll('[data-slaap]').forEach((b) => { b.classList.toggle('aan', v != null && Number(b.dataset.slaap) === v); b.disabled = !!leesmodus; });
}
document.querySelectorAll('[data-slaap]').forEach((b) => b.addEventListener('click', () => { zetDag(gekozenDatum, { slaap: Number(b.dataset.slaap) }); tekenSlaap(); }));
document.getElementById('slaapwis').addEventListener('click', () => { zetDag(gekozenDatum, { slaap: null }); tekenSlaap(); });

function pearson(xs, ys) {
  const n = xs.length; if (n < 3) return null;
  const mx = gem(xs), my = gem(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
function tekenSlaapStats(rijen, ingevuld, el = document.getElementById('slaapstats')) {
  const met = rijen.filter((r) => r.sl != null);
  if (!met.length) { el.innerHTML = ''; return; }
  const paren = ingevuld.filter((r) => r.sl != null);
  const r = pearson(paren.map((x) => x.sl), paren.map((x) => x.gem));
  const rVm = pearson(paren.filter((x) => x.vm != null).map((x) => x.sl), paren.filter((x) => x.vm != null).map((x) => x.vm));
  const sterkte = (c) => (c == null ? '–' : `${fmt(c, 2)} (${Math.abs(c) < 0.1 ? 'geen' : Math.abs(c) < 0.3 ? 'zwak' : Math.abs(c) < 0.5 ? 'matig' : 'sterk'} ${c >= 0 ? 'positief' : 'negatief'} verband)`);
  const G = [['Slecht (0–3)', (a) => a <= 3], ['Matig (4–6)', (a) => a >= 4 && a <= 6], ['Goed (7–10)', (a) => a >= 7]];
  const perDatum = Object.fromEntries(rijen.map((x) => [x.datum, x]));
  // wat gebeurt de dag ervoor met de slaap de nacht erna?
  const naAlc = met.filter((x) => { const v = perDatum[plusDagen(x.datum, -1)]; return v && v.alc != null && v.alc > 0; });
  const naGeenAlc = met.filter((x) => { const v = perDatum[plusDagen(x.datum, -1)]; return v && v.alc === 0; });
  const naMed = met.filter((x) => { const v = perDatum[plusDagen(x.datum, -1)]; return v && v.med.length; });
  const naGeenMed = met.filter((x) => { const v = perDatum[plusDagen(x.datum, -1)]; return v && !v.med.length; });
  const naLang = met.filter((x) => { const v = perDatum[plusDagen(x.datum, -1)]; return v && v.wk != null && v.wk >= 8; });
  const naVrij = met.filter((x) => { const v = perDatum[plusDagen(x.datum, -1)]; return v && v.wk === 0; });
  const rij = (l, a) => `<tr><td>${l}</td><td>${a.length}</td><td><b>${a.length ? fmt(gem(a.map((x) => x.sl))) : '–'}</b></td></tr>`;
  el.innerHTML = `
    <div class="kaart">
      <h2>Slaap</h2>
      <div class="tegels">
        <div class="tegel"><div class="lbl">Gem. slaapscore</div><div class="getal">${fmt(gem(met.map((x) => x.sl)))}<span class="klein" style="margin:0;font-weight:400">/ 10</span></div></div>
        <div class="tegel"><div class="lbl">Nachten ingevuld</div><div class="getal">${met.length}</div></div>
      </div>
      <p class="klein">Verband tussen slaapscore en daggemiddelde: <b>${sterkte(r)}</b>${rVm != null ? `; met de voormiddag: <b>${sterkte(rVm)}</b>` : ''}. Een verband zegt niets over oorzaak en gevolg.</p>
      <h3 class="subkop">Energie na een nacht met slaapscore…</h3>
      <table><thead><tr><th></th><th>dagen</th><th>VM</th><th>NM</th><th>AV</th><th>dag</th></tr></thead>
        <tbody>${G.map(([l, f]) => vergelijkRij(l, paren.filter((x) => f(x.sl)))).join('')}</tbody></table>
      ${(() => { const pa = paarAnalyse({ key: 'sl', vals: rijen.map((x) => x.sl) }, { key: 'gem', vals: rijen.map((x) => x.gem) }, 'pearson'); return conclusieCorrelatie({ titel: 'Conclusie: slaap en energie', ...pa, methode: 'pearson', aLabel: 'Je slaapscore', bLabel: 'je energie die dag', vertraagd: true, valkuilen: ['derde', 'zelfrapportage', 'omgekeerd'] }); })()}
      ${naAlc.length + naMed.length + naLang.length ? `
      <h3 class="subkop">Slaap na een dag met…</h3>
      <table><thead><tr><th>Vorige dag</th><th>nachten</th><th>gem. slaap</th></tr></thead>
        <tbody>${naAlc.length ? rij('alcohol', naAlc) + rij('geen alcohol', naGeenAlc) : ''}${naMed.length ? rij('medicatie indien nodig', naMed) + rij('geen medicatie indien nodig', naGeenMed) : ''}${naLang.length ? rij('8 u of meer werk', naLang) + rij('vrije dag', naVrij) : ''}</tbody></table>` : ''}
    </div>`;
}


/* ------------------------------------------------------------------ */
/* TELLER: DAGEN ZONDER NOODMEDICATIE (+ confetti per 5 dagen)        */
/* ------------------------------------------------------------------ */
const dagVerschil = (van, tot) => Math.round((ontleed(tot) - ontleed(van)) / 86400000);
function tellerStand() {
  const t = vandaag();
  const metNood = Object.keys(data.dagen).filter((d) => d <= t && (data.dagen[d].medicatie || []).length).sort();
  const eerste = Object.keys(data.dagen).filter((d) => d <= t).sort()[0];
  // langste reeks: de hoogste stand die de teller ooit bereikte (inclusief de huidige)
  let langste = 0;
  if (eerste) {
    let vorige = null;
    metNood.forEach((d) => { langste = Math.max(langste, vorige ? dagVerschil(vorige, d) - 1 : dagVerschil(eerste, d) - 1); vorige = d; });
  }
  // aandeel dagen zonder noodmedicatie in de laatste 30 dagen (niet vóór de eerste dag van het dagboek)
  const begin = eerste && eerste > plusDagen(t, -29) ? eerste : plusDagen(t, -29);
  const venster = eerste ? dagenTussen(begin, t) : [];
  const zonder = venster.filter((d) => !(data.dagen[d] && (data.dagen[d].medicatie || []).length)).length;
  const pct30 = venster.length ? zonder / venster.length : null;
  if (metNood.length) {
    const laatste = metNood[metNood.length - 1];
    const n = dagVerschil(laatste, t);
    langste = Math.max(langste, n);
    return { n, laatste, middelen: [...new Set(data.dagen[laatste].medicatie.map((m) => m.naam))], langste, pct30, vensterDagen: venster.length };
  }
  const n = eerste ? dagVerschil(eerste, t) : 0;
  return { n, laatste: null, sinds: eerste, langste: Math.max(langste, n), pct30, vensterDagen: venster.length };
}
// Voor behandelaars die de app openen zonder eigen gegevens: meteen naar "Gedeeld dagboek openen"
function tekenOntvanger() {
  const el = document.getElementById('ontvangerkaart');
  if (!el) return;
  el.hidden = !!leesmodus || Object.keys(eigenData.dagen).length > 0;
}
document.getElementById('ontvanger-open').addEventListener('click', () => {
  toonView('meer');
  const k = document.getElementById('gedeeldkaart');
  k.scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => { const t = document.getElementById('plaklink'); if (t) t.focus(); }, 400);
});

function tellerInstellingen() {
  const inst = instellingen();
  if (!inst.teller) inst.teller = { tonen: true, confetti: true };
  return inst.teller;
}
const isMijlpaal = (n) => n > 0 && n % 5 === 0;

function tekenTeller() {
  const el = document.getElementById('tellerkaart');
  if (!el) return;
  if (leesmodus || !tellerInstellingen().tonen) { el.hidden = true; return; }
  el.hidden = false;
  const { n, laatste, middelen, sinds, langste, pct30, vensterDagen } = tellerStand();
  const feest = isMijlpaal(n);
  const record = n > 0 && n === langste && n >= 5;
  el.classList.toggle('feest', feest);
  el.classList.toggle('steun', n === 0 && !!laatste);
  // milde maten die niet afstraffen bij één inname
  const maten = [
    langste > 0 ? `Langste reeks: ${langste} ${langste === 1 ? 'dag' : 'dagen'}` : '',
    pct30 != null && vensterDagen >= 7 ? `${Math.round(pct30 * 100)}% zonder (laatste ${vensterDagen} d)` : '',
  ].filter(Boolean).join(' · ');
  el.innerHTML = `
    <div class="teller-getal">${n}</div>
    <div class="teller-tekst">
      <div class="teller-titel">${n === 1 ? 'dag' : 'dagen'} zonder noodmedicatie</div>
      ${n === 0 && laatste
        ? `<div class="teller-steun">Goed dat je dit noteert. Medicatie nemen wanneer het nodig is, is ook zorg voor jezelf.</div>`
        : `<div class="klein" style="margin:2px 0 0">${laatste ? `Laatste inname: ${datumKort(laatste)} (${escapeHtml(middelen.join(', '))})` : (sinds ? `Nog geen noodmedicatie genoteerd sinds ${datumKort(sinds)} ${sinds.slice(0, 4)}` : 'Nog geen gegevens')}</div>`}
      ${feest ? `<div class="teller-mijlpaal">🎉 ${n} dagen${record ? ', je langste reeks tot nu toe' : ''}! Mooi zo.</div>` : record ? `<div class="teller-mijlpaal">🌱 Je langste reeks tot nu toe.</div>` : ''}
      ${maten ? `<div class="klein teller-maten">${maten}</div>` : ''}
    </div>`;
}

// Confetti rond de teller bij elke 5 dagen, telkens als de app geopend wordt
function vierMijlpaal() {
  if (leesmodus || huidigeView !== 'dag') return;
  tekenTeller();
  const { n } = tellerStand();
  if (!isMijlpaal(n)) return;
  const el = document.getElementById('tellerkaart');
  if (!el || el.hidden || !tellerInstellingen().confetti) return;
  el.classList.remove('wip'); void el.offsetWidth; el.classList.add('wip');
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!el.animate) return;
  const laag = document.createElement('div');
  laag.className = 'confetti';
  el.appendChild(laag);
  const kleuren = ['#f28c18', '#8ecae6', '#98d9a8', '#1b7a3e', '#d62828', '#2f5d8a', '#f2c94c'];
  const b = el.getBoundingClientRect();
  const cx = 30, cy = b.height / 2; // vanuit het getal
  for (let i = 0; i < 32; i++) {
    const s = document.createElement('i');
    const grootte = 3 + Math.random() * 3.5;
    s.style.cssText = `left:${cx}px;top:${cy}px;width:${grootte}px;height:${grootte * (Math.random() < 0.5 ? 0.45 : 1)}px;background:${kleuren[i % kleuren.length]};border-radius:${Math.random() < 0.3 ? '50%' : '2px'}`;
    laag.appendChild(s);
    const hoek = Math.random() * Math.PI * 2, afstand = 20 + Math.random() * Math.max(45, b.width * 0.3);
    const dx = Math.cos(hoek) * afstand, dy = Math.sin(hoek) * afstand * 0.45 - 10;
    s.animate([
      { transform: 'translate(-50%, -50%) rotate(0deg) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * 0.7}px), calc(-50% + ${dy * 0.7 - 15}px)) rotate(${Math.random() * 360}deg) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 18}px)) rotate(${Math.random() * 720}deg) scale(0.6)`, opacity: 0 },
    ], { duration: 1300 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.3,1)', delay: Math.random() * 120, fill: 'forwards' });
  }
  setTimeout(() => laag.remove(), 2400);
}

/* ------------------------------------------------------------------ */
/* WERKUREN                                                           */
/* ------------------------------------------------------------------ */
function tekenWerk() {
  const v = dag(gekozenDatum).werk;
  const w = document.getElementById('werkwaarde');
  w.className = 'waarde' + (v == null ? ' leeg' : '');
  w.textContent = v == null ? 'niet ingevuld' : fmtUren(v);
  document.getElementById('werkwis').hidden = v == null || !!leesmodus;
  document.querySelectorAll('[data-werk]').forEach((b) => b.classList.toggle('aan', v != null && Number(b.dataset.werk) === v));
}
// Werkuren tonen: '2 u 19' bij exacte minuten, '7,5 u' bij halve uren, 'vrij' bij 0.
function fmtUren(v) {
  if (v == null) return '';
  if (v === 0) return 'vrij';
  const min = Math.round(v * 60);
  if (min % 30 === 0) return `${fmtGetal(min / 60)} u`;
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} u ${String(min % 60).padStart(2, '0')}`;
}
function zetWerk(v) { zetDag(gekozenDatum, { werk: v == null ? null : Math.max(0, Math.min(24, Math.round(v * 2) / 2)) }); tekenWerk(); }
document.querySelectorAll('[data-werk]').forEach((b) => b.addEventListener('click', () => zetWerk(Number(b.dataset.werk))));
document.getElementById('werkplus').addEventListener('click', () => zetWerk((dag(gekozenDatum).werk ?? 0) + 0.5));
document.getElementById('werkmin').addEventListener('click', () => zetWerk((dag(gekozenDatum).werk ?? 0) - 0.5));
document.getElementById('werkwis').addEventListener('click', () => zetWerk(null));

function tekenWerkStats(rijen, ingevuld, el = document.getElementById('werkstats')) {
  const met = rijen.filter((r) => r.wk != null);
  if (!met.length) { el.innerHTML = ''; return; }
  const werkdagen = met.filter((r) => r.wk > 0);
  const totaal = som(met.map((r) => r.wk));
  const perDatum = Object.fromEntries(rijen.map((r) => [r.datum, r]));
  // groepen volgens de eigen gegevens: vrij + drie even grote groepen werkdagen (weinig / gemiddeld / veel)
  const drieGroepen = (waarden, fmtW) => {
    const w = [...waarden].sort((a, b) => a - b);
    if (w.length < 6) return [[`Gewerkt (${fmtW(w[0] ?? 0)} – ${fmtW(w[w.length - 1] ?? 0)})`, () => true]];
    const g1 = w[Math.floor(w.length / 3) - 1], g2 = w[Math.floor((2 * w.length) / 3) - 1];
    const boven = (x) => w.find((v) => v > x) ?? x;
    return [
      [`Weinig (${fmtW(w[0])} – ${fmtW(g1)})`, (a) => a <= g1],
      [`Gemiddeld (${fmtW(boven(g1))} – ${fmtW(g2)})`, (a) => a > g1 && a <= g2],
      [`Veel (${fmtW(boven(g2))} – ${fmtW(w[w.length - 1])})`, (a) => a > g2],
    ];
  };
  const G = [['Vrij (0 u)', (a) => a === 0], ...drieGroepen(werkdagen.map((r) => r.wk), fmtUren).map(([l, f]) => [l, (a) => a > 0 && f(a)])];
  const zelfde = (f) => ingevuld.filter((r) => r.wk != null && f(r.wk));
  const erna = (f) => ingevuld.filter((r) => { const v = perDatum[plusDagen(r.datum, -1)]; return v && v.wk != null && f(v.wk); });
  // uren per week (maandag-zondag) tegenover gemiddelde energie die week
  const weken = {};
  met.forEach((r) => { const ma = plusDagen(r.datum, -weekdagIdx(r.datum)); (weken[ma] = weken[ma] || { uren: 0, dagen: 0, e: [] }); weken[ma].uren += r.wk; weken[ma].dagen++; });
  ingevuld.forEach((r) => { const ma = plusDagen(r.datum, -weekdagIdx(r.datum)); if (weken[ma]) weken[ma].e.push(r.gem); });
  const volleWeken = Object.entries(weken).filter(([, w]) => w.dagen >= 5 && w.e.length >= 4);
  const WG = drieGroepen(volleWeken.map(([, w]) => w.uren), (u) => (u === 0 ? '0 u' : fmtUren(u)));
  el.innerHTML = `
    <div class="kaart">
      <h2>Werk</h2>
      <div class="tegels">
        <div class="tegel"><div class="lbl">Werkdagen</div><div class="getal">${werkdagen.length}<span class="klein" style="margin:0;font-weight:400">/ ${met.length} ingevuld</span></div></div>
        <div class="tegel"><div class="lbl">Uren totaal</div><div class="getal">${fmt(totaal)}</div></div>
        <div class="tegel"><div class="lbl">Gem. per werkdag</div><div class="getal">${werkdagen.length ? fmt(gem(werkdagen.map((r) => r.wk))) : '–'}</div></div>
        <div class="tegel"><div class="lbl">Gem. per week</div><div class="getal">${fmt((totaal / met.length) * 7)}</div></div>
      </div>
      <p class="klein">De groepen zijn afgestemd op je eigen gegevens: je werkdagen zijn verdeeld in drie even grote groepen.</p>
      <h3 class="subkop">Energie op dezelfde dag</h3>
      <table><thead><tr><th></th><th>dagen</th><th>VM</th><th>NM</th><th>AV</th><th>dag</th></tr></thead>
        <tbody>${G.map(([l, f]) => vergelijkRij(l, zelfde(f))).join('')}</tbody></table>
      <h3 class="subkop">Energie de dag erna</h3>
      <table><thead><tr><th>Vorige dag</th><th>dagen</th><th>VM</th><th>NM</th><th>AV</th><th>dag</th></tr></thead>
        <tbody>${G.map(([l, f]) => vergelijkRij(l, erna(f))).join('')}</tbody></table>
      ${conclusieVergelijking({ titel: 'Conclusie: energie op werkdagen', wat: 'je energie (daggemiddelde)', labelA: 'met werk', labelB: 'vrij', a: zelfde((a) => a > 0).map((r) => r.gem), b: zelfde((a) => a === 0).map((r) => r.gem), valkuilen: ['omgekeerd', 'derde'] })}
      ${conclusieVergelijking({ titel: 'Conclusie: de dag na een werkdag', wat: 'je energie (daggemiddelde)', labelA: 'na een werkdag', labelB: 'na een vrije dag', a: erna((a) => a > 0).map((r) => r.gem), b: erna((a) => a === 0).map((r) => r.gem), valkuilen: ['derde'] })}
      ${volleWeken.length >= 2 ? `
      <h3 class="subkop">Uren per week en energie die week</h3>
      <table><thead><tr><th>Uren in de week</th><th>weken</th><th>gem. energie</th></tr></thead>
        <tbody>${WG.map(([l, f]) => { const ws = volleWeken.filter(([, w]) => f(w.uren)); const e = ws.flatMap(([, w]) => w.e); return `<tr><td>${l}</td><td>${ws.length}</td><td><b>${fmt(gem(e))}</b></td></tr>`; }).join('')}</tbody></table>
      <p class="klein">Alleen weken met minstens 5 ingevulde dagen tellen mee (vrije dagen tellen ook als ingevuld).</p>` : ''}
    </div>`;
}


/* ------------------------------------------------------------------ */
/* NOTITIES IMPORTEREN UIT EXCEL (volledig op het toestel)            */
/* ------------------------------------------------------------------ */
function laadScript(src) {
  return new Promise((ok, fout) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const sc = document.createElement('script');
    sc.src = src; sc.onload = ok; sc.onerror = () => fout(new Error('Kon ' + src + ' niet laden'));
    document.head.appendChild(sc);
  });
}
const MAANDNAMEN = { jan: 1, januari: 1, feb: 2, februari: 2, mrt: 3, maart: 3, mar: 3, apr: 4, april: 4, mei: 5, jun: 6, juni: 6, jul: 7, juli: 7, aug: 8, augustus: 8, sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, nov: 11, november: 11, dec: 12, december: 12 };
const geldig = (y, m, d) => { if (y < 100) y += 2000; const dt = new Date(y, m - 1, d); return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? iso(dt) : null; };
// Een cel omzetten naar JJJJ-MM-DD, of null als het geen datum is.
function celNaarDatum(cel) {
  if (!cel || cel.v == null || cel.v === '') return null;
  if (cel.t === 'd' && cel.v instanceof Date) { const d = new Date(cel.v.getTime() + 12 * 3600 * 1000); return iso(d); }
  if (cel.t === 'n') {
    const isDatumOpmaak = cel.z && window.XLSX && XLSX.SSF.is_date(cel.z);
    if (isDatumOpmaak || (cel.v > 36526 && cel.v < 54789 && Number.isInteger(cel.v))) { // 2000 tot 2050
      const p = XLSX.SSF.parse_date_code(cel.v);
      return p ? geldig(p.y, p.m, p.d) : null;
    }
    return null;
  }
  const t = String(cel.w || cel.v).trim().toLowerCase();
  let m;
  if ((m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return geldig(+m[1], +m[2], +m[3]);
  if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) return geldig(+m[3], +m[2], +m[1]); // Belgisch: dag/maand/jaar
  if ((m = t.match(/^(?:[a-z]+\.?,?\s+)?(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})/)) && MAANDNAMEN[m[2]]) return geldig(+m[3], MAANDNAMEN[m[2]], +m[1]);
  return null;
}
const celTekst = (cel) => (cel && cel.v != null ? String(cel.w != null && cel.t !== 's' ? cel.w : cel.v).trim() : '');

let notImport = null; // { rijen: [[cel,…]], kolommen, datumKol, notKol, blad, bladen, wb }

document.getElementById('notimport').addEventListener('change', async (ev) => {
  const f = ev.target.files[0]; ev.target.value = '';
  if (!f) return;
  const st = document.getElementById('notimportstatus');
  st.textContent = 'Bestand wordt gelezen (alleen op dit toestel)…';
  try {
    await laadScript('vendor/xlsx-0.18.5.full.min.js');
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: false, cellNF: true, cellText: true });
    notImport = { wb, bladen: wb.SheetNames, blad: wb.SheetNames[0], naam: f.name };
    leesBlad();
    st.textContent = `"${f.name}" gelezen. Controleer het voorbeeld hieronder.`;
  } catch (e) {
    st.textContent = 'Lezen mislukt: ' + e.message;
  }
});

function leesBlad() {
  const ws = notImport.wb.Sheets[notImport.blad];
  const bereik = XLSX.utils.decode_range(ws['!ref'] || 'A1:A1');
  const rijen = [];
  for (let r = bereik.s.r; r <= bereik.e.r; r++) {
    const rij = [];
    for (let c = bereik.s.c; c <= bereik.e.c; c++) rij.push(ws[XLSX.utils.encode_cell({ r, c })]);
    rijen.push(rij);
  }
  const nk = bereik.e.c - bereik.s.c + 1;
  const kolomLetters = [...Array(nk)].map((_, i) => XLSX.utils.encode_col(bereik.s.c + i));
  // automatisch kiezen: datumkolom = meeste datums; notitiekolom = langste gemiddelde tekst
  const datumScore = kolomLetters.map((_, i) => rijen.filter((r) => celNaarDatum(r[i])).length);
  const datumKol = datumScore.indexOf(Math.max(...datumScore));
  const tekstScore = kolomLetters.map((_, i) => (i === datumKol ? -1 : rijen.reduce((s2, r) => s2 + (r[i] && r[i].t === 's' ? celTekst(r[i]).length : 0), 0)));
  const notKol = tekstScore.indexOf(Math.max(...tekstScore));
  // kolomtitels uit de eerste rij als die geen datum bevat
  const kop = rijen[0] && !celNaarDatum(rijen[0][datumKol]) ? rijen[0].map(celTekst) : [];
  Object.assign(notImport, { rijen, kolomLetters, kop, datumKol, notKol, modus: 'aanvullen' });
  tekenNotImport();
}

function verwerkNotImport() {
  const { rijen, datumKol, notKol } = notImport;
  const perDag = {};
  let zonderDatum = 0, leeg = 0;
  rijen.forEach((r) => {
    const d = celNaarDatum(r[datumKol]);
    const t = celTekst(r[notKol]);
    if (!d) { if (t) zonderDatum++; return; }
    if (!t) { leeg++; return; }
    perDag[d] = perDag[d] ? perDag[d] + '\n' + t : t;
  });
  return { perDag, zonderDatum, leeg };
}

function tekenNotImport() {
  const el = document.getElementById('notimportvoorbeeld');
  if (!notImport) { el.innerHTML = ''; return; }
  const { kolomLetters, kop, datumKol, notKol, bladen, blad, modus } = notImport;
  const { perDag, zonderDatum, leeg } = verwerkNotImport();
  const datums = Object.keys(perDag).sort();
  const alNotitie = datums.filter((d) => (data.dagen[d] && (data.dagen[d].notitie || '').trim())).length;
  const kolNaam = (i) => `${kolomLetters[i]}${kop[i] ? ' – ' + escapeHtml(kop[i].slice(0, 25)) : ''}`;
  const keuze = (id, gekozen) => `<select id="${id}">${kolomLetters.map((_, i) => `<option value="${i}" ${i === gekozen ? 'selected' : ''}>${kolNaam(i)}</option>`).join('')}</select>`;
  el.innerHTML = `
    <div class="importvelden">
      ${bladen.length > 1 ? `<label class="veld">Blad<select id="ni-blad">${bladen.map((b) => `<option ${b === blad ? 'selected' : ''}>${escapeHtml(b)}</option>`).join('')}</select></label>` : ''}
      <label class="veld">Kolom met de datum${keuze('ni-datum', datumKol)}</label>
      <label class="veld">Kolom met de notitie${keuze('ni-notitie', notKol)}</label>
    </div>
    <div class="tegels" style="margin-top:12px">
      <div class="tegel"><div class="lbl">Dagen met notitie</div><div class="getal">${datums.length}</div></div>
      <div class="tegel"><div class="lbl">Periode</div><div class="getal" style="font-size:15px">${datums.length ? `${datumKort(datums[0])} ${datums[0].slice(0, 4)} – ${datumKort(datums[datums.length - 1])} ${datums[datums.length - 1].slice(0, 4)}` : '–'}</div></div>
    </div>
    <p class="klein">${zonderDatum ? `${zonderDatum} ${zonderDatum === 1 ? 'rij' : 'rijen'} met tekst maar zonder herkenbare datum ${zonderDatum === 1 ? 'wordt' : 'worden'} overgeslagen (bv. titels). ` : ''}${leeg ? `${leeg} ${leeg === 1 ? 'dag' : 'dagen'} zonder notitie. ` : ''}${alNotitie ? `<b>${alNotitie} ${alNotitie === 1 ? 'dag heeft' : 'dagen hebben'} al een notitie in de app.</b>` : ''}</p>
    ${datums.length ? `<h3 class="subkop">Voorbeeld</h3>
    <table class="importvoorbeeld"><tbody>${datums.slice(0, 5).map((d) => `<tr><td>${datumKort(d)} ${d.slice(0, 4)}</td><td>${escapeHtml(perDag[d].slice(0, 120))}${perDag[d].length > 120 ? '…' : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="klein" style="color:var(--rood)">Geen datums herkend. Kies een andere kolom voor de datum.</p>'}
    ${alNotitie ? `
    <label class="vink"><input type="radio" name="ni-modus" value="aanvullen" ${modus === 'aanvullen' ? 'checked' : ''}> Bestaande notities aanvullen (aanbevolen)</label>
    <label class="vink"><input type="radio" name="ni-modus" value="vervangen" ${modus === 'vervangen' ? 'checked' : ''}> Bestaande notities vervangen</label>` : ''}
    <div class="knoppen">
      <button type="button" id="ni-annuleer">Annuleren</button>
      <button type="button" class="primair" id="ni-importeer" ${datums.length ? '' : 'disabled'}>${datums.length} notities importeren</button>
    </div>`;
  const her = () => tekenNotImport();
  const sb = document.getElementById('ni-blad'); if (sb) sb.addEventListener('change', () => { notImport.blad = sb.value; leesBlad(); });
  document.getElementById('ni-datum').addEventListener('change', (e) => { notImport.datumKol = Number(e.target.value); her(); });
  document.getElementById('ni-notitie').addEventListener('change', (e) => { notImport.notKol = Number(e.target.value); her(); });
  el.querySelectorAll('[name=ni-modus]').forEach((r) => r.addEventListener('change', () => { notImport.modus = r.value; }));
  document.getElementById('ni-annuleer').addEventListener('click', () => { notImport = null; tekenNotImport(); document.getElementById('notimportstatus').textContent = ''; });
  document.getElementById('ni-importeer').addEventListener('click', () => {
    const { perDag } = verwerkNotImport();
    const vervangen = notImport.modus === 'vervangen';
    let n = 0;
    Object.entries(perDag).forEach(([d, t]) => {
      const huidig = (dag(d).notitie || '').trim();
      const nieuw = vervangen || !huidig ? t : huidig.includes(t) ? huidig : huidig + '\n' + t;
      if (nieuw !== huidig) { zetDag(d, { notitie: nieuw }); n++; }
    });
    notImport = null; tekenNotImport();
    document.getElementById('notimportstatus').textContent = `${n} dagen bijgewerkt ✓. Je vindt de notities bij elke dag, in Statistiek (woorden) en in de AI-tekst.`;
  });
}

/* ------------------------------------------------------------------ */
/* VASTE MEDICATIE EN DOSISWIJZIGINGEN                                */
/* ------------------------------------------------------------------ */
function schemaLijst() {
  const inst = instellingen();
  if (!inst.schema) inst.schema = [];
  return [...inst.schema].sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
}
const middelSleutel = (n) => String(n).trim().toLowerCase();
function vorigeDosis(w) {
  const eerder = schemaLijst().filter((x) => middelSleutel(x.middel) === middelSleutel(w.middel) && x.datum < w.datum);
  return eerder.length ? eerder[eerder.length - 1].dosis : null;
}
function dosisOp(middel, datum) {
  const l = schemaLijst().filter((x) => middelSleutel(x.middel) === middelSleutel(middel) && x.datum <= datum);
  return l.length ? l[l.length - 1] : null;
}
function vasteDosissen(datum) {
  const namen = [...new Set(schemaLijst().map((w) => w.middel))];
  return namen.map((n) => { const w = dosisOp(n, datum); return w && w.dosis > 0 ? w : null; }).filter(Boolean)
    .map((w) => ({ middel: w.middel, dosis: w.dosis, eenheid: w.eenheid }));
}
const pctTekst = (van, naar) => { const p = Math.round(((naar - van) / van) * 100); return (p > 0 ? '+' : '') + p + '%'; };

let schemaFormOpen = false;
function tekenSchema() {
  const el = document.getElementById('schemakaart');
  const lijst = schemaLijst().reverse();
  const suggesties = [...new Set(['Diazepam', 'Lorazepam (Temesta)', 'Trazodon', ...lijst.map((w) => w.middel)])];
  el.innerHTML = `
    <h2>Vaste medicatie en dosiswijzigingen</h2>
    <p class="klein" style="margin-top:0">Noteer bij elke start, verhoging of verlaging de nieuwe dagdosis vanaf die datum. Een dosis 0 betekent gestopt. De app rekent de dosis per dag uit en vergelijkt je energie voor en na elke wijziging.</p>
    ${lijst.length ? `<ul class="medlijst">${lijst.map((w) => {
      const v = vorigeDosis(w);
      return `<li><div><b>${escapeHtml(w.middel)} ${fmtGetal(w.dosis)} ${escapeHtml(w.eenheid)}/dag</b>
        <div class="verschil">vanaf ${datumKort(w.datum)} ${ontleed(w.datum).getFullYear()}${v != null ? ` · was ${fmtGetal(v)} ${escapeHtml(w.eenheid)}${v ? ' (' + pctTekst(v, w.dosis) + ')' : ''}` : ' · start'}${w.opmerking ? ' · ' + escapeHtml(w.opmerking) : ''}</div></div>
        <button type="button" class="wegknop" data-weg-s="${w.id}" aria-label="Verwijder">✕</button></li>`;
    }).join('')}</ul>` : ''}
    ${schemaFormOpen ? `
      <div class="schemaform">
        <div class="vol"><label>Middel</label><input type="text" id="sf-middel" list="sf-lijst" placeholder="bv. Diazepam"><datalist id="sf-lijst">${suggesties.map((x) => `<option value="${escapeHtml(x)}">`).join('')}</datalist></div>
        <div><label>Vanaf datum</label><input type="date" id="sf-datum" value="${vandaag()}"></div>
        <div><label>Nieuwe dagdosis</label><input type="text" inputmode="decimal" id="sf-dosis" placeholder="bv. 8"></div>
        <div><label>Eenheid</label><input type="text" id="sf-eenheid" value="mg"></div>
        <div><label>Opmerking</label><input type="text" id="sf-opm" placeholder="optioneel"></div>
      </div>
      <div class="knoppen"><button type="button" id="sf-annuleer">Annuleren</button><button type="button" class="primair" id="sf-bewaar">Bewaren</button></div>`
    : `<div class="knoppen"><button type="button" id="sf-open">+ Wijziging toevoegen</button></div>`}`;
  el.querySelectorAll('[data-weg-s]').forEach((b) => b.addEventListener('click', () => {
    if (!confirm('Deze wijziging verwijderen?')) return;
    const inst = instellingen(); inst.schema = inst.schema.filter((x) => x.id !== b.dataset.wegS); bewaar(); tekenSchema();
  }));
  if (!schemaFormOpen) { document.getElementById('sf-open').addEventListener('click', () => { schemaFormOpen = true; tekenSchema(); }); return; }
  document.getElementById('sf-annuleer').addEventListener('click', () => { schemaFormOpen = false; tekenSchema(); });
  document.getElementById('sf-bewaar').addEventListener('click', () => {
    const middel = document.getElementById('sf-middel').value.trim();
    const datum = document.getElementById('sf-datum').value;
    const ruw = document.getElementById('sf-dosis').value.replace(',', '.').trim();
    const dosis = Number(ruw);
    if (!middel || !datum || ruw === '' || Number.isNaN(dosis) || dosis < 0) { alert('Vul middel, datum en een geldige dagdosis in (0 = gestopt).'); return; }
    const inst = instellingen(); if (!inst.schema) inst.schema = [];
    // dezelfde schrijfwijze gebruiken als een bestaand middel
    const bestaand = inst.schema.find((x) => middelSleutel(x.middel) === middelSleutel(middel));
    inst.schema.push({ id: nieuwId(), middel: bestaand ? bestaand.middel : middel, datum, dosis, eenheid: document.getElementById('sf-eenheid').value.trim(), opmerking: document.getElementById('sf-opm').value.trim() });
    bewaar(); schemaFormOpen = false; tekenSchema();
  });
}

function tekenSchemaStats(rijen, el = document.getElementById('schemastats')) {
  const schema = schemaLijst();
  if (!schema.length || !rijen.length) { el.innerHTML = ''; return; }
  const van = rijen[0].datum, tot = rijen[rijen.length - 1].datum;
  const middelen = [...new Set(schema.map((w) => w.middel))].filter((m) => rijen.some((r) => dosisOp(m, r.datum)));
  const wijzigingen = schema.filter((w) => w.datum >= plusDagen(van, -28) && w.datum <= tot);
  const dagGemVan = (a, b) => {
    const xs = Object.values(data.dagen).length ? dagenTussen(a, b).map((d) => data.dagen[d]).filter((e) => e && dagGemiddelde(e) != null).map(dagGemiddelde) : [];
    return { g: gem(xs), n: xs.length };
  };
  const cel = (o) => (o.g == null ? '<td>–</td>' : `<td class="cel" style="background:${kleurVan(Math.round(o.g))};color:${blokVan(Math.round(o.g)).tekst}">${fmt(o.g)}<div style="font-size:10px;font-weight:400">${o.n}d</div></td>`);
  el.innerHTML = `
    <div class="kaart">
      <h2>Vaste medicatie</h2>
      ${middelen.map((m) => `<div class="klein" style="margin:10px 0 2px;color:var(--tekst);font-weight:600">${escapeHtml(m)} (dagdosis)</div><div class="grafiek" data-dosis="${escapeHtml(m)}"></div>`).join('')}
      ${wijzigingen.length ? `
      <h3 class="subkop">Energie rond dosiswijzigingen</h3>
      <div style="overflow-x:auto"><table>
        <thead><tr><th>Wijziging</th><th>7 d vóór</th><th>d 1–7</th><th>d 8–14</th><th>d 15–28</th></tr></thead>
        <tbody>${wijzigingen.map((w) => {
          const v = vorigeDosis(w);
          return `<tr><td style="white-space:normal">${datumKort(w.datum)}<br><b>${escapeHtml(w.middel)}</b> ${v != null ? fmtGetal(v) + '→' : ''}${fmtGetal(w.dosis)} ${escapeHtml(w.eenheid)}${v ? ` <span class="verschil">${pctTekst(v, w.dosis)}</span>` : ''}</td>
            ${cel(dagGemVan(plusDagen(w.datum, -7), plusDagen(w.datum, -1)))}${cel(dagGemVan(w.datum, plusDagen(w.datum, 6)))}${cel(dagGemVan(plusDagen(w.datum, 7), plusDagen(w.datum, 13)))}${cel(dagGemVan(plusDagen(w.datum, 14), plusDagen(w.datum, 27)))}</tr>`;
        }).join('')}</tbody></table></div>
      <p class="klein">Gemiddelde dagscore. "d 1–7" is de wijzigingsdag en de 6 dagen erna. Het kleine getal is het aantal dagen met een score. Andere wijzigingen, alcohol of gebeurtenissen in dezelfde periode kunnen meespelen.<span class="kennisnoot"> Diazepam werkt lang na, dus kijk zeker ook naar week 2–4 (zie de kennisfiche).</span></p>` : ''}
    </div>`;
  el.querySelectorAll('[data-dosis]').forEach((h) => grafiekDosis(h, rijen, h.dataset.dosis));
  // conclusie voor elke wijziging met voldoende gegevens: 14 dagen ervoor tegenover dag 1 tot 28 erna
  const gemVan = (a, b) => dagenTussen(a, b).map((d) => data.dagen[d]).filter((e) => e && dagGemiddelde(e) != null).map(dagGemiddelde);
  const k = el.querySelector('.kaart');
  wijzigingen.filter((w) => vorigeDosis(w) != null).forEach((w) => {
    const v = vorigeDosis(w);
    k.insertAdjacentHTML('beforeend', conclusieVergelijking({
      titel: `Conclusie: ${w.middel} ${fmtGetal(v)} → ${fmtGetal(w.dosis)} ${w.eenheid} op ${datumKort(w.datum)}`,
      wat: 'je energie (daggemiddelde)', labelA: 'in de 4 weken na de wijziging', labelB: 'in de 2 weken ervoor',
      a: gemVan(w.datum, plusDagen(w.datum, 27)), b: gemVan(plusDagen(w.datum, -14), plusDagen(w.datum, -1)),
      valkuilen: ['regressie', 'verwachting', 'derde', 'trend'],
    }));
  });
}

/* Trapgrafiek van de dagdosis over dezelfde periode als de andere grafieken */
function grafiekDosis(houder, rijen, middel) {
  const W = 340, H = 70, L = 26, R = 8, T = 6, B = 16;
  const s = svg(W, H);
  const doses = rijen.map((r) => { const w = dosisOp(middel, r.datum); return w ? w.dosis : null; });
  const max = Math.max(...doses.filter((d) => d != null), 0.0001);
  const x = (i) => L + (rijen.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (rijen.length - 1));
  const y = (v) => T + (1 - v / max) * (H - T - B);
  el('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'as' }, s);
  [0, max].forEach((v) => { const t = el('text', { x: L - 5, y: y(v) + 3, 'text-anchor': 'end' }, s); t.textContent = fmtGetal(v); });
  let d = ''; let pen = false;
  doses.forEach((v, i) => { if (v == null) { pen = false; return; } d += pen ? `H${x(i).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; });
  if (d) el('path', { d, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2 }, s);
  [0, rijen.length - 1].forEach((i, k) => { const t = el('text', { x: x(i), y: H - 3, 'text-anchor': k ? 'end' : 'start' }, s); t.textContent = datumKort(rijen[i].datum); });
  houder.appendChild(s);
}

/* ------------------------------------------------------------------ */
/* KENNIS                                                             */
/* ------------------------------------------------------------------ */
function kennisHTML(fiches, open) {
  const gebruikt = new Set();
  const delen = fiches.map((f) => `
    <details ${open ? 'open' : ''}><summary>${escapeHtml(f.naam)}</summary><ul>${f.punten.map((p) => {
      p.bronnen.forEach((b) => gebruikt.add(b));
      return `<li>${p.soort === 'afleiding' ? '<span class="afl">afleiding</span>' : ''}${escapeHtml(p.tekst)} <span class="ref">[${p.bronnen.map((b) => bronLabel(b)).join('; ')}]</span>${validatieHTML(p)}</li>`;
    }).join('')}</ul></details>`).join('');
  return `${delen}
    <h3 class="subkop">Bronnen</h3>
    <ol class="bronlijst">${[...gebruikt].map((b) => `<li>${escapeHtml(KENNIS.bronnen[b].apa)} <a href="https://doi.org/${KENNIS.bronnen[b].doi}" target="_blank" rel="noopener">https://doi.org/${KENNIS.bronnen[b].doi}</a></li>`).join('')}</ol>
    <p class="klein">${escapeHtml(KENNIS.disclaimer)} "Afleiding" betekent dat het punt een redenering is op basis van de bronnen, geen letterlijke bevinding.</p>`;
}
function validatieHTML(p) {
  if (p.soort === 'afleiding') return '<div class="val neutraal">Redenering op basis van de gevalideerde punten hierboven, niet rechtstreeks in de bron.</div>';
  if (!p.citaten) return '';
  const steun = p.citaten.filter((c) => c.via !== 'scite-tegenspraak');
  const tegen = p.citaten.filter((c) => c.via === 'scite-tegenspraak');
  const blok = (c) => `<blockquote>“${escapeHtml(c.tekst)}”<br><span class="ref">${escapeHtml(bronVanDoi(c.doi))} · ${c.via === 'pubmed' ? 'letterlijk in PubMed-samenvatting' : c.via === 'scite' ? 'gevonden door Scite' : 'tegenspraak gemeld door Scite'}</span></blockquote>`;
  return `<details class="val"><summary>✓ Gevalideerd${steun.some((c) => c.via === 'scite') ? ' met Scite' : ' via PubMed'}${tegen.length ? ' · ⚠ tegenspraak' : ''}</summary>${steun.map(blok).join('')}${tegen.map(blok).join('')}</details>`;
}
function bronVanDoi(doi) {
  const k = Object.keys(KENNIS.bronnen).find((x) => KENNIS.bronnen[x].doi.toLowerCase() === doi.toLowerCase());
  return k ? bronLabel(k) : doi;
}
function bronLabel(b) {
  const apa = KENNIS.bronnen[b].apa;
  const jaar = (apa.match(/\((\d{4})\)/) || [])[1] || '';
  const auteur = apa.startsWith('The ') ? 'Addiction' : apa.split(',')[0];
  const twee = (apa.match(/^([^,]+), [A-Z.\- ]+, & ([^,]+),/) || []);
  if (twee.length && !apa.includes('et al.') && apa.split('&')[0].split('.,').length <= 2) return `${twee[1]} & ${twee[2]}, ${jaar}`;
  return `${auteur}${apa.includes(' et al.') || apa.includes(', &') ? ' e.a.' : ''}, ${jaar}`;
}
function tekenKennis() {
  document.getElementById('kenniskaart').innerHTML = `
    <h2>Kennisfiches medicatie en alcohol</h2>
    <p class="klein" style="margin-top:0">Samengevat uit wetenschappelijke literatuur. Deze fiches gaan ook mee in de AI-tekst en kunnen in het PDF-rapport. Tik bij een punt op ✓ om het letterlijke citaat uit de bron te zien.</p>
    <p class="klein"><b>Validatie (${datumKort(KENNIS.validatie.datum)} ${KENNIS.validatie.datum.slice(0, 4)}):</b> ${escapeHtml(KENNIS.validatie.methode)}</p>
    <div class="kennis">${kennisHTML(KENNIS.stoffen, false)}</div>`;
}


/* ------------------------------------------------------------------ */
/* VRAGEN VOOR DE ARTS (regelgebaseerd, uit de eigen gegevens)        */
/* ------------------------------------------------------------------ */
const isBenzo = (naam) => KENNIS.stoffen.find((x) => x.id === 'benzo').aliassen.some((a) => String(naam).toLowerCase().includes(a));
const isTrazodon = (naam) => KENNIS.stoffen.find((x) => x.id === 'trazodon').aliassen.some((a) => String(naam).toLowerCase().includes(a));
function gemDag(datums) {
  const xs = datums.map((d) => data.dagen[d]).filter((e) => e && dagGemiddelde(e) != null).map(dagGemiddelde);
  return { g: gem(xs), n: xs.length };
}
const dk = (d) => `${datumKort(d)} ${ontleed(d).getFullYear()}`;

function artsVragen(rijen) {
  if (!rijen.length) return [];
  const vragen = [];
  const van = rijen[0].datum, tot = rijen[rijen.length - 1].datum;
  const ingevuld = rijen.filter((r) => r.gem != null);
  const schema = schemaLijst();

  // 1. Dosiswijzigingen in (of kort voor) de periode
  const wijzigingen = schema.filter((w) => w.datum >= plusDagen(van, -28) && w.datum <= tot);
  let verlaagd = false;
  wijzigingen.forEach((w) => {
    const vorig = vorigeDosis(w);
    if (vorig == null) return;
    const voor = gemDag(dagenTussen(plusDagen(w.datum, -7), plusDagen(w.datum, -1)));
    const vroeg = gemDag(dagenTussen(w.datum, plusDagen(w.datum, 6)));
    const laat = gemDag(dagenTussen(plusDagen(w.datum, 7), plusDagen(w.datum, 27)));
    if (voor.g == null || (vroeg.g == null && laat.g == null)) return;
    const pct = vorig ? pctTekst(vorig, w.dosis) : '';
    if (w.dosis < vorig && laat.n < 10) {
      verlaagd = true;
      vragen.push({
        prio: 2,
        vraag: `Op ${dk(w.datum)} verlaagde ik ${w.middel} van ${fmtGetal(vorig)} naar ${fmtGetal(w.dosis)} ${w.eenheid} (${pct}). Op welke klachten of veranderingen moet ik de komende weken letten, en wanneer neem ik best contact op?`,
        waarom: `Er zijn nog te weinig dagen na deze wijziging om een effect te beoordelen (${vroeg.n + laat.n} dagen met score).`,
      });
    } else if (w.dosis < vorig) {
      verlaagd = true;
      const daling = laat.g != null && voor.g - laat.g >= 1;
      vragen.push({
        prio: daling ? 1 : 3,
        vraag: daling
          ? `Na de verlaging van ${w.middel} van ${fmtGetal(vorig)} naar ${fmtGetal(w.dosis)} ${w.eenheid} (${pct}) op ${dk(w.datum)} daalde mijn gemiddelde energie van ${fmt(voor.g)} in de week ervoor naar ${fmt(laat.g)} in week 2 tot 4${vroeg.g != null ? `, terwijl de eerste week nog ${fmt(vroeg.g)} was` : ''}. Kan dit vertraagde verloop passen bij ontwenning? En wat betekent dat voor de grootte en het tempo van mijn volgende stap?`
          : `Na de verlaging van ${w.middel} van ${fmtGetal(vorig)} naar ${fmtGetal(w.dosis)} ${w.eenheid} (${pct}) op ${dk(w.datum)} bleef mijn energie ongeveer gelijk (${fmt(voor.g)} ervoor, ${fmt(laat.g ?? vroeg.g)} erna). Is dit een signaal dat ik het afbouwtempo kan aanhouden?`,
        waarom: 'Richtlijnen raden aan het afbouwtempo af te stemmen op je reactie (Brunner e.a., 2025; Horowitz e.a., 2026).',
      });
    } else if (w.dosis > vorig) {
      vragen.push({
        prio: 2,
        vraag: `Op ${dk(w.datum)} ging ${w.middel} terug omhoog van ${fmtGetal(vorig)} naar ${fmtGetal(w.dosis)} ${w.eenheid}. Mijn energie was ${fmt(voor.g)} de week ervoor en ${fmt(laat.g ?? vroeg.g)} in de weken erna. Hoe plannen we een volgende afbouwpoging, en wat doen we dan anders?`,
        waarom: 'Een eerdere moeilijke afbouwpoging is nuttige informatie voor het volgende schema.',
      });
    }
  });
  if (verlaagd) {
    vragen.push({
      prio: 4,
      vraag: 'Mijn afbouwstappen zijn tot nu toe vaste stappen in mg. Is voor mij een proportionele ("hyperbole") afbouw zinvol, met kleinere stappen naarmate de dosis lager wordt? En is een vloeibare vorm of een bereiding op maat nodig voor kleine doses?',
      waarom: 'Bij lagere doses wegen gelijke stappen in mg farmacologisch zwaarder door (Horowitz e.a., 2026).',
    });
  }

  // 2. Benzodiazepine "indien nodig" naast een vast benzodiazepine-schema
  const prn = rijen.flatMap((r) => r.med.filter((m) => isBenzo(m.naam)).map((m) => ({ ...m, datum: r.datum })));
  if (prn.length) {
    const weken = Math.max(1, rijen.length / 7);
    const metPrn = new Set(prn.map((m) => m.datum));
    const dagNa = ingevuld.filter((r) => metPrn.has(plusDagen(r.datum, -1)));
    const zonder = ingevuld.filter((r) => !metPrn.has(r.datum) && !metPrn.has(plusDagen(r.datum, -1)));
    const vastBenzo = [...new Set(schema.filter((w) => isBenzo(w.middel)).map((w) => w.middel))];
    const namen = [...new Set(prn.map((m) => m.naam))].join(', ');
    vragen.push({
      prio: 2,
      vraag: `Ik nam in deze periode ${prn.length} keer ${namen} indien nodig (gemiddeld ${fmt(prn.length / weken)} keer per week)${vastBenzo.length ? `, naast ${vastBenzo.join(', ')} als vaste medicatie` : ''}. ${dagNa.length >= 3 && zonder.length >= 3 ? `De dag erna was mijn energie gemiddeld ${fmt(gem(dagNa.map((r) => r.gem)))}, tegenover ${fmt(gem(zonder.map((r) => r.gem)))} op andere dagen. ` : ''}Hoe kijk je naar deze frequentie in het licht van mijn afbouw, en zijn er alternatieven voor die momenten?`,
      waarom: 'Lorazepam is kortwerkend; kortwerkende middelen geven heviger ontwenningsklachten (Addiction, 1994; Lebin e.a., 2026).',
    });
  }

  // 2b. Effect van noodmedicatie
  const beoordeeld = prn.filter((m) => m.effect != null);
  if (beoordeeld.length >= 5) {
    const pct = beoordeeld.filter((m) => m.effect >= 2).length / beoordeeld.length;
    if (pct < 0.5) vragen.push({
      prio: 2,
      vraag: `Mijn noodmedicatie hielp maar bij ${Math.round(pct * 100)}% van de ${beoordeeld.length} beoordeelde innames goed of volledig. Is dit het juiste middel of de juiste dosis voor die klachten, en welke alternatieven of andere aanpakken zijn er?`,
      waarom: 'Je eigen beoordeling van het effect toont dat de noodmedicatie vaak onvoldoende helpt.',
    });
  }

  // 3. Alcohol in combinatie met sederende medicatie
  const alc = rijen.filter((r) => r.alc != null);
  const drink = alc.filter((r) => r.alc > 0);
  const sederend = schema.some((w) => (isBenzo(w.middel) || isTrazodon(w.middel)) && w.dosis > 0) || prn.length > 0;
  if (drink.length && sederend) {
    const perDatum = Object.fromEntries(rijen.map((r) => [r.datum, r]));
    const naVeel = ingevuld.filter((r) => { const v = perDatum[plusDagen(r.datum, -1)]; return v && v.alc != null && v.alc >= 3; });
    const naGeen = ingevuld.filter((r) => { const v = perDatum[plusDagen(r.datum, -1)]; return v && v.alc === 0; });
    vragen.push({
      prio: 2,
      vraag: `Ik dronk op ${drink.length} ${drink.length === 1 ? 'dag' : 'dagen'} alcohol (gemiddeld ${fmt(gem(drink.map((r) => r.alc)))} eenheden per drinkdag) terwijl ik sederende medicatie neem. ${naVeel.length >= 2 && naGeen.length >= 3 ? `Na een dag met 3 of meer eenheden was mijn energie gemiddeld ${fmt(gem(naVeel.map((r) => r.gem)))}, na een dag zonder ${fmt(gem(naGeen.map((r) => r.gem)))}. ` : ''}Hoeveel alcohol is voor mij verantwoord in combinatie met deze medicatie en tijdens het afbouwen?`,
      waarom: 'Bijwerkingen van kalmerings- en slaapmiddelen nemen toe in combinatie met alcohol (Roehrs & Roth, 2012).',
    });
  }

  // 4. Trend: laatste 30 dagen tegenover de 60 dagen ervoor
  if (ingevuld.length >= 45) {
    const recent = gemDag(dagenTussen(plusDagen(tot, -29), tot));
    const ervoor = gemDag(dagenTussen(plusDagen(tot, -89), plusDagen(tot, -30)));
    if (recent.n >= 15 && ervoor.n >= 30 && Math.abs(recent.g - ervoor.g) >= 1) {
      vragen.push({
        prio: 3,
        vraag: `Mijn energie was de laatste 30 dagen gemiddeld ${fmt(recent.g)}, tegenover ${fmt(ervoor.g)} in de twee maanden ervoor (een ${recent.g < ervoor.g ? 'daling' : 'stijging'}). Wat kan deze verandering verklaren, en moet er iets bijkomend bekeken worden?`,
        waarom: 'Een duidelijke verschuiving over weken is relevanter dan schommelingen van dag tot dag.',
      });
    }
  }

  // 5. Structureel laagste dagdeel (mogelijk verband met tijdstip van inname)
  const perDeel = DELEN.map((d) => ({ d, g: gem(rijen.map((r) => r[d.key]).filter((v) => v != null)) })).filter((x) => x.g != null);
  if (perDeel.length === 3 && ingevuld.length >= 14) {
    const sorted = [...perDeel].sort((a, b) => a.g - b.g);
    if (sorted[1].g - sorted[0].g >= 1.5) {
      vragen.push({
        prio: 4,
        vraag: `Mijn energie is structureel het laagst in de ${sorted[0].d.label.toLowerCase()} (gemiddeld ${fmt(sorted[0].g)}, tegenover ${fmt(sorted[2].g)} in de ${sorted[2].d.label.toLowerCase()}). Kan dit samenhangen met het tijdstip waarop ik mijn medicatie neem, en is een ander innametijdstip het bespreken waard?`,
        waarom: 'Sedatie is de meest gemelde bijwerking van trazodon en benzodiazepines (Fagiolini e.a., 2012; Roehrs & Roth, 2012).',
      });
    }
  }

  // 5b. Werkuren en energie de dag erna
  const werk = rijen.filter((r) => r.wk != null);
  if (werk.length >= 14) {
    const perD = Object.fromEntries(rijen.map((r) => [r.datum, r]));
    const naLang = ingevuld.filter((r) => { const v = perD[plusDagen(r.datum, -1)]; return v && v.wk != null && v.wk >= 8; });
    const naVrij = ingevuld.filter((r) => { const v = perD[plusDagen(r.datum, -1)]; return v && v.wk === 0; });
    if (naLang.length >= 3 && naVrij.length >= 3) {
      const gL = gem(naLang.map((r) => r.gem)), gV = gem(naVrij.map((r) => r.gem));
      if (gV - gL >= 1) vragen.push({
        prio: 3,
        vraag: `Na een werkdag van 8 uur of meer is mijn energie de volgende dag gemiddeld ${fmt(gL)}, na een vrije dag ${fmt(gV)} (${naLang.length} en ${naVrij.length} dagen). Wat betekent dat voor hoeveel uur ik per dag of per week best werk, en hoe bouw ik dat verantwoord op?`,
        waarom: 'Je eigen gegevens tonen een verband tussen werkbelasting en energie de dag erna.',
      });
    }
  }

  // 5c. Slaap en energie
  const slaapDagen = ingevuld.filter((r) => r.sl != null);
  if (slaapDagen.length >= 14) {
    const slecht = slaapDagen.filter((r) => r.sl <= 4), goed = slaapDagen.filter((r) => r.sl >= 7);
    const gS = gem(slaapDagen.map((r) => r.sl));
    if (slecht.length >= 3 && goed.length >= 3 && gem(goed.map((r) => r.gem)) - gem(slecht.map((r) => r.gem)) >= 1.5) {
      vragen.push({
        prio: 3,
        vraag: `Na een slechte nacht (slaapscore 4 of lager, ${slecht.length} dagen) is mijn energie gemiddeld ${fmt(gem(slecht.map((r) => r.gem)))}, na een goede nacht (7 of hoger, ${goed.length} dagen) ${fmt(gem(goed.map((r) => r.gem)))}. Mijn gemiddelde slaapscore is ${fmt(gS)}/10. Hoe kunnen we mijn slaap verbeteren, en kan mijn medicatie daarbij een rol spelen?`,
        waarom: 'Je eigen gegevens tonen een duidelijk verband tussen slaap en energie.',
      });
    } else if (gS < 5) {
      vragen.push({ prio: 4, vraag: `Mijn gemiddelde slaapscore over deze periode is ${fmt(gS)} op 10. Wat kunnen we aan mijn slaap doen?`, waarom: 'Een structureel lage slaapscore verdient aandacht, los van het verband met energie.' });
    }
  }

  // 6. Algemeen laag niveau
  if (ingevuld.length >= 14) {
    const g = gem(ingevuld.map((r) => r.gem));
    if (g < 8) {
      vragen.push({
        prio: 5,
        vraag: `Mijn gemiddelde energie over deze periode is ${fmt(g)} op 24, meestal in het ${({ zwart: 'zwarte', rood: 'rode', oranje: 'oranje', lichtblauw: 'lichtblauwe', lichtgroen: 'lichtgroene', donkergroen: 'donkergroene' })[blokVan(Math.round(g)).naam]} blok. Zijn er naast de medicatie andere oorzaken die we moeten nagaan of opvolgen, zoals slaap, stemming of lichamelijke oorzaken?`,
        waarom: 'Weinig energie kan bij ontwenning horen (Huff e.a., 2023), maar andere oorzaken horen ook bekeken te worden.',
      });
    }
  }
  return vragen.sort((a, b) => a.prio - b.prio).slice(0, 7);
}

function tekenArtsVragen(rijen, el = document.getElementById('artsvragen'), rapport = false) {
  const vragen = artsVragen(rijen);
  if (!vragen.length) { el.innerHTML = ''; return; }
  el.innerHTML = `
    <div class="kaart artsvragen">
      <h2>Vragen voor je arts</h2>
      ${rapport ? '' : '<p class="klein" style="margin-top:0">Voorgesteld op basis van je gegevens in deze periode. Je arts kent je volledige situatie en kan hier gericht op ingaan. Voor een rijkere lijst: laat Claude ze verfijnen via het tabblad AI.</p>'}
      <ol>${vragen.map((v) => `<li>${escapeHtml(v.vraag)}${rapport ? '' : `<div class="klein">${escapeHtml(v.waarom)}</div>`}</li>`).join('')}</ol>
      ${rapport ? '' : '<div class="knoppen"><button type="button" id="vragenkopie">Kopieer de vragen</button></div><p class="status" id="vragenstatus"></p>'}
    </div>`;
  if (rapport) return;
  document.getElementById('vragenkopie').addEventListener('click', async () => {
    const p = berekenPeriode();
    const tekst = `Vragen voor mijn arts (energiedagboek ${p.van} tot ${p.tot}):\n\n` + vragen.map((v, i) => `${i + 1}. ${v.vraag}`).join('\n\n');
    try { await navigator.clipboard.writeText(tekst); document.getElementById('vragenstatus').textContent = 'Gekopieerd ✓. Plak ze in Notities of een bericht.'; }
    catch { document.getElementById('vragenstatus').textContent = 'Kopiëren lukte niet.'; }
  });
}


/* ------------------------------------------------------------------ */
/* VERBANDEN TUSSEN VARIABELEN (correlaties)                          */
/* ------------------------------------------------------------------ */
const ENERGIE_VARS = ['gem', 'vm', 'nm', 'av'];
function alleVariabelen(rijen) {
  const heeftIets = (r) => r.gem != null || r.sl != null || r.wk != null || r.alc != null || r.med.length;
  const lijst = [
    { key: 'gem', label: 'Energie daggemiddelde', kort: 'Energie dag', f: (r) => r.gem },
    { key: 'vm', label: 'Energie voormiddag', kort: 'Energie VM', f: (r) => r.vm },
    { key: 'nm', label: 'Energie namiddag', kort: 'Energie NM', f: (r) => r.nm },
    { key: 'av', label: 'Energie avond', kort: 'Energie AV', f: (r) => r.av },
    { key: 'sl', label: 'Slaapscore', kort: 'Slaap', f: (r) => r.sl },
    { key: 'wk', label: 'Werkuren', kort: 'Werk', f: (r) => r.wk },
    { key: 'alc', label: 'Alcohol (eenheden)', kort: 'Alcohol', f: (r) => r.alc },
    { key: 'prn', label: 'Medicatie indien nodig (aantal innames)', kort: 'Med. i.n.', f: (r) => (heeftIets(r) ? r.med.length : null) },
    ...[...new Set(rijen.flatMap((r) => r.med.map((m) => m.naam)))].map((naam) => ({ key: 'prn:' + naam, label: `${naam} (innames indien nodig)`, kort: naam, f: (r) => (heeftIets(r) ? r.med.filter((m) => m.naam === naam).length : null) })),
    ...[...new Set(schemaLijst().map((w) => w.middel))].map((m) => ({ key: 'dos:' + m, label: `${m} (dagdosis)`, kort: m + ' dosis', f: (r) => { const w = dosisOp(m, r.datum); return w ? w.dosis : null; } })),
    { key: 'weekend', label: 'Weekend (1 = zaterdag/zondag)', kort: 'Weekend', f: (r) => (heeftIets(r) ? (weekdagIdx(r.datum) >= 5 ? 1 : 0) : null) },
    { key: 'vrij', label: 'Vrije dag (1 = 0 werkuren)', kort: 'Vrije dag', f: (r) => (r.wk == null ? null : r.wk === 0 ? 1 : 0) },
  ];
  const o = verbandOpties();
  (o.woorden || []).forEach((w) => lijst.push({ key: 'w:' + w, label: `Notitie bevat "${w}"`, kort: `"${w}"`, eigen: 'woord', f: (r) => (r.notitie.trim() ? (r.notitie.toLowerCase().includes(w) ? 1 : 0) : null) }));
  // eigen combinaties: gemiddelde van standaardscores (z) van de onderdelen, alleen op dagen waarop alle onderdelen ingevuld zijn
  (o.mixen || []).forEach((mix) => {
    const delen = mix.delen.map((k) => lijst.find((v) => v.key === k)).filter(Boolean);
    if (delen.length < 2) return;
    const stats = delen.map((v) => { const w = rijen.map(v.f).filter((x) => x != null); return { m: gem(w), s: sd(w) || 1 }; });
    const perDatum = {};
    rijen.forEach((r) => { const z = delen.map((v, i) => { const x = v.f(r); return x == null ? null : (x - stats[i].m) / stats[i].s; }); if (z.every((x) => x != null)) perDatum[r.datum] = gem(z); });
    lijst.push({ key: 'mix:' + mix.naam, label: `${mix.naam} (combinatie: ${delen.map((v) => v.kort).join(' + ')})`, kort: mix.naam, eigen: 'mix', f: (r) => perDatum[r.datum] ?? null });
  });
  // vaste variabelen altijd tonen (zonder gegevens grijs)
  return lijst.map((v) => ({ ...v, leeg: !rijen.some((r) => v.f(r) != null) }));
}
function verbandOpties() {
  const inst = instellingen();
  if (!inst.verbanden) inst.verbanden = { vars: ['gem', 'sl', 'wk', 'alc', 'prn'], methode: 'pearson', vertraging: false };
  if (!inst.verbanden.woorden) inst.verbanden.woorden = [];
  if (!inst.verbanden.mixen) inst.verbanden.mixen = [];
  // slaap en alcohol standaard mee aanvinken (eenmalig, ook voor bestaande instellingen)
  if (!inst.verbanden.slaapAlcohol) { ['sl', 'alc'].forEach((k) => { if (!inst.verbanden.vars.includes(k)) inst.verbanden.vars.push(k); }); inst.verbanden.slaapAlcohol = true; }
  return inst.verbanden;
}
function rangen(a) {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
  const r = new Array(a.length);
  for (let i = 0; i < idx.length;) {
    let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const gemRang = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = gemRang;
    i = j + 1;
  }
  return r;
}
const normaalCdf = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
function correlatie(xs, ys, methode) {
  const x = [], y = [];
  xs.forEach((v, i) => { if (v != null && ys[i] != null) { x.push(v); y.push(ys[i]); } });
  const n = x.length;
  if (n < 5) return { r: null, n };
  const r = methode === 'spearman' ? pearson(rangen(x), rangen(y)) : pearson(x, y);
  if (r == null) return { r: null, n, constant: true };
  const z = Math.atanh(Math.max(-0.999999, Math.min(0.999999, r))) * Math.sqrt(n - 3);
  return { r, n, p: 2 * (1 - normaalCdf(Math.abs(z))), x, y };
}
const sterkteTekst = (r) => (Math.abs(r) < 0.1 ? 'geen' : Math.abs(r) < 0.3 ? 'zwak' : Math.abs(r) < 0.5 ? 'matig' : 'sterk');
// tweekleurige schaal: oranje (negatief) – neutraal – blauw (positief)
function corKleur(r) {
  if (r == null) return '#e6e4df';
  const a = Math.min(1, Math.abs(r));
  const [n1, n2, n3] = [242, 240, 236];
  const [k1, k2, k3] = r >= 0 ? [47, 93, 138] : [196, 98, 30];
  const m = (u, v) => Math.round(u + (v - u) * a);
  return `rgb(${m(n1, k1)},${m(n2, k2)},${m(n3, k3)})`;
}
const fmtP = (p) => (p == null ? '–' : p < 0.001 ? '< 0,001' : fmt(p, 3));

function berekenVerbanden(rijen) {
  const o = verbandOpties();
  const beschikbaar = alleVariabelen(rijen);
  const gekozen = beschikbaar.filter((v) => o.vars.includes(v.key) && !v.leeg);
  const reeksen = [];
  gekozen.forEach((v) => {
    reeksen.push({ ...v, vals: rijen.map((r) => v.f(r)) });
    if (o.vertraging) reeksen.push({ ...v, key: v.key + '@1', label: v.label + ' – vorige dag', kort: v.kort + ' (−1 d)', vals: rijen.map((r, i) => (i > 0 ? v.f(rijen[i - 1]) : null)) });
  });
  const paren = [];
  const matrix = reeksen.map((a, i) => reeksen.map((b, j) => {
    if (i === j) return { r: 1, n: a.vals.filter((v) => v != null).length };
    const c = correlatie(a.vals, b.vals, o.methode);
    if (j > i && !(a.key.endsWith('@1') && b.key === a.key.slice(0, -2)) && !(b.key.endsWith('@1') && a.key === b.key.slice(0, -2))) paren.push({ a, b, ...c });
    return c;
  }));
  paren.sort((x, y) => Math.abs(y.r ?? 0) - Math.abs(x.r ?? 0));
  return { o, beschikbaar, reeksen, matrix, paren };
}

function conclusieTrend(waarden) {
  const t = Stat.trend(waarden);
  if (!t) return conclusieHTML({ titel: 'Conclusie: verloop in de tijd', kern: 'Nog te weinig dagen om een trend te bepalen (minstens 10 nodig).', valkuilen: ['kleinN'] });
  const per30 = t.helling * 30, ac = Stat.autocor(waarden);
  const kern = Math.abs(per30) < 0.3
    ? `Over deze periode is er <b>geen duidelijke stijgende of dalende trend</b> (${per30 >= 0 ? '+' : ''}${fmt(per30, 1)} punten per 30 dagen).`
    : `Je energie <b>${per30 > 0 ? 'stijgt' : 'daalt'}</b> over deze periode gemiddeld met <b>${fmt(Math.abs(per30), 1)} punten per 30 dagen</b> (r = ${fmt(t.r, 2)}, p ${pIs(t.p)}).`;
  const punten = [`Gebaseerd op ${t.n} dagen met een rechte trendlijn; een trend kan ook golvend of tijdelijk zijn (bekijk de stippellijn van het 7-daags gemiddelde).`];
  if (ac != null) punten.push(`Opeenvolgende dagen hangen samen (autocorrelatie r = ${fmt(ac, 2)})${ac > 0.3 ? ': de echte onzekerheid is groter dan de p-waarde suggereert' : ''}.`);
  return conclusieHTML({ titel: 'Conclusie: verloop in de tijd', kern, punten, valkuilen: ['autocorrelatie', 'derde', 'ontbrekend', 'zelfrapportage'] });
}

// Volledige analyse van één paar: r, n, p, BI, controle op tijdstrend en vergelijking met de andere methode
function paarAnalyse(a, b, methode) {
  const x = [], y = [], t = [];
  a.vals.forEach((v, i) => { if (v != null && b.vals[i] != null) { x.push(v); y.push(b.vals[i]); t.push(i); } });
  const n = x.length;
  if (n < 5) return { r: null, n };
  const rank = methode === 'spearman';
  const X = rank ? rangen(x) : x, Y = rank ? rangen(y) : y, T = rank ? rangen(t) : t;
  const r = pearson(X, Y);
  if (r == null) return { r: null, n, constant: true };
  const z = Math.atanh(Math.max(-0.999999, Math.min(0.999999, r))) * Math.sqrt(n - 3);
  const rxt = pearson(X, T), ryt = pearson(Y, T);
  return {
    r, n, x, y, p: 2 * (1 - Stat.phi(Math.abs(z))), ci: Stat.ciR(r, n),
    rTijd: rxt != null && ryt != null ? Stat.partieel(r, rxt, ryt) : null,
    rAndere: rank ? pearson(x, y) : pearson(rangen(x), rangen(y)),
  };
}
function valkuilenVoor(vars) {
  const k = vars.map((v) => v.key.replace(/@1$/, ''));
  const uit = ['derde', 'zelfrapportage'];
  if (k.some((x) => x === 'prn' || x.startsWith('prn:'))) uit.push('indicatie');
  if (k.some((x) => x.startsWith('dos:'))) uit.push('bereik', 'verwachting', 'regressie');
  if (k.some((x) => x.startsWith('w:'))) uit.push('woorden');
  if (k.some((x) => x === 'weekend' || x === 'vrij')) uit.push('derde');
  return uit;
}
function conclusieVerbanden(geldig, reeksen, o, dagen) {
  const m = geldig.length;
  if (!m) return conclusieHTML({ kern: 'Nog te weinig dagen waarop de gekozen variabelen samen ingevuld zijn om conclusies te trekken.', valkuilen: ['kleinN'] });
  const sig = geldig.filter((x) => x.p < 0.05);
  const drempel = 0.05 / m;
  const sigB = geldig.filter((x) => x.p < drempel);
  const top = geldig[0];
  const vk = ['causaliteit', 'derde', 'autocorrelatie', 'zelfrapportage', ...valkuilenVoor(reeksen)];
  if (m > 3) vk.push('meervoudig');
  if (geldig.slice(0, 3).some((x) => !x.a.key.endsWith('@1') && !x.b.key.endsWith('@1'))) vk.push('omgekeerd');
  if (geldig.slice(0, 3).some((x) => x.rTijd != null && Math.abs(x.rTijd) < Math.abs(x.r) - 0.1)) vk.push('trend');
  if (geldig.slice(0, 3).some((x) => x.n < 30)) vk.push('kleinN');
  if (geldig.some((x) => x.n < dagen * 0.6)) vk.push('ontbrekend');
  const kern = `Er zijn <b>${m} paren</b> getest. ${sig.length} ${sig.length === 1 ? 'heeft' : 'hebben'} p &lt; 0,05; door toeval alleen verwacht je er ongeveer ${fmt(m * 0.05, 1)}. Na de strengere Bonferroni-correctie voor ${m} vergelijkingen (p &lt; ${fmt(drempel, 4)}) ${sigB.length === 1 ? 'blijft er 1 over' : `blijven er ${sigB.length} over`}. `
    + (Math.abs(top.r) < 0.1 ? 'Geen enkel verband is noemenswaardig.' : `Het sterkste verband is <b>${escapeHtml(top.a.kort)} × ${escapeHtml(top.b.kort)}</b>: ${rSterkte(top.r)} ${top.r >= 0 ? 'positief' : 'negatief'} verband (r = ${fmt(top.r, 2)}).`)
    + (sigB.length === 0 ? ' Geen enkel verband is sterk genoeg om toeval met zekerheid uit te sluiten: beschouw alles als aanwijzing, niet als bevinding.' : '');
  const punten = geldig.slice(0, 3).map((x) => `<b>${escapeHtml(x.a.kort)} × ${escapeHtml(x.b.kort)}</b>: r = ${fmt(x.r, 2)}, 95%-BI ${fmtCI(x.ci)}, n = ${x.n}, p ${pIs(x.p)}${x.p < drempel ? ' (blijft na Bonferroni)' : ''}${x.rTijd != null ? `; na correctie voor tijdstrend r = ${fmt(x.rTijd, 2)}` : ''}.`);
  punten.push(`Het grootste deel van de schommelingen blijft onverklaard: zelfs r = ${fmt(Math.abs(top.r), 2)} verklaart slechts ${fmtPct(top.r * top.r)} van de variatie (r²).`);
  return conclusieHTML({ titel: 'Conclusie over deze verbanden', kern, punten, valkuilen: vk });
}

let verbandPaar = null;
function tekenVerbanden(rijen, el = document.getElementById('verbandkaart'), rapport = false) {
  if (!el) return;
  const { o, beschikbaar, reeksen, matrix, paren } = berekenVerbanden(rijen);
  const methodeNaam = o.methode === 'spearman' ? 'Spearman (rangorde)' : 'Pearson (lineair)';
  const genoeg = reeksen.length >= 2;
  // paren van twee energievariabelen hangen vanzelf samen (het daggemiddelde bevat de dagdelen): niet in de ranglijst
  const basisKey = (k) => k.replace(/@1$/, '');
  const geldig = paren.filter((x) => x.r != null && !(ENERGIE_VARS.includes(basisKey(x.a.key)) && ENERGIE_VARS.includes(basisKey(x.b.key)) && !x.a.key.endsWith('@1') && !x.b.key.endsWith('@1')));
  // niet in de ranglijst: een combinatie met haar eigen onderdelen, en twee variabelen die allebei van de vorige dag zijn (herhaalt het verband van dezelfde dag)
  const mixDelen = Object.fromEntries((o.mixen || []).map((m) => ['mix:' + m.naam, m.delen]));
  const zitIn = (mix, ander) => (mixDelen[basisKey(mix)] || []).includes(basisKey(ander));
  for (let i = geldig.length - 1; i >= 0; i--) {
    const x = geldig[i];
    if (zitIn(x.a.key, x.b.key) || zitIn(x.b.key, x.a.key) || (x.a.key.endsWith('@1') && x.b.key.endsWith('@1'))) geldig.splice(i, 1);
  }
  geldig.forEach((x) => Object.assign(x, paarAnalyse(x.a, x.b, o.methode)));
  // rangschikken op de zekerheid van het verband: de grens van het 95%-BI die het dichtst bij 0 ligt (0 als het interval 0 bevat)
  const zeker = (x) => (!x.ci ? 0 : x.ci[0] > 0 ? x.ci[0] : x.ci[1] < 0 ? -x.ci[1] : 0);
  geldig.sort((x, y) => zeker(y) - zeker(x) || Math.abs(y.r) - Math.abs(x.r));
  el.innerHTML = `
    <h2>Verbanden tussen variabelen</h2>
    ${rapport ? `<p class="klein" style="margin-top:0">Methode: ${methodeNaam}${o.vertraging ? ', met vertraging van één dag' : ''}. Variabelen: ${reeksen.map((v) => escapeHtml(v.label)).join(', ')}.</p>` : `
    <p class="klein" style="margin-top:0">Kies twee of meer variabelen. De app berekent voor elk paar de correlatiecoëfficiënt r (−1 tot +1) over de gekozen periode, met alleen de dagen waarop beide zijn ingevuld.</p>
    <div class="varkeuze">${beschikbaar.map((v) => `<label class="vink${v.leeg ? ' grijs' : ''}"><input type="checkbox" data-var="${escapeHtml(v.key)}" ${o.vars.includes(v.key) ? 'checked' : ''} ${v.leeg ? 'disabled' : ''}> ${escapeHtml(v.label)}${v.leeg ? ' <span class="klein">(nog geen gegevens in deze periode)</span>' : ''}</label>`).join('')}</div>
    <details class="vb-extra"><summary>+ Woord uit je notities als variabele</summary>
      <p class="klein">Bv. "hoofdpijn" of "sport": de app maakt een variabele die 1 is op dagen waarop je notitie dat woord bevat, en 0 op dagen met een notitie zonder dat woord.</p>
      <div class="nieuwrij"><input type="text" id="vb-woord" placeholder="woord of stukje tekst"><button type="button" id="vb-woordplus">Toevoegen</button></div>
      ${o.woorden.length ? `<div class="chips wrap" style="margin-top:8px">${o.woorden.map((w, i) => `<button type="button" class="aan" data-wegwoord="${i}">"${escapeHtml(w)}" ✕</button>`).join('')}</div>` : ''}
    </details>
    <details class="vb-extra"><summary>+ Eigen combinatie (variabelen mixen)</summary>
      <p class="klein">Combineer twee of meer variabelen tot één nieuwe, bv. "belasting" = werkuren + alcohol. De onderdelen worden eerst omgezet naar standaardscores (z), zodat verschillende eenheden even zwaar wegen; de combinatie is hun gemiddelde.</p>
      <input type="text" id="vb-mixnaam" placeholder="naam, bv. belasting" style="width:100%;margin-top:6px">
      <div class="varkeuze">${beschikbaar.filter((v) => !v.leeg && v.eigen !== 'mix').map((v) => `<label class="vink"><input type="checkbox" data-mixdeel="${escapeHtml(v.key)}"> ${escapeHtml(v.label)}</label>`).join('')}</div>
      <div class="knoppen"><button type="button" id="vb-mixplus">Combinatie toevoegen</button></div>
      ${o.mixen.length ? `<div class="chips wrap" style="margin-top:8px">${o.mixen.map((m, i) => `<button type="button" class="aan" data-wegmix="${i}">${escapeHtml(m.naam)} ✕</button>`).join('')}</div>` : ''}
    </details>
    <label class="vink"><input type="checkbox" id="vb-vertraging" ${o.vertraging ? 'checked' : ''}> Ook de vorige dag meenemen (bv. alcohol, werk of energie van gisteren)</label>
    <label class="veld">Methode<select id="vb-methode"><option value="pearson" ${o.methode !== 'spearman' ? 'selected' : ''}>Pearson (lineair verband)</option><option value="spearman" ${o.methode === 'spearman' ? 'selected' : ''}>Spearman (rangorde, robuuster bij scores en uitschieters)</option></select></label>`}
    ${genoeg ? `
      <section>
      <h3 class="subkop">Correlatiematrix</h3>
      <div class="grafiek" id="vb-matrix"></div>
      <div class="corlegende"><span>−1</span><i></i><span>0</span><i class="pos"></i><span>+1</span></div>
      <p class="klein">Blauw = positief verband (samen hoger), oranje = negatief verband (het ene hoger, het andere lager). Hoe donkerder, hoe sterker. Een ● betekent p &lt; 0,05. "(−1 d)" = de waarde van de vorige dag.${rapport ? '' : ' Tik op een vakje voor de grafiek van dat paar.'}</p>
      </section>
      <section>
      <h3 class="subkop">Sterkste verbanden</h3>
      <p class="klein" style="margin-top:0">Gerangschikt op hoe zeker het verband is (de ondergrens van het 95%-betrouwbaarheidsinterval), niet alleen op de grootte van r: zo komen onzekere resultaten met weinig dagen niet bovenaan. Niet in deze lijst: paren van twee energievariabelen, een combinatie met haar eigen onderdelen, en paren die allebei van de vorige dag zijn. Die hangen vanzelf samen.</p>
      ${geldig.length ? `<table class="vbtabel"><thead><tr><th>Paar</th><th>r</th><th>n</th><th>p</th></tr></thead><tbody>${geldig.slice(0, rapport ? 10 : 8).map((x, i) => `
        <tr data-paar="${i}"><td>${escapeHtml(x.a.kort)} × ${escapeHtml(x.b.kort)}<div class="klein" style="margin:0">${sterkteTekst(x.r)} ${x.r >= 0 ? 'positief' : 'negatief'}</div></td>
        <td><span class="rstip" style="background:${corKleur(x.r)}"></span>${fmt(x.r, 2)}</td><td>${x.n}</td><td>${fmtP(x.p)}</td></tr>`).join('')}</tbody></table>` : '<p class="klein">Nog te weinig dagen waarop beide variabelen zijn ingevuld (minstens 5 nodig).</p>'}
      </section>
      <section id="vb-conclusie"></section>
      <div id="vb-spreiding"></div>
      ${rapport ? '' : '<div class="knoppen"><button type="button" id="vb-pdf">PDF van deze analyse</button></div><p class="status" id="vb-status"></p>'}`
    : '<p class="klein">Vink minstens twee variabelen aan.</p>'}`;

  if (!rapport) {
    el.querySelectorAll('[data-var]').forEach((c) => c.addEventListener('change', () => {
      o.vars = [...el.querySelectorAll('[data-var]')].filter((x) => x.checked).map((x) => x.dataset.var); bewaar(); verbandPaar = null; tekenVerbanden(rijen, el);
    }));
    el.querySelector('#vb-vertraging').addEventListener('change', (e) => { o.vertraging = e.target.checked; bewaar(); verbandPaar = null; tekenVerbanden(rijen, el); });
    el.querySelector('#vb-methode').addEventListener('change', (e) => { o.methode = e.target.value; bewaar(); tekenVerbanden(rijen, el); });
    el.querySelector('#vb-woordplus').addEventListener('click', () => {
      const w = el.querySelector('#vb-woord').value.trim().toLowerCase();
      if (!w || o.woorden.includes(w)) return;
      o.woorden.push(w); o.vars.push('w:' + w); bewaar(); tekenVerbanden(rijen, el);
    });
    el.querySelectorAll('[data-wegwoord]').forEach((b) => b.addEventListener('click', () => { const w = o.woorden[Number(b.dataset.wegwoord)]; o.woorden.splice(Number(b.dataset.wegwoord), 1); o.vars = o.vars.filter((k) => k !== 'w:' + w); bewaar(); tekenVerbanden(rijen, el); }));
    el.querySelector('#vb-mixplus').addEventListener('click', () => {
      const naam = el.querySelector('#vb-mixnaam').value.trim();
      const delen = [...el.querySelectorAll('[data-mixdeel]')].filter((c) => c.checked).map((c) => c.dataset.mixdeel);
      if (!naam || delen.length < 2) { alert('Geef de combinatie een naam en kies minstens twee variabelen.'); return; }
      if (o.mixen.some((m) => m.naam === naam)) { alert('Er bestaat al een combinatie met die naam.'); return; }
      o.mixen.push({ naam, delen }); o.vars.push('mix:' + naam); bewaar(); tekenVerbanden(rijen, el);
    });
    el.querySelectorAll('[data-wegmix]').forEach((b) => b.addEventListener('click', () => { const m = o.mixen[Number(b.dataset.wegmix)]; o.mixen.splice(Number(b.dataset.wegmix), 1); o.vars = o.vars.filter((k) => k !== 'mix:' + m.naam); bewaar(); tekenVerbanden(rijen, el); }));
  }
  if (!genoeg) return;
  el.querySelector('#vb-conclusie').innerHTML = conclusieVerbanden(geldig, reeksen, o, rijen.length);
  grafiekMatrix(el.querySelector('#vb-matrix'), reeksen, matrix, rapport ? null : (i, j) => { verbandPaar = [reeksen[i].key, reeksen[j].key]; tekenSpreiding(); });
  const tekenSpreiding = () => {
    const doel = el.querySelector('#vb-spreiding');
    doel.innerHTML = '';
    const lijst = rapport ? geldig.slice(0, 3) : (() => {
      if (verbandPaar) { const a = reeksen.find((v) => v.key === verbandPaar[0]), b = reeksen.find((v) => v.key === verbandPaar[1]); if (a && b) return [{ a, b, ...paarAnalyse(a, b, o.methode) }]; }
      return geldig.slice(0, 1);
    })();
    lijst.forEach((x) => {
      if (x.r == null || !x.x) return;
      const blok = document.createElement('div');
      blok.innerHTML = `<h3 class="subkop">${escapeHtml(x.a.label)} × ${escapeHtml(x.b.label)}</h3><p class="klein" style="margin:0">r = ${fmt(x.r, 2)} (${sterkteTekst(x.r)}), n = ${x.n} dagen, p ${pIs(x.p)}</p>`;
      const g = document.createElement('div'); g.className = 'grafiek'; blok.appendChild(g);
      doel.appendChild(blok);
      grafiekSpreiding(g, x);
      blok.insertAdjacentHTML('beforeend', conclusieCorrelatie({ titel: 'Conclusie over dit paar', ...x, methode: o.methode, aLabel: x.a.label, bLabel: x.b.label, vertraagd: x.a.key.endsWith('@1') || x.b.key.endsWith('@1'), valkuilen: valkuilenVoor([x.a, x.b]) }));
    });
  };
  tekenSpreiding();
  if (rapport) { const sp = el.querySelector('#vb-spreiding'); [...sp.children].forEach((c) => sp.before(c)); sp.remove(); }
  if (!rapport) {
    el.querySelectorAll('[data-paar]').forEach((tr) => tr.addEventListener('click', () => { const x = geldig[Number(tr.dataset.paar)]; verbandPaar = [x.a.key, x.b.key]; tekenSpreiding(); el.querySelector('#vb-spreiding').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }));
    el.querySelector('#vb-pdf').addEventListener('click', (e) => maakRapport({ verbanden: true }, e.currentTarget, el.querySelector('#vb-status')));
  }
}

function grafiekMatrix(houder, reeksen, matrix, opTik) {
  const n = reeksen.length;
  const W = 340, L = 96, T = 22;
  const c = Math.min(44, (W - L) / n);
  const H = T + c * n + 2;
  const s = svg(W, H);
  reeksen.forEach((v, i) => {
    const t = el('text', { x: L - 6, y: T + i * c + c / 2 + 3, 'text-anchor': 'end' }, s); t.textContent = v.kort.length > 16 ? v.kort.slice(0, 15) + '…' : v.kort;
    const k = el('text', { x: L + i * c + c / 2, y: T - 8, 'text-anchor': 'middle' }, s); k.textContent = i + 1;
    const k2 = el('text', { x: 4, y: T + i * c + c / 2 + 3 }, s); k2.textContent = i + 1;
  });
  matrix.forEach((rij, i) => rij.forEach((m, j) => {
    const x = L + j * c, y = T + i * c;
    const diag = i === j;
    el('rect', { x: x + 1, y: y + 1, width: c - 2, height: c - 2, rx: 3, fill: diag ? '#d9d7d2' : corKleur(m.r) }, s);
    if (!diag && m.r != null && c >= 26) {
      const t = el('text', { x: x + c / 2, y: y + c / 2 + 3, 'text-anchor': 'middle', style: `fill:${Math.abs(m.r) > 0.55 ? '#ffffff' : '#1c1c1e'};font-size:${c >= 36 ? 10 : 8}px;font-weight:600` }, s);
      t.textContent = fmt(m.r, 2).replace('0,', ',');
    }
    if (!diag && m.p != null && m.p < 0.05) el('circle', { cx: x + c - 6, cy: y + 6, r: 2.2, fill: Math.abs(m.r) > 0.55 ? '#ffffff' : '#1c1c1e' }, s);
    if (!diag && opTik) {
      const hit = el('rect', { x, y, width: c, height: c, class: 'hit' }, s);
      hit.addEventListener('click', (ev) => { ev.stopPropagation(); opTik(i, j); const b = hit.getBoundingClientRect(); toonTip(`<b>${escapeHtml(reeksen[i].kort)} × ${escapeHtml(reeksen[j].kort)}</b><br>r = ${m.r == null ? '–' : fmt(m.r, 2)} · n = ${m.n}${m.p != null ? ' · p = ' + fmtP(m.p) : ''}`, b.left + b.width / 2, b.top); });
    }
  }));
  houder.innerHTML = ''; houder.appendChild(s);
}

function grafiekSpreiding(houder, x) {
  const W = 340, H = 220, L = 34, R = 10, T = 10, B = 30;
  const s = svg(W, H);
  const xs = x.x, ys = x.y;
  const span = (a) => { const mn = Math.min(...a), mx = Math.max(...a); return mn === mx ? [mn - 1, mx + 1] : [mn - (mx - mn) * 0.05, mx + (mx - mn) * 0.05]; };
  const [x0, x1] = span(xs), [y0, y1] = span(ys);
  const px = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const py = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  [0, 0.5, 1].forEach((f) => {
    const vy = y0 + (y1 - y0) * f, vx = x0 + (x1 - x0) * f;
    el('line', { x1: L, x2: W - R, y1: py(vy), y2: py(vy), class: 'rooster' }, s);
    const ty = el('text', { x: L - 4, y: py(vy) + 3, 'text-anchor': 'end' }, s); ty.textContent = fmt(vy, 1);
    const tx = el('text', { x: px(vx), y: H - B + 13, 'text-anchor': 'middle' }, s); tx.textContent = fmt(vx, 1);
  });
  const lx = el('text', { x: (L + W - R) / 2, y: H - 3, 'text-anchor': 'middle', style: 'font-weight:600' }, s); lx.textContent = x.a.kort;
  const ly = el('text', { x: 10, y: (T + H - B) / 2, 'text-anchor': 'middle', transform: `rotate(-90 10 ${(T + H - B) / 2})`, style: 'font-weight:600' }, s); ly.textContent = x.b.kort;
  // kleine willekeurige verschuiving zodat gelijke waarden niet volledig overlappen
  const jit = (i, k) => (((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) - 0.5) * 4;
  xs.forEach((v, i) => el('circle', { cx: px(v) + jit(i, 1), cy: py(ys[i]) + jit(i, 2), r: 3.2, fill: 'var(--accent)', opacity: 0.55 }, s));
  // regressielijn (kleinste kwadraten)
  const mx = gem(xs), my = gem(ys);
  let sxy = 0, sxx = 0; xs.forEach((v, i) => { sxy += (v - mx) * (ys[i] - my); sxx += (v - mx) ** 2; });
  if (sxx) { const b = sxy / sxx, a = my - b * mx; el('line', { x1: px(x0), y1: py(a + b * x0), x2: px(x1), y2: py(a + b * x1), stroke: 'var(--tekst)', 'stroke-width': 2, 'stroke-dasharray': '6 4' }, s); }
  houder.innerHTML = ''; houder.appendChild(s);
}

/* ------------------------------------------------------------------ */
/* PDF-RAPPORT (via het afdrukvenster van iOS → bewaren als PDF)      */
/* ------------------------------------------------------------------ */
// Onderdelen van het PDF-rapport, in groepen; [sleutel, label, geschatte pagina's]
const RAPPORT_GROEPEN = [
  ['Overzicht', [['samenvatting', 'Samenvatting per dagdeel (gemiddelde, mediaan, spreiding)', 0.3], ['weekdag', 'Gemiddelde per weekdag', 0.1]]],
  ['Grafieken', [['verloop', 'Verloop van je energie (met de lagen die je bij de grafiek koos)', 0.45], ['kleurblok', 'Tijd per kleurblok', 0.3], ['kalender', 'Kalender', 0.6]]],
  ['Voor de arts', [['vragen', 'Vragen voor mijn arts', 0.5]]],
  ['Analyses', [['schema', 'Vaste medicatie en dosiswijzigingen', 0.7], ['medicatie', 'Medicatie indien nodig (met effect)', 1], ['slaap', 'Slaap', 0.6], ['werk', 'Werkuren', 0.7], ['alcohol', 'Alcohol', 0.5], ['verbanden', 'Verbanden tussen variabelen (je keuze bij Statistiek)', 1.5]]],
  ['Toelichting', [['interpretaties', 'Interpretaties en valkuilen bij de analyses', 0]]],
  ['Dagoverzicht', [['dagen', 'Dag-per-dag overzicht', 0], ['notities', 'Notities in het dagoverzicht', 0]]],
];
const RAPPORT_SLEUTELS = RAPPORT_GROEPEN.flatMap(([, l]) => l.map(([k]) => k));
const RAPPORT_ONDERDELEN = RAPPORT_GROEPEN.flatMap(([, l]) => l.map(([k, t]) => [k, t]));
const RAPPORT_KORT = { samenvatting: true, verloop: true, vragen: true, schema: true, medicatie: true, slaap: true, interpretaties: false };
let rapportOpen = false;
function rapportOpties() {
  const inst = instellingen();
  if (!inst.rapport) inst.rapport = { samenvatting: true, medicatie: true, dagen: true, notities: false };
  const o = inst.rapport;
  // overgang van de oude keuze "Grafieken" naar aparte grafieken
  if (o.grafieken != null) { ['verloop', 'kleurblok', 'kalender'].forEach((k) => { if (o[k] == null) o[k] = o.grafieken; }); delete o.grafieken; }
  if (o.weekdag == null) o.weekdag = o.samenvatting !== false;
  RAPPORT_SLEUTELS.forEach((k) => { if (o[k] == null) o[k] = k !== 'notities'; });
  return o;
}
// Ruwe schatting van het aantal pagina's
function schatPaginas(o, p) {
  const dagen = dagenTussen(p.van, p.tot).length;
  let n = 0.2;
  RAPPORT_GROEPEN.forEach(([, l]) => l.forEach(([k, , pag]) => { if (o[k]) n += pag; }));
  if (o.kalender) n += Math.max(0, dagen / 7 * 0.03 - 0.4);
  if (o.interpretaties) n += ['schema', 'medicatie', 'slaap', 'werk', 'alcohol', 'verbanden'].filter((k) => o[k]).length * 0.35;
  if (o.dagen) n += (Object.keys(data.dagen).filter((d) => d >= p.van && d <= p.tot).length / 28) * (o.notities ? 1.6 : 1);
  return Math.max(1, Math.round(n));
}

function tekenRapportKaart() {
  const el = document.getElementById('rapportkaart');
  if (!el) return;
  if (!rapportOpen) {
    el.innerHTML = `<div class="kaartkop"><h2 style="margin:0">PDF-rapport</h2><button type="button" id="rapportopen">Inhoud kiezen en maken…</button></div>
      <p class="klein">Een overzicht van de gekozen periode om te bewaren of te delen.</p>`;
    document.getElementById('rapportopen').addEventListener('click', () => { rapportOpen = true; tekenRapportKaart(); });
    return;
  }
  const o = rapportOpties();
  const p = berekenPeriode();
  const aantal = RAPPORT_SLEUTELS.filter((k) => o[k] && k !== 'interpretaties' && k !== 'notities').length;
  el.innerHTML = `<h2>PDF-rapport</h2>
    <p class="klein" style="margin-top:0">Periode: ${datumKort(p.van)} ${ontleed(p.van).getFullYear()} – ${datumKort(p.tot)} ${ontleed(p.tot).getFullYear()}. Kies hierboven een andere periode als je wilt.</p>
    <div class="chips wrap rapportsnel"><button type="button" data-snel="alles">Alles</button><button type="button" data-snel="niets">Niets</button><button type="button" data-snel="kort">Kort voor de arts</button></div>
    ${RAPPORT_GROEPEN.map(([groep, lijst]) => `
      <div class="rapportgroep"><div class="rapportgroep-titel">${groep}</div>
      ${lijst.map(([k, l]) => `<label class="vink"><input type="checkbox" data-o="${k}" ${o[k] ? 'checked' : ''} ${k === 'notities' && !o.dagen ? 'disabled' : ''}> ${l}</label>`).join('')}</div>`).join('')}
    <p class="rapportschatting">${aantal ? `${aantal} ${aantal === 1 ? 'onderdeel' : 'onderdelen'} gekozen · ongeveer ${schatPaginas(o, p)} ${schatPaginas(o, p) === 1 ? 'pagina' : "pagina's"}` : 'Kies minstens één onderdeel.'}</p>
    <div class="knoppen">
      <button type="button" id="rapportsluit">Annuleren</button>
      <button type="button" class="primair" id="rapportmaak">Maak PDF</button>
    </div>
    <p class="status" id="rapportstatus"></p>
    <p class="klein">De app maakt de PDF (dit duurt enkele seconden). Daarna opent het deelmenu: kies <b>Bewaar in Bestanden</b>, Mail of WhatsApp.</p>`;
  el.querySelectorAll('[data-o]').forEach((c) => c.addEventListener('change', () => { o[c.dataset.o] = c.checked; bewaar(); tekenRapportKaart(); }));
  el.querySelectorAll('[data-snel]').forEach((b) => b.addEventListener('click', () => {
    RAPPORT_SLEUTELS.forEach((k) => {
      o[k] = b.dataset.snel === 'alles' ? k !== 'notities' : b.dataset.snel === 'niets' ? false : !!RAPPORT_KORT[k];
    });
    bewaar(); tekenRapportKaart();
  }));
  if (!aantal) document.getElementById('rapportmaak').disabled = true;
  document.getElementById('rapportsluit').addEventListener('click', () => { rapportOpen = false; tekenRapportKaart(); });
  document.getElementById('rapportmaak').addEventListener('click', () => maakRapport());
}

function bouwRapport(o = rapportOpties()) {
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
      <h1>Energiedagboek${data.meta && data.meta.naam ? ' – ' + escapeHtml(data.meta.naam) : ''}</h1>
      ${leesmodus ? `<p>Gedeelde momentopname van ${new Date(leesmodus.gemaakt).toLocaleString('nl-BE')}</p>` : ''}
      <p>${datumLang(p.van)} – ${datumLang(p.tot)} · ${rijen.length} dagen, waarvan ${ingevuld.length} met scores</p>
      <p class="rlegende">Schaal 0–24: ${BLOKKEN.map((b) => `<span><i style="background:${b.kleur}"></i>${b.min}–${b.max}</span>`).join('')}</p>
    </header>
    ${o.samenvatting ? `
    <section class="rsectie">
      <h2>Samenvatting per dagdeel</h2>
      <table class="rtabel">
        <thead><tr><th></th><th>n</th><th>gemiddelde</th><th>mediaan</th><th>min</th><th>max</th><th>sd</th></tr></thead>
        <tbody>${[...DELEN.map((d) => [d.label, perDeel[d.key]]), ['Daggemiddelde', dagGem]].map(([l, a]) => `
          <tr><td>${l}</td><td>${a.length}</td>${vakGem(gem(a))}<td>${fmt(mediaan(a))}</td><td>${a.length ? fmtKort(Math.min(...a)) : '–'}</td><td>${a.length ? fmtKort(Math.max(...a)) : '–'}</td><td>${fmt(sd(a))}</td></tr>`).join('')}</tbody>
      </table>
    </section>` : ''}
    ${o.weekdag ? `
    <section class="rsectie">
      <h2>Gemiddelde per weekdag</h2>
      <table class="rtabel"><thead><tr>${WEEKDAGEN.map((w) => `<th>${w}</th>`).join('')}</tr></thead>
        <tbody><tr>${WEEKDAGEN.map((_, i) => vakGem(gem(ingevuld.filter((x) => weekdagIdx(x.datum) === i).map((x) => x.gem)))).join('')}</tr></tbody></table>
    </section>` : ''}
    ${o.verloop && ingevuld.length ? `
    <section class="rsectie grafiek"><h2>Verloop daggemiddelde</h2><div id="r-verloop"></div>
      <p class="rklein">${[grafiekLagen().data ? 'lijn: daggemiddelde' : '', grafiekLagen().gem7 && rijen.length >= 14 ? 'blauwe stippellijn: 7-daags gemiddelde' : '', grafiekLagen().dosis && schemaLijst().some((w) => w.datum >= p.van && w.datum <= p.tot) ? 'blauwe lijn met ▼: dosiswijziging' : '', grafiekLagen().nood && rijen.some((x) => x.med.length) ? 'roze stippellijn: noodmedicatie' : ''].filter(Boolean).join(' · ')}</p></section>` : ''}
    ${o.kleurblok && ingevuld.length ? '<section class="rsectie grafiek"><h2>Tijd per kleurblok</h2><div id="r-verdeling"></div></section>' : ''}
    ${o.kalender && ingevuld.length ? `<section class="rsectie grafiek rkal"><h2>Kalender</h2><div id="r-kalender"></div>
      <p class="rklein">Per dag van boven naar onder: voormiddag, namiddag, avond. Wit bolletje: medicatie genomen.</p></section>` : ''}
    ${o.vragen ? '<div id="r-vragen"></div>' : ''}
    ${o.schema ? '<div id="r-schema"></div>' : ''}
    ${o.medicatie ? '<div id="r-med"></div>' : ''}
    ${o.slaap ? '<div id="r-slaap"></div>' : ''}
    ${o.werk ? '<div id="r-werk"></div>' : ''}
    ${o.alcohol ? '<div id="r-alc"></div>' : ''}
    ${o.verbanden ? '<div id="r-verbanden"></div>' : ''}
    ${o.dagen ? `
    <section class="rsectie-los">
      <h2>Dag per dag</h2>
      <table class="rtabel rdagen">
        <thead><tr><th>Datum</th><th>VM</th><th>NM</th><th>AV</th><th>Gem.</th><th>Slaap</th><th>Werk</th><th>Alc.</th><th>Medicatie</th>${o.notities ? '<th>Notitie</th>' : ''}</tr></thead>
        <tbody>${rijen.filter((x) => x.gem != null || x.med.length || x.alc != null || x.wk != null || x.sl != null || (o.notities && x.notitie.trim())).map((x) => `
          <tr><td class="rdatum">${WEEKDAGEN[weekdagIdx(x.datum)]} ${Number(x.datum.slice(8))}/${Number(x.datum.slice(5, 7))}/${x.datum.slice(2, 4)}</td>
          ${vak(x.vm)}${vak(x.nm)}${vak(x.av)}<td>${x.gem != null ? fmt(x.gem) : ''}</td><td>${x.sl != null ? x.sl : ''}</td><td>${x.wk != null ? fmtUren(x.wk) : ''}</td><td>${x.alc != null ? fmtGetal(x.alc) : ''}</td>
          <td class="rtekst">${x.med.map((m) => escapeHtml(medTekst(m)) + (m.reden ? ` <span class="rgrijs">(${escapeHtml(m.reden)})</span>` : '') + (m.effect != null ? ` <span class="rgrijs">→ ${escapeHtml(EFFECTEN[m.effect])}</span>` : '')).join('<br>')}</td>
          ${o.notities ? `<td class="rtekst">${escapeHtml(x.notitie)}</td>` : ''}</tr>`).join('')}</tbody>
      </table>
    </section>` : ''}
    <footer class="rvoet">Gemaakt op ${new Date().toLocaleString('nl-BE')} met Energiedagboek ${VERSIE} · © 2026 ${escapeHtml(RECHTHEBBENDE)}. Dit rapport bevat geen medisch advies.</footer>`;

  if (o.verloop && ingevuld.length) grafiekVerloop(document.getElementById('r-verloop'), rijen, 'gem');
  if (o.kleurblok && ingevuld.length) grafiekVerdeling(document.getElementById('r-verdeling'), perDeel);
  if (o.kalender && ingevuld.length) grafiekKalender(document.getElementById('r-kalender'), rijen);
  if (o.medicatie) tekenMedStats(rijen, ingevuld, document.getElementById('r-med'));
  if (o.schema) tekenSchemaStats(rijen, document.getElementById('r-schema'));
  if (o.vragen) tekenArtsVragen(rijen, document.getElementById('r-vragen'), true);
  if (o.verbanden) tekenVerbanden(rijen, document.getElementById('r-verbanden'), true);
  if (o.alcohol) tekenAlcStats(rijen, ingevuld, document.getElementById('r-alc'));
  if (o.werk) tekenWerkStats(rijen, ingevuld, document.getElementById('r-werk'));
  if (o.slaap) tekenSlaapStats(rijen, ingevuld, document.getElementById('r-slaap'));
  // geen farmacologische uitleg of bronvermeldingen in het rapport
  r.querySelectorAll('.kennisnoot').forEach((e) => e.remove());
  // interpretaties alleen als je ze aanvinkte
  if (o.interpretaties === false) r.querySelectorAll('details.conclusie').forEach((e) => e.remove());
  r.querySelectorAll('#r-med .kaart, #r-schema .kaart, #r-alc .kaart, #r-werk .kaart, #r-slaap .kaart, #r-vragen .kaart, #r-verbanden .kaart').forEach((k) => { k.className = 'rsectie'; });
}

/* De PDF wordt in de app zelf gemaakt (html2canvas + jsPDF), omdat een app op het
   beginscherm van de iPhone het afdrukvenster niet mag openen. */
async function maakRapport(opties, knopEl, statusEl) {
  slaNotitieNuOp();
  const knop = knopEl || document.getElementById('rapportmaak');
  const st = statusEl || document.getElementById('rapportstatus');
  const zet = (t) => { if (st) st.textContent = t; };
  if (!window.jspdf || !window.html2canvas) { zet('De PDF-onderdelen zijn niet geladen. Open de app één keer met internet en probeer opnieuw.'); return; }
  knop.disabled = true;
  zet('PDF wordt gemaakt…');
  const r = document.getElementById('rapport');
  try {
    bouwRapport(opties || rapportOpties());
    r.classList.add('render');
    splitsDagTabel(r);
    r.querySelectorAll('details').forEach((d) => { d.open = true; }); // interpretaties volledig in de PDF
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    zetSvgStijlenVast(r);

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const M = 12, B = 210 - 2 * M, ONDER = 297 - 14;
    let y = M;
    const blokken = [...r.children].flatMap((c) => (c.matches('div[id^="r-"]') ? [...c.children] : [c])).filter((b) => b.offsetHeight > 0);
    for (let i = 0; i < blokken.length; i++) {
      zet(`PDF wordt gemaakt… (${Math.round((i / blokken.length) * 100)}%)`);
      const canvas = await window.html2canvas(blokken[i], { scale: 1.5, backgroundColor: '#ffffff', logging: false, useCORS: false, ignoreElements: (e) => e.tagName === 'MAIN' || e.tagName === 'NAV' || e.tagName === 'HEADER' && !e.closest('#rapport') });
      const h = (canvas.height / canvas.width) * B;
      if (h <= ONDER - M) {
        if (y + h > ONDER && y > M) { pdf.addPage(); y = M; }
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.82), 'JPEG', M, y, B, h);
        y += h + 4;
      } else {
        // te hoog voor één pagina: in stukken snijden
        const pxPerMm = canvas.width / B;
        let bron = 0;
        while (bron < canvas.height) {
          if (y > M + 20) { pdf.addPage(); y = M; }
          const ruimte = (ONDER - y) * pxPerMm;
          const stuk = Math.min(ruimte, canvas.height - bron);
          const c2 = document.createElement('canvas');
          c2.width = canvas.width; c2.height = stuk;
          c2.getContext('2d').drawImage(canvas, 0, bron, canvas.width, stuk, 0, 0, canvas.width, stuk);
          pdf.addImage(c2.toDataURL('image/jpeg', 0.82), 'JPEG', M, y, B, stuk / pxPerMm);
          y += stuk / pxPerMm + 4; bron += stuk;
        }
      }
    }
    const n = pdf.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      pdf.setPage(i); pdf.setFontSize(8); pdf.setTextColor(120);
      pdf.text(`Energiedagboek · pagina ${i} van ${n}`, 105, 297 - 6, { align: 'center' });
    }
    const p = berekenPeriode();
    const naam = `Energiedagboek ${p.van} tot ${p.tot}.pdf`;
    const bestand = new File([pdf.output('blob')], naam, { type: 'application/pdf' });
    r.classList.remove('render');
    // Safari laat het deelmenu alleen openen direct na een tik. Het maken van de PDF duurt te lang,
    // dus tonen we een knop waarmee de gebruiker zelf het deelmenu opent.
    if (navigator.canShare && navigator.canShare({ files: [bestand] })) {
      zet('PDF klaar ✓. Tik op de knop hieronder om ze te bewaren of te delen.');
      toonPdfKnop(st, bestand, naam);
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(bestand); a.download = naam; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      zet('PDF klaar ✓ (gedownload).');
    }
  } catch (e) {
    console.error(e);
    zet('PDF maken mislukt: ' + e.message);
  } finally {
    r.classList.remove('render');
    knop.disabled = false;
  }
}

function toonPdfKnop(st, bestand, naam) {
  if (!st) return;
  const oud = st.parentElement.querySelector('.pdfdeel'); if (oud) oud.remove();
  const vak = document.createElement('div');
  vak.className = 'knoppen pdfdeel';
  vak.innerHTML = '<button type="button" class="primair">📄 PDF delen of bewaren</button>';
  st.after(vak);
  vak.querySelector('button').addEventListener('click', async () => {
    try {
      await navigator.share({ files: [bestand], title: naam });
      st.textContent = 'PDF gedeeld ✓';
      vak.remove();
    } catch (e) {
      if (e.name === 'AbortError') return; // deelmenu gesloten zonder keuze: knop blijft staan
      // laatste uitweg: de PDF openen, dan kan ze bewaard worden via het deel-icoon van de PDF-viewer
      const url = URL.createObjectURL(bestand);
      window.open(url, '_blank') || (location.href = url);
      st.textContent = 'De PDF is geopend. Gebruik daar het deel-icoon om ze te bewaren.';
    }
  });
}

// Lange dagtabel opsplitsen in stukken die op een pagina passen (met herhaalde kolomtitels).
function splitsDagTabel(r) {
  const tabel = r.querySelector('table.rdagen');
  if (!tabel) return;
  const sectie = tabel.closest('section');
  const rijen = [...tabel.tBodies[0].rows];
  const PER = 28;
  if (rijen.length <= PER) return;
  let vorige = sectie;
  for (let i = PER; i < rijen.length; i += PER) {
    const nieuw = document.createElement('section');
    nieuw.className = 'rsectie-los';
    const t = document.createElement('table');
    t.className = tabel.className;
    t.appendChild(tabel.tHead.cloneNode(true));
    const tb = document.createElement('tbody');
    rijen.slice(i, i + PER).forEach((rij) => tb.appendChild(rij));
    t.appendChild(tb); nieuw.appendChild(t);
    vorige.after(nieuw); vorige = nieuw;
  }
}

// html2canvas tekent SVG als losse afbeelding zonder de stylesheet: zet de berekende stijlen vast.
function zetSvgStijlenVast(r) {
  r.querySelectorAll('svg').forEach((svgEl) => {
    const b = svgEl.getBoundingClientRect();
    svgEl.setAttribute('width', b.width); svgEl.setAttribute('height', b.height);
    svgEl.querySelectorAll('*').forEach((e) => {
      const cs = getComputedStyle(e);
      ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-size', 'font-family', 'font-weight', 'visibility'].forEach((k) => {
        const v = cs.getPropertyValue(k);
        if (v) e.style.setProperty(k, v);
      });
    });
  });
}


/* ------------------------------------------------------------------ */
/* DELEN MET EEN BEHANDELAAR + LEESMODUS                              */
/* ------------------------------------------------------------------ */
const GEDEELD_SLEUTEL = 'energiedagboek.gedeeld';
const ACTIEF_SLEUTEL = 'energiedagboek.leesmodus';
const DEEL_ONDERDELEN = [
  ['notities', 'Notities'],
  ['medicatie', 'Medicatie indien nodig'],
  ['schema', 'Vaste medicatie en dosiswijzigingen'],
  ['alcohol', 'Alcohol'],
  ['werk', 'Werkuren'],
  ['slaap', 'Slaap'],
];

function deelOpties() {
  const inst = eigenData.instellingen || (eigenData.instellingen = { middelen: [], redenen: [] });
  if (!inst.delen) inst.delen = { notities: false, medicatie: true, schema: true, alcohol: true, werk: true, van: '' };
  if (inst.delen.werk == null) inst.delen.werk = true;
  if (inst.delen.slaap == null) inst.delen.slaap = true;
  return inst.delen;
}

function tekenDeelKaart() {
  const el = document.getElementById('deelkaart');
  if (leesmodus) { el.innerHTML = ''; return; }
  const o = deelOpties();
  const eerste = Object.keys(eigenData.dagen).sort()[0] || vandaag();
  el.innerHTML = `
    <h2>Delen met behandelaar</h2>
    <p class="klein" style="margin-top:0">Stuur een link met een momentopname van je gegevens tot vandaag. Wie erop klikt, opent ze in een leesmodus en kan zelf statistieken, grafieken en PDF-rapporten bekijken, maar niets wijzigen. Nieuwe gegevens deel je met een nieuwe link.</p>
    <div class="deelvelden">
      <label class="veld" style="margin:0">Naam op het rapport<input type="text" id="deel-naam" value="${escapeHtml((eigenData.meta && eigenData.meta.naam) || '')}" placeholder="bv. je voornaam"></label>
      <label class="veld" style="margin:0">Vanaf datum<input type="date" id="deel-van" value="${o.van || eerste}"></label>
    </div>
    <div class="klein" style="margin-top:12px;color:var(--tekst);font-weight:600">Wat wil je delen?</div>
    <label class="vink"><input type="checkbox" checked disabled> Energiescores (altijd)</label>
    ${DEEL_ONDERDELEN.map(([k, l]) => `<label class="vink"><input type="checkbox" data-deel="${k}" ${o[k] ? 'checked' : ''}> ${l}</label>`).join('')}
    <label class="veld">Titel van de link<input type="text" id="deel-titel" value="${escapeHtml(o.titel || '')}" placeholder="${escapeHtml('Opvolging ' + ((eigenData.meta && eigenData.meta.naam) || ''))}"></label>
    <label class="veld">E-mailadres van de ontvanger<input type="email" id="deel-mail" inputmode="email" autocomplete="email" value="${escapeHtml(o.mail || '')}" placeholder="naam@praktijk.be"></label>
    <label class="vink"><input type="checkbox" id="deel-code" ${o.code === false ? '' : 'checked'}> Beveilig met paswoord (nodig voor een korte link)</label>
    <div class="knoppen">
      <button type="button" class="primair" id="deel-link">Klaarmaken om te delen</button>
    </div>
    <p class="status" id="deel-status"></p>
    <div id="deel-resultaat"></div>
    <p class="klein">Met paswoord worden je gegevens op dit toestel versleuteld (AES-256). De korte link verwijst via is.gd naar die versleutelde gegevens: bij is.gd staat alleen onleesbare tekst. Wie de link én het paswoord heeft, kan je gedeelde gegevens bekijken. Geef het paswoord dus apart door, bv. per sms of telefonisch. Zonder paswoord maakt de app geen korte link.</p>`;
  el.querySelectorAll('[data-deel]').forEach((c) => c.addEventListener('change', () => { o[c.dataset.deel] = c.checked; bewaarEigen(); }));
  document.getElementById('deel-van').addEventListener('change', (e) => { o.van = e.target.value; bewaarEigen(); });
  document.getElementById('deel-naam').addEventListener('change', (e) => { eigenData.meta = { ...(eigenData.meta || {}), naam: e.target.value.trim() }; bewaarEigen(); document.getElementById('deel-titel').placeholder = 'Opvolging ' + e.target.value.trim(); });
  document.getElementById('deel-mail').addEventListener('change', (e) => { o.mail = e.target.value.trim(); bewaarEigen(); });
  document.getElementById('deel-titel').addEventListener('change', (e) => { o.titel = e.target.value.trim(); bewaarEigen(); });
  document.getElementById('deel-code').addEventListener('change', (e) => { o.code = e.target.checked; bewaarEigen(); });
  document.getElementById('deel-link').addEventListener('click', maakDeelLink);
}
function bewaarEigen() { try { localStorage.setItem(OPSLAG_SLEUTEL, JSON.stringify(eigenData)); } catch (e) { alert('Opslaan mislukt: ' + e.message); } }

function maakDeelPak() {
  slaNotitieNuOp();
  const o = deelOpties();
  const van = document.getElementById('deel-van').value || '0000-00-00';
  const tot = vandaag();
  const naam = (eigenData.meta && eigenData.meta.naam) || '';
  const dagen = {};
  Object.keys(eigenData.dagen).filter((d) => d >= van && d <= tot).sort().forEach((d) => {
    const e = eigenData.dagen[d];
    const uit = {};
    DELEN.forEach((dl) => { if (e[dl.key] != null) uit[dl.key] = e[dl.key]; });
    if (o.notities && (e.notitie || '').trim()) uit.notitie = e.notitie;
    if (o.medicatie && (e.medicatie || []).length) uit.medicatie = e.medicatie.map((m) => ({ naam: m.naam, eenheid: m.eenheid, hoeveelheid: m.hoeveelheid, reden: m.reden, toelichting: m.toelichting, effect: m.effect ?? null, effectNotitie: m.effectNotitie || '' }));
    if (o.alcohol && e.alcohol != null) uit.alcohol = e.alcohol;
    if (o.werk && e.werk != null) uit.werk = e.werk;
    if (o.slaap && e.slaap != null) uit.slaap = e.slaap;
    if (Object.keys(uit).length) dagen[d] = uit;
  });
  const inhoud = ['scores', ...DEEL_ONDERDELEN.filter(([k]) => o[k]).map(([k]) => k)];
  const eersteDag = Object.keys(dagen)[0];
  const pak = {
    soort: 'deel', versie: 1, app: 'Energiedagboek ' + VERSIE, gemaakt: new Date().toISOString(), naam, van: eersteDag && eersteDag > van ? eersteDag : (van < '2000' ? tot : van), tot, inhoud,
    data: { versie: 1, dagen, meta: { naam }, instellingen: { middelen: [], redenen: [], schema: o.schema ? (eigenData.instellingen.schema || []).filter((w) => w.datum <= tot) : [] } },
  };
  return pak;
}

async function maakDeelbestand() {
  const pak = maakDeelPak();
  const { naam, tot } = pak;
  const dagen = pak.data.dagen;
  const bestandsnaam = `energiedagboek-gedeeld${naam ? '-' + naam.replace(/[^\w-]+/g, '_') : ''}-${tot}.json`;
  const bestand = new File([JSON.stringify(pak)], bestandsnaam, { type: 'application/json' });
  const st = document.getElementById('deel-status');
  try {
    if (navigator.canShare && navigator.canShare({ files: [bestand] })) await navigator.share({ files: [bestand], title: 'Energiedagboek (gedeeld)' });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(bestand); a.download = bestandsnaam; document.body.appendChild(a); a.click(); a.remove(); }
    st.textContent = `Deelbestand gemaakt ✓ (${Object.keys(dagen).length} dagen). Stuur het naar je behandelaar.`;
  } catch (e) { if (e.name !== 'AbortError') st.textContent = 'Delen mislukt: ' + e.message; }
}


/* ---------- Delen via link ----------
   De gegevens zitten in het #-deel van de link. Dat deel wordt nooit naar een
   server gestuurd. Optioneel versleuteld met AES-GCM, sleutel afgeleid van een
   code via PBKDF2 (SHA-256, 200 000 iteraties). */
const APP_URL = 'https://christofvdp.github.io/App-energiemonitoring/';
const b64url = {
  van: (bytes) => { let s = ''; bytes.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  naar: (t) => { const s = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)); },
};
async function stroom(bytes, Stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw'))).arrayBuffer()); }
async function sleutelUitCode(code, zout) {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.toUpperCase().replace(/[^A-Z0-9]/g, '')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: zout, iterations: 200000, hash: 'SHA-256' }, basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
function nieuweCode(lengte = 10) {
  const tekens = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // zonder 0/O, 1/I/L
  let c = '';
  while (c.length < lengte) {
    for (const x of crypto.getRandomValues(new Uint8Array(lengte * 2))) {
      if (x < 248 && c.length < lengte) c += tekens[x % tekens.length]; // 248 = 8 × 31: geen scheefheid
    }
  }
  return c.slice(0, 5) + '-' + c.slice(5);
}

// Korte link via is.gd (reserve: v.gd). Alleen voor versleutelde links: bij de verkorter staat nooit iets leesbaars.
const KORT_MAX = 4990; // is.gd aanvaardt links tot ongeveer 5000 tekens
async function verkortLink(lang) {
  if (lang.length > KORT_MAX) throw new Error('te lang');
  let laatste;
  for (const dienst of ['https://is.gd', 'https://v.gd']) {
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 10000);
      const r = await fetch(`${dienst}/create.php?format=json&logstats=0&url=${encodeURIComponent(lang)}`, { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      const j = await r.json();
      if (j.shorturl) return j.shorturl;
      laatste = new Error(j.errormessage || 'onbekende fout');
    } catch (e) { laatste = e; }
  }
  throw laatste || new Error('niet bereikbaar');
}
// formaat: 1 byte versie (1), 1 byte vlag (0 = open, 1 = versleuteld), [16 zout, 12 iv], data
/* Compact formaat (versie 2): scores als 3 letters per dag (a = 0 … y = 24, _ = leeg),
   overige gegevens alleen voor de dagen waar ze bestaan. */
function pakNaarCompact(pak) {
  const dagen = dagenTussen(pak.van, pak.tot);
  const D = pak.data.dagen;
  const letter = (v) => (v == null ? '_' : String.fromCharCode(97 + v));
  const medLijst = [], md = [], al = [], no = [], wk = [], sl = [];
  dagen.forEach((d, i) => {
    const e = D[d]; if (!e) return;
    if (e.medicatie && e.medicatie.length) md.push([i, ...e.medicatie.map((m) => { const k = JSON.stringify([m.naam, m.eenheid, m.hoeveelheid, m.reden || '', m.toelichting || '', m.effect ?? null, m.effectNotitie || '']); let j = medLijst.indexOf(k); if (j < 0) { medLijst.push(k); j = medLijst.length - 1; } return j; })]);
    if (e.alcohol != null) al.push([i, e.alcohol]);
    if (e.werk != null) wk.push([i, e.werk]);
    if (e.slaap != null) sl.push([i, e.slaap]);
    if (e.notitie) no.push([i, e.notitie]);
  });
  return {
    n: pak.naam, g: pak.gemaakt, v: pak.van, t: pak.tot, i: pak.inhoud,
    sc: dagen.map((d) => { const e = D[d] || {}; return letter(e.vm) + letter(e.nm) + letter(e.av); }).join(''),
    m: medLijst.map((k) => JSON.parse(k)), md, al, no, wk, sl,
    s: (pak.data.instellingen.schema || []).map((w) => [w.datum, w.middel, w.dosis, w.eenheid, w.opmerking || '']),
  };
}
function compactNaarPak(c) {
  const dagen = dagenTussen(c.v, c.t);
  const D = {};
  const getal = (ch) => (ch === '_' ? null : ch.charCodeAt(0) - 97);
  dagen.forEach((d, i) => {
    const s3 = c.sc.slice(i * 3, i * 3 + 3);
    const e = {};
    ['vm', 'nm', 'av'].forEach((k, j) => { const v = getal(s3[j] || '_'); if (v != null) e[k] = v; });
    if (Object.keys(e).length) D[d] = e;
  });
  const zet = (i, k, v) => { const d = dagen[i]; D[d] = D[d] || {}; D[d][k] = v; };
  (c.md || []).forEach(([i, ...idx]) => zet(i, 'medicatie', idx.map((j) => { const [naam, eenheid, hoeveelheid, reden, toelichting, effect, effectNotitie] = c.m[j]; return { naam, eenheid, hoeveelheid, reden: reden || null, toelichting, effect: effect ?? null, effectNotitie: effectNotitie || '' }; })));
  (c.al || []).forEach(([i, v]) => zet(i, 'alcohol', v));
  (c.wk || []).forEach(([i, v]) => zet(i, 'werk', v));
  (c.sl || []).forEach(([i, v]) => zet(i, 'slaap', v));
  (c.no || []).forEach(([i, t]) => zet(i, 'notitie', t));
  return {
    soort: 'deel', versie: 2, gemaakt: c.g, naam: c.n, van: c.v, tot: c.t, inhoud: c.i,
    data: { versie: 1, dagen: D, meta: { naam: c.n }, instellingen: { middelen: [], redenen: [], schema: (c.s || []).map(([datum, middel, dosis, eenheid, opmerking], k) => ({ id: 'g' + k, datum, middel, dosis, eenheid, opmerking })) } },
  };
}

async function pakNaarLinkdeel(pak, code) {
  const gecomprimeerd = await stroom(new TextEncoder().encode(JSON.stringify(pakNaarCompact(pak))), CompressionStream);
  if (!code) return b64url.van(new Uint8Array([2, 0, ...gecomprimeerd]));
  const zout = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sleutelUitCode(code, zout), gecomprimeerd));
  return b64url.van(new Uint8Array([2, 1, ...zout, ...iv, ...ct]));
}
async function linkdeelNaarPak(deel, vraagCode) {
  const b = b64url.naar(deel);
  if (b[0] !== 1 && b[0] !== 2) throw new Error('Onbekende linkversie');
  let gecomprimeerd = b.slice(2);
  if (b[1] === 1) {
    const zout = b.slice(2, 18), iv = b.slice(18, 30), ct = b.slice(30);
    for (let poging = 0; ; poging++) {
      const code = await vraagCode(poging);
      if (code == null) return null;
      try { gecomprimeerd = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await sleutelUitCode(code, zout), ct)); break; }
      catch { /* verkeerde code: opnieuw vragen */ }
    }
  }
  const inhoud = JSON.parse(new TextDecoder().decode(await stroom(gecomprimeerd, DecompressionStream)));
  return b[0] === 2 ? compactNaarPak(inhoud) : inhoud;
}

async function maakDeelLink() {
  const o = deelOpties();
  const st = document.getElementById('deel-status');
  const res = document.getElementById('deel-resultaat');
  const mail = document.getElementById('deel-mail').value.trim();
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { st.textContent = 'Dat e-mailadres lijkt niet juist.'; return; }
  if (!window.CompressionStream || !crypto.subtle) { st.textContent = 'Je toestel ondersteunt dit niet. Werk iOS bij, of gebruik "Als bestand delen".'; return; }
  st.textContent = 'Link wordt gemaakt…';
  const pak = maakDeelPak();
  const code = document.getElementById('deel-code').checked ? nieuweCode() : null;
  const basis = location.protocol === 'https:' ? location.origin + location.pathname : APP_URL;
  const link = basis + '#deel=' + (await pakNaarLinkdeel(pak, code));
  const naam = pak.naam || 'mij';
  const titel = (document.getElementById('deel-titel').value.trim()) || ('Opvolging ' + (pak.naam || '')).trim();
  const htmlLink = `<a href="${link.replace(/"/g, '&quot;')}">${escapeHtml(titel)}</a>`;
  const kopieerMetTitel = async () => {
    if (!window.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write) return false;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([htmlLink], { type: 'text/html' }), 'text/plain': new Blob([link], { type: 'text/plain' }) })]);
      return true;
    } catch { return false; }
  };
  const inhoud = pak.inhoud.map((k) => ({ scores: 'energiescores', notities: 'notities', medicatie: 'medicatie indien nodig', schema: 'dosiswijzigingen', alcohol: 'alcohol', werk: 'werkuren', slaap: 'slaap' })[k]).join(', ');
  const deelTekst = link.split('#deel=')[1];
  let kort = null, kortFout = '';
  if (code) {
    st.textContent = 'Korte link wordt gemaakt…';
    try { kort = await verkortLink(link); }
    catch (e) { kortFout = e.message === 'te lang' ? 'Je gegevens zijn te uitgebreid voor een korte link (vaak door de notities). Deel zonder notities, of gebruik de bijlage.' : 'De korte link kon niet gemaakt worden (is.gd niet bereikbaar). De mail bevat daarom de volledige link; je kunt ook de bijlage gebruiken.'; }
  }
  const tekstKort = `Beste,\n\nVia deze link kan je het energiedagboek van ${naam} bekijken: gegevens van ${pak.van} tot ${pak.tot} (${inhoud}).\n\n${kort}\n\nJe hebt ook een paswoord nodig. Dat krijg je apart van mij.\n\nDe gegevens zijn versleuteld en openen in je browser in een leesmodus. Je kunt er zelf statistieken, grafieken en PDF-rapporten mee maken.\n\nMet vriendelijke groeten,\n${pak.naam || ''}`;
  const tekst = kort ? tekstKort : `Beste,\n\nVia de link hieronder kan je het energiedagboek van ${naam} bekijken: gegevens van ${pak.van} tot ${pak.tot} (${inhoud}).\n\n${link}\n\n${code ? 'Je hebt ook een paswoord nodig. Dat krijg je apart van mij.\n\n' : ''}Lukt het niet om op de link te klikken?\n1. Open ${APP_URL} in je browser (op computer, tablet of gsm).\n2. Tik of klik op "Gedeeld dagboek openen" (of ga naar Meer > Gedeeld dagboek bekijken).\n3. Kopieer de volledige link hierboven (de hele tekst, ook alles na #deel=) en plak die in het vak "Plak hier de link uit de mail".\n\nDe gegevens zitten ${code ? 'versleuteld ' : ''}in de link zelf en openen in een leesmodus. Je kunt er zelf statistieken, grafieken en PDF-rapporten mee maken. Er wordt niets op een server opgeslagen.\n\nMet vriendelijke groeten,\n${pak.naam || ''}`;
  // dezelfde (versleutelde) gegevens als bijlage: betrouwbaarder dan een lange link in sommige mailprogramma's
  const bijlageNaam = `energiedagboek-gedeeld${pak.naam ? '-' + pak.naam.replace(/[^\w-]+/g, '_') : ''}-${pak.tot}.json`;
  const bijlage = new File([JSON.stringify({ soort: 'deel-v', versie: 2, gemaakt: pak.gemaakt, naam: pak.naam, d: deelTekst })], bijlageNaam, { type: 'application/json' });
  const lang = link.length > 8000;
  res.innerHTML = `
    ${kort ? `<div class="kortvak">Korte link<b>${escapeHtml(kort)}</b></div>` : ''}
    ${kortFout ? `<p class="klein" style="color:var(--rood)">${escapeHtml(kortFout)}</p>` : ''}
    ${code ? `<div class="codevak">Paswoord voor de ontvanger<b>${code}</b><span class="klein">Geef het apart door (sms of telefoon), niet in dezelfde mail.</span></div>` : '<p class="klein">Zonder paswoord maakt de app geen korte link. Vink "Beveilig met paswoord" aan voor een korte link.</p>'}
    ${lang ? `<p class="klein" style="color:var(--rood)">De link is lang (${link.length.toLocaleString('nl-BE')} tekens), vooral door de notities. Sommige mailprogramma's knippen lange links af. Lukt het openen niet, deel dan zonder notities of gebruik "Als bestand delen".</p>` : ''}
    <div class="deelkeuze">
      <div class="deelkeuze-titel">Manier 1 · Mail met ${kort ? 'korte ' : ''}link</div>
      ${mail ? `<a class="knop primair-link" id="deel-mailknop" href="mailto:${encodeURIComponent(mail)}?subject=${encodeURIComponent(titel)}&body=${encodeURIComponent(tekst)}">✉️ Open mail aan ${escapeHtml(mail)}</a>` : '<p class="klein">Vul hierboven een e-mailadres in en tik opnieuw op <b>Klaarmaken om te delen</b>, of kopieer de link en plak hem zelf in een bericht.</p>'}
      <p class="klein">${kort ? 'De mail bevat alleen de korte link. Je ontvanger klikt erop en geeft het paswoord in.' : 'De mail bevat de volledige link én uitleg voor als klikken niet lukt: je ontvanger kan de link dan in de app plakken.'}</p>
    </div>
    <div class="deelkeuze">
      <div class="deelkeuze-titel">Manier 2 · Als bijlage (het betrouwbaarst)</div>
      <button type="button" id="deel-bijlage">📎 Delen als ${code ? 'versleutelde ' : ''}bijlage</button>
      <p class="klein">Je kiest Mail en vult het adres in. Je ontvanger opent de app, kiest <b>Gedeeld dagboek openen</b> en opent de bijlage${code ? ' met het paswoord' : ''}.</p>
    </div>
    <div class="knoppen">${kort ? '<button type="button" id="deel-kopieerkort">Kopieer korte link</button>' : ''}<button type="button" id="deel-kopieer">Kopieer ${kort ? 'volledige link' : 'link'}</button>${code ? '<button type="button" id="deel-kopieercode">Kopieer paswoord</button>' : ''}</div>
    <details class="vb-extra" ${kort ? 'hidden' : ''}><summary>Liever een klikbare titel in plaats van de lange link?</summary>
      <p class="klein">Tik op de knop en plak de titel in je mail over de lange link. Let op: sommige mailprogramma's (vooral in de zorg) verwijderen zo'n verborgen link, waardoor je ontvanger alleen tekst ziet. Laat de volledige link en de uitleg daarom altijd in de mail staan.</p>
      <button type="button" id="deel-kopieertitel">Kopieer link “${escapeHtml(titel)}”</button>
    </details>`;
  document.getElementById('deel-kopieertitel').addEventListener('click', async () => { st.textContent = (await kopieerMetTitel()) ? `Link "${titel}" gekopieerd ✓. Plak hem in je mail.` : 'Kopiëren met titel lukte niet; gebruik "Kopieer volledige link".'; });
  document.getElementById('deel-bijlage').addEventListener('click', async () => {
    try {
      if (navigator.canShare && navigator.canShare({ files: [bijlage] })) await navigator.share({ files: [bijlage], title: titel, text: `${titel}: open de app (${APP_URL}), kies "Gedeeld dagboek openen" en open deze bijlage.${code ? ' Het paswoord krijg je apart.' : ''}` });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(bijlage); a.download = bijlageNaam; document.body.appendChild(a); a.click(); a.remove(); }
      st.textContent = 'Bijlage klaar ✓';
    } catch (e) { if (e.name !== 'AbortError') st.textContent = 'Delen mislukt: ' + e.message; }
  });
  window.__laatsteBijlage = bijlage; // voor testen
  document.getElementById('deel-kopieer').addEventListener('click', async () => { try { await navigator.clipboard.writeText(link); st.textContent = 'Link gekopieerd ✓'; } catch { st.textContent = 'Kopiëren lukte niet.'; } });
  if (code) document.getElementById('deel-kopieercode').addEventListener('click', async () => { try { await navigator.clipboard.writeText(code); st.textContent = 'Paswoord gekopieerd ✓'; } catch { st.textContent = 'Kopiëren lukte niet.'; } });
  if (kort) document.getElementById('deel-kopieerkort').addEventListener('click', async () => { try { await navigator.clipboard.writeText(kort); st.textContent = 'Korte link gekopieerd ✓'; } catch { st.textContent = 'Kopiëren lukte niet.'; } });
  window.__laatsteKorteLink = kort; // voor testen
  st.textContent = `Klaar ✓ (${Object.keys(pak.data.dagen).length} dagen). Kies hieronder hoe je deelt.`;
  window.__laatsteDeelLink = link; // voor testen
}

// Bij het openen van de app via een deellink.
// Een eigen codescherm in de pagina (geen prompt/alert): sommige mail-apps en
// ingebouwde browsers tonen geen prompt, waardoor de ontvanger anders het lege
// invulscherm zag. Zolang de code niet klopt, blijft de app afgedekt.
const DEEL_WACHT_SLEUTEL = 'energiedagboek.deelwacht';
function deelScherm(html) {
  let el = document.getElementById('codescherm');
  if (!el) { el = document.createElement('div'); el.id = 'codescherm'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
  el.innerHTML = `<div class="codekaart"><h2>Gedeeld energiedagboek</h2>${html}</div>`;
  document.body.classList.add('codeslot');
  return el;
}
function sluitDeelScherm() {
  const el = document.getElementById('codescherm'); if (el) el.remove();
  document.body.classList.remove('codeslot');
}
function deelFout(tekst) {
  try { sessionStorage.removeItem(DEEL_WACHT_SLEUTEL); } catch {}
  const el = deelScherm(`<p>${escapeHtml(tekst)}</p><div class="knoppen"><button type="button" class="primair" id="codesluit">Sluiten</button></div>`);
  el.querySelector('#codesluit').addEventListener('click', sluitDeelScherm);
}
function vraagDeelCode(poging) {
  return new Promise((klaar) => {
    const el = deelScherm(`
      <p>Deze gegevens zijn beveiligd. Geef het paswoord dat je apart kreeg (bv. W5TJP-YFPKA).</p>
      <form id="codeform" autocomplete="off">
        <input id="codeinvoer" type="text" inputmode="text" autocapitalize="characters" spellcheck="false" placeholder="Paswoord" aria-label="Paswoord">
        <p class="codefout" id="codefout" ${poging ? '' : 'hidden'}>Dat paswoord klopt niet. Probeer opnieuw (hoofdletters en het streepje maken niet uit).</p>
        <div class="knoppen"><button type="submit" class="primair" id="codeok">Openen</button><button type="button" id="codestop">Annuleren</button></div>
      </form>`);
    const inv = el.querySelector('#codeinvoer');
    setTimeout(() => inv.focus(), 50);
    el.querySelector('#codeform').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const c = inv.value.trim();
      if (!c) { inv.focus(); return; }
      el.querySelector('#codeok').disabled = true;
      el.querySelector('#codeok').textContent = 'Even geduld…';
      klaar(c);
    });
    el.querySelector('#codestop').addEventListener('click', () => klaar(null));
  });
}
async function verwerkDeelLink() {
  let deel = null;
  if (location.hash.startsWith('#deel=')) {
    deel = location.hash.slice(6);
    try { sessionStorage.setItem(DEEL_WACHT_SLEUTEL, deel); } catch {}
    history.replaceState(null, '', location.pathname + location.search); // gegevens niet in de adresbalk laten staan
  } else {
    try { deel = sessionStorage.getItem(DEEL_WACHT_SLEUTEL); } catch {} // bv. na herladen terwijl de code gevraagd werd
  }
  if (!deel) return;
  await openGedeeldeGegevens(deel, 'link');
}
// Geplakte tekst: de volledige link (ook als het mailprogramma hem in stukken brak), of enkel het deel na #deel=
async function openGeplakteLink(tekst) {
  const t = String(tekst).replace(/\s+/g, '');
  const m = t.match(/#deel=([A-Za-z0-9_-]+)/) || t.match(/^([A-Za-z0-9_-]{40,})$/);
  if (!m) { deelFout('Dit lijkt geen volledige link uit de mail. Kopieer de hele link, ook alles na "#deel=", en plak hem opnieuw.'); return; }
  await openGedeeldeGegevens(m[1], 'plakken');
}
// Gemeenschappelijk voor link, geplakte link en (versleutelde) bijlage
async function openGedeeldeGegevens(deel, bron) {
  deelScherm('<p>Gedeelde gegevens worden geopend…</p>');
  if (!window.DecompressionStream || !crypto.subtle) { deelFout('Deze browser kan de gedeelde gegevens niet openen. Open de app in een recente versie van Safari, Chrome, Edge of Firefox (niet in de ingebouwde browser van een mail-app).'); return; }
  try {
    const pak = await linkdeelNaarPak(deel, vraagDeelCode);
    if (!pak) { // geannuleerd: niets tonen, niets openen
      deelFout(bron === 'link' ? 'Het gedeelde dagboek is niet geopend. Klik opnieuw op de link om het paswoord in te geven.' : 'Het gedeelde dagboek is niet geopend.');
      return;
    }
    if (pak.soort !== 'deel') throw new Error('Geen gedeeld dagboek');
    try { sessionStorage.removeItem(DEEL_WACHT_SLEUTEL); } catch {}
    sluitDeelScherm();
    bewaarGedeeld(pak, true);
  } catch (e) {
    deelFout('Het gedeelde dagboek kon niet geopend worden (' + e.message + '). Misschien is de link onvolledig gekopieerd. Plak de volledige link of open de bijlage.');
  }
}

function gedeeldLijst() {
  try { return JSON.parse(localStorage.getItem(GEDEELD_SLEUTEL) || '[]'); } catch { return []; }
}
function bewaarGedeeld(pak, openen) {
  if (!pak.data || typeof pak.data.dagen !== 'object') { alert('Dit deelbestand is onvolledig.'); return; }
  const lijst = gedeeldLijst();
  const id = (pak.naam || 'dagboek') + '|' + pak.gemaakt;
  const item = { id, naam: pak.naam || '', gemaakt: pak.gemaakt, van: pak.van, tot: pak.tot, inhoud: pak.inhoud || [], data: pak.data };
  const i = lijst.findIndex((x) => x.id === id);
  if (i >= 0) lijst[i] = item; else lijst.push(item);
  try { localStorage.setItem(GEDEELD_SLEUTEL, JSON.stringify(lijst)); }
  catch (e) { alert('Bewaren mislukt (opslag vol?): ' + e.message + '. Verwijder oudere gedeelde dagboeken en probeer opnieuw.'); return; }
  if (openen) openLees(id); else tekenGedeeldKaart();
}

function tekenGedeeldKaart() {
  const el = document.getElementById('gedeeldkaart');
  const lijst = gedeeldLijst().sort((a, b) => (a.gemaakt < b.gemaakt ? 1 : -1));
  const inhoudTekst = (x) => x.inhoud.map((k) => ({ scores: 'scores', notities: 'notities', medicatie: 'medicatie', schema: 'dosiswijzigingen', alcohol: 'alcohol', werk: 'werkuren', slaap: 'slaap' })[k] || k).join(', ');
  el.innerHTML = `
    <h2>Gedeeld dagboek bekijken</h2>
    <p class="klein" style="margin-top:0">Voor behandelaars: open een deelbestand dat je van een patiënt kreeg. Het opent in een leesmodus en blijft hier bewaard, zodat je het later opnieuw kunt bekijken. ${lijst.length ? '' : 'Er zijn nog geen gedeelde dagboeken op dit toestel.'}</p>
    ${lijst.length ? `<ul class="gedeeldlijst">${lijst.map((x) => `
      <li><div><b>${escapeHtml(x.naam || 'Zonder naam')}</b>${leesmodus && leesmodus.id === x.id ? ' <span class="afl">open</span>' : ''}
        <div class="verschil">gedeeld op ${new Date(x.gemaakt).toLocaleDateString('nl-BE')} · ${datumKort(x.van)} ${x.van.slice(0, 4)} – ${datumKort(x.tot)} ${x.tot.slice(0, 4)} · ${escapeHtml(inhoudTekst(x))}</div></div>
        <div class="acties"><button type="button" data-open="${escapeHtml(x.id)}">Openen</button><button type="button" class="wegknop-g" data-weg-g="${escapeHtml(x.id)}" aria-label="Verwijderen">✕</button></div></li>`).join('')}</ul>` : ''}
    <label class="veld">Plak hier de link uit de mail<textarea id="plaklink" rows="3" placeholder="https://christofvdp.github.io/App-energiemonitoring/#deel=…"></textarea></label>
    <div class="knoppen"><button type="button" class="primair" id="plaklink-open">Link openen</button><label class="knop">Bijlage of bestand openen<input type="file" id="importdeel" accept=".json,application/json" hidden></label></div>`;
  document.getElementById('plaklink-open').addEventListener('click', () => openGeplakteLink(document.getElementById('plaklink').value));
  el.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openLees(b.dataset.open)));
  el.querySelectorAll('[data-weg-g]').forEach((b) => b.addEventListener('click', () => {
    if (!confirm('Dit gedeelde dagboek van dit toestel verwijderen?')) return;
    if (leesmodus && leesmodus.id === b.dataset.wegG) sluitLees();
    localStorage.setItem(GEDEELD_SLEUTEL, JSON.stringify(gedeeldLijst().filter((x) => x.id !== b.dataset.wegG)));
    tekenGedeeldKaart();
  }));
  document.getElementById('importdeel').addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d && d.soort === 'deel-v') { await openGedeeldeGegevens(d.d); return; }
      if (!d || d.soort !== 'deel') { alert('Dit is geen deelbestand. Een eigen backup zet je terug via "Backup terugzetten".'); return; }
      bewaarGedeeld(d, true);
    } catch (e) { alert('Openen mislukt: ' + e.message); }
  });
}

function openLees(id) {
  const item = gedeeldLijst().find((x) => x.id === id);
  if (!item) return;
  slaNotitieNuOp();
  leesmodus = item;
  data = item.data;
  if (!data.instellingen) data.instellingen = { middelen: [], redenen: [] };
  try { localStorage.setItem(ACTIEF_SLEUTEL, id); } catch {}
  document.body.classList.add('lees');
  const tk = document.getElementById('tellerkaart'); if (tk) tk.hidden = true;
  const balk = document.getElementById('leesbalk');
  balk.hidden = false;
  balk.innerHTML = `<span>👁 Leesmodus: <b>${escapeHtml(item.naam || 'gedeeld dagboek')}</b>, gegevens tot ${datumKort(item.tot)} ${item.tot.slice(0, 4)}</span><button type="button" id="leessluit">Sluiten</button>`;
  document.getElementById('leessluit').addEventListener('click', sluitLees);
  gekozenDatum = item.tot < vandaag() ? item.tot : vandaag();
  periode = { id: 'alles', van: item.van, tot: item.tot };
  toonView('stats');
}

function sluitLees() {
  leesmodus = null;
  data = eigenData;
  try { localStorage.removeItem(ACTIEF_SLEUTEL); } catch {}
  document.body.classList.remove('lees');
  document.getElementById('leesbalk').hidden = true;
  gekozenDatum = vandaag();
  periode = { id: '30', van: plusDagen(vandaag(), -29), tot: vandaag() };
  toonView('dag');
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
  if (!document.hidden) vierMijlpaal(); // telkens als de app (opnieuw) geopend wordt
});

// Achtergrond (standaard aan); instelling hoort bij het eigen dagboek, ook in de leesmodus
function zetAchtergrond() {
  const inst = eigenData.instellingen || (eigenData.instellingen = { middelen: [], redenen: [] });
  const aan = inst.achtergrond !== false;
  document.body.classList.toggle('bg-blad', aan);
  const c = document.getElementById('bg-blad'); if (c) c.checked = aan;
}
document.getElementById('bg-blad').addEventListener('change', (e) => { eigenData.instellingen.achtergrond = e.target.checked; bewaarEigen(); zetAchtergrond(); });
zetAchtergrond();

tekenDag();
setTimeout(vierMijlpaal, 400);
try { const actief = localStorage.getItem(ACTIEF_SLEUTEL); if (actief) openLees(actief); } catch {}
verwerkDeelLink();
window.addEventListener('hashchange', verwerkDeelLink);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch((e) => console.warn('Service worker niet geregistreerd', e));
}
