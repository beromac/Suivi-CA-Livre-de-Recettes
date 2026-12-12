// Trimestres de retraite validés en micro-entreprise.
//
// Règle : un trimestre est validé quand le revenu de l'année (chiffre d'affaires encaissé moins l'abattement forfaitaire
// du régime micro) atteint 150 × SMIC horaire brut au 1er janvier ; 2 trimestres à 300 h, 3 à 450 h, 4 (maximum) à 600 h.
// Estimation : la caisse de retraite fait foi (relevé de carrière sur lassuranceretraite.fr / info-retraite.fr).
// À mettre à jour chaque année : ajouter le SMIC horaire brut au 1er janvier dans SMIC_HORAIRE.
import { summarizeYear } from './calc.js';
import { ABATTEMENT, TYPE_FISCAL } from './impots.js';

export const SMIC_HORAIRE = { 2024: 11.65, 2025: 11.88, 2026: 12.02 };
export const HEURES_TRIMESTRE = 150;

export function smicPour(year) {
  if (SMIC_HORAIRE[year]) return { smic: SMIC_HORAIRE[year], exact: true };
  const ys = Object.keys(SMIC_HORAIRE).map(Number).sort((a, b) => a - b);
  const y = ys.filter((v) => v <= year).pop() ?? ys[0];
  return { smic: SMIC_HORAIRE[y], exact: false, annee: y };
}

/** CA minimum (encaissé) pour valider n trimestres, selon l'abattement de l'activité. */
export const caPourTrimestres = (n, smic, abattement) => Math.ceil((n * HEURES_TRIMESTRE * smic) / (1 - abattement) - 1e-6);

export function retraiteAnnee(data, year) {
  const forme = data.settings.formeActivite;
  const type = TYPE_FISCAL[forme];
  if (!type) return null;
  const abattement = ABATTEMENT[type === 'meuble' ? 'services' : type];
  const { smic, exact, annee } = smicPour(year);
  const ca = summarizeYear(data, year).total.recettesHT;
  const parTrimestre = HEURES_TRIMESTRE * smic;
  const revenu = ca * (1 - abattement);
  const trimestres = Math.max(0, Math.min(4, Math.floor(revenu / parTrimestre + 1e-9)));
  const seuils = [1, 2, 3, 4].map((n) => caPourTrimestres(n, smic, abattement));
  return {
    forme, type, abattement, smic, smicExact: exact, smicAnnee: annee, ca, revenu, trimestres,
    seuils, prochain: trimestres < 4 ? seuils[trimestres] : null,
    manque: trimestres < 4 ? Math.max(0, seuils[trimestres] - ca) : 0,
    estimation: type === 'meuble' || forme === 'liberal_cipav',
  };
}
