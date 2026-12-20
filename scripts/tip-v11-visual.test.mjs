import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { registeredTipPhoto } from './tip-v11-registered-photo.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { adviceSubjectBounds, classifyAdviceStory, fitTipV11Caption, GeneralScene, progressFramePath } from '../src/compositions/TipV11Fr.tsx';
import { CAPTION_GEOMETRY_MASK, captionSampleFrames, containsBounds, pixelBounds, tipV11CaptionMask, tipV11Layout, tipV11Playback } from '../src/compositions/tip-v11-caption-geometry.ts';
import { summarizeCaptionGeometry } from './tip-v11-caption-geometry.mjs';
import { renderTipV11Destinations } from './render-tip-v11-destinations.mjs';

test('V11 shows the full advice heading, including the end of a long sentence', () => {
  const text = 'Mandatez un agent immobilier local de confiance pour visiter les biens et évaluer leur état.';
  const scene = renderToStaticMarkup(React.createElement(GeneralScene, {
    title: 'Acheter à distance en toute sécurité',
    segment: { id: 'step1', start: 0, end: 4, text },
    time: 2,
  }));
  assert.ok(scene.includes(text));
});

test('dedicated advice topics route to distinct graphics that move during a narrated step', () => {
  const cases = [
    ['Visite jour et nuit', 'day-night-visit', 'Lumière naturelle', 'visit-focus', 'stroke-dasharray'],
    ['Le logement est-il déjà raccordé ?', 'utility-connection', 'Relevé du compteur', 'meter-needle', 'transform'],
    ['Acheter à distance en toute sécurité', 'remote-purchase', 'Référence du bien', 'dossier-underline', 'stroke-dasharray'],
    ['Négocier le loyer', 'rent-negotiation', 'Comparez des biens similaires', 'rent-comparison', 'stroke-dasharray'],
  ];
  const segment = {id:'step1', start:1, end:7, text:'Vérifiez sur place les éléments annoncés.'};
  const attribute = (markup, marker, name) => markup.match(
    new RegExp(`<[^>]*data-subject-motion="${marker}"[^>]*${name}="([^"]+)"`, 'u'),
  )?.[1];
  for (const [title, story, caption, marker, name] of cases) {
    const sceneAt = time => renderToStaticMarkup(React.createElement(GeneralScene, {title, segment, time, caption}));
    const early = sceneAt(3);
    const late = sceneAt(5);
    assert.equal(classifyAdviceStory(title), story);
    assert.ok(early.includes(`data-advice-story="${story}"`) && early.includes(caption));
    assert.ok(attribute(early, marker, name) && attribute(late, marker, name));
    assert.notEqual(attribute(early, marker, name), attribute(late, marker, name));
  }
  assert.equal(classifyAdviceStory('Le compteur d’eau fonctionne-t-il ?'), 'utility-connection');
  assert.equal(classifyAdviceStory('Vérifier l’eau avant de signer'), undefined);
  assert.match(renderToStaticMarkup(React.createElement(GeneralScene, {
    title: 'Évaluer le budget', segment, time:3,
  })), /data-advice-story="guided-step"/u);
});

test('a general topic draws different narrated actions instead of holding a single illustration', () => {
  const title = 'Préparer la remise des clés';
  const actions = [
    ['Inspectez les lieux avant de demander les clés.', 'check', 'Point à vérifier'],
    ['Demandez au bailleur la date de remise.', 'ask', 'Question à poser'],
    ['Conservez un reçu de remise.', 'record', 'Trace à conserver'],
  ];
  const paths = new Set();
  for (const [index, [text, focus, label]] of actions.entries()) {
    const segment = {id:`step${index + 1}`, start:1, end:7, text};
    const sceneAt = time => renderToStaticMarkup(React.createElement(GeneralScene, {title, segment, time}));
    const early = sceneAt(2);
    const late = sceneAt(6);
    assert.ok(early.includes(`data-focus="${focus}"`) && early.includes(label));
    const stroke = markup => markup.match(/data-subject-motion="guided-action" d="([^"]+)"[^>]*stroke-dasharray="([^"]+)"/u);
    assert.ok(stroke(early)?.[1] && stroke(late)?.[1]);
    assert.notEqual(stroke(early)[2], stroke(late)[2]);
    paths.add(stroke(late)[1]);
  }
  assert.equal(paths.size, actions.length);
});

