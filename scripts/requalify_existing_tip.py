"""Remeasure two controls of a sealed, unpublished V11 master. This path cannot render or publish."""
import base64
from pathlib import Path
import json
import subprocess
import sys

from audit_tip_v11 import (command, limited_read, MAX_VIDEO_BYTES, MAX_PCM_SECONDS, SAMPLE_RATE, sha256,
                           wave_pcm, measure_audio_preservation, reference_aac_proof, decode_review_pcm)
from audit_tip_v11_brand_cta import FRAME_PLAN, measure_brand_samples

ROOT = Path(__file__).resolve().parents[1]
WAV_LIMIT = MAX_PCM_SECONDS * SAMPLE_RATE * 2 + 4096


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sealed_inputs(ctx, report_data, media, narration):
    require(sha256(report_data) == ctx['originalReportSha256'], 'Sealed report differs')
    report = json.loads(report_data)
    manifest_bytes = base64.b64decode(report['render_manifest_b64'], validate=True)
    require(sha256(manifest_bytes) == report['render_manifest_sha256'], 'Sealed manifest differs')
    manifest = json.loads(manifest_bytes)
    require(report['contract'] == 'tip-v11-fr-objective-media-evidence-v1'
            and manifest['contract'] == 'tip-v11-fr-render-inputs-v1'
            and manifest['assistant_enabled'] is False
            and manifest['caption_geometry']['status'] == 'matched', 'Unsupported source')
    require(len(media) == report['media_bytes'] and sha256(media) == ctx['mediaSha256']
            == manifest['media_sha256'] == report['media_sha256'], 'Master differs')
    require(sha256(narration) == ctx['narrationSha256'] == report['narration_wav_sha256']
            == manifest['raw_wav_sha256'] == manifest['reviewed_narration_sha256'] == manifest['narration_wav_sha256'],
            'Reviewed narration differs')
    require(report['mix_wav_sha256'] == manifest['mix_wav_sha256'], 'Sealed mix differs')
    return report, manifest


def sealed_pcm(video, report):
    # Select solely by the two previously sealed fingerprints, before any
    # quality measurement. Never switch decoding methods on a failed check.
    expected = report['audio_preservation']['decoded_pcm_sha256']
    error = 'Original decoder and speech fingerprint differ'
    require(expected == report['final_french_speech']['decoded_pcm_sha256'], error)
    for precise in (False, True):
        decoded = decode_review_pcm(video, 'mov', precise=precise)
        if sha256(decoded) == expected:
            return decoded, precise
    raise ValueError(error)


def remeasure(root):
    ctx = json.loads((root / 'context').read_bytes())
    video = root / 'media'
    narration = limited_read(root / 'narration', WAV_LIMIT)
    report, manifest = sealed_inputs(ctx, limited_read(root / 'report', 1024 * 1024), limited_read(video, MAX_VIDEO_BYTES), narration)
    decoded, precise = sealed_pcm(video, report)
    (root / 'decoded').write_bytes(decoded)
    effects_path, mix_path = root / 'effects.wav', root / 'mix.wav'
    command('node', ROOT / 'scripts/recover-tip-effects.mjs', root / 'report', root / 'narration', root / 'decoded', effects_path)
    fx = limited_read(effects_path, WAV_LIMIT)
    require(sha256(fx) == report['audio_preservation']['effects_wav_sha256'], 'Source effects differ')
    command('ffmpeg', '-nostdin', '-v', 'error', '-protocol_whitelist', 'file,pipe', '-f', 'wav', '-i', root / 'narration',
            '-protocol_whitelist', 'file,pipe', '-f', 'wav', '-i', effects_path, '-filter_complex',
            'amix=inputs=2:duration=longest:normalize=0', '-c:a', 'pcm_s16le', '-n', mix_path)
    mix = limited_read(mix_path, WAV_LIMIT)
    mix_sha = manifest['mix_wav_sha256']
    require(sha256(mix) == mix_sha, 'Independently reconstructed source mix differs')
    audio = measure_audio_preservation({}, wave_pcm(narration), wave_pcm(mix), decoded, report['audio_preservation']['lag_samples'],
                                       effects=lambda _: fx, reference_proof=lambda: reference_aac_proof(
                                           mix_path, mix_sha, video, precise=precise),
                                       mix_wav_sha256=mix_sha)
    require(audio['status'] == 'matched', 'Media failed independent audio preservation')
    plan = [(c['label'], c['frame']) for c in report['final_brand_cta_visibility']['checks']]
    require([label for label, _ in plan] == [label for label, *_ in FRAME_PLAN], 'Incomplete original frame plan')
    visibility = measure_brand_samples(video, plan, ROOT / 'public/tip-v11/logo.png', 'fra')
    require(visibility['status'] == 'matched', 'Original contact frames could not be verified')
    return {'audio_preservation': audio, 'final_brand_cta_visibility': visibility}


if __name__ == '__main__':
    try:
        directory = Path(sys.argv[1]).resolve()
        result = remeasure(directory)
        with (directory / 'measurements').open('x') as out:
            json.dump(result, out, separators=(',', ':'), allow_nan=False)
    except (KeyError, ValueError, OSError, TypeError, subprocess.SubprocessError) as error:
        print(str(error) if type(error) is ValueError else 'Measurement unavailable', file=sys.stderr)
        sys.exit(1)
