import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {adviceMotionSubject, renderAdviceMotionPanel} from './AdviceMotionPanel';
import photos from './advice-terrain.json';
import {FaucetEvidence} from './TipV11Water';
import {LocalizedHeadline} from './AdvicePhotoOpening';
import {IllustratedScene, illustratedTopic, shotTopic, type IllustratedTopic} from './TipV11Illustrations';
import type {TipLocale} from './TipTerrainLabels';

// Unregistered briefs reuse contextual photography as a backdrop only. Never
// place a photo-specific arrow or a claim from a different listing on it.
const art: Record<IllustratedTopic, [string, string, string, string]> = {
  parking: ['rue','Le stationnement','Pàrkinaas bi','Parking'],
  rain: ['rue','Après la pluie','Gannaaw taw bi','After the rain'],
  lighting: ['rue','L’éclairage','Leeral gi','Street lighting'],
  storefront: ['trajet','La boutique','Bitig bi','The shop'],
  route: ['trajet','Le trajet','Yoon wi','The journey'],
  boundary: ['terrain','Les limites','Àpp yi','Boundaries'],
  construction: ['terrain','La construction','Tabax bi','Construction'],
  cooling: ['clim','La climatisation','Kilimatiseer bi','Air conditioning'],
  washer: ['meuble','Le lave-linge','Masinu fóot bi','The washer'],
  network: ['meuble','La connexion','Jokkoo gi','Connectivity'],
  blackout: ['rue','Le courant','Kuraŋ bi','Power supply'],
  leak: ['plafond','Les fuites','Ndox miy sotti','Leaks'],
  window: ['vente','Les fenêtres','Palanteer yi','Windows'],
  furniture: ['meuble','Le mobilier','Meebal yi','Furniture'],
  inspection: ['vente','À vérifier','Li ngay seet','What to check'],
  insurance: ['preavis','Les garanties','Kàttanug àar gi','What’s covered'],
  payment: ['preavis','Le paiement','Fay gi','Payments'],
  costs: ['preavis','Le budget','Li ngay fay','Costs'],
  identity: ['preavis','Les justificatifs','Firnde yi','Proof of identity'],
  contract: ['preavis','Le contrat','Kayitu déggoo bi','The contract'],
};

export function fieldStory(title:string, sourceText:string, id:string, locale:TipLocale) {
  const step = ['hook','step1','step2','step3','takeaway'].indexOf(id === 'greeting' ? 'hook' : id);
  if (step < 0) return;
  const words = sourceText.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const topic = shotTopic((step > 0 && illustratedTopic(words)) || illustratedTopic(title)
    || illustratedTopic(words) || 'inspection', words, step);
  const tap = /\b(?:robinets?|lavabos?|douches?|eviers?|debit|eau)\b/u.test(words)
    && !/\b(?:factures?|fuites?|contrat|inondations?)\b/u.test(words);
  const choice = tap ? ['meuble','L’eau','Ndox mi','Water supply'] : art[topic];
  const asset = photos.find(photo => photo.kind === choice[0])?.asset;
  if (!asset) throw new Error('Missing contextual field photo');
  const titleIndex = {fr:1, wo:2, en:3}[locale];
  const label = step === 4 ? {fr:'À retenir', wo:'Fàttalikul', en:'Takeaway'}[locale] : choice[titleIndex];
  // A stable composition for a topic, including on the independent cover.
  const angle = Array.from(title).reduce((n,ch) => (31*n+ch.charCodeAt(0))%47,0);
  const motion = id !== 'greeting' && adviceMotionSubject(title, sourceText, step)
    ? {sourceTitle:title, sourceText} : undefined;
  return {tap, topic, words, label, step, asset, angle, motion};
}

export function AdviceFieldStory({story, elapsed, duration, title, compact, fontsReady, locale}: {
  story:NonNullable<ReturnType<typeof fieldStory>>; elapsed:number; duration:number; title:string;
  compact:boolean; fontsReady:boolean; locale:TipLocale;
}) {
  const {asset, tap, topic, words, label, step, angle} = story;
  const p = Math.min(1,elapsed / Math.max(.1,duration));
  // Leave the exact cover frame, the translated layout and the audio path alone.
  // A narrated action uses a fixed backdrop, with the art only inside its SVG.
  const panel = story.motion && (step !== 0 || elapsed > 0)
    ? renderAdviceMotionPanel({...story.motion,locale,step,progress:p,elapsed}) : undefined;
  const progress = panel ? 0 : (1-Math.cos(p*Math.PI))/2;
  return <AbsoluteFill data-terrain={topic} style={{background:'#051731'}}>
    <Img src={staticFile('tip-v11/'+asset)} style={{width:1080,height:1620,
      transformOrigin:(25+angle)+'% 45%', transform:'scale('+(1.05+angle/300+progress*.055)+')'}}/>
    <AbsoluteFill style={{background:'linear-gradient(180deg,#051731 84px,rgba(5,23,49,.66) 380px,rgba(5,23,49,.13) 615px,rgba(5,23,49,.54) 890px,rgba(5,23,49,.92) 1100px,#051731 1450px)'}}/>
    <svg width="700" height="428" viewBox="0 0 700 428" style={{position:'absolute',top:507,left:130,
      filter:'drop-shadow(0px 14px 20px rgba(5,23,49,.42))'}} aria-hidden>
      {panel ?? (tap ? <g transform="translate(131 -18) scale(.77)"><FaucetEvidence t={elapsed}/></g>
        : <IllustratedScene {...{topic,words,step,p,t:elapsed}}/>)}
    </svg>
    {step > 0 && <div style={{position:'absolute',left:150,top:934,display:'flex',alignItems:'center',
      gap:20,fontWeight:700,fontSize:31}}>
      {step < 4 && <span>{step} / 3</span>}
      <div style={{background:'#476791',width:180,height:7}}><div style={{background:'#ff8417',width:180*p,height:7}}/></div>
    </div>}
    <LocalizedHeadline title={step ? label : title} locale={locale} time={elapsed} compact={compact} fontsReady={fontsReady}/>
  </AbsoluteFill>;
}