test('rent comparison uses two unpriced sides and follows the agreement cue', () => {
  const scene = renderToStaticMarkup(React.createElement(GeneralScene, {
    title: 'Négocier le loyer', segment:{id:'step3', start:1, end:7, text:'Confirmez l’accord par écrit.'}, time:4,
  }));
  assert.match(scene, /data-focus="agreement"/u);
  assert.match(scene, /Loyer annoncé/u);
  assert.match(scene, /Proposition/u);
  assert.doesNotMatch(scene, /\bFCFA\b|\bpercent\b/u);
});

test('the priority graphic follows the narrated instruction and fits above captions', () => {
  const segment = {id:'step2', start:1, end:7, text:'Contrôlez l’eau, l’électricité et les pièces justificatives.'};
  const scene = renderToStaticMarkup(React.createElement(GeneralScene, {
    title:'Le logement est-il déjà raccordé ?', segment, time:3, caption:"Vérifiez l’électricité.",
  }));
  assert.match(scene, /data-focus="electricity"/u);
  assert.match(scene, /Alimentation électrique/u);
  assert.doesNotMatch(scene, /Justificatif de raccordement/u);
  for (const destination of ['tiktok', 'instagram', 'facebook']) {
    const {left, top, scale, captionTop, safeBounds} = tipV11Layout(destination);
    const {sceneOffset} = tipV11Playback(destination);
    const [x1, y1, x2, y2] = adviceSubjectBounds;
    assert.ok(containsBounds(safeBounds, [
      Math.floor(left + x1 * scale), Math.floor(top + (y1 + sceneOffset) * scale),
      Math.ceil(left + x2 * scale), Math.ceil(top + (y2 + sceneOffset) * scale),
    ]));
    assert.ok(y2 + sceneOffset < captionTop);
  }
});

test('V11 keeps regular captions at full size and sizes wide words to their measured box', () => {
  const regular = [];
  assert.equal(fitTipV11Caption(size => { regular.push(size); return 144; }), true);
  assert.deepEqual(regular, [49]);
  const wide = [];
  assert.equal(fitTipV11Caption(size => { wide.push(size); return size > 45 ? 202 : 134; }), true);
  assert.deepEqual(wide, [49, 48, 47, 46, 45]);
  assert.equal(fitTipV11Caption(() => 160), false);
});

test('destination layouts reserve space for overlays and reject unknown profiles', () => {
  const layouts = ['tiktok', 'instagram', 'facebook'].map(tipV11Layout);
  assert.equal(new Set(layouts.map(layout => layout.scale)).size, 3);
  assert.throws(() => tipV11Layout('linkedin'), /unknown/i);
  assert.throws(() => tipV11Layout('constructor'), /unknown/i);
  assert.deepEqual(tipV11Layout(), { left: 84, top: 135, scale: .8, captionTop: 1570 });

  for (const destination of ['tiktok', 'instagram', 'facebook']) {
    const {left, top, scale, captionTop, safeBounds} = tipV11Layout(destination);
    const {headerTop} = tipV11Playback(destination);
    for (const [x1, y1, x2, y2] of [[64, headerTop, 960, headerTop + 98], [64, captionTop, 960, captionTop + 146]]) {
      const bounds = [Math.floor(left + x1 * scale), Math.floor(top + y1 * scale),
        Math.ceil(left + x2 * scale), Math.ceil(top + y2 * scale)];
      assert.ok(containsBounds(safeBounds, bounds), `Out of layout: ${bounds}`);
    }
  }
  assert.ok(layouts[0].safeBounds[2] < layouts[1].safeBounds[2]);
  assert.ok(layouts[0].safeBounds[3] < layouts[1].safeBounds[3]);
});

