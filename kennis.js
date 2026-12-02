/* Farmacologische achtergrondkennis met bronnen.
   Elk punt is ofwel rechtstreeks uit de vermelde bron ('bron'), ofwel een
   afleiding uit die bronnen ('afleiding'), wat in de app ook zo getoond wordt.
   Bronnen gecontroleerd via PubMed en Scite (december 2026): geen intrekkingen. */
'use strict';

const KENNIS = {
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
        { soort: 'bron', bronnen: ['roehrs2012'], tekst: 'Bijwerkingen hangen vooral samen met de rechtstreeks sederende (verdovende) werking, met doses hoger dan klinisch gebruikelijk, of met de combinatie met alcohol of andere sederende middelen.' },
        { soort: 'bron', bronnen: ['addiction1994'], tekst: 'Na het verlagen of stoppen kan kortdurende "rebound"-angst en slapeloosheid optreden, binnen 1 à 4 dagen afhankelijk van de halfwaardetijd van het middel. Een volledig ontwenningssyndroom duurt in oudere studies meestal 10 à 14 dagen. Typische klachten: slaapproblemen, prikkelbaarheid, spanning en angst, concentratieproblemen, hoofdpijn, spierpijn en -stijfheid. Klachten zijn heviger na hoge doses of kortwerkende middelen.' },
        { soort: 'bron', bronnen: ['huff2023', 'shade2025'], tekst: 'Recentere bronnen beschrijven bij een deel van de gebruikers klachten die maanden tot jaren aanhouden. In een online bevraging (n = 1207) meldde 85% of meer angst, slaapproblemen, weinig energie en concentratieproblemen, en die hoorden bij de langst durende klachten. Hoe vaak zulke langdurige klachten voorkomen, is nog onbekend. Een online bevraging trekt bovendien vooral mensen met klachten aan.' },
        { soort: 'bron', bronnen: ['brunner2025'], tekst: 'Richtlijn (2025): niet abrupt stoppen bij lichamelijke afhankelijkheid. Het afbouwschema wordt individueel afgestemd en bijgestuurd op basis van hoe je reageert, in gedeelde besluitvorming met de arts, en bij voorkeur met psychosociale ondersteuning.' },
        { soort: 'bron', bronnen: ['horowitz2026'], tekst: 'Het verband tussen dosis en effect op de GABA-A-receptor is hyperbool. Gelijke stappen in milligram geven daardoor steeds grotere farmacologische veranderingen naarmate de dosis lager wordt. Proportionele ("hyperbole") verlagingen, een trager tempo (maanden) en een tempo dat zich aanpast aan de ontwenningsklachten worden aangeraden. Richtlijnen variëren, bv. 5–10% van de laatste dosis per maand.' },
        { soort: 'bron', bronnen: ['ashton2005'], tekst: 'Afbouwen is haalbaar als het geleidelijk en individueel gebeurt, met psychologische ondersteuning waar nodig. Na afbouw verbeteren mentale en lichamelijke gezondheid en cognitief functioneren in verschillende studies.' },
      ],
    },
    {
      id: 'diazepam',
      naam: 'Diazepam (o.a. Valium)',
      aliassen: ['diazepam', 'valium'],
      punten: [
        { soort: 'bron', bronnen: ['lebin2026'], tekst: 'Diazepam heeft langwerkende actieve afbraakproducten (metabolieten), met een vertraagd uitdoven (halfwaardetijd rond 100 uur) en een langdurig klinisch effect.' },
        { soort: 'afleiding', bronnen: ['lebin2026', 'addiction1994'], tekst: 'Door die lange halfwaardetijd kan het effect van een dosiswijziging pas na enkele dagen tot enkele weken volledig merkbaar zijn. Ontwenningsklachten na een verlaging kunnen dus later beginnen en langer aanslepen dan bij lorazepam. Kijk daarom niet alleen naar de dagen vlak na een wijziging, maar ook naar week 2 tot 4.' },
      ],
    },
    {
      id: 'lorazepam',
      naam: 'Lorazepam (o.a. Temesta)',
      aliassen: ['lorazepam', 'temesta', 'ativan'],
      punten: [
        { soort: 'bron', bronnen: ['lebin2026'], tekst: 'Lorazepam wordt relatief snel uit het lichaam verwijderd (halfwaardetijd rond 14 uur) en heeft geen actieve metabolieten.' },
        { soort: 'afleiding', bronnen: ['lebin2026', 'addiction1994'], tekst: 'Het effect van een losse inname "indien nodig" is vooral te verwachten op dezelfde dag en de nacht erna. Eventuele rebound-klachten verschijnen relatief snel, de dag erna of enkele dagen erna.' },
      ],
    },
    {
      id: 'trazodon',
      naam: 'Trazodon (o.a. Trazolan, Nestrolan)',
      aliassen: ['trazodon', 'trazodone', 'trazolan', 'nestrolan', 'desyrel'],
      punten: [
        { soort: 'bron', bronnen: ['cuomo2026'], tekst: 'Trazodon werkt al sederend en angstverminderend in lage dosis (25–75 mg). Een volledig antidepressief effect vraagt hogere doses (150–300 mg).' },
        { soort: 'bron', bronnen: ['fagiolini2012'], tekst: 'De meest gemelde bijwerkingen zijn slaperigheid (sedatie), hoofdpijn, duizeligheid en een droge mond. Minder vaak komt orthostatische hypotensie voor (duizelig bij rechtstaan), vooral bij ouderen of mensen met een hartaandoening.' },
        { soort: 'bron', bronnen: ['cuomo2026'], tekst: 'Er worden weinig ontwenningsverschijnselen gemeld bij trazodon.' },
        { soort: 'afleiding', bronnen: ['fagiolini2012', 'cuomo2026'], tekst: 'Omdat sedatie de belangrijkste bijwerking is, kan een verandering in de avonddosis zowel de slaap als de energie de volgende voormiddag beïnvloeden. Vergelijk daarom vooral de voormiddagscores rond een wijziging.' },
      ],
    },
    {
      id: 'alcohol',
      naam: 'Alcohol',
      aliassen: ['alcohol'],
      punten: [
        { soort: 'bron', bronnen: ['ebrahim2013'], tekst: 'Alcohol doet sneller inslapen en maakt de eerste helft van de nacht dieper, maar verstoort de slaap in de tweede helft. Bij matige tot hoge doses neemt de REM-slaap af. Niet alle studies vinden een verband tussen alcohol en slapeloosheid.' },
        { soort: 'bron', bronnen: ['roehrs2012'], tekst: 'Bijwerkingen van slaap- en kalmeringsmiddelen nemen toe in combinatie met alcohol.' },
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
