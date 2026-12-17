import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { deliverTipV11ReportWithCover } from './deliver-tip-v11-report.mjs';
import { materializeTipCoverInput } from './materialize-tip-cover-input.mjs';
import { readSealedTipSubjectCover } from './render-tip-subject-cover.mjs';
import { TIP_V11_BRAND, TIP_V11_SLOGAN } from './tip-v11-contract.mjs';
import { buildTipV11RenderManifest, collectTipV11StaticFiles } from './tip-v11-render-manifest.mjs';
import { TIP_DELIVERY_ORIGIN } from './tip-v11-reviewed-narration.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const title = 'RECETTE HORS LIGNE : 24 m² FICTIFS';
const jobId = '00000000-0000-4000-8000-000000000031';
const postId = '00000000-0000-4000-8000-000000000032';
const attempt = '00000000-0000-4000-8000-000000000033';
const callbackToken = 'f'.repeat(64);
const tokenUrl = 'https://fixture.actions.githubusercontent.com/oidc';
const sentences = [
  'Cette illustration abstraite est destinée à une recette hors ligne.',
  'Prenez le temps de vérifier comment les deux couleurs se rejoignent au centre de l’image.',
  'Notez les zones les plus claires pour retrouver la même composition après le recadrage.',
  'Examinez ensuite la taille du texte dans le cadre réservé au titre de la couverture.',
  'Comparez les résultats sur les deux machines à partir des mêmes données de test.',
];
const spoken = sentences.join(' ');

function pngChunk(type, bytes) {
  const data = Buffer.concat([Buffer.from(type), bytes]);
  let crc = -1;
  for (const byte of data) {
    crc ^= byte;
    for (let index = 0; index < 8; index++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const head = Buffer.alloc(4), tail = Buffer.alloc(4);
  head.writeUInt32BE(bytes.length);
  tail.writeUInt32BE((crc ^ -1) >>> 0);
  return Buffer.concat([head, data, tail]);
}

export function syntheticCoverVisual() {
  const width = 384, height = 320, rowBytes = width * 3;
  const pixels = Buffer.alloc(rowBytes * height);
  const scanlines = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = y * rowBytes + x * 3;
      pixels[offset] = x < width / 2 ? 232 : 46;
      pixels[offset + 1] = y < height / 2 ? 208 : 96;
      pixels[offset + 2] = (x + y) % 256;
    }
    pixels.copy(scanlines, y * (rowBytes + 1) + 1, y * rowBytes, (y + 1) * rowBytes);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(scanlines, { level: 0 })), pngChunk('IEND', Buffer.alloc(0))]);
  return { png, sha256: hash(png), pixelsSha256: hash(Buffer.concat([header.subarray(0, 8), pixels])), titleSha256: hash(title) };
}

async function buildFixtureReport(scratch, root) {
  // A sealed format fixture exercises the sidecar protocol without producing a publishable master.
  const stem = join(scratch, `tip-${jobId}`);
  const media = Buffer.from('000000186674797069736f6d0000020069736f6d6d703432', 'hex');
  const master = `${stem}.mp4`;
  await writeFile(master, media, { mode: 0o600 });
  const sourceScriptSha256 = hash(spoken);
  const manifest = await buildTipV11RenderManifest({ inventory: await collectTipV11StaticFiles(root),
    plan: { title, script: spoken, body: sentences, segments: [], assistantEnabled: false, visualTopic: 'general' },
    sourceScriptSha256, voiceSource: 'provider', raw: master, normalized: master, mix: master,
    alignment: master, props: master, mp4: master });
  const manifestBytes = Buffer.from(JSON.stringify(manifest));
  await writeFile(`${stem}.manifest.json`, manifestBytes, { mode: 0o600 });
  const report = Buffer.from(JSON.stringify({
    contract: 'tip-v11-fr-objective-media-evidence-v1', alignment_provenance: '0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf',
    media_shape: { passed: true }, audio_waveform: { passed: true }, sampled_frame_ocr: { passed: true },
    media_bytes: media.length, media_sha256: hash(media), render_manifest_sha256: hash(manifestBytes),
    render_manifest_b64: manifestBytes.toString('base64'), alignment_sha256: manifest.alignment_sha256,
    narration_wav_sha256: manifest.narration_wav_sha256, mix_wav_sha256: manifest.mix_wav_sha256,
  }));
  return { report, sourceScriptSha256, masterSha: hash(media), renderManifestSha: hash(manifestBytes) };
}