test('the shared master and both Meta feeds preserve the full stroke, header, artwork and caption in a centered 4:5 crop', () => {
  const feed = [24, 285 + 24, 1080 - 24, 1635 - 24];
  for (const [destination, originalScale, captionMask] of [
    [undefined, .8, [120, 1360, 872, 1511]],
    ['instagram', .84, [130, 1391, 910, 1520]],
    ['facebook', .81, [135, 1389, 885, 1520]],
  ]) {
    const {left, top, scale, captionTop} = tipV11Layout(destination);
    const {bounds, headerTop, sceneOffset, waterScale} = tipV11Playback(destination);
    const [l, t, r, b] = bounds;
    assert.equal(scale, originalScale);
    assert.deepEqual(tipV11CaptionMask(destination).bounds, captionMask);
    // Include the 6px orange stroke and the 987px right-hand curve.
    assert.ok(containsBounds(feed, [l - 33 - 3, t - 36 - 3, 987 + 3, b + 29 + 3]));
    assert.ok(containsBounds(bounds, [Math.floor(left + 64 * scale), Math.floor(top + headerTop * scale),
      Math.ceil(left + 960 * scale), Math.ceil(top + (headerTop + 98) * scale)]));
    assert.ok(containsBounds(feed, bounds));
    assert.ok(r + 29 < 987);
    assert.ok(headerTop + 98 + 12 <= 310 + sceneOffset);
    assert.ok(1425 + sceneOffset + 12 <= captionTop, 'tools clear the fixed caption card');
    assert.ok(315 + (1491 - 315) * waterScale + sceneOffset + 16 <= captionTop, 'water note clears the card');
    assert.ok(containsBounds(captionMask, [Math.floor(left + 64 * scale), Math.floor(top + captionTop * scale),
      Math.ceil(left + 960 * scale), Math.ceil(top + (captionTop + 146) * scale)]));
  }
  assert.deepEqual(tipV11Playback('tiktok'), {bounds: [110, 255, 830, 1420], headerTop: 160, sceneOffset: 0, waterScale: 1});
});

test('destination export rules reject duplicates and long Facebook clips before reading audio', async () => {
  const props = { durationInFrames: 90 * 30 + 1 };
  await assert.rejects(renderTipV11Destinations({ props, selectedDestinations: ['facebook'] }), /narration length/i);
  await assert.rejects(renderTipV11Destinations({ props, selectedDestinations: ['tiktok', 'tiktok'] }), /distinct/i);
});

const geometryRun = '44444444-4444-4444-8444-444444444444';
const geometryProps = {
  captionGeometryRunId: geometryRun,
  durationInFrames: 12,
  captions: [{ start: 0, end: .2, text: 'Premier exemple.' }, { start: .2, end: .4, text: 'Autre exemple.' }],
};

