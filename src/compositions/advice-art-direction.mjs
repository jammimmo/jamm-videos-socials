// The sealed title drives both the animated opening and the private PNG cover.
const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const parking = /\b(?:parking|garage|garer\w*|stationn\w*|place de voiture)\b/u;
const remoteBuyer = /\b(?:acheter|achat|visitera|verifications|verifier|diaspora)\b/u;
const paperwork = /\b(?:commission|bail|preavis|honoraires|charges?|recu|caution|loyer|notaire|fonds|payer|virement|acompte|permis|assurance|contrat|dossier|acte|identite|proprietaire|signature)\b/u;
const map = /\b(?:trajet|parcours|bornage|terrain|limites?|rue|quartier|ecole|itineraire|passants|boutique)\b/u;
const catalog = [
  [/\bchantier\b.*\b(?:pieces|payer|tranche)\b/u, 'dossier', 'chantier-tranche-a-distance'],
  [/\blave.linge\b/u, 'terrain', 'lave-linge-raccordements'],
  [/\bterrain declasse\b/u, 'plan', 'terrain-declasse'],
  [/\b(?:boutique|vitrine)\b.*\b(?:passant|passage)/u, 'terrain', 'boutique'],
  [/\bloyer encaisse\b|\breleve de gestion\b/u, 'dossier', 'loyer'],
  [/\bfuites?\b.*\b(?:cache|evier)/u, 'terrain', 'fuite-sous-evier'],
  [/\b(?:negoci\w*.*loyer|loyer.*negoci\w*)\b/u, 'dossier', 'negociation-loyer'],
  [/\bpreavis\b/u, 'dossier', 'preavis-dakar'],
];
export const editorialPhotos = ['terrain', 'dossier', 'parking', ...catalog.map(([, , photo]) => photo)];
export function adviceArtDirection(title) {
  const subject = fold(title);
  for (const [pattern, family, photo] of catalog) {
    if (pattern.test(subject)) return {family, photo};
  }
  if (parking.test(subject)) return {family: 'plan', photo: 'parking'};
  if (/\b(?:a distance|diaspora)\b/u.test(subject) && remoteBuyer.test(subject)) return {family: 'dossier', photo: 'dossier'};
  const apartmentVisit = /^(?:3|trois) details a verifier avant de louer[.!?]?$/u.test(subject)
    || /\b(?:lumiere naturelle|luminosite|visite d.appartement)\b/u.test(subject)
    || /\bappartement a dakar\b/u.test(subject) && /\b(?:visite|visiter|louer)\b/u.test(subject);
  if (apartmentVisit && !paperwork.test(subject)) {
    return {family: 'terrain', photo: 'terrain'};
  }
  if (paperwork.test(subject)) return {family: 'dossier'};
  return {family: map.test(subject) ? 'plan' : 'terrain'};
}
