import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';

import photos from './advice-terrain.json';
import type {TipLocale} from './TipTerrainLabels';

// Master video, destination renders and native covers share one audited photo
// registry. The title match is exact, even for similar subjects.
type Photo = typeof photos[number];
const covers = new Map(photos.map(photo => [photo.title, photo]));

export function openingFor(title: string, segment?: string) {
  if (segment !== 'greeting' && segment !== 'hook') return undefined;
  const key = title.normalize('NFC').replace(/\s+/gu, ' ').trim();
  return covers.get(key);
}

// This layer uses raster coordinates, under the shared header, captions and
// progress line. The opening is complete at t=0, even before the voice starts.
type OpeningProps = {
  cover: Photo;
  time: number;
  compact?: boolean;
  locale?: TipLocale;
  title?: string;
  fontsReady?: boolean;
};

export function AdvicePhotoOpening(props: OpeningProps) {
  const {cover} = props;
  const y = cover.kind === 'clim' ? 8 : cover.kind === 'vente' ? 134 : 0;
  return <AbsoluteFill data-opening={cover.kind} style={{background:'#051731'}}>
    <Img src={staticFile('tip-v11/' + cover.asset)} style={{
      width:1080, height:1620, position:'absolute', top:y, left:0,
    }} />
    <PhotoGraphics {...props}/>
  </AbsoluteFill>;
}

// The translated headline is not split at the French line breaks. Once the
// fonts are loaded, fit the complete headline above the destination captions.
const useTitleLayout = typeof document === 'undefined' ? React.useEffect : React.useLayoutEffect;
export function LocalizedHeadline({title, compact, time, fontsReady = true, locale}: Omit<OpeningProps,'cover'>) {
  const ref = React.useRef<HTMLDivElement>(null);
  const maxSize = compact ? 81 : 89;
  const maxHeight = compact ? 254 : 303;
  useTitleLayout(() => {
    const el = ref.current;
    if (!fontsReady || !el) return;
    for (let size = maxSize; size >= 44; size--) {
      el.style.fontSize = `${size}px`;
      if (el.offsetHeight <= maxHeight && el.scrollWidth <= el.clientWidth) return;
    }
    throw new Error('Localized title exceeds the photo safe area');
  }, [fontsReady, title, maxSize, maxHeight]);
  return <div data-fit-region="opening" lang={locale} style={{position:'absolute',left:150,top:972,width:669,
    fontWeight:800,color:'#fff3df',textShadow:'0 4px 18px rgba(0,10,28,.25)'}}>
    <div data-wo-headline="" ref={ref} style={{fontSize:maxSize,lineHeight:1.08,letterSpacing:'-.035em',
      textWrap:'balance'}}>{title}</div>
    <div style={{marginTop:15,background:'#ff8417',height:7,borderRadius:5,width:65+70*Math.min(1,time)}}/>
  </div>;
}

