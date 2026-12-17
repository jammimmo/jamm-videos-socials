import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APPROVED_PARITY_BROWSER_SHA256, compareTipRunnerParity, TIP_RUNNER_PARITY_SCHEMA } from './compare-tip-runner-parity.mjs';
import { syntheticCoverVisual } from './offline-tip-cover-parity.mjs';

const sourceSha = 'a'.repeat(40);
const receipt = () => ({
  schema: TIP_RUNNER_PARITY_SCHEMA, sourceSha, lockSha256: 'b'.repeat(64),
  toolchain: {
    node: 'v22.20.0', npm: '10.9.3', python: '3.11.14', ffmpeg: '6.1.1', ffprobe: '6.1.1',
    chromium: '149.0.7790.0', remotion: '4.0.464', ffmpegSha256: 'c'.repeat(64),
    ffprobeSha256: 'd'.repeat(64), chromiumSha256: APPROVED_PARITY_BROWSER_SHA256, speechRuntimeSha256: '6'.repeat(64),
  },
  fixture: {
    status: 'passed', scope: 'non-publishable-offline-remotion-smoke', renderer: 'TipV11Fr',
    voiceSource: 'fixture', alignment: 'local-word-timings', captionGeometry: 'matched',
    duration: 67, width: 1080, height: 1920, audioBitrate: 128000, closedGopKeyframes: 23,
    closedGopSeconds: 3, mediaSha256: 'f'.repeat(64), retainedArtifact: false,
    decodedVideoSha256: '4'.repeat(64), decodedAudioSha256: '5'.repeat(64),
    subjectCover: {
      contract: 'tip-v11-cover-runner-fixture-v1', browserSha256: APPROVED_PARITY_BROWSER_SHA256,
      titleSha256: '97e3420edf2247972916f1421c7618c12f737da52760a7da5eed06ae4eb54e3c',
      sourceVisualSha256: '20258cba2fdebb893ddce36446c67da94130ff9e2008a38343b18c9384c60b6c',
      sourceVisualPixelsSha256: 'ffdeae9e347789cf0f1a5ae165ce991b3c9d32dbed570669fff30057c7e7662e',
      coverSha256: '6'.repeat(64), coverBytes: 100_000, width: 1080, height: 1920, mime: 'image/png', retainedArtifact: false,
      observations: { retryThenStored: 'stored', rawMismatch: 'visual_rejected', pixelMismatch: 'render_unconfirmed', absentApproval: 'not_requested' },
    },
    destinationLayouts: [ ['facebook', '8'], ['instagram', '9'], ['tiktok', 'a'] ].map(([destination, sha]) => ({
      destination, width: 1080, height: 1920, duration: 67, videoFrames: 2010,
      decodedVideoSha256: sha.repeat(64), decodedAudioSha256: '5'.repeat(64),
      captionGeometrySha256: 'b'.repeat(64), mediaSha256: 'c'.repeat(64),
    })),
  },
});

test('a different speech runtime fails even when both decoded media streams match', () => {
  const hosted = receipt(); const mini = receipt();
  mini.toolchain.speechRuntimeSha256 = '7'.repeat(64);
  assert.deepEqual(compareTipRunnerParity(sourceSha, hosted, mini).differences, ['toolchain.speechRuntimeSha256']);
  const old = receipt(); old.schema = 'jamm-tip-runner-parity-v3';
  assert.throws(() => compareTipRunnerParity(sourceSha, hosted, old));
  old.schema = 'jamm-tip-runner-parity-v4';
  assert.throws(() => compareTipRunnerParity(sourceSha, hosted, old));
});

test('reports matching outputs and records exact media equality without requiring it', () => {
  const hosted = receipt();
  const mini = receipt();
  assert.equal(compareTipRunnerParity(sourceSha, hosted, mini).sameMediaBytes, true);
  mini.fixture.mediaSha256 = '0'.repeat(64);
  mini.fixture.destinationLayouts[0].mediaSha256 = 'd'.repeat(64);
  mini.fixture.destinationLayouts.reverse();
  assert.deepEqual(compareTipRunnerParity(sourceSha, hosted, mini), {
    sourceSha, status: 'matched', differences: [], sameMediaBytes: false,
    sameSubjectCoverBytes: true,
    sameDestinationMediaBytes: { facebook: false, instagram: true, tiktok: true },
  });
});

test('reports runtime, lockfile and render drift together', () => {
  const hosted = receipt();
  const mini = receipt();
  mini.toolchain.python = '3.11.15';
  mini.toolchain.ffmpegSha256 = '7'.repeat(64);
  mini.lockSha256 = '8'.repeat(64);
  mini.fixture.duration = 67.04;
  assert.deepEqual(compareTipRunnerParity(sourceSha, hosted, mini).differences,
    ['lockSha256', 'toolchain.python', 'toolchain.ffmpegSha256', 'fixture.duration']);
});

