import React from 'react';

// Diagrams are deliberately unnumbered. A route is schematic, a clock
// illustrates elapsed time and a plot is not a survey or proof of boundaries.
export type FieldKind = 'rue' | 'trajet' | 'terrain' | 'plafond' | 'preavis';
export function isFieldKind(kind:string): kind is FieldKind {
  return ['rue','trajet','terrain','plafond','preavis'].includes(kind);
}
type Detail = 'lights' | 'route' | 'duration' | 'plot' | 'mark' | 'observe' | 'evidence' | 'letter' | 'calendar';
type Action = {detail:Detail; label:[string,string]};
type Cue = [RegExp, Detail, string, string];
const cues:Record<FieldKind,Cue[]> = {
  rue:[
    [/\b(?:chemin|trajet|marche|itineraire|parcours|trottoir|pieton\w*)\b/u,'route','Le chemin','à pied'],
    [/\b(?:lampadaire\w*|eclair\w*|lumiere\w*)\b/u,'lights','Les points','de lumière'],
    [/\b(?:heure\w*|soir|nuit)\b/u,'duration','L’heure','du retour'],
    [/./u,'lights','Votre rue','le soir'],
  ],
  trajet:[
    [/\b(?:heure\w*|duree|temps|minute\w*|chronometr\w*)\b/u,'duration','Le temps','de trajet'],
    [/\b(?:not\w*|compar\w*|gard\w*)\b/u,'evidence','Vos trajets','à comparer'],
    [/./u,'route','Votre trajet','au quotidien'],
  ],
  terrain:[
    [/\b(?:plan\w*|document\w*|titre\w*|dossier\w*)\b/u,'evidence','Les pièces','du dossier'],
    [/\b(?:bornes?|bornage|reperes?)\b/u,'mark','Les repères','sur place'],
    [/./u,'plot','Les limites','du terrain'],
  ],
  plafond:[
    [/\b(?:photos?|photograph\w*|trace\w*|tache\w*)\b/u,'observe','La trace','au plafond'],
    [/\b(?:repar\w*|travaux|document\w*|rapport\w*)\b/u,'evidence','L’historique','des travaux'],
    [/\b(?:date\w*|quand|depuis)\b/u,'calendar','La date','d’apparition'],
    [/./u,'observe','L’auréole','au plafond'],
  ],
  preavis:[
    [/\b(?:courrier\w*|annonc\w*|envoy\w*|lettres?|notifi\w*|signal\w*)\b/u,'letter','L’annonce','du départ'],
    [/\b(?:bail|contrat\w*|clause\w*)\b/u,'evidence','Le préavis','dans le bail'],
    [/./u,'calendar','Le délai','de préavis'],
  ],
};
export function fieldAction(kind:FieldKind, words:string): Action {
  const [,detail,a,b] = cues[kind].find(([cue])=>cue.test(words)) ?? cues[kind][cues[kind].length-1];
  return {detail,label:[a,b]};
}
const amber = '#ffad4d', white = '#fff3df', ink = '#06204a';
const focus = {fill:'none', stroke:white, strokeWidth:8, strokeLinecap:'round', strokeLinejoin:'round'} as const;
export function FieldMarks({detail,t,p}: {detail:Detail;t:number;p:number}) {
  const wave = .5-.5*Math.cos(t*2.5);
  const trace = Math.min(1,p*1.6);
  if (detail==='lights') return <g transform="translate(484 585)">
    <defs><linearGradient id="light-pool" x1="0" y1="0" x2="0" y2="1">
      <stop stopColor={white}/><stop offset="1" stopColor={amber} stopOpacity=".09"/>
    </linearGradient></defs>
    <g data-motion="beam" opacity={.6+.4*wave}>
      <path d={`M-40 20H40L${185+30*wave} 307H${-185-30*wave}Z`} fill="url(#light-pool)"/>
      <ellipse cy="307" rx={175+wave*45} ry="38" fill={amber} opacity=".56"/>
    </g>
    <path d="M-138 301V31q0-43 47-43h100" {...focus} stroke={ink} strokeWidth="21"/>
    <path d="M-138 301V31q0-43 47-43h100" {...focus} stroke={white}/>
    <path d="M-58 11Q0-90 58 11Z" fill={amber} stroke={ink} strokeWidth="7"/>
  </g>;
  if (detail==='route') {
    const route='M210 875h159q46 0 46-46v-115q0-60 60-60h239';
    return <g {...focus}>
      <path d={route} stroke={ink} strokeWidth="20"/>
      <path d={route} stroke={amber} strokeWidth="10" pathLength="1" strokeDasharray={`${trace} 2`}/>
      <path data-motion="route" d={route} pathLength="1" strokeDasharray=".026 .974" strokeDashoffset={-(t*.31)%1}/>
      <circle cx="210" cy="875" r="23" fill={ink}/>
      <g transform={`translate(714 ${654-12*wave})`}>
        <path d="M0 0Q-61-58-61-99a61 61 0 1 1 122 0Q61-58 0 0Z" fill={amber} stroke={ink}/>
        <circle cy="-96" r="23" stroke="none" fill={white}/>
      </g>
    </g>;
  }
  if (detail==='duration') return <g transform="translate(475 750)" {...focus}>
    <circle r="163" fill={ink} fillOpacity=".82"/>
    <circle r="136" strokeDasharray="2 69.2" strokeWidth="12"/>
    <path data-motion="clock" d="M0 0V-105" transform={`rotate(${p*360})`} stroke={amber} strokeWidth="17"/>
    <path d="M0 0V-71" transform={`rotate(${95+p*30})`} strokeWidth="15"/>
    <circle r="12" fill={white}/>
  </g>;
  if (detail==='plot'||detail==='mark') return <g {...focus}>
    <path d="M182 791L420 572L776 657L564 931Z" fill={ink} fillOpacity=".5" stroke={ink} strokeWidth="15"/>
    <path data-motion="survey" d="M182 791L420 572L776 657L564 931Z" stroke={amber}
      pathLength="1" strokeDasharray={`${trace} 1`}/>
    {[[182,791],[420,572],[776,657],[564,931]].map(([x,y],i)=>
      <g key={i} transform={`translate(${x} ${y})`} opacity={.4+.6*Math.min(1,Math.max(0,(p*6-i)))}>
        <path d="M0 0v-61"/><circle cy="-61" r={14+6*wave} fill={amber} stroke={ink}/>
      </g>)}
    {detail==='mark' && <g transform={`translate(${190+367*trace} ${721+142*trace})`}>
      <circle r="63" fill={ink} fillOpacity=".3"/><path d="M44 44l65 65" strokeWidth="20"/>
    </g>}
  </g>;
  if (detail==='observe') return <g transform="translate(492 710)" {...focus}>
    <path d="M-174 -76v-69h80m188 0h80v69m0 152v69H94m-188 0h-80V76"
      stroke={ink} strokeWidth="22"/>
    <path d="M-174 -76v-69h80m188 0h80v69m0 152v69H94m-188 0h-80V76"/>
    <path data-motion="scan" d={`M-156 ${-116+232*wave}h312`} stroke={amber} strokeWidth="10"/>
  </g>;
  if (detail==='calendar') return <g transform="translate(488 737)" {...focus}>
    <rect x="-183" y="-151" width="366" height="302" rx="28" fill={ink} fillOpacity=".88"/>
    <path d="M-182 -80h364M-103-178v55M103-178v55"/>
    {Array.from({length:15},(_,i)=>
      <circle key={i} cx={-126+i%5*63} cy={-27+Math.floor(i/5)*63} r="9" fill={white}/>)}
    <rect data-motion="calendar" x={-150+252*wave} y="12" width="48" height="48" rx="11" stroke={amber}/>
  </g>;
  const mail = detail==='letter';
  return <g transform="translate(488 737)" {...focus}>
    <g data-motion="document" transform={`translate(0 ${mail ? 83*wave : 0})`}>
      <rect x="-130" y="-183" width="260" height="314" rx="12" fill={white} stroke={ink}/>
      <path d="M-83-119H47M-83-67H90M-83-17H67M-83 33H82" stroke={ink} strokeWidth="11"/>
      <path d="M-85-66H91" stroke={amber} strokeWidth="35" opacity=".7" pathLength="1" strokeDasharray={`${trace} 1`}/>
      {!mail && <path d="M43 76l23 17 41-48" stroke="#177553" strokeWidth="13"/>}
    </g>
    {mail && <path d="M-179-48L0 54l179-102v227h-358Z" fill={ink} stroke={amber}/>}
  </g>;
}
