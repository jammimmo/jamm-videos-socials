import React from 'react';
import {amber,white,ink,sky,line,phase,draw,shift,Question} from './FieldDiagrams';

function House({lit}:{lit:number}) {
  return <g {...line} stroke={ink}>
    <path d="M-72 0V-92L0-150L72-92V0Z" fill={white}/>
    <path d="M-91-83L0-160L91-83" strokeWidth="15"/>
    <path d="M-52-1V-67H-9V-1" fill={sky}/>
    <rect x="10" y="-67" width="43" height="45" fill={ink}/>
    <rect x="14" y="-63" width="35" height="37" fill={amber} stroke="none" opacity={lit}/>
  </g>;
}

function Lamp({p}:{p:number}) {
  // The cone starts at the existing street light on the fixed photograph.
  const on=phase(p,.02,.28), spread=phase(p,.23,.72), check=phase(p,.63,.95);
  return <g data-motion="street-light">
    <defs>
      <linearGradient id="street-beam" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor={white} stopOpacity=".87"/><stop offset="1" stopColor={amber} stopOpacity=".14"/>
      </linearGradient>
    </defs>
    <circle cx="576" cy="375" r={16+on*37} fill={amber} fillOpacity={.54*on}/>
    <ellipse cx="576" cy="375" rx="25" ry="14" fill={white} opacity={on}/>
    <path d="M558 383H593L730 860Q522 902 270 860Z" transform={'translate(576 383) scale(1 '+spread+') translate(-576 -383)'} fill="url(#street-beam)" opacity={spread}/>
    <ellipse cx="500" cy="862" rx={230*spread} ry="42" fill={amber} fillOpacity={.34*spread}/>
    <ellipse {...line} cx="500" cy="862" rx="230" ry="42" stroke={amber} {...draw(check)}/>
  </g>;
}

function GuardPost({p}:{p:number}) {
  const open=phase(p,0,.33), sweep=phase(p,.27,.84);
  return <g data-motion="guard-post" {...line}>
    <g opacity={open} transform={shift(354,859+42*(1-open))} stroke={ink}>
      <path d="M-104 0V-239H104V0Z" fill={white}/>
      <path d="M-133-225L-96-280H96L133-225Z" fill={amber}/>
      <path d="M-72-184H69V-86H-72ZM0-182V-87" fill={sky}/>
      <path d="M-97-47H97" strokeWidth="16"/>
      <path d="M-122 0H144" strokeWidth="17"/>
    </g>
    <g opacity={phase(p,.22,.45)}>
      <path d="M446 699L739 787L705 855Z" fill={amber} fillOpacity=".42" stroke="none" transform={'rotate('+(-37+37*sweep)+' 446 699)'}/>
      <path d="M484 868H765" stroke={ink} strokeWidth="22"/>
      <path d="M484 868H765" stroke={white} strokeDasharray="29 28"/>
      <path d="M548 864V788M699 864V788" stroke={amber} strokeWidth="21"/>
    </g>
    <Question x={453} y={595} v={phase(p,.64,.94)}/>
  </g>;
}

function Neighbours({p}:{p:number}) {
  const ask=phase(p,.11,.42), reply=phase(p,.48,.86);
  return <g data-motion="neighbours-talk">
    {[0,1].map(i=>{
      const v=i?reply:ask;
      return <g key={i} transform={shift(i?671:287,892)}>
        <House lit={v}/>
        <g {...line} stroke={ink} transform={shift(0,-179,v)} opacity={v}>
          <path d={i?'M6-35L0 0L-46-35H-85Q-111-35-111-63V-131Q-111-157-85-157H85Q111-157 111-131V-63Q111-35 85-35Z':'M-6-35L0 0L46-35H85Q111-35 111-63V-131Q111-157 85-157H-85Q-111-157-111-131V-63Q-111-35-85-35Z'} fill={i?sky:white}/>
          {i ? [-40,0,40].map((x,j)=><circle key={j} cx={x} cy="-96" r="10" fill={ink} opacity={phase(p,.58+j*.08,.71+j*.08)}/>) : <Question x={0} y={-96} v={ask}/>}
        </g>
      </g>;
    })}
    <path {...line} d="M408 612H547" stroke={amber} strokeWidth="10" {...draw(phase(p,.36,.55))}/>
  </g>;
}

