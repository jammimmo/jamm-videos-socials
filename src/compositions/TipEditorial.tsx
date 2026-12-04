import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {adviceArtDirection, type ArtDirection} from './advice-art-direction.mjs';
import type {TipV11Segment} from './TipV11Fr';

const ink = '#0532aa';
const cream = '#fff0d5';
const accent = '#ffab45';
const deep = '#081a41';
const coverShade = {
  terrain: 'linear-gradient(146deg,transparent 0% 43%,#081a4150 43.3%,#081a41 69%)',
  dossier: 'linear-gradient(180deg,#07183a 0%,#081a41 25%,transparent 65%)',
  plan: 'none',
};
const sceneShade = 'linear-gradient(180deg,#08152ac0,transparent 34% 58%,#08152ad6)';
const series = {terrain: 'Sur le terrain', dossier: 'Le dossier', plan: 'Le plan'};
const ease = (t: number) => { const p = Math.max(0, Math.min(1, t)); return p * p * (3 - 2 * p); };
const isOpening = (id: string) => id === 'greeting' || id === 'hook';
const steps: Record<string, number> = {step1: 1, step2: 2, step3: 3};

// Extract an actual subject from the approved sentence. The fallback keeps a complete clause.
const details: Array<[RegExp, string, string]> = [
  [/référence|adresse exacte/iu, 'Référence du bien', 'record'],
  [/mandataire|mandatez|mandat|procuration/iu, 'Mandat', 'record'],
  [/montant|honoraires|commission|acompte|prix|versement|loyer/iu, 'Montant', 'sum'],
  [/calendrier|préavis|date|horaire|heure/iu, 'Date et heure', 'date'],
  [/document|dossier|justificatif|pièces? |registre|contrat|bail/iu, 'Pièce à vérifier', 'record'],
  [/fenêtre|lumière|éclair/iu, 'Lumière', 'window'],
  [/bruit|silence|écout/iu, 'Bruit ambiant', 'sound'],
  [/compteur|index|débit|électricité|pression/iu, 'Relevé', 'gauge'],
  [/identité|identifiez|propriétaire|vérifiez le bien/iu, 'Identification', 'record'],
];
const symbols: Record<string,string> = {
  record:'M24 12h37l16 16v58H24z M60 12v18h17 M35 46h30 M35 58h24 M35 70h18',
  sum:'M24 11h53v75H24z M33 23h35v18H33z M35 54h6 M54 54h7 M35 66h6 M54 66h7',
  date:'M15 24h72v57H15z M15 40h72 M32 14v19 M69 14v19 M31 53h8 M51 53h8 M31 66h8',
  window:'M14 15h73v67H14z M52 15v67 M14 44h73 M57 51v10',
  sound:'M12 47h17l17-18v44L29 57H12z M56 35q17 17 0 34 M66 23q30 29 0 58',
  gauge:'M15 74a40 40 0 1 1 72 0z M52 57l17-24 M27 47l6 2 M51 25v7 M71 67l6 3',
};
function topicDetail(text: string, caption?: string) {
  if (/référence|adresse exacte/iu.test(caption ?? '') && /identifi|référence|adresse|bien/iu.test(text)) {
    return {label:'Référence du bien', symbol:'record'};
  }
  // Prefer the subject the narrator introduces first (e.g. identifying a property before paying).
  const match = details.map(detail => ({detail, at:text.search(detail[0])})).filter(item => item.at >= 0)
    .sort((a,b) => a.at - b.at)[0]?.detail;
  if (match) return {label:match[1], symbol:match[2]};
  const clause = text.split(/[,;:]/u).map(value => value.trim()).find(value => value.length > 2 && value.length <= 60);
  return {label:clause?.replace(/[.!?]$/u,'') ?? '', symbol:'record'};
}

