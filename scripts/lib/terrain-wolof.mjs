// Pure editorial adapter. It never sends requests or grants media approval.
// The French body is the scene selector. Only the Wolof track is spoken.
import { createHash } from 'node:crypto';
import registry from '../../src/compositions/advice-terrain-wo.json' with { type: 'json' };
import photos from '../../src/compositions/advice-terrain.json' with { type: 'json' };
import { TIP_V11_BODY_IDS, TIP_V11_SLOGAN } from '../tip-v11-contract.mjs';
import { TIP_V11_VOICE_SDK_VERSION } from '../voice-profile.mjs';

const sha = value => createHash('sha256').update(value, 'utf8').digest('hex');

// Pin the exact six title/body pairs and their editorial translations together.
// A rephrased brief or changed caption requires an explicit new revision.
const editions = {
  rue: '2581b5e153bb4032386e3e5cc746a479db7572770d398b249fe9f50acf3916df',
  trajet: 'c301c003e47bf891815a723282709f2cfe7630af4a806d18a3de987bb6994942',
  terrain: 'c46a5b2b6858d292ff8d044f07e23fd6df4c3c19c6885b81094e31172d684583',
  plafond: '252402118785b070ee27cbdbdbfbe55e8e8ae357eebfa0aaecdb13d96317d912',
  preavis: 'ae68e7a5b62711cd66ccc5310a085390ec7076ca212085ba19f54ed36262b7ac',
  meuble: 'ecec9f6dba3dac31d8305cae8798b10337aa17ecc4bec76050bbbb108886119b',
};

export const TERRAIN_WO_PROFILE = Object.freeze({
  locale: 'wo',
  model: 'gemini-3.1-flash-tts-preview',
  voice: 'Algenib',
  sdk: TIP_V11_VOICE_SDK_VERSION,
  // Same direction as the two December pilots. No forced 14/19-second pace.
  direction: 'Generate clear full-bandwidth Wolof speech with one consistent, adult male Algenib voice. You are a lively Senegalese real estate advisor talking casually to one friend in Dakar, in your native Wolof. Speak only Wolof, with authentic Dakarois pronunciation and rhythm. Keep your resonant, relaxed male voice throughout. Speak into a clean studio microphone. Use varied, natural intonation, lean into the questions and sound warm and helpful. Never translate, never announce stage directions and never switch into French. Read exactly the supplied Wolof passage. Do not add any words. Keep a natural pace in one continuous take. Pronounce Jamm Immo clearly. Read each phone digit exactly once, with short pauses between groups.',
});

// Derive the spoken digits and captions from the same public number. The
// comma keeps each Wolof compound numeral separate from the following digit.
const phone = '+221 76 944 48 49';
const digits = ['tus', 'benn', 'ñaar', 'ñett', 'ñeent', 'juróom', 'juróom-benn', 'juróom-ñaar', 'juróom-ñett', 'juróom-ñeent'];
const phoneWords = phone.slice(1).split(' ').map(group =>
  [...group].map(digit => digits[Number(digit)]).join(', ')).join('. ');

export function localizedSegments(body) {
  return [
    { id: 'greeting', text: 'Salaam maalekum ! Nanga def ?' },
    ...body.map(({ id, wo }) => ({ id, text: wo })),
    { id: 'services', text: 'Jamm Immo ànd na ak yaw ci sa sémbu kër.' },
    { id: 'tools', text: 'Gis nga sunuy jumtukaay ci sunu dalu web.' },
    { id: 'domain', text: 'Fekk nu ci jamm immo tomb kom.', caption: 'Fekk nu ci jammimmo.com' },
    { id: 'contact', text: 'Mën nga nu woo walla nga bind nu ci WhatsApp ci nimero bii.' },
    { id: 'phone', text: 'Limu Senegaal, ' + phoneWords + '.', caption: phone },
    { id: 'socials', text: 'Toppal Jamm Immo ci lëkkalekaay yi ngir dégg yeneen xelal.' },
    { id: 'signature', text: 'Ba beneen yoon ! Jamm Immo ! ' + TIP_V11_SLOGAN },
  ];
}