function Walk({p}:{p:number}) {
  return <g data-motion="walk-the-street" {...line} stroke={ink}>
    {Array.from({length:9},(_,i)=>{
      const d=i/8, v=phase(p,d*.8,d*.8+.14);
      return <g key={i} transform={shift(205+548*d,904-105*d+(i%2?1:-1)*(25-15*d),1-.44*d)} opacity={v}>
        <g transform="rotate(79)" fill={i<5?amber:white} strokeWidth="5">
          <path d="M-16 5Q-23-35 0-35Q23-35 16 5Z"/><rect x="-14" y="13" width="28" height="19" rx="7"/>
        </g>
      </g>;
    })}
  </g>;
}

function Vehicle({bus=false}:{bus?:boolean}) {
  return <g {...line} stroke={ink} strokeWidth="7">
    {bus ? <>
      <rect x="-86" y="-96" width="172" height="83" rx="12" fill={sky}/>
      <path d="M-65-78H66V-45H-65ZM-24-78V-45M25-78V-45" fill={white}/>
    </> : <>
      <path d="M-75-12V-44L-50-49L-34-78H30L54-48L75-40V-12Z" fill={amber}/>
      <path d="M-38-48L-26-68H24L40-48ZM1-66V-48" fill={white}/>
    </>}
    {[-46,46].map(x=><circle key={x} cx={x} cy="-13" r="13" fill={white}/>)}
  </g>;
}

function Traffic({p}:{p:number}) {
  return <g data-motion="traffic-queue">
    <path {...line} d="M182 802H785" stroke={ink} strokeWidth="38"/>
    <path {...line} d="M182 802H785" strokeDasharray="28 32" strokeWidth="6"/>
    {[0,1,2].map(i=>{
      const advance=phase(p,.17*i,.42+.17*i);
      return <g key={i} transform={shift(643-190*i-(126+25*i)*(1-advance),776)} opacity={phase(p,.11*i,.11*i+.14)}>
        <Vehicle/>
        <rect x="-77" y="-39" width="15" height="21" rx="4" fill="#ff583b" opacity={advance}/>
      </g>;
    })}
    <g {...line} transform="translate(774 786)" stroke={ink}>
      <path d="M0 0V-192" strokeWidth="17"/><rect x="-32" y="-235" width="64" height="123" rx="16" fill={ink}/>
      <circle cy="-202" r="19" fill="#ff6545" stroke={white} strokeWidth="4"/>
      <circle cy="-147" r="18" fill="#536689"/>
    </g>
  </g>;
}

function Transit({p}:{p:number}) {
  // Come to a full stop, hold at the stop, continue on the same road.
  const stop=phase(p,0,.39), leave=phase(p,.57,.95);
  const x=257+210*stop+235*leave;
  return <g data-motion="bus-stop" {...line}>
    <path d="M183 809H778" stroke={ink} strokeWidth="29"/>
    <path d="M183 809H778" stroke={sky} {...draw((x-183)/595)}/>
    <path d="M467 792V581" stroke={ink} strokeWidth="19"/>
    <circle cx="467" cy="591" r="57" fill={white} stroke={ink}/>
    <g transform={shift(467,615,.47)}><Vehicle bus/></g>
    <circle cx="467" cy="809" r={14+15*(stop-leave)} fill={amber} stroke={ink}/>
    <g transform={shift(x,790,1.22)}><Vehicle bus/></g>
  </g>;
}

function Detour({p}:{p:number}) {
  const notice=phase(p,.15,.41), reroute=phase(p,.37,.94);
  return <g data-motion="roadworks-detour" {...line}>
    <path d="M209 849H760" stroke={ink} strokeWidth="37"/>
    <path d="M209 849H760" strokeDasharray="28 31"/>
    <path d="M209 849H328" stroke={amber} strokeWidth="14" {...draw(phase(p,.01,.22))}/>
    <g transform={shift(482,874-42*notice)} opacity={notice} stroke={ink}>
      <path d="M-55 21V-45M55 21V-45" strokeWidth="15"/>
      <rect x="-77" y="-62" width="154" height="47" rx="7" fill={white}/>
      <path d="M-55-25L-35-52M-8-25L12-52M39-25L59-52" stroke={amber} strokeWidth="16"/>
    </g>
    {([28,12] as const).map(width=><path key={width} d="M328 849V632Q328 602 358 602H609Q639 602 639 632V849H760" stroke={width===28?ink:amber} strokeWidth={width} {...draw(reroute)}/>)}
    <path d="M733 820L767 849L733 878" strokeWidth="14" stroke={amber} opacity={phase(p,.87,.97)}/>
  </g>;
}

