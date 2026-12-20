import React from 'react';

/**
 * All motion is a pure function of narration time. No timers, random frames,
 * external assets or inferred prices/measurements. Coordinates are local to
 * the 700 x 428 drawing, before the destination transform.
 */
const topics = [
  ['parking', /\b(?:parking|garage|garerez|voiture|stationnement)\b/],
  ['rain', /\b(?:inond\w*|pluie|ruissellement)\b/],
  ['lighting', /\b(?:eclair\w*|lampadaires?|rue le soir)\b/],
  ['storefront', /\b(?:boutique|passants?|vitrine)\b/],
  ['route', /\b(?:ecole|trajet|quartier|transports?)\b/],
  ['boundary', /\b(?:bornage|parcelle|terrain declasse|limites?|finit exactement)\b/],
  ['construction', /\b(?:terrain|batir|permis|chantier|construire|construction)\b/],
  ['cooling', /\bclim\w*\b/],
  ['washer', /\blave[ -]linge\b/],
  ['network', /\b(?:fibre|internet|wi[ -]?fi)\b/],
  ['blackout', /\b(?:courant|coupures?|electricite)\b/],
  ['leak', /\b(?:aureole|infiltration|plafond|fuites?|humidite)\b/],
  ['window', /\b(?:fenetres?|volets?)\b/],
  ['furniture', /\b(?:meuble\w*|equiper|mobilier)\b/],
  ['inspection', /\b(?:photograph\w*|etat des lieux|reparer|defauts?|travaux|visio)\b/],
  ['insurance', /\b(?:assurance|garanties?|couverture)\b/],
  ['payment', /\b(?:mobile|payer|paiement|acompte|verse\w*|caution|depot)\b/],
  ['costs', /\b(?:montants?|loyers?|commission|honoraires|charges?|frais|colocation|recus?|quittances?)\b/],
  ['identity', /\b(?:identite|agents?|agences?|appartient|proprietaires?|qui visitera)\b/],
  ['contract', /\b(?:titre foncier|bail|clauses?|preavis|contrat)\b/],
] as const;

export type IllustratedTopic = (typeof topics)[number][0];

export function illustratedTopic(title: string): IllustratedTopic | undefined {
  const folded = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return topics.find(([, pattern]) => pattern.test(folded))?.[0];
}

const ink = '#061E48', sea = '#134997', cobalt = '#2769B7', glass = '#91DAFF';
const sun = '#FF8617', sand = '#FFCA80', paper = '#FFF1DC', mist = '#C8E4FF';
const ease = (n: number) => {
  const p = Math.max(0, Math.min(1, n));
  return p * p * (3 - 2 * p);
};
type Shot = {topic: IllustratedTopic; p: number; t: number; step: number; words: string};

function Palette() {
  return <defs>
    <linearGradient id="jam-twilight" x2="0" y2="1">
      <stop stopColor={ink}/><stop offset=".58" stopColor="#365C9A"/><stop offset="1" stopColor="#FFAE6B"/>
    </linearGradient>
    <linearGradient id="jam-lamp" x2="0" y2="1">
      <stop stopColor={paper}/><stop offset="1" stopColor={sand} stopOpacity=".08"/>
    </linearGradient>
    <linearGradient id="jam-paper" x2=".4" y2="1">
      <stop stopColor="#FFFFFF"/><stop offset="1" stopColor={mist}/>
    </linearGradient>
    <linearGradient id="jam-blue" x2=".9" y2=".6">
      <stop stopColor="#3B8BDE"/><stop offset="1" stopColor={sea}/>
    </linearGradient>
    <clipPath id="jam-scene"><rect x="3" y="6" width="694" height="416" rx="38"/></clipPath>
  </defs>;
}

function Palm({x, y, scale, t}: {x: number; y: number; scale: number; t: number}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} fill={ink}>
    <path d="M-4 0Q2-50-13-124Q9-71 11 0Z"/>
    <g transform={`rotate(${Math.sin(t * 2) * 4} -12 -122)`}>
      <path d="M-12-122q-47-34-79 16 33-17 79-16Q-53-95-44-61q8-29 32-61Q21-99 25-61q12-48-37-61 44-11 82 12-29-50-82-12Q1-165 42-166q-50-20-54 44-17-56-56-46 42 15 56 46Z"/>
    </g>
  </g>;
}

