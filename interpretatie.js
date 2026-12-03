/*! Energiedagboek - Copyright (c) 2026 Christof Van de Putte. Alle rechten voorbehouden.
    Kopiëren, wijzigen, verspreiden of commercieel gebruik zonder schriftelijke
    toestemming is verboden. Zie LICENSE. */
/* Statistische onderbouwing en automatische conclusies met valkuilen.
   Gebruikt helpers uit app.js (gem, sd, fmt, escapeHtml); wordt pas aangeroepen
   nadat alle scripts geladen zijn. */
'use strict';

/* ---------- rekenwerk ---------- */
const Stat = {
  // standaardnormale verdelingsfunctie
  phi(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; },
  // 95%-betrouwbaarheidsinterval van r via Fisher-z
  ciR(r, n) {
    if (r == null || n < 5) return null;
    const z = Math.atanh(Math.max(-0.999999, Math.min(0.999999, r))), se = 1 / Math.sqrt(n - 3);
    return [Math.tanh(z - 1.96 * se), Math.tanh(z + 1.96 * se)];
  },
  // partiële correlatie van x en y, gecorrigeerd voor een derde reeks (bv. de tijd)
  partieel(rxy, rxz, ryz) {
    const noemer = Math.sqrt((1 - rxz * rxz) * (1 - ryz * ryz));
    return noemer > 1e-9 ? (rxy - rxz * ryz) / noemer : null;
  },
  // twee groepen vergelijken: verschil, Cohen's d, 95%-BI van het verschil en p (Welch, normale benadering)
  vergelijk(a, b) {
    const n1 = a.length, n2 = b.length;
    if (n1 < 2 || n2 < 2) return { n1, n2, verschil: n1 && n2 ? gem(a) - gem(b) : null };
    const m1 = gem(a), m2 = gem(b), s1 = sd(a), s2 = sd(b);
    const se = Math.sqrt((s1 * s1) / n1 + (s2 * s2) / n2);
    const sp = Math.sqrt(((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / (n1 + n2 - 2));
    const verschil = m1 - m2;
    const p = se > 0 ? 2 * (1 - Stat.phi(Math.abs(verschil / se))) : null;
    return { n1, n2, m1, m2, verschil, d: sp > 0 ? verschil / sp : null, ci: se > 0 ? [verschil - 1.96 * se, verschil + 1.96 * se] : null, p };
  },
  // lineaire trend van een reeks over de tijd (index = dag)
  trend(waarden) {
    const x = [], y = [];
    waarden.forEach((v, i) => { if (v != null) { x.push(i); y.push(v); } });
    if (x.length < 10) return null;
    const mx = gem(x), my = gem(y);
    let sxy = 0, sxx = 0, syy = 0;
    x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; });
    const helling = sxy / sxx, r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
    const n = x.length, z = Math.atanh(Math.max(-0.999999, Math.min(0.999999, r))) * Math.sqrt(n - 3);
    return { helling, r, n, p: 2 * (1 - Stat.phi(Math.abs(z))) };
  },
  // autocorrelatie met vertraging 1 (hoe sterk een dag op de vorige lijkt)
  autocor(waarden) {
    const x = [], y = [];
    for (let i = 1; i < waarden.length; i++) if (waarden[i] != null && waarden[i - 1] != null) { x.push(waarden[i - 1]); y.push(waarden[i]); }
    return x.length >= 10 ? pearson(x, y) : null;
  },
};

// 'p < 0,001' of 'p = 0,034' zonder dubbele tekens
const pIs = (p) => (p == null ? '= –' : p < 0.001 ? '< 0,001' : '= ' + fmt(p, 3));
const fmtPct = (v) => (v == null ? '–' : fmt(v * 100, 0) + '%');
const fmtCI = (ci, d = 2) => (ci ? `[${fmt(ci[0], d)} ; ${fmt(ci[1], d)}]` : '–');
const effectGrootte = (d) => (d == null ? '' : Math.abs(d) < 0.2 ? 'verwaarloosbaar' : Math.abs(d) < 0.5 ? 'klein' : Math.abs(d) < 0.8 ? 'middelgroot' : 'groot');
const rSterkte = (r) => (Math.abs(r) < 0.1 ? 'geen noemenswaardig' : Math.abs(r) < 0.3 ? 'een zwak' : Math.abs(r) < 0.5 ? 'een matig' : 'een sterk');