async function withCaptionArtifacts(callback) {
  const directory = await mkdtemp(join(tmpdir(), 'tip-v11-caption-geometry-test-'));
  try {
    const write = (frame, cue, overrides = {}) => writeFile(join(directory, `frame-${frame}.json`), JSON.stringify({
      frame, cue, run: geometryRun, mask: CAPTION_GEOMETRY_MASK, card: [135, 1391, 850, 1508],
      text: [149, 1397, 826, 1500], ...overrides,
    }));
    await Promise.all([write(0, 0), write(2, 0), write(5, 0), write(6, 1), write(8, 1), write(11, 1)]);
    return await callback(directory, write);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('caption geometry coverage follows actual half-open cue timing and rounds bounds outwards', () => {
  assert.deepEqual(captionSampleFrames(geometryProps.captions[0], 12), [0, 2, 5]);
  assert.deepEqual(captionSampleFrames(geometryProps.captions[1], 12), [6, 8, 11]);
  // Fixed frame/rate serialization can multiply back slightly above an integer.
  // An exact cue boundary still belongs only to the next caption.
  for (let frame = 3; frame < 3600; frame++) {
    const cue = { start: (frame - 2) / 30, end: frame / 30, text: 'A' };
    assert.deepEqual(captionSampleFrames(cue, 3600), [frame - 2, frame - 1]);
  }
  // A short cue can occupy one frame or none.
  assert.deepEqual(captionSampleFrames({ start: .032, end: .039, text: 'A' }, 12), [1]);
  assert.deepEqual(captionSampleFrames({ start: .034, end: .048, text: 'A' }, 12), []);
  assert.deepEqual(pixelBounds({ left: 68.6, top: 704.75, right: 300.14, bottom: 758.99 },
    { left: .5, top: 9, width: 540, height: 960 }), [136, 1391, 600, 1500]);
  assert.equal(pixelBounds({ left: 1, top: 1, right: 2, bottom: 2 }, { left: 0, top: 0, width: 0, height: 0 }), null);
});

test('caption geometry requires every cue sample from the exact render run and mask', async () => {
  await withCaptionArtifacts(async (directory, write) => {
    const result = await summarizeCaptionGeometry(geometryProps, directory);
    assert.equal(result.status, 'matched');
    assert.equal(result.scope, 'caption_card_and_text_bounds');
    assert.equal(result.duration_frames, 12);
    assert.equal((await summarizeCaptionGeometry({ ...geometryProps, durationInFrames: 13 }, directory)).status, 'inconclusive');
    assert.equal(result.mask, CAPTION_GEOMETRY_MASK);
    assert.deepEqual(result.cues.map(cue => cue.sample_frames), [[0, 2, 5], [6, 8, 11]]);
    assert.ok(!JSON.stringify(result).includes(geometryProps.captions[0].text));
    await write(8, 1, { run: '55555555-5555-4555-8555-555555555555' });
    assert.equal((await summarizeCaptionGeometry(geometryProps, directory)).status, 'inconclusive');
    await write(8, 1, { mask: 'another-mask' });
    assert.equal((await summarizeCaptionGeometry(geometryProps, directory)).status, 'inconclusive');
    await write(8, 0);
    assert.equal((await summarizeCaptionGeometry(geometryProps, directory)).status, 'inconclusive');
    await rm(join(directory, 'frame-8.json'));
    assert.equal((await summarizeCaptionGeometry(geometryProps, directory)).status, 'inconclusive');
  });
});

test('destination proof rejects visually fitting samples from another destination or the shared master', async () => {
  await withCaptionArtifacts(async (directory, write) => {
    const props = { ...geometryProps, destination: 'instagram' };
    const instagram = tipV11CaptionMask('instagram');
    const facebook = tipV11CaptionMask('facebook');
    const shared = await summarizeCaptionGeometry(props, directory);
    assert.equal(shared.status, 'inconclusive');
    assert.equal(shared.mask, instagram.id);
    await Promise.all([[0, 0], [2, 0], [5, 0], [6, 1], [8, 1], [11, 1]].map(([frame, cue]) =>
      write(frame, cue, { mask: instagram.id, card: [140, 1400, 850, 1500], text: [150, 1410, 840, 1490] })));
    const measured = await summarizeCaptionGeometry(props, directory);
    assert.equal(measured.status, 'matched');
    assert.deepEqual(measured.mask_bounds, instagram.bounds);
    assert.equal((await summarizeCaptionGeometry({ ...props, destination: 'facebook' }, directory)).status, 'inconclusive');
    await write(2, 0, { mask: facebook.id, card: [140, 1400, 850, 1500], text: [150, 1410, 840, 1490] });
    assert.equal((await summarizeCaptionGeometry(props, directory)).status, 'inconclusive');
  });
});

test('caption geometry checks each card and text region before aggregating bounds', async () => {
  await withCaptionArtifacts(async (directory, write) => {
    await write(5, 0, { card: [135, 1391, 850, 1514] });
    const outsideMask = await summarizeCaptionGeometry(geometryProps, directory);
    assert.equal(outsideMask.status, 'inconclusive');
    assert.deepEqual(outsideMask.cues[0].card_bounds, [135, 1391, 850, 1514]);
    await write(5, 0, { card: [150, 1391, 850, 1508], text: [148, 1397, 826, 1500] });
    const overflow = await summarizeCaptionGeometry(geometryProps, directory);
    assert.equal(overflow.cues[0].status, 'inconclusive');
    assert.equal(overflow.cues[1].status, 'matched');
    assert.deepEqual(overflow.cues[0].card_bounds, [135, 1391, 850, 1508]);
    assert.equal((await summarizeCaptionGeometry({ ...geometryProps, captions: [
      ...geometryProps.captions, { start: .25, end: .3, text: 'Overlapping cue' },
    ] }, directory)).status, 'inconclusive');
  });
});

test('catalogue illustrations animate their own geometry without relying on text or a camera move', () => {
  const cases = {
    parking: '3 vérifications pour un parking à Dakar',
    rain: 'Après la pluie, la rue est-elle libre ?',
    lighting: 'Comment est éclairée votre rue le soir ?',
    storefront: 'Boutique : comptez les passants 3 fois',
    route: 'Quel trajet vers l’école ou le centre ?',
    boundary: 'Où finit exactement votre terrain ?',
    construction: 'Pouvez-vous bâtir sur ce terrain ?',
    cooling: 'Que coûte la clim sur votre facture ?',
    washer: 'Où brancherez-vous le lave-linge ?',
    network: 'La fibre arrive-t-elle chez vous ?',
    blackout: 'Quand le courant coupe, que reste-t-il ?',
    leak: 'Une auréole au plafond : que vérifier ?',
    window: 'Vérifiez les fenêtres',
    furniture: 'Louer meublé ou s’équiper soi-même ?',
    inspection: '3 défauts à repérer avant de vendre',
    insurance: 'Que couvre votre assurance habitation ?',
    payment: 'À qui verser l’acompte d’achat ?',
    costs: 'Quels frais demander au notaire ?',
    identity: 'Comment vérifier l’identité d’un agent ?',
    contract: '3 clauses à lire avant de signer',
  };
  const samples = new Set();
  for (const [topic, title] of Object.entries(cases)) {
    assert.equal(classifyAdviceStory(title), topic);
    const sceneAt = time => renderToStaticMarkup(React.createElement(GeneralScene, {
      title, time, segment: {id: 'hook', start: 0, end: 5, text: title},
    })).match(/<g data-subject-motion="detail"[^>]*>(.*)<\/g><\/g><\/g><\/svg>/u)?.[1] ?? '';
    // Same scene progress at the opening uses a fixed camera. Only an
    // animated drawing can make the artwork change under this transform.
    const early = sceneAt(.7);
    assert.ok(early.length > 100, title);
    assert.doesNotMatch(early, /NaN|undefined|Infinity|<image|<foreignObject|https?:/);
    assert.notEqual(early, sceneAt(3.45), title);
    assert.equal(early, sceneAt(.7), title);
    samples.add(early);
  }
  assert.equal(samples.size, Object.keys(cases).length);
});

test('illustrated openings show the title and a matching moving subject on the first frame without borrowing a photo', () => {
  for (const [title,topic,mark] of [
    ['Qui est le propriétaire ?', 'identity','magnify'],
    ['Bien vérifier son agence', 'identity','magnify'],
    ['Les reçus à garder', 'costs','clause'],
    ['3 tests des robinets', 'tap','tap-test'],
    ['Relever les compteurs', 'utility-connection','meter-needle'],
    ['La caution avant la visite ?', 'payment','clause'],
    ['Visite de jour et de nuit', 'day-night-visit','visit-focus'],
  ]) {
    for (const id of ['greeting','hook']) {
      const frame = time => renderToStaticMarkup(React.createElement(GeneralScene, {
        title,segment:{id,start:0,end:4,text:id==='greeting'?'Salam alikoum !':title},time,
      }));
      const first=frame(0);
      assert.ok(first.includes(`data-illustrated-opening="${topic}"`),title);
      assert.ok(first.includes(`data-subject-motion="${mark}"`));
      assert.ok(first.includes(title.replace(/^\d+\s/u,'')));
      assert.doesNotMatch(first,/guided-step|<image|<img|NaN|Infinity|undefined/);
      assert.notEqual(first.split('<svg').at(-1),frame(1.1).split('<svg').at(-1),title);
    }
  }
});

test('the voiced action can cut from the main subject to its evidence and back', () => {
  const frame = (id, text) => renderToStaticMarkup(React.createElement(GeneralScene, {
    title: 'Que coûte la clim sur votre facture ?', segment:{id,start:0,end:4,text}, time:2,
  }));
  assert.match(frame('hook', 'Lisez la facture.'), /data-illustration="cooling"/);
  assert.match(frame('step1', 'Comparez vos factures.'), /data-illustration="costs"/);
  assert.match(frame('step2', 'Consultez le contrat.'), /data-illustration="contract"/);
  assert.match(frame('takeaway', 'Gardez la facture.'), /data-illustration="cooling"/);
  const quote = renderToStaticMarkup(React.createElement(GeneralScene, {
    title: 'Quels frais demander au notaire ?', segment: {id:'step1', start:0, end:4, text:'Demandez un devis détaillé au notaire.'}, time:2,
  }));
  assert.match(quote, /data-advice-story="costs"/);
  assert.match(quote, /data-illustration="contract"/);
  assert.equal(classifyAdviceStory('Caution : 3 erreurs à éviter'), 'payment');
  assert.equal(classifyAdviceStory('Loyer à Dakar : 3 arguments à préparer'), 'rent-negotiation');
});

test('each profile has a curved progress rail outside legible content', () => {
  const profiles = [undefined, 'tiktok', 'instagram', 'facebook'];
  const paths = new Set(profiles.map(progressFramePath));
  assert.equal(paths.size, profiles.length);
  for (const destination of profiles) {
    const [left, top, right, bottom] = tipV11Playback(destination).bounds;
    const path = progressFramePath(destination);
    assert.ok(path.startsWith(`M540 ${top-36}`));
    assert.ok(path.includes(`C987 787 ${right+29} 766 ${right+29} 862`));
    assert.ok(path.includes(`Q${left-33} ${bottom+29} `));
    assert.ok(left > 33 && top > 36 && right+29 < 987 && bottom+29 < 1920);
  }
});

test('the two published headlines open on distinct complete photographs and keep the narrated steps', async () => {
  const {openingFor, PhotoGraphics} = await import('../src/compositions/AdvicePhotoOpening.tsx');
  const clim = 'Clim trop chère ? 3 indices en visite';
  const vente = '3 défauts à repérer avant de vendre';
  const photos = [openingFor(clim, 'greeting'), openingFor(vente, 'hook')];
  assert.deepEqual(photos.map(p => p.asset), ['clim-dakar.jpg', 'poignee-vente.jpg']);
  assert.equal(openingFor(clim.replace(' ?', '\u202f?'), 'hook'), photos[0]);
  const digests = await Promise.all(photos.map(async p =>
    createHash('sha256').update(await readFile(new URL('../public/tip-v11/' + p.asset, import.meta.url))).digest('hex')));
  for (const [i, title] of [clim, vente].entries()) {
    const {kind, lines, detail} = photos[i];
    assert.deepEqual(registeredTipPhoto(title.replace(' ?', '\u202f?'), digests[i]),
      {sourceVisualSha256: digests[i], kind, lines, detail});
    assert.throws(() => registeredTipPhoto(title, digests[1-i]), /Wrong photo/);
    assert.throws(() => registeredTipPhoto(title.replace('3','5'), digests[i]), /reserved/);
    assert.throws(() => registeredTipPhoto('Autre sujet', digests[i]), /reserved/);
  }
  assert.equal(registeredTipPhoto('Autre sujet', 'a'.repeat(64)), undefined);
  for (const name of [clim,vente]) {
    assert.equal(openingFor(name,'step1'), undefined);
    assert.equal(openingFor(name,'domain'), undefined);
    assert.equal(openingFor(name.replace('3','5'),'hook'), undefined);
  }
  for (const cover of photos) {
    const frame = time => renderToStaticMarkup(React.createElement(PhotoGraphics, {cover, time}));
    const first = frame(0);
    for (const piece of [...cover.lines, cover.detail]) assert.ok(first.includes(piece));
    assert.notEqual(first, frame(.7));
  }
});

test('sale steps illustrate the actual handle, paint and window checks', () => {
  const title = '3 défauts à repérer avant de vendre';
  for (const [id, text, marker] of [['step1','Les poignées qui ont du jeu','handle'],
    ['step2','La peinture s’écaille','paint'],['step3','Refermez les fenêtres','window']]) {
    const frame = time => renderToStaticMarkup(React.createElement(GeneralScene, {
      title, time, segment:{start:0,end:5,id,text},
    }));
    assert.ok(frame(1).includes(`data-subject-motion="${marker}"`));
    assert.notEqual(frame(.5),frame(1.5));
  }
});

test('every field cover uses unique locked bytes and exactly the same artwork in motion', async () => {
  const photos = JSON.parse(await readFile(new URL('../src/compositions/advice-terrain.json',import.meta.url),'utf8'));
  const {openingFor, PhotoGraphics} = await import('../src/compositions/AdvicePhotoOpening.tsx');
  assert.ok(photos.length >= 8);
  for (const field of ['title','asset','sourceVisualSha256']) {
    assert.equal(new Set(photos.map(row => row[field])).size, photos.length);
  }
  for (const row of photos) {
    const {title,asset,sourceVisualSha256,lines,detail,kind,marker} = row;
    assert.match(asset,/^[a-z-]+\.(?:jpg|png)$/u);
    const bytes = await readFile(new URL('../public/tip-v11/' + asset, import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sourceVisualSha256);
    const cover = openingFor(title,'hook');
    assert.deepEqual(cover, row);
    assert.deepEqual(registeredTipPhoto(title, sourceVisualSha256), {sourceVisualSha256,kind,lines,detail,...(marker && {marker})});
    assert.throws(()=>registeredTipPhoto('Titre différent',sourceVisualSha256),/reserved/);
    for (const compact of [true,false]) {
      const frame = time => renderToStaticMarkup(React.createElement(PhotoGraphics,{cover,compact,time}));
      const first = frame(0);
      for (const piece of [...lines,detail]) assert.ok(first.includes(piece));
      assert.notEqual(first,frame(.7));
    }
  }
});

test('field scenes animate the narrated check itself without moving the camera, text or progress bar', async () => {
  const {terrainFor, TerrainMarks, terrainLabelBounds} = await import('../src/compositions/AdviceTerrain.tsx');
  const samples = [
    ['Clim trop chère ? 3 indices en visite','factures anonymisées','puissance du climatiseur','joints des fenêtres'],
    ['3 défauts à repérer avant de vendre','poignées de porte','peinture qui s’écaille','fenêtres'],
    ['Comment est éclairée votre rue le soir ?', 'lampadaires','chemin à pied','heures de retour'],
    ['Combien dure vraiment votre trajet ?', 'itinéraire','temps de trajet','comparez vos trajets'],
    ['Où finit exactement votre terrain ?', 'document cadastral','repérez les bornes','limites du terrain'],
    ['Une auréole au plafond : que vérifier ?', 'la tache','date des dégâts','travaux réalisés'],
    ['Préavis : quand annoncer votre départ ?', 'bail','délai','courrier de départ'],
    ['Louer meublé ou s’équiper soi-même ?', 'achat des meubles','loyer plus élevé chaque mois','comparer les coûts totaux'],
  ];
  for (const [title,...texts] of samples) {
    const details = new Set();
    for (const [index,text] of texts.entries()) {
      const segment = {id:'step'+(index+1),text,start:2,end:7};
      const shot = terrainFor(title,segment);
      assert.ok(shot,title+' '+text);
      assert.equal(shot.number,index+1);
      const [x,y,zoom] = shot.camera;
      assert.ok(x<=0 && x+zoom*1080>=1080 && y<=136 && y+zoom*1620>=1490);
      const frame = t => renderToStaticMarkup(React.createElement('svg',{},React.createElement(TerrainMarks,{shot,t,p:t/5})));
      const early = frame(.7), late=frame(3.4);
      assert.doesNotMatch(early,/NaN|undefined|Infinity|<image|<foreignObject|https?:/);
      assert.equal(early,frame(.7));
      assert.notEqual(early,late,title+' '+text);
      details.add(shot.field?.detail??shot.detail);
    }
    assert.equal(details.size,3,title);
    assert.equal(terrainFor(title,{id:'domain',text:''}),undefined);
    assert.equal(terrainFor(title+' bis',{id:'step1',text:texts[0]}),undefined);
  }
  assert.equal(terrainFor(samples[0][0],{id:'step1',text:'Un autre sujet'}), undefined);
  for (const destination of [undefined,'facebook','instagram','tiktok']) {
    const label = terrainLabelBounds(destination);
    assert.ok(containsBounds(tipV11Playback(destination).bounds,label));
    assert.ok(label[1]>=970 && label[3]+40<=tipV11CaptionMask(destination).bounds[1]);
  }
});

test('furnished rental illustrates the approved comparison without invented prices or estimated savings', async () => {
  const {openingFor} = await import('../src/compositions/AdvicePhotoOpening.tsx');
  const {terrainFor,TerrainMarks} = await import('../src/compositions/AdviceTerrain.tsx');
  const title = 'Louer meublé ou s’équiper soi-même ?';
  const cover = openingFor(title,'greeting');
  assert.deepEqual(cover.lines,['Meublé','ou vide ?']);
  assert.equal(cover.detail,'Quel budget prévoir ?');
  assert.equal(cover.asset,'meuble.png');
  assert.equal(openingFor('Louer vide ou acheter ?','hook'),undefined);
  assert.equal(terrainFor(title,{id:'step1',text:'Des fenêtres à vérifier'}),undefined);
  for (const [id,text,action] of [
    ['step1','investir dans l’achat de meubles et d’équipements','furnish'],
    ['step2','un loyer plus élevé chaque mois','monthly-rent'],
    ['step3','comparer les coûts totaux, en incluant les frais d’équipement et les loyers mensuels','total-expenses'],
    ['takeaway','en fonction de vos besoins et de votre budget','compare-options'],
  ]) {
    const shot = terrainFor(title,{id,text});
    assert.equal(shot.asset,cover.asset);
    const frame = t => renderToStaticMarkup(React.createElement(TerrainMarks,{shot,t,p:t/5}));
    assert.ok(frame(0).includes(`data-motion="${action}"`));
    assert.notEqual(frame(0),frame(1.2));
    assert.doesNotMatch(shot.label.join(' ') + frame(1.2),/FCFA|francs|économis|<text[^>]*>\d/u);
    if (id === 'step3') assert.match(frame(1.2),/>Mobilier<.*>Loyers</u);
  }
});
