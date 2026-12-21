import React from 'react';
import guides from './advice-motion.json';
import type {TipLocale} from './TipTerrainLabels';

// Only match the reviewed French source, never a translated keyword, job id
// or similar headline. The five actions are clocked by the local narration.
type Subject = keyof typeof guides;
type Panel = {sourceTitle: string; sourceText: string; locale: TipLocale;
  step: number; progress: number; elapsed: number};
type Shot = {step: number; p: number; t: number};

const same = (s: string) => s.normalize('NFC').trim().replace(/\s+/gu,' ').replace(/’/gu,"'");
export function adviceMotionSubject(title:string, text:string, step:number): Subject | undefined {
  if (!Number.isInteger(step) || step < 0 || step > 4) return;
  return (Object.keys(guides) as Subject[]).find(key =>
    same(title) === same(guides[key].title) && same(text) === same(guides[key].lines[step]));
}

const navy='#061e48', blue='#185397', light='#64aae2', sky='#a5def9', ivory='#ffefd6';
const white='#fff9ed', amber='#ff8417', gold='#ffcb74', mint='#4bdbc4';
const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const ease=(p:number,a=0,b=1)=>{
  const v=Math.min(1,Math.max(0,(p-a)/(b-a)));
  return v*v*(3-2*v);
};
const mix=(a:number,b:number,p:number)=>a+(b-a)*p;
const stroke={strokeLinecap:'round',strokeLinejoin:'round',fill:'none'} as const;

function Plant({x,y}:{x:number;y:number}) {
  return <g transform={`translate(${x} ${y})`}>
    <circle cy="6" r="24" fill={navy} opacity=".25"/><circle r="21" fill={ivory}/>
    {range(7).map(i=><ellipse key={i} cy="-12" rx="9" ry={14+i%2*6}
      fill={i%2 ? mint:'#159b98'} transform={`rotate(${i*51})`}/>)}
  </g>;
}

function Table({x,y,pull=0}:{x:number;y:number;pull?:number}) {
  return <g transform={`translate(${x} ${y})`}>
    {[-1,1].flatMap(side=>[-1,1].map(col=><g key={side*3+col}
      transform={`translate(${col*48} ${side*(48+pull*44)}) scale(1 ${side})`}>
      <rect x="-31" y="-21" width="62" height="54" rx="12" fill={navy} opacity=".2"/>
      <rect x="-30" y="-25" width="60" height="50" rx="9" fill={light} stroke={navy} strokeWidth="4"/>
      <rect x="-33" y="13" width="66" height="15" rx="7" fill={navy}/>
    </g>))}
    <rect x="-102" y="-40" width="204" height="98" rx="20" fill={navy} opacity=".25"/>
    <rect x="-102" y="-49" width="204" height="98" rx="20" fill={gold} stroke={navy} strokeWidth="5"/>
    {[-45,45].map(cx=><circle key={cx} cx={cx} r="25" fill={white} stroke="#e18e44" strokeWidth="3"/>)}
    <circle r="11" fill={blue}/><circle cx="2" cy="-3" r="6" fill={mint}/>
  </g>;
}

function Camera({x,y,angle,spread}:{x:number;y:number;angle:number;spread:number}) {
  return <>
    <svg x="46" y="40" width="608" height="348" viewBox="46 40 608 348" overflow="hidden">
      <g transform={`translate(${x} ${y}) rotate(${angle})`}>
        <path d={`M0 0L410 ${-spread}V${spread}Z`} fill={amber} fillOpacity=".25" stroke={amber} strokeWidth="4"/>
      </g>
    </svg>
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect x="-42" y="-33" width="82" height="66" rx="14" fill={navy} stroke={white} strokeWidth="4"/>
      <circle r="22" fill={light}/><circle r="15" fill={blue}/><circle cx="-4" cy="-6" r="6" fill={white}/>
      <path d="M20 0L49 -21V21Z" fill={navy}/>
    </g>
  </>;
}

