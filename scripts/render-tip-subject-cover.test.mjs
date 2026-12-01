import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { deliverTipSubjectCover } from './deliver-tip-subject-cover.mjs';
import { readTipSubjectVisual, renderTipSubjectCover, validateTipSubjectCoverInput, verifyTipSubjectCoverSource } from './render-tip-subject-cover.mjs';
import { TIP_DELIVERY_ORIGIN } from './tip-v11-reviewed-narration.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const w = 512, h = 400, job = '11111111-1111-4111-8111-111111111111';
const post = '22222222-2222-4222-8222-222222222222';
const raw = Buffer.alloc(w * h * 3);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const i = (y * w + x) * 3;
  raw[i] = x % 256;
  raw[i + 1] = y % 256;
  raw[i + 2] = 120;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  let crc = -1;
  for (const byte of body) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const suffix = Buffer.alloc(4);
  suffix.writeUInt32BE((crc ^ -1) >>> 0);
  return Buffer.concat([length, body, suffix]);
}

function fixturePng(extra = []) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w);
  header.writeUInt32BE(h, 4);
  header[8] = 8;
  header[9] = 2;
  const scanlines = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) raw.copy(scanlines, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), ...extra,
    chunk('IDAT', deflateSync(scanlines)), chunk('IEND', Buffer.alloc(0))]);
}

function fixture(title = 'Que vérifier pendant une visite ?', visual = fixturePng()) {
  // The unit fixture exercises identity binding. It is not a video or publication fixture.
  const master = Buffer.from('\0\0\0\u0018ftypisom\0\0\u0002\0isommp42');
  const manifest = Buffer.from(JSON.stringify({ contract: 'tip-v11-fr-render-inputs-v1', title_sha256: hash(title),
    source_script_sha256: hash('Scénario fictif'), media_sha256: hash(master) }));
  const spec = { contract: 'tip-v11-subject-cover-input-v1', job_id: job, post_id: post, title,
    source_script_sha256: hash('Scénario fictif'), master_sha256: hash(master), render_manifest_sha256: hash(manifest),
    source_visual_sha256: hash(visual) };
  return { master, manifest, visual, spec };
}

test('the subject cover input requires an exact visual, title and master', () => {
  const { spec } = fixture();
  assert.equal(validateTipSubjectCoverInput(spec), spec);
  assert.throws(() => validateTipSubjectCoverInput({ ...spec, title: 'Mauvais\ntitre' }), /Invalid exact/);
  assert.throws(() => validateTipSubjectCoverInput({ ...spec, title: 'On peut choisir un titre qui ne tient pas dans les limites' }), /Invalid exact/);
  assert.throws(() => validateTipSubjectCoverInput({ ...spec, source_visual_sha256: null }), /Invalid exact/);
  assert.throws(() => validateTipSubjectCoverInput({ ...spec, image_url: 'file:///other.png' }), /Invalid exact/);
});

test('mismatched title, script, master, visual and sealed manifest all fail closed', () => {
  const { spec, manifest, master, visual } = fixture();
  assert.deepEqual(verifyTipSubjectCoverSource(spec, manifest, master, visual), {
    titleSha256: hash(spec.title), visual: { width: w, height: h, mime: 'image/png' },
  });
  assert.throws(() => verifyTipSubjectCoverSource({ ...spec, title: 'Un autre titre' }, manifest, master, visual), /sealed render/);
  assert.throws(() => verifyTipSubjectCoverSource({ ...spec, source_script_sha256: hash('other') }, manifest, master, visual), /sealed render/);
  for (const values of [[Buffer.concat([manifest, Buffer.from(' ')]), master, visual],
    [manifest, Buffer.concat([master, Buffer.from(' ')]), visual], [manifest, master, fixturePng([chunk('tEXt', Buffer.from('Note\0Changed'))])]]) {
    assert.throws(() => verifyTipSubjectCoverSource(spec, ...values), /bytes differ/);
  }
});