function Street({topic, p, t, step, words}: Shot) {
  const rainy = topic === 'rain', parking = topic === 'parking', shop = topic === 'storefront';
  const dusk = topic === 'lighting' ? .16 + .84 * ease(t / 3.6)
    : shop ? [0, .04, .34, .92, .68][step] : rainy ? .72 : .16;
  const lamp = ease((dusk - .25) * 1.8);
  const travel = parking ? 60 + 300 * ease(t / 3) : -170 + (t * 169) % 886;
  const rise = rainy ? 21 + 38 * (/apres|retrait|evacu/.test(words) ? 1 - p : p) : 0;
  return <g clipPath="url(#jam-scene)">
    <rect width="700" height="428" fill="url(#jam-twilight)"/>
    <rect width="700" height="260" fill="#96D7FE" opacity={.82 * (1 - dusk)}/>
    <circle data-subject-motion="sunset" cx={440 + dusk * 94} cy={64 + 138 * dusk} r="53" fill={sand}/>
    <g transform={`translate(${-12 - 10 * Math.sin(t * .6)} 0)`} fill="#2E5687">
      {[112, 150, 95, 137, 178, 125, 91, 144, 121, 106, 179].map((h, i) =>
        <path key={i} d={`M${i * 69} 265v-${h}h59v${h}z`}/>)}
    </g>
    <path d="M0 279V98h222v181Z" fill={paper}/>
    <path d="M0 91h237v19H0zM0 115h222v30H0z" fill={sun}/>
    <rect x="0" y="156" width="208" height="107" fill={ink}/>
    <path d="M26 156v106m76-106v106m77-106v106" stroke={cobalt} strokeWidth="7"/>
    {shop && <g>{Array.from({length:7}, (_,i) =>
      <path key={i} d={`M${i * 32} 128h32v35a16 16 0 0 1-32 0Z`} fill={i % 2 ? paper : sun}/>)}</g>}
    <path d="M0 268h700v160H0z" fill={ink}/>
    <path d="M0 272h700M0 410h700" stroke={cobalt} strokeWidth="8"/>
    <path d="M0 358h700" stroke={mist} strokeDasharray="56 35" strokeWidth="5" opacity=".58"/>
    <Palm x={638} y={269} scale={1.2} t={t}/>
    <Palm x={277} y={269} scale={.68} t={t + 1}/>
    {parking ? <g>
      <path d="M341 377V289h193v88" stroke={mist} strokeWidth="6" fill="none"/>
      <path d="M341 377V289h193v88" stroke={sun} strokeWidth="8" fill="none" pathLength="1"
        strokeDasharray={`${p} 1`}/>
      <path d="M532 266V164" stroke={mist} strokeWidth="8"/>
      <rect x="498" y="103" width="68" height="68" rx="12" stroke={paper} strokeWidth="4" fill={sea}/>
      <text x="532" y="154" fill={paper} fontWeight="800" fontSize="47" textAnchor="middle">P</text>
    </g> : <g>
      <path d="M402 276V96q0-27 27-27h61" stroke={ink} strokeWidth="11" fill="none"/>
      <rect x="455" y="62" width="61" height="19" rx="9" fill={ink}/>
      <g data-subject-motion="lamp-cone" opacity={lamp}>
        <path d="M466 79h39l106 243H356Z" fill="url(#jam-lamp)"/>
        <ellipse cx="482" cy="320" rx="130" ry="22" fill={sand} opacity=".27"/>
        <rect x="459" y="74" width="53" height="9" rx="4" fill={paper}/>
      </g>
    </g>}
    <g data-subject-motion="car" transform={`translate(${travel} ${parking ? 310 : 305})`}>
      <ellipse cx="78" cy="48" rx="89" ry="10" fill="#03132A"/>
      <path d="M0 37v-29q0-10 16-13l19-30h68l32 31 22 4q9 1 9 12v25Z" fill={sun}/>
      <path d="M28-6l14-23h24v23zm46-23h25l24 23H74Z" fill={ink}/>
      <path d="M5 16h16m126-7h18" stroke={paper} strokeWidth="8"/>
      {[31,132].map(x=><g key={x} transform={`translate(${x} 35) rotate(${travel * 3})`}>
        <circle r="19" fill={ink}/><circle r="10" fill={mist}/><path d="M-8 0H8" stroke={sea} strokeWidth="4"/>
      </g>)}
    </g>
    {topic === 'route' && <g>
      <path d="M54 384H204Q244 384 267 339L296 281Q310 248 352 248H539" fill="none" stroke={sand}
        strokeWidth="9" pathLength="1" strokeDasharray={`${p} 1`}/>
      <path d="M539 251Q501 213 501 192a38 38 0 1 1 76 0Q577 213 539 251" fill={sun}/>
      <circle cx="539" cy="192" r="14" fill={paper}/>
    </g>}
    {rainy && <g>
      <path data-subject-motion="water-level" d={`M0 ${421-rise}q60-11 120 0t120 0t120 0t120 0t120 0t120 0v90H0Z`} fill={glass} opacity=".72"/>
      {Array.from({length:40},(_,i)=><path key={i} d={`M${i*107%711} ${(i*127+t*360)%458-22}l-10 26`}
        stroke={mist} strokeWidth="3" strokeLinecap="round" opacity=".6"/>)}
    </g>}
    {shop && <g transform="translate(572 89)">
      <circle r="56" fill={paper} stroke={ink} strokeWidth="6"/>
      <path d="M0 0v-39" transform={`rotate(${step * 114 + p * 48})`} stroke={ink} strokeWidth="7"/>
      <path d="M0 0v-47" transform={`rotate(${p * 360})`} stroke={sun} strokeWidth="5"/>
    </g>}
  </g>;
}