// No numeric or inferred dimensions. Unroll a tape between actual plan edges.
function Tape({x,y,vertical,length,p}:{x:number;y:number;vertical?:boolean;length:number;p:number}) {
  const end=length*p;
  return <g transform={`translate(${x} ${y}) rotate(${vertical?90:0})`}>
    <rect y="-13" width={end} height="26" fill={gold} stroke={navy} strokeWidth="3"/>
    {range(Math.floor(end/14)).map(i=><path key={i} d={`M${14*i} -13v${i%4?9:18}`} stroke={navy} strokeWidth="3"/>)}
    <path d="M0 -24V24" stroke={navy} strokeWidth="7"/>
    <g transform={`translate(${end} 0)`}>
      <rect x="-25" y="-29" width="57" height="57" rx="15" stroke={navy} strokeWidth="5" fill={amber}/>
      <circle r="14" fill={navy}/><circle r="5" fill={white}/>
    </g>
  </g>;
}

function Salon({p,step}:Shot) {
  const move=ease(p,0,.65);
  const walk=ease(p,.28,1);
  const wide=ease(p,.05,.52);
  return <g>
    <rect width="700" height="428" fill={blue}/>
    <rect x="28" y="21" width="644" height="386" rx="9" fill={ivory}/>
    {range(13).map(i=><path key={i} d={`M${94+i*46} 26V395m-46 ${-264+120*(i%2)}h46`}
      stroke="#e7c89d" fill="none" strokeWidth="2"/>)}
    <path d="M128 398H36V30H664V116M664 214V398H228" stroke={navy} strokeWidth="20" {...stroke}/>
    <path d="M147 30H354" stroke={sky} strokeWidth="20"/>
    <path d="M147 30H354M244 20v20" stroke={white} strokeWidth="5"/>
    <path d="M128 399V302M665 214h-97" stroke={blue} strokeWidth="10"/>
    <path d="M128 302a97 97 0 0 1 97 97M568 214a97 97 0 0 1 97-97" stroke={blue} strokeWidth="3" strokeDasharray="6 6" {...stroke}/>
    <rect x="432" y="257" width="183" height="102" rx="6" fill={sky}/>
    <rect x="433" y="288" width="182" height="88" rx="20" fill={blue}/>
    <path d="M448 300v57h152v-57M524 291v60" stroke={light} strokeWidth="16" {...stroke}/>
    <Plant x={602} y={77}/>
    {step===0 && <>
      <Camera x={179} y={342} angle={-69+33*p} spread={68+190*wide}/>
      <Table x={mix(532,310,ease(p,.32,.94))} y={mix(195,194,wide)} pull={ease(p,.65,1)}/>
    </>}
    {step===1 && <>
      <path d="M354 30H664V116" stroke={amber} strokeWidth="16" fill="none" pathLength="1" strokeDasharray={`${ease(p,0,.52)} 2`}/>
      <g opacity={1-ease(p,.44,.57)}><Camera x={191} y={331} angle={-58+39*ease(p,0,.54)} spread={141}/></g>
      <g opacity={ease(p,.42,.56)}><Camera x={617} y={155} angle={202-43*ease(p,.43,1)} spread={156}/></g>
      {[354,662].map((x,i)=><circle key={x} cx={x} cy={i?116:30} r={11+6*Math.sin(p*Math.PI*4+i)} fill={white} stroke={amber} strokeWidth="7"/>)}
    </>}
    {step===2 && <>
      <path d="M178 420V257Q178 161 277 161H700" stroke={blue} strokeOpacity=".19" strokeWidth="66" {...stroke}/>
      <path d="M178 420V257Q178 161 277 161H700" stroke="#159b98" strokeWidth="52" pathLength="1" strokeDasharray={`${walk} 2`} {...stroke}/>
      <path d="M178 420V257Q178 161 277 161H700" stroke={white} strokeWidth="6" strokeDasharray="13 17" {...stroke}/>
      <Table x={mix(363,320,move)} y={mix(159,293,move)}/>
      <g transform={`translate(${178+497*ease(walk,.28,1)} ${395-234*ease(walk,0,.44)}) rotate(${90*ease(walk,.22,.43)})`}>
        <ellipse rx="33" ry="21" fill={navy}/><circle r="18" fill={amber} stroke={white} strokeWidth="4"/>
      </g>
    </>}
    {step===3 && <>
      <Tape x={48} y={83} length={589} p={ease(p,0,.41)}/>
      {p>.3 && <Tape x={86} y={51} vertical length={307} p={ease(p,.3,.72)}/>}
      {p>.59 && <Tape x={355} y={37} length={284} p={ease(p,.59,1)}/>}
    </>}
    {step===4 && <>
      <rect x="192" y="59" width="227" height="274" rx="24" fill="#a0d6cc" stroke="#159b98" strokeDasharray="9 9" strokeWidth="5"/>
      <Table x={mix(479,305,ease(p,0,.45))} y={192} pull={ease(p,.4,.89)}/>
      <path d="M179 425L179 370H384Q420 370 420 330V207Q420 154 478 154H696" stroke={blue} strokeWidth="9"
        pathLength="1" strokeDasharray={`${ease(p,.4,1)} 2`} {...stroke}/>
    </>}
  </g>;
}

