import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';

// Bind a photo to one reviewed headline. A matching keyword alone does not
// imply the same story or the same number of checks.
type Photo = {asset: string; lines: [string, string]; detail: string; kind: 'clim' | 'vente'};
const covers = new Map<string, Photo>([
  ['Clim trop chère ? 3 indices en visite', {
    asset: 'clim-dakar.jpg', lines: ['Clim trop', 'chère ?'], detail: '3 indices en visite', kind: 'clim',
  }],
  ['3 défauts à repérer avant de vendre', {
    asset: 'poignee-vente.jpg', lines: ['3 défauts', 'à repérer'], detail: 'Avant de vendre', kind: 'vente',
  }],
]);

export function openingFor(title: string, segment?: string) {
  if (segment !== 'greeting' && segment !== 'hook') return undefined;
  const key = title.normalize('NFC').replace(/\s+/gu, ' ').trim();
  return covers.get(key);
}

// This layer uses raster coordinates, under the shared header, captions and
// progress line. The opening is complete at t=0, even before the voice starts.
type OpeningProps = {cover: Photo; time: number; compact?: boolean};

export function AdvicePhotoOpening({cover, time, compact}: OpeningProps) {
  const cooling = cover.kind === 'clim';
  return <AbsoluteFill data-opening={cover.kind} style={{background:'#051731'}}>
    <Img src={staticFile('tip-v11/' + cover.asset)} style={{
      width:1080, height:1620, position:'absolute', top:cooling ? 8 : 134, left:0,
    }} />
    <PhotoGraphics cover={cover} time={time} compact={compact}/>
  </AbsoluteFill>;
}

export function PhotoGraphics({cover, time, compact}: OpeningProps) {
  const cooling = cover.kind === 'clim';
  const phase = Math.max(0, time);
  const lineColor = '#ffad4d';
  return <>
    <AbsoluteFill style={{background: 'linear-gradient(180deg,#051731 0px 136px,transparent 285px,transparent 42%,rgba(4,22,49,.94) 64%,#051731 86%),radial-gradient(ellipse 340px 160px at 74% 20%,rgba(0,18,48,.85),transparent)'}} />
    <svg width="1080" height="1920" style={{position:'absolute', inset:0}} aria-hidden>
      {cooling ? [0,1,2].map(i => <path key={i}
        d={`M ${362+i*126} 864 c -3 46 -56 72 -45 122`}
        pathLength="1" stroke="#c0edff" strokeWidth="7" fill="none" strokeLinecap="round"
        strokeDasharray=".35 .65" strokeDashoffset={-(phase * .8 + i * .13) % 1} opacity=".84"/>) :
        <g transform="translate(224 649)">
          <circle r={96+10*Math.sin(phase*3)} fill="none" stroke={lineColor} strokeWidth="4"
            strokeDasharray="40 12" transform={`rotate(${phase*16})`} />
          <path d="M70 75l58 67h154" fill="none" stroke={lineColor} strokeWidth="4"/>
          <circle cx="282" cy="142" r="7" fill={lineColor}/>
        </g>}
    </svg>
    <div data-fit-region="opening" style={{position:'absolute',left:150,top:cooling?990:917,width:669,
      fontWeight:800, fontSize:compact ? 98 : 113, lineHeight:1.01,letterSpacing:-4.5,whiteSpace:'nowrap',
      color:'#fff3df',textShadow:'0 4px 18px rgba(0,10,28,.25)'}}>
      <div style={{color:cooling?'#fff3df':lineColor}}>{cover.lines[0]}</div>
      <div style={{color:cooling?lineColor:'#fff3df'}}>{cover.lines[1]}</div>
      <div style={{display:'flex',alignItems:'center',gap:18,marginTop:17,letterSpacing:-1,
        lineHeight:1.2,fontSize:47,fontWeight:700}}>
        <div style={{background:'#ff8417',height:7,borderRadius:5,width:65+40*Math.min(1,phase)}}/>
        {cover.detail}
      </div>
    </div>
  </>;
}