function Plot({topic,p,t,words}: Shot) {
  const build = topic === 'construction' && !/bornage|limites?|parcelle/.test(words);
  const lift = ease((p - .15) / .76);
  const boundaries = [[54,203],[319,79],[646,207],[374,357]];
  return <g>
    <ellipse cx="352" cy="307" rx="288" ry="92" fill={ink} opacity=".52"/>
    <path d="M38 206 319 65 662 204 376 373Z" fill="url(#jam-blue)"/>
    <path d="M38 206 376 373 662 204V235L376 403 38 234Z" fill={ink}/>
    <path d="M38 206 376 373V403L38 234Z" fill={sea}/>
    <path d="M112 170l333 163M183 133l335 157M254 98l334 151M119 246l281-148M205 289l281-157M292 331l278-165"
      stroke={glass} strokeWidth="2" opacity=".55"/>
    <path data-subject-motion="survey" d="M54 203 319 79 646 207 374 357Z" stroke={sand} strokeWidth="8"
      pathLength="1" strokeDasharray={`${ease(p * 1.5)} 1`} fill="none" strokeLinejoin="round"/>
    {boundaries.map(([x,y],i)=><g key={x} transform={`translate(${x} ${y-23*(1-ease(p*6-i))})`}
      opacity={ease(p*6-i)}>
      <path d="M0 0V-51" stroke={paper} strokeWidth="7"/><circle cy="-51" r="11" fill={sun}/>
    </g>)}
    {build && <g transform="translate(350 255)" strokeWidth="5" strokeLinejoin="round">
      <path data-subject-motion="walls" d={`M-131 -46L0 17l132-69v${-97*lift}L0 ${17-97*lift}l-131-63Z`}
        stroke={mist} fill={sea}/>
      <g transform={`translate(0 ${-97*lift})`}>
        <path d="M-131-46 0 17 132-52 0-107Z" fill={ink} stroke={glass}/>
        <path d="M0 17V-39L132-102V-52M-131-46v-56l131 63" fill="none" stroke={sand} strokeDasharray="10 6" opacity={lift}/>
      </g>
    </g>}
    {!build && <g transform={`translate(${185+298*ease(p)} ${186+Math.sin(t*2)*17})`}>
      <circle r="66" fill={ink} stroke={mist} strokeWidth="9"/>
      <path d="M-40 22L0 0l43 22M0 0v-43" fill="none" stroke={sun} strokeWidth="9"/>
      <path d="M43 52l49 50" stroke={paper} strokeWidth="19" strokeLinecap="round"/>
    </g>}
  </g>;
}