function Car({x,y,angle=0,color=amber}:{x:number;y:number;angle?:number;color?:string}) {
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <rect x="-35" y="-64" width="78" height="145" rx="26" fill={navy} opacity=".44"/>
    <rect x="-38" y="-73" width="76" height="145" rx="24" fill={color} stroke={navy} strokeWidth="4"/>
    <path d="M-31 -30Q0 -44 31 -30L26 -11H-26ZM-28 38H28L30 52Q0 60 -30 52Z" fill={navy}/>
    <path d="M-26 -30l19 -4-14 18h-5ZM15 -32l9 3-9 13H7Z" fill={sky}/>
    <path d="M-29 -60h14m30 0h14" stroke={white} strokeWidth="8" {...stroke}/>
    <path d="M-28 62h12m32 0h12" stroke="#c14b39" strokeWidth="6" {...stroke}/>
    <path d="M-30 -3v34M30 -3v34" stroke={blue} strokeWidth="5"/>
  </g>;
}

function Building({x,y}:{x:number;y:number}) {
  return <g transform={`translate(${x} ${y})`}>
    <rect x="-76" y="-46" width="152" height="118" rx="7" fill={ivory}/>
    <path d="M-84 -44H84M-86 72H86" stroke={gold} strokeWidth="15" strokeLinejoin="round"/>
    {[-49,0,49].map(a=><path key={a} d={`M${a} -26v29m0 13v${a?30:50}`} stroke={blue} strokeWidth="25"/>)}
    <path d="M-23 12h46" stroke={amber} strokeWidth="8"/>
  </g>;
}

