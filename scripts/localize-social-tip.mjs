#!/usr/bin/env node
// Local: node --import tsx scripts/localize-social-tip.mjs request.json OUTPUT
// Workflow: --check validates the envelope offline; --dispatch requires a live
// OIDC claim before Gemini can be used. No publishing or Meta keys here.
import {randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {check,EditionError,parseJob,prepareEdition,sha,sourceDigest} from './lib/terrain-edition.mjs';
import {editionProvider,mixEdition,recordEdition} from './lib/edition-audio.mjs';
import {renderTipV11Destinations} from './render-tip-v11-destinations.mjs';
import {fastStart,firstFrame} from './revise-social-tip.mjs';
import {requestGithubCoverOidc} from './tip-v11-cover-oidc.mjs';
import {TIP_DELIVERY_ORIGIN} from './tip-v11-reviewed-narration.mjs';

function eventJob(event) {
  check(event?.action==='localize-jamm-tip' && event.repository?.full_name==='jammimmo/jamm-videos-socials'
    && event.client_payload && Object.keys(event.client_payload).length===4,'invalid_dispatch');
  return parseJob(event.client_payload);
}

function codeFor(error,stage) {
  return error instanceof EditionError ? error.message : stage;
}

export async function renderEdition({source,job,provider,root=process.cwd(),outputDirectory,
  render=renderTipV11Destinations,frame=firstFrame}) {
  const dir=join(outputDirectory,job.jobId,job.locale);
  await mkdir(join(outputDirectory,job.jobId),{recursive:true,mode:0o700});
  await mkdir(dir,{mode:0o700}); // reject parallel/repeated invocations before recording
  const scratch = await mkdtemp(join(dir,'.render-'));
  const audio='audio/voiceovers/edition-'+randomUUID()+'.wav';
  const audioPath=join(root,'public',audio);
  let stage='invalid_translation';
  try {
    const plan=await prepareEdition(source,job,provider.json);
    stage='voice_format';
    const recording=await recordEdition(plan,provider);
    stage='audio_mix';
    await mkdir(join(root,'public/audio/voiceovers'),{recursive:true,mode:0o700});
    await mixEdition(recording,scratch,audioPath);
    const {segments,captions,durationInFrames}=recording;
    const {title,sourceTitle,sourceSegments,locale,caption,firstComment}=plan;
    const props={title,sourceTitle,sourceSegments,locale,segments,captions,durationInFrames,audio,
      assistantEnabled:false,visualTopic:'general',outroVersion:'compact-v2',terrainEdition:'field-v3'};
    stage='render_failed';
    const variants=join(scratch,'variants');
    const {videos:[video]}=await render({root,outputDirectory:variants,props,selectedDestinations:['instagram']});
    stage='media_shape';
    const path=join(variants,'instagram.mp4');
    const bytes=await readFile(path);
    const cover=frame(path);
    check(video.destination==='instagram' && video.captionGeometry?.status==='matched'
      && video.mediaSha256===sha(bytes) && fastStart(bytes) && Math.abs(video.duration-durationInFrames/30)<=.12
      && cover.length<=5*1024*1024 && cover.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))
      && cover.readUInt32BE(16)===1080 && cover.readUInt32BE(20)===1920,stage);
    const manifest={...job,title,caption,firstComment,durationSeconds:video.duration,mediaSha256:sha(bytes),coverSha256:sha(cover)};
    const opts={flag:'wx',mode:0o600};
    await writeFile(join(dir,'instagram.mp4'),bytes,opts);
    await writeFile(join(dir,'instagram.png'),cover,opts);
    await writeFile(join(dir,'manifest.json'),JSON.stringify(manifest),opts);
    return {manifest,bytes,cover};
  } catch (error) { throw new EditionError(codeFor(error,stage)); }
  finally {
    await rm(audioPath,{force:true});
    await rm(scratch,{recursive:true,force:true});
  }
}

export async function dispatchEdition(event,env,{request=fetch,produce=renderEdition}={}) {
  const job=eventJob(event);
  const {jobId,sourceDigest:digest}=job;
  const post = async (action,input) => {
    const binary=Buffer.isBuffer(input);
    const body=binary ? input : Buffer.from(JSON.stringify(input));
    const hash=sha(body);
    const audience=['jamm-advice-edition-v1',action,jobId,digest,hash].join(':');
    const oidc=await requestGithubCoverOidc(audience,env,request);
    const url=TIP_DELIVERY_ORIGIN+'/api/social/advice/editions/'+(action==='claim'?'':jobId+'/')+action;
    const res=await request(url,{method:binary?'PUT':'POST',headers:{
      Authorization:'Bearer '+oidc,'X-Job-Id':jobId,'X-Source-Digest':digest,'X-Content-SHA256':hash,
      'Content-Type':!binary?'application/json':action==='instagram.mp4'?'video/mp4':'image/png',
    },redirect:'error',body,signal:AbortSignal.timeout(binary ? 90000 : 20000)});
    if (!res.ok) throw new Error('Unconfirmed callback');
    if (action==='claim') return res.json();
    await res.body?.cancel();
  };
  // Failed or duplicate claim must never cancel another runner's active job.
  const source=await post('claim',job);
  let stage='source_mismatch', temp;
  try {
    check(source?.jobId===jobId && sourceDigest(source)===digest,stage);
    temp=await mkdtemp(join(env.RUNNER_TEMP,'jamm-advice-edition-'));
    stage='render_failed';
    const provider=await editionProvider(env.GEMINI_API_KEY,env.TIP_EDITION_MODEL);
    const {bytes,cover,manifest}=await produce({source,job,outputDirectory:temp,provider});
    stage='upload_failed';
    await post('instagram.mp4',bytes);
    await post('instagram.png',cover);
    stage='delivery_unconfirmed';
    await post('deliver',manifest);
  } catch (error) {
    const code=codeFor(error,stage);
    await post('fail',{code}).catch(()=>{});
    throw new EditionError(code);
  } finally {
    if (temp) await rm(temp,{recursive:true,force:true});
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  process.umask(0o077);
  try {
    const env={...process.env};
    // Keep credentials out of every spawned renderer and audio process.
    for (const key of ['GEMINI_API_KEY','ACTIONS_ID_TOKEN_REQUEST_TOKEN','ACTIONS_ID_TOKEN_REQUEST_URL']) delete process.env[key];
    const [mode,out]=process.argv.slice(2);
    if (mode==='--check'||mode==='--dispatch') {
      check(env.GITHUB_EVENT_NAME==='repository_dispatch' && env.GITHUB_REF==='refs/heads/main'
        && env.GITHUB_REPOSITORY==='jammimmo/jamm-videos-socials','invalid_dispatch');
      const event=JSON.parse(await readFile(env.GITHUB_EVENT_PATH,'utf8'));
      if (mode==='--check') eventJob(event);
      else await dispatchEdition(event,env);
    } else {
      check(mode && out && !env.GITHUB_ACTIONS,'invalid_dispatch');
      const source=JSON.parse(await readFile(mode,'utf8'));
      const job=parseJob({...source,sourceDigest:source.sourceDigest??sourceDigest(source)});
      const provider=await editionProvider(env.GEMINI_API_KEY,env.TIP_EDITION_MODEL);
      await renderEdition({source,job,provider,outputDirectory:resolve(out)});
    }
  } catch (error) {
    console.error('Edition failed at '+codeFor(error,'claim_or_input'));
    process.exitCode=1;
  }
}
