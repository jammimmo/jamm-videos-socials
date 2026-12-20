import React from 'react';
import {tipLabels, type TipLocale} from './TipTerrainLabels';

const C={cream:'#FFF1DC',light:'#FFB46B',orange:'#FD7E00',navy:'#072451',edge:'#5277AD',muted:'#BFD2F0',water:'#95DDFC'};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const ease=(n:number)=>{const x=clamp(n);return x*x*(3-2*x);};
function Heading({kicker,first,second}:{kicker:string;first:string;second:string}){return <div data-fit-region="project-heading" style={{paddingBottom:16,position:'absolute',left:64,top:315,width:896}}><div style={{fontSize:33,fontWeight:600,letterSpacing:1.2,color:C.muted,marginBottom:20,lineHeight:1.25}}>{kicker}</div><div style={{fontSize:75,fontWeight:800,lineHeight:1.12,letterSpacing:-2.1}}>{first}<br/><span style={{color:C.light}}>{second}</span></div></div>;}
function Check({p=1}:{p?:number}){return <svg width="38" height="38" viewBox="0 0 38 38"><path d="m6 20 9 9L33 8" pathLength="1" fill="none" stroke={C.light} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${p} 1`}/></svg>;}
function WaterLine({d,t}:{d:string;t:number}){return <><path d={d} fill="none" stroke={C.water} strokeWidth="11" opacity=".25"/><path d={d} fill="none" stroke={C.water} strokeWidth="4" strokeDasharray="12 22" strokeDashoffset={-t*65}/></>;}

/** Separate the optional basin overflow from the shower's floor drain. */
export function OverflowScene({t,start,end,showerAt,basinOnly=false}:{t:number;start:number;end:number;showerAt?:number;basinOnly?:boolean}){
 if(t<start||t>=end)return null;
 const local=t-start,second=showerAt??start+(end-start)*.5,shower=basinOnly?0:ease((t-second)/.5),basin=1-shower;
 return <div style={{position:'absolute',inset:0,pointerEvents:'none'}}>
  {basinOnly ? <Heading kicker="LAVABO OU ÉVIER" first="Le trop-plein," second="s’il est prévu."/>
   : <Heading kicker="05 / LES ÉVACUATIONS" first="Deux points" second="à regarder."/>}
  <div style={{position:'absolute',left:64,top:basinOnly?730:605,width:896,height:basinOnly?535:392,border:`2px solid ${C.edge}`,borderRadius:25,background:C.navy,overflow:'hidden'}}>
   <div style={{position:'absolute',left:0,top:0,bottom:0,width:7,background:C.orange,opacity:.35+.65*basin}}/>
   <div data-fit-region="overflow-basin-copy" style={{paddingTop:4,position:'absolute',left:28,top:basinOnly?150:28,width:basinOnly?300:370}}>
    {basinOnly ? <div style={{fontSize:39,fontWeight:800,lineHeight:1.18}}>Vérifiez que<br/>l’orifice est<br/><span style={{color:C.light}}>dégagé.</span></div> : <><div style={{fontSize:39,fontWeight:800,lineHeight:1.18}}>Lavabo / évier</div><div style={{fontSize:33,color:C.light,fontWeight:700,lineHeight:1.25,marginTop:20}}>Trop-plein<br/>s’il est prévu</div><div style={{display:'flex',alignItems:'center',gap:10,marginTop:26,fontSize:31,fontWeight:600}}><Check p={ease(local/.8)}/>Dégagé</div></>}
   </div>
   <svg width={basinOnly?545:455} height={basinOnly?420:350} viewBox="0 0 455 350" style={{position:'absolute',right:12,top:basinOnly?60:28}}><defs><linearGradient id="overflow-bowl" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#FAF0DF"/><stop offset="1" stopColor="#A8C0D0"/></linearGradient></defs><ellipse cx="230" cy="290" rx="196" ry="24" fill="#001B4B" opacity=".5"/><path d="M25 130Q220 65 428 132L393 249Q229 302 63 248Z" fill="url(#overflow-bowl)" stroke={C.cream} strokeWidth="3"/><ellipse cx="226" cy="157" rx="165" ry="65" fill="#678AA5"/><ellipse cx="226" cy="172" rx="151" ry="50" fill="#A2BACA"/><ellipse cx="226" cy="201" rx="22" ry="8" fill="#294D6D"/><path d="M226 113h40" stroke="#274766" strokeWidth="11" strokeLinecap="round"/><path d="M166 98V42Q166 22 187 22h55q20 0 20 20v24" fill="none" stroke="#ADC7D9" strokeWidth="19" strokeLinecap="round"/><circle cx="246" cy="113" r={41+Math.sin(local*2)*4} fill="none" stroke={C.orange} strokeWidth="4" opacity={.5+.5*basin}/><path d="M278 88 324 43h74" fill="none" stroke={C.orange} strokeWidth="3"/><path d="M239 131v30" fill="none" stroke={C.water} strokeWidth="3" strokeDasharray="7 11" strokeDashoffset={-local*36} opacity={.45+.5*basin}/></svg>
  </div>
  {!basinOnly && <div style={{position:'absolute',left:64,top:1030,width:896,height:420,border:`2px solid ${C.edge}`,borderRadius:25,background:C.navy,overflow:'hidden'}}>
   <div style={{position:'absolute',left:0,top:0,bottom:0,width:7,background:C.orange,opacity:.35+.65*shower}}/>
   <div data-fit-region="overflow-shower-copy" style={{position:'absolute',left:28,top:35,width:380}}><div style={{fontSize:39,fontWeight:800,lineHeight:1.18}}>Douche</div><div style={{fontSize:33,color:C.light,fontWeight:700,lineHeight:1.25,marginTop:20}}>Évacuation<br/>de l’eau</div><div style={{display:'flex',alignItems:'flex-start',gap:10,marginTop:26,fontSize:31,fontWeight:600,lineHeight:1.3}}><span style={{paddingTop:3}}><Check p={shower}/></span><span>Pas d’eau<br/>stagnante</span></div></div>
   <svg width="455" height="360" viewBox="0 0 455 360" style={{position:'absolute',right:12,top:34}}><path d="M77 41 317 15 412 81v191L77 285Z" fill="#123D79" stroke={C.edge} strokeWidth="2"/><path d="M32 256 319 226 435 293 145 335Z" fill="#E1E9E7" stroke={C.cream} strokeWidth="3"/><path d="M74 263 315 245 393 290 154 316Z" fill="#9DB8C8"/><ellipse cx="266" cy="285" rx="24" ry="9" fill="#294D6D"/><path d="M249 285h34m-25-6v13m9-15v16m9-14v12" stroke="#93B5C9" strokeWidth="2"/><path d="M278 216V90q0-32-30-32h-33" fill="none" stroke="#ADC7D9" strokeWidth="13" strokeLinecap="round"/><path d="M209 48q-35 0-49 29h75q0-29-26-29Z" fill="#ADC7D9"/>{[-1,0,1].map(i=><path key={i} d={`M${195+i*13} 83l${i*8} 170`} fill="none" stroke={C.water} strokeWidth="3" strokeDasharray="9 16" strokeDashoffset={-local*95} opacity=".7"/>)}<WaterLine d="M158 280Q205 312 253 288" t={local}/><WaterLine d="M336 269Q302 250 277 280" t={local+.5}/><circle cx="266" cy="285" r={45+Math.sin(local*2)*4} fill="none" stroke={C.orange} strokeWidth="4" opacity={.5+.5*shower}/></svg>
  </div>}
 </div>;
}

function ServiceIcon({kind,t}:{kind:number;t:number}){return <svg width="88" height="88" viewBox="0 0 88 88"><path d="M11 39 44 12l33 27M21 34v42h46V34" fill="none" stroke={C.cream} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>{kind===0?<><circle cx="45" cy="43" r="10" fill="none" stroke={C.light} strokeWidth="4"/><path d="M45 53v20m0-9h10" stroke={C.light} strokeWidth="4"/></>:kind===1?<><rect x="15" y="46" width="59" height="28" rx="5" fill={C.orange}/><path d="m31 60 9 8 17-17" pathLength="1" stroke={C.navy} strokeWidth="4" fill="none" strokeDasharray={`${ease(t)} 1`}/></>:kind===2?<><path d="M19 53h49v19H19Z" fill={C.orange}/><path d="M26 53v-9h18v9" fill="none" stroke={C.orange} strokeWidth="4"/><circle cx="60" cy="60" r="4" fill={C.navy}/></>:<><path d="M35 76V48h23v28" fill={C.orange}/><path d="m49 44 8 6 16-20" pathLength="1" stroke={C.light} strokeWidth="5" fill="none" strokeDasharray={`${ease(t)} 1`}/></>}</svg>;}
export function ServicesScene({t,start,end,locale='fr'}:{t:number;start:number;end:number;locale?:TipLocale}){
 if(t<start||t>=end)return null;
 const labels=tipLabels[locale];
 const local=t-start,step=Math.max(1.1,(end-start-.6)/4);
 const times=[0,1,2,3].map(i=>i*step);
 return <div style={{position:'absolute',inset:0,pointerEvents:'none'}}><Heading {...labels.serviceHeading}/><div style={{position:'absolute',left:64,top:610,width:896,display:'grid',gap:22}}>{labels.services.map((label,i)=>{const reveal=ease((local-i*.18)/.5),focus=ease((local-times[i])/.4)*(1-ease((local-(times[i+1]??end-start))/.5));return <div key={label} style={{height:177,position:'relative',display:'flex',alignItems:'center',gap:28,padding:'22px 28px',border:`2px solid ${focus>.3?C.light:C.edge}`,background:C.navy,borderRadius:23,opacity:.45+.55*reveal,transform:`translateY(${12*(1-reveal)}px)`}}><div style={{width:112,height:112,flexShrink:0,borderRadius:22,background:'#0D3A7F',display:'flex',alignItems:'center',justifyContent:'center'}}><ServiceIcon kind={i} t={local-i*.18}/></div><div data-fit-region={`service-${i}`} style={{fontSize:label.length>12?49:58,fontWeight:800,letterSpacing:-1.1,lineHeight:1.15}}>{label}</div><div style={{position:'absolute',bottom:0,left:26,height:5,width:(844)*ease((local-times[i])/Math.max(.5,(times[i+1]??end-start)-times[i])),borderRadius:3,background:C.orange,opacity:.5+.5*focus}}/></div>;})}</div></div>;
}

function CompactTools({locale, progress}: {locale: TipLocale; progress: number}) {
  const [first, second] = tipLabels[locale].tools;
  const reveal = ease(progress / .45);
  const click = ease((progress - .44) / .3);
  return <div data-tools="compact-v2" style={{position:'absolute',left:64,top:362,width:896}}>
    <div data-fit-region="project-heading" style={{fontSize:77,fontWeight:800,lineHeight:1.13,letterSpacing:-2}}>
      {first}<br/><span style={{color:C.light}}>{second}</span>
    </div>
    <svg viewBox="0 0 896 620" width="896" height="620" style={{marginTop:52}} aria-hidden>
      <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="12" stroke={C.cream} fill={C.navy}>
        <rect x="73" y="61" width="728" height="464" rx="40"/>
        <path d="M78 150H795" stroke={C.edge}/>
        {[123,159,195].map(x=><circle key={x} cx={x} cy="107" r="10" fill={C.light} stroke="none"/>)}
        <path d="M173 310l124-98 124 98m-217-12v149h185V298m-119 149v-99h56v99"
          pathLength="1" strokeDasharray={`${.45+.55*reveal} 2`} fill="none" stroke={C.light}/>
        <g transform={`translate(0 ${34*(1-reveal)})`}>
          <rect x="505" y="203" width="177" height="240" rx="20" fill={C.cream}/>
          <rect x="522" y="222" width="143" height="52" rx="8" stroke="none"/>
          {Array.from({length:9},(_,i)=><rect key={i} x={522+(i%3)*51} y={295+Math.floor(i/3)*44}
            width="40" height="33" rx="7" stroke="none" fill={i===8 ? C.orange : C.navy}/>)}
        </g>
        <circle cx="646" cy="398" r={34+92*click} opacity={4*click*(1-click)} fill="none" stroke={C.light}/>
        <path d="M0 0L33 157l35-51 55 56 30-31-55-56 57-20Z"
          transform={`translate(${646+50*(1-reveal)} ${398+51*(1-reveal)})`} fill={C.orange} stroke={C.navy}/>
      </g>
    </svg>
  </div>;
}

export function ToolsScene({t,start,end,locale='fr',outroVersion}:{
 t:number;start:number;end:number;locale?:TipLocale;outroVersion?:'compact-v2';
}){
 if(t<start||t>=end)return null;
 if(locale!=='fr'||outroVersion==='compact-v2'){
  return <CompactTools locale={locale} progress={(t-start)/(end-start)}/>;
 }
 // Preserve archived French renders that predate the compact ending.
 const local=t-start,second=ease((local-(end-start)*.48)/.5);
 return <div style={{position:'absolute',inset:0,pointerEvents:'none'}}><Heading kicker="LES OUTILS JAMM IMMO" first="Faites vos" second="simulations."/>
 <div style={{position:'absolute',left:64,top:610,width:896,height:377,padding:'28px 30px',background:C.navy,border:`2px solid ${C.edge}`,borderRadius:25}}><div data-fit-region="tool-title" style={{paddingBottom:4,fontSize:46,fontWeight:800,lineHeight:1.18,color:C.cream}}>Frais d’acquisition</div><div style={{fontSize:31,fontWeight:600,color:C.muted,lineHeight:1.35,marginTop:19,width:480}}>Préparez votre budget<br/>d’achat.</div><svg width="250" height="248" viewBox="0 0 250 248" style={{position:'absolute',right:30,top:98}}><rect x="38" y="12" width="179" height="213" rx="18" fill="#1F528F" stroke={C.edge} strokeWidth="3"/><rect x="60" y="34" width="135" height="50" rx="6" fill="#052351"/><path d="M78 60h95" pathLength="1" stroke={C.light} strokeWidth="5" strokeDasharray={`${ease(local/.9)} 1`}/>{[0,1,2,3,4,5,6,7,8].map(i=><rect key={i} x={62+(i%3)*46} y={105+Math.floor(i/3)*34} width="31" height="23" rx="5" fill={Math.floor(local*2.1)%9===i?C.orange:'#B7CBE1'}/>)}<path d="M16 211h192" stroke={C.orange} strokeWidth="4"/></svg><div style={{position:'absolute',left:30,bottom:29,display:'flex',alignItems:'center',gap:11,fontSize:29,fontWeight:700,color:C.light}}><Check p={ease(local/.8)}/>Simulations indicatives</div></div>
 <div style={{position:'absolute',left:64,top:1020,width:896,height:405,padding:'28px 30px',background:C.navy,border:`2px solid ${C.edge}`,borderRadius:25}}><div data-fit-region="tool-title" style={{paddingBottom:4,fontSize:46,fontWeight:800,lineHeight:1.18}}>Rentabilité locative</div><div style={{fontSize:31,fontWeight:600,color:C.muted,lineHeight:1.35,marginTop:19,width:490}}>Évaluez votre projet<br/>de location.</div><svg width="265" height="260" viewBox="0 0 265 260" style={{position:'absolute',right:30,top:105}}><path d="M30 20v204h219" fill="none" stroke={C.edge} strokeWidth="4"/>{[82,117,157].map((h,i)=><rect key={i} x={59+i*60} y={221-h*ease((local-.2-i*.3)/.9)} width="37" height={h*ease((local-.2-i*.3)/.9)} rx="5" fill={i===2?C.orange:'#548DC5'}/>)}<path d="M65 113 128 75 212 32" stroke={C.light} strokeWidth="12" opacity=".18" strokeDasharray="15 140" strokeDashoffset={-local*45} fill="none"/><path d="M65 113 128 75 212 32m-20 0h20v20" pathLength="1" stroke={C.light} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${ease((local-.6)/1.1)} 1`}/></svg><div style={{position:'absolute',left:30,bottom:30,display:'flex',alignItems:'center',gap:11,fontSize:29,fontWeight:700,color:C.light}}><Check p={second}/>Simulations indicatives</div></div>
 </div>;
}