export function EditorialBackdrop({direction, segment, time}: {
  direction: ArtDirection; segment: TipV11Segment; time: number;
}) {
  const {family, photo} = direction;
  const asset = photo && `tip-v11/editorial/${photo}.jpg`;
  const opening = isOpening(segment.id);
  const p = ease((time - segment.start) / Math.max(1, segment.end - segment.start));
  const step = steps[segment.id] ?? 0;
  // Move the camera along a different axis for each visual treatment and cut to a new framing at each step.
  const camera = family === 'plan' ? `translate(${(p - .5) * 4}%, ${2 - p * 4}%) scale(${1.11 + step * .018})`
    : family === 'dossier' ? `rotate(${p * 1.8 - 1}deg) scale(${1.05 + p * .075 + step * .024})`
    : `scale(${1.04 + p * .14 + step * .018}) translate(${(p - .5) * (step % 2 === 0 ? 3 : -3)}%,0)`;
  const planCover = family === 'plan' && opening;
  const photoTop = opening ? (planCover ? '55%' : family === 'dossier' ? '17%' : 0) : 0;
  return <AbsoluteFill style={{background:planCover ? cream : deep}}>
    {asset && <div style={{position:'absolute', top:photoTop, left:0, right:0, bottom:0, overflow:'hidden',
      clipPath:planCover ? 'polygon(0 19%,100% 0,100% 100%,0 100%)' : undefined}}>
      {(photo === 'parking' || photo === 'terrain') && !opening
        ? <div style={{position:'absolute',height:'100%',aspectRatio:'2 / 3',left:'48%',
            transform:`translateX(-48%) ${camera}`,transformOrigin:'50% 65%'}}>
          <Img src={staticFile(asset)} style={{display:'block',width:'100%',height:'100%'}}/>
          <svg viewBox="0 0 1024 1536" style={{position:'absolute',inset:0,width:'100%',height:'100%'}} aria-hidden="true">
            {photo === 'parking' ? <ParkingRoute progress={ease((time - segment.start) / Math.min(2,Math.max(.4,segment.end - segment.start)))}/>
              : <g fill="none" stroke={accent} strokeWidth="7">
                  <path d="M310 678V494H610" pathLength="1" strokeDasharray={`${ease((time-segment.start)/1.2)} 2`}/>
                  <circle cx="610" cy="494" r="12" fill={accent} stroke={cream} strokeWidth="3" opacity={ease((time-segment.start-1.05)/.35)}/>
                </g>}
          </svg>
        </div>
        : <Img src={staticFile(asset)} style={{width:'100%', height:'100%', objectFit:'cover',
            objectPosition:opening && family !== 'terrain' ? '50% 65%' : '50% 50%', transform:camera}}/>}
    </div>}
    <AbsoluteFill style={{background:opening ? coverShade[family] : sceneShade}}/>
    {planCover && <div style={{position:'absolute', width:'57%', height:'2%', top:'59%', right:'-3%',
      transform:'rotate(-11deg)', background:'#fd7e00'}}/>}
  </AbsoluteFill>;
}

// Coordinates are in the approved 1024 × 1536 parking photograph. The line descends
// the ramp, rounds the column and ends on the painted bay. Both marks move with the camera.
function ParkingRoute({progress}: {progress: number}) {
  const path = 'M704 594 Q778 680 849 798 T841 929 L708 993 Q677 1010 624 986 L404 912';
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} pathLength="1" stroke={ink} strokeWidth="15" strokeDasharray={`${progress} 2`}/>
    <path d={path} pathLength="1" stroke={accent} strokeWidth="8" strokeDasharray={`${progress} 2`}/>
    <g opacity={ease((progress - .74) * 5)}>
      <circle cx="404" cy="912" r="34" fill={accent} stroke={ink} strokeWidth="4"/>
      <text x="404" y="929" fill={ink} textAnchor="middle" fontFamily="Poppins" fontWeight="800" fontSize="46">P</text>
    </g>
  </g>;
}

function Route({progress, parcel}: {progress: number; parcel: boolean}) {
  if (parcel) return <svg viewBox="0 0 620 450" width="100%" height="100%" aria-hidden="true">
    <path d="M58 244 356 81 540 223 251 395Z" fill={cream} fillOpacity=".55" stroke={ink} strokeWidth="4"/>
    <path d="M58 244 356 81 540 223 251 395Z" fill="none" stroke={accent} strokeWidth="12"
      strokeLinejoin="round" pathLength="1" strokeDasharray={`${progress} 2`}/>
    {[[58,244],[356,81],[540,223],[251,395]].map(([x,y],i) => <circle key={x} cx={x} cy={y} r="10"
      fill={ink} stroke={cream} strokeWidth="3" opacity={ease(progress * 4 - i)}/>)}
  </svg>;
  const route = 'M64 373 L223 293 Q252 281 273 243 L323 160 Q343 127 376 117 L503 78';
  const x = 503, y = 78;
  return <svg viewBox="0 0 620 450" width="100%" height="100%" aria-hidden="true">
    <g fill="none" stroke="#a4c6ea" strokeWidth="9" opacity=".85">
      <path d="M4 310 180 243 247 132 554 37 M23 430 367 281 424 173 618 115 M6 112 390 405 M136 3 602 382"/>
    </g>
    <path d={route} fill="none" stroke={ink} strokeWidth="20" strokeLinejoin="round" strokeLinecap="round" pathLength="1" strokeDasharray={`${progress} 2`}/>
    <path d={route} fill="none" stroke={accent} strokeWidth="11" strokeLinejoin="round" strokeLinecap="round" pathLength="1" strokeDasharray={`${progress} 2`}/>
    <g opacity={ease((progress - .67) * 4)}><circle cx={x} cy={y} r="44" fill={accent} stroke={ink} strokeWidth="4"/>
    <circle cx={x} cy={y} r="13" fill={ink}/></g>
  </svg>;
}

