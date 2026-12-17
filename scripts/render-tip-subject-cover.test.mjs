import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { deliverTipSubjectCover } from './deliver-tip-subject-cover.mjs';
import { deliverTipV11ReportWithCover } from './deliver-tip-v11-report.mjs';
import { provisionTipSubjectVisual } from './provision-tip-subject-visual.mjs';
import { readTipSubjectVisual, renderTipSubjectCover, validateTipSubjectCoverInput, verifyTipSubjectCoverSource } from './render-tip-subject-cover.mjs';
import { buildTipV11RenderManifest, collectTipV11StaticFiles } from './tip-v11-render-manifest.mjs';
import { TIP_DELIVERY_ORIGIN } from './tip-v11-reviewed-narration.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const w = 512, h = 400, job = '11111111-1111-4111-8111-111111111111';
const post = '22222222-2222-4222-8222-222222222222';
const areaTitle = '24 m² de séjour, terrasse comprise ?';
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

test('the square-metre superscript is accepted without widening the symbol whitelist', () => {
  const { spec } = fixture(areaTitle);
  assert.equal(validateTipSubjectCoverInput(spec).title, areaTitle);
  for (const symbol of ['³', '¹', '⅔', '₃']) {
    assert.throws(() => validateTipSubjectCoverInput({ ...spec, title: areaTitle.replace('²', symbol) }), /Invalid exact/);
  }
});

