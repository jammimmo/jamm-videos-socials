export type CaptionCue = {start: number; end: number; text: string};
export type Bounds = [left: number, top: number, right: number, bottom: number];

export const CAPTION_GEOMETRY_CONTRACT = 'tip-v11-caption-geometry-v1';
// Conservative inset from the one observed short-feed overlay at y=1515.
// This template mask does not describe every provider or UI state.
export const CAPTION_GEOMETRY_MASK = 'tip-v11-observed-short-feed-20261114-v1';
export const MASK_BOUNDS: Bounds = [120, 1360, 872, 1511];
export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const FRAME_RATE = 30;
export const MAX_CAPTION_CUES = 100;
const RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export type TipV11Destination = 'tiktok' | 'instagram' | 'facebook';
type TipV11Layout = {
  left: number;
  top: number;
  scale: number;
  captionTop: number;
  safeBounds?: Bounds;
};

const sharedLayout: TipV11Layout = {left: 84, top: 135, scale: .8, captionTop: 1570};

// The raster stays 1080×1920. These are composition margins, not provider
// upload limits. TikTok includes extra clearance from the observed iPhone
// right rail and description. The two Reels layouts require in-app QA.
const destinationLayouts: Record<TipV11Destination, TipV11Layout> = {
  tiktok: {left: 68, top: 138, scale: .77, captionTop: 1500, safeBounds: [110, 255, 830, 1420]},
  instagram: {left: 84, top: 140, scale: .84, captionTop: 1490, safeBounds: [130, 350, 910, 1520]},
  facebook: {left: 93, top: 150, scale: .81, captionTop: 1530, safeBounds: [135, 352, 885, 1520]},
};

export function tipV11Layout(destination?: TipV11Destination): TipV11Layout {
  if (destination === undefined) return sharedLayout;
  if (destination === 'tiktok' || destination === 'instagram' || destination === 'facebook') {
    return destinationLayouts[destination];
  }
  throw new Error('Unknown V11 video destination');
}

// The shared master can also play inside the centered 1080×1350 feed window
// (y=285…1635). Move the header and scene, never the measured subtitle card.
// Only water diagrams have a separate note extending to y=1491 before scaling.
export function tipV11Playback(destination?: TipV11Destination) {
  const bounds: Bounds = tipV11Layout(destination).safeBounds ?? [120, 350, 872, 1511];
  if (destination === 'tiktok') return {bounds, headerTop: 160, sceneOffset: 0, waterScale: 1};
  if (!destination) return {bounds, headerTop: 270, sceneOffset: 70, waterScale: .98};
  return {bounds, headerTop: 250, sceneOffset: 50, waterScale: destination === 'instagram' ? .92 : .96};
}

export function tipV11CaptionMask(destination?: TipV11Destination): {id: string; bounds: Bounds} {
  if (destination === undefined) return {id: CAPTION_GEOMETRY_MASK, bounds: MASK_BOUNDS};
  const layout = tipV11Layout(destination);
  if (!layout.safeBounds) throw new Error('Missing V11 destination safe area');
  const top = Math.floor(layout.top + layout.captionTop * layout.scale);
  const [left, , right, bottom] = layout.safeBounds;
  return {id: `tip-v11-${destination}-caption-20261120-v1`, bounds: [left, top, right, bottom]};
}

export function geometryArtifactDirectory(runId: string): string {
  if (!RUN_ID.test(runId)) throw new Error('invalid caption geometry run');
  return `caption-geometry-${runId}`;
}

export function captionSampleFrames(cue: CaptionCue, durationInFrames: number): number[] {
  if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < 0 || cue.start >= cue.end
    || cue.end > durationInFrames / FRAME_RATE + .001) return [];
  // Use the same time comparison as the active caption lookup in the browser.
  let first = Math.floor(cue.start * FRAME_RATE);
  if (first / FRAME_RATE < cue.start) first++;
  let last = Math.min(durationInFrames - 1, Math.ceil(cue.end * FRAME_RATE));
  while (last / FRAME_RATE >= cue.end) last--;
  if (first > last) return [];
  return [...new Set([first, Math.floor((first + last) / 2), last])];
}

export function pixelBounds(rect: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>,
  viewport: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>): Bounds | null {
  if (![viewport.left, viewport.top, viewport.width, viewport.height,
    rect.left, rect.top, rect.right, rect.bottom].every(Number.isFinite)
    || viewport.width <= 0 || viewport.height <= 0 || rect.right <= rect.left || rect.bottom <= rect.top) return null;
  return [
    Math.floor((rect.left - viewport.left) * VIDEO_WIDTH / viewport.width),
    Math.floor((rect.top - viewport.top) * VIDEO_HEIGHT / viewport.height),
    Math.ceil((rect.right - viewport.left) * VIDEO_WIDTH / viewport.width),
    Math.ceil((rect.bottom - viewport.top) * VIDEO_HEIGHT / viewport.height),
  ];
}

export function mergeBounds(left: Bounds, right: Bounds): Bounds {
  return [Math.min(left[0], right[0]), Math.min(left[1], right[1]), Math.max(left[2], right[2]), Math.max(left[3], right[3])];
}

export function containsBounds(outer: Bounds, inner: Bounds): boolean {
  return outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
}
