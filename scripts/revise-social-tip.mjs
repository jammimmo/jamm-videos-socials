import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import photos from '../src/compositions/advice-terrain.json' with { type: 'json' };
import { openingFor } from '../src/compositions/AdvicePhotoOpening.tsx';
import { classifyAdviceStory } from '../src/compositions/TipV11Fr.tsx';
import { readTipVideo } from './deliver-tip-video.mjs';
import { renderTipV11 } from './render-tip-v11.mjs';
import { renderTipV11Destinations } from './render-tip-v11-destinations.mjs';
import { decodedTipMediaFingerprints } from './tip-decoded-media-fingerprint.mjs';
import { makeTipV11Spec } from './tip-v11-contract.mjs';
import { requestGithubCoverOidc } from './tip-v11-cover-oidc.mjs';
import { renderEvidence } from './tip-v11-render-evidence.mjs';
import { digestTipValue as sha } from './tip-v11-render-manifest.mjs';
import { isReviewedPcm, REVIEWED_NARRATION_CONTRACT, NORMALIZED_NARRATION_PROCESSING,
  TIP_DELIVERY_ORIGIN } from './tip-v11-reviewed-narration.mjs';

const id = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const digest = /^[0-9a-f]{64}$/;
const limit = 50 * 1024 * 1024;
const exact = (obj, keys) => !!obj && Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key));
const check = (ok, code) => { if (!ok) throw new Error(code); };

export function revisionDispatch(event) {
  const p = event?.client_payload;
  check(event?.action === 'revise-jamm-tip' && exact(p, ['jobId','targets']) && typeof p.jobId==='string' && id.test(p.jobId)
    && Array.isArray(p.targets) && p.targets.length >= 1 && p.targets.length <= 3
    && p.targets.every(t => exact(t, ['targetId','sourceDigest']) && typeof t.targetId==='string' && id.test(t.targetId)
      && typeof t.sourceDigest==='string' && digest.test(t.sourceDigest))
    && new Set(p.targets.map(t => t.targetId)).size === p.targets.length, 'dispatch');
  return p;
}

async function request(action, target, env, fetchImpl, files) {
  const { targetId, sourceDigest } = target;
  const binding = ['jamm-advice-revision-v1', action, targetId, sourceDigest];
  const headers = { 'X-Target-Id': targetId, 'X-Source-Digest': sourceDigest };
  let body;
  if (files) {
    const { media, cover } = files;
    const videoSha = sha(media), coverSha = sha(cover);
    headers['X-Media-Sha256'] = videoSha;
    headers['X-Cover-Sha256'] = coverSha;
    binding.push(videoSha, coverSha);
    body = new FormData();
    body.set('targetId', targetId);
    body.set('sourceDigest', sourceDigest);
    body.set('media', new Blob([media], { type:'video/mp4' }), 'video.mp4');
    body.set('cover', new Blob([cover], { type:'image/png' }), 'cover.png');
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ targetId, sourceDigest });
  }
  const jwt = await requestGithubCoverOidc(binding.join(':'), env, fetchImpl);
  const response = await fetchImpl(TIP_DELIVERY_ORIGIN + '/api/social/advice/revisions/' + action, {
    method:'POST', redirect:'error', headers:{ ...headers, Authorization:'Bearer ' + jwt }, body,
    signal:AbortSignal.timeout(files ? 120_000 : 30_000),
  });
  check(response.ok && response.body && /^application\/json\b/i.test(response.headers.get('Content-Type')), action + '_http_' + response.status);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    check(bytes <= (files ? 4096 : 12 * 1024 * 1024), action + '_oversize');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function validateSource(result, jobId, target, env) {
  const { source:s, draft, wavBase64 } = result;
  check(s?.targetId === target.targetId && s.sourceDigest === target.sourceDigest && s.jobId === jobId
    && id.test(s.postId) && /^[a-f0-9]{40}$/.test(s.rendererSha) && s.rendererSha === env.GITHUB_SHA
    && digest.test(s.wavSha256) && digest.test(s.draftSha256) && ['youtube','facebook','instagram'].includes(s.platform)
    && ['raw-source-v1', NORMALIZED_NARRATION_PROCESSING].includes(s.processing ?? 'raw-source-v1')
    && typeof wavBase64 === 'string' && typeof draft?.title === 'string'
    && typeof draft?.scriptFr === 'string' && draft.scriptFr.length <= 4000, 'source_binding');
  const wav = Buffer.from(wavBase64, 'base64');
  check(wav.length <= 8 * 1024 * 1024 && wav.toString('base64') === wavBase64
      && isReviewedPcm(wav) && sha(wav) === s.wavSha256, 'source_audio');
  const spec = {
    ...makeTipV11Spec({id:'tip-' + jobId,title:draft.title,body:draft.scriptFr.trim().split(/(?<=[.!?])\s+/u)}),
    sourceScriptSha256:sha(draft.scriptFr),
    reviewedNarration:{contract:REVIEWED_NARRATION_CONTRACT, source:'private-attempt', rendererSha:s.rendererSha, sha256:s.wavSha256},
  };
  // A photo is usable only under its exact reviewed title. In particular a
  // whitespace/Unicode alias must not bypass the registry via the drawing path.
  // An illustrated revision needs the same specific subject in the spoken
  // script and title. A generic diagram is never a replacement for evidence.
  if (!photos.some(photo => photo.title === spec.title)) {
    const topic = classifyAdviceStory(spec.title);
    check(!openingFor(spec.title,'hook') && topic && spec.body.some(sentence => classifyAdviceStory(sentence) === topic), 'source_binding');
  }
  return {source:s, spec, wav};
}

