import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const digest = /^[a-f0-9]{64}$/;
const commit = /^[a-f0-9]{40}$/;
const toolchainKeys = ['node', 'npm', 'python', 'ffmpeg', 'ffprobe', 'chromium', 'remotion',
  'ffmpegSha256', 'ffprobeSha256', 'chromiumSha256', 'speechRuntimeSha256'];
const exactFixtureKeys = ['renderer', 'voiceSource', 'alignment', 'captionGeometry', 'duration',
  'width', 'height', 'closedGopKeyframes', 'closedGopSeconds', 'decodedVideoSha256', 'decodedAudioSha256'];
const destinations = ['facebook', 'instagram', 'tiktok'];
const exactDestinationKeys = ['width', 'height', 'duration', 'videoFrames', 'captionGeometrySha256',
  'decodedVideoSha256', 'decodedAudioSha256'];
export const TIP_RUNNER_PARITY_SCHEMA = 'jamm-tip-runner-parity-v5';
// Matches the already approved Linux x64 executable pinned by Estate Flow's official Chromium installer.
export const APPROVED_PARITY_BROWSER_SHA256 = '47e823e3a14b431ffa8dc88f97db6a854cd92e04800c01fc765c16a18d393d72';
const expectedCoverIdentity = {
  titleSha256: '97e3420edf2247972916f1421c7618c12f737da52760a7da5eed06ae4eb54e3c',
  sourceVisualSha256: '20258cba2fdebb893ddce36446c67da94130ff9e2008a38343b18c9384c60b6c',
  sourceVisualPixelsSha256: 'ffdeae9e347789cf0f1a5ae165ce991b3c9d32dbed570669fff30057c7e7662e',
};
const expectedCoverObservations = {
  retryThenStored: 'stored', rawMismatch: 'visual_rejected', pixelMismatch: 'render_unconfirmed', absentApproval: 'not_requested',
};
const coverKeys = ['contract', 'browserSha256', ...Object.keys(expectedCoverIdentity), 'coverSha256', 'coverBytes',
  'width', 'height', 'mime', 'observations', 'retainedArtifact'];
const exactCoverBytes = ['coverSha256', 'coverBytes'];

function verifySubjectCover(cover, chromiumSha256, lane) {
  if (!cover || typeof cover !== 'object' || Array.isArray(cover)
    || Object.keys(cover).length !== coverKeys.length || !coverKeys.every(key => Object.hasOwn(cover, key))
    || cover.contract !== 'tip-v11-cover-runner-fixture-v1' || cover.browserSha256 !== chromiumSha256
    || chromiumSha256 !== APPROVED_PARITY_BROWSER_SHA256
    || !Object.entries(expectedCoverIdentity).every(([key, value]) => cover[key] === value)
    || typeof cover.coverSha256 !== 'string' || !digest.test(cover.coverSha256)
    || !Number.isSafeInteger(cover.coverBytes) || cover.coverBytes < 45 || cover.coverBytes > 6 * 1024 * 1024
    || cover.width !== 1080 || cover.height !== 1920 || cover.mime !== 'image/png' || cover.retainedArtifact !== false
    || !cover.observations || typeof cover.observations !== 'object' || Array.isArray(cover.observations)
    || Object.keys(cover.observations).length !== Object.keys(expectedCoverObservations).length
    || !Object.entries(expectedCoverObservations).every(([key, value]) => cover.observations[key] === value)) {
    throw new Error(`${lane}: incomplete or invalid offline subject cover evidence`);
  }
}

