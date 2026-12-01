// Serialized into an empty, offline Chromium page. All assets arrive as bytes.
export async function paintTipSubjectCover({ visual, logo, font, title, inspectVisualOnly = false }) {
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
  const navy = '#071731', amber = '#ffbc4f';
  const backdrop = ctx.createLinearGradient(0, 0, width, height);
  backdrop.addColorStop(0, '#12335e');
  backdrop.addColorStop(.47, navy);
  backdrop.addColorStop(1, '#102d50');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);

  const photoY = 875, photoHeight = 580;
  const scale = Math.max(width / photo.width, photoHeight / photo.height);
  const cropWidth = width / scale, cropHeight = photoHeight / scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, (photo.width - cropWidth) / 2, (photo.height - cropHeight) / 2,
    cropWidth, cropHeight, 0, photoY, width, photoHeight);
  photo.close();
  const shade = ctx.createLinearGradient(0, photoY, 0, photoY + photoHeight);
  shade.addColorStop(0, navy);
  shade.addColorStop(.32, 'rgba(7, 23, 49, 0)');
  shade.addColorStop(.77, 'rgba(7, 23, 49, 0)');
  shade.addColorStop(1, '#0d2443');
  ctx.fillStyle = shade;
  ctx.fillRect(0, photoY, width, photoHeight);

  ctx.drawImage(brand, left, 478, 194, 194 * brand.height / brand.width);
  brand.close();
  ctx.fillStyle = amber;
  ctx.fillRect(left, 602, 89, 9);
  ctx.textBaseline = 'top';
  ctx.font = '800 29px JammCover';
  ctx.fillText('CONSEIL IMMO', left + 113, 586);

  const words = title.toLocaleUpperCase('fr').replace(/ ([!?;:])/gu, '\u00a0$1').split(' ');
  for (const fontSize of [102, 92, 82, 72, 64]) {
    ctx.font = `800 ${fontSize}px JammCover`;
    const lines = [];
    for (const word of words) {
      const last = lines.at(-1);
      if (last && ctx.measureText(`${last} ${word}`).width <= maxText) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    if (lines.length > (fontSize <= 72 ? 3 : 2)) continue;
    ctx.textBaseline = 'alphabetic';
    const metrics = lines.map(line => ctx.measureText(line));
    const gap = Math.round(fontSize * .17);
    const textHeight = metrics.reduce((sum, box) => sum + box.actualBoundingBoxAscent + box.actualBoundingBoxDescent, 0)
      + gap * (lines.length - 1);
    if (textHeight > 205 || metrics.some(box => Math.max(box.width, box.actualBoundingBoxRight) > maxText)) continue;
    let top = 650;
    for (const [index, box] of metrics.entries()) {
      ctx.fillStyle = index === 0 ? amber : '#fff9ec';
      ctx.fillText(lines[index], left, top + box.actualBoundingBoxAscent);
      top += box.actualBoundingBoxAscent + box.actualBoundingBoxDescent + gap;
    }
    const png = canvas.toDataURL('image/png').slice('data:image/png;base64,'.length);
    const decoded = await decode(png, 'image/png');
    const correctSize = decoded.width === width && decoded.height === height;
    decoded.close();
    if (!correctSize) throw new Error('Painted subject cover did not decode at the expected size');
    return { png, pixelsSha256 };
  }
  throw new Error('Subject title does not fit the cover');
}
