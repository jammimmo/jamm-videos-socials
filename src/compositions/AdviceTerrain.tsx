import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {fieldAction, FieldMarks, isFieldKind, localizeFieldAction} from './AdviceFieldMarks';
import type {TipLocale} from './TipTerrainLabels';
import {openingFor} from './AdvicePhotoOpening';
import {tipV11Playback, tipV11CaptionMask, type TipV11Destination} from './tip-v11-caption-geometry';

type Segment = {id: string; start: number; end: number; text: string};
type Detail = 'bills' | 'power' | 'seal' | 'handle' | 'paint' | 'sash' | 'recap'
  | 'furnish' | 'monthly' | 'sum' | 'balance';
type Shot = {
  cue: RegExp; detail: Detail; label: [string, string];
  // x, y, zoom of the reviewed 1080×1620 background. The camera is fixed
  // inside each cut. Only the instructional graphics move over the object.
  camera: [number, number, number];
};
const shots: Record<'clim'|'vente'|'meuble', Record<string, Shot>> = {
  clim: {
    step1: {cue:/\bfactures?\b/u, detail:'bills', label:['Comparez','les factures'], camera:[0,8,1]},
    step2: {cue:/\bpuissance\b/u, detail:'power', label:['Vérifiez','la puissance'], camera:[-128,-100,1.2]},
    step3: {cue:/\bjoints?\b/u, detail:'seal', label:['Inspectez','les joints'], camera:[-1512,-360,2.4]},
    takeaway: {cue:/\b(?:loyer|facture)\b/u, detail:'recap', label:['Comparez','le coût total'], camera:[0,8,1]},
  },
  vente: {
    step1: {cue:/\bpoignees?\b/u, detail:'handle', label:['Testez','les poignées'], camera:[-60,32,1.23]},
    step2: {cue:/\bpeinture\b/u, detail:'paint', label:['Observez','la peinture'], camera:[-4,-360,2.52]},
    step3: {cue:/\b(?:fenetres?|battants?)\b/u, detail:'sash', label:['Refermez','les fenêtres'], camera:[-969,82,1.9]},
    takeaway: {cue:/\b(?:etat|defauts?)\b/u, detail:'recap', label:['Notez','les défauts'], camera:[0,134,1]},
  },
  meuble: {
    step1: {cue:/\b(?:ach\w*|equip\w*|mobilier|meubles)\b/u, detail:'furnish', label:['L’achat','des meubles'], camera:[-56,-223,1.12]},
    step2: {cue:/\b(?:loyers?|mois|mensuel\w*)\b/u, detail:'monthly', label:['Le loyer','chaque mois'], camera:[-252,-47,1.26]},
    step3: {cue:/\b(?:compar\w*|couts? totaux|total)\b/u, detail:'sum', label:['Calculez','le coût total'], camera:[-84,-27,1.1]},
    takeaway: {cue:/\b(?:besoins?|budget|choix)\b/u, detail:'balance', label:['À vous','de choisir'], camera:[0,56,1]},
  },
};

const english: Record<Detail, [string,string]> = {
  bills:['Compare','the bills'], power:['Check','the power'], seal:['Check','the seals'],
  handle:['Test','the handles'], paint:['Check','the paint'], sash:['Close','the windows'],
  recap:['Take','notes'], furnish:['Buying','furniture'], monthly:['Monthly','rent'],
  sum:['Add up','the costs'], balance:['Choose','what fits'],
};
const wolof: Record<Detail, [string,string]> = {
  bills:['Méngaleel','faktiir yi'], power:['Xoolal','doole bi'], seal:['Xoolal','jowe yi'],
  handle:['Nattal','kàpp yi'], paint:['Xoolal','pentiir bi'], sash:['Tëjal','palanteer yi'],
  recap:['Bindal','li nga gis'],
  furnish: ['Jënd','meebal yi'],
  monthly: ['Luye bi','weer wu nekk'],
  sum: ['Booleel','li ngay fay'],
  balance: ['Tànnal','li la gënal'],
};

// Select the drawing from the approved source cue. Locale only controls
// what is printed. Never fall back to French labels for a Wolof track.
export function terrainFor(title: string, segment: Segment, locale:TipLocale='fr') {
  const cover = openingFor(title, 'hook');
  if (!cover || !/^(?:step[123]|takeaway)$/u.test(segment.id)) return;
  const words = segment.text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const number = segment.id === 'takeaway' ? 0 : Number(segment.id.slice(-1));
  if (isFieldKind(cover.kind)) {
    const original = fieldAction(cover.kind,words,segment.id);
    if (!original) return;
    const field = localizeFieldAction(original,locale);
    return {asset:cover.asset, kind:cover.kind, number, field, locale, detail:'field' as const,
      label:field.label, camera:[0,56,1] as const};
  }
  if (cover.kind !== 'clim' && cover.kind !== 'vente' && cover.kind !== 'meuble') return;
  const shot = shots[cover.kind][segment.id];
  if (!shot.cue.test(words)) return;
  const label = locale==='wo' ? wolof[shot.detail] : locale==='en' ? english[shot.detail] : shot.label;
  if (!label) return;
  return {...shot, label, asset:cover.asset, kind:cover.kind, number, locale};
}

