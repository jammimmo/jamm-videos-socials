import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { requalify, verifiedContext } from './requalify-existing-tip.mjs';
import { requestTipRequalificationOidc } from './requalification-workflow-oidc.mjs';
import { recoverEffects } from './recover-tip-effects.mjs';
import { tipV11Effects } from './tip-v11-effects.mjs';

const id='00000000-0000-4000-8000-000000000001', hash = value => createHash('sha256').update(value).digest('hex');
const inputs = {media:'private-master',report:'sealed original report',narration:'private wav'};
const context = {contract:'tip-v11-existing-master-context-v1',jobId:id,originalReportSha256:hash(inputs.report),
  mediaSha256:hash(inputs.media),originalRunId:'123456',originalRunAttempt:'2',originalRendererSha:'b'.repeat(40),
  narrationSha256:hash(inputs.narration)};
const event={action:'requalify_existing_social_tip',client_payload:{jobId:id}};
const measurements={audio_preservation:{status:'matched'},final_brand_cta_visibility:{status:'matched'}};

async function exercise(t, {corrupt = false, measure, run = event, proofResponse} = {}) {
  const directory=await mkdtemp(join(tmpdir(),'jamm-recheck-unit-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const env={GITHUB_REPOSITORY:'jammimmo/jamm-videos-socials',GITHUB_EVENT_NAME:'repository_dispatch',GITHUB_REF:'refs/heads/main',RUNNER_TEMP:directory};
  const calls=[];
  const request=async(url, options)=>{
    assert.match(url,/^https:\/\/jammimmo-estate-flow\.jammimmo221admin\.workers\.dev\/internal\/social\/advice\/requalify\//);
    assert.equal(options.redirect,'error');
    const part=url.split('/').at(-1);
    calls.push(part);
    if(part==='proof'){
      assert.equal(options.headers.Authorization,'Bearer proof-'+hash(options.body));
      assert.deepEqual(JSON.parse(options.body),{...context,contract:'tip-v11-existing-master-proof-v1',...measurements});
      return proofResponse ?? new Response('accepted');
    }
    assert.equal(options.headers.Authorization,'Bearer '+part);
    return new Response(part==='context'?JSON.stringify(context):corrupt&&part==='media'?'different':inputs[part]);
  };
  const compute = measure ?? (async work => {
    assert.equal(await readFile(join(work,'media'),'utf8'),inputs.media);
    await writeFile(join(work,'measurements'),JSON.stringify(measurements));
  });
  const result=requalify(run,env,{request,measure:compute,oidc:async(job,part,sha)=>{
    assert.equal(job,id); return part==='proof' ? 'proof-'+sha : part;
  }});
  return {directory,calls,result};
}

test('attests only the unchanged master and reports one proof bound to its bytes',async t=>{
  const {directory,calls,result}=await exercise(t);
  await result;
  assert.deepEqual(calls,['context','media','report','narration','proof']);
  assert.deepEqual(await readdir(directory),[]);
});
async function expectProofRefusal(t, response, detail = '') {
  const { directory, calls, result } = await exercise(t, { proofResponse: response });
  const message = `Worker did not accept the supplementary proof (HTTP ${response.status})${detail ? ' — ' + detail : ''}`;
  await assert.rejects(result, { message });
  assert.equal(calls.filter(part => part === 'proof').length, 1);
  assert.deepEqual(await readdir(directory), []);
}

test('reports only the Worker reasons defined for each refusal status', async t => {
  for (const [status, reason] of [
    [409, 'report_binding_mismatch'], [503, 'dependency_unavailable'],
    [422, 'report_binding_mismatch'], [422, 'sealed_measurement_mismatch'],
    [422, 'invalid_proof'], [422, 'technical_report_invalid'],
  ]) {
    await expectProofRefusal(t, Response.json({ reason }, { status }), reason);
  }
  for (const checks of [
    ['audio'], ['captions'], ['branding'], ['audio', 'captions'], ['audio', 'branding'],
    ['captions', 'branding'], ['audio', 'captions', 'branding'],
  ]) {
    const refusal = { reason: 'final_media_inconclusive', checks };
    await expectProofRefusal(t, Response.json(refusal, { status: 422 }), `final_media_inconclusive (${checks.join(', ')})`);
  }
});

test('malformed, private and out-of-contract responses reveal only the HTTP status', async t => {
  const secret = 'https://worker.invalid/private?token=never-log';
  const json = { 'Content-Type': 'application/json' };
  for (const response of [
    new Response(secret, { status: 422, headers: json }),
    new Response(null, { status: 409, headers: json }),
    new Response(JSON.stringify({ reason: 'invalid_proof' }), { status: 422 }),
    Response.json({ reason: secret }, { status: 422 }),
    Response.json({ reason: 'invalid_proof', detail: secret }, { status: 422 }),
    Response.json({ reason: 'invalid_proof', checks: ['audio'] }, { status: 422 }),
    Response.json({ reason: 'invalid_proof' }, { status: 409 }),
    Response.json({ reason: 'dependency_unavailable' }, { status: 422 }),
    Response.json({ reason: 'invalid_proof' }, { status: 201 }),
    new Response(null, { status: 204 }),
    ...[undefined, [], ['audio', 'audio'], ['branding', 'captions'], ['captions', secret], 'audio'].map(checks =>
      Response.json({ reason: 'final_media_inconclusive', checks }, { status: 422 })),
    Response.json({ reason: 'final_media_inconclusive', checks: ['audio'] }, { status: 503 }),
  ]) {
    await expectProofRefusal(t, response);
  }
});

test('bounds both declared and streamed diagnostic bytes', async t => {
  const json = '{"reason":"invalid_proof"}';
  const headers = { 'Content-Type': 'application/json' };
  await expectProofRefusal(t, new Response(json, { status: 422, headers: { ...headers, 'Content-Length': '10000' } }));
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(Buffer.from(json));
      controller.enqueue(Buffer.alloc(256, ' '));
    },
    cancel() { cancelled = true; },
  });
  await expectProofRefusal(t, new Response(stream, { status: 422, headers }));
  assert.equal(cancelled, true);
});