function Room({topic,p,t,step,words}: Shot) {
  const dark = topic === 'blackout' ? ease((p-.25)*6) * (1-ease((p-.78)*5)) : 0;
  const photo = topic === 'inspection', fault = topic === 'leak' || (photo && /aureole|humidite|plafond/.test(words));
  const open = topic === 'window' ? Math.sin(p * Math.PI) : .06;
  const seat = topic === 'furniture' ? ease(p) : 1;
  return <g clipPath="url(#jam-scene)">
    <rect width="700" height="428" fill="url(#jam-paper)"/>
    <path d="M0 0L87 53V322L0 428ZM700 0L587 53V322L700 428Z" fill="#84B4E0"/>
    <path d="M0 0H700L587 53H87Z" fill={paper}/>
    <path d="M0 428L87 322H587L700 428Z" fill={cobalt}/>
    <path d="M170 322l-43 106m152-106-17 106m130-106 17 106m87-106 43 106M50 370h588" stroke={mist} strokeWidth="2" opacity=".54"/>
    <rect x="113" y="86" width="196" height="167" fill={paper} stroke={sea} strokeWidth="6"/>
    <rect x="124" y="97" width="174" height="145" fill={glass}/>
    <circle cx="254" cy="138" r="25" fill={sun}/>
    <path d="M124 242v-62h50v25h26v-44h37v63h29v-26h32v44Z" fill={cobalt}/>
    <path d="M211 95V245" stroke={paper} strokeWidth="9"/>
    <path data-subject-motion="window" d={`M122 97l${77-56*open} ${-20*open}v${145+40*open}L122 242Z`}
      fill={mist} fillOpacity=".36" stroke={paper} strokeWidth="8"/>
    <path d="M110 261h204" stroke={ink} strokeWidth="9"/>
    {topic === 'washer' ? <g>
      <rect x="330" y="116" width="185" height="235" rx="10" fill={paper} stroke={sea} strokeWidth="5"/>
      <circle cx="422" cy="247" r="70" fill={ink} stroke={cobalt} strokeWidth="12"/>
      <path d="M366 246q21-35 56 0t56 0a56 56 0 1 1-112 0Z" fill={glass}
        transform={`rotate(${t*150} 422 247)`}/>
      <path d="M515 150h35V74M515 311h53v38M332 141H320V67H294" fill="none" stroke={sea} strokeWidth="7"/>
      <path d={/prise/.test(words) ? 'M332 141H320V67H294' : /evacuation|tuyau/.test(words) ? 'M515 311h53v38' : 'M515 150h35V74'}
        pathLength="1" strokeDasharray={`${p} 1`} stroke={sun} strokeWidth="10" fill="none"/>
      <circle cx="484" cy="144" r="11" fill={sun}/>
    </g> : <g data-subject-motion="furnish" transform={`translate(${(1-seat)*350} 0)`} opacity={seat}>
      <path d="M280 336v23m250-23v23" stroke={ink} strokeWidth="11"/>
      <rect x="266" y="206" width="284" height="127" rx="30" fill={sea}/>
      <rect x="296" y="215" width="103" height="68" rx="16" fill={cobalt}/>
      <rect x="410" y="215" width="103" height="68" rx="16" fill={cobalt}/>
      <rect x="320" y="238" width="58" height="58" rx="10" transform="rotate(-13 349 267)" fill={sun}/>
      <rect x="263" y="278" width="286" height="59" rx="15" fill={ink}/>
      <rect x="276" y="275" width="263" height="35" rx="13" fill={cobalt}/>
      <rect x="248" y="244" width="48" height="93" rx="15" fill={sea}/>
      <rect x="520" y="244" width="48" height="93" rx="15" fill={sea}/>
    </g>}
    {topic === 'cooling' && <g>
      <rect x="347" y="67" width="210" height="70" rx="12" fill={paper} stroke={sea} strokeWidth="5"/>
      <path d="M364 115h176" stroke={ink} strokeWidth="10"/>
      <circle cx="531" cy="91" r="6" fill={sun}/>
      {[0,1,2,3].map(i=><path key={i} data-subject-motion="airflow"
        d={`M${379+i*47} 130q-7 63 -100 68`} stroke={i===3 ? sun : cobalt} strokeWidth="9" strokeLinecap="round"
        fill="none" strokeDasharray="53 80" strokeDashoffset={-t*98+i*22}/>)}
    </g>}
    {topic === 'network' && <g>
      <rect x="107" y="308" width="125" height="35" rx="10" fill={ink}/>
      <path d="M119 308v-35m102 35v-35" stroke={ink} strokeWidth="9"/>
      {[0,1,2].map(i=><path key={i} d="M-50-30q50-43 100 0" fill="none" stroke={sun} strokeWidth="8"
        transform={`translate(169 299) scale(${.5+i*.38})`} opacity={.25+.75*(1-(t*1.2+1-i*.22)%1)}/>)}
      <path d="M120 340v42h469v-102h88" fill="none" stroke={sand} strokeWidth="8" pathLength="1"
        strokeDasharray={`${p} 1`}/>
    </g>}
    {fault && <g>
      <ellipse cx="422" cy="60" rx={48+p*46} ry={24+8*p} fill="#D7904F" opacity=".66"/>
      <path d="M409 52l16 16-14 16 24 16" fill="none" stroke={ink} strokeWidth="5"/>
      <path d="M435 98q-22 35 0 35t0-35Z" transform={`translate(0 ${(t%1)**2*104})`} fill={cobalt}/>
    </g>}
    {photo && <g data-subject-motion="focus-brackets" transform={`translate(${(fault?422:step===1?213:426)+48*(p-.5)} ${fault?119:step===1?177:260})`}>
      <path d="M-68-87h-46v42m0 90v42h46m136 0h46v-42m0-90v-42H68" fill="none" stroke={sun} strokeWidth="10"/>
      <path d={`M-105 ${-78+156*p}h210`} stroke={sun} strokeWidth="5"/>
    </g>}
    {topic === 'blackout' && <g>
      <rect width="700" height="428" fill={ink} opacity={.64*dark}/>
      <path d="M436 0v97" stroke={ink} strokeWidth="7"/>
      <circle cx="436" cy="104" r="56" fill={sand} opacity={.4*(1-dark)}/>
      <circle cx="436" cy="104" r="27" fill={dark>.7?ink:sun}/>
    </g>}
  </g>;
}