type Scene = NonNullable<ReturnType<typeof terrainFor>>;
const amber = '#ffad4d', white = '#fff3df', ink = '#06204a';
const ease = (p: number) => {
  const t = Math.max(0,Math.min(1,p));
  return t*t*(3-2*t);
};

function Meter({t}: {t:number}) {
  return <g transform="translate(452 690)">
    <circle r="111" fill={ink} stroke={white} strokeWidth="5" />
    <path d="M-78 14a78 78 0 0 1 156 0" fill="none" stroke="#bde8ff" strokeWidth="12" strokeDasharray="11 10"/>
    <g data-motion="needle" transform={`rotate(${-48+60*(1-Math.cos(t*2.6))})`}>
      <path d="M-9 0L0 -72L9 0Z" fill={amber}/><circle r="11" fill={white}/>
    </g>
    <text y="70" fontSize="48" fontWeight="800" fill={white} textAnchor="middle">W</text>
    {[-1,0,1].map(i => <path key={i} d={`M${i*125} 177q12 32 -8 67t-5 70`}
      fill="none" stroke="#bde8ff" strokeWidth="9" pathLength="1" strokeLinecap="round"
      strokeDasharray=".46 .54" strokeDashoffset={-(t*.75+i*.1)%1}/>)}
  </g>;
}

function Bills({t,p}: {t:number;p:number}) {
  return <g>
    {[0,1].map(i => <g key={i} data-motion="period" transform={`translate(${355+i*271} ${735+(1-ease(p*4-i*.3))*60}) rotate(${(i ? 1 : -1)*(4+2*Math.cos(t*1.6))})`}>
      <rect x="-117" y="-151" width="234" height="306" rx="18" fill={white} stroke={ink} strokeWidth="7"/>
      <g transform="translate(-81 -108)" fill="none" stroke={ink} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M0 0h48v43H0z M0 15h48M11-9V5M37-9V5M79 10h79M79 35h54"/>
        <path d="M0 92h159M0 127h131M0 162h147M0 197h74" stroke="#4e709e"/>
        <path d={`M-7 ${92+35*(1+Math.sin(t*1.9))}h173`} stroke="#ff8117" strokeWidth="23" opacity=".68"/>
      </g>
    </g>)}
    <path d="M396 945H581M418 922l-23 23 23 23M558 922l23 23-23 23" stroke={amber}
      strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray={`${ease(p*2)} 2`}/>
  </g>;
}

// The settee repeats the diamond motif on the actual cushion. No invented
// prices or implied savings: the comparison depends on the viewer's lease.
function Settee({assembly = 1}: {assembly?:number}) {
  return <g stroke={ink} strokeWidth="9" strokeLinejoin="round" strokeLinecap="round">
    <path d="M-88 48v21m176 0V48" strokeWidth="15"/>
    {[-1,1].map(side => <g key={side} transform={`translate(${side*47} ${-55*(1-assembly)})`}>
      <rect x="-47" y="-65" width="94" height="93" rx="21" fill="#4580d4"/>
    </g>)}
    <g transform={`translate(53 ${-17-55*(1-assembly)}) rotate(${12*assembly})`}>
      <rect x="-28" y="-28" width="56" height="56" rx="7" fill={amber}/>
      <path d="M-13 0L0-13 13 0 0 13Z" fill={white} strokeWidth="6"/>
    </g>
    <rect x="-95" y="5" width="190" height="44" rx="12" fill="#8bd6fa"/>
    {[-1,1].map(side => <rect key={side} x={side*(99+33*(1-assembly))-18} y="-15" width="36" height="67" rx="14" fill="#4580d4"/>)}
  </g>;
}

function RentCalendar({t}: {t:number}) {
  const flip = ease((t%2-.86)/.75);
  return <g stroke={ink} strokeWidth="9" strokeLinejoin="round" strokeLinecap="round">
    <rect x="-92" y="-75" width="184" height="158" rx="15" fill={white}/>
    <path d="M-92-27v-33q0-15 15-15H77q15 0 15 15v33Z" fill={amber}/>
    <path d="M-49-60v-29M49-60v-29" strokeWidth="12"/>
    {[-1,0,1].map(i=><path key={i} d={`M${i*49} 9v2m0 31v2`} strokeWidth="19" stroke="#4774b2"/>)}
    <g data-motion="turn-month" transform={`translate(0 -25) scale(1 ${1-flip})`}>
      <path d="M-85 2H85V96H-85Z" fill={white} stroke="none"/>
      <path d="M-44 46L-6 76 44 23" fill="none" stroke={ink} strokeWidth="16"/>
      <path d="M-83 95H83" stroke="#4774b2" strokeWidth="6"/>
    </g>
  </g>;
}