function FieldNote({text, caption, progress, dossier}: {text: string; caption?: string; progress: number; dossier: boolean}) {
  const p = ease(progress * 2);
  const {label, symbol} = topicDetail(text, caption);
  return <div style={{width:590, maxWidth:'100%', background:cream, color:ink, padding:'30px 42px 37px',
    borderBottom:`8px solid ${accent}`, transform:`translateY(${28 * (1 - p)}px) rotate(${dossier ? -4 - (1 - p) * 6 : -1}deg)`}}>
    <svg width="94" height="85" viewBox="0 0 100 95" aria-hidden="true">
      <path d={symbols[symbol]} fill="none" stroke={ink} strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round"/>
    </svg>
    <div style={{borderTop:`2px solid ${ink}`, height:17}}/>
    <span style={{fontSize:44, fontWeight:700, lineHeight:1.18, backgroundImage:`linear-gradient(${accent},${accent})`,
      backgroundRepeat:'no-repeat', backgroundSize:`${ease((progress - .12) * 1.8) * 100}% 32%`, backgroundPosition:'left 92%'}}>{label}</span>
  </div>;
}

export function GeneralScene({title, segment, time, caption}: {title: string; segment: TipV11Segment; time: number; caption?: string}) {
  const {family, photo} = adviceArtDirection(title);
  const opening = isOpening(segment.id);
  const step = steps[segment.id];
  const heading = opening ? title : segment.text;
  const progress = ease((time - segment.start) / Math.min(2.1, Math.max(.4, segment.end - segment.start)));
  const hasPhoto = Boolean(photo);
  const terrainCover = opening && family === 'terrain' && hasPhoto;
  const size = opening ? (heading.length < 30 ? 94 : 80) : heading.length <= 52 ? 66 : heading.length <= 105 ? 54 : 43;
  // The plan uses a light map legend below the blue masthead. Other series set their title on blue.
  const paperCover = opening && family === 'plan';
  const color = paperCover ? ink : '#fbfbfb';
  const headingTop = terrainCover ? 1125 : paperCover ? 440 : 325;
  return <>
    <div style={{position:'absolute',left:64,top:headingTop,width:850,color,
      textShadow:!paperCover && (hasPhoto || terrainCover) ? '0 2px 5px #08152a, 0 2px 14px #08152a, 0 0 20px #08152abf' : undefined}}>
      <div style={{display:'flex',alignItems:'center',gap:19,fontSize:32,fontWeight:700,letterSpacing:1.6,marginBottom:17}}>
        <span style={{width:56,height:6,background:paperCover ? '#ab4100' : '#fd7e00'}}/>
        {series[family].toLocaleUpperCase('fr')}{step ? ` · ${step} / 3` : segment.id === 'takeaway' ? ' · À RETENIR' : ''}
      </div>
      <div data-fit-region="tip-heading" style={{fontSize:size,fontWeight:800,lineHeight:1.09,letterSpacing:-1.7,
        overflowWrap:'anywhere',textWrap:'balance'}}>{heading}</div>
    </div>
    {photo !== 'parking' && photo !== 'terrain' && (!opening || !hasPhoto) && <div style={{position:'absolute',top:830,left:family === 'terrain' ? 105 : 100,
      width:700,height:440,display:'flex',alignItems:'center'}}>
      {family === 'plan' ? <Route progress={progress} parcel={/terrain|bornage|parcelle/iu.test(title)}/>
        : family === 'terrain' && hasPhoto
        ? <svg viewBox="0 0 700 440" width="100%" height="100%" aria-hidden="true">
            <path d={step % 2 === 0 ? 'M120 285V85H355' : 'M140 280V100H390'} fill="none" stroke={accent} strokeWidth="9"
              strokeLinecap="square" pathLength="1" strokeDasharray={`${progress} 2`}/>
          </svg>
        : <FieldNote text={opening ? title : segment.text} caption={caption} progress={progress} dossier={family === 'dossier'}/>}
    </div>}
  </>;
}
