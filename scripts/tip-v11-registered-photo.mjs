import photos from '../src/compositions/advice-terrain.json' with {type:'json'};

// This is an extra binding, never an authorization. The caller still needs
// the reviewed dispatch, source bytes, RGB hash, job, master and signed report.
export function registeredTipPhoto(title, sourceVisualSha256) {
  const key = title.normalize('NFC').replace(/\s+/gu, ' ').trim();
  const subject = photos.find(row => row.title === key);
  if (subject) {
    if (sourceVisualSha256 !== subject.sourceVisualSha256) throw new Error('Wrong photo for the reviewed subject');
    const {kind, lines, detail} = subject;
    return {sourceVisualSha256, kind, lines: [...lines], detail, ...(subject.marker && {marker:[...subject.marker]})};
  }
  if (photos.some(row => row.sourceVisualSha256 === sourceVisualSha256)) {
    throw new Error('Photo reserved for another reviewed subject');
  }
  return undefined;
}
