import React from 'react';
import {amber,white,ink,sky,line,phase,draw,shift,Paper,Question} from './FieldDiagrams';

// All parcel outlines stay on illustrated plans. Only the marker or
// the stain present on the registered photograph is traced on location.
function Survey({p}:{p:number}) {
  const legs=phase(p,0,.3), sight=phase(p,.24,.68), focus=phase(p,.62,.96);
  return <g data-motion="survey-instrument" {...line}>
    <g transform="translate(282 650)" opacity={legs}>
      <path d={'M'+(-84*legs)+' 237L0 0L'+(90*legs)+' 237M0 0V251'} stroke={ink} strokeWidth="22"/>
      <path d={'M'+(-84*legs)+' 237L0 0L'+(90*legs)+' 237M0 0V251'} stroke={amber} strokeWidth="9"/>
      <rect x="-54" y="-103" width="108" height="110" rx="16" fill={amber} stroke={ink}/>
      <g transform={'rotate('+((1-sight)*-28+50*sight)+' 0 -51)'}>
        <rect x="-71" y="-75" width="141" height="48" rx="7" fill={white} stroke={ink}/>
        <path d="M65-77V-25" stroke={ink} strokeWidth="19"/>
      </g>
    </g>
    <path d="M335 664L500 860" stroke={white} strokeDasharray="12 15" opacity={phase(p,.64,.78)}/>
    <ellipse cx="500" cy="860" rx="72" ry="34" stroke={amber} {...draw(focus)}/>
  </g>;
}

function Dispute({p}:{p:number}) {
  const a=phase(p,0,.41), b=phase(p,.25,.7);
  return <g data-motion="overlapping-claims" {...line} stroke={ink}>
    <rect x="184" y="518" width="601" height="346" rx="14" fill={white}/>
    <path d="M209 616H755M207 721H747M407 551V834M529 551V839" strokeWidth="3" opacity=".17" strokeDasharray="12 10"/>
    <path d="M236 582H535V804H236Z" fill={sky} fillOpacity={.5*a} stroke="#175f93" {...draw(a)}/>
    <path d="M431 582H730V804H431Z" fill={amber} fillOpacity={.34*b} stroke="#ac5415" {...draw(b)}/>
    <g opacity={phase(p,.58,.78)} stroke="#ae5016" strokeWidth="6">
      {[0,1,2,3].map(i=><path key={i} d="M440 620l87-29" transform={'translate(0 '+i*57+')'}/>)}
    </g>
    <Question x={483} y={693} v={phase(p,.68,.95)}/>
  </g>;
}

function MapSheet({p,locate}:{p:number;locate:boolean}) {
  const open=phase(p,0,.38), trace=phase(p,.23,.7);
  return <g data-motion={locate?'confirm-boundary':'survey-papers'} {...line}>
    {!locate && <g transform={shift(323,649,.99)} opacity={phase(p,0,.21)}><Paper/></g>}
    <g transform={'translate('+(locate?205:296)+' 501) scale('+(.31+.69*open)+' 1)'} stroke={ink}>
      <path d="M0 17L139 0L289 23L432 6V240L289 257L139 234L0 251Z" fill={white}/>
      <path d="M139 4V231M289 26V252" strokeWidth="4" opacity=".32"/>
      <path d="M35 87L243 39L386 93L292 206L60 178Z" strokeWidth="11" stroke="#165887" fill={sky} fillOpacity={.46*trace} {...draw(trace)}/>
      {[[35,87],[243,39],[386,93],[292,206],[60,178]].map(([x,y],i)=><circle key={x} cx={x} cy={y} r="12" fill={amber} strokeWidth="5" opacity={phase(p,.19+i*.09,.32+i*.09)}/>)}
    </g>
    {locate ?
      <><path d="M497 707L500 853" stroke={amber} strokeWidth="12" {...draw(phase(p,.64,.85))}/>
        <ellipse cx="500" cy="860" rx="73" ry="39" {...draw(phase(p,.75,.96))}/>
        <Question x={620} y={850} v={phase(p,.78,.96)}/></> :
      <g transform={shift(323+149*trace,590+61*trace)} opacity={phase(p,.33,.63)}>
        <path d="M55 55L126 126" stroke={ink} strokeWidth="31"/>
        <circle r="78" fill={white} fillOpacity=".18" stroke={ink} strokeWidth="14"/>
        <circle r="68" stroke={amber} strokeWidth="6"/>
      </g>}
  </g>;
}