/* ---------- bibliotheek met valkuilen ---------- */
const VALKUILEN = {
  causaliteit: ['Samenhang is geen oorzaak', 'Een verband toont dat twee dingen samen voorkomen, niet dat het ene het andere veroorzaakt. Alleen een experiment (bv. bewust iets veranderen en de rest gelijk houden) kan daar meer over zeggen.'],
  omgekeerd: ['Omgekeerde richting', 'Wat op dezelfde dag samen voorkomt, kan in beide richtingen werken. Bijvoorbeeld: werk je minder omdat je moe bent, of ben je moe omdat je (niet) werkt?'],
  indicatie: ['Verstoring door de reden van inname', 'Medicatie "indien nodig" neem je net op moeilijke dagen. Lagere energie op die dagen kan dus de reden van inname zijn, en niet het gevolg ervan.'],
  derde: ['Een derde factor', 'Een ongemeten factor (bv. stress, ziekte, seizoen, een drukke periode) kan beide variabelen tegelijk beïnvloeden en zo een verband doen lijken dat er niet rechtstreeks is.'],
  trend: ['Gemeenschappelijke trend in de tijd', 'Als twee variabelen allebei geleidelijk stijgen of dalen over de maanden, lijken ze samen te hangen, ook zonder rechtstreeks verband. Kijk naar de waarde "na correctie voor de tijd".'],
  meervoudig: ['Toeval bij veel vergelijkingen', 'Hoe meer paren of groepen je bekijkt, hoe vaker er door puur toeval iets "significant" lijkt (bij p < 0,05 gemiddeld 1 op 20).'],
  autocorrelatie: ['Opeenvolgende dagen lijken op elkaar', 'Dagen zijn niet onafhankelijk: een goede week bestaat uit meerdere goede dagen. Daardoor zijn p-waarden en betrouwbaarheidsintervallen hier waarschijnlijk te optimistisch.'],
  kleinN: ['Weinig gegevens', 'Met weinig dagen is het resultaat onzeker: het betrouwbaarheidsinterval is breed en één uitzonderlijke dag kan het beeld bepalen.'],
  zelfrapportage: ['Zelf ingevulde scores', 'Energie- en slaapscores zijn subjectief. Stemming, verwachtingen of wat je die dag dacht dat het effect zou zijn, kunnen de score kleuren.'],
  bereik: ['Weinig variatie', 'Een variabele die bijna altijd dezelfde waarde heeft (bv. een dosis die maanden gelijk blijft), kan nauwelijks een verband tonen, ook als er een effect is.'],
  regressie: ['Regressie naar het gemiddelde', 'Veranderingen gebeuren vaak op een uitzonderlijk moment (bv. als het slecht gaat). Daarna keert alles vanzelf wat terug naar het gemiddelde, wat ten onrechte als effect kan lijken.'],
  verwachting: ['Verwachtingseffect', 'Wie weet dat er iets verandert (bv. een dosis), verwacht een effect en kan zich daardoor anders voelen of anders scoren (placebo/nocebo).'],
  ontbrekend: ['Ontbrekende dagen', 'Dagen die je niet invulde, zijn mogelijk niet willekeurig (bv. net de zware dagen). Dat kan het beeld vertekenen.'],
  lineair: ['Niet-lineaire verbanden', 'Pearson meet alleen rechtlijnige verbanden. Een verband dat bv. alleen bij extreme waarden optreedt, wordt onderschat; vergelijk met Spearman.'],
  woorden: ['Schrijfgedrag', 'Op moeilijke dagen schrijf je misschien anders of meer. Een woord dat samengaat met lage energie kan een beschrijving van die dag zijn, geen oorzaak.'],
};

/* ---------- weergave van een conclusie ---------- */
let interpretatieOpen = false; // interpretaties standaard dichtgeklapt achter een knop
function conclusieHTML({ titel = 'Conclusie', kern, punten = [], valkuilen = [] }) {
  const uniek = [...new Set(valkuilen)].filter((k) => VALKUILEN[k]);
  const onderwerp = titel.replace(/^Conclusie(:| over)?\s*/i, '');
  return `<details class="conclusie"${interpretatieOpen ? ' open' : ''}>
    <summary class="conclusie-knop">🔎 Interpretatie${onderwerp ? ': ' + escapeHtml(onderwerp) : ''}</summary>
    <div class="conclusie-kop">${escapeHtml(titel)}</div>
    <p class="conclusie-kern">${kern}</p>
    ${punten.length ? `<ul class="conclusie-punten">${punten.map((p) => `<li>${p}</li>`).join('')}</ul>` : ''}
    ${uniek.length ? `<details class="conclusie-valkuilen" open><summary>⚠ Valkuilen bij de interpretatie</summary><ul>${uniek.map((k) => `<li><b>${VALKUILEN[k][0]}.</b> ${VALKUILEN[k][1]}</li>`).join('')}</ul></details>` : ''}
  </details>`;
}