test('animated, truncated, unsupported and unbounded visual inputs are rejected', () => {
  assert.throws(() => readTipSubjectVisual(fixturePng([chunk('acTL', Buffer.alloc(8))])), /Expected a bounded still/);
  assert.throws(() => readTipSubjectVisual(fixturePng().subarray(0, -4)), /Expected a bounded still/);
  assert.throws(() => readTipSubjectVisual(Buffer.from('<svg/>')), /Expected a bounded still/);
  const oversized = fixturePng();
  oversized.writeUInt32BE(8192, 16);
  assert.throws(() => readTipSubjectVisual(oversized), /Expected a bounded still/);
});

test('offline subject cover repeatability, metadata-independent RGB identity and exact receipt', { timeout: 120_000 }, async t => {
  const browserExecutable = process.env.TIP_COVER_TEST_BROWSER;
  const browserSha256 = process.env.TIP_COVER_BROWSER_SHA256;
  assert.ok(browserExecutable && browserSha256, 'Set TIP_COVER_TEST_BROWSER and TIP_COVER_BROWSER_SHA256 to the provisioned browser before running this parity fixture');
  const shared = await mkdtemp(join(tmpdir(), 'jamm-cover-fixture-'));
  try {
    const files = { inputFile: join(shared, 'input.json'), visualFile: join(shared, 'input.png'),
      renderDirectory: shared, browserExecutable, browserSha256 };
    const local = fixture();
    await Promise.all([writeFile(join(shared, `tip-${job}.mp4`), local.master),
      writeFile(join(shared, `tip-${job}.manifest.json`), local.manifest), writeFile(files.visualFile, local.visual)]);
    const dimensions = Buffer.alloc(8);
    dimensions.writeUInt32BE(w, 0);
    dimensions.writeUInt32BE(h, 4);
    const pixelsSha = hash(Buffer.concat([dimensions, raw]));
    await writeFile(files.inputFile, JSON.stringify({ ...local.spec, source_visual_pixels_sha256: pixelsSha }));
    await assert.rejects(renderTipSubjectCover({ ...files, browserSha256: '0'.repeat(64) }), /digest differs/);
    const first = await renderTipSubjectCover(files);
    const repeat = await renderTipSubjectCover(files);
    assert.deepEqual(first, repeat);
    assert.deepEqual(readTipSubjectVisual(first.cover), { width: 1080, height: 1920, mime: 'image/png' });
    assert.equal(first.receipt.cover_sha256, hash(first.cover));
    assert.equal(first.receipt.cover_bytes, first.cover.length);
    assert.equal(first.receipt.source_visual_pixels_sha256, pixelsSha);
    assert.equal(first.receiptBytes.toString(), JSON.stringify(first.receipt));
    const changedMetadata = fixturePng([chunk('tEXt', Buffer.from('Note\0Offline fixture'))]);
    await writeFile(files.visualFile, changedMetadata);
    await writeFile(files.inputFile, JSON.stringify({ ...local.spec, source_visual_sha256: hash(changedMetadata),
      source_visual_pixels_sha256: pixelsSha }));
    const second = await renderTipSubjectCover(files);
    assert.notEqual(first.receipt.source_visual_sha256, second.receipt.source_visual_sha256);
    assert.equal(first.receipt.source_visual_pixels_sha256, second.receipt.source_visual_pixels_sha256);
    assert.equal(first.receipt.cover_sha256, second.receipt.cover_sha256);
    await writeFile(files.inputFile, JSON.stringify({ ...local.spec, source_visual_sha256: hash(changedMetadata),
      source_visual_pixels_sha256: '0'.repeat(64) }));
    await assert.rejects(renderTipSubjectCover(files), /pixels do not match/);
    const attempt = '33333333-3333-4333-8333-333333333333';
    const env = { TIP_JOB_ID: job, TIP_CALLBACK_TOKEN: 'f'.repeat(64),
      TIP_UPLOAD_URL: `${TIP_DELIVERY_ORIGIN}/api/tour/upload?attempt=${attempt}`,
      ACTIONS_ID_TOKEN_REQUEST_URL: 'https://fixture.actions.githubusercontent.com/test', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'fake' };
    const acknowledgment = { ok: true, jobId: job, postId: post, sha256: first.receipt.cover_sha256, stored: true };

    await t.test('hosted receipt binds exact bytes and retries on loss using the same OIDC', async () => {
      const posts = [], delays = [], audiences = [];
      const status = await deliverTipSubjectCover(first, env, {
        fetchToken: async url => {
          audiences.push(url.searchParams.get('audience'));
          return Response.json({ value: 'fake.signed.token' });
        },
        request: async (url, options) => {
          posts.push([url.href, options.headers, options.body]);
          assert.equal(url.pathname, '/api/tour/callback');
          assert.equal(options.redirect, 'manual');
          if (posts.length === 1) throw new Error('lost reply');
          return Response.json(acknowledgment);
        },
        sleep: async delay => { delays.push(delay); },
      });
      assert.equal(status, 'stored');
      assert.deepEqual(audiences, [`urn:jammimmo:tip-v11:subject-cover:${hash(JSON.stringify([job, attempt, hash(first.receiptBytes)]))}`]);
      assert.deepEqual(delays, [250]);
      assert.equal(posts.length, 2);
      assert.deepEqual(posts[0], posts[1]);
      assert.equal(posts[0][0], `${TIP_DELIVERY_ORIGIN}/api/tour/callback?attempt=${attempt}&action=tip-v11-cover`);
      assert.equal(posts[0][1]['X-Tip-Cover-Receipt'], first.receiptBytes.toString());
      assert.equal(posts[0][1]['X-Tip-Workflow-OIDC'], 'fake.signed.token');
      assert.deepEqual(posts[0][2], first.cover);
    });

    await t.test('temporary OIDC outages surface for retry without posting the cover', async () => {
      let sent = 0;
      const request = async () => { sent++; return Response.json(acknowledgment); };
      const networkLoss = async () => { throw new TypeError('connection lost'); };
      const bodyLoss = async () => new Response(new ReadableStream({ start: controller => controller.error(new TypeError('body lost')) }));
      for (const fetchToken of [networkLoss, bodyLoss, ...[408, 429, 503].map(status => async () => new Response(null, { status }))]) {
        assert.equal(await deliverTipSubjectCover(first, env, { fetchToken, request }), 'temporarily_unavailable');
      }
      for (const fetchToken of [async () => new Response(null, { status: 403 }), async () => new Response('invalid json'),
        async () => Response.json({ value: 'invalid token' })]) {
        assert.equal(await deliverTipSubjectCover(first, env, { fetchToken, request }), 'rejected');
      }
      let tokenRequests = 0;
      const fetchToken = async () => { tokenRequests++; return Response.json({ value: 'fake.signed.token' }); };
      assert.equal(await deliverTipSubjectCover(first, { ...env, ACTIONS_ID_TOKEN_REQUEST_URL: 'https://unexpected.example/test' },
        { fetchToken, request }), 'rejected');
      assert.equal(tokenRequests, 0);
      assert.equal(sent, 0);
    });

    await t.test('preapproved delivery requires an exact digest and exact stored acknowledgment', async () => {
      const approved = { ...first, approvedCoverSha256: first.receipt.cover_sha256 };
      let sent = 0;
      const transport = { request: async () => { sent++; return Response.json(acknowledgment); } };
      assert.equal(await deliverTipSubjectCover(first, env, transport), 'rejected');
      assert.equal(await deliverTipSubjectCover({ ...approved, approvedCoverSha256: '0'.repeat(64) }, env, transport), 'rejected');
      assert.equal(await deliverTipSubjectCover({ ...approved, receiptBytes: Buffer.concat([first.receiptBytes, Buffer.from('\n')]) }, env, transport), 'rejected');
      assert.equal(sent, 0);
      assert.equal(await deliverTipSubjectCover(approved, env, { request: async (_url, { headers }) => {
        assert.equal(headers['X-Tip-Workflow-OIDC'], undefined);
        return Response.json({ ...acknowledgment, postId: job });
      } }), 'rejected');
      assert.equal(await deliverTipSubjectCover(approved, env, transport), 'stored');
      assert.equal(sent, 1);
    });
  } finally {
    await rm(shared, { recursive: true, force: true });
  }
});
