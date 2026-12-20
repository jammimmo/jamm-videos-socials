import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fastStart, reviseTip, revisionDispatch } from './revise-social-tip.mjs';
import photos from '../src/compositions/advice-terrain.json' with { type: 'json' };

const sha = b => createHash('sha256').update(b).digest('hex');
const id = n => '00000000-0000-4000-8000-00000000000'+n;
const targets = [1,2,3].map(n => ({targetId:id(n),sourceDigest:sha(String(n))}));
const platforms = ['facebook','youtube','instagram'];
const jobId=id(0);
const event = {action:'revise-jamm-tip',client_payload:{jobId,targets}};
const env = {GITHUB_SHA:'1'.repeat(40),ACTIONS_ID_TOKEN_REQUEST_URL:'https://test.actions.githubusercontent.com/oidc',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN:'fixture'};
const wav = Buffer.from('524946462600000057415645666d74201000000001000100c05d000080bb00000200100064617461020000000000','hex');
const draft={title:photos[0].title,scriptFr:Array.from({length:5},()=> 'Pour comparer les offres de location, regardez les charges dans votre contrat.').join(' ')};

function fixture(change=()=>{}) {
  const registered=[], audiences=[];
  let renders=0;
  const net=async (path, opt)=>{
    assert.equal(opt.redirect,'error');
    if (path instanceof URL) {
      assert.equal(path.hostname,'test.actions.githubusercontent.com');
      audiences.push(path.searchParams.get('audience'));
      return Response.json({value:'a.b.c'});
    }
    assert.equal(opt.headers.Authorization,'Bearer a.b.c');
    const i=targets.findIndex(t=>t.targetId===opt.headers['X-Target-Id']);
    const target=targets[i], platform=platforms[i];
    assert.equal(opt.headers['X-Source-Digest'],target.sourceDigest);
    if (path.endsWith('/source')) {
      assert.deepEqual(JSON.parse(opt.body),target);
      assert.equal(audiences.at(-1),['jamm-advice-revision-v1','source',target.targetId,target.sourceDigest].join(':'));
      const value={source:{...target,platform,jobId,rendererSha:env.GITHUB_SHA,postId:id(7),draftSha256:sha('draft'),
        wavSha256:sha(wav),processing:'tip-v11-normalized-pcm24k-v1'},draft:{...draft},wavBase64:wav.toString('base64')};
      change(value,i);
      return Response.json(value);
    }
    assert.ok(path.endsWith('/register'));
    const media=opt.body.get('media'), cover=opt.body.get('cover');
    assert.equal(media.type,'video/mp4');
    assert.equal(cover.type,'image/png');
    assert.equal(opt.body.get('targetId'),target.targetId);
    assert.equal(opt.body.get('sourceDigest'),target.sourceDigest);
    assert.equal(opt.headers['X-Media-Sha256'],sha(Buffer.from(await media.arrayBuffer())));
    assert.equal(opt.headers['X-Cover-Sha256'],sha(Buffer.from(await cover.arrayBuffer())));
    assert.equal(audiences.at(-1),['jamm-advice-revision-v1','register',target.targetId,target.sourceDigest,
      opt.headers['X-Media-Sha256'],opt.headers['X-Cover-Sha256']].join(':'));
    registered.push(platform);
    if(change(null,i)===false) throw new Error('Ambiguous response');
    return Response.json({state:'registered'});
  };
  const render=async input=>{
    renders++;
    assert.deepEqual(input.wav,wav);
    assert.equal(input.spec.reviewedNarration.source,'private-attempt');
    assert.equal(input.spec.reviewedNarration.sha256,sha(wav));
    assert.equal(input.spec.body.length,5);
    return new Map(input.platforms.map(platform=>{
      const media=Buffer.from('0000ftypisom0000moov0000mdat'+platform),cover=Buffer.alloc(36);
      media.writeUInt32BE(12,0);
      media.writeUInt32BE(8,12);
      media.writeUInt32BE(media.length-20,20);
      Buffer.from('89504e470d0a1a0a','hex').copy(cover);
      cover.writeUInt32BE(1080,16);
      cover.writeUInt32BE(1920,20);
      return [platform,{media,cover}];
    }));
  };
  return {net, render, get renders(){return renders;}, registered, audiences};
}