function Street({p,t,step}:Shot) {
  if (step===2) {
    const lift=ease(p,0,.47);
    return <g>
      <rect width="700" height="428" fill={light}/>
      <path d="M0 260H700V428H0Z" fill={blue}/>
      <rect x="106" y="16" width="488" height="238" fill={ivory}/>
      <rect x="209" y="33" width="282" height="225" fill={navy}/>
      <path d="M280 33V428M419 33V428" stroke={white} strokeWidth="7"/>
      <rect x="115" y="60" width="73" height="84" rx="4" fill={blue}/>
      <path d="M150 60v84M115 101h73" stroke={sky} strokeWidth="6"/>
      <g transform={`translate(208 33) scale(1 ${1-.97*lift})`}>
        <rect width="284" height="213" fill={blue}/>
        {range(9).map(i=><path key={i} d={`M0 ${22*i+8}h284`} stroke={sky} strokeWidth="8"/>)}
        <path d="M0 207h284" stroke={amber} strokeWidth="14"/>
      </g>
      <Plant x={58} y={203}/><Plant x={635} y={200}/>
      <g transform={`translate(556 86) rotate(${-33+39*ease(p,.36,1)})`}>
        <path d="M-35 22l-96 222 212 -11Z" fill={gold} opacity=".55"/>
        <rect x="-52" y="-18" width="85" height="42" rx="7" fill={navy}/>
        <circle cx="-36" cy="12" r="13" fill={sky} stroke={navy} strokeWidth="5"/>
      </g>
      <Car x={350} y={mix(345,155,ease(p,.35,1))}/>
      <g transform="translate(252 266)">
        <rect x="-18" y="-20" width="36" height="60" rx="7" fill={navy}/>
        <g transform={`rotate(${-90*lift})`}>
          <path d="M0 0h192" stroke={white} strokeWidth="16"/>
          <path d="M0 0h192" stroke={amber} strokeDasharray="23 20" strokeWidth="16"/>
        </g>
        <circle r="11" fill={gold}/>
      </g>
    </g>;
  }
  if (step===3) {
    // Adjacent streets. The walk out from the front door reveals two bays.
    const first=ease(p,0,.57), second=ease(p,.38,1);
    return <g>
      <rect width="700" height="428" fill={navy}/>
      <rect x="175" y="12" width="350" height="404" rx="44" fill={ivory}/>
      <Building x={348} y={167}/>
      <Plant x={240} y={72}/><Plant x={459} y={72}/>
      {[-1,1].map((dir,i)=><g key={i}>
        <path d={`M${350+dir*298} 6v416`} stroke={white} strokeDasharray="22 22" strokeWidth="6"/>
        <Car x={350+dir*222} y={i?333:91} color={sky}/>
        <rect x={350+dir*222-40} y={i?37:225} width="80" height="163" rx="18"
          fill={mint} fillOpacity={i?second:first} stroke={white} strokeWidth="5" strokeDasharray="14 6"/>
        <path d={i?'M350 255H410Q476 255 476 189V145Q476 96 536 96':'M350 255H253Q220 255 220 296H167'}
          stroke={blue} strokeWidth="16" pathLength="1" strokeDasharray={`${i?second:first} 2`} {...stroke}/>
        <g transform={`translate(${350+dir*222} ${i?mix(378,112,second):mix(67,306,first)})`}>
          <circle r="58" fill={sky} fillOpacity=".2" stroke={gold} strokeWidth="12"/>
          <path d={`M${dir*40} 41l${dir*40} 46`} stroke={gold} strokeWidth="17" {...stroke}/>
        </g>
      </g>)}
    </g>;
  }
  const parking=step===4, drive=ease(p);
  const turn=ease(p,0,.77);
  const cx=parking ? 93+257*Math.sin(turn*Math.PI/2) : 82+536*drive;
  const cy=parking ? 255-151*(1-Math.cos(turn*Math.PI/2)) : 255;
  return <g>
    <rect width="700" height="428" fill={navy}/>
    <rect y="14" width="700" height="168" rx="8" fill={blue}/>
    <path d="M0 14H700M0 186H700M0 326H700" stroke={light} strokeWidth="9"/>
    {range(8).map(i=><path key={i} d={`M${i*100} 18V181`} stroke={sky} strokeWidth="5"/>)}
    <rect y="331" width="700" height="97" fill={ivory}/>
    <Building x={501} y={387}/>
    <Plant x={78} y={382}/><Plant x={642} y={382}/>
    {range(7).map(i=>i===3 || (parking && i===2) ? null :
      <Car key={i} x={50+100*i} y={100} angle={i%2*180} color={[sky,white,light][i%3]}/>)}
    <rect x="308" y="24" width="84" height="148" rx="13" fill={mint} opacity=".55"/>
    {step===0 && <Car x={350} y={mix(235,97,ease(p,.05,.54))} color={gold}/>}
    {!parking && <path d={`M${cx} ${cy}l-102 -195h204Z`} fill={gold} opacity=".32"/>}
    <Car x={cx} y={cy} angle={parking ? 90-90*turn : 90}/>
    {step===1 && <g transform={`translate(${mix(71,350,ease(p,.02,.74))} 101)`}>
      <circle r="71" stroke={gold} strokeWidth="12" fill={sky} fillOpacity=".16"/>
      <path d="M53 53l52 52" stroke={white} strokeWidth="23" {...stroke}/>
    </g>}
    {parking && <>
      <path d="M350 183V255Q350 307 403 307H465Q501 307 501 339" stroke={mint}
        strokeWidth="16" pathLength="1" strokeDasharray={`${ease(p,.55,1)} 2`} {...stroke}/>
      <path d="M350 183V255Q350 307 403 307H465Q501 307 501 339" stroke={white}
        opacity={ease(p,.61,.9)} strokeWidth="5" strokeDasharray="5 16" strokeDashoffset={-t*30} {...stroke}/>
    </>}
  </g>;
}