function Papers({topic,p,t,step,words}: Shot) {
  const paid = topic === 'payment', identity = topic === 'identity', costs = topic === 'costs';
  const row = /date|delai|preavis|periode/.test(words) ? 0 : /charge|montant|prix|frais/.test(words) ? 1
    : /signature|reparation|condition/.test(words) ? 2 : (step+2)%3;
  const enter = ease(p*3);
  const trace = ease((p-.12)*1.2);
  const y = 162 + row*61;
  return <g>
    <ellipse cx="353" cy="379" rx="291" ry="35" fill={ink} opacity=".45"/>
    <path d="M54 99q0-29 28-29h134l42 32h255v264H54Z" fill={sun} transform="rotate(-7 271 215)"/>
    <g transform={`translate(${-36*(1-enter)} ${20*(1-enter)}) rotate(${-6*(1-enter)} 278 198)`}>
      <rect x="109" y="24" width="370" height="366" rx="17" fill="url(#jam-paper)"/>
      <path d="M142 80l33-27 33 27m-56-5v26h46V75" stroke={sea} strokeWidth="7" fill="none"/>
      <path d="M234 65h198m-198 23h111" stroke={cobalt} strokeWidth="9" strokeLinecap="round"/>
      {[0,1,2].map(i=><g key={i} transform={`translate(144 ${150+i*61})`}>
        <rect width="23" height="23" rx="4" stroke={sea} strokeWidth="4" fill="none"/>
        <path d="M54 10h190m-190 19h114" stroke={row===i?ink:cobalt} strokeWidth="7" strokeLinecap="round"/>
      </g>)}
      <path data-subject-motion="clause" d={`M194 ${y+29}h201`} stroke={sun} strokeWidth="8" strokeLinecap="round"
        pathLength="1" strokeDasharray={`${trace} 1`}/>
      <path d="M143 345h114m49-5 39-18-21 32 61-25-9 12h42" fill="none" stroke={cobalt} strokeWidth="6"/>
    </g>
    {paid ? <g transform={`translate(${460-39*enter} ${90+74*(1-enter)}) rotate(8 86 145)`}>
      <rect width="174" height="296" rx="26" fill={ink} stroke={glass} strokeWidth="4"/>
      <rect x="12" y="31" width="150" height="221" rx="11" fill="url(#jam-blue)"/>
      <path d="M61 17h52M64 273h46" stroke={mist} strokeWidth="6" strokeLinecap="round"/>
      <circle cx="87" cy="103" r="44" fill={sand}/>
      <path d="M63 103h48m-19-19 19 19-19 19" stroke={ink} strokeWidth="8" fill="none" strokeLinejoin="round"
        pathLength="1" strokeDasharray={`${trace} 1`}/>
      <path d="M36 177h102m-102 23h73" stroke={mist} strokeWidth="9" strokeLinecap="round"/>
    </g> : costs ? <g transform={`translate(415 ${80+40*(1-enter)})`}>
      <rect width="201" height="276" rx="26" fill={ink} stroke={glass} strokeWidth="4"/>
      <rect x="24" y="21" width="153" height="60" rx="10" fill={sea}/>
      <path d="M47 51h107" fill="none" stroke={sand} strokeWidth="7" pathLength="1" strokeDasharray={`${trace} 1`}/>
      {Array.from({length:9},(_,i)=><rect key={i} x={26+i%3*55} y={111+Math.floor(i/3)*51} width="39" height="37" rx="8"
        fill={Math.floor(t*3.5)%9===i?sun:i===8?sand:mist}/>)}
    </g> : topic === 'insurance' ? <g transform={`translate(${520-64*trace} ${220+28*(1-enter)})`}>
      <path d="M0-115Q47-81 102-81V-9Q102 78 0 132Q-102 78-102-9V-81Q-47-81 0-115Z"
        fill="url(#jam-blue)" stroke={sand} strokeWidth="10" strokeLinejoin="round"/>
      <path d="M-62 0 0-49 62 0M-44-12V44H44V-12" fill="none" stroke={paper} strokeWidth="10"
        strokeLinejoin="round" pathLength="1" strokeDasharray={`${p} 1`}/>
    </g> : <g data-subject-motion="magnify" transform={`translate(${492-169*trace} ${identity?94+90*trace:y+10*Math.sin(t*2)})`}>
      <path d="M57 57l79 76" stroke={ink} strokeWidth="31" strokeLinecap="round"/>
      <circle r="78" fill={glass} fillOpacity=".45" stroke={sea} strokeWidth="15"/>
      <path d="M-56-21A60 60 0 0 1-12-59" stroke={paper} strokeWidth="8" fill="none" strokeLinecap="round"/>
    </g>}
  </g>;
}

