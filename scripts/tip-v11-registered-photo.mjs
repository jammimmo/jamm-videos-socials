// Keep the signed video renderer independent of the optional poster. The
// dispatch tests compare each entry with the actual Remotion opening.
const photos = new Map([
  ['Clim trop chère ? 3 indices en visite', {
    sourceVisualSha256: '4f9538ca25d60257e1391fdc31cd9577526784aab4e3f62790221f821327708f',
    kind: 'clim', lines: ['Clim trop', 'chère ?'], detail: '3 indices en visite',
  }],
  ['3 défauts à repérer avant de vendre', {
    sourceVisualSha256: 'deb08dbf76e48b31a825ea2e5817a93a4c5abab21ad306999d03e3b1e7f0b1ef',
    kind: 'vente', lines: ['3 défauts', 'à repérer'], detail: 'Avant de vendre',
  }],
]);

// This is an extra binding, never an authorization. The caller still needs
// the reviewed dispatch, source bytes, RGB hash, job, master and signed report.
export function registeredTipPhoto(title, sourceVisualSha256) {
  const subject = photos.get(title.normalize('NFC').replace(/\s+/gu, ' ').trim());
  if (subject) {
    if (sourceVisualSha256 !== subject.sourceVisualSha256) throw new Error('Wrong photo for the reviewed subject');
    return {...subject, lines: [...subject.lines]};
  }
  for (const photo of photos.values()) {
    if (photo.sourceVisualSha256 === sourceVisualSha256) throw new Error('Photo reserved for another reviewed subject');
  }
  return undefined;
}
