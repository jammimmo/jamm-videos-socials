import base64
import json
import unittest
from requalify_existing_tip import sealed_inputs
from audit_tip_v11 import sha256


class TestSealedMasterInputs(unittest.TestCase):
    def test_context_report_manifest_video_and_voice_must_all_match(self):
        video, wav = b'original video', b'reviewed narration'
        audio, media = sha256(wav), sha256(video)
        manifest = dict(contract='tip-v11-fr-render-inputs-v1', caption_geometry={'status':'matched'}, assistant_enabled=False,
                        raw_wav_sha256=audio, reviewed_narration_sha256=audio, narration_wav_sha256=audio,
                        media_sha256=media, mix_wav_sha256='a'*64)
        encoded = json.dumps(manifest).encode()
        report = dict(contract='tip-v11-fr-objective-media-evidence-v1', narration_wav_sha256=audio, media_sha256=media,
                      media_bytes=len(video), mix_wav_sha256='a'*64, render_manifest_b64=base64.b64encode(encoded).decode(),
                      render_manifest_sha256=sha256(encoded))
        data = json.dumps(report).encode()
        ctx = dict(originalReportSha256=sha256(data), mediaSha256=media, narrationSha256=audio)
        self.assertEqual(sealed_inputs(ctx, data, video, wav), (report, manifest))
        for args in [(ctx,data,b'different',wav),(ctx,data,video,b'different'),(ctx,data+b' ',video,wav)]:
            with self.assertRaises(ValueError):
                sealed_inputs(*args)