// Follow individual vapour parcels along a quadratic arc. The window,
// exhaust and circulation paths have different endpoints and silhouettes.
function Flow({from,via,to,t,weight=1,color=white}:{from:[number,number];via:[number,number];
  to:[number,number];t:number;weight?:number;color?:string}) {
  return <g opacity={weight}>
    {range(11).map(i=>{
      const f=(t*.43+i/11)%1;
      const point=(j:number)=>(1-f)**2*from[j]+2*f*(1-f)*via[j]+f*f*to[j];
      return <circle key={i} cx={point(0)+9*Math.sin(t*4+i)} cy={point(1)}
        r={6+f*15} fill={color} opacity={.78*Math.sin(f*Math.PI)}/>;
    })}
  </g>;
}

function Fan({x,y,t}:{x:number;y:number;t:number}) {
  return <g transform={`translate(${x} ${y})`}>
    <circle r="48" fill={navy} stroke={ivory} strokeWidth="6"/>
    {range(4).map(i=><path key={i} d="M0 0Q-28 -40 0 -41Q28 -38 0 0" fill={sky}
      transform={`rotate(${90*i+130*t})`}/>)}
    <circle r="9" fill={amber}/>
  </g>;
}
function Vent({outside,t,p}:{outside:boolean;t:number;p:number}) {
  return <>
    <path d={outside?'M169 199V81H346':'M169 199V81H81V151'} stroke={navy} strokeWidth="61" {...stroke}/>
    <path d={outside?'M169 199V81H346':'M169 199V81H81V151'} stroke={light} strokeWidth="40" {...stroke}/>
    <path d={outside?'M169 199V81H346':'M169 199V81H81V151'} stroke={white} strokeWidth="12"
      strokeDasharray="18 28" strokeDashoffset={-t*63} {...stroke}/>
    {!outside && <>
      <rect x="38" y="136" width="86" height="28" rx="6" fill={gold}/>
      <path d="M45 141h72M45 157h72" stroke={navy} strokeWidth="4" strokeDasharray="7 6"/>
    </>}
    <path d="M66 243L122 167H217L277 243Z" fill={ivory} stroke={navy} strokeWidth="6"/>
    <path d="M68 244H275" stroke={navy} strokeWidth="18" {...stroke}/>
    <Fan x={169} y={173} t={t}/>
    <path d="M100 335H245L227 394H119Z" fill={amber} stroke={navy} strokeWidth="6"/>
    <Flow from={[175,343]} via={[136+82*p,273]} to={[173,226]} t={t}/>
  </>;
}

