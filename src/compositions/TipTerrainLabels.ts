// Editorial UI only. Never replace the spoken title or captions with a
// translation of the photo registry. Those come from the localized script.
export type TipLocale = 'fr' | 'wo';

export const tipLabels = {
  fr: {
    serviceHeading: {kicker: 'JAMM IMMO VOUS ACCOMPAGNE', first: 'Votre projet,', second: 'à chaque étape.'},
    services: ['Acheter', 'Vendre', 'Louer', 'Gestion locative'],
    tools: ['Nos outils', 'pour votre projet.'],
    question: 'UNE QUESTION ?',
    assistant: 'Assistant',
    prompts: [
      'Comment estimer mon bien ?',
      'Pouvez-vous retrouver une annonce ?',
      'Puis-je parler à un conseiller ?',
    ],
    adviser: 'Parler à un conseiller',
    contact: 'Contactez',
    goodbye: 'À bientôt !',
    call: 'Appels téléphoniques',
    whatsapp: 'appels / messages',
    follow: 'Retrouvez Jamm Immo',
  },
  wo: {
    serviceHeading: {kicker: 'JAMM IMMO ÀND NA AK YAW', first: 'Sa sémb,', second: 'ci bépp jéego.'},
    services: ['Jënd', 'Jaay', 'Luye', 'Saytu luye bi'],
    tools: ['Sunuy jumtukaay', 'ci sunu dalu web.'],
    question: 'AM NGA LAAJ ?',
    assistant: 'Ndimbalu',
    prompts: [
      'Ñaata la sama kër jar ?',
      'Mën ngeen ma dimbali ma gis yégle bi ?',
      'Mën naa wax ak ab xelalkat ?',
    ],
    adviser: 'Waxtaan ak ab xelalkat',
    contact: 'Jokkool ak',
    goodbye: 'Ba beneen yoon !',
    call: 'Wool nu',
    whatsapp: 'woo walla bind',
    follow: 'Toppal Jamm Immo',
  },
} as const;
