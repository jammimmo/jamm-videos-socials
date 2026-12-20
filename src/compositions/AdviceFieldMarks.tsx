import React from 'react';
import {travel} from './FieldTravel';
import {property} from './FieldProperty';
import {notice} from './FieldNotice';

const diagrams = {...travel, ...property, ...notice};
type Detail = keyof typeof diagrams;
type Label = [string, string];
export type FieldKind = 'rue' | 'trajet' | 'terrain' | 'plafond' | 'preavis';
export type FieldAction = {detail:Detail;label:Label};

const labels:Record<Detail,Record<'fr'|'wo',Label>> = {
  lights:        {fr:['Les lampes','marchent ?'],wo:['Làmp yi','tàkk nañu ?']},
  guards:        {fr:['Y a-t-il','un gardien ?'],wo:['Kan mooy','sàmm gox bi ?']},
  neighbours:    {fr:['Interrogez','les voisins'],wo:['Laajal','dëkkandoo yi']},
  neighbourhood: {fr:['Votre choix','de quartier'],wo:['Tànnal','sa gox']},
  traffic:       {fr:['À l’heure','de pointe'],wo:['Yoon wi','dafa fees ?']},
  transit:       {fr:['Les axes','et les bus'],wo:['Yoon yi','ak kaar yi']},
  works:         {fr:['Des travaux','sur la route ?'],wo:['Liggéey','ci yoon wi']},
  route:         {fr:['Testez','le trajet'],wo:['Yoon wi','baax na ?']},
  survey:        {fr:['Le rôle du','géomètre'],wo:['Nattkat bi','natt na ko ?']},
  dispute:       {fr:['Des limites','contestées ?'],wo:['Àpp yi','leer nañu ?']},
  plan:          {fr:['Demandez','les pièces'],wo:['Laajal','kayit yi']},
  limits:        {fr:['Confirmez','les limites'],wo:['Feddalil','àpp yi']},
  observe:       {fr:['Des traces','d’humidité ?'],wo:['Miir yi','tooy nañu ?']},
  window:        {fr:['Les joints','et les angles'],wo:['Palanteer yi','ak koñ yi']},
  pipes:         {fr:['Tuyaux','et robinets'],wo:['Tiyo yi','ak robine yi']},
  repair:        {fr:['Réparez','la fuite'],wo:['Defaral ko','ci saa si']},
  clause:        {fr:['Relisez','votre bail'],wo:['Jàngal','sa kayit']},
  deadline:      {fr:['Votre zone','et le délai'],wo:['Sa gox','ak àpp bi']},
  law:           {fr:['Que dit','la loi ?'],wo:['Xoolal','li yoon wax']},
  receipt:       {fr:['Gardez','la preuve'],wo:['Dencal','firnde bi']},
  // Alternate scripts also available to the renderer.
  walk:          {fr:['Le chemin','à pied'],wo:['Doxal','ci yoon wi']},
  evening:       {fr:['À l’heure','du retour'],wo:['Waxtu','dellu gi']},
  duration:      {fr:['Le temps','de trajet'],wo:['Ñaata','waxtu ?']},
  compare:       {fr:['L’aller','et le retour'],wo:['Dem','ak dikk']},
  dates:         {fr:['La date','du dégât'],wo:['Kañ la','tàmbali ?']},
};

type Cue = [Detail, RegExp];
// First four entries in each set follow the reviewed French script.
// The segment is a tie-breaker, never sufficient to authorize an unrelated shot.
const cues:Record<FieldKind,Cue[]> = {
  rue:[
    ['lights',/\b(?:lampadaires?|eclair\w*|lumieres?|lampes?)\b/u],
    ['guards',/\b(?:gardiens?|agents? de securite|vigiles?|surveill\w*)\b/u],
    ['neighbours',/\b(?:voisin\w*|riverains?|habitants?)\b/u],
    ['neighbourhood',/\b(?:choisi\w*|choix|besoins?)\b.*\b(?:quartier|securite)\b/u],
    ['walk',/\b(?:chemin|trajet|marche|itineraire|parcours|trottoir|pieton\w*)\b/u],
    ['evening',/\b(?:heures?|soir|nuit|retour)\b/u],
  ],
  trajet:[
    ['traffic',/\b(?:pointe|embouteillage\w*|bouchons?|trafic)\b/u],
    ['transit',/\b(?:axes?|transports?|bus|cars?|commun|routiers?)\b/u],
    ['works',/\b(?:travaux|chantiers?|evenements?|deviation\w*)\b/u],
    ['route',/\b(?:itineraire|parcours|fluide|trajet quotidien)\b/u],
    ['compare',/\b(?:compar\w*|aller et retour)\b/u],
    ['duration',/\b(?:heures?|duree|temps|minutes?|chronometr\w*)\b/u],
  ],
  terrain:[
    ['survey',/\b(?:geometre\w*|bornes?|reperes?)\b/u],
    ['dispute',/\b(?:non borne|conflit\w*|litiges?|contest\w*|voisins?|differends?)\b/u],
    ['plan',/\b(?:plans?|documents?|titres?|dossiers?|cadastre|cadastral\w*|papiers?)\b/u],
    ['limits',/\b(?:limites?|bornage officiel|delimit\w*)\b/u],
  ],
  plafond:[
    ['observe',/\b(?:traces?|taches?|aureoles?|humidite|photos?)\b/u],
    ['window',/\b(?:fenetres?|joints?|angles?)\b/u],
    ['pipes',/\b(?:canalisations?|robinets?|tuyaux?|plomberie)\b/u],
    ['repair',/\b(?:repar\w*|travaux|interven\w*)\b/u],
    ['dates',/\b(?:date\w*|quand|depuis)\b/u],
  ],
  preavis:[
    ['clause',/\b(?:bail|contrat\w*|clauses?)\b/u],
    ['deadline',/\b(?:delais?|zones?|date\w*|preavis)\b/u],
    ['law',/\b(?:lois?|legislation|reglement\w*)\b/u],
    ['receipt',/\b(?:courrier\w*|envoy\w*|lettres?|notifi\w*|recommand\w*|reception|copie\w*)\b/u],
  ],
};
export function isFieldKind(kind:string): kind is FieldKind {
  return Object.prototype.hasOwnProperty.call(cues, kind);
}
export function fieldAction(kind:FieldKind, words:string, segmentId?:string): FieldAction | undefined {
  const phrase=words.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const index=['step1','step2','step3','takeaway'].indexOf(segmentId??'');
  const preferred=cues[kind][index];
  const cue=preferred?.[1].test(phrase) ? preferred : cues[kind].find(([,test])=>test.test(phrase));
  if (!cue) return;
  const [detail]=cue;
  return {detail,label:[...labels[detail].fr]};
}
export function localizeFieldAction({detail}:FieldAction, locale:'fr'|'wo'): FieldAction {
  return {detail,label:[...labels[detail][locale]]};
}

export function FieldMarks({detail,p}:{detail:Detail;t:number;p:number}) {
  const Diagram=diagrams[detail];
  return <Diagram p={p}/>;
}
