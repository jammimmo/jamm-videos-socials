import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildTipV11Narration} from './tip-v11-contract.mjs';
import {isCompactTake,paceNewOutro} from './tip-v11-outro.mjs';
import {reviewedPcmData} from './tip-v11-reviewed-narration.mjs';
import {normalizeTipV11Narration} from './render-tip-v11.mjs';
import {pcmToWav} from './generate-gemini-voiceover.mjs';
import {buildTerrainWolof} from './lib/terrain-wolof.mjs';
import registry from '../src/compositions/advice-terrain-wo.json' with {type:'json'};
import {terrainFor, TerrainMarks} from '../src/compositions/AdviceTerrain.tsx';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const rate=24000;
function tone(seconds) {
  const audio=Buffer.alloc(2*rate*seconds);
  for(let i=0;i<rate*seconds;i++) audio.writeInt16LE(Math.round(8000*Math.sin(2*Math.PI*320*i/rate)),2*i);
  return pcmToWav(audio);
}
const hash=data=>createHash('sha256').update(data).digest('hex');
const item=registry.find(r=>r.kind==='meuble');
const spec={id:'tip-00000000-0000-4000-8000-000000000000',title:item.titleFr,body:item.segments.map(s=>s.fr)};
const plan=buildTipV11Narration(spec);
test('only the measured outro changes pace, with unchanged pitch and identical advice PCM',()=>{
  const original=tone(70);
  const timed=plan.segments.map((s,i)=>({...s,start:i*6,end:(i+1)*6}));
  const before=hash(original);
  const paced=paceNewOutro(original,timed);
  assert.equal(hash(original),before);
  const a=reviewedPcmData(original), b=reviewedPcmData(paced);
  assert.deepEqual(paced.subarray(b.offset,b.offset+36*2*rate),original.subarray(a.offset,a.offset+36*2*rate));
  const outro=b.length/(2*rate)-36;
  assert.ok(Math.abs(outro-34/1.2)<.08);
  let peaks=0;
  for(let i=rate*37;i<rate*38;i++) {
    if(paced.readInt16LE(b.offset+2*i)<0 && paced.readInt16LE(b.offset+2*i+2)>=0) peaks++;
  }
  assert.ok(Math.abs(peaks-320)<=3);
  assert.equal(isCompactTake(paced),true);
  assert.equal(isCompactTake(original),false);
  assert.throws(()=>paceNewOutro(paced,timed),/already/);
  assert.throws(()=>paceNewOutro(original,timed.slice(1)),/boundary/);
  assert.throws(()=>paceNewOutro(original,timed.map(s=>s.id==='services'?{...s,start:21}:s)),/boundary/);
});
test('new generation uses a measured boundary and does not accelerate approved audio again',async t=>{
  const root=fileURLToPath(new URL('..',import.meta.url));
  const dir=await mkdtemp(join(tmpdir(),'jamm-outro-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const [src,out,copy,marks]=['source.wav','first.wav','second.wav','test-words.json'].map(s=>join(dir,s));
  await writeFile(src,tone(78));
  const tokens=plan.script.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').match(/[a-z0-9]+/gu);
  const dt=(78/1.03-.8)/tokens.length;
  await writeFile(marks,JSON.stringify(tokens.map((word,i)=>({word,start:.2+dt*i,end:.2+dt*(i+.8)}))));
  const receipt=await normalizeTipV11Narration(root,src,out,{exactTourV8:true,freshPlan:plan,localWordTimings:marks});
  assert.equal(receipt.outroTempo,1.2);
  assert.equal(isCompactTake(await readFile(out)),true);
  await normalizeTipV11Narration(root,out,copy,{exactTourV8:true,alreadyNormalized:true,freshPlan:plan});
  assert.equal(hash(await readFile(out)),hash(await readFile(copy)));
});
test('the 24 action scenes reflect the exact approved narration in each language',()=>{
  const unique=new Set();
  for(const entry of registry){
    const wo=buildTerrainWolof({kind:entry.kind,titleFr:entry.titleFr,scriptFr:entry.segments.map(s=>s.fr).join(' ')});
    assert.doesNotMatch(wo.script,/indicati|acquisition|rentabilit/iu);
    for(const {id,fr} of entry.segments.slice(1)){
      const source={id,text:fr,start:1,end:6};
      const a=terrainFor(entry.titleFr,source,'fr'), b=terrainFor(entry.titleFr,source,'wo');
      assert.ok(a && b,entry.kind+' '+id);
      assert.equal(a.asset,b.asset);
      assert.equal(a.field?.detail??a.detail,b.field?.detail??b.detail);
      assert.notDeepEqual(a.label,b.label);
      const markup=t=>renderToStaticMarkup(React.createElement(TerrainMarks,{shot:b,t,p:t/5}));
      assert.notEqual(markup(.5),markup(3.7),entry.kind+' '+id);
      assert.doesNotMatch(markup(1.6),/Mobilier|Loyers|NaN|Infinity|undefined/u);
      unique.add(b.field?.detail??b.detail);
    }
  }
  assert.equal(unique.size,24);
});
