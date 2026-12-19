import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {fieldAction, FieldMarks, isFieldKind} from './AdviceFieldMarks';
import {openingFor} from './AdvicePhotoOpening';
import {tipV11Playback, tipV11CaptionMask, type TipV11Destination} from './tip-v11-caption-geometry';

type Segment = {id: string; start: number; end: number; text: string};
type Detail = 'bills' | 'power' | 'seal' | 'handle' | 'paint' | 'sash' | 'recap';
type Shot = {
  cue: RegExp; detail: Detail; label: [string, string];
  // x, y, zoom of the reviewed 1080×1620 background. The camera is fixed
  // inside each cut. Only the instructional graphics move over the object.
  camera: [number, number, number];
};
const shots: Record<'clim'|'vente', Record<string, Shot>> = {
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
};

// A recycled title is insufficient to select a shot. When the copy changes
// return to the illustrated scene driven by the spoken words for this step.
export function terrainFor(title: string, segment: Segment) {
  const cover = openingFor(title, 'hook');
  if (!cover || !/^(?:step[123]|takeaway)$/u.test(segment.id)) return;
  const words = segment.text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const number = segment.id === 'takeaway' ? 0 : Number(segment.id.slice(-1));
  if (isFieldKind(cover.kind)) {
    const field = fieldAction(cover.kind,words);
    return {asset:cover.asset, kind:cover.kind, number, field, detail:'field' as const,
      label:field.label, camera:[0,56,1] as const};
  }
  if (cover.kind !== 'clim' && cover.kind !== 'vente') return;
  const shot = shots[cover.kind][segment.id];
  if (!shot.cue.test(words)) return;
  return {...shot, asset:cover.asset, kind:cover.kind, number};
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

export function TerrainMarks({shot,t,p}: {shot: Scene; t:number; p:number}) {
  if (shot.detail === 'field') return <FieldMarks detail={shot.field.detail} p={p} t={t}/>;
  const {detail} = shot;
  const wave = (1-Math.cos(t*2.4))/2;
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
        {shot.number ? <span>{shot.number} / 3</span> : 'À RETENIR'}
        <div style={{width:145,height:6,background:'#476791'}}><div style={{width:145*p,height:6,background:'#ff8417'}}/></div>
      </div>
      {shot.label[0]}<br/><span style={{color:amber}}>{shot.label[1]}</span>
    </div>
  </AbsoluteFill>;
}
