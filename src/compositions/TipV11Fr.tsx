import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, Artifact, Audio, Img, staticFile, useCurrentFrame, useDelayRender, useVideoConfig} from 'remotion';
import {adviceArtDirection} from './advice-art-direction.mjs';
import {EditorialBackdrop, GeneralScene} from './TipEditorial';
export {GeneralScene} from './TipEditorial';
import {TipV11Outro} from './TipV11Outro';
import {ServicesScene, ToolsScene} from './TipV11Project';
import {WaterIllustration} from './TipV11Water';
import {captionSampleFrames, containsBounds, geometryArtifactDirectory, mergeBounds, pixelBounds, tipV11CaptionMask,
  tipV11Layout, type CaptionCue, type Bounds, type TipV11Destination} from './tip-v11-caption-geometry';

export type TipV11Segment = {id: string; start: number; end: number; text: string};
export type TipV11FrProps = {
  title: string;
  segments: TipV11Segment[];
  captions: CaptionCue[];
  captionGeometryRunId?: string;
  audio: string;
  durationInFrames: number;
  assistantEnabled: boolean;
  phoneGroups?: Array<{start: number; end: number}>;
  visualTopic?: 'water' | 'general';
  destination?: TipV11Destination;
};

const cream = '#FFF1DC';
const light = '#FFB46B';
const navy = '#072451';
const orange = '#FD7E00';
const captionHeight = 146;
const weights = [600, 700, 800];
const progress = (value: number) => Math.min(1, Math.max(0, value));
const fontCss = () => weights.map(weight =>
  `@font-face{font-family:Poppins;src:url('${staticFile(`tip-v11/fonts/Poppins-normal-${weight}-latin.woff2`)}') format('woff2');font-weight:${weight};font-style:normal;font-display:block}`,
).join('\n');

const framePath = 'M540 24H1056V1896H24V24H540';
const facebookFramePath = 'M540 234H963Q989 234 989 260V790Q989 810 974 823L912 877Q900 888 900 906V1467Q900 1494 873 1494H101Q75 1494 75 1468V260Q75 234 101 234Z';

function ProgressFrame({value, destination}: {value: number; destination?: TipV11Destination}) {
  const path = destination === 'facebook' ? facebookFramePath : framePath;
  return (
    <svg width="1080" height="1920" style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
      <path d={path} fill="none" stroke="#6789C7" strokeWidth="2" opacity=".36" />
      <path d={path} pathLength="1" fill="none" stroke={orange} strokeWidth="6"
        strokeDasharray={`${value} 1`} strokeLinecap="round" />
    </svg>
  );
}