function Kitchen({step,p,t}:Shot) {
  const open=ease(p,.07,.8), intake=step===2;
  if (step===1) return <g>
    <rect width="700" height="428" fill={blue}/>
    <rect x="59" y="47" width="582" height="312" fill={sky} stroke={ivory} strokeWidth="17"/>
    <circle cx="516" cy="114" r="45" fill={gold}/>
    <path d="M72 350V186H225V247H372V155H627V350Z" fill={light}/>
    {range(3).map(i=><path key={i} d={`M95 ${222+i*51}h113M400 ${183+i*51}h205`} stroke={blue} strokeWidth="26" strokeDasharray="25 17"/>)}
    {[-1,1].map(d=><g key={d} transform={`translate(${d<0?66:634} 48) scale(${-d} 1)`}>
      <path d={`M0 0L${284-202*open} ${-28*open}V${310+60*open}L0 310Z`} fill={navy} fillOpacity=".61" stroke={ivory} strokeWidth="14"/>
      <path d={`M${247-202*open} 131v52`} stroke={amber} strokeWidth="15" {...stroke}/>
    </g>)}
    <path d="M36 373H664" stroke={white} strokeWidth="24" {...stroke}/>
    <g transform={`translate(${mix(189,473,ease(p,.4,1))} ${mix(275,196,open)})`}>
      <circle r="75" stroke={gold} strokeWidth="13" fill={white} fillOpacity=".18"/>
      <path d="M53 53l56 56" stroke={amber} strokeWidth="23" {...stroke}/>
    </g>
  </g>;
  if (step===3) return <g>
    <rect width="700" height="428" fill={blue}/>
    <rect width="70" x="276" height="428" fill={sky}/>
    <rect x="347" width="353" height="428" fill={light}/>
    <rect x="343" width="8" height="428" fill={ivory}/>
    <Vent outside t={t} p={p}/>
    <g transform="translate(352 0)">
      <Vent outside={false} t={t} p={p}/>
      <Flow from={[81,160]} via={[12,289]} to={[111,299]} t={t} color={mint}/>
      <path d="M76 177Q16 255 117 306l-18 -32m18 32-31 8" stroke={navy} strokeWidth="9"
        pathLength="1" strokeDasharray={`${ease(p,.34,1)} 2`} {...stroke}/>
    </g>
    <path d="M263 121h67l-18 -17m18 17-18 17" stroke={navy} strokeWidth="8" pathLength="1"
      strokeDasharray={`${ease(p,0,.52)} 2`} {...stroke}/>
  </g>;
  if (intake) return <g>
    <rect width="700" height="428" fill={blue}/>
    <rect x="550" width="150" height="428" fill={sky}/>
    <circle cx="637" cy="61" r="39" fill={gold}/>
    <path d="M251 155V62H571" stroke={navy} strokeWidth="75" {...stroke}/>
    <path d="M251 155V62H571" stroke={light} strokeWidth="46" {...stroke}/>
    <path d="M251 155V62H571" stroke={gold} strokeWidth="27" pathLength="1" strokeDasharray={`${ease(p,.07,.92)} 2`} {...stroke}/>
    <path d="M89 217L166 128H340L416 217Z" fill={ivory} stroke={navy} strokeWidth="7"/>
    <rect x="78" y="202" width="352" height="31" rx="8" fill={navy}/>
    <Fan x={251} y={155} t={t}/>
    <Flow from={[569,62]} via={[656,127]} to={[713,28]} weight={ease(p,.55,.94)} t={t} color={white}/>
    <path d="M118 337H382L351 412H146Z" fill={amber} stroke={navy} strokeWidth="6"/>
    {[165,250,337].map(x=><Flow key={x} from={[x,338]} via={[x+27,274]} to={[250,214]} t={t+x*.003}/>)}
  </g>;
  const window=step!==0;
  return <g>
    <rect width="700" height="428" fill={blue}/>
    <path d="M0 354H700V428H0Z" fill={light}/>
    <path d="M0 359H700M84 362V428M413 361V428" stroke={navy} strokeWidth="12"/>
    {window ? <>
      <rect x="359" y="38" width="287" height="237" rx="6" fill={sky} stroke={ivory} strokeWidth="15"/>
      <circle cx="585" cy="96" r="33" fill={gold}/>
      <path d="M365 268V164h107v45h67v-39h100v98Z" fill={light}/>
      <path d="M375 201h84M559 200h67M375 242h251" stroke={blue} strokeDasharray="18 13" strokeWidth="20"/>
      <path d={`M639 45L${371+196*open} ${45-32*open}V${268+32*open}L639 268Z`}
        fill={navy} fillOpacity=".49" stroke={ivory} strokeWidth="12"/>
      <path d={`M${394+196*open} 138v42`} stroke={gold} strokeWidth="10" {...stroke}/>
    </> : <>
      <path d="M408 357V28H654V357Z" fill={navy} stroke={ivory} strokeWidth="14"/>
      <path d="M450 300V133H619V300Z" fill={light}/>
      <path d="M505 287v-83h76v83Z" fill={navy}/>
    </>}
    <path d="M46 338H340" stroke={navy} strokeWidth="17" {...stroke}/>
    <path d="M128 334l15 -27 18 27 17 -32 15 32 16 -26 17 26" fill={gold}/>
    <g transform={`translate(184 287) rotate(${step===0?-12*Math.sin(t*4):0})`}>
      <path d="M-70 -8H-163M80 -8h48" stroke={navy} strokeWidth="16" {...stroke}/>
      <path d="M-105 -39Q-86 34 -52 34H52Q86 34 105 -39Z" fill={amber} stroke={navy} strokeWidth="6"/>
      <ellipse cy="-36" rx="102" ry="21" fill={gold} stroke={navy} strokeWidth="6"/>
      {range(8).map(i=><circle key={i} cx={-70+20*i} cy={-36-((i*31+t*94)%101)*(step===0?1:.11)}
        r={step===0?11:7} fill="none" stroke={white} strokeWidth="5"/>)}
    </g>
    {[0,1,2].map(i=><Flow key={i} t={t+.27*i} from={[142+45*i,231]} via={[120+90*i,3]}
      to={window?[233+276*open,97+i*26]:[mix(265,596,p),148+i*32]}/>)}
    {window && <path d="M115 163Q177 59 430 138l-24 -22m24 22-34 7" stroke={mint} strokeWidth="11"
      pathLength="1" strokeDasharray={`${ease(p,.21,.97)} 2`} {...stroke}/>}
  </g>;
}

