// New recordings are paced before their first speech audit. Store the format
// in a private RIFF chunk covered by the same SHA as the approved PCM. No
// second tempo pass when a render, destination or visual revision reuses it.
import {execFileSync} from 'node:child_process';
import {reviewedPcmData} from './tip-v11-reviewed-narration.mjs';

export const OUTRO_TEMPO = 1.20;
const rate = 24_000;
const marker = Buffer.from('JMO2\x08\0\0\0tools120','ascii');

export function isCompactTake(wav) {
  if (!reviewedPcmData(wav)) throw new Error('Invalid narration PCM');
  for (let at=12; at+8<=wav.length;) {
    const length=wav.readUInt32LE(at+4);
    if (wav.toString('ascii',at,at+4)==='JMO2') {
      if (!wav.subarray(at,at+marker.length).equals(marker)) throw new Error('Unknown narration pace');
      return true;
    }
    at+=8+length+(length%2);
  }
  return false;
}

// FFmpeg's atempo preserves pitch. Feed only the measured closing portion
// into the filter, so the last word of the advice and all preceding audio
// stay sample-for-sample identical. Do not estimate the cut from runtime.
export function paceNewOutro(wav, segments) {
  if (isCompactTake(wav)) throw new Error('Outro already accelerated');
  const {offset,length}=reviewedPcmData(wav);
  const i=segments.findIndex(s=>s.id==='services');
  const cut=Math.round(segments[i]?.start*rate);
  if (i!==6 || segments[i-1].id!=='takeaway' || segments[i+1]?.id!=='tools'
    || segments.at(-1)?.id!=='signature' || segments.filter(s=>s.id==='services').length!==1
    || Math.round(segments[i-1].end*rate)!==cut || !Number.isSafeInteger(cut)
    || cut<=0 || cut+rate>=length/2) throw new Error('Missing measured outro boundary');
  const index=offset+2*cut;
  const tail=wav.subarray(index,offset+length);
  const result=execFileSync('ffmpeg',['-nostdin','-v','error','-f','s16le','-ar','24000','-ac','1','-i','pipe:0',
    '-af','atempo='+OUTRO_TEMPO,'-f','s16le','-ac','1','-ar','24000','pipe:1'],
    {input:tail,maxBuffer:8*1024*1024,timeout:30000});
  if (!result.length || result.length%2!==0 || Math.abs(result.length-tail.length/OUTRO_TEMPO)>rate*2*.08)
    throw new Error('Unexpected measured outro speed');
  const out=Buffer.concat([wav.subarray(0,index),result,wav.subarray(offset+length),marker]);
  out.writeUInt32LE(out.length-8,4);
  out.writeUInt32LE(2*cut+result.length,offset-4);
  return out;
}
