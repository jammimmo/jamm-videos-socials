// Editorial UI only. Never replace the spoken title or captions with a
// translation of the photo registry. Those come from the localized script.
export type TipLocale = 'fr' | 'wo' | 'en';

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
  en: {
    serviceHeading: {kicker: 'JAMM IMMO IS HERE FOR YOU', first: 'Your plans,', second: 'step by step.'},
    services: ['Buy', 'Sell', 'Rent', 'Manage rentals'],
    tools: ['Online tools', 'for your plans.'],
    question: 'ANY QUESTIONS?',
    assistant: 'Assistant',
    prompts: ['How much is my home worth?', 'Can you find a listing for me?', 'Can I talk to an adviser?'],
    adviser: 'Talk to an adviser',
    contact: 'Contact',
    goodbye: 'See you soon!',
    call: 'Phone calls',
    whatsapp: 'calls / messages',
    follow: 'Follow Jamm Immo',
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