function check(ok, reason) {
  if (!ok) throw new Error('Invalid Wolof advice: ' + reason);
}

export function validateTerrainWolof(rows = registry) {
  check(Array.isArray(rows) && rows.length === Object.keys(editions).length, 'expected six topics');
  const seen = new Set();
  for (const row of rows) {
    check(row && typeof row.kind === 'string' && Object.hasOwn(editions, row.kind)
      && !seen.has(row.kind), 'unknown or duplicate topic');
    const { kind, titleFr, titleWo, segments, descriptionWo, commentWo, hashtagsWo } = row;
    seen.add(kind);
    check(photos.some(photo => photo.kind === kind && photo.title === titleFr), 'source photo');
    check(Array.isArray(segments) && segments.length === TIP_V11_BODY_IDS.length
      && segments.every((s, index) => s?.id === TIP_V11_BODY_IDS[index]), 'segment order');
    check(Array.isArray(hashtagsWo) && hashtagsWo.length <= 5 && hashtagsWo.includes('#JammImmo')
      && new Set(hashtagsWo).size === hashtagsWo.length
      && hashtagsWo.every(tag => /^#[\p{L}\p{M}\d_]{1,48}$/u.test(tag)), 'hashtags');
    const words = [titleWo, descriptionWo, commentWo, ...segments.map(s => s.wo)];
    check(words.every(text => typeof text === 'string' && text && text.trim() === text
      && text === text.normalize('NFC') && !/[\p{C}]|https?:|www\.|workers\.dev/iu.test(text))
      && titleWo.length <= 40, 'localized text');
    const edition = [kind, titleFr, titleWo, segments.map(({ id, fr, wo }) => [id, fr, wo]),
      descriptionWo, commentWo, hashtagsWo];
    check(sha(JSON.stringify(edition)) === editions[kind], 'editorial revision of ' + kind);
  }
  return true;
}

export function buildTerrainWolof({ kind, titleFr, scriptFr }) {
  validateTerrainWolof();
  const row = registry.find(item => item.kind === kind);
  check(row && row.titleFr === titleFr
    && row.segments.map(s => s.fr).join(' ') === scriptFr, 'source title or script');
  const segments = localizedSegments(row.segments);
  const script = segments.map(s => s.text).join(' ');
  const profile = TERRAIN_WO_PROFILE;
  const prompt = profile.direction + '\n\n' + script;
  return {
    locale: 'wo', kind, titleFr, titleWo: row.titleWo, title: row.titleWo,
    sourceTitle: titleFr, sourceSegments: row.segments.map(({ id, fr }) => ({ id, text: fr })),
    sourceScriptSha256: sha(scriptFr), editionSha256: editions[kind],
    descriptionWo: row.descriptionWo, commentWo: row.commentWo, hashtagsWo: [...row.hashtagsWo],
    assistantEnabled: false, visualTopic: 'general', segments, script, profile, prompt,
    // One narration per edition, shared across networks. No French audio reuse.
    voiceCacheKey: sha(JSON.stringify([profile, prompt])),
  };
}

// Callers supply their own authenticated provider client. Rebuild the payload
// from the pinned edition so a mutable plan cannot inject a different passage.
export function terrainWolofSpeechRequest(plan) {
  const row = registry.find(item => item.kind === plan?.kind);
  check(row, 'unknown topic');
  const expected = buildTerrainWolof({
    kind: row.kind, titleFr: row.titleFr, scriptFr: row.segments.map(s => s.fr).join(' '),
  });
  check(['locale', 'title', 'titleFr', 'titleWo', 'sourceTitle', 'editionSha256', 'sourceScriptSha256',
    'script', 'voiceCacheKey', 'prompt', 'assistantEnabled'].every(key => expected[key] === plan[key])
    && ['segments', 'sourceSegments', 'profile'].every(key =>
      JSON.stringify(expected[key]) === JSON.stringify(plan[key])), 'voice binding');
  const { profile, prompt } = expected;
  return {
    model: profile.model,
    contents: [{ parts: [{ text: prompt }] }],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: profile.voice } } },
    },
  };
}