// Match the fast-start requirement at the private media gateway, without
// remuxing or changing even one byte of the audited export.
export function fastStart(media) {
  if (!Buffer.isBuffer(media) || media.length > limit || media.toString('ascii',4,8) !== 'ftyp') return false;
  let metadata = false;
  for (let at = 0; at + 8 <= media.length;) {
    const size = media.readUInt32BE(at);
    if (size < 8 || at + size > media.length) return false;
    const type = media.toString('ascii',at+4,at+8);
    if (type === 'moov') metadata = true;
    if (type === 'mdat') return metadata && size > 8;
    at += size;
  }
  return false;
}

export function firstFrame(videoPath) {
  // Use the destination's actual opening frame, including the YouTube master.
  return execFileSync('ffmpeg', ['-nostdin','-v','error','-xerror','-protocol_whitelist','file','-i',videoPath,
    '-map','0:v:0','-frames:v','1','-c:v','png','-f','image2pipe','pipe:1'], {timeout:30_000,maxBuffer:6*1024*1024});
}

async function build({spec, wav, source, platforms}, env) {
  const root = process.cwd();
  const scratch = await mkdtemp(join(await realpath(env.RUNNER_TEMP), 'jamm-tip-v11-narration-'));
  const raw = join(scratch, source.wavSha256 + '.wav');
  const batch = join(root, 'out/batch', spec.id);
  const audio = 'audio/voiceovers/' + spec.id + '-v11';
  const dir = join(scratch,'variants');
  let stage = 'stage_narration';
  const kind = platforms.filter(p => p !== 'youtube');
  try {
    await writeFile(raw, wav, {mode:0o600,flag:'wx'});
    await writeFile(raw+'.processing.json',JSON.stringify({sha256:source.wavSha256,processing:source.processing ?? 'raw-source-v1'}),
      {mode:0o600,flag:'wx'});
    process.env.TIP_PRIVATE_NARRATION_FILE = raw;
    stage = 'render_master';
    const main = await renderTipV11(spec, {root});
    stage = 'render_audio_and_ocr_audit';
    const report = batch + '.audit.json';
    execFileSync('python', ['scripts/audit_tip_v11.py','--video',main,'--alignment',batch+'.alignment.json',
      '--render-manifest',batch+'.manifest.json','--render-props',batch+'.props.json','--raw-wav',raw,
      '--narration-wav','public/'+audio+'.wav','--mix-wav','public/'+audio+'-mix.wav',
      '--ocr-language','fra','--measure-final-french','--brand-logo','public/tip-v11/logo.png','--report',report],
    {timeout:360_000,stdio:'pipe'});
    stage = 'render_integrity';
    const master = readTipVideo(main, limit);
    const audit = await readFile(report);
    const evidence = renderEvidence(audit, sha(master), {sha:env.GITHUB_SHA,runId:env.GITHUB_RUN_ID,runAttempt:env.GITHUB_RUN_ATTEMPT});
    const manifest = JSON.parse(Buffer.from(JSON.parse(audit).render_manifest_b64,'base64'));
    const propsBytes = await readFile(batch+'.props.json');
    const props = JSON.parse(propsBytes);
    check(evidence.media_bytes===master.length && sha(propsBytes)===manifest.props_sha256
      && props.audio===audio+'-mix.wav' && props.destination===undefined && props.title===spec.title
      && manifest.reviewed_narration_sha256===source.wavSha256 && manifest.source_script_sha256===spec.sourceScriptSha256
      && sha(await readFile(join(root,'public',props.audio)))===manifest.mix_wav_sha256, 'render_audit');
    stage = 'render_cover';
    const results = new Map();
    if (platforms.includes('youtube')) results.set('youtube',{media:master,cover:firstFrame(main)});
    if (kind.length) {
      stage = 'render_destination_layouts';
      const receipt = await renderTipV11Destinations({root, outputDirectory:dir, props, selectedDestinations:kind});
      const decoded = decodedTipMediaFingerprints(main);
      check(receipt.audioSha256===manifest.mix_wav_sha256, 'mix_changed');
      for (const v of receipt.videos) {
        const path = join(dir,v.destination+'.mp4');
        const media = readTipVideo(path,limit);
        check(sha(media)===v.mediaSha256 && v.decodedAudioSha256===decoded.decodedAudioSha256
          && v.decodedVideoSha256!==decoded.decodedVideoSha256, 'variant_mismatch');
        results.set(v.destination, {media,cover:firstFrame(path)});
      }
    }
    return results;
  } catch {
    throw new Error(stage);
  } finally {
    delete process.env.TIP_PRIVATE_NARRATION_FILE;
    await rm(scratch,{recursive:true,force:true});
    for (const suffix of ['.wav','-mix.wav','-fx.wav']) await rm(join(root,'public',audio+suffix),{force:true});
    for (const suffix of ['.mp4','.props.json','.media.json','.audit.json','.manifest.json','.spec.json','.alignment.json']) {
      await rm(batch+suffix,{force:true});
    }
  }
}

