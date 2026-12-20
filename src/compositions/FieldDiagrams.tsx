import React from 'react';

export const amber = '#ffad4d', white = '#fff3df', ink = '#06204a', sky = '#92ddf9';
export const line = {fill:'none',stroke:white,strokeWidth:8,strokeLinecap:'round',strokeLinejoin:'round'} as const;

// Absolute, seekable phases. A short spoken line and a long one both end
// on the useful result. Re-rendering a range never resets the action.
export function phase(p:number, start:number, end:number) {
  const v = Math.max(0, Math.min(1, (p-start)/(end-start)));
  return v*v*(3-2*v);
}
export function draw(v:number) {
  return {pathLength:1,strokeDasharray:'1 2',strokeDashoffset:1-v,strokeOpacity:v>0 ? 1 : 0};
}
export function shift(x:number,y:number,scale=1) {
  return 'translate('+x+' '+y+') scale('+scale+')';
}

// No simulated text or certificates on the paper.
export function Paper({highlight=0}:{highlight?:number}) {
  return <g {...line} stroke={ink}>
    <path d="M-98-131H54L98-87V131H-98Z" fill={white}/>
    <path d="M54-131V-87H98" fill={sky}/>
    <path d="M-67-80H9" strokeWidth="13"/>
    <path d="M-67-36H63M-67 55H38M-67 92H-8" strokeWidth="8" strokeOpacity=".55"/>
    <path d="M-66 9H62" stroke={amber} strokeWidth="30" {...draw(highlight)}/>
    <path d="M-67 9H60" strokeWidth="9"/>
  </g>;
}

export function Envelope() {
  return <g {...line} stroke={ink}>
    <rect x="-84" y="-54" width="168" height="108" rx="10" fill={white}/>
    <path d="M-77 45L-18-1M77 45L18-1"/>
    <path d="M-78-45L0 14L78-45" fill={amber}/>
  </g>;
}

export function Question({x,y,v}:{x:number;y:number;v:number}) {
  return <g {...line} transform={shift(x,y,.7+.3*v)} opacity={v} stroke={ink}>
    <circle r="47" fill={amber}/>
    <path d="M-15-10C-15-33 17-32 15-12Q15-5 5 1Q0 4 0 10" strokeWidth="10"/>
    <circle cy="26" r="6" fill={ink} stroke="none"/>
  </g>;
}