function TraceStain({p}:{p:number}) {
  const capture=phase(p,.61,.85);
  return <g data-motion="record-stain" {...line}>
    {[20,9].map(w=><path key={w} d="M176 656Q228 640 303 665L397 672Q443 682 480 735L554 706L604 729Q702 671 766 691L804 711" strokeWidth={w} stroke={w===20?ink:amber} {...draw(phase(p,.01,.7))}/>)}
    <g opacity={phase(p,.13,.38)} transform={'translate(478 705) scale('+(1.08-.08*capture)+')'}>
      {[21,9].map(w=><path key={w} d="M-267-68V-121H-197M197-121H267V-68M267 68V121H197M-197 121H-267V68" strokeWidth={w} stroke={w===21?ink:white}/>)}
      <rect x="-265" y="-118" width="530" height="237" stroke="none" fill={white} opacity={.67*Math.sin(Math.PI*capture)}/>
    </g>
    <circle cx="690" cy="542" r="17" fill={amber} stroke={ink} opacity={capture}/>
  </g>;
}

function Window({p}:{p:number}) {
  return <g data-motion="window-seal" {...line} stroke={ink}>
    <g opacity={phase(p,0,.22)}>
      <rect x="209" y="517" width="400" height="332" rx="8" fill={white}/>
      <path d="M246 555H572V809H246ZM409 555V809" fill={sky}/>
      <path d="M617 512L722 467V801L617 852" fill={white} fillOpacity=".51"/>
    </g>
    <path d="M246 555V809H572V555H246" stroke="#d66512" strokeWidth="17" {...draw(phase(p,.1,.64))}/>
    <path d="M722 469V801L615 852" stroke={amber} strokeWidth="15" {...draw(phase(p,.54,.87))}/>
    <Question x={706} y={803} v={phase(p,.71,.96)}/>
  </g>;
}

function Plumbing({p,repair}:{p:number;repair:boolean}) {
  const inspect=phase(p,.09,.49), hit=phase(p,.3,.72), tighten=phase(p,.42,.8);
  const drop=repair?1-tighten:1;
  return <g data-motion={repair?'tighten-joint':'check-pipes'} {...line}>
    {[72,50].map(w=><path key={w} d="M218 594H542Q667 594 667 719" strokeWidth={w} stroke={w===72?ink:white}/>)}
    <path d="M218 594H542Q667 594 667 719" stroke={sky} strokeWidth="21" {...draw(inspect)}/>
    <path d="M422 569V504M354 504H490" stroke={ink} strokeWidth="31"/>
    <path d="M354 504H490" stroke={amber} strokeWidth="13"/>
    <rect x="616" y="680" width="102" height="46" stroke={ink} rx="11" fill={amber}/>
    <g transform={shift(667,758+119*hit)} opacity={Math.sin(hit*Math.PI)}>
      <path d="M0-28C-68 45 68 45 0-28Z" fill={sky} stroke={ink}/>
    </g>
    <ellipse cx="667" cy="913" rx={24+75*phase(p,.68,.94)} ry="14" stroke={sky} opacity={drop*phase(p,.63,.77)}/>
    {repair ? <g opacity={phase(p,.12,.35)} transform={'translate(667 703) rotate('+(-48+48*tighten)+')'}>
      <path d="M-9-56Q-64-72-81-19H-257A22 22 0 0 0-257 25H-80Q-60 73-9 57L-56 26V-31Z" fill={sky} stroke={ink}/>
      <circle cx="-250" r="9" fill={ink} stroke="none"/>
    </g> : <Question x={529} y={814} v={phase(p,.66,.94)}/>}
  </g>;
}

function Observations({p}:{p:number}) {
  return <g data-motion="dated-observations" {...line} stroke={ink}>
    <path d="M289 867H667" stroke={amber} strokeWidth="14" {...draw(phase(p,.25,.78))}/>
    {[289,667].map((x,i)=><g key={x} transform={shift(x,867)} opacity={phase(p,i*.48,i*.48+.34)}>
      <circle r="18" fill={white}/><path d="M0-14V-80"/>
      <rect x="-103" y="-279" width="206" height="196" rx="13" fill={white}/>
      <path d="M-98-221H99M-57-293V-253M57-293V-253"/>
      <path d="M-77-177Q-30-185 0-155L18-166L40-153L78-179" stroke="#946130"/>
    </g>)}
  </g>;
}

export const property = {
  survey:Survey, dispute:Dispute,
  plan:({p}:{p:number})=><MapSheet p={p} locate={false}/>,
  limits:({p}:{p:number})=><MapSheet p={p} locate/>,
  observe:TraceStain, window:Window, dates:Observations,
  pipes:({p}:{p:number})=><Plumbing p={p} repair={false}/>,
  repair:({p}:{p:number})=><Plumbing p={p} repair/>,
};
