import { link, lstat, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectTipSubjectVisual, MAX_TIP_SUBJECT_VISUAL_BYTES, readTipCoverFile } from './render-tip-subject-cover.mjs';

async function canonicalPath(path, kind) {
  const canonical = resolve(path);
  const metadata = await lstat(canonical);
  if (await realpath(canonical) !== canonical || (kind === 'file' ? !metadata.isFile() : !metadata.isDirectory())) {
    throw new Error('Expected a canonical source file or asset directory without symlinks');
  }
  return canonical;
}

async function stageExactVisual(directory, receipt, bytes) {
  const filename = join(directory, receipt.sourceVisualSha256);
  const scratch = await mkdtemp(join(directory, '.tip-visual-'));
  const temporary = join(scratch, 'visual');
  try {
    await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
    try {
      // A link publishes fully written bytes atomically and cannot replace an existing path.
      await link(temporary, filename);
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
    }
    const observed = await readTipCoverFile(filename, MAX_TIP_SUBJECT_VISUAL_BYTES);
    if (!observed.equals(bytes)) throw new Error('Content-addressed path already contains different bytes');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

export async function provisionTipSubjectVisual({ visualFile, assetDirectory, browserExecutable, browserSha256 }) {
  const source = await canonicalPath(visualFile, 'file');
  const directory = assetDirectory === undefined ? undefined : await canonicalPath(assetDirectory, 'directory');
  const visualBytes = await readTipCoverFile(source, MAX_TIP_SUBJECT_VISUAL_BYTES);
  const receipt = await inspectTipSubjectVisual({ visualBytes, browserExecutable, browserSha256 });
  if (directory !== undefined) await stageExactVisual(directory, receipt, visualBytes);
  return receipt;
}

async function main(args) {
  if (args.length !== 3) throw new Error('Usage: provision-tip-subject-visual.mjs <approved-image> <asset-directory|--inspect> <absolute-chromium>');
  const [visualFile, destination, browserExecutable] = args;
  const receipt = await provisionTipSubjectVisual({ visualFile, assetDirectory: destination === '--inspect' ? undefined : destination,
    browserExecutable, browserSha256: process.env.TIP_COVER_BROWSER_SHA256 });
  process.stdout.write(`${JSON.stringify(receipt)}\n`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { await main(process.argv.slice(2)); } catch (error) {
    // OS failures can contain private path names. Only emit our bounded label for them.
    console.error(error?.code ? `Subject visual unavailable (${error.code})` : `Subject visual unavailable: ${error.message}`);
    process.exitCode = 1;
  }
}