// Detail shots zoom toward the object the viewer should be looking at. Each
// anchor stays inside the SVG. A broad opening and summary bookend the cuts.
const detail: Record<IllustratedTopic, readonly [number,number]> = {
  parking:[439,313], rain:[348,345], lighting:[480,138], route:[496,237], storefront:[142,167],
  boundary:[321,170], construction:[353,176], cooling:[423,135], washer:[424,218],
  network:[167,287], blackout:[432,112], leak:[408,95], window:[205,168],
  furniture:[390,267], inspection:[255,224], payment:[492,186], costs:[481,218],
  insurance:[481,228], contract:[309,169], identity:[332,119],
};

// Show the defect itself in close-up. Keep the room cutaway for a window.
function InspectionDetail(shot: Shot) {
  const {p, words} = shot;
  const swing = Math.sin(4 * Math.PI * p);
  if (/\bpoignees?\b/.test(words)) {
    return <g data-inspection="handle">
      <rect width="700" height="428" fill="url(#jam-paper)"/>
      <path d="M0 0H533V428H0Z" fill={sea}/>
      <path d="M50 0V428M435 0V428M522 0V428" stroke={cobalt} strokeWidth="12"/>
      <rect x="492" y="136" width="52" height="165" rx="8" fill={ink} />
      <rect x="508" y="189" width={48-20*ease(p*3)} height="45" rx="6" fill={paper}/>
      <circle cx="247" cy="209" r="97" fill={ink} stroke={sun} strokeWidth="6" strokeDasharray="32 12"/>
      <circle cx="247" cy="209" r="68" fill={sand} stroke={sun} strokeWidth="10"/>
      <g data-subject-motion="handle" transform={`rotate(${swing*8} 247 209)`}>
        <path d="M247 209H437" stroke={ink} strokeWidth="62" strokeLinecap="round"/>
        <path d="M247 206H437" stroke={sun} strokeWidth="50" strokeLinecap="round"/>
        <path d="M245 193H435" stroke={paper} strokeWidth="8" strokeLinecap="round"/>
      </g>
      <path d="M395 142l26-26 26 26M395 280l26 26 26-26" stroke={paper} strokeWidth="10" fill="none"/>
    </g>;
  }
  if (/\bpeinture\b/.test(words)) {
    return <g data-inspection="paint">
      <rect width="700" height="428" fill="url(#jam-paper)"/>
      <path d="M0 0H265L188 428H0Z" fill={cobalt}/>
      <path d="M176 0H206L137 428H107Z" fill={sea}/>
      <path d="M345 109l48 30 26-17 59 46-26 21 4 68-38-26-50 50 11-62-56-45 37-22Z" fill="#AF8B64"/>
      <path d="M323 174l40 6 38 48-22-9Z" fill={paper}/>
      <path d="M404 148l15-26 26 22-14 29Z" fill={sand}/>
      <path d="M690 0H500L240 428H422Z" fill={paper} opacity=".38"
        transform={`translate(${(ease(p)-.5)*420} 0)`}/>
      <circle data-subject-motion="paint" cx="403" cy="199" r="126" fill="none" stroke={sun}
        strokeWidth="10" strokeLinecap="round" pathLength="1" strokeDasharray={`${ease(p*1.55)} 2`}/>
    </g>;
  }
  return <Room {...shot}/>;
}


