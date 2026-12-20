import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {dispatchEdition,renderEdition} from './localize-social-tip.mjs';
import {sourceDigest,parseJob,prepareEdition,sha} from './lib/terrain-edition.mjs';
import {recordEdition} from './lib/edition-audio.mjs';
import {isCompactTake} from './tip-v11-outro.mjs';
import {terrainFor} from '../src/compositions/AdviceTerrain.tsx';
import {fieldStory} from '../src/compositions/AdviceFieldStory.tsx';
import {IllustratedScene} from '../src/compositions/TipV11Illustrations.tsx';
import {tipV11CaptionMask,captionSampleFrames} from '../src/compositions/tip-v11-caption-geometry.ts';
import {TIP_DELIVERY_ORIGIN} from './tip-v11-reviewed-narration.mjs';
import rows from '../src/compositions/advice-terrain-wo.json' with {type:'json'};

function fixture(locale='en',row=rows[0]) {
  const source = {jobId:randomUUID(),sourceJobId:randomUUID(),locale,platforms:['instagram'],
    titleFr:row.titleFr,scriptFr:row.segments.map(s=>s.fr).join(' ')};
  return {source, job:parseJob({...source,sourceDigest:sourceDigest(source)})};
}
const titleFr='Le loyer cache-t-il des frais ?';
const parts=['Votre budget est-il vraiment suffisant pour louer cet appartement ?',
  'Commencez par demander quels frais sont compris dans votre loyer.',
  'Relisez ensuite les clauses du bail pour identifier les autres charges.',
  'Vérifiez les reçus avec le propriétaire avant de payer.',
  'Additionnez toutes les charges pour connaître le prix de votre location.'];
const extra={titleFr,segments:parts.map(fr=>({fr}))};
const translated = {title:'What does your rent really cover?',question:'Which fee surprised you?',tag:'Rent',
  lines:['Will your budget stretch to this flat?', 'Ask what your rent includes.', 'Read the lease for other charges.',
    'Check receipts with the owner before paying.', 'Add all the costs to work out your total rent.']};