function KeySeal({x,y,scale=1}:{x:number;y:number;scale?:number}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <circle r="74" fill={navy} stroke={sky} strokeWidth="6"/>
    <path d="M-48 -9L0 -48L48 -9" stroke={amber} strokeWidth="11" {...stroke}/>
    <circle cx="-19" cy="13" r="17" stroke={white} strokeWidth="10" fill="none"/>
    <path d="M-3 13H42M23 13v12m16 -12v18" stroke={white} strokeWidth="10" {...stroke}/>
  </g>;
}
function Badge({x,y,angle=0}:{x:number;y:number;angle?:number}) {
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <rect x="-126" y="-72" width="253" height="164" rx="18" fill={navy} opacity=".4"/>
    <rect x="-125" y="-82" width="250" height="164" rx="17" fill={white} stroke={navy} strokeWidth="6"/>
    <KeySeal x={-58} y={0} scale={.74}/>
    <path d="M17 -12h65M17 10h83M17 32h51" {...stroke} stroke={blue} strokeWidth="10"/>
    <path d="M23 -34l27 -20 28 20" stroke={amber} strokeWidth="11" {...stroke}/>
  </g>;
}
function Phone({x,y,angle=0}:{x:number;y:number;angle?:number}) {
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <rect x="-86" y="-148" width="172" height="296" rx="27" fill={navy} stroke={sky} strokeWidth="6"/>
    <rect x="-74" y="-118" width="148" height="228" rx="10" fill={ivory}/>
    <path d="M-20 -132h40M-19 128h38" {...stroke} stroke={light} strokeWidth="7"/>
    <KeySeal x={0} y={-49} scale={.7}/>
    <circle cy="55" r="36" fill={mint}/>
    <path d="M-21 39Q-4 48 -11 52Q-5 64 4 65Q8 57 22 70Q20 85 0 75Q-25 58 -21 39Z" fill={navy}/>
  </g>;
}
function Link({d,p,t}:{d:string;p:number;t:number}) {
  return <>
    <path d={d} stroke={navy} strokeWidth="21" {...stroke}/>
    <path d={d} stroke={gold} pathLength="1" strokeDasharray={`${p} 2`} strokeWidth="12" {...stroke}/>
    <path d={d} stroke={white} strokeDasharray="5 30" strokeDashoffset={-t*48} strokeWidth="6" {...stroke}/>
  </>;
}

