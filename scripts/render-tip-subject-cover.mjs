import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdir, mkdtemp, open, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { paintTipSubjectCover } from './paint-tip-subject-cover.mjs';
import { registeredTipPhoto } from './tip-v11-registered-photo.mjs';
import { TIP_SUBJECT_COVER_INPUT } from './tip-v11-subject-cover-input.mjs';

const coverContract = 'tip-v11-subject-cover-v1';
const maxCoverBytes = 6 * 1024 * 1024;
export const MAX_TIP_SUBJECT_VISUAL_BYTES = 8 * 1024 * 1024;
const sha = /^[a-f0-9]{64}$/u;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const hash = value => createHash('sha256').update(value).digest('hex');
const sourceKeys = ['contract', 'job_id', 'post_id', 'title', 'source_script_sha256', 'master_sha256',
  'render_manifest_sha256', 'source_visual_sha256'];
const receiptDigests = ['title_sha256', 'source_script_sha256', 'master_sha256', 'render_manifest_sha256',
  'source_visual_sha256', 'source_visual_pixels_sha256', 'cover_sha256'];

function validTitle(title) {
  return typeof title === 'string' && title === title.trim() && title.length <= 40 && /\p{Script=Latin}/u.test(title)
    && /^[\p{Script=Latin}\p{M}0-9\u00B2 .,!?:;’'«»()&–—-]+$/u.test(title);
}

export function validateTipSubjectCoverInput(value) {
  const optional = 'source_visual_pixels_sha256';
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !sourceKeys.every(key => Object.hasOwn(value, key)) || Object.keys(value).some(key => !sourceKeys.includes(key) && key !== optional)
    || value.contract !== TIP_SUBJECT_COVER_INPUT || typeof value.job_id !== 'string' || !uuid.test(value.job_id)
    || typeof value.post_id !== 'string' || !uuid.test(value.post_id) || !validTitle(value.title)
    || ['source_script_sha256', 'master_sha256', 'render_manifest_sha256', 'source_visual_sha256',
      ...(Object.hasOwn(value, optional) ? [optional] : [])].some(key => typeof value[key] !== 'string' || !sha.test(value[key]))) {
    throw new Error('Invalid exact subject cover input');
  }
  return value;
}

function pngDimensions(bytes) {
  if (bytes.length < 33 || bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR') return null;
  for (let i = 8; i + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(i);
    const type = bytes.toString('ascii', i + 4, i + 8);
    i += length + 12;
    if (i > bytes.length || ['acTL', 'fcTL', 'fdAT'].includes(type)) return null;
    if (type === 'IEND') return i === bytes.length && length === 0 ? [bytes.readUInt32BE(16), bytes.readUInt32BE(20)] : null;
  }
  return null;
}

function validCoverPng(cover) {
  if (!Buffer.isBuffer(cover) || cover.length < 45 || cover.length > maxCoverBytes
    || !cover.subarray(0, 8).equals(pngMagic)) return false;
  const dimensions = pngDimensions(cover);
  return dimensions?.[0] === 1080 && dimensions[1] === 1920;
}

export function readSealedTipSubjectCover(cover, receiptBytes) {
  if (!validCoverPng(cover) || !Buffer.isBuffer(receiptBytes) || receiptBytes.length > 1400) return null;
  const header = receiptBytes.toString('ascii');
  if (!Buffer.from(header, 'ascii').equals(receiptBytes) || /[^\x20-\x7E]/u.test(header)) return null;
  try {
    const receipt = JSON.parse(header);
    if (!receipt || typeof receipt !== 'object' || Object.keys(receipt).length !== receiptDigests.length + 7
      || JSON.stringify(receipt) !== header || receipt.contract !== coverContract || receipt.mime !== 'image/png'
      || receipt.width !== 1080 || receipt.height !== 1920 || receipt.cover_bytes !== cover.length
      || typeof receipt.job_id !== 'string' || !uuid.test(receipt.job_id)
      || typeof receipt.post_id !== 'string' || !uuid.test(receipt.post_id)
      || !receiptDigests.every(key => typeof receipt[key] === 'string' && sha.test(receipt[key]))
      || receipt.cover_sha256 !== hash(cover)) return null;
    return { receipt, header };
  } catch {
    return null;
  }
}

function jpegDimensions(bytes) {
  if (bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) return null;
  for (let i = 2; i + 4 <= bytes.length;) {
    if (bytes[i] !== 0xff) return null;
    while (i < bytes.length && bytes[i] === 0xff) i++;
    const marker = bytes[i++];
    if (marker === 0xda || marker === 0xd9 || i + 2 > bytes.length) return null;
    const length = bytes.readUInt16BE(i);
    if (length < 2 || i + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      return length >= 8 && bytes[i + 2] === 8 && [1, 3].includes(bytes[i + 7])
        ? [bytes.readUInt16BE(i + 5), bytes.readUInt16BE(i + 3)] : null;
    }
    i += length;
  }
  return null;
}

export function readTipSubjectVisual(bytes) {
  const png = bytes.subarray(0, 8).equals(pngMagic);
  const dimensions = png ? pngDimensions(bytes) : bytes[0] === 0xff && bytes[1] === 0xd8 ? jpegDimensions(bytes) : null;
  if (!dimensions || dimensions.some(n => n < 256 || n > 4096) || dimensions[0] * dimensions[1] > 12_000_000) {
    throw new Error('Expected a bounded still PNG or JPEG');
  }
  return { width: dimensions[0], height: dimensions[1], mime: png ? 'image/png' : 'image/jpeg' };
}

export async function readTipCoverFile(path, limit) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    const { size } = stat;
    if (!stat.isFile() || size < 1 || size > limit) throw new Error('Invalid cover input file');
    const bytes = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, null);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== size) throw new Error('Cover input file changed');
    return bytes.subarray(0, size);
  } finally {
    await file.close();
  }
}