test('a missing Remotion cache stops before browser download', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'jamm-cover-empty-cache-'));
  try {
    await writeFile(join(cwd, 'package.json'), '{}');
    const helper = new URL('./optional-tip-subject-cover.mjs', import.meta.url).href;
    const child = spawnSync(process.execPath, ['--input-type=module', '--eval', `
      import assert from 'node:assert/strict';
      import { resolvePreparedTipCoverBrowser } from ${JSON.stringify(helper)};
      await assert.rejects(resolvePreparedTipCoverBrowser(undefined, 'a'.repeat(64)), /not prepared/);
    `], { cwd, encoding: 'utf8', timeout: 10_000 });
    assert.equal(child.status, 0, child.stderr || String(child.error ?? ''));
    assert.deepEqual(await readdir(cwd), ['package.json']);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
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
    const local = fixture(areaTitle);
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
    assert.equal(first.receipt.title_sha256, hash(areaTitle));
    assert.equal(first.receipt.source_visual_pixels_sha256, pixelsSha);
    assert.equal(first.receiptBytes.toString(), JSON.stringify(first.receipt));

    await t.test('source-only normalization matches the cover and stages immutable exact bytes', async () => {
      const canonical = await realpath(shared);
      const assetDirectory = join(canonical, 'source-visual-store');
      await mkdir(assetDirectory);
      const visualFile = await realpath(files.visualFile);
      const options = { visualFile, browserExecutable, browserSha256 };
      const identity = await provisionTipSubjectVisual(options);
      assert.deepEqual(identity, { contract: 'tip-v11-subject-visual-v1', sourceVisualSha256: first.receipt.source_visual_sha256,
        sourceVisualPixelsSha256: first.receipt.source_visual_pixels_sha256, bytes: local.visual.length, mime: 'image/png', width: w, height: h });
      assert.deepEqual(await readdir(assetDirectory), []);
      assert.deepEqual(await provisionTipSubjectVisual({ ...options, assetDirectory }), identity);
      const target = join(assetDirectory, identity.sourceVisualSha256);
      assert.deepEqual(await readFile(target), local.visual);
      const initial = await lstat(target);
      assert.equal(initial.mode & 0o777, 0o600);
      assert.deepEqual(await provisionTipSubjectVisual({ ...options, assetDirectory }), identity);
      assert.equal((await lstat(target)).ino, initial.ino);
      await rm(target);
      await symlink(visualFile, target);
      await assert.rejects(provisionTipSubjectVisual({ ...options, assetDirectory }));
      assert.equal((await lstat(target)).isSymbolicLink(), true);
      await rm(target);
      await writeFile(target, Buffer.from('conflicting content'));
      await assert.rejects(provisionTipSubjectVisual({ ...options, assetDirectory }), /already contains different bytes/);
      assert.equal(await readFile(target, 'utf8'), 'conflicting content');
      const outside = join(canonical, 'symlinked-directory');
      await symlink(assetDirectory, outside);
      await assert.rejects(provisionTipSubjectVisual({ ...options, assetDirectory: outside }), /without symlinks/);
      await assert.rejects(provisionTipSubjectVisual({ ...options, visualFile: join(outside, identity.sourceVisualSha256) }), /without symlinks/);
      assert.deepEqual(await readdir(assetDirectory), [identity.sourceVisualSha256]);
    });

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

    await t.test('real report delivery appends the exact local cover only after acknowledgment', async reportTest => {
      const master = join(shared, `tip-${job}.mp4`);
      const inventory = await collectTipV11StaticFiles(fileURLToPath(new URL('../', import.meta.url)));
      const manifest = await buildTipV11RenderManifest({ inventory, voiceSource: 'provider',
        plan: { title: local.spec.title, script: 'Scénario fictif.', body: ['Scénario fictif.'], segments: [],
          assistantEnabled: false, visualTopic: 'general' }, sourceScriptSha256: local.spec.source_script_sha256,
        raw: master, normalized: master, mix: master, alignment: master, props: master, mp4: master });
      const manifestBytes = Buffer.from(JSON.stringify(manifest));
      await writeFile(join(shared, `tip-${job}.manifest.json`), manifestBytes);
      const report = Buffer.from(JSON.stringify({
        contract: 'tip-v11-fr-objective-media-evidence-v1', alignment_provenance: '0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf',
        media_shape: { passed: true }, audio_waveform: { passed: true }, sampled_frame_ocr: { passed: true },
        media_bytes: local.master.length, media_sha256: manifest.media_sha256, render_manifest_sha256: hash(manifestBytes),
        render_manifest_b64: manifestBytes.toString('base64'), alignment_sha256: manifest.alignment_sha256,
        narration_wav_sha256: manifest.narration_wav_sha256, mix_wav_sha256: manifest.mix_wav_sha256,
      }));
      const assetRoot = join(await realpath(shared), 'approved');
      await mkdir(assetRoot);
      const assetFile = join(assetRoot, local.spec.source_visual_sha256);
      const approval = { contract: local.spec.contract, sourceVisualSha256: local.spec.source_visual_sha256,
        sourceVisualPixelsSha256: pixelsSha, coverSha256: first.receipt.cover_sha256 };
      const runEnv = { ...env, TIP_CALLBACK_URL: `${TIP_DELIVERY_ORIGIN}/api/tour/callback?attempt=${attempt}`,
        GITHUB_SHA: 'a'.repeat(40), GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '1', TIP_COVER_ASSET_DIRECTORY: assetRoot,
        TIP_COVER_BROWSER_EXECUTABLE: browserExecutable, TIP_COVER_BROWSER_SHA256: browserSha256 };
      const coverInput = { jobId: job, postId: post, rendererSha: runEnv.GITHUB_SHA, attemptSha256: hash(attempt),
        title: local.spec.title, sourceScriptSha256: local.spec.source_script_sha256, approval };
      const inputFile = join(shared, 'dispatch-cover.json');
      await writeFile(inputFile, JSON.stringify(coverInput));
      runEnv.TIP_COVER_INPUT_FILE = inputFile;
      const observed = [];
      const postReport = async (url, options) => {
        observed.push(url.searchParams.get('action'));
        if (observed.at(-1) === 'tip-v11-report') {
          assert.deepEqual(options.body, report);
          return new Response(null, { status: 204, headers: { 'X-Tip-Editorial-Preflight': 'recorded' } });
        }
        assert.equal(observed.at(-1), 'tip-v11-cover');
        const receipt = JSON.parse(options.headers['X-Tip-Cover-Receipt']);
        assert.equal(receipt.render_manifest_sha256, hash(manifestBytes));
        assert.deepEqual(options.body, first.cover);
        return Response.json(acknowledgment);
      };
      const opts = { request: postReport, masterSha: manifest.media_sha256, renderDirectory: shared };
      assert.deepEqual(await deliverTipV11ReportWithCover(report, runEnv, opts), { reportStored: true, cover: 'visual_unavailable' });
      await symlink(files.visualFile, assetFile);
      assert.deepEqual(await deliverTipV11ReportWithCover(report, runEnv, opts), { reportStored: true, cover: 'visual_unavailable' });
      await rm(assetFile);
      await writeFile(assetFile, changedMetadata);
      assert.deepEqual(await deliverTipV11ReportWithCover(report, runEnv, opts), { reportStored: true, cover: 'render_unconfirmed' });
      await writeFile(assetFile, local.visual);
      assert.deepEqual(await deliverTipV11ReportWithCover(report, runEnv, { ...opts, masterSha: '0'.repeat(64) }),
        { reportStored: true, cover: 'proof_rejected' });
      assert.deepEqual(await deliverTipV11ReportWithCover(report, runEnv, { ...opts, request: async () => new Response(null, { status: 409 }) }),
        { reportStored: false, cover: 'not_attempted' });
      assert.deepEqual(await deliverTipV11ReportWithCover(report, runEnv, { ...opts, coverInput: null }),
        { reportStored: true, cover: 'not_requested' });
      for (const scope of [{ rendererSha: 'b'.repeat(40) }, { attemptSha256: '0'.repeat(64) }, { jobId: post }]) {
        assert.deepEqual(await deliverTipV11ReportWithCover(report, runEnv, { ...opts, coverInput: { ...coverInput, ...scope } }),
          { reportStored: true, cover: 'input_rejected' });
      }
      assert.deepEqual(await deliverTipV11ReportWithCover(report, runEnv, opts), { reportStored: true, cover: 'stored' });
      assert.deepEqual(observed, ['tip-v11-report', 'tip-v11-report', 'tip-v11-report', 'tip-v11-report', 'tip-v11-report',
        'tip-v11-report', 'tip-v11-report', 'tip-v11-report',
        'tip-v11-report', 'tip-v11-cover']);

      await reportTest.test('a valid pin uses prepared Remotion Chromium only when no absolute override is set', async () => {
        const fixture = join(await realpath(shared), 'remotion-cache');
        await mkdir(fixture);
        await writeFile(join(fixture, 'package.json'), '{}');
        const require = createRequire(import.meta.url);
        const { getRevisionInfo, TESTED_VERSION } = require(join(dirname(require.resolve('@remotion/renderer')), 'browser/BrowserFetcher.js'));
        const here = process.cwd();
        process.chdir(fixture);
        try {
          const withoutOverride = { ...runEnv, TIP_COVER_BROWSER_EXECUTABLE: '' };
          assert.deepEqual(await deliverTipV11ReportWithCover(report, withoutOverride, { ...opts, coverInput: null }),
            { reportStored: true, cover: 'not_requested' });
          assert.deepEqual(await deliverTipV11ReportWithCover(report, { ...withoutOverride, TIP_COVER_BROWSER_SHA256: 'bad-pin' }, opts),
            { reportStored: true, cover: 'runner_unavailable' });
          const { executablePath, folderPath } = getRevisionInfo('headless-shell');
          await mkdir(dirname(executablePath), { recursive: true });
          await symlink(browserExecutable, executablePath);
          await writeFile(join(dirname(folderPath), 'VERSION'), TESTED_VERSION);
          assert.deepEqual(await deliverTipV11ReportWithCover(report, withoutOverride, opts), { reportStored: true, cover: 'stored' });
          assert.deepEqual(await deliverTipV11ReportWithCover(report, { ...withoutOverride, TIP_COVER_BROWSER_SHA256: '0'.repeat(64) }, opts),
            { reportStored: true, cover: 'render_unconfirmed' });
          assert.deepEqual(await deliverTipV11ReportWithCover(report, { ...withoutOverride, TIP_COVER_BROWSER_EXECUTABLE: './chrome' }, opts),
            { reportStored: true, cover: 'runner_unavailable' });
        } finally {
          process.chdir(here);
        }
      });

      await reportTest.test('private source retries one exact scoped GET only for transient errors', async () => {
        const scratch = join(await realpath(shared), 'private-source-scratch');
        await mkdir(scratch);
        const privateEnv = { ...runEnv, TIP_COVER_PRIVATE_ATTEMPT_SOURCE: 'true', RUNNER_TEMP: scratch };
        const sourceDigest = approval.sourceVisualSha256;
        const sourceAudience = `urn:jammimmo:tip-v11:subject-cover-source:${hash(JSON.stringify([job, attempt, sourceDigest]))}`;
        const { coverSha256: _unused, ...hostedApproval } = approval;
        const hostedInput = { ...coverInput, approval: hostedApproval };
        const goodImage = (body = local.visual, headers = {}) => new Response(body, { headers: {
          'Content-Type': 'image/png', 'Content-Length': String(local.visual.length), ...headers,
        } });
        const outcomes = [
          ['redirect', () => new Response(null, { status: 302, headers: { Location: 'https://outside.invalid' } }), 'visual_rejected'],
          ['refused', () => new Response(null, { status: 403 }), 'visual_rejected'],
          ['missing', () => new Response(null, { status: 404 }), 'visual_unavailable'],
          ['unavailable', () => new Response(null, { status: 503 }), 'visual_temporarily_unavailable', 2],
          ['timed_out', () => new Response(null, { status: 408 }), 'visual_temporarily_unavailable', 2],
          ['throttled', () => new Response(null, { status: 429 }), 'visual_temporarily_unavailable', 2],
          ['transport_lost', () => { throw new TypeError('connection lost'); }, 'visual_temporarily_unavailable', 2],
          ['body_lost', () => goodImage(new ReadableStream({ start: controller => controller.error(new TypeError('body lost')) })),
            'visual_temporarily_unavailable', 2],
          ['large', () => goodImage(local.visual, { 'Content-Length': '8388609' }), 'visual_rejected'],
          ['mixed', () => goodImage(local.visual, { 'Content-Type': 'image/jpeg' }), 'visual_rejected'],
          ['wrong_digest', () => goodImage(changedMetadata, { 'Content-Length': String(changedMetadata.length) }), 'visual_rejected'],
          ['overflow', () => goodImage(Buffer.concat([local.visual, Buffer.from('extra')])), 'visual_rejected'],
          ['truncated', () => goodImage(local.visual.subarray(0, -1)), 'visual_rejected'],
          ['wrong_pixels', () => goodImage(), 'render_unconfirmed'],
          ['recovered', number => number === 1 ? new Response(null, { status: 503 }) : goodImage(), 'stored', 2],
          ['exact', () => goodImage(), 'stored'],
        ];
        for (const [name, result, outcome, reads = 1] of outcomes) {
          const phases = [];
          const attempts = [];
          const input = name === 'wrong_pixels' ? { ...hostedInput,
            approval: { ...hostedApproval, sourceVisualPixelsSha256: '0'.repeat(64) } } : hostedInput;
          const delivered = await deliverTipV11ReportWithCover(report, privateEnv, { ...opts, coverInput: input,
            fetchToken: async url => {
              const audience = url.searchParams.get('audience');
              phases.push(audience === sourceAudience ? 'source_identity' : 'cover_identity');
              return Response.json({ value: `fake.${phases.at(-1)}.token` });
            },
            request: async (url, options) => {
              const action = url.searchParams.get('action');
              phases.push(action);
              if (action === 'tip-v11-report') return new Response(null, { status: 204 });
              assert.equal(url.pathname, '/api/tour/callback');
              assert.equal(url.origin, TIP_DELIVERY_ORIGIN);
              assert.equal(url.searchParams.get('attempt'), attempt);
              assert.equal(options.redirect, 'manual');
              assert.equal(options.headers['Authorization'], `Bearer ${env.TIP_CALLBACK_TOKEN}`);
              assert.equal(options.headers['X-Job-Id'], job);
              if (action === 'tip-v11-cover-source') {
                assert.equal(options.method, 'GET');
                assert.equal(options.headers['X-Tip-Source-Visual-Sha256'], sourceDigest);
                assert.equal(options.headers['X-Tip-Workflow-OIDC'], 'fake.source_identity.token');
                attempts.push({ url: url.href, headers: { ...options.headers } });
                return result(attempts.length);
              }
              assert.equal(action, 'tip-v11-cover');
              assert.equal(options.headers['X-Tip-Workflow-OIDC'], 'fake.cover_identity.token');
              assert.deepEqual(options.body, first.cover);
              return Response.json(acknowledgment);
            },
          });
          assert.deepEqual(delivered, { reportStored: true, cover: outcome }, name);
          assert.deepEqual(phases, ['tip-v11-report', 'source_identity', ...Array(reads).fill('tip-v11-cover-source'),
            ...(outcome === 'stored' ? ['cover_identity', 'tip-v11-cover'] : [])], name);
          if (reads === 2) assert.deepEqual(attempts[0], attempts[1], name);
          assert.deepEqual(await readdir(scratch), [], name);
        }
      });
    });
  } finally {
    await rm(shared, { recursive: true, force: true });
  }
});