export async function runOfflineTipCoverParity({ browserExecutable, browserSha256, sourceSha }) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const scratch = await mkdtemp(join(tmpdir(), 'jamm-cover-parity-'));
  const visual = syntheticCoverVisual();
  const approval = { contract: 'tip-v11-subject-cover-input-v1', sourceVisualSha256: visual.sha256,
    sourceVisualPixelsSha256: visual.pixelsSha256 };
  try {
    const fixture = await buildFixtureReport(scratch, root);
    const env = { TIP_CALLBACK_URL: `${TIP_DELIVERY_ORIGIN}/api/tour/callback?attempt=${attempt}`,
      TIP_UPLOAD_URL: `${TIP_DELIVERY_ORIGIN}/api/tour/upload?attempt=${attempt}`, TIP_JOB_ID: jobId,
      TIP_CALLBACK_TOKEN: callbackToken, ACTIONS_ID_TOKEN_REQUEST_URL: tokenUrl, ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'fixture',
      TIP_COVER_PRIVATE_ATTEMPT_SOURCE: 'true', TIP_COVER_BROWSER_EXECUTABLE: browserExecutable,
      TIP_COVER_BROWSER_SHA256: browserSha256, GITHUB_SHA: sourceSha, GITHUB_RUN_ID: '1', GITHUB_RUN_ATTEMPT: '1', RUNNER_TEMP: scratch };
    const observations = {};
    let cover;
    for (const [scenario, outcome, reads] of [
      ['retryThenStored', 'stored', 2],
      ['rawMismatch', 'visual_rejected', 1],
      ['pixelMismatch', 'render_unconfirmed', 1],
      ['absentApproval', 'not_requested', 0],
    ]) {
      const expectedPixels = scenario === 'pixelMismatch' ? '0'.repeat(64) : approval.sourceVisualPixelsSha256;
      const coverRequest = materializeTipCoverInput({
        contract: 'jamm-tip-render-v2', job: { id: jobId, postId, hookId: attempt, family: 'advice', creativeTier: 'proven' },
        content: { title, scriptFr: spoken, voice: 'Algenib', caption: 'Recette hors ligne', hashtags: [] },
        delivery: { uploadUrl: env.TIP_UPLOAD_URL, callbackUrl: env.TIP_CALLBACK_URL, callbackToken },
        evidence: { brandContract: TIP_V11_BRAND, campaignSignature: TIP_V11_SLOGAN, mediaStorageMode: 'job_owned_v1',
          ...(scenario !== 'absentApproval' && { adviceCover: { ...approval, sourceVisualPixelsSha256: expectedPixels } }) },
      }, { jobId, rendererSha: sourceSha });
      assert.equal(coverRequest.status, scenario === 'absentApproval' ? 'not_requested' : 'prepared');
      if (coverRequest.input) assert.equal(coverRequest.input.sourceScriptSha256, fixture.sourceScriptSha256);
      const audiences = [];
      const phases = [];
      const sourceReads = [];
      const got = await deliverTipV11ReportWithCover(fixture.report, env, {
        masterSha: fixture.masterSha, coverInput: coverRequest.input ?? null, renderDirectory: scratch,
        fetchToken: async (url, options) => {
          assert.equal(url.origin + url.pathname, tokenUrl);
          assert.equal(options.headers.Authorization, 'Bearer fixture');
          audiences.push(url.searchParams.get('audience'));
          const token = audiences.length === 1 ? 'synthetic.source.token' : 'synthetic.cover.token';
          return Response.json({ value: token });
        },
        request: async (url, options) => {
          const action = url.searchParams.get('action');
          phases.push(action);
          assert.equal(url.origin + url.pathname, `${TIP_DELIVERY_ORIGIN}/api/tour/callback`);
          assert.equal(url.searchParams.get('attempt'), attempt);
          assert.equal(url.searchParams.size, 2);
          assert.equal(options.redirect, 'manual');
          assert.equal(options.headers['X-Job-Id'], jobId);
          assert.equal(options.headers.Authorization, `Bearer ${callbackToken}`);
          if (action === 'tip-v11-report') {
            assert.equal(options.method, 'POST');
            assert.deepEqual(options.body, fixture.report);
            return new Response(null, { status: 204 });
          }
          if (action === 'tip-v11-cover-source') {
            assert.equal(options.method, 'GET');
            assert.equal(options.headers['X-Tip-Workflow-OIDC'], 'synthetic.source.token');
            assert.equal(options.headers['X-Tip-Source-Visual-Sha256'], visual.sha256);
            sourceReads.push([url.href, { ...options.headers }]);
            if (scenario === 'retryThenStored' && sourceReads.length === 1) return new Response(null, { status: 503 });
            const bytes = Buffer.from(visual.png);
            if (scenario === 'rawMismatch') bytes[40] ^= 1;
            return new Response(bytes, { headers: { 'Content-Type': 'image/png', 'Content-Length': String(bytes.length) } });
          }
          assert.equal(action, 'tip-v11-cover');
          assert.equal(options.method, 'POST');
          assert.equal(options.headers['X-Tip-Workflow-OIDC'], 'synthetic.cover.token');
          const sealed = readSealedTipSubjectCover(options.body, Buffer.from(options.headers['X-Tip-Cover-Receipt']));
          assert.ok(sealed);
          assert.equal(sealed.receipt.job_id, jobId);
          assert.equal(sealed.receipt.post_id, postId);
          assert.equal(sealed.receipt.master_sha256, fixture.masterSha);
          assert.equal(sealed.receipt.render_manifest_sha256, fixture.renderManifestSha);
          assert.equal(sealed.receipt.title_sha256, visual.titleSha256);
          assert.equal(sealed.receipt.source_visual_sha256, visual.sha256);
          assert.equal(sealed.receipt.source_visual_pixels_sha256, visual.pixelsSha256);
          assert.equal(hash(options.body), sealed.receipt.cover_sha256);
          assert.equal(audiences[1], `urn:jammimmo:tip-v11:subject-cover:${hash(JSON.stringify([jobId, attempt, hash(sealed.header)]))}`);
          cover = sealed.receipt;
          return Response.json({ ok: true, jobId, postId, sha256: cover.cover_sha256, stored: true });
        },
      });
      const stored = outcome === 'stored';
      assert.deepEqual(got, { reportStored: true, cover: outcome }, scenario);
      assert.deepEqual(phases, ['tip-v11-report', ...Array(reads).fill('tip-v11-cover-source'), ...(stored ? ['tip-v11-cover'] : [])]);
      assert.equal(audiences.length, Number(reads > 0) + Number(stored));
      if (reads) assert.equal(audiences[0], `urn:jammimmo:tip-v11:subject-cover-source:${hash(JSON.stringify([jobId, attempt, visual.sha256]))}`);
      if (reads === 2) assert.deepEqual(sourceReads[0], sourceReads[1]);
      observations[scenario] = got.cover;
    }
    assert.ok(cover);
    assert.deepEqual((await readdir(scratch)).sort(), [`tip-${jobId}.manifest.json`, `tip-${jobId}.mp4`]);
    return { contract: 'tip-v11-cover-runner-fixture-v1', browserSha256, titleSha256: cover.title_sha256,
      sourceVisualSha256: cover.source_visual_sha256, sourceVisualPixelsSha256: cover.source_visual_pixels_sha256,
      coverSha256: cover.cover_sha256, coverBytes: cover.cover_bytes, width: cover.width, height: cover.height,
      mime: cover.mime, observations, retainedArtifact: false };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