export function shotTopic(topic: IllustratedTopic, words: string, step: number): IllustratedTopic {
  if (step < 1 || step > 3) return topic;
  // An evidence cutaway only appears when the sentence asks about that item.
  if (/\b(?:factures?|recus?|honoraires?|depenses?|montants?)\b/.test(words)) return 'costs';
  if (/\b(?:contrat|devis|bail|attestation|documents?|acte|clause|permis|autorise|par ecrit)\b/.test(words)) return 'contract';
  if (/\b(?:virement|paiement|acompte|versement)\b/.test(words)) return 'payment';
  if (/\b(?:bornes?|limites?|parcelle)\b/.test(words)) return 'boundary';
  if (/\b(?:fenetres?|volets?)\b/.test(words)) return 'window';
  if (/\b(?:photo|photos|photograph\w*)\b/.test(words)) return 'inspection';
  return topic;
}

export function IllustratedScene({topic: subject, p, t, step, words}: Shot) {
  const topic = shotTopic(subject, words, step);
  const shot = {topic, p, t, step, words};
  const scene = ['parking','rain','lighting','route','storefront'].includes(topic) ? <Street {...shot}/>
    : ['boundary','construction'].includes(topic) ? <Plot {...shot}/>
    : ['insurance','identity','costs','payment','contract'].includes(topic) ? <Papers {...shot}/>
    : topic === 'inspection' && step >= 1 && step <= 3 ? <InspectionDetail {...shot}/>
    : <Room {...shot}/>;
  const [x,y] = detail[topic];
  const zoom = 1 + [0, .24*ease(p), .42-.22*ease(p), .13+.2*ease(p), 0][step];
  return <g data-illustration={topic}>
    <Palette/>
    <g clipPath="url(#jam-scene)">
      <g data-subject-motion="detail" transform={`translate(${x} ${y}) scale(${zoom}) translate(${-x} ${-y})`}>
        {scene}
      </g>
    </g>
  </g>;
}