function verifyReceipt(receipt, expectedSha, lane) {
  if (receipt?.schema !== TIP_RUNNER_PARITY_SCHEMA || receipt.sourceSha !== expectedSha
    || !digest.test(receipt.lockSha256 ?? '')) throw new Error(`${lane}: invalid or different source receipt`);
  const tools = receipt.toolchain;
  if (!tools || Object.keys(tools).length !== toolchainKeys.length || toolchainKeys.some(key => {
    const value = tools[key];
    return typeof value !== 'string' || value.length === 0 || value.length > 512
      || (key.endsWith('Sha256') && !digest.test(value));
  })) throw new Error(`${lane}: incomplete toolchain fingerprint`);
  const fixture = receipt.fixture;
  if (fixture?.status !== 'passed' || fixture.scope !== 'non-publishable-offline-remotion-smoke'
    || fixture.renderer !== 'TipV11Fr' || fixture.voiceSource !== 'fixture'
    || fixture.alignment !== 'local-word-timings' || fixture.captionGeometry !== 'matched'
    || fixture.width !== 1080 || fixture.height !== 1920 || fixture.closedGopSeconds !== 3
    || !Number.isFinite(fixture.duration) || fixture.duration <= 60 || fixture.duration > 120
    || !Number.isSafeInteger(fixture.closedGopKeyframes) || fixture.closedGopKeyframes < 2
    || !Number.isFinite(fixture.audioBitrate) || fixture.audioBitrate <= 0 || fixture.audioBitrate > 132_000
    || !['mediaSha256', 'decodedVideoSha256', 'decodedAudioSha256'].every(key => digest.test(fixture[key] ?? ''))
    || fixture.retainedArtifact !== false) {
    throw new Error(`${lane}: incomplete or failed offline render`);
  }
  if (!Array.isArray(fixture.destinationLayouts) || fixture.destinationLayouts.length !== destinations.length) {
    throw new Error(`${lane}: incomplete destination render evidence`);
  }
  verifySubjectCover(fixture.subjectCover, tools.chromiumSha256, lane);
  const layouts = new Map(fixture.destinationLayouts.map(layout => [layout?.destination, layout]));
  const pictures = new Set([fixture.decodedVideoSha256]);
  const frames = layouts.get('facebook')?.videoFrames;
  for (const destination of destinations) {
    const layout = layouts.get(destination);
    if (!layout || layout.width !== fixture.width || layout.height !== fixture.height
      || !Number.isSafeInteger(frames) || frames <= 60 * 30 || layout.videoFrames !== frames
      || !Number.isFinite(layout.duration) || layout.duration <= 60 || layout.duration > (destination === 'facebook' ? 90 : 120)
      || Math.abs(layout.duration - frames / 30) > .12 || Math.abs(layout.duration - fixture.duration) > .12
      || layout.decodedAudioSha256 !== fixture.decodedAudioSha256 || pictures.has(layout.decodedVideoSha256)
      || !['mediaSha256', 'decodedVideoSha256', 'captionGeometrySha256'].every(key => digest.test(layout[key] ?? ''))) {
      throw new Error(`${lane}: invalid destination render evidence for ${destination}`);
    }
    pictures.add(layout.decodedVideoSha256);
  }
  return layouts;
}

export function compareTipRunnerParity(expectedSha, hosted, mini) {
  if (typeof expectedSha !== 'string' || !commit.test(expectedSha)) throw new Error('Expected a full reviewed renderer SHA');
  const hostedDestinations = verifyReceipt(hosted, expectedSha, 'github-hosted');
  const miniDestinations = verifyReceipt(mini, expectedSha, 'mini-pc');
  const differences = [];
  if (hosted.lockSha256 !== mini.lockSha256) differences.push('lockSha256');
  for (const key of toolchainKeys) {
    if (hosted.toolchain[key] !== mini.toolchain[key]) differences.push(`toolchain.${key}`);
  }
  for (const key of exactFixtureKeys) {
    if (hosted.fixture[key] !== mini.fixture[key]) differences.push(`fixture.${key}`);
  }
  const coverDifferences = exactCoverBytes.filter(key => hosted.fixture.subjectCover[key] !== mini.fixture.subjectCover[key]);
  differences.push(...coverDifferences.map(key => `fixture.subjectCover.${key}`));
  const sameDestinationMediaBytes = {};
  for (const destination of destinations) {
    const hostedLayout = hostedDestinations.get(destination);
    const miniLayout = miniDestinations.get(destination);
    for (const key of exactDestinationKeys) {
      if (hostedLayout[key] !== miniLayout[key]) differences.push(`fixture.destinationLayouts.${destination}.${key}`);
    }
    sameDestinationMediaBytes[destination] = hostedLayout.mediaSha256 === miniLayout.mediaSha256;
  }
  return {
    sourceSha: expectedSha,
    status: differences.length ? 'drift' : 'matched',
    differences,
    sameMediaBytes: hosted.fixture.mediaSha256 === mini.fixture.mediaSha256,
    sameSubjectCoverBytes: coverDifferences.length === 0,
    sameDestinationMediaBytes,
  };
}

function readReceipt(path) {
  const file = statSync(path);
  if (!file.isFile() || file.size > 64 * 1024) throw new Error('Invalid runner receipt file');
  return JSON.parse(readFileSync(path, 'utf8'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [sha, hostedPath, miniPath] = process.argv.slice(2);
    if (process.argv.length !== 5) throw new Error('Usage: compare-tip-runner-parity.mjs <sha> <hosted.json> <mini.json>');
    const result = compareTipRunnerParity(sha, readReceipt(hostedPath), readReceipt(miniPath));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (result.status !== 'matched') process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