function Journey({p,timed}:{p:number;timed:boolean}) {
  const v=phase(p,.1,.84);
  // The point and timer use the same progress and stop together.
  return <g data-motion={timed?'timed-route':'clear-route'} {...line}>
    <g transform={shift(713,788,.86)}><House lit={phase(p,.77,.96)}/></g>
    <path d="M225 827H716" stroke={ink} strokeWidth="29"/>
    <path d="M225 827H716" stroke={amber} strokeWidth="14" {...draw(v)}/>
    <circle cx="225" cy="827" r="17" fill={ink}/>
    <circle cx={225+491*v} cy="827" r="24" fill={amber} stroke={ink}/>
    {timed && <g transform="translate(421 636)">
      <path d="M0-95V-124M-24-124H24" strokeWidth="18"/>
      <circle r="95" fill={ink}/><path d="M0 0V-66" stroke={amber} strokeWidth="15" transform={'rotate('+v*300+')'}/>
    </g>}
  </g>;
}

function Neighbourhood({p}:{p:number}) {
  const join=phase(p,.41,.85);
  return <g data-motion="neighbourhood" {...line}>
    {[235,467,699].map((x,i)=><g key={x} transform={shift(x,789,.91)} opacity={phase(p,.19*i,.19*i+.23)}>
      <House lit={phase(p,.23*i,.23*i+.35)}/>
      <path d="M0 0V65" stroke={ink} strokeWidth="15"/>
    </g>)}
    <path d="M235 854H699" stroke={amber} strokeWidth="17" {...draw(join)}/>
    <Question x={467} y={546} v={phase(p,.67,.95)}/>
  </g>;
}

function Evening({p}:{p:number}) {
  const dusk=phase(p,.13,.72);
  return <g data-motion="evening-visit" {...line}>
    <g transform="translate(467 861)"><House lit={dusk}/></g>
    <circle cx="264" cy={553+223*dusk} r="54" fill={amber} opacity={1-dusk}/>
    <path d="M-5-70A72 72 0 1 0 67 25A67 67 0 0 1-5-70Z" transform={shift(682,774-201*dusk)} fill={white} stroke={ink} opacity={dusk}/>
    <path d="M220 866H729" stroke={amber} {...draw(phase(p,.59,.94))}/>
  </g>;
}

function Compare({p}:{p:number}) {
  return <g data-motion="outbound-return" {...line}>
    {[0,1].map(i=>{
      const v=phase(p,.41*i,.41*i+.46);
      return <g key={i} transform={'translate(0 '+(600+i*200)+')'}>
        <path d="M213 0H602" stroke={ink} strokeWidth="28"/>
        <path d={i?'M602 0H213':'M213 0H602'} stroke={i?sky:amber} strokeWidth="13" {...draw(v)}/>
        <path d="M-17-17L0 0L-17 17" transform={shift(i?602-389*v:213+389*v,0,i?-1:1)} stroke={i?sky:amber} strokeWidth="13"/>
        <rect x="641" y="-42" width="134" height="84" rx="9" fill={white} stroke={ink} opacity={v}/>
        <path d="M665 18H752" stroke={ink} opacity={v}/>
      </g>;
    })}
  </g>;
}

export const travel = {
  neighbourhood:Neighbourhood, evening:Evening, compare:Compare,
  lights:Lamp, guards:GuardPost, neighbours:Neighbours, walk:Walk,
  traffic:Traffic, transit:Transit, works:Detour,
  route:({p}:{p:number})=><Journey p={p} timed={false}/>,
  duration:({p}:{p:number})=><Journey p={p} timed/>,
};