export async function reviseTip(event, env, fetchImpl=fetch, render=build) {
  const {jobId,targets}=revisionDispatch(event);
  let base;
  const platforms=[];
  for (const t of targets) {
    const current=validateSource(await request('source',t,env,fetchImpl), jobId, t, env);
    base ??= current;
    check(!platforms.includes(current.source.platform) && ['postId','draftSha256','wavSha256','processing']
      .every(k=>current.source[k]===base.source[k]) && JSON.stringify(base.spec)===JSON.stringify(current.spec), 'mixed_sources');
    platforms.push(current.source.platform);
  }
  const outputs=await render({...base,platforms},env);
  // All revisions must exist before handing any of them to the registry. The
  // Worker checks the booking one more time at registration, after the render.
  for (const platform of platforms) {
    const {media,cover}=outputs.get(platform) ?? {};
    check(fastStart(media)
      && Buffer.isBuffer(cover) && cover.length>=33 && cover.length<=6*1024*1024
      && cover.subarray(0,8).toString('hex')==='89504e470d0a1a0a' && cover.readUInt32BE(16)===1080
      && cover.readUInt32BE(20)===1920, 'media_shape');
  }
  const failures=[];
  for (const [index,t] of targets.entries()) {
    const platform=platforms[index];
    try {
      const reply=await request('register',t,env,fetchImpl,outputs.get(platform));
      check(reply.state==='registered' || reply.state==='already_registered', 'not_registered');
      console.log('Revision confirmed by Estate Flow: '+platform);
    } catch {
      failures.push(platform); // Never replay an ambiguous POST or leak the OIDC token.
    }
  }
  check(!failures.length,'registration_unconfirmed_'+failures.join('_'));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  process.umask(0o077);
  try {
    const event=JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH,'utf8'));
    if (process.argv[2]==='--check') revisionDispatch(event);
    else await reviseTip(event,process.env);
  } catch (error) {
    const code = /^(?:dispatch|source_|mixed_sources|stage_narration|render_|mix_changed|variant_mismatch|media_shape|registration_unconfirmed)[a-z0-9_]*$/.test(error.message)
      ? error.message : 'render_or_validation_failed';
    console.error('Tip revision failed at '+code);
    process.exitCode=1;
  }
}
