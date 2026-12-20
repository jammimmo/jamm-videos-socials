import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';

import photos from './advice-terrain.json';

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
type OpeningProps = {cover: Photo; time: number; compact?: boolean};

export function AdvicePhotoOpening({cover, time, compact}: OpeningProps) {
  const y = cover.kind === 'clim' ? 8 : cover.kind === 'vente' ? 134 : 0;
  return <AbsoluteFill data-opening={cover.kind} style={{background:'#051731'}}>
    <Img src={staticFile('tip-v11/' + cover.asset)} style={{
      width:1080, height:1620, position:'absolute', top:y, left:0,
    }} />
    <PhotoGraphics cover={cover} time={time} compact={compact}/>
  </AbsoluteFill>;
}

export function PhotoGraphics({cover, time, compact}: OpeningProps) {
  const cooling = cover.kind === 'clim';
  const original = cooling || cover.kind === 'vente';
  const [cx,cy,r] = cover.marker ?? [0,0,0];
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
        </g> : <g transform={`translate(${cx} ${cy})`} fill="none" stroke={lineColor} strokeWidth="6">
          <circle r={r+8*Math.sin(phase*2.6)} strokeDasharray="54 16" transform={`rotate(${phase*26})`}/>
          <path d={`M${-r*.78} ${r*.68}l-74 58H${180-cx}`} strokeLinecap="round"/>
          <circle cx={180-cx} cy={r*.68+58} r="11" fill={lineColor}/>
        </g>}
    </svg>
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
    </div>
  </>;
}