test('all pinned sources use the same reviewed shots in three languages, no translation calls',async()=>{
  for (const row of rows) for (const locale of ['fr','en','wo']) {
    const {source,job}=fixture(locale,row);
    const plan=await prepareEdition(source,job,assert.fail);
    assert.equal(plan.segments.length,13);
    assert.equal(plan.sourceSegments.map(s=>s.text).join(' '),source.scriptFr);
    assert.equal(plan.request.config.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'Algenib');
    assert.match(plan.request.contents[0].parts[0].text,/Dakar/u);
    assert.ok(plan.request.contents[0].parts[0].text.includes(plan.segments[3].text));
    assert.equal(plan.title===source.titleFr,locale==='fr');
    assert.match(plan.caption,/#JammImmo/u);
    assert.match(plan.firstComment,/https:\/\/jammimmo.com/u);
    for (const segment of plan.sourceSegments.slice(1)) {
      const shot=terrainFor(plan.sourceTitle,segment,locale);
      assert.equal(shot.locale,locale);
      assert.equal(shot.kind,row.kind);
    }
  }
});

test('future subjects use source cues for moving graphics and never borrow French copy',async()=>{
  const {source,job}=fixture('en',extra);
  const plan=await prepareEdition(source,job,async()=>translated);
  assert.equal(plan.title,translated.title);
  assert.deepEqual(plan.segments.slice(1,6).map(s=>s.text),translated.lines);
  const story=fieldStory(source.titleFr,parts[2],'step2','en');
  assert.equal(story.topic,'contract');
  assert.equal(story.label,'The contract');
  const paint=p=>renderToStaticMarkup(React.createElement('svg',null,
    React.createElement(IllustratedScene,{...story,p,t:p*4})));
  assert.notEqual(paint(.1),paint(.8));
  assert.notEqual(story.label,fieldStory(source.titleFr,parts[2],'step2','wo').label);
  assert.equal(fieldStory(source.titleFr,'Vérifiez le robinet de la douche.','step1','wo').tap,true);
  const x=fixture('wo',extra);
  const local=await prepareEdition(x.source,x.job,async()=>({title:'Luye bi ëmb na lan ?',question:'Lan nga ci xam ?',tag:'Luye',
    lines:['Sa xaalis doy na ?', 'Laajal li ci luye bi.', 'Jàngal sa kayit.', 'Xoolal kayiti fay gi.', 'Booleel li ngay fay.']}));
  assert.equal(local.segments[2].text,'Laajal li ci luye bi.');
  assert.match(local.request.contents[0].parts[0].text,/Wolof/u);
  await assert.rejects(prepareEdition({...source,scriptFr:source.scriptFr+'!'},job,assert.fail),/source_mismatch/u);
  await assert.rejects(prepareEdition(source,job,async()=>({...translated,lines:parts})),/invalid_translation/u);
  await assert.rejects(prepareEdition(source,job,async()=>({...translated,question:'See https://bad.invalid'})),/invalid_translation/u);
});

test('legacy French content is partitioned without rewriting it',async()=>{
  const {source}=fixture('fr',extra);
  source.scriptFr=source.scriptFr.replace('?','–');
  const job=parseJob({...source,sourceDigest:sourceDigest(source)});
  const plan=await prepareEdition(source,job,async()=>({original:[parts[0].replace('?','–'),...parts.slice(1)]}));
  assert.equal(plan.segments.slice(1,6).map(s=>s.text).join(' '),source.scriptFr);
  await assert.rejects(prepareEdition(source,job,async()=>({original:parts})),/source_structure/u);
  assert.throws(()=>parseJob({...job,jobId:'../../other'}),/invalid_dispatch/u);
});

const provider = (changes={}) => ({
  speak:async()=>{
    const pcm=Buffer.alloc(48000*26);
    for (let i=0;i<pcm.length;i+=2) pcm.writeInt16LE(Math.round(Math.sin(i*.05)*2500),i);
    return {candidates:[{content:{parts:[{inlineData:{data:pcm.toString('base64'),mimeType:'audio/pcm;rate=24000'}}]}}]};
  },
  json:async()=>({matchesLanguage:true,maleNarrator:true,complete:true,intelligible:true,faithful:true,
    starts:Array.from({length:13},(_,i)=>i*2),...changes}),
});
async function sandbox(t) {
  const path=await mkdtemp(join(process.cwd(),'.test-edition-'));
  t.after(()=>rm(path,{force:true,recursive:true}));
  return path;
}

test('quality check precedes rendering, clips only closing tempo and covers every caption frame',async()=>{
  const {source,job}=fixture('wo');
  const plan=await prepareEdition(source,job,assert.fail);
  const recording=await recordEdition(plan,provider());
  assert.ok(isCompactTake(recording.paced));
  assert.equal(recording.segments[6].start,12);
  assert.ok(Math.abs(recording.durationInFrames/30 - (12+14/1.2))<.08);
  let next=0;
  for(const cue of recording.captions) {
    const frames=captionSampleFrames(cue,recording.durationInFrames);
    assert.equal(frames[0],next);
    next=frames.at(-1)+1;
  }
  assert.equal(next,recording.durationInFrames);
  await assert.rejects(recordEdition(plan,provider({maleNarrator:false})),/voice_review/u);
  await assert.rejects(recordEdition(plan,provider({starts:[0,4,2]})),/voice_timing/u);
});

test('private render writes just the localized media, image and manifest and clears temp audio',async t=>{
  const root=await sandbox(t);
  const args=fixture('en');
  const media=Buffer.from('0000000866747970000000086d6f6f76000000096d64617400','hex');
  const frame=()=>Buffer.from('89504e470d0a1a0a0000000d494844520000043800000780','hex');
  const render=async({outputDirectory,props,selectedDestinations})=>{
    assert.deepEqual(selectedDestinations,['instagram']);
    assert.equal(props.terrainEdition,'field-v3');
    assert.equal(props.locale,'en');
    assert.equal(props.outroVersion,'compact-v2');
    assert.equal(tipV11CaptionMask('instagram').bounds[0],130);
    await mkdir(outputDirectory);
    await writeFile(join(outputDirectory,'instagram.mp4'),media);
    return {videos:[{destination:'instagram',mediaSha256:sha(media),duration:props.durationInFrames/30,captionGeometry:{status:'matched'}}]};
  };
  const {manifest}=await renderEdition({...args,root,outputDirectory:root,provider:provider(),render,frame});
  const path=join(root,args.job.jobId,'en');
  assert.deepEqual((await readdir(path)).sort(),['instagram.mp4','instagram.png','manifest.json']);
  assert.deepEqual(await readdir(join(root,'public/audio/voiceovers')),[]);
  assert.deepEqual(JSON.parse(await readFile(join(path,'manifest.json'))),manifest);
  assert.equal(manifest.coverSha256,sha(frame()));
});

test('every call is bound to exact body, source and action, stale jobs never consume Gemini',async t=>{
  const root=await sandbox(t);
  const {job,source}=fixture();
  const event={action:'localize-jamm-tip',repository:{full_name:'jammimmo/jamm-videos-socials'},client_payload:job};
  const env={ACTIONS_ID_TOKEN_REQUEST_URL:'https://id.actions.githubusercontent.com/token',
    ACTIONS_ID_TOKEN_REQUEST_TOKEN:'fixture',RUNNER_TEMP:root,GEMINI_API_KEY:'fixture'};
  let audience,refuse=false;
  const calls=[];
  const request=async (url,init)=>{
    if (url instanceof URL) {
      audience=url.searchParams.get('audience');
      return Response.json({value:'fixture.mock.token'});
    }
    const action=url.split('/').at(-1);
    calls.push(action);
    assert.equal(url,TIP_DELIVERY_ORIGIN+'/api/social/advice/editions/'+(action==='claim'?'':job.jobId+'/')+action);
    assert.equal(init.redirect,'error');
    assert.equal(init.headers.Authorization,'Bearer fixture.mock.token');
    assert.equal(init.headers['X-Job-Id'],job.jobId);
    assert.equal(init.headers['X-Content-SHA256'],sha(init.body));
    assert.equal(init.method,action.startsWith('instagram.')?'PUT':'POST');
    assert.equal(audience,['jamm-advice-edition-v1',action,job.jobId,job.sourceDigest,sha(init.body)].join(':'));
    if (action==='claim') {
      assert.deepEqual(JSON.parse(init.body),job);
      return Response.json(source,{status:refuse?409:200});
    }
    if (action==='fail') assert.deepEqual(JSON.parse(init.body),{code:'render_failed'});
    return new Response(null,{status:204});
  };
  const produce=async()=>({bytes:Buffer.from('mp4'),cover:Buffer.from('png'),manifest:{...job}});
  await dispatchEdition(event,env,{request,produce});
  assert.deepEqual(calls.splice(0),['claim','instagram.mp4','instagram.png','deliver']);
  await assert.rejects(dispatchEdition(event,env,{request,produce:async()=>{throw new Error('do not leak');}}),/render_failed/u);
  assert.deepEqual(calls.splice(0),['claim','fail']);
  refuse=true;
  await assert.rejects(dispatchEdition(event,env,{request,produce:assert.fail}));
  assert.deepEqual(calls,['claim']);
  assert.deepEqual(await readdir(root),[]);
});