// Coordinates are tied to the reviewed 1080 × 1620 photos. Animate the
// point of interest itself without shifting the photo under the overlays.
function OpeningGesture({cover, time}: {cover: Photo; time: number}) {
  const amber = '#ffad4d';
  const ink = '#06204a';
  const wave = .5 - .5 * Math.cos(time * 2.1);
  const mark = {fill:'none',stroke:amber,strokeLinecap:'round',strokeLinejoin:'round'} as const;
  if (cover.kind === 'rue') return <g data-motion="street-lamp">
    <defs>
      <linearGradient id="opening-street-light" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#fff3df" stopOpacity=".64"/>
        <stop offset="1" stopColor={amber} stopOpacity=".09"/>
      </linearGradient>
    </defs>
    <path d="M556 302 493 887Q659 926 841 887L597 294Z"
      fill="url(#opening-street-light)" opacity={.58+.41*wave}/>
    <ellipse cx="576" cy="296" rx="31" ry="9" fill="#fff3df" transform="rotate(-16 576 296)"/>
    <g {...mark} strokeWidth="7" opacity={.74+.25*wave}>
      {[-21,5,31].map(angle => <path key={angle} d="M576 346v72"
        transform={`rotate(${angle} 576 296)`} pathLength="1" strokeDasharray={`${.43+.57*wave} 2`}/>)}
    </g>
  </g>;
  if (cover.kind === 'trajet') return <g data-motion="commute-timer" transform="translate(202 687)" {...mark}>
    <path d="M-16-94H16M0-92V-73M52-55l13-13" stroke={ink} strokeWidth="19"/>
    <circle r="76" fill={ink} fillOpacity=".92" strokeWidth="6"/>
    <path d="M0-54A54 54 0 1 1 -54 0" pathLength="1" stroke="#fff3df"
      strokeWidth="8" strokeDasharray={`${.13+.83*wave} 2`}/>
    <path d="M0 9V-46" strokeWidth="8" transform={`rotate(${35+221*wave})`}/>
    <circle r="8" fill={amber}/>
    {[0,1,2].map(i=><path key={i} d="m-10-12 12 12-12 12" strokeWidth="8"
      transform={`translate(${111+i*37} 0)`} opacity={.64+.36*Math.cos(time*4-i*1.4)}/>)}
  </g>;
  if (cover.kind === 'terrain') return <g data-motion="survey-cord" {...mark}>
    <path d="M572 762 966 548" stroke={ink} strokeOpacity=".76" strokeWidth="12"/>
    <path d="M572 762 966 548" strokeWidth="7" pathLength="1" strokeDasharray={`${.25+.75*wave} 2`}/>
    <path d="M437 739H394V781M551 884H601V843M394 843V884H437"
      strokeWidth="8" transform={`translate(500 812) scale(${1.08-.08*wave}) translate(-500 -812)`}/>
  </g>;
  if (cover.kind === 'plafond') {
    const edge = 'M301 580q64 31 116 34q48 0 43 39q84 30 203 15l62-23q52-4 59 26';
    return <g data-motion="ceiling-trace" {...mark}>
      <path d={edge} stroke={ink} strokeOpacity=".6" strokeWidth="12"/>
      <path d={edge} strokeWidth="7" pathLength="1" strokeDasharray=".08 .04" strokeDashoffset={-time*.055}/>
      <g transform={`translate(${373+280*wave} ${607+64*Math.sin(wave*2.1)})`}>
        <path d="M-76 76l-82 82" stroke={ink} strokeWidth="28"/>
        <circle r="105" stroke={ink} strokeWidth="14"/>
        <circle r="105" strokeWidth="7"/>
        <path d="M-76 76l-82 82" strokeWidth="14"/>
      </g>
    </g>;
  }
  if (cover.kind === 'preavis') return <g data-motion="notice-date" {...mark}>
    <path d="M224 788Q279 537 663 559" stroke={ink} strokeWidth="15" strokeOpacity=".65"/>
    <path d="M224 788Q279 537 663 559" strokeWidth="8" pathLength="1"
      strokeDasharray=".04 .035" strokeDashoffset={-.12*time}/>
    <circle cx="224" cy="788" r="14" fill={ink} strokeWidth="7"/>
    <g transform="translate(725 554)">
      <rect x="-72" y="-56" width="144" height="121" rx="13" fill="#fff3df" stroke={ink} strokeWidth="8"/>
      <path d="M-68-19H68M-36-73v33M36-73v33" stroke={ink} strokeWidth="10"/>
      {[0,1,2].map(i=><circle key={i} cx={(i-1)*38} cy="22" r="8" fill={ink} stroke="none"/>)}
      <circle cx={38-76*wave} cy="22" r="18" strokeWidth="7"/>
    </g>
  </g>;
  const [cx,cy,r] = cover.marker ?? [0,0,0];
  return <g data-motion="furnishing" transform={`translate(${cx} ${cy})`} fill="none" stroke={amber} strokeWidth="6">
    <circle r={r+8*Math.sin(time*2.6)} strokeDasharray="54 16" transform={`rotate(${time*26})`}/>
    <path d={`M${-r*.78} ${r*.68}l-74 58H${180-cx}`} strokeLinecap="round"/>
    <circle cx={180-cx} cy={r*.68+58} r="11" fill={amber}/>
  </g>;
}

export function PhotoGraphics(props: OpeningProps) {
  const {cover, time, compact, locale = 'fr', title} = props;
  if (locale !== 'fr' && (!title?.trim() || openingFor(title, 'hook'))) {
    throw new Error('A localized Wolof title is required for the photo opening');
  }
  const cooling = cover.kind === 'clim';
  const original = cooling || cover.kind === 'vente';
  const phase = Math.max(0, time);
  const lineColor = '#ffad4d';
  return <>
    <AbsoluteFill style={{background: 'linear-gradient(180deg,#051731 0px 136px,rgba(5,23,49,.56) 310px,transparent 545px,transparent 778px,rgba(4,22,49,.78) 1020px,#051731 1480px)'}} />
    <svg width="1080" height="1920" style={{position:'absolute', inset:0}} aria-hidden>
      {cooling ? [0,1,2].map(i => <path key={i}
        d={`M ${362+i*126} 864 c -3 46 -56 72 -45 122`}
        pathLength="1" stroke="#c0edff" strokeWidth="7" fill="none" strokeLinecap="round"
        strokeDasharray=".35 .65" strokeDashoffset={-(phase * .8 + i * .13) % 1} opacity=".84"/>) :
        cover.kind === 'vente' ? <g transform="translate(224 649)">
          <circle r={96+10*Math.sin(phase*3)} fill="none" stroke={lineColor} strokeWidth="4"
            strokeDasharray="40 12" transform={`rotate(${phase*16})`} />
          <path d="M70 75l58 67h154" fill="none" stroke={lineColor} strokeWidth="4"/>
          <circle cx="282" cy="142" r="7" fill={lineColor}/>
        </g> : <OpeningGesture cover={cover} time={phase}/>}
    </svg>
    {locale !== 'fr' ? <LocalizedHeadline {...props}/> :
    <div data-fit-region="opening" style={{position:'absolute',left:150,top:cover.kind==='vente'?917:990,width:669,
      fontWeight:800, fontSize:original ? (compact ? 98 : 113) : (compact ? 81 : 89), lineHeight:1.01,letterSpacing:-4.5,whiteSpace:'nowrap',
      color:'#fff3df',textShadow:'0 4px 18px rgba(0,10,28,.25)'}}>
      <div style={{color:cooling?'#fff3df':lineColor}}>{cover.lines[0]}</div>
      <div style={{color:cooling?lineColor:'#fff3df'}}>{cover.lines[1]}</div>
      <div style={{display:'flex',alignItems:'center',gap:18,marginTop:17,letterSpacing:-1,
        lineHeight:1.2,fontSize:cover.detail.length>21?39:47,fontWeight:700}}>
        <div style={{background:'#ff8417',height:7,borderRadius:5,width:65+40*Math.min(1,phase)}}/>
        {cover.detail}
      </div>
    </div>}
  </>;
}