export function verifyTipSubjectCoverSource(spec, manifestBytes, masterBytes, visualBytes) {
  validateTipSubjectCoverInput(spec);
  const titleSha256 = hash(spec.title);
  if (hash(manifestBytes) !== spec.render_manifest_sha256 || hash(masterBytes) !== spec.master_sha256
    || hash(visualBytes) !== spec.source_visual_sha256 || masterBytes.subarray(4, 8).toString('ascii') !== 'ftyp') {
    throw new Error('Subject cover source bytes differ from their pins');
  }
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  if (manifest?.contract !== 'tip-v11-fr-render-inputs-v1' || manifest.title_sha256 !== titleSha256
    || manifest.media_sha256 !== spec.master_sha256 || manifest.source_script_sha256 !== spec.source_script_sha256) {
    throw new Error('Subject cover title, script or master does not match the sealed render');
  }
  return { titleSha256, visual: readTipSubjectVisual(visualBytes) };
}

async function verifiedBrowser(browserExecutable, expectedSha) {
  if (!browserExecutable || !isAbsolute(browserExecutable) || typeof expectedSha !== 'string' || !sha.test(expectedSha)) {
    throw new Error('Pass an explicit offline Chromium executable and SHA-256 pin');
  }
  const path = await realpath(browserExecutable);
  await access(path, constants.X_OK);
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  const digest = createHash('sha256');
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > 512 * 1024 * 1024) throw new Error('Invalid pinned Chromium executable');
    for await (const chunk of file.createReadStream({ autoClose: false, start: 0, end: stat.size - 1 })) digest.update(chunk);
    if (digest.digest('hex') !== expectedSha) throw new Error('Chromium executable digest differs from its pin');
    return path;
  } finally {
    await file.close();
  }
}

async function paintInChromium(browserExecutable, assets) {
  const { openBrowser } = await import('@remotion/renderer');
  const directory = await mkdtemp(join(tmpdir(), 'jamm-cover-'));
  const documentPath = join(directory, 'cover.html');
  let browser;
  let timer;
  try {
    // A private local file establishes a secure context for WebCrypto. It
    // contains no job data and does not permit HTTP, dynamic scripts or embeds.
    await writeFile(documentPath, '<!doctype html><meta charset="utf-8">'
      + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; font-src data:; img-src data: blob:">',
    { flag: 'wx', mode: 0o600 });
    browser = await openBrowser('chrome', { browserExecutable, chromiumOptions: { gl: 'swangle' }, logLevel: 'error' });
    const page = await browser.newPage({ context: () => null, logLevel: 'error', indent: false, pageIndex: 0,
      onBrowserLog: null, onLog: () => {} });
    // Bytes are passed directly to the document, never served by an HTTP server.
    await page._client().send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
    await page.goto({ url: pathToFileURL(documentPath).href, timeout: 10_000 });
    return await Promise.race([page.evaluate(paintTipSubjectCover, assets), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Offline subject cover painting timed out')), 20_000);
    })]);
  } finally {
    clearTimeout(timer);
    await browser?.close({ silent: true }).catch(() => undefined);
    await unlink(documentPath).catch(() => undefined);
    await rmdir(directory).catch(() => undefined);
  }
}

