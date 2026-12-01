import { SHOW_GREENFEED_CARD } from '../site-config';
import { goHref } from './go';

export interface ToolCardCopy {
  id: 'mosh' | 'greenfeed';
  eyebrow: string;
  title: string;
  body: string;
  button: string;
  href: string;
  disclosure: string;
  code?: string;
}

const moshPage: ToolCardCopy = {
  id: 'mosh',
  eyebrow: 'Paid partner',
  title: 'Mosh',
  body: 'Mosh is a paid partner of Chill with R2. Visit the official Mosh site to learn more.',
  button: 'Visit Mosh',
  href: goHref('mosh', 'tools'),
  disclosure: 'Sponsored by Mosh. Mosh is a paid partner.'
};

const greenfeedPage: ToolCardCopy = {
  id: 'greenfeed',
  eyebrow: 'From the CR2 team',
  title: 'Green Feed',
  body: 'Green Feed is a comparison site for money apps, offers, referrals and tools, explained in plain English.',
  button: 'Open Green Feed',
  href: goHref('greenfeed', 'tools'),
  disclosure: 'Some Green Feed links are referrals, and we may earn a reward if you use them. This is research, not financial advice.'
};

export const toolsTitle = 'Tools we mention on CR2 | Chill with R2';
export const toolsDescription = 'Partners and tools mentioned on Chill with R2, with paid partners and referral links labelled in plain English. Not financial advice.';
export const toolsIntro = 'These are the partners and tools we point to from Chill with R2. Paid partners and referral links are labelled in plain English. This is research, not financial advice. Read the official terms before you sign up.';
export const toolsFooterLine = 'Paid partners and referral links are labelled in plain English. This is not financial advice.';

export const existingPartnersHeading = {
  eyebrow: 'EXISTING PARTNERS',
  title: 'Existing partners.'
};

export const existingPartners: ToolCardCopy[] = [
  {
    id: 'mosh',
    eyebrow: 'EXISTING PARTNERS',
    title: 'Mosh',
    body: 'Powering Chill with R2.',
    button: 'Visit Mosh',
    href: goHref('mosh', 'existing_partners'),
    disclosure: ''
  }
];

export function toolCards(): ToolCardCopy[] {
  const cards = [moshPage, greenfeedPage];
  return SHOW_GREENFEED_CARD ? cards : cards.filter((card) => card.id !== 'greenfeed');
}

export function railCopy(ref: string) {
  return {
    mosh: {
      eyebrow: 'Paid partner',
      title: 'Mosh',
      body: 'Mosh is a paid partner of this show.',
      button: 'Visit Mosh',
      href: goHref('mosh', ref),
      disclosure: 'Sponsored by Mosh.'
    },
    tools: {
      title: 'Tools mentioned',
      body: 'See the tools we mention on CR2.',
      toolsLabel: 'See all tools',
      toolsHref: '/tools/',
      greenfeedLabel: 'Open Green Feed',
      greenfeedHref: goHref('greenfeed', ref),
      showGreenfeed: SHOW_GREENFEED_CARD
    },
    partnerLine: 'Want your brand on CR2? See how to partner with us.',
    partnerLabel: 'Partner with CR2',
    partnerHref: '/partners/'
  };
}

export const audienceRegions = [
  'US',
  'Canada',
  'UK',
  'EU (including Switzerland)',
  'China',
  'Singapore',
  'Japan',
  'UAE',
  'Nigeria',
  'India',
  'Indonesia'
] as const;

export const audienceCaption = 'Based on X analytics and website traffic.';

export const audienceCopy = {
  eyebrow: 'AUDIENCE',
  titleLead: 'People who build.',
  titleTail: 'People who invest.',
  intro: 'Founders, high net worth investors, technologists and finance professionals. A focused audience for brands working in crypto, finance and tech.',
  visitsTitle: 'Our main audience.',
  regions: audienceRegions,
  caption: audienceCaption,
  beyondTitle: 'Beyond the broadcast.',
  beyondStat: '7,500+ community memberships',
  beyondBody: "Every show and clip is shared across CR2's communities.",
  beyondNote: 'Combined published sizes of these four communities. Memberships may overlap.'
};

export const partnerHero = {
  founding: 'Chill with R2 is powered by Mosh, our founding paid partner. Mosh is a paid partner. Other brands can partner with CR2 in formats that do not compete with Mosh.'
};

export const partnerInterestOptions = [
  'Livestream segment',
  'Live product testing',
  'Clips and posts',
  'A recurring segment',
  'Not sure yet'
] as const;

export const partnerStartOptions = [
  'This month',
  'Next month',
  'Exploring for later'
] as const;

/** Plain role line for the partners grid. Episode pages keep the source role string. */
export function plainGuestRole(role: string): string {
  return role
    .replace(/[¹²]/g, '')
    .replace(/Co-founder/g, 'co founder')
    .replace(/co-founder/g, 'co founder')
    .replace(/\bex-/g, 'formerly of ')
    .replace(/Stateofblocks/g, 'State of Blocks')
    .replace(/ · /g, ', ')
    .replace(/ & /g, ' and ');
}
