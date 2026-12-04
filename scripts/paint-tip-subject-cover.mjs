// Serialized into an empty, offline Chromium page. All assets arrive as bytes.
export async function paintTipSubjectCover({ visual, logo, font, title, family, inspectVisualOnly = false }) {
  const decode = (base64, type) => createImageBitmap(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type }), {
    imageOrientation: 'from-image', colorSpaceConversion: 'default', premultiplyAlpha: 'none',
  });
  const photo = await decode(visual.bytes, visual.mime);
  if (!((photo.width === visual.width && photo.height === visual.height)
    || (photo.width === visual.height && photo.height === visual.width))) throw new Error('Invalid oriented visual dimensions');

  function surface(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true });
    if (!ctx || ctx.getContextAttributes().colorSpace !== 'srgb') throw new Error('sRGB drawing surface unavailable');
    return [canvas, ctx];
  }

  const [pixelCanvas, pixelCtx] = surface(photo.width, photo.height);
  pixelCtx.drawImage(photo, 0, 0);
  const { data: rgba } = pixelCtx.getImageData(0, 0, photo.width, photo.height, { colorSpace: 'srgb' });
  const normal = new Uint8Array(8 + photo.width * photo.height * 3);
  const dimensions = new DataView(normal.buffer);
  dimensions.setUint32(0, photo.width, false);
  dimensions.setUint32(4, photo.height, false);
  for (let i = 0, offset = 8; i < rgba.length; i += 4, offset += 3) {
    if (rgba[i + 3] !== 255) throw new Error('Subject visual must be opaque');
    normal[offset] = rgba[i];
    normal[offset + 1] = rgba[i + 1];
    normal[offset + 2] = rgba[i + 2];
  }
  const pixelIdentity = await crypto.subtle.digest('SHA-256', normal);
  const pixelsSha256 = Array.from(new Uint8Array(pixelIdentity), n => n.toString(16).padStart(2, '0')).join('');
  pixelCanvas.width = pixelCanvas.height = 1;
  if (inspectVisualOnly) {
    const identity = { pixelsSha256, width: photo.width, height: photo.height };
    photo.close();
    return identity;
  }

  const brand = await decode(logo, 'image/png');
  const face = await new FontFace('JammCover', `url(data:font/woff2;base64,${font})`, { weight: '800' }).load();
  document.fonts.add(face);
  const width = 1080, height = 1920, left = 122, maxText = 836;
  const [canvas, ctx] = surface(width, height);
  const ink = '#103578', amber = '#ffab45', paper = '#fff1db';
  const backdrop = ctx.createLinearGradient(0, 0, width, height);
  backdrop.addColorStop(0, '#326ed0');
  backdrop.addColorStop(.45, '#1755bc');
  backdrop.addColorStop(1, '#123981');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);

  const terrain = family === 'terrain', plan = family === 'plan';
  const photoY = terrain ? 370 : plan ? 800 : 720;
  const photoHeight = height - photoY;
  const scale = Math.max(width / photo.width, photoHeight / photo.height);
  const cropWidth = width / scale, cropHeight = photoHeight / scale;
  if (plan) {
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.moveTo(0, 515); ctx.lineTo(width, 408); ctx.lineTo(width, height); ctx.lineTo(0, height);
    ctx.closePath(); ctx.fill();
  }
  ctx.save();
  if (plan) {
    ctx.beginPath();
    ctx.moveTo(0, photoY + 142); ctx.lineTo(width, photoY); ctx.lineTo(width, height); ctx.lineTo(0, height);
    ctx.closePath(); ctx.clip();
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, (photo.width - cropWidth) / 2, (photo.height - cropHeight) / 2,
    cropWidth, cropHeight, 0, photoY, width, photoHeight);
  photo.close();
  ctx.restore();
  if (!plan) {
    const shade = ctx.createLinearGradient(0, photoY, 0, height);
    shade.addColorStop(0, '#245fbe');
    shade.addColorStop(terrain ? .13 : .23, 'rgba(24,78,160,0)');
    if (terrain) {
      shade.addColorStop(.28, 'rgba(24,78,160,0)');
      shade.addColorStop(.51, '#194b9b');
      shade.addColorStop(1, '#153e85');
    } else shade.addColorStop(1, 'rgba(24,78,160,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, photoY, width, photoHeight);
  } else {
    ctx.strokeStyle = amber; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(560, photoY + 68); ctx.lineTo(width, photoY); ctx.stroke();
  }

  // The same central 4:5 crop must retain the mark, headline and subject on both Meta feeds.
  ctx.drawImage(brand, left, 304, 205, 205 * brand.height / brand.width);
  brand.close();
  const eyebrowTop = terrain ? 1100 : 545;
  ctx.fillStyle = plan ? '#ab4100' : amber;
  ctx.fillRect(left, eyebrowTop + 11, 65, 7);
  ctx.textBaseline = 'top';
  ctx.font = '800 32px JammCover';
  ctx.fillStyle = plan ? ink : paper;
  ctx.fillText(({terrain:'SUR LE TERRAIN', dossier:'LE DOSSIER', plan:'LE PLAN'})[family], left + 88, eyebrowTop);

  const words = title.toLocaleUpperCase('fr').replace(/ ([!?;:])/gu, '\u00a0$1').split(' ');
  const candidates = [[[words.join(' ')]], [], []];
  for (let first = 1; first < words.length; first++) {
    const line = words.slice(0, first).join(' ');
    candidates[1].push([line, words.slice(first).join(' ')]);
    for (let second = first + 1; second < words.length; second++) {
      candidates[2].push([line, words.slice(first, second).join(' '), words.slice(second).join(' ')]);
    }
  }
  const shortLine = /^(?:\p{L}{1,3}|\d+)(?:[\s:!?;]+)?$/u;
  const shortEnding = /(?:^| )(?:À|AU|AUX|DE|DES|DU|EN|ET|LA|LE|LES|OU|PAR|UN|UNE|\d+)$/u;
  ctx.textBaseline = 'alphabetic';

  function chooseTitleLayout() {
    let fallback;
    for (const group of candidates) {
      if (!group.length) continue;
      const lineCount = group[0].length;
      for (let fontSize = lineCount === 3 ? 72 : 102; fontSize >= 64; fontSize -= 2) {
        ctx.font = `800 ${fontSize}px JammCover`;
        const gap = Math.round(fontSize * .17);
        let best;
        for (const lines of group) {
          if (lines.some(line => line !== line.trim())) continue;
          const metrics = lines.map(line => ctx.measureText(line));
          const widths = metrics.map(box => Math.max(box.width, box.actualBoundingBoxRight));
          const textHeight = metrics.reduce((sum, box) => sum + box.actualBoundingBoxAscent + box.actualBoundingBoxDescent, 0)
            + gap * (lines.length - 1);
          if (textHeight > 205 || widths.some(lineWidth => lineWidth > maxText)) continue;
          const orphans = lines.length === 1 ? 0 : lines.filter(line => shortLine.test(line)).length
            + lines.slice(0, -1).filter(line => shortEnding.test(line)).length;
          const imbalance = Math.max(...widths) - Math.min(...widths);
          if (!best || orphans < best.orphans || (orphans === best.orphans && imbalance < best.imbalance)) {
            best = { lines, metrics, fontSize, gap, orphans, imbalance };
          }
        }
        if (best?.orphans === 0) return best;
        if (best && (!fallback || best.orphans < fallback.orphans)) fallback = best;
      }
    }
    if (!fallback) throw new Error('Subject title does not fit the cover');
    return fallback;
  }

  const layout = chooseTitleLayout();
  ctx.font = `800 ${layout.fontSize}px JammCover`;
  let top = eyebrowTop + 55;
  for (const [index, box] of layout.metrics.entries()) {
    ctx.fillStyle = plan ? (index === 0 ? '#aa4707' : ink) : (index === 0 ? amber : paper);
    ctx.fillText(layout.lines[index], left, top + box.actualBoundingBoxAscent);
    top += box.actualBoundingBoxAscent + box.actualBoundingBoxDescent + layout.gap;
  }
  const png = canvas.toDataURL('image/png').slice('data:image/png;base64,'.length);
  const decoded = await decode(png, 'image/png');
  const correctSize = decoded.width === width && decoded.height === height;
  decoded.close();
  if (!correctSize) throw new Error('Painted subject cover did not decode at the expected size');
  return { png, pixelsSha256 };
}
