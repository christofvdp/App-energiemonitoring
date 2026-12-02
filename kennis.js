/*! Energiedagboek - Copyright (c) 2026 Christof Van de Putte. Alle rechten voorbehouden.
    Kopiëren, wijzigen, verspreiden of commercieel gebruik zonder schriftelijke
    toestemming is verboden. Zie LICENSE. */
/* Farmacologische achtergrondkennis met bronnen.
   Elk punt is ofwel rechtstreeks uit de vermelde bron ('bron'), ofwel een
   afleiding uit die bronnen ('afleiding'), wat in de app ook zo getoond wordt.
   Validatie (2 december 2026): elke 'bron'-bewering is met Scite check_claim
   getoetst, beperkt tot de vermelde bronnen. 'citaten' bevat de letterlijke
   zinnen die de bewering staven ('scite' = gevonden door Scite, 'pubmed' =
   letterlijk in de PubMed-samenvatting). Geen bron is ingetrokken. */
'use strict';

const KENNIS = {
  validatie: { datum: '2026-12-02', methode: 'Elke bewering is met Scite (check_claim) getoetst aan de vermelde bron(nen). Twee beweringen die Scite niet terugvond, zijn letterlijk nagekeken in de PubMed-samenvatting. Alle bronnen zijn met Scite (verify_papers) gecontroleerd op bestaan en intrekkingen: geen enkele is ingetrokken.' },
  disclaimer: 'Deze informatie is een samenvatting van wetenschappelijke literatuur om je gegevens beter te kunnen interpreteren. Het is geen medisch advies. Bespreek elke wijziging in je medicatie of afbouwschema met je arts of apotheker.',

  bronnen: {
    brunner2025: { apa: 'Brunner, E., Chen, C.-Y. A., Klein, T., et al. (2025). Joint clinical practice guideline on benzodiazepine tapering: Considerations when risks outweigh benefits. Journal of General Internal Medicine, 40(12), 2814–2859.', doi: '10.1007/s11606-025-09499-2' },
    horowitz2026: { apa: 'Horowitz, M. A., et al. (2026). Pharmacological principles for safe benzodiazepine and Z-drug dose reduction. Psychological Medicine.', doi: '10.1017/s0033291726104887' },
    addiction1994: { apa: 'The benzodiazepine withdrawal syndrome. (1994). Addiction.', doi: '10.1111/j.1360-0443.1994.tb03743.x' },
    huff2023: { apa: 'Huff, C., Finlayson, A. J. R., Foster, D. E., & Martin, P. R. (2023). Enduring neurological sequelae of benzodiazepine use: An Internet survey. Therapeutic Advances in Psychopharmacology, 13, 20451253221145561.', doi: '10.1177/20451253221145561' },
    shade2025: { apa: 'Shade, K. N., Ritvo, A. D., Silvernail, B., et al. (2025). Long-term neurological consequences following benzodiazepine exposure: A scoping review. PLoS ONE, 20(8), e0330277.', doi: '10.1371/journal.pone.0330277' },
    ashton2005: { apa: 'Ashton, H. (2005). The diagnosis and management of benzodiazepine dependence. Current Opinion in Psychiatry, 18(3), 249–255.', doi: '10.1097/01.yco.0000165594.60434.84' },
    lebin2026: { apa: 'Lebin, J. A., Goldberg, E. M., Hawk, K. F., Burnham, E. L., & Hoppe, J. A. (2026). Reply: Comparative dose-response of diazepam, lorazepam, and phenobarbital for alcohol withdrawal in the emergency department. Annals of Pharmacotherapy, 60(5), 526–527.', doi: '10.1177/10600280251390918' },
    roehrs2012: { apa: 'Roehrs, T., & Roth, T. (2012). Insomnia pharmacotherapy. Neurotherapeutics, 9(4), 728–738.', doi: '10.1007/s13311-012-0148-3' },
    fagiolini2012: { apa: 'Fagiolini, A., Comandini, A., Catena Dell\'Osso, M., & Kasper, S. (2012). Rediscovering trazodone for the treatment of major depressive disorder. CNS Drugs, 26(12), 1033–1049.', doi: '10.1007/s40263-012-0010-5' },
    cuomo2026: { apa: 'Cuomo, A., Pompili, M., Vita, A., Spina, E., Caraci, F., & Fagiolini, A. (2026). A narrative review on trazodone as a multimodal and multifunctional antidepressant. Annals of General Psychiatry, 25(1).', doi: '10.1186/s12991-026-00643-8' },
    ebrahim2013: { apa: 'Ebrahim, I. O., Shapiro, C. M., Williams, A. J., & Fenwick, P. B. (2013). Alcohol and sleep I: Effects on normal sleep. Alcoholism: Clinical and Experimental Research, 37(4), 539–549.', doi: '10.1111/acer.12006' },
  },

  stoffen: [
    {
      id: 'benzo',
      naam: 'Benzodiazepines algemeen (diazepam, lorazepam)',
      aliassen: ['diazepam', 'valium', 'lorazepam', 'temesta', 'ativan', 'benzodiazepine'],
      punten: [
        { soort: 'bron', bronnen: ['roehrs2012'], tekst: 'Bijwerkingen hangen vooral samen met de rechtstreeks sederende (verdovende) werking, met doses hoger dan klinisch gebruikelijk, of met de combinatie met alcohol of andere sederende middelen.', citaten: [{ doi: "10.1007/s13311-012-0148-3", via: "scite", tekst: "Their side effects are either associated with the direct sedating effects of the drugs, doses greater than clinical doses, or a combination with alcohol or other sedating drugs." }] },
        { soort: 'bron', bronnen: ['addiction1994'], tekst: 'Na het verlagen of stoppen kan kortdurende "rebound"-angst en slapeloosheid optreden, binnen 1 à 4 dagen afhankelijk van de halfwaardetijd van het middel. Een volledig ontwenningssyndroom duurt in oudere studies meestal 10 à 14 dagen. Typische klachten: slaapproblemen, prikkelbaarheid, spanning en angst, concentratieproblemen, hoofdpijn, spierpijn en -stijfheid. Klachten zijn heviger na hoge doses of kortwerkende middelen. Let op: Scite meldt dat recenter onderzoek (Huff e.a., 2023) deze korte duur tegenspreekt (zie het volgende punt).', citaten: [{ doi: "10.1111/j.1360-0443.1994.tb03743.x", via: "scite", tekst: "The most common is a short-lived “rebound” anxiety and insomnia, coming on within 1-4 days of discontinuation, depending on the half-life of the particular drug." }, { doi: "10.1111/j.1360-0443.1994.tb03743.x", via: "scite", tekst: "The second pattern is the full-blown withdrawal syndrome, usually lasting 10-14 days" }, { doi: "10.1111/j.1360-0443.1994.tb03743.x", via: "scite", tekst: "Withdrawal phenomena appear to be more severe following withdrawal from high doses or short-acting benzodiazepines." }, { doi: "10.1177/20451253221145561", via: "scite-tegenspraak", tekst: "…76.6% of all respondents … who reported symptoms reported them to be of long duration (months or years). This conflicts with older reports in the literature stating that benzodiazepine withdrawal symptoms typically resolved within 28 days" }] },
        { soort: 'bron', bronnen: ['huff2023', 'shade2025'], tekst: 'Recentere bronnen beschrijven bij een deel van de gebruikers klachten die maanden tot jaren aanhouden. In een online bevraging (n = 1207) meldde 85% of meer angst, slaapproblemen, weinig energie en concentratieproblemen, en die hoorden bij de langst durende klachten. Hoe vaak zulke langdurige klachten voorkomen, is nog onbekend. Een online bevraging trekt bovendien vooral mensen met klachten aan.', citaten: [{ doi: "10.1177/20451253221145561", via: "scite", tekst: "Symptoms of nervousness/anxiety/fear, sleep disturbances, low energy, and difficulty focusing/distractedness were experienced by the majority of respondents (⩾85%) and, along with memory loss, were the symptoms of longest duration." }, { doi: "10.1371/journal.pone.0330277", via: "scite", tekst: "…the more prolonged, severe, and sometimes debilitating symptoms that persisted for months and years in a subpopulation of patients. The prevalence or trajectory of these enduring symptoms could not be determined from these studies." }] },
        { soort: 'bron', bronnen: ['brunner2025'], tekst: 'Richtlijn (2025): niet abrupt stoppen bij lichamelijke afhankelijkheid. Het afbouwschema wordt individueel afgestemd en bijgestuurd op basis van hoe je reageert, in gedeelde besluitvorming met de arts, en bij voorkeur met psychosociale ondersteuning.', citaten: [{ doi: "10.1007/s11606-025-09499-2", via: "scite", tekst: "Clinicians should not discontinue BZDs abruptly in patients who are likely to be physically dependent and at risk of withdrawal symptoms" }, { doi: "10.1007/s11606-025-09499-2", via: "scite", tekst: "clinicians should utilize shared decision-making strategies in collaboration with patients, … clinicians should tailor tapering strategies to each patient and adjust tapering based on patient response, and clinicians should offer patients adjunctive psychosocial interventions to support successful tapering." }] },
        { soort: 'bron', bronnen: ['horowitz2026'], tekst: 'Het verband tussen dosis en effect op de GABA-A-receptor is hyperbool. Gelijke stappen in milligram geven daardoor steeds grotere farmacologische veranderingen naarmate de dosis lager wordt. Proportionele ("hyperbole") verlagingen, een trager tempo (maanden) en een tempo dat zich aanpast aan de ontwenningsklachten worden aangeraden. Richtlijnen variëren, bv. 5–10% van de laatste dosis per maand.', citaten: [{ doi: "10.1017/s0033291726104887", via: "scite", tekst: "Consequently, linear dose reductions produce increasingly large changes in receptor occupancy, predicting escalating withdrawal effects, while hyperbolic or proportionate dose reductions produce linear reductions in pharmacological effect." }, { doi: "10.1017/s0033291726104887", via: "scite", tekst: "Slower tapering (over months and years) may be more successful than tapering over days or weeks. In practice, rate of tapering should be adjusted according to severity of withdrawal effects." }, { doi: "10.1017/s0033291726104887", via: "scite", tekst: "Current guidelines vary with some suggesting linear reductions (e.g. 1 mg every 1–4 weeks) and some proportionate reductions (e.g. 5%–10% of the most recent dose per month, with smaller reductions as the dose decreases)." }] },
        { soort: 'bron', bronnen: ['ashton2005'], tekst: 'Afbouwen is haalbaar als het geleidelijk en individueel gebeurt, met psychologische ondersteuning waar nodig. In verschillende studies verbeteren mentale en lichamelijke gezondheid en cognitief functioneren na het afbouwen, vooral bij ouderen die benzodiazepines als slaapmiddel gebruikten.', citaten: [{ doi: "10.1097/01.yco.0000165594.60434.84", via: "pubmed", tekst: "Many trials have investigated methods of benzodiazepine withdrawal, of which the keystones are gradual dosage tapering and psychological support when necessary. Several studies have shown that mental and physical health and cognitive performance improve after withdrawal, especially in elderly patients taking benzodiazepine hypnotics" }] },
      ],
    },
    {
      id: 'diazepam',
      naam: 'Diazepam (o.a. Valium)',
      aliassen: ['diazepam', 'valium'],
      punten: [
        { soort: 'bron', bronnen: ['lebin2026'], tekst: 'Diazepam heeft langwerkende actieve afbraakproducten (metabolieten), met een vertraagd uitdoven (halfwaardetijd rond 100 uur) en een langdurig klinisch effect.', citaten: [{ doi: "10.1177/10600280251390918", via: "scite", tekst: "diazepam’s long-acting active metabolites result in a delayed offset (half-life 100 hr) and prolonged clinical effect" }] },
        { soort: 'afleiding', bronnen: ['lebin2026', 'addiction1994'], tekst: 'Door die lange halfwaardetijd kan het effect van een dosiswijziging pas na enkele dagen tot enkele weken volledig merkbaar zijn. Ontwenningsklachten na een verlaging kunnen dus later beginnen en langer aanslepen dan bij lorazepam. Kijk daarom niet alleen naar de dagen vlak na een wijziging, maar ook naar week 2 tot 4.' },
      ],
    },
    {
      id: 'lorazepam',
      naam: 'Lorazepam (o.a. Temesta)',
      aliassen: ['lorazepam', 'temesta', 'ativan'],
      punten: [
        { soort: 'bron', bronnen: ['lebin2026'], tekst: 'Lorazepam wordt relatief snel uit het lichaam verwijderd (halfwaardetijd rond 14 uur) en heeft geen actieve metabolieten.', citaten: [{ doi: "10.1177/10600280251390918", via: "scite", tekst: "In contrast, lorazepam is rapidly cleared (half-life 14 hr) and lacks active metabolites." }] },
        { soort: 'afleiding', bronnen: ['lebin2026', 'addiction1994'], tekst: 'Het effect van een losse inname "indien nodig" is vooral te verwachten op dezelfde dag en de nacht erna. Eventuele rebound-klachten verschijnen relatief snel, de dag erna of enkele dagen erna.' },
      ],
    },
    {
      id: 'trazodon',
      naam: 'Trazodon (o.a. Trazolan, Nestrolan)',
      aliassen: ['trazodon', 'trazodone', 'trazolan', 'nestrolan', 'desyrel'],
      punten: [
        { soort: 'bron', bronnen: ['cuomo2026'], tekst: 'Trazodon werkt al sederend en angstverminderend in lage dosis (25–75 mg). Een volledig antidepressief effect vraagt hogere doses (150–300 mg).', citaten: [{ doi: "10.1186/s12991-026-00643-8", via: "scite", tekst: "Trazodone demonstrates sedative and anxiolytic effects even at a low dose (25–75 mg) and a full antidepressant effect at higher doses (150–300 mg)." }] },
        { soort: 'bron', bronnen: ['fagiolini2012'], tekst: 'De meest gemelde bijwerkingen zijn slaperigheid (sedatie), hoofdpijn, duizeligheid en een droge mond. Minder vaak komt orthostatische hypotensie voor (duizelig bij rechtstaan), vooral bij ouderen of mensen met een hartaandoening.', citaten: [{ doi: "10.1007/s40263-012-0010-5", via: "scite", tekst: "The most common adverse effects reported with trazodone are drowsiness (somnolence/sedation), headache, dizziness and dry mouth. Other events reported, albeit with low incidence, include orthostatic hypotension (particularly in elderly patients or those with heart disease)" }] },
        { soort: 'bron', bronnen: ['cuomo2026'], tekst: 'Er worden weinig ontwenningsverschijnselen gemeld bij trazodon.', citaten: [{ doi: "10.1186/s12991-026-00643-8", via: "pubmed", tekst: "Additionally, the low risk of sexual dysfunction, limited withdrawal symptoms, and weight-neutral effects make it suitable for use in patients with comorbid conditions." }] },
        { soort: 'afleiding', bronnen: ['fagiolini2012', 'cuomo2026'], tekst: 'Omdat sedatie de belangrijkste bijwerking is, kan een verandering in de avonddosis zowel de slaap als de energie de volgende voormiddag beïnvloeden. Vergelijk daarom vooral de voormiddagscores rond een wijziging.' },
      ],
    },
    {
      id: 'alcohol',
      naam: 'Alcohol',
      aliassen: ['alcohol'],
      punten: [
        { soort: 'bron', bronnen: ['ebrahim2013'], tekst: 'Alcohol doet sneller inslapen en maakt de eerste helft van de nacht dieper, maar verstoort de slaap in de tweede helft. Bij matige tot hoge doses neemt de REM-slaap over de hele nacht af; bij lage doses is er geen duidelijke trend.', citaten: [{ doi: "10.1111/acer.12006", via: "scite", tekst: "At all dosages, alcohol causes a reduction in sleep onset latency, a more consolidated first half sleep and an increase in sleep disruption in the second half of sleep." }, { doi: "10.1111/acer.12006", via: "scite", tekst: "Total night REM sleep percentage is decreased in the majority of studies at moderate and high doses with no clear trend apparent at low doses." }] },
        { soort: 'bron', bronnen: ['roehrs2012'], tekst: 'Bijwerkingen van slaap- en kalmeringsmiddelen nemen toe in combinatie met alcohol.', citaten: [{ doi: "10.1007/s13311-012-0148-3", via: "scite", tekst: "Their side effects are either associated with the direct sedating effects of the drugs, doses greater than clinical doses, or a combination with alcohol or other sedating drugs." }] },
        { soort: 'afleiding', bronnen: ['ebrahim2013', 'roehrs2012'], tekst: 'Het effect van alcohol op je energie is vooral de volgende dag te verwachten, via een slechtere tweede nachthelft, en kan sterker zijn op dagen dat je ook een benzodiazepine of trazodon neemt.' },
      ],
    },
  ],
};

// Welke fiches horen bij een lijst medicijnnamen (en eventueel alcohol)?
function relevanteKennis(namen, metAlcohol) {
  const laag = namen.map((n) => String(n).toLowerCase());
  const raak = (s) => laag.some((n) => s.aliassen.some((a) => n.includes(a)));
  return KENNIS.stoffen.filter((s) => (s.id === 'alcohol' ? metAlcohol : raak(s)));
}
