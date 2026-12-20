import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, Artifact, Audio, Img, staticFile, useCurrentFrame, useDelayRender, useVideoConfig} from 'remotion';
import {IllustratedScene, illustratedTopic, type IllustratedTopic} from './TipV11Illustrations';
import {AdvicePhotoOpening, openingFor} from './AdvicePhotoOpening';
import {AdviceFieldStory, fieldStory} from './AdviceFieldStory';
import {AdviceTerrain, terrainFor} from './AdviceTerrain';
import {TipV11Outro} from './TipV11Outro';
import type {TipLocale} from './TipTerrainLabels';
import wolofTips from './advice-terrain-wo.json';
import {ServicesScene, ToolsScene} from './TipV11Project';
import {FaucetEvidence, WaterIllustration} from './TipV11Water';
import {captionSampleFrames, containsBounds, geometryArtifactDirectory, mergeBounds, pixelBounds, tipV11CaptionMask,
  tipV11Layout, tipV11Playback, type CaptionCue, type Bounds, type TipV11Destination} from './tip-v11-caption-geometry';

export type TipV11Segment = {id: string; start: number; end: number; text: string};
export type TipV11FrProps = {
  title: string;
  locale?: TipLocale;
  terrainEdition?: 'field-v3';
  outroVersion?: 'compact-v2';
  sourceTitle?: string;
  sourceSegments?: {id: string; text: string}[];
  segments: TipV11Segment[];
  captions: CaptionCue[];
  captionGeometryRunId?: string;
  audio: string;
  durationInFrames: number;
  assistantEnabled: boolean;
  phoneGroups?: Array<{start: number; end: number}>;
  visualTopic?: 'water' | 'general';
  destination?: TipV11Destination;
};

const cream = '#FFF1DC';
const light = '#FFB46B';
const navy = '#072451';
const orange = '#FD7E00';
const muted = '#BFD2F0';
const captionHeight = 146;
const weights = [600, 700, 800];
const progress = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => {
  const p = progress(value);
  return p * p * (3 - 2 * p);
};
const fontCss = () => weights.map(weight =>
  `@font-face{font-family:Poppins;src:url('${staticFile(`tip-v11/fonts/Poppins-normal-${weight}-latin.woff2`)}') format('woff2');font-weight:${weight};font-style:normal;font-display:block}`,
).join('\n');

// The progress line follows the usable display, curving inside the action
// buttons rather than disappearing into the edge crop of vertical players.
export function progressFramePath(destination?: TipV11Destination) {
  const [left, top, right, bottom] = tipV11Playback(destination).bounds;
  const x = left-33, y = top-36, edge = right+29, foot = bottom+29;
  return `M540 ${y}H958Q987 ${y} 987 ${y+29}V693C987 787 ${edge} 766 ${edge} 862`
    + `V${foot-28}Q${edge} ${foot} ${edge-28} ${foot}H${x+28}Q${x} ${foot} ${x} ${foot-28}`
    + `V${y+28}Q${x} ${y} ${x+28} ${y}H540`;
}

function ProgressFrame({value, destination}: {value: number; destination?: TipV11Destination}) {
  const framePath = progressFramePath(destination);
  return (
    <svg width="1080" height="1920" style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
      <path d={framePath} fill="none" stroke="#6789C7" strokeWidth="2" opacity=".36" />
      <path d={framePath} pathLength="1" fill="none" stroke={orange} strokeWidth="6"
        strokeDasharray={`${value} 1`} strokeLinecap="round" />
    </svg>
  );
}