function Agent({step,p,t}:Shot) {
  const reveal=ease(p);
  return <g>
    <rect width="700" height="428" fill={blue}/>
    <path d="M0 428V325L152 251 321 336 510 234 700 300V428Z" fill={navy}/>
    {step===1 ? <>
      <Phone x={156} y={220}/>
      <path d="M285 180H654V356H285Z" fill={navy} stroke={light} strokeWidth="5"/>
      <Badge x={467} y={mix(258,109,ease(p,0,.66))} angle={mix(-9,0,reveal)}/>
      <path d="M285 203Q470 308 654 203V373H285Z" fill="#236eae" stroke={navy} strokeWidth="7"/>
      <rect x="533" y="257" width="122" height="61" rx="16" fill={navy}/>
      <circle cx="560" cy="287" r="11" fill={gold}/>
      <Link d="M184 126Q258 27 358 92" p={ease(p,.41,1)} t={t}/>
    </> : step===0 ? <>
      <KeySeal x={154} y={220} scale={1.57}/>
      <Badge x={mix(535,469,reveal)} y={mix(288,181,reveal)} angle={mix(-13,0,reveal)}/>
      <g transform={`translate(${mix(154,412,reveal)} ${205-36*reveal})`}>
        <path d="M51 57l74 84" stroke={navy} strokeWidth="30" {...stroke}/>
        <path d="M52 59l65 73" stroke={gold} strokeWidth="15" {...stroke}/>
        <circle r="85" fill={sky} fillOpacity=".19" stroke={navy} strokeWidth="21"/>
        <circle r="85" fill="none" stroke={amber} strokeWidth="10"/>
        <path d="M-58 -14A61 61 0 0 1-15 -58" stroke={white} strokeWidth="9" {...stroke}/>
      </g>
    </> : <>
      <g transform="translate(535 187) scale(1.45)">
        <Building x={0} y={0}/>
        <path d="M-47 -46L0 -84L47 -46" stroke={amber} strokeWidth="17" {...stroke}/>
        <KeySeal x={0} y={-18} scale={.48}/>
      </g>
      {step===2 && <>
        <Link d="M270 149Q365 82 445 144" p={ease(p,0,.57)} t={t}/>
        <Link d="M505 263Q379 403 242 310" p={ease(p,.39,1)} t={t}/>
        <Badge x={157} y={127+28*reveal} angle={5-5*reveal}/>
        <g transform={`translate(${158+51*reveal} 318)`}>
          {[-1,0,1].map(i=><g key={i} transform={`translate(${i*82*reveal} 0) rotate(${i*15*reveal})`}>
            <rect x="-41" y="-51" width="82" height="102" rx="6" fill={white} stroke={navy} strokeWidth="5"/>
            <path d="M-24 -18h48m-48 20h48m-48 20h28" stroke={light} strokeWidth="8"/>
          </g>)}
        </g>
      </>}
      {step===3 && <>
        <Phone x={172} y={228} angle={-8+14*reveal}/>
        {range(4).map(i=>{
          const f=(t*.72+i*.25)%1;
          const outbound=p<.53;
          return <path key={i} d="M0 -75Q63 0 0 75"
            transform={`translate(${outbound ? 260+152*f : 426-152*f} 188) scale(${outbound?1:-1} ${.35+f})`}
            opacity={Math.sin(f*Math.PI)} stroke={outbound?gold:mint} strokeWidth="11" {...stroke}/>;
        })}
      </>}
      {step===4 && <>
        <Link d="M180 104H510" p={ease(p,.05,.55)} t={t}/>
        <Link d="M104 164Q98 307 265 307M557 255L489 312" p={ease(p,.43,1)} t={t}/>
        <KeySeal x={129} y={108}/>
        <Badge x={mix(149,371,reveal)} y={mix(284,316,reveal)} angle={mix(-9,0,reveal)}/>
      </>}
    </>}
  </g>;
}

// An opaque, self-contained SVG. The caller positions it inside the original
// 700 x 428 viewport. No text, logos, CSS animation, I/O or audio dependencies.
export function renderAdviceMotionPanel({sourceTitle,sourceText,locale,step,progress,elapsed}:Panel) {
  const subject=adviceMotionSubject(sourceTitle,sourceText,step);
  if (!subject || !['fr','wo','en'].includes(locale) || !Number.isFinite(progress) ||
    progress<0 || progress>1 || !Number.isFinite(elapsed) || elapsed<0) {
    throw new Error('Unmatched advice motion scene');
  }
  const Drawing={salon:Salon,parking:Street,kitchen:Kitchen,agent:Agent}[subject];
  return <svg xmlns="http://www.w3.org/2000/svg" width="700" height="428" viewBox="0 0 700 428"
    overflow="hidden" data-advice-motion={subject} data-phase={step} aria-hidden="true">
    <Drawing p={progress} t={elapsed} step={step}/>
  </svg>;
}