export function TerrainMarks({shot,t,p}: {shot: Scene; t:number; p:number}) {
  if (shot.detail === 'field') return <FieldMarks detail={shot.field.detail} p={p} t={t}/>;
  const {detail} = shot;
  const wave = (1-Math.cos(t*2.4))/2;
  if (detail === 'furnish') return <g data-motion="furnish">
    <g transform="translate(400 748) scale(1.45)"><Settee assembly={ease(p*2.8)}/></g>
    <g transform={`translate(${668+54*(1-ease(p*3))} 631)`} stroke={ink} strokeWidth="10" strokeLinejoin="round">
      <path d="M0 0V205m-45 0h90" strokeLinecap="round"/>
      <path d="M-45 14L-97 147H97L45 14Z" fill={amber} opacity={ease(p*4-1)*(.34+.42*wave)} stroke="none"/>
      <path d="M-48-58H48L69 21H-69Z" fill={amber}/>
      <path d="M-31-40L-40 3M0-40V3M31-40L40 3" stroke={white} strokeWidth="6"/>
    </g>
  </g>;
  if (detail === 'monthly') return <g data-motion="monthly-rent">
    <g transform="translate(462 696) scale(1.69)"><RentCalendar t={t}/></g>
    <g transform={`translate(614 ${786-16*wave})`} stroke={ink} strokeWidth="9">
      <circle r="73" fill={amber}/><circle r="53" fill="none" strokeWidth="5"/>
      <path d="M-36-5L0-34 36-5M-24-13V24H24V-13" strokeLinejoin="round" strokeLinecap="round" fill="none"/>
    </g>
  </g>;
  if (detail === 'sum') return <g data-motion="total-expenses">
    <g transform={`translate(${276+24*ease(3*p)} 669)`}><Settee/></g>
    <g transform={`translate(${701-24*ease(3*p)} 669)`}><RentCalendar t={t}/></g>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {[ink,amber].map((stroke,i)=><g key={stroke} stroke={stroke} strokeWidth={i?13:27}>
        <path d="M454 669h68m-34-34v68"/>
        <path d="M194 855H780" pathLength="1" strokeDasharray={`${ease(p*1.25)} 2`}/>
      </g>)}
    </g>
    <g fontSize="48" textAnchor="middle" fontWeight="700" fill={white} stroke={ink} strokeWidth="10" paintOrder="stroke">
      <text x="300" y="820">{shot.locale==='wo' ? 'Meebal' : shot.locale==='en' ? 'Furniture' : 'Mobilier'}</text>
      <text x="677" y="820">{shot.locale==='wo' ? 'Luye' : shot.locale==='en' ? 'Rent' : 'Loyers'}</text>
    </g>
  </g>;
  if (detail === 'balance') {
    const tilt = Math.sin(t*2.5)*28*(1-ease(p));
    return <g data-motion="compare-options" transform="translate(485 716)" strokeLinecap="round" strokeLinejoin="round">
      <path d="M0-150V161m-97 2H97" stroke={ink} strokeWidth="35"/>
      <path d={`M-187 ${-98+tilt}L187 ${-98-tilt}`} stroke={ink} strokeWidth="28"/>
      <circle cy="-98" r="23" fill={amber} stroke={ink} strokeWidth="9"/>
      {[-1,1].map(side=><g key={side} transform={`translate(${side*187} ${-side*tilt})`}>
        <path d="M-113 86L0-98 113 86Z" fill="none" stroke={ink} strokeWidth="8"/>
        <g transform="translate(0 31) scale(.68)">{side===-1?<Settee/>:<RentCalendar t={t}/>}</g>
        <path d="M-116 86H116Q92 133 0 133T-116 86Z" fill={amber} stroke={ink} strokeWidth="8"/>
      </g>)}
    </g>;
  }
  if (detail === 'bills') return <Bills t={t} p={p}/>;
  if (detail === 'power') return <Meter t={t}/>;
  if (detail === 'recap') return <g transform="translate(259 907)">
    {[0,1,2].map(i => <g key={i} transform={`translate(${215*i} 0)`}>
      <circle r="57" fill={ink} stroke={amber} strokeWidth="5" />
      <path data-motion="check" d="M-24 0l17 17 33-36" stroke={white} fill="none" strokeWidth="10"
        strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray={`${ease((p-i*.29)*3.2)} 2`}/>
    </g>)}
  </g>;
  if (detail === 'seal') return <g>
    <path d="M746 508V940" stroke={ink} strokeWidth="19" fill="none"/>
    <path data-motion="joint" d="M746 508V940" stroke={amber} strokeWidth="10"
      strokeDasharray="35 16" strokeDashoffset={-t*45}/>
    {[0,1,2].map(i => <path key={i} d={`M807 ${593+i*115}c-139 -34 -206 70 -368 35l31 -19m-31 19 22 33`}
      fill="none" stroke={white} strokeWidth="9" pathLength="1" strokeLinecap="round" strokeLinejoin="round"
      strokeDasharray=".64 .36" strokeDashoffset={-(t*.55+i*.17)%1}/>)}
  </g>;
  if (detail === 'sash') return <g transform="translate(552 737)" strokeWidth="8" strokeLinejoin="round">
    <rect x="-158" y="-179" width="316" height="358" rx="5" fill={ink} fillOpacity=".56" stroke={white}/>
    <path data-motion="casement" d={`M-149 -169L${145-129*wave} ${-169-47*wave}v${338+94*wave}L-149 169Z`}
      fill="#7fd4ff" fillOpacity=".36" stroke={amber}/>
    <path d={`M${115-129*wave} -20v44`} stroke={white} strokeLinecap="round"/>
  </g>;
  if (detail === 'paint') return <g transform="translate(403 648)" fill="none">
    <circle r="136" stroke={ink} strokeWidth="11"/>
    <circle r="136" stroke={amber} strokeWidth="6" strokeDasharray="53 12" transform={`rotate(${16*t})`}/>
    <path data-motion="scan" d={`M-100 ${-85+170*wave}h200`} stroke={white} strokeWidth="10" strokeLinecap="round"/>
    <path d="M96 96l104 111" stroke={amber} strokeWidth="28" strokeLinecap="round"/>
  </g>;
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="211" cy="701" r={63+13*wave} stroke={white} strokeWidth="6" strokeDasharray="24 12"/>
    <path d="M666 529Q749 680 666 854M645 807l21 47 49-18M645 576l21-47 49 18"
      stroke={ink} strokeWidth="19"/>
    <path d="M666 529Q749 680 666 854M645 807l21 47 49-18M645 576l21-47 49 18"
      stroke={amber} strokeWidth="9"/>
    <circle data-motion="handle" cx={666+166*wave*(1-wave)} cy={529+325*wave} r="15" fill={white} stroke={ink} strokeWidth="5"/>
  </g>;
}