function Header({signature, top}: {signature: boolean; top: number}) {
  return (
    <div data-fit-region="header" style={{position: 'absolute', left: 64, right: 120, top,
      display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
      <Img src={staticFile('tip-v11/logo.png')} style={{width: 225, height: 98, objectFit: 'contain'}} />
      {!signature && <div style={{fontSize: 34, fontWeight: 600, letterSpacing: -.5, textAlign: 'right', lineHeight: 1.3}}>
        Kër gu baax,<br/><span style={{color: light}}>xel mu dal !</span>
      </div>}
    </div>
  );
}

const deep = '#081a41';
const blue = '#174789';
const cyan = '#98c9fa';
const subdued = '#45649a';

// Logical canvas coordinates before the destination's scale/translation.
export const adviceSubjectBounds = [64, 794, 960, 1342] as const;

type VisitFocus = 'light' | 'noise' | 'access' | 'compare';
type UtilityFocus = 'water' | 'electricity' | 'meter' | 'evidence' | 'connection';
type Cues<T> = ReadonlyArray<readonly [RegExp, T]>;
const visitCues: Cues<VisitFocus> = [
  [/\b(?:bruits?|silence|ecout\w*|sonore|nuisances?)\b/u, 'noise'],
  [/\b(?:acces|trajets?|eclairages?|rues?|rentrez|entrees?)\b/u, 'access'],
  [/\b(?:lumieres?|luminosite|soleil|fenetres?|ensoleillement)\b/u, 'light'],
];
const utilityCues: Cues<UtilityFocus> = [
  [/\b(?:factures?|justificatifs?|abonnements?|contrats?|preuves?)\b/u, 'evidence'],
  [/\b(?:compteurs?|index|relev\w*)\b/u, 'meter'],
  [/\b(?:eau|robinets?|pression|canalisation)\b/u, 'water'],
  [/\b(?:electricite|electrique|courant|disjoncteurs?|prises?)\b/u, 'electricity'],
];

function foldEditorialText(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function findCue<T>(text: string | undefined, cues: Cues<T>): T | undefined {
  if (!text) return undefined;
  const folded = foldEditorialText(text);
  let first = folded.length;
  let focus: T | undefined;
  for (const [pattern, value] of cues) {
    const position = folded.search(pattern);
    if (position >= 0 && position < first) {
      first = position;
      focus = value;
    }
  }
  return focus;
}

type AdviceVisualStory = IllustratedTopic | 'day-night-visit' | 'utility-connection' | 'remote-purchase' | 'rent-negotiation' | 'tap';
export function classifyAdviceStory(title: string): AdviceVisualStory | undefined {
  const folded = foldEditorialText(title);
  if (/\b(?:visite\w*|voir le logement)\b[^.!?]*\b(?:jour (?:et|ou|comme de) nuit|(?:de |la )nuit|le soir|en soiree|au coucher du soleil)\b/u.test(folded)) {
    return 'day-night-visit';
  }
  if (/\b(?:raccorde(?:e?s)?|raccords?|raccordements?|compteurs?|branchements?)\b/u.test(folded)) return 'utility-connection';
  if (/\brobinets?\b/u.test(folded)) return 'tap';
  if (/\bloyers?\b/u.test(folded) && /\b(?:negoci\w*|arguments?)\b/u.test(folded)) return 'rent-negotiation';
  if (/\b(?:acheter|achat|acheteur)\b/u.test(folded) && /\b(?:a distance|diaspora)\b/u.test(folded)) {
    return 'remote-purchase';
  }
  return illustratedTopic(title);
}

const visitLabels: Record<VisitFocus, string> = {
  light: 'Lumière naturelle',
  noise: 'Bruit ambiant',
  access: 'Accès et éclairage',
  compare: 'Comparez les deux visites',
};

function VisitDiagram({focus, progress}: {focus: VisitFocus; progress: number}) {
  const night = smooth((progress - .22) / .62);
  const note = smooth((progress - .08) / .8);
  const mark = focus === 'light' ? 'M58 205V104h174v101 M60 157h172'
    : focus === 'access' ? 'M302 242h60l78-37h116'
    : focus === 'noise' ? 'M49 227h64l15-13 15 25 22-38 18 31 21-12h38'
      : 'M62 258h554';
  return <g data-focus={focus}>
    <rect width="700" height="428" rx="34" fill={deep} stroke={subdued} strokeWidth="3" />
    <rect x="27" y="27" width="308" height="245" rx="24" fill="#254d86" />
    <rect x="365" y="27" width="308" height="245" rx="24" fill="#112759" />
    <rect x="27" y="27" width="308" height="245" rx="24" fill="none" stroke={orange}
      strokeWidth="5" opacity={1 - night * .8} />
    <rect x="365" y="27" width="308" height="245" rx="24" fill="none" stroke={orange}
      strokeWidth="5" opacity={.15 + night * .85} />
    <circle cx="259" cy="96" r="29" fill={orange} opacity={1 - night * .42} />
    <path d="M605 69a31 31 0 1 0 35 42 31 31 0 0 1-35-42z" fill={cream} opacity={.36 + night * .64} />
    <path d="M58 205V104h174v101z M62 156h166 M144 105v100 M397 205v-101h172v101z M400 156h166 M482 105v100"
      stroke={cyan} strokeWidth="5" fill="none" opacity=".7" />
    <path d="M61 205h255 M395 205h248" stroke={cyan} strokeWidth="3" opacity=".42" />
    <path d="M585 156v47m-16-3h32m-30-49h29l10 17h-49z" fill="none" stroke={orange}
      strokeWidth="4" opacity={night} />
    <path data-subject-motion="visit-focus" d={mark} stroke={orange} fill="none" strokeWidth="6"
      pathLength="1" strokeDasharray={`${note} 2`} strokeLinecap="round" strokeLinejoin="round" />
    <text x="58" y="66" fill={cream} fontSize="28" fontWeight="700">JOUR</text>
    <text x="397" y="66" fill={cream} fontSize="28" fontWeight="700">NUIT</text>
    <path d="M54 346h592" stroke={subdued} strokeWidth="7" strokeLinecap="round" />
    <path d="M54 346h592" stroke={orange} strokeWidth="7" strokeLinecap="round"
      pathLength="1" strokeDasharray={`${note} 2`} />
    <circle data-subject-motion="visit-comparison" cx={54 + night * 592} cy="346" r="10" fill={cream} />
    <text x="54" y="395" fill={cream} fontSize="32" fontWeight="700">{visitLabels[focus]}</text>
  </g>;
}

const utilityLabels: Record<UtilityFocus, string> = {
  water: 'Arrivée d’eau',
  electricity: 'Alimentation électrique',
  meter: 'Relevé du compteur',
  evidence: 'Justificatif de raccordement',
  connection: 'Réseau, compteur, logement',
};

function UtilityDiagram({focus, progress}: {focus: UtilityFocus; progress: number}) {
  const flow = smooth((progress - .05) / .88);
  const marker = focus === 'water' || focus === 'electricity' ? 120 : focus === 'evidence' ? 578 : 350;
  return <g data-focus={focus}>
    <rect width="700" height="428" rx="34" fill={deep} stroke={subdued} strokeWidth="3" />
    <rect x="42" y="39" width="616" height="266" rx="18" fill="#112759" />
    <path d="M120 196H226L253 160H439L468 196H578" stroke={subdued} fill="none"
      strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    <path data-subject-motion="utility-flow" d="M120 196H226L253 160H439L468 196H578" stroke={orange}
      fill="none" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"
      pathLength="1" strokeDasharray={`${flow} 2`} />
    {[120, 350, 578].map((x, index) => <circle key={x} cx={x} cy={index === 1 ? 160 : 196} r="57"
      fill={blue} stroke={x === marker ? orange : cyan} strokeWidth={x === marker ? 6 : 3} />)}
    {focus === 'water'
      ? <path d="M120 159c-5 13-22 29-22 43a22 22 0 1 0 44 0c0-14-17-30-22-43z" fill={cyan} />
      : focus === 'electricity'
        ? <path d="M124 163l-29 39h22l-3 26 30-43h-22z" fill={orange} />
        : <path d="M98 177h44v16H98zm22 16v45m-23-16h45" fill="none" stroke={cyan} strokeWidth="6" />}
    <path d="M320 169a30 30 0 1 1 60 0 M326 159l-7-4m18-16-3-7m28 7 3-7m11 27 6-4"
      fill="none" stroke={cream} strokeWidth="5" strokeLinecap="round" />
    <path data-subject-motion="meter-needle" d="M350 169l0-22" stroke={orange} strokeWidth="5"
      strokeLinecap="round" transform={`rotate(${-56 + 111 * flow} 350 169)`} />
    <circle cx="350" cy="169" r="6" fill={orange} />
    {focus === 'evidence'
      ? <path d="M558 168h27l15 15v42h-42z M585 168v17h15 M566 196h25m-25 10h25m-25 10h16"
          fill="none" stroke={cream} strokeWidth="4" strokeLinejoin="round" />
      : <path d="m547 197 31-26 31 26m-55-4v34h48v-34m-33 33v-17h17v17"
          fill="none" stroke={cream} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
    <g fill={cream} fontSize="25" textAnchor="middle">
      <text x="120" y="284">Réseau</text>
      <text x="350" y="246">Compteur</text>
      <text x="578" y="284">{focus === 'evidence' ? 'Justificatif' : 'Logement'}</text>
    </g>
    <text x="46" y="385" fill={cream} fontSize="32" fontWeight="700">{utilityLabels[focus]}</text>
  </g>;
}

type PurchaseFocus = 'reference' | 'mandate' | 'payment' | 'dossier';
const purchaseCues: Cues<PurchaseFocus> = [
  [/\b(?:reference|identifi\w*|adresse exacte|retrouvez le bien)\b/u, 'reference'],
  [/\b(?:mandats?|mandat\w*|procuration|notaire|verifiez le vendeur)\b/u, 'mandate'],
  [/\b(?:paiements?|virements?|acomptes?|verse\w*|payer|signature)\b/u, 'payment'],
];
const purchaseLabels: Record<PurchaseFocus, string> = {
  reference: 'Référence du bien', mandate: 'Mandat et identité', payment: 'Paiement et signature',
  dossier: 'Les pièces du dossier',
};

function PurchaseDiagram({focus, progress}: {focus: PurchaseFocus; progress: number}) {
  const lift = smooth(progress / .7);
  const line = smooth((progress - .12) / .83);
  const row = focus === 'mandate' ? 229 : focus === 'payment' ? 283 : 175;
  return <g data-focus={focus}>
    <rect width="700" height="428" rx="34" fill={deep} stroke={subdued} strokeWidth="3" />
    <g transform="rotate(6 350 175)"><rect x="112" y="61" width="490" height="283" rx="21" fill={blue} /></g>
    <g data-subject-motion="dossier-document" transform={`translate(${27 * (1 - lift)} ${29 * (1 - lift)}) rotate(${-5 + 5 * lift} 350 175)`}>
      <rect x="101" y="42" width="490" height="286" rx="21" fill={cream} />
      <text x="137" y="93" fontSize="30" fontWeight="800" fill={deep}>DOSSIER DU BIEN</text>
      <path d="M141 115h333" stroke={blue} strokeWidth="3" />
      <g fill={blue} fontSize="26" fontWeight="600">
        <text x="153" y="158">Référence</text>
        <text x="153" y="212">Mandat</text>
        <text x="153" y="266">Paiement</text>
      </g>
      <path data-subject-motion="dossier-underline" d={`M150 ${row}h287`} stroke={orange} strokeWidth="9"
        strokeLinecap="round" pathLength="1" strokeDasharray={`${line} 2`} />
      <path d="M502 146h45m-45 54h45m-45 54h45" stroke={subdued} strokeWidth="6" strokeLinecap="round" />
    </g>
    <text x="50" y="387" fill={cream} fontSize="33" fontWeight="700">{purchaseLabels[focus]}</text>
  </g>;
}

type RentFocus = 'comparables' | 'terms' | 'agreement' | 'negotiation';
const rentCues: Cues<RentFocus> = [
  [/\b(?:compar\w*|annonces?|reference|similaires?)\b/u, 'comparables'],
  [/\b(?:accord|ecrit|confirmez|formalisez|signature|bail)\b/u, 'agreement'],
  [/\b(?:arguments?|propos\w*|justifiez|conditions?)\b/u, 'terms'],
];
const rentLabels: Record<RentFocus, string> = {
  comparables: 'Comparez des biens similaires',
  terms: 'Expliquez votre proposition',
  agreement: 'Confirmez les conditions par écrit',
  negotiation: 'De l’annonce à votre proposition',
};

function RentDiagram({focus, progress}: {focus: RentFocus; progress: number}) {
  const shuttle = smooth((progress - .12) / .76);
  const introduce = smooth(progress / .65);
  return <g data-focus={focus}>
    <rect width="700" height="428" rx="34" fill={deep} stroke={subdued} strokeWidth="3" />
    <rect x="36" y="40" width="285" height="236" rx="23" fill={blue} stroke={cyan} strokeWidth="4" />
    <g data-subject-motion="rent-proposal" transform={`translate(${22 * (1 - introduce)} ${30 * (1 - introduce)})`}>
      <rect x="379" y="40" width="285" height="236" rx="23" fill={cream} stroke={orange} strokeWidth="5" />
      <text x="409" y="98" fill={deep} fontSize="30" fontWeight="800">Proposition</text>
      <path d="M410 127h190m-190 30h150m-150 30h175" stroke={subdued} strokeWidth="7" strokeLinecap="round" />
      <path d={focus === 'agreement' ? 'M538 226l13 13 34-35 M498 247h105' : 'M410 224h180'}
        stroke={orange} fill="none" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"
        pathLength="1" strokeDasharray={`${shuttle} 2`} />
    </g>
    <text x="65" y="98" fill={cream} fontSize="30" fontWeight="800">Loyer annoncé</text>
    <path d="M65 127h190m-190 30h150m-150 30h175" stroke={cyan} strokeWidth="7" strokeLinecap="round" />
    <path d="M72 316h556" stroke={subdued} strokeWidth="7" strokeLinecap="round" />
    <path data-subject-motion="rent-comparison" d="M72 316h556" stroke={orange} strokeWidth="7"
      strokeLinecap="round" pathLength="1" strokeDasharray={`${shuttle} 2`} />
    <circle cx={72 + shuttle * 556} cy="316" r="13" fill={cream} />
    <text x="49" y="390" fill={cream} fontSize="32" fontWeight="700">{rentLabels[focus]}</text>
  </g>;
}

type EditorialAction = 'compare' | 'ask' | 'check' | 'record';
const actionCues: Cues<EditorialAction> = [
  [/\b(?:compar\w*|estimez|budget|couts?|prix|ecarts?)\b/u, 'compare'],
  [/\b(?:demand\w*|contact\w*|question\w*|echange\w*)\b/u, 'ask'],
  [/\b(?:ecrit|confirmez|conservez|recus?|sign\w*|attest\w*)\b/u, 'record'],
  [/\b(?:verifi\w*|control\w*|observ\w*|regard\w*|inspect\w*|examin\w*)\b/u, 'check'],
];
const actionLayouts: Record<EditorialAction, {label: string; path: string}> = {
  compare: {label: 'Éléments à comparer', path: 'M101 111h184v111H101z M415 111h184v111H415z M178 174h57 M469 174h57 M313 165h74 M373 149l14 16-14 16'},
  ask: {label: 'Question à poser', path: 'M94 103h279v132H213l-47 36v-36H94z M405 155h201v117H497l-33 30v-30h-59z M140 151h174 M140 183h114 M444 204h116 M444 236h76'},
  check: {label: 'Point à vérifier', path: 'M109 111h74m-74 0v65 M109 257v64h74m250 0h74v-64m0-81v-65h-74 M367 221a66 66 0 1 0-132 0 66 66 0 0 0 132 0zm-18 47 63 52'},
  record: {label: 'Trace à conserver', path: 'M201 92h225l58 57v164H201z M426 95v59h55 M240 174h178 M240 208h123 M240 242h90 M385 252l22 23 47-55'},
};
const actionByStep: Record<string, EditorialAction> = {step1: 'check', step2: 'compare', step3: 'record', takeaway: 'record'};

function GuidedDiagram({caption, segment, title, progress}: {
  caption?: string; segment: TipV11Segment; title: string; progress: number;
}) {
  const opening = segment.id === 'greeting' || segment.id === 'hook';
  const action = findCue(caption, actionCues) ?? findCue(segment.text, actionCues)
    ?? (opening ? findCue(title, actionCues) : actionByStep[segment.id]) ?? 'ask';
  const {label, path} = actionLayouts[action];
  const trace = smooth((progress - .04) / .87);
  return <g data-focus={action}>
    <rect width="700" height="428" rx="34" fill={deep} stroke={subdued} strokeWidth="3" />
    <path d={path} fill="none" stroke={cyan} strokeWidth="7" opacity=".44" strokeLinecap="round" strokeLinejoin="round" />
    <path data-subject-motion="guided-action" d={path} fill="none" stroke={orange} strokeWidth="7"
      pathLength="1" strokeDasharray={`${trace} 2`} strokeLinecap="round" strokeLinejoin="round" />
    <text x="50" y="387" fill={cream} fontSize="32" fontWeight="700">{label}</text>
  </g>;
}

export function AdviceSubjectVisual({story, title, segment, time, caption}: {
  story?: AdviceVisualStory;
  title: string;
  segment: TipV11Segment;
  time: number;
  caption?: string;
}) {
  const [left, top, right, bottom] = adviceSubjectBounds;
  const opening = segment.id === 'hook' || segment.id === 'greeting';
  const elapsed = progress((time - segment.start) / Math.max(.1, segment.end - segment.start));
  // Never use an empty establishing frame as a native thumbnail. Start the
  // drawing in its readable state, while the actual action still progresses.
  const stageProgress = opening && story ? .5 + elapsed*.5 : elapsed;
  let drawing: React.ReactNode;
  if (story === 'day-night-visit') {
    const focus = findCue(caption, visitCues) ?? findCue(segment.text, visitCues) ?? 'compare';
    drawing = <VisitDiagram progress={stageProgress} focus={focus} />;
  } else if (story === 'utility-connection') {
    const focus = findCue(caption, utilityCues) ?? findCue(segment.text, utilityCues)
      ?? findCue(title, utilityCues) ?? 'connection';
    drawing = <UtilityDiagram progress={stageProgress} focus={focus} />;
  } else if (story === 'remote-purchase') {
    const focus = findCue(caption, purchaseCues) ?? findCue(segment.text, purchaseCues) ?? 'dossier';
    drawing = <PurchaseDiagram progress={stageProgress} focus={focus} />;
  } else if (story === 'rent-negotiation') {
    const focus = findCue(caption, rentCues) ?? findCue(segment.text, rentCues) ?? 'negotiation';
    drawing = <RentDiagram progress={stageProgress} focus={focus} />;
  } else if (story === 'tap') {
    drawing = <FaucetEvidence t={time}/>;
  } else if (story) {
    const step = ({step1: 1, step2: 2, step3: 3, takeaway: 4} as Record<string, number>)[segment.id] ?? 0;
    drawing = <IllustratedScene topic={story} step={step} words={foldEditorialText(segment.text)}
      p={stageProgress} t={Math.max(0, time)} />;
  } else {
    drawing = <GuidedDiagram caption={caption} segment={segment} title={title} progress={stageProgress} />;
  }
  return <svg viewBox="0 0 700 428" width={right - left} height={bottom - top}
    style={{position: 'absolute', left, top}} data-advice-story={story ?? 'guided-step'} aria-hidden="true">{drawing}</svg>;
}

export function GeneralScene({title, segment, time, caption, story = classifyAdviceStory(title)}: {
  title: string; segment: TipV11Segment; time: number; caption?: string; story?: AdviceVisualStory;
}) {
  const elapsed = Math.max(0, time - segment.start);
  const steps: Record<string, number> = {step1: 1, step2: 2, step3: 3};
  const step = steps[segment.id] ?? (segment.id === 'takeaway' ? 3 : 0);
  const kicker = segment.id === 'takeaway' ? 'À RETENIR' : steps[segment.id] ? `ÉTAPE 0${step}` : 'CONSEILS JAMM IMMO';
  const opening = segment.id === 'greeting' || segment.id === 'hook';
  const heading = opening ? title : segment.text;
  const count = opening ? /^(\d+)\s+/u.exec(heading)?.[0] : undefined;
  // Body segments contain one complete sentence, up to 200 characters.
  const fontSize = heading.length <= 36 ? 79 : heading.length <= 60 ? 65
    : Math.max(44, Math.min(55, Math.floor(64 - heading.length * .1)));
  if (opening && story) return <>
    <div data-fit-region="tip-heading" data-illustrated-opening={story} style={{
      position:'absolute',left:64,top:377,width:896,color:cream,fontWeight:800,
      fontSize:heading.length>32?76:86,letterSpacing:-2.6,lineHeight:1.08,overflowWrap:'anywhere',
    }}>
      <div style={{display:'flex',alignItems:'center',gap:20,fontSize:31,letterSpacing:1.4,color:light,marginBottom:20}}>
        <div style={{height:7,width:64+61*smooth(elapsed/.75),borderRadius:4,background:orange}}/>
        CONSEILS JAMM IMMO
      </div>
      {count ? <><span style={{color:light}}>{count}</span>{heading.slice(count.length)}</> : heading}
    </div>
    <AdviceSubjectVisual story={story} title={title} segment={segment} time={time} caption={caption} />
  </>;
  return (
    <>
      <div style={{position: 'absolute', left: 64, top: 316, width: 896}}>
        <div style={{fontSize: 34, fontWeight: 600, letterSpacing: 1.4, color: muted, marginBottom: 24}}>{kicker}</div>
        <div data-fit-region="tip-heading" style={{
          fontSize, fontWeight: 800, lineHeight: 1.12, letterSpacing: -1.5,
          whiteSpace: 'normal', overflowWrap: 'anywhere',
        }}>{count ? <><span style={{color: light}}>{count}</span>{heading.slice(count.length)}</> : heading}</div>
        <div style={{height: 5, width: 135 + 145 * smooth(elapsed / .6), background: orange, marginTop: 35, borderRadius: 4}} />
      </div>
      <AdviceSubjectVisual story={story} title={title} segment={segment} time={time} caption={caption} />
    </>
  );
}

export function fitTipV11Caption(measure: (size: number) => number): boolean {
  for (let size = 49; size >= 30; size--) {
    if (measure(size) <= captionHeight) return true;
  }
  return false;
}

function TipCaption({text, fontsReady, sample, viewport, top, safeBounds, mask}: {
  text: string; fontsReady: boolean; sample?: {frame: number; cue: number; run: string};
  viewport: React.RefObject<HTMLDivElement>;
  top: number;
  safeBounds?: Bounds;
  mask: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [measurement, setMeasurement] = useState<{
    frame: number; cue: number; run: string; mask: string; card: Bounds; text: Bounds;
  }>();
  const sampleFrame = sample?.frame;
  const sampleCue = sample?.cue;
  const sampleRun = sample?.run;
  const {cancelRender} = useDelayRender();
  useLayoutEffect(() => {
    if (!fontsReady || !ref.current) return;
    const element = ref.current;
    // Character count misses wide words placed on a line of their own.
    // Measure the actual Poppins layout before capturing the frame.
    const fits = fitTipV11Caption(size => {
      element.style.fontSize = `${size}px`;
      return element.offsetHeight;
    });
    if (!fits) {
      cancelRender(new Error('Le sous-titre V11 ne tient pas dans la zone lisible.'));
      return;
    }
    const canvas = viewport.current?.getBoundingClientRect();
    const sampleRequested = sampleFrame !== undefined && sampleCue !== undefined && !!sampleRun;
    if (!canvas || (!sampleRequested && !safeBounds)) return;
    const card = pixelBounds(element.getBoundingClientRect(), canvas);
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = Array.from(range.getClientRects()).filter(line => line.width > 0 && line.height > 0)
      .map(line => pixelBounds(line, canvas));
    const validLines = lines.filter((line): line is Bounds => line !== null);
    if (!card || !validLines.length || validLines.length !== lines.length) {
      if (safeBounds) cancelRender(new Error('Cannot measure the destination caption'));
      return;
    }
    const textBounds = validLines.reduce(mergeBounds);
    if (safeBounds && (!containsBounds(safeBounds, card) || !containsBounds(card, textBounds))) {
      cancelRender(new Error('Subtitle exceeds its destination layout'));
      return;
    }
    if (sampleFrame !== undefined && sampleCue !== undefined && sampleRun) {
      setMeasurement({frame: sampleFrame, cue: sampleCue, run: sampleRun, mask,
        card, text: textBounds});
    }
  }, [cancelRender, fontsReady, text, sampleFrame, sampleCue, sampleRun, viewport, safeBounds, mask]);
  return (
    <div style={{position: 'absolute', left: 64, right: 120, top, display: 'flex', justifyContent: 'flex-start'}}>
      <div ref={ref} data-fit-region="caption" style={{
        fontSize: 49, lineHeight: 1.2, fontWeight: 700, whiteSpace: 'pre-line', background: navy,
        padding: '13px 20px', borderRadius: 15, borderLeft: `5px solid ${orange}`, maxWidth: '100%',
        overflowWrap: 'anywhere',
      }}>{text.replace(/ ([!?:;])/gu, '\u00a0$1')}</div>
      {sample && measurement?.frame === sample.frame && measurement.cue === sample.cue && measurement.run === sample.run
        && <Artifact filename={`${geometryArtifactDirectory(sample.run)}/frame-${sample.frame}.json`}
          content={JSON.stringify(measurement)} />}
    </div>
  );
}

// The approved French brief selects the assets and gestures. All timing and
// visible text come from the Wolof version. Reject mismatches before painting
// even the first frame, so an unreviewed French illustration cannot leak in.
export function wolofTerrainScenes({title, sourceTitle, segments, sourceSegments}: Pick<
  TipV11FrProps, 'title' | 'sourceTitle' | 'segments' | 'sourceSegments'
>) {
  const cover = sourceTitle && openingFor(sourceTitle, 'hook');
  const edition = wolofTips.find(row => row.titleFr === sourceTitle && row.titleWo === title);
  if (!sourceTitle || !cover || !edition || cover.kind !== edition.kind) {
    throw new Error('Wolof tips need the translated title of the registered source photo');
  }
  const order = ['greeting', 'hook', 'step1', 'step2', 'step3', 'takeaway', 'services', 'tools',
    'assistant', 'domain', 'contact', 'phone', 'socials', 'signature'];
  let previous = -1;
  let end = 0;
  for (const active of segments) {
    const index = order.indexOf(active.id);
    if (index <= previous || !active.text?.trim() || !Number.isFinite(active.start) || !Number.isFinite(active.end)
      || active.start < end || active.end <= active.start) {
      throw new Error(`Invalid Wolof scene or timing at ${active.id}`);
    }
    previous = index;
    end = active.end;
  }
  const shots = new Map<string, NonNullable<ReturnType<typeof terrainFor>>>();
  for (const pair of edition.segments) {
    const active = segments.find(segment => segment.id === pair.id);
    const originals = sourceSegments?.filter(segment => segment.id === pair.id);
    if (!active || active.text !== pair.wo || originals?.length !== 1 || originals[0].text !== pair.fr) {
      throw new Error(`Missing or mismatched Wolof translation for ${pair.id}`);
    }
    if (pair.id === 'hook') continue;
    const shot = terrainFor(sourceTitle, {...active, text: originals[0].text}, 'wo');
    if (!shot || shot.asset !== cover.asset || shot.locale !== 'wo') {
      throw new Error(`No matching Wolof shot for ${active.id}`);
    }
    shots.set(active.id, shot);
  }
  if (shots.size !== 4) throw new Error('Expected three Wolof steps and one takeaway');
  return {sourceTitle, shots};
}

export const TipV11Fr: React.FC<TipV11FrProps> = ({
  title, segments, captions, audio, assistantEnabled, phoneGroups, visualTopic, captionGeometryRunId, destination,
  locale = 'fr', sourceTitle, sourceSegments, outroVersion, terrainEdition,
}) => {
  const field = terrainEdition === 'field-v3';
  const wolof = React.useMemo(() => locale === 'wo' && (!field || wolofTips.some(row =>
    row.titleFr === sourceTitle && row.titleWo === title && row.segments.every(pair =>
      sourceSegments?.find(s => s.id === pair.id)?.text === pair.fr)))
    ? wolofTerrainScenes({title, sourceTitle, segments, sourceSegments}) : undefined,
  [field, locale, title, sourceTitle, segments, sourceSegments]);
  const layout = tipV11Layout(destination);
  const playback = tipV11Playback(destination);
  const captionMask = React.useMemo(() => tipV11CaptionMask(destination), [destination]);
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const viewport = useRef<HTMLDivElement>(null);
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const [fontHandle] = useState(() => delayRender('Load the V11 Poppins fonts'));
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    Promise.all(weights.map(weight => document.fonts.load(`${weight} 48px Poppins`))).then(
      fonts => {
        if (fonts.some(result => !result.length)) {
          cancelRender(new Error('The V11 Poppins fonts did not load'));
          return;
        }
        setFontsReady(true);
      },
      error => cancelRender(error),
    );
  }, [cancelRender]);
  useLayoutEffect(() => {
    if (fontsReady) continueRender(fontHandle);
  }, [continueRender, fontHandle, fontsReady]);

  const time = frame / fps;
  const active = segments.reduce<TipV11Segment | undefined>(
    (previous, segment) => segment.start <= time ? segment : previous, segments[0],
  );
  const captionIndex = captions.findIndex(cue => time >= cue.start && time < cue.end);
  const caption = captions[captionIndex];
  // Titles are the primary editorial brief. Short curiosity headlines may
  // omit the subject, in which case use the spoken hook, never the CTA.
  const story = classifyAdviceStory(title) ?? (visualTopic === 'water' ? undefined
    : classifyAdviceStory(segments.find(segment => segment.id === 'hook')?.text ?? ''));
  const geometrySample = captionGeometryRunId && caption && captionSampleFrames(caption, durationInFrames).includes(frame)
    ? {frame, cue: captionIndex, run: captionGeometryRunId} : undefined;
  const outro = segments.find(segment => segment.id === (assistantEnabled ? 'assistant' : 'domain'))
    ?? segments.find(segment => segment.id === 'domain');
  const signature = segments.find(segment => segment.id === 'signature');
  const showSignature = Boolean(signature && time >= signature.start);
  const brief = locale === 'fr' ? title : sourceTitle;
  if (!brief || (locale !== 'fr' && (!sourceSegments || title === brief))) {
    throw new Error('Missing source or localized brief');
  }
  const source = locale === 'fr' ? active : sourceSegments?.find(s => s.id === active?.id);
  const photo = !outro || time < outro.start ? openingFor(brief, active?.id) : undefined;
  const terrain = active && source && (!outro || time < outro.start)
    ? (wolof ? wolof.shots.get(active.id) : terrainFor(brief, {...active,text:source.text},locale)) : undefined;
  const contextual = field && active && !photo && !terrain &&
    (!outro || time < outro.start) ? fieldStory(brief, source?.text ?? brief, active.id,locale) : undefined;
  let scene: React.ReactNode = null;
  let sceneScale = 1;
  if (outro && time >= outro.start) {
    scene = <TipV11Outro locale={locale} time={time} segments={segments} start={outro.start} end={durationInFrames / fps}
      assistantEnabled={assistantEnabled} phoneGroups={phoneGroups} compactSocials={destination !== undefined}
      headingOffset={playback.sceneOffset} />;
  } else if (active && !photo && !terrain && !contextual) {
    // Hold the current drawing across pauses between voice sections.
    const visualTime = Math.max(active.start, Math.min(time, active.end - .001));
    if (active.id === 'services') {
      scene = <ServicesScene locale={locale} t={visualTime} start={active.start} end={active.end} />;
    } else if (active.id === 'tools') {
      scene = <ToolsScene locale={locale} outroVersion={outroVersion} t={visualTime} start={active.start} end={active.end} />;
    } else if (wolof) {
      throw new Error(`Unsupported Wolof scene ${active.id}`);
    } else {
      const sceneProgress = progress((visualTime - active.start) / Math.max(.1, active.end - active.start));
      const water = visualTopic === 'water' && (!story || (story === 'tap' && !['greeting','hook'].includes(active.id))) ? WaterIllustration({
        id: active.id, text: active.text, progress: sceneProgress,
        caption: caption?.text, captionElapsed: caption ? time - caption.start : undefined,
      }) : null;
      if (water) sceneScale = playback.waterScale;
      scene = water ?? <GeneralScene title={title} segment={active} time={visualTime} caption={caption?.text} story={story} />;
    }
    if (playback.sceneOffset) {
      scene = <AbsoluteFill style={{transformOrigin: '512px 315px',
        transform: `translateY(${playback.sceneOffset}px) scale(${sceneScale})`}}>{scene}</AbsoluteFill>;
    }
  }

  return (
    <AbsoluteFill ref={viewport} style={{fontFamily: 'Poppins, sans-serif', color: cream, background: '#062B73', overflow: 'hidden'}}>
      <style>{fontCss() + '*{box-sizing:border-box}[data-wo-headline]::first-line{color:#ffad4d}'}</style>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 65% 35%,#0B46B6 0%,#062B73 58%,#041D4C 100%)'}} />
      {photo && <AdvicePhotoOpening cover={photo} time={time} compact={destination === 'tiktok'}
        title={title} locale={locale} fontsReady={fontsReady} />}
      {contextual && active && <AdviceFieldStory story={contextual} title={title} locale={locale}
        elapsed={Math.max(0,time-active.start)} duration={active.end-active.start}
        compact={destination === 'tiktok'} fontsReady={fontsReady}/>}
      {terrain && active && <AdviceTerrain shot={terrain} time={time} segment={active} destination={destination}/>}
      <AbsoluteFill style={{transform: `translate(${layout.left}px, ${layout.top}px) scale(${layout.scale})`,
        transformOrigin: 'top left'}}>
        <Header signature={showSignature} top={playback.headerTop} />
        {scene}
        {caption && <TipCaption text={caption.text} fontsReady={fontsReady} sample={geometrySample} viewport={viewport}
          top={layout.captionTop} safeBounds={destination ? captionMask.bounds : undefined} mask={captionMask.id} />}
      </AbsoluteFill>
      {/* Terrain uses the live chapter line in the lower third. Keep the
          perimeter rail solely on illustrated scenes, away from the photo. */}
      {!photo && !terrain && !contextual && <ProgressFrame destination={destination} value={progress(frame / Math.max(1, durationInFrames - 1))} />}
      {audio && <Audio src={staticFile(audio)} />}
    </AbsoluteFill>
  );
};

export const tipV11StudioProps: TipV11FrProps = {
  title: 'Les bonnes questions avant une visite',
  durationInFrames: 120,
  audio: '',
  captions: [],
  segments: [{id: 'hook', start: 0, end: 4, text: 'Les bonnes questions avant une visite'}],
  assistantEnabled: false,
  visualTopic: 'general',
};
