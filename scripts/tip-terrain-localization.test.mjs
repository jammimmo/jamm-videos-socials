import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import editions from '../src/compositions/advice-terrain-wo.json' with {type:'json'};
import {openingFor, PhotoGraphics} from '../src/compositions/AdvicePhotoOpening.tsx';
import {wolofTerrainScenes} from '../src/compositions/TipV11Fr.tsx';
import {TipV11Outro} from '../src/compositions/TipV11Outro.tsx';
import {ServicesScene, ToolsScene} from '../src/compositions/TipV11Project.tsx';

const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
const local = ({titleWo, titleFr, segments}) => ({
  title: titleWo, sourceTitle: titleFr,
  segments: segments.map(({id, wo}, i) => ({id, text:wo, start:i, end:i+1})),
  sourceSegments: segments.map(({id, fr}) => ({id, text:fr})),
});

test('each Wolof introduction has its own gesture and uses the complete translated headline', () => {
  const gestures = new Set();
  for (const row of editions) {
    const cover = openingFor(row.titleFr, 'hook');
    const {shots} = wolofTerrainScenes(local(row));
    assert.equal(shots.size, 4);
    for (const shot of shots.values()) {
      assert.equal(shot.asset, cover.asset);
      assert.equal(shot.locale, 'wo');
    }
    for (const compact of [true, false]) {
      const frame = time => render(PhotoGraphics, {locale:'wo', title:row.titleWo, cover, time, compact});
      const first = frame(0);
      assert.ok(first.includes(row.titleWo));
      for (const text of [...cover.lines,cover.detail]) assert.ok(!first.includes('>'+text+'<'));
      const svg = text => text.match(/<svg.*?<\/svg>/su)[0];
      const gesture = svg(first).match(/data-motion="([^"]+)"/u)?.[1];
      assert.ok(gesture);
      gestures.add(gesture);
      assert.notEqual(svg(first),svg(frame(.7)));
      assert.equal(first,frame(0));
      assert.doesNotMatch(first,/NaN|undefined|Infinity/u);
    }
    assert.throws(() => render(PhotoGraphics, {locale:'wo', cover, time:0}), /Wolof/u);
    assert.throws(() => render(PhotoGraphics, {locale:'wo', title:row.titleFr, cover, time:0}), /Wolof/u);
  }
  assert.equal(gestures.size, 6);
});

test('inconsistent titles, text, scene ids or timing cannot silently fall back to French', () => {
  for (const change of [
    p => {p.title = p.sourceTitle;},
    p => {p.title = editions[1].titleWo;},
    p => {p.sourceTitle = editions[1].titleFr;},
    p => {p.segments[1].text = p.sourceSegments[1].text;},
    p => {p.sourceSegments[2].text = p.sourceSegments[1].text;},
    p => {p.sourceSegments.push(p.sourceSegments[2]);},
    p => {p.segments[1].id = 'unknown';},
    p => {p.segments.pop();},
    p => {p.segments[1].end = p.segments[1].start;},
    p => {p.segments[1].start = NaN;},
    p => {p.segments[1].end += .1;},
  ]) {
    const props = local(editions[0]);
    change(props);
    assert.throws(() => wolofTerrainScenes(props), /Wolof/u);
  }
});

test('compact tools have a single short message, while old French renders remain reproducible', () => {
  const timed = {t:1,start:0,end:3};
  const old = render(ToolsScene, timed);
  assert.match(old,/Frais d’acquisition/u);
  assert.equal(old, render(ToolsScene, {...timed,locale:'fr'}));
  for (const [locale,label] of [['fr','Nos outils'],['wo','Sunuy jumtukaay']]) {
    const props = {...timed,locale,outroVersion:'compact-v2'};
    const compact = render(ToolsScene,props);
    assert.ok(compact.includes(label));
    assert.doesNotMatch(compact,/Frais d’acquisition|Rentabilité|[Ss]imulation|[Ee]stimation|Xayma/u);
    assert.notEqual(compact,render(ToolsScene,{...props,t:.2}));
    if (locale === 'wo') assert.equal(compact,render(ToolsScene,{...timed,locale}));
  }
});

test('Wolof service, assistant, site, phone and social screens retain brand identifiers without French UI', () => {
  const locale = 'wo';
  const services = render(ServicesScene, {locale,t:2,start:0,end:4});
  assert.match(services,/Jënd.*Jaay.*Luye.*Saytu luye bi/su);
  assert.doesNotMatch(services,/Acheter|Vendre|Louer|Gestion locative/u);
  const segments = ['assistant','domain','contact','phone','socials','signature']
    .map((id,i) => ({id,start:i,end:i+1,text:id}));
  const screen = (time, assistantEnabled) => render(TipV11Outro, {locale,time,start:0,end:6,segments,assistantEnabled});
  const assistant = screen(.7,true);
  assert.match(assistant,/AM NGA LAAJ/u);
  assert.match(screen(2,false),/Jokkool ak/u);
  for (const frame of [assistant, screen(2,true),screen(4.7,false),screen(5.6,false)]) {
    assert.doesNotMatch(frame,/Contactez|Appels téléphoniques|appels \/ messages|Retrouvez|À bientôt|UNE QUESTION|Parler à/u);
    assert.match(frame,/jammimmo.*\.com.*Wool nu.*WhatsApp.*Toppal Jamm Immo.*@jamm.immo/su);
  }
  assert.match(screen(5.6,false),/Ba beneen yoon !.*Kër gu baax,.*xel mu dal !/su);
});