test('requires identical cover PNG bytes separately from the master bytes', () => {
  const hosted = receipt(); const mini = receipt();
  mini.fixture.subjectCover.coverSha256 = '0'.repeat(64);
  mini.fixture.subjectCover.coverBytes++;
  const compare = compareTipRunnerParity(sourceSha, hosted, mini);
  assert.equal(compare.status, 'drift');
  assert.equal(compare.sameMediaBytes, true);
  assert.equal(compare.sameSubjectCoverBytes, false);
  assert.deepEqual(compare.differences, ['fixture.subjectCover.coverSha256', 'fixture.subjectCover.coverBytes']);
});

test('requires exact input, approved browser and fail-closed cover observations', () => {
  const hosted = receipt();
  const visual = syntheticCoverVisual();
  assert.equal(visual.sha256, hosted.fixture.subjectCover.sourceVisualSha256);
  assert.equal(visual.pixelsSha256, hosted.fixture.subjectCover.sourceVisualPixelsSha256);
  assert.equal(visual.titleSha256, hosted.fixture.subjectCover.titleSha256);
  for (const change of [
    mini => { delete mini.fixture.subjectCover; },
    mini => { mini.fixture.subjectCover.sourceVisualPixelsSha256 = '0'.repeat(64); },
    mini => { mini.fixture.subjectCover.observations.rawMismatch = 'stored'; },
    mini => { mini.fixture.subjectCover.retainedArtifact = true; },
    mini => { mini.fixture.subjectCover.browserSha256 = '0'.repeat(64); },
    mini => { mini.fixture.subjectCover.browserSha256 = mini.toolchain.chromiumSha256 = '0'.repeat(64); },
  ]) {
    const mini = receipt();
    change(mini);
    assert.throws(() => compareTipRunnerParity(sourceSha, hosted, mini), /offline subject cover evidence/);
  }
});

test('fails on decoded pictures or audio even when measured formats align', () => {
  const hosted = receipt();
  const mini = receipt();
  mini.fixture.decodedVideoSha256 = '6'.repeat(64);
  mini.fixture.decodedAudioSha256 = '7'.repeat(64);
  for (const layout of mini.fixture.destinationLayouts) layout.decodedAudioSha256 = mini.fixture.decodedAudioSha256;
  assert.deepEqual(compareTipRunnerParity(sourceSha, hosted, mini).differences, [
    'fixture.decodedVideoSha256', 'fixture.decodedAudioSha256', 'fixture.destinationLayouts.facebook.decodedAudioSha256',
    'fixture.destinationLayouts.instagram.decodedAudioSha256', 'fixture.destinationLayouts.tiktok.decodedAudioSha256',
  ]);
});

test('compares each destination caption proof and rejects partial, mislabeled or shortened output', () => {
  const hosted = receipt();
  const mini = receipt();
  const instagram = mini.fixture.destinationLayouts[1];
  instagram.captionGeometrySha256 = 'e'.repeat(64);
  assert.deepEqual(compareTipRunnerParity(sourceSha, hosted, mini).differences,
    ['fixture.destinationLayouts.instagram.captionGeometrySha256']);
  instagram.destination = 'tiktok';
  assert.throws(() => compareTipRunnerParity(sourceSha, hosted, mini), /instagram/);
  instagram.destination = 'instagram';
  instagram.videoFrames -= 1;
  assert.throws(() => compareTipRunnerParity(sourceSha, hosted, mini), /instagram/);
  mini.fixture.destinationLayouts.pop();
  assert.throws(() => compareTipRunnerParity(sourceSha, hosted, mini), /incomplete destination/);
});

test('refuses stale, incomplete and non-synthetic proofs before comparison', () => {
  const hosted = receipt();
  const mini = receipt();
  assert.throws(() => compareTipRunnerParity('main', hosted, mini), /full reviewed/);
  assert.throws(() => compareTipRunnerParity(sourceSha, hosted, { ...mini, sourceSha: '1'.repeat(40) }), /source receipt/);
  delete mini.toolchain.ffmpegSha256;
  assert.throws(() => compareTipRunnerParity(sourceSha, hosted, mini), /fingerprint/);
  mini.toolchain.ffmpegSha256 = hosted.toolchain.ffmpegSha256;
  mini.fixture.retainedArtifact = true;
  assert.throws(() => compareTipRunnerParity(sourceSha, hosted, mini), /offline render/);
});
