import React from 'react';
import {amber,white,ink,sky,line,phase,draw,shift,Paper,Envelope,Question} from './FieldDiagrams';

function Clause({p}:{p:number}) {
  const zoom=phase(p,.49,.91);
  return <g data-motion="lease-clause" {...line} stroke={ink}>
    <g transform={shift(344,705+42*(1-phase(p,0,.23)),1.43)}>
      <Paper highlight={phase(p,.12,.53)}/>
    </g>
    <g transform={shift(346+309*zoom,717-54*zoom,.5+.5*zoom)} opacity={phase(p,.39,.62)}>
      <path d="M80 80L133 133" strokeWidth="41"/>
      <circle r="123" fill={white} strokeWidth="13"/>
      <path d="M-57-58H47M-57 58H10" opacity=".35" strokeWidth="12"/>
      <path d="M-84 0H84" stroke={amber} strokeWidth="51"/>
      <path d="M-80 0H84" strokeWidth="15"/>
    </g>
  </g>;
}

// A location raises a question. No number of days or legal conclusion
// is inferred from an illustration.
function Deadline({p}:{p:number}) {
  const pin=phase(p,0,.29), back=phase(p,.24,.79);
  return <g data-motion="location-notice-window" {...line}>
    <g transform={shift(704,718-52*(1-pin))} opacity={pin} stroke={ink}>
      <path d="M0 0Q-78-94-78-143a78 78 0 1 1 156 0Q78-94 0 0Z" fill={amber}/>
      <path d="M-35-113V-148L0-178L35-148V-113ZM0-114V-138" fill={white}/>
    </g>
    <path d="M242 772H711" stroke={ink} strokeWidth="33"/>
    <path d="M704 772H248" stroke={amber} strokeWidth="14" {...draw(back)}/>
    <circle cx="704" cy="772" r="19" fill={white} stroke={ink} opacity={pin}/>
    <path d="M23-22L0 0L23 22" transform={shift(704-456*back,772)} stroke={amber} strokeWidth="13" opacity={back}/>
    <g transform={shift(256,660,.83)} opacity={phase(p,.59,.83)}><Envelope/></g>
    <Question x={470} y={767} v={phase(p,.71,.95)}/>
  </g>;
}

function Law({p}:{p:number}) {
  const open=phase(p,0,.39), compare=phase(p,.39,.87);
  return <g data-motion="consult-law" {...line}>
    <g transform={'translate(393 748) scale('+(.18+.82*open)+' 1)'} stroke={ink}>
      <path d="M-206-156Q-100-177 0-114Q100-177 206-156V133Q100 112 0 168Q-100 112-206 133Z" fill="#275aa5"/>
      <path d="M-189-175Q-100-192 0-136Q100-192 189-175V110Q100 93 0 146Q-100 93-189 110ZM0-133V141" fill={white}/>
      <path d="M-158-116L-55-96M-158-64L-52-44M-158-12L-54 7M-158 40L-69 57M38-95L149-119M38-44L149-68M38 8L149-15M38 60L129 40" strokeOpacity=".46"/>
      <path d="M37-44L145-67" stroke={amber} strokeWidth="28" {...draw(compare)}/>
      <path d="M37-44L145-67" strokeWidth="9"/>
    </g>
    <g transform={shift(727,657-49*compare,.72)} opacity={phase(p,.51,.82)}><Paper highlight={phase(p,.7,.95)}/></g>
    <path d="M535 681L648 616" stroke={amber} strokeWidth="10" {...draw(phase(p,.64,.88))}/>
  </g>;
}

function Receipt({p}:{p:number}) {
  const split=phase(p,0,.27), send=phase(p,.26,.56), back=phase(p,.53,.85), file=phase(p,.8,.97);
  return <g data-motion="registered-receipt" {...line} stroke={ink}>
    <path d="M276 644H700" stroke={ink} strokeWidth="22"/>
    <path d="M276 644H700" stroke={amber} {...draw(send)}/>
    <path d="M699 770H292" stroke={white} strokeWidth="10" {...draw(back)}/>
    <path d="M185 913V767H263L290 794H406V913Z" fill={sky} opacity={split}/>
    <g transform={shift(290,642+182*file,.77)}><Paper/></g>
    <g transform={shift(290+140*split+272*send,642,.94)}><Envelope/></g>
    <g transform={shift(702-396*back,677+96*back+76*file,.55)} opacity={phase(p,.48,.61)}>
      <Paper highlight={back}/>
      <circle cx="55" cy="75" r="31" stroke="#24608d" strokeWidth="12"/>
    </g>
    <path d="M187 917L172 820H418L405 917Z" fill={amber} opacity={split}/>
  </g>;
}

export const notice={clause:Clause,deadline:Deadline,law:Law,receipt:Receipt};