// Conclusie bij een vergelijking van twee groepen dagen (bv. met/zonder alcohol)
function conclusieVergelijking({ titel = 'Conclusie', wat, labelA, labelB, a, b, valkuilen = [], eenheid = 'punten op 24' }) {
  const v = Stat.vergelijk(a, b);
  const vk = ['causaliteit', 'autocorrelatie', 'zelfrapportage', ...valkuilen];
  if (v.n1 < 3 || v.n2 < 3) {
    return conclusieHTML({ titel, kern: `Nog te weinig dagen om ${wat} te vergelijken (${v.n1} dagen ${escapeHtml(labelA)}, ${v.n2} dagen ${escapeHtml(labelB)}). Vanaf een tiental dagen per groep wordt een vergelijking zinvol.`, valkuilen: ['kleinN'] });
  }
  const richting = v.verschil > 0 ? 'hoger' : 'lager';
  const sig = v.p != null && v.p < 0.05;
  const kern = Math.abs(v.d ?? 0) < 0.2
    ? `Er is geen noemenswaardig verschil in ${wat} tussen dagen ${escapeHtml(labelA)} en dagen ${escapeHtml(labelB)} (verschil ${fmt(v.verschil, 1)} ${eenheid}).`
    : `${wat.charAt(0).toUpperCase() + wat.slice(1)} is op dagen ${escapeHtml(labelA)} gemiddeld <b>${fmt(Math.abs(v.verschil), 1)} ${eenheid} ${richting}</b> dan op dagen ${escapeHtml(labelB)} (${fmt(v.m1, 1)} tegenover ${fmt(v.m2, 1)}). Dat is een <b>${effectGrootte(v.d)}</b> verschil${sig ? ', en het is statistisch significant' : ', maar het is statistisch niet overtuigend: toeval kan het verklaren'}.`;
  const punten = [
    `Gegevens: ${v.n1} dagen ${escapeHtml(labelA)}, ${v.n2} dagen ${escapeHtml(labelB)}.`,
    `Verschil ${fmt(v.verschil, 1)} met 95%-betrouwbaarheidsinterval ${fmtCI(v.ci, 1)}${v.ci && v.ci[0] < 0 && v.ci[1] > 0 ? ' (het interval bevat 0: geen verschil is ook goed mogelijk)' : ''}; effectgrootte d = ${fmt(v.d, 2)}; p ${pIs(v.p)}.`,
  ];
  if (v.n1 < 10 || v.n2 < 10) vk.push('kleinN');
  return conclusieHTML({ titel, kern, punten, valkuilen: vk });
}

// Conclusie bij één correlatie
function conclusieCorrelatie({ titel = 'Conclusie', r, n, p, ci, rTijd, rAndere, methode, aLabel, bLabel, vertraagd, valkuilen = [] }) {
  if (r == null) return conclusieHTML({ titel, kern: 'Nog te weinig dagen om een verband te berekenen.', valkuilen: ['kleinN'] });
  const vk = ['causaliteit', 'autocorrelatie', ...valkuilen];
  const punten = [`r = ${fmt(r, 2)}, 95%-betrouwbaarheidsinterval ${fmtCI(ci)}, n = ${n} dagen, p ${pIs(p)} (${methode === 'spearman' ? 'Spearman' : 'Pearson'}).`];
  if (rTijd != null) {
    punten.push(`Na correctie voor de trend in de tijd: r = ${fmt(rTijd, 2)}${Math.abs(rTijd) < Math.abs(r) - 0.1 ? ' – het verband wordt duidelijk zwakker, dus een deel ervan komt door een gemeenschappelijke trend' : ' – het verband blijft ongeveer even sterk'}.`);
    if (Math.abs(rTijd) < Math.abs(r) - 0.1) vk.push('trend');
  }
  if (rAndere != null && Math.abs(rAndere - r) >= 0.15) {
    punten.push(`${methode === 'spearman' ? 'Pearson' : 'Spearman'} geeft r = ${fmt(rAndere, 2)}: het verschil wijst op uitschieters of een niet-rechtlijnig verband.`);
    vk.push('lineair');
  }
  punten.push(vertraagd
    ? 'De tijdsvolgorde klopt voor een effect van de vorige dag op deze dag, maar dat bewijst nog geen oorzaak.'
    : 'Beide variabelen zijn van dezelfde dag: de richting van een eventueel effect is onbekend.');
  if (!vertraagd) vk.push('omgekeerd');
  if (n < 30) vk.push('kleinN');
  const sig = p != null && p < 0.05;
  const kern = `${escapeHtml(aLabel)} en ${escapeHtml(bLabel)} vertonen <b>${rSterkte(r)} ${r >= 0 ? 'positief' : 'negatief'} verband</b>${Math.abs(r) >= 0.1 ? ` (${r >= 0 ? 'hoe hoger het ene, hoe hoger gemiddeld het andere' : 'hoe hoger het ene, hoe lager gemiddeld het andere'})` : ''}. ${sig ? 'Toeval alleen verklaart dit waarschijnlijk niet' : 'Dit kan goed door toeval verklaard worden'}${Math.abs(r) < 0.3 && sig ? ', maar het verband is zwak: op individuele dagen voorspelt het weinig' : ''}.`;
  return conclusieHTML({ titel, kern, punten, valkuilen: vk });
}
