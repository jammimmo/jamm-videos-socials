import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fitTipV11Caption, GeneralScene } from '../src/compositions/TipV11Fr.tsx';
import { CAPTION_GEOMETRY_MASK, captionSampleFrames, containsBounds, pixelBounds, tipV11CaptionMask, tipV11Layout } from '../src/compositions/tip-v11-caption-geometry.ts';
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

  for (const { left, top, scale, captionTop, safeBounds } of layouts) {
    for (const [x1, y1, x2, y2] of [[64, 160, 960, 258], [64, captionTop, 960, captionTop + 146]]) {
      const bounds = [Math.floor(left + x1 * scale), Math.floor(top + y1 * scale),
        Math.ceil(left + x2 * scale), Math.ceil(top + y2 * scale)];
      assert.ok(containsBounds(safeBounds, bounds), `Out of layout: ${bounds}`);
    }
  }
  assert.ok(layouts[0].safeBounds[2] < layouts[1].safeBounds[2]);
  assert.ok(layouts[0].safeBounds[3] < layouts[1].safeBounds[3]);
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

test('the approved title selects a distinct photographed subject or a native illustration', async () => {
  const {adviceArtDirection, editorialPhotos} = await import('../src/compositions/advice-art-direction.mjs');
  const cases = [
    ['3 détails à vérifier avant de louer','terrain','terrain'],
    ['Acheter à distance en toute sécurité','dossier','dossier'],
    ['Tester la fibre avant de louer','terrain',undefined],
    ['À Dakar, où garerez-vous la voiture ?', 'plan','parking'],
    ['Terrain déclassé : qui peut vendre ?', 'plan', 'terrain-declasse'],
    ['Chantier : 3 pièces avant de payer', 'dossier', 'chantier-tranche-a-distance'],
    ['Que couvre la commission d’agence ?', 'dossier', undefined],
    ['Combien dure vraiment votre trajet ?', 'plan', undefined],
  ];
  for (const [title, family, photo] of cases) {
    assert.equal(adviceArtDirection(title).family, family);
    assert.equal(adviceArtDirection(title).photo, photo);
  }
  assert.equal(new Set(editorialPhotos).size, editorialPhotos.length);
  assert.ok(editorialPhotos.length >= 3);
});

test('the set visit, desk and route advance with scene time and preserve separate evidence', async () => {
  const {GeneralScene, EditorialBackdrop} = await import('../src/compositions/TipEditorial.tsx');
  const {adviceArtDirection} = await import('../src/compositions/advice-art-direction.mjs');
  function findPhoto(element) {
    if (!React.isValidElement(element)) return undefined;
    return element.props.src ? element.props : React.Children.toArray(element.props.children).map(findPhoto).find(Boolean);
  }
  for (const [title, marker] of [['3 détails à vérifier avant de louer', 'SUR LE TERRAIN'],
    ['Acheter à distance en toute sécurité', 'LE DOSSIER'], ['Parking rare à Dakar', 'LE PLAN']]) {
    const segment = {id:'step1', start:1, end:5, text:'Identifiez le bien avant la visite.'};
    const direction = adviceArtDirection(title);
    const sceneAt = time => renderToStaticMarkup(React.createElement(GeneralScene, {title, segment, time}));
    const photoAt = time => findPhoto(EditorialBackdrop({direction, segment, time}));
    assert.ok(sceneAt(2).includes(marker) && sceneAt(2).includes(segment.text));
    if (['parking', 'terrain'].includes(direction.photo)) {
      const backdrop = EditorialBackdrop({direction, segment, time:2});
      const pictureLayer = React.Children.toArray(backdrop.props.children).find(child => findPhoto(child));
      const camera = React.Children.toArray(pictureLayer.props.children)[0];
      const [photo, overlay] = React.Children.toArray(camera.props.children);
      assert.ok(photo.props.src.endsWith(direction.photo + '.jpg'));
      assert.equal(overlay.props.viewBox, '0 0 1024 1536');
      const route = overlay.props.children;
      assert.ok(renderToStaticMarkup(route).includes(direction.photo === 'parking' ? 'cy="912"' : 'cy="494"'));
      assert.ok(camera.props.style.transform.includes('translate'));
    } else {
      assert.notEqual(sceneAt(1.1), sceneAt(2));
      assert.notEqual(photoAt(1.1).style.transform, photoAt(2).style.transform);
    }
    assert.ok(photoAt(2).src.endsWith(direction.photo + '.jpg'));
  }
});

test('the dossier highlights the identification requested in this cue before a later reference to payment', () => {
  const scene = renderToStaticMarkup(React.createElement(GeneralScene, {
    title:'Acheter à distance en toute sécurité', segment:{id:'step1',start:0,end:4,text:'Identifiez le bien avant de verser un acompte.'},
    time:2, caption:'Retrouvez la référence exacte sur le dossier transmis.',
  }));
  assert.ok(scene.includes('Référence du bien'));
  assert.ok(!scene.includes('Montant'));
});

test('the private cover and opening retain the reviewed three editorial backgrounds', async () => {
  const {EditorialBackdrop} = await import('../src/compositions/TipEditorial.tsx');
  const expected = [
    ['terrain', 'linear-gradient(146deg,transparent 0% 43%,#081a4150 43.3%,#081a41 69%)'],
    ['dossier', 'linear-gradient(180deg,#07183a 0%,#081a41 25%,transparent 65%)'],
    ['plan', 'none'],
  ];
  for (const [family, background] of expected) {
    const segment = {id:'hook',start:0,end:3,text:'Conseil'};
    const scene = EditorialBackdrop({direction:{family}, segment,time:1});
    assert.equal(scene.props.style.background, family === 'plan' ? '#fff0d5' : '#081a41');
    assert.ok(React.Children.toArray(scene.props.children).some(child => child.props.style?.background === background));
  }
});