export function terrainLabelBounds(destination?:TipV11Destination) {
  const [left,,right] = tipV11Playback(destination).bounds;
  const bottom = tipV11CaptionMask(destination).bounds[1]-41;
  return [left+14,bottom-262,right-12,bottom] as const;
}

export function AdviceTerrain({shot, time, segment, destination}: {
  shot:Scene; time:number; segment:Segment; destination?:TipV11Destination;
}) {
  const [x,y,zoom] = shot.camera;
  const t = Math.max(0,time-segment.start);
  const p = Math.min(1,t/Math.max(.1,segment.end-segment.start));
  const [left,top,right] = terrainLabelBounds(destination);
  return <AbsoluteFill data-terrain={shot.detail} style={{background:'#051731'}}>
    <Img src={staticFile('tip-v11/'+shot.asset)} style={{position:'absolute',left:x,top:y,width:1080*zoom,height:1620*zoom}}/>
    <AbsoluteFill style={{background:'linear-gradient(180deg,#051731 0px 136px,rgba(5,23,49,.48) 345px,transparent 540px,transparent 840px,rgba(4,22,49,.90) 1080px,#051731 1490px)'}}/>
    <svg width="1080" height="1920" style={{position:'absolute',inset:0}} aria-hidden>
      <TerrainMarks shot={shot} t={t} p={p}/>
    </svg>
    <div data-fit-region="terrain" style={{position:'absolute',left,top,width:right-left,whiteSpace:'nowrap',
      fontWeight:800,fontSize:destination==='tiktok'?77:83,lineHeight:1.07,letterSpacing:-2.6,color:white}}>
      <div style={{display:'flex',gap:18,alignItems:'center',height:55,marginBottom:13,fontSize:34,fontWeight:700,letterSpacing:1}}>
        {shot.number ? <span>{shot.number} / 3</span> : shot.locale==='wo' ? 'FÀTTALIKUL' : shot.locale==='en' ? 'TAKEAWAY' : 'À RETENIR'}
        <div style={{width:145,height:6,background:'#476791'}}><div style={{width:145*p,height:6,background:'#ff8417'}}/></div>
      </div>
      {shot.label[0]}<br/><span style={{color:amber}}>{shot.label[1]}</span>
    </div>
  </AbsoluteFill>;
}