test('single or grouped pending bookings only, never WAVs, supplied origins or new posts in the event',()=>{
  for (const bad of [{...event.client_payload,url:'https://example.org'}, {jobId,targets:[]}, {jobId,targets:[targets[0],targets[0]]},
    {jobId,targets:[{...targets[0],wavBase64:'secret'}]}, {jobId,targets:[{targetId:id(0),sourceDigest:'bad'}]}]) {
    assert.throws(()=>revisionDispatch({...event,client_payload:bad}));
  }
  assert.throws(()=>revisionDispatch({...event,action:'render-jamm-tip'}));
});
test('three authenticated variants reuse one approved voice, including the YouTube master',async()=>{
  const f=fixture();
  await reviseTip(event,env,f.net,f.render);
  assert.equal(f.renders,1);
  assert.equal(f.audiences.length,6);
  assert.deepEqual(f.registered,platforms);
});
test('a YouTube-only reservation does not cause a Meta render', async()=>{
  const f=fixture();
  await reviseTip({...event,client_payload:{jobId,targets:[targets[1]]}},env,f.net,f.render);
  assert.deepEqual(f.registered,['youtube']);
});
test('furniture revision and new illustrated subjects keep the approved voice and destination bindings',async()=>{
  for (const title of ['Louer meublé ou s’équiper soi-même ?', 'Qui paie les charges locatives ?']) {
    const f=fixture(v=>{if(v) v.draft.title=title;});
    await reviseTip(event,env,f.net,f.render);
    assert.equal(f.renders,1);
    assert.deepEqual(f.registered,platforms);
  }
  for (const title of ['Vérifiez les robinets', '3 clauses à lire', 'Clim trop chère\u202f? 3 indices en visite']) {
    const f=fixture(v=>{if(v) v.draft.title=title;});
    await assert.rejects(()=>reviseTip(event,env,f.net,f.render),/source_binding/);
    assert.equal(f.renders,0);
    assert.equal(f.registered.length,0);
  }
});
test('refuse unbound or changed source, mismatched narration, unknown photo and mixed jobs before the render',async()=>{
  for(const tamper of [v=>v.source.jobId=id(8),v=>v.source.postId=id(5),v=>v.source.sourceDigest=sha('new'),
    v=>v.source.rendererSha='0'.repeat(40),v=>v.source.draftSha256=sha('altered'),v=>v.source.processing='bad',
    v=>v.source.platform='tiktok',v=>v.source.platform='facebook',v=>v.draft.title='Un autre bien',v=>v.wavBase64='QQ==']) {
    const f=fixture((v,i)=>{if(v && i===1) tamper(v);});
    await assert.rejects(()=>reviseTip(event,env,f.net,f.render));
    assert.equal(f.renders,0);
    assert.equal(f.registered.length,0);
  }
});
test('incomplete output prevents registration, ambiguous responses are never replayed',async()=>{
  const f=fixture((v,i)=>v===null && i===0 ? false : undefined);
  await assert.rejects(()=>reviseTip(event,env,f.net,async x=>{
    const map=await f.render(x);
    map.get('instagram').cover.writeUInt32BE(720,16);
    return map;
  }),/media_shape/);
  assert.equal(f.registered.length,0);
  await assert.rejects(()=>reviseTip(event,env,f.net,f.render),/registration_unconfirmed_facebook/);
  assert.deepEqual(f.registered,platforms);
});
test('only hosted main, no speech generation secret, artifact, publication or generic callback',()=>{
  const workflow=readFileSync('.github/workflows/revise-social-tip.yml','utf8');
  assert.match(workflow,/refs\/heads\/main/);
  assert.match(workflow,/id-token: write/);
  assert.match(workflow,/runs-on: ubuntu-24.04/);
  assert.doesNotMatch(workflow,/secrets\.|callback|upload-artifact|deliver-tip|self-hosted/);
});

test('no registration for an unstreamable or truncated video',()=>{
  const data=Buffer.from('0000000c6674797069736f6d000000096d64617401000000086d6f6f76','hex');
  assert.equal(fastStart(data),false);
  data.writeUInt32BE(0,0);
  assert.equal(fastStart(data),false);
  assert.equal(fastStart(Buffer.from('ftyp')),false);
});
