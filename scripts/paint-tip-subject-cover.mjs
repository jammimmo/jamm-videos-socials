// Serialized into an empty, offline Chromium page. All assets arrive as bytes.
export async function paintTipSubjectCover({ visual, logo, font, title, subject, inspectVisualOnly = false }) {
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
  function encodeCover() {
    const png = canvas.toDataURL('image/png').slice('data:image/png;base64,'.length);
    return decode(png, 'image/png').then(decoded => {
      const correctSize = decoded.width === width && decoded.height === height;
      decoded.close();
      if (!correctSize) throw new Error('Painted subject cover did not decode at the expected size');
      return { png, pixelsSha256 };
    });
  }
  if (subject) {
    // Same photo coordinates and callout as the motion opening. Keep the
    // complete reading order inside y=285..1635 of the centered 4:5 feed.
    const cooling = subject.kind === 'clim';
    const orange = '#ffad4d', ivory = '#fff3df';
    ctx.fillStyle = '#051731';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, 0, cooling ? 8 : subject.kind === 'vente' ? 134 : 0, width, 1620);
    photo.close();
    const shade = ctx.createLinearGradient(0, 0, 0, height);
    for (const [at, color] of [[0,'#051731'],[.07,'#051731'],[.16,'#0517318f'],[.28,'#05173100'],
      [.405,'#04163100'],[.532,'#041631c7'],[.77,'#051731']]) shade.addColorStop(at,color);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(brand, 141, 351, 190, 190 * brand.height / brand.width);
    brand.close();
    ctx.save();
    ctx.lineCap = 'round';
    if (cooling) {
      ctx.strokeStyle = '#c0edff';
      ctx.lineWidth = 7;
      ctx.setLineDash([26, 14]);
      for (let i = 0; i < 3; i++) {
        const x = 362 + 126 * i;
        ctx.beginPath();
        ctx.moveTo(x, 864);
        ctx.bezierCurveTo(x - 3, 910, x - 56, 936, x - 45, 986);
        ctx.stroke();
      }
    } else if (subject.kind === 'vente') {
      ctx.strokeStyle = orange;
      ctx.lineWidth = 4;
      ctx.setLineDash([40, 12]);
      ctx.beginPath();
      ctx.arc(224, 649, 96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(294, 724);
      ctx.lineTo(352, 791);
      ctx.lineTo(506, 791);
      ctx.stroke();
      ctx.fillStyle = orange;
      ctx.beginPath();
      ctx.arc(506, 791, 7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = orange;
      ctx.lineWidth = 6;
      ctx.setLineDash([54,16]);
      const [cx,cy,r] = subject.marker;
      ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.stroke();
      ctx.setLineDash([]);
      const x=cx-r*.78, y=cy+r*.68;
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x-74,y+58); ctx.lineTo(180,y+58); ctx.stroke();
      ctx.fillStyle = orange;
      ctx.beginPath(); ctx.arc(180,y+58,11,0,Math.PI*2); ctx.fill();
    }
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
    const base = subject.kind === 'vente' ? 1032 : 1105;
    ctx.font = cooling || subject.kind === 'vente' ? '800 122px JammCover' : '800 99px JammCover';
    ctx.letterSpacing = '-4.5px';
    ctx.shadowColor = '#000a1c60'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 3;
    subject.lines.forEach((line,i) => {
      ctx.fillStyle = cooling === (i === 0) ? ivory : orange;
      ctx.fillText(line, 148, base + 124 * i, 727);
    });
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#ff8417'; ctx.fillRect(150, base + 189, 75, 8);
    ctx.font = '800 50px JammCover';
    ctx.letterSpacing = '-1px';
    ctx.fillStyle = ivory;
    ctx.fillText(subject.detail, 245, base + 210, 626);
    return encodeCover();
  }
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
  let top = 650;
  for (const [index, box] of layout.metrics.entries()) {
    ctx.fillStyle = index === 0 ? amber : '#fff9ec';
    ctx.fillText(layout.lines[index], left, top + box.actualBoundingBoxAscent);
    top += box.actualBoundingBoxAscent + box.actualBoundingBoxDescent + layout.gap;
  }
  return encodeCover();
}