export async function inspectTipSubjectVisual({ visualBytes, browserExecutable, browserSha256 }) {
  if (!Buffer.isBuffer(visualBytes) || visualBytes.length > MAX_TIP_SUBJECT_VISUAL_BYTES) throw new Error('Invalid visual file size');
  const visual = readTipSubjectVisual(visualBytes);
  const browserPath = await verifiedBrowser(browserExecutable, browserSha256);
  const { pixelsSha256, width, height } = await paintInChromium(browserPath, {
    visual: { ...visual, bytes: visualBytes.toString('base64') }, inspectVisualOnly: true,
  });
  if (typeof pixelsSha256 !== 'string' || !sha.test(pixelsSha256)) throw new Error('Subject visual pixel identity unavailable');
  return { contract: 'tip-v11-subject-visual-v1', sourceVisualSha256: hash(visualBytes),
    sourceVisualPixelsSha256: pixelsSha256, bytes: visualBytes.length, mime: visual.mime, width, height };
}

export async function renderTipSubjectCover({ inputFile, visualFile, renderDirectory, browserExecutable, browserSha256 }) {
  const spec = JSON.parse((await readTipCoverFile(inputFile, 4096)).toString('utf8'));
  return renderTipSubjectCoverFromSpec({ spec, visualFile, renderDirectory, browserExecutable, browserSha256 });
}

export async function renderTipSubjectCoverFromSpec({ spec, visualFile, renderDirectory, browserExecutable, browserSha256 }) {
  validateTipSubjectCoverInput(spec);
  const stem = `tip-${spec.job_id}`;
  const [manifest, master, visualBytes, logo, font] = await Promise.all([
    readTipCoverFile(join(renderDirectory, `${stem}.manifest.json`), 64 * 1024),
    readTipCoverFile(join(renderDirectory, `${stem}.mp4`), 50 * 1024 * 1024),
    readTipCoverFile(visualFile, MAX_TIP_SUBJECT_VISUAL_BYTES),
    readTipCoverFile(new URL('../public/tip-v11/logo.png', import.meta.url), 2 * 1024 * 1024),
    readTipCoverFile(new URL('../public/tip-v11/fonts/Poppins-normal-800-latin.woff2', import.meta.url), 64 * 1024),
  ]);
  const binding = verifyTipSubjectCoverSource(spec, manifest, master, visualBytes);
  const subject = registeredTipPhoto(spec.title, spec.source_visual_sha256);
  const browserPath = await verifiedBrowser(browserExecutable, browserSha256);
  const { png, pixelsSha256 } = await paintInChromium(browserPath, {
    visual: { ...binding.visual, bytes: visualBytes.toString('base64') }, logo: logo.toString('base64'),
    font: font.toString('base64'), title: spec.title, subject,
  });
  if (typeof png !== 'string' || png.length > Math.ceil(maxCoverBytes / 3) * 4
    || typeof pixelsSha256 !== 'string' || !sha.test(pixelsSha256)
    || (spec.source_visual_pixels_sha256 !== undefined && pixelsSha256 !== spec.source_visual_pixels_sha256)) {
    throw new Error('Subject cover pixels do not match the approved visual');
  }
  const cover = Buffer.from(png, 'base64');
  if (!validCoverPng(cover)) throw new Error('Invalid subject cover output');
  const receipt = {
    contract: coverContract, job_id: spec.job_id, post_id: spec.post_id, title_sha256: binding.titleSha256,
    source_script_sha256: spec.source_script_sha256, master_sha256: spec.master_sha256,
    render_manifest_sha256: spec.render_manifest_sha256, source_visual_sha256: spec.source_visual_sha256,
    source_visual_pixels_sha256: pixelsSha256, cover_sha256: hash(cover), cover_bytes: cover.length,
    width: 1080, height: 1920, mime: 'image/png',
  };
  return { cover, receipt, receiptBytes: Buffer.from(JSON.stringify(receipt), 'utf8') };
}

async function main(args) {
  const [inputFile, visualFile, renderDirectory, outputDirectory, browserExecutable] = args;
  if (args.length !== 5) throw new Error('Usage: node scripts/render-tip-subject-cover.mjs <input.json> <visual> <render-dir> <new-out-dir> <absolute-chromium>');
  const { cover, receiptBytes } = await renderTipSubjectCover({ inputFile, visualFile, renderDirectory,
    browserExecutable, browserSha256: process.env.TIP_COVER_BROWSER_SHA256 });
  const output = resolve(outputDirectory);
  await mkdir(output, { mode: 0o700 });
  const imagePath = join(output, 'cover.png');
  const receiptPath = join(output, 'cover.json');
  try {
    await writeFile(imagePath, cover, { flag: 'wx', mode: 0o600 });
    await writeFile(receiptPath, receiptBytes, { flag: 'wx', mode: 0o600 });
  } catch (error) {
    await Promise.allSettled([unlink(imagePath), unlink(receiptPath)]);
    await rmdir(output).catch(() => undefined);
    throw error;
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { await main(process.argv.slice(2)); } catch (error) {
    console.error(`Subject cover unavailable: ${error.message}`);
    process.exitCode = 1;
  }
}