function Header({signature, paper}: {signature: boolean; paper: boolean}) {
  return (
    <div data-fit-region="header" style={{position: 'absolute', left: 64, right: 120, top: 160,
      display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
      <Img src={staticFile('tip-v11/logo.png')} style={{width: 225, height: 98, objectFit: 'contain'}} />
      {!signature && <div style={{fontSize: 34, fontWeight: 600, letterSpacing: -.5, textAlign: 'right', lineHeight: 1.3, color:paper ? '#0532aa' : cream,
        textShadow:paper ? undefined : '0 2px 8px #08152a'}}>
        Kër gu baax,<br/><span style={{color: paper ? '#ab4100' : light}}>xel mu dal !</span>
      </div>}
    </div>
  );
}

export function fitTipV11Caption(measure: (size: number) => number): boolean {
  for (let size = 49; size >= 30; size--) {
    if (measure(size) <= captionHeight) return true;
  }
  return false;
}

function TipCaption({text, fontsReady, sample, viewport, top, safeBounds, mask}: {
  text: string; fontsReady: boolean; sample?: {frame: number; cue: number; run: string};
  viewport: React.RefObject<HTMLDivElement>;
  top: number;
  safeBounds?: Bounds;
  mask: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [measurement, setMeasurement] = useState<{
    frame: number; cue: number; run: string; mask: string; card: Bounds; text: Bounds;
  }>();
  const sampleFrame = sample?.frame;
  const sampleCue = sample?.cue;
  const sampleRun = sample?.run;
  const {cancelRender} = useDelayRender();
  useLayoutEffect(() => {
    if (!fontsReady || !ref.current) return;
    const element = ref.current;
    // Character count misses wide words placed on a line of their own.
    // Measure the actual Poppins layout before capturing the frame.
    const fits = fitTipV11Caption(size => {
      element.style.fontSize = `${size}px`;
      return element.offsetHeight;
    });
    if (!fits) {
      cancelRender(new Error('Le sous-titre V11 ne tient pas dans la zone lisible.'));
      return;
    }
    const canvas = viewport.current?.getBoundingClientRect();
    const sampleRequested = sampleFrame !== undefined && sampleCue !== undefined && !!sampleRun;
    if (!canvas || (!sampleRequested && !safeBounds)) return;
    const card = pixelBounds(element.getBoundingClientRect(), canvas);
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = Array.from(range.getClientRects()).filter(line => line.width > 0 && line.height > 0)
      .map(line => pixelBounds(line, canvas));
    const validLines = lines.filter((line): line is Bounds => line !== null);
    if (!card || !validLines.length || validLines.length !== lines.length) {
      if (safeBounds) cancelRender(new Error('Cannot measure the destination caption'));
      return;
    }
    const textBounds = validLines.reduce(mergeBounds);
    if (safeBounds && (!containsBounds(safeBounds, card) || !containsBounds(card, textBounds))) {
      cancelRender(new Error('Subtitle exceeds its destination layout'));
      return;
    }
    if (sampleFrame !== undefined && sampleCue !== undefined && sampleRun) {
      setMeasurement({frame: sampleFrame, cue: sampleCue, run: sampleRun, mask,
        card, text: textBounds});
    }
  }, [cancelRender, fontsReady, text, sampleFrame, sampleCue, sampleRun, viewport, safeBounds, mask]);
  return (
    <div style={{position: 'absolute', left: 64, right: 120, top, display: 'flex', justifyContent: 'flex-start'}}>
      <div ref={ref} data-fit-region="caption" style={{
        fontSize: 49, lineHeight: 1.2, fontWeight: 700, whiteSpace: 'pre-line', background: navy,
        padding: '13px 20px', borderRadius: 15, borderLeft: `5px solid ${orange}`, maxWidth: '100%',
        overflowWrap: 'anywhere',
      }}>{text.replace(/ ([!?:;])/gu, '\u00a0$1')}</div>
      {sample && measurement?.frame === sample.frame && measurement.cue === sample.cue && measurement.run === sample.run
        && <Artifact filename={`${geometryArtifactDirectory(sample.run)}/frame-${sample.frame}.json`}
          content={JSON.stringify(measurement)} />}
    </div>
  );
}

export const TipV11Fr: React.FC<TipV11FrProps> = ({
  title, segments, captions, audio, assistantEnabled, phoneGroups, visualTopic, captionGeometryRunId, destination,
}) => {
  const layout = tipV11Layout(destination);
  const captionMask = React.useMemo(() => tipV11CaptionMask(destination), [destination]);
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const viewport = useRef<HTMLDivElement>(null);
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const [fontHandle] = useState(() => delayRender('Load the V11 Poppins fonts'));
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    Promise.all(weights.map(weight => document.fonts.load(`${weight} 48px Poppins`))).then(
      fonts => {
        if (fonts.some(result => !result.length)) {
          cancelRender(new Error('The V11 Poppins fonts did not load'));
          return;
        }
        setFontsReady(true);
      },
      error => cancelRender(error),
    );
  }, [cancelRender]);
  useLayoutEffect(() => {
    if (fontsReady) continueRender(fontHandle);
  }, [continueRender, fontHandle, fontsReady]);

  const time = frame / fps;
  const active = segments.reduce<TipV11Segment | undefined>(
    (previous, segment) => segment.start <= time ? segment : previous, segments[0],
  );
  const captionIndex = captions.findIndex(cue => time >= cue.start && time < cue.end);
  const caption = captions[captionIndex];
  const geometrySample = captionGeometryRunId && caption && captionSampleFrames(caption, durationInFrames).includes(frame)
    ? {frame, cue: captionIndex, run: captionGeometryRunId} : undefined;
  const outro = segments.find(segment => segment.id === (assistantEnabled ? 'assistant' : 'domain'))
    ?? segments.find(segment => segment.id === 'domain');
  const signature = segments.find(segment => segment.id === 'signature');
  const showSignature = Boolean(signature && time >= signature.start);
  let scene: React.ReactNode = null;
  let backdrop: React.ReactNode = null;
  if (outro && time >= outro.start) {
    scene = <TipV11Outro time={time} segments={segments} start={outro.start} end={durationInFrames / fps}
      assistantEnabled={assistantEnabled} phoneGroups={phoneGroups} compactSocials={destination !== undefined} />;
  } else if (active) {
    // Hold the current drawing across pauses between voice sections.
    const visualTime = Math.max(active.start, Math.min(time, active.end - .001));
    if (active.id === 'services') {
      scene = <ServicesScene t={visualTime} start={active.start} end={active.end} />;
    } else if (active.id === 'tools') {
      scene = <ToolsScene t={visualTime} start={active.start} end={active.end} />;
    } else {
      const sceneProgress = progress((visualTime - active.start) / Math.max(.1, active.end - active.start));
      const water = visualTopic === 'water' ? WaterIllustration({
        id: active.id, text: active.text, progress: sceneProgress,
        caption: caption?.text, captionElapsed: caption ? time - caption.start : undefined,
      }) : null;
      if (water) scene = water;
      else {
        backdrop = <EditorialBackdrop direction={adviceArtDirection(title)} segment={active} time={visualTime}/>;
        scene = <GeneralScene title={title} segment={active} time={visualTime} caption={caption?.text}/>;
      }
    }
  }

  return (
    <AbsoluteFill ref={viewport} style={{fontFamily: 'Poppins, sans-serif', color: cream, background: '#062B73', overflow: 'hidden'}}>
      <style>{fontCss() + '*{box-sizing:border-box}'}</style>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 65% 35%,#0B46B6 0%,#062B73 58%,#041D4C 100%)'}} />
      {backdrop}
      <AbsoluteFill style={{transform: `translate(${layout.left}px, ${layout.top}px) scale(${layout.scale})`,
        transformOrigin: 'top left'}}>
        <Header signature={showSignature} paper={Boolean(backdrop && active && ['greeting','hook'].includes(active.id)
          && adviceArtDirection(title).family === 'plan')} />
        {destination === 'facebook'
          ? <AbsoluteFill style={{transform: 'scale(.92)', transformOrigin: '64px 315px'}}>{scene}</AbsoluteFill>
          : scene}
        {caption && <TipCaption text={caption.text} fontsReady={fontsReady} sample={geometrySample} viewport={viewport}
          top={layout.captionTop} safeBounds={destination ? captionMask.bounds : undefined} mask={captionMask.id} />}
      </AbsoluteFill>
      <ProgressFrame value={progress(frame / Math.max(1, durationInFrames - 1))} destination={destination} />
      {audio && <Audio src={staticFile(audio)} />}
    </AbsoluteFill>
  );
};

export const tipV11StudioProps: TipV11FrProps = {
  title: 'Les bonnes questions avant une visite',
  durationInFrames: 120,
  audio: '',
  captions: [],
  segments: [{id: 'hook', start: 0, end: 4, text: 'Les bonnes questions avant une visite'}],
  assistantEnabled: false,
  visualTopic: 'general',
};