test('a changed media hash or a failed measurement never submits a proof',async t=>{
  for(const options of [{corrupt:true},{measure:async()=>{throw Error('failed readback');}}]){
    const {directory,calls,result}=await exercise(t,options);
    await assert.rejects(result);
    assert.ok(!calls.includes('proof'));
    assert.deepEqual(await readdir(directory),[]);
  }
});
test('rejects untrusted download fields and incomplete original provenance',async t=>{
  const {result,calls}=await exercise(t,{run:{...event,client_payload:{jobId:id,url:'https://example.org'}}});
  await assert.rejects(result,/dispatch/);
  assert.deepEqual(calls,[]);
  for(const change of [{originalRunId:123456},{originalRunAttempt:'0'},{originalRendererSha:''},{extra:'unexpected'}]){
    assert.throws(()=>verifiedContext({...context,...change},id));
  }
});
test('GH request scopes each downloaded part and the exact proof body separately',async()=>{
  const env={ACTIONS_ID_TOKEN_REQUEST_URL:'https://test.actions.githubusercontent.com/token',ACTIONS_ID_TOKEN_REQUEST_TOKEN:'fixture'};
  const emitted=[];
  const mock=async url=>{emitted.push(url.searchParams.get('audience'));return new Response(JSON.stringify({value:'aaa.bbb.ccc'}));};
  for (const part of ['context','report','media','narration']) await requestTipRequalificationOidc(id,part,null,env,mock);
  await requestTipRequalificationOidc(id,'proof',hash('proof body'),env,mock);
  assert.deepEqual(emitted,[...['context','report','media','narration'].map(p=>'urn:jammimmo:tip-v11:requalification-input:'+id+':'+p),
    'urn:jammimmo:tip-v11:requalification-proof:'+hash('proof body')]);
  assert.throws(()=>requestTipRequalificationOidc(id,'other',null,env,mock));
});
test('recovers a source track from timings only and rejects even one different source digest',()=>{
  const ids=['step1','step2','step3','domain','contact','phone','socials'];
  const frames=ids.map((_,i)=>(i+1)*9);
  const duration=72, fx=tipV11Effects(ids.map((id,i)=>({id,start:frames[i]/30})),duration);
  const narration=tipV11Effects([],duration);
  const decoded=Buffer.concat([Buffer.alloc(2048),fx.subarray(44)]);
  const report={
    audio_preservation:{gain_ppm:1000000,lag_samples:1024,effects_wav_sha256:hash(fx)},
    sampled_frame_ocr:{frames:ids.slice(0,3).map((id,i)=>({check:'caption_'+id,frame:frames[i]+4}))},
    final_brand_cta_visibility:{checks:['domain','whatsapp','phone','brand_socials'].map((label,i)=>({label,frame:frames[i+3]+4}))},
  };
  const geometry={duration_frames:duration,cues:[0,...frames].map((f,i)=>({cue:i,status:'matched',sample_frames:[f]}))};
  assert.deepEqual(recoverEffects(report,geometry,narration,decoded),fx);
  report.audio_preservation.effects_wav_sha256='0'.repeat(64);
  assert.throws(()=>recoverEffects(report,geometry,narration,decoded),/do not match/);
});
