import { SHOW_GREENFEED_CARD } from '../site-config';
import { goHref } from './go';

export interface ToolCardCopy {
  id: 'mosh' | 'nansen' | 'greenfeed';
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

const nansenPage: ToolCardCopy = {
  id: 'nansen',
  eyebrow: 'Referral partner',
  title: 'Nansen',
  body: "Open Nansen with R2D2's referral link. Use code R2D2ZEN when you sign up.",
  button: 'Open Nansen',
  href: goHref('nansen', 'tools'),
  disclosure: 'Referral link. If you sign up through this link, R2D2 may earn a fee. This is not financial advice.',
  code: 'R2D2ZEN'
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

const moshStrip: ToolCardCopy = {
  id: 'mosh',
  eyebrow: 'Paid partner',
  title: 'Mosh',
  body: 'A paid partner of Chill with R2.',
  button: 'Visit Mosh',
  href: goHref('mosh', 'home_strip'),
  disclosure: 'Sponsored by Mosh.'
};

const nansenStrip: ToolCardCopy = {
  id: 'nansen',
  eyebrow: 'Referral partner',
  title: 'Nansen',
  body: "Use code R2D2ZEN with R2D2's referral link.",
  button: 'Open Nansen',
  href: goHref('nansen', 'home_strip'),
  disclosure: 'Referral link. If you sign up through this link, R2D2 may earn a fee.',
  code: 'R2D2ZEN'
};

const greenfeedStrip: ToolCardCopy = {
  id: 'greenfeed',
  eyebrow: 'From the CR2 team',
  title: 'Green Feed',
  body: 'Money apps, offers, referrals and tools, explained in plain English.',
  button: 'Open Green Feed',
  href: goHref('greenfeed', 'home_strip'),
  disclosure: 'Some links are referrals. We may earn a reward if you use them.'
};

export const toolsTitle = 'Tools we mention on CR2 | Chill with R2';
export const toolsDescription = 'Partners and tools mentioned on Chill with R2, with paid partners and referral links labelled in plain English. Not financial advice.';
export const toolsIntro = 'These are the partners and tools we point to from Chill with R2. Paid partners and referral links are labelled in plain English. This is research, not financial advice. Read the official terms before you sign up.';
export const toolsFooterLine = 'Paid partners and referral links are labelled in plain English. This is not financial advice.';

export function toolCards(variant: 'page' | 'strip'): ToolCardCopy[] {
  const cards = variant === 'page'
    ? [moshPage, nansenPage, greenfeedPage]
    : [moshStrip, nansenStrip, greenfeedStrip];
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
      body: 'See the tools we mention on CR2, including referral offers.',
      nansenLabel: 'Open Nansen',
      nansenHref: goHref('nansen', ref),
      nansenDisclosure: 'Referral link. If you sign up through this link, R2D2 may earn a fee.',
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

export const audienceCopy = {
  eyebrow: 'AUDIENCE',
  titleLead: 'People who build.',
  titleTail: 'People who invest.',
  intro: 'Founders, high net worth investors, technologists and finance professionals. A focused audience for brands working in crypto, finance and tech.',
  visitsTitle: 'Who visits the site.',
  visitsBody: 'In the 14 days from 18 Nov to 1 Dec 2026, Cloudflare Web Analytics recorded 130 visits and 150 page views on chillwithr2.com, with bots excluded. 77% of visits were on desktop and 23% were on mobile. The top country was the United States at 46%, then Romania at 15%. Other recorded countries in this window were Germany, Indonesia, China, Canada and Japan.',
  stats: [
    { label: 'Desktop share', value: '77%' },
    { label: 'United States', value: '46%' },
    { label: 'Romania', value: '15%' },
    { label: 'Also recorded', value: 'Germany, Indonesia, China, Canada, Japan' }
  ],
  source: 'Source: Cloudflare Web Analytics, 18 Nov to 1 Dec 2026, bots excluded. Counts use adaptive sampling.',
  beyondTitle: 'Beyond the broadcast.',
  beyondStat: '7,500+ community memberships',
  beyondBody: "Every show and clip is shared across CR2's communities.",
  beyondNote: 'Combined published sizes of these four communities. Memberships may overlap.'
};

export const partnerHero = {
  founding: 'Chill with R2 is powered by Mosh, our founding paid partner. Mosh is a paid partner. Other brands can partner with CR2 in formats that do not compete with Mosh.'
};

export const proofGuests = [
  { name: 'Deebs', handle: 'Deebs_DeFi', role: 'Lead Detective at Bubblemaps' },
  { name: 'Matthew Fisher', handle: 'mfisher10x', role: 'CEO of Katana' },
  { name: 'Tom Wan', handle: 'tomwanhh', role: 'Head of Data at Entropy Advisors, formerly of 21Shares' },
  { name: 'Stephen', handle: 'phtevenstrong', role: 'co founder of Mezzanine and founder of DeFi Dojo' },
  { name: 'banditxbt', handle: 'banditxbt', role: 'VP at PonderCorp' },
  { name: 'Berdyn', handle: 'berdyn', role: 'founder of PonderCorp' },
  { name: 'Zack Brenner', handle: 'zjbrenner', role: 'Product Marketing at OpenSea, formerly of Rally' },
  { name: 'Nill', handle: 'BigNillCollect', role: 'Blockworks, formerly of Polygon and Magic Eden' }
];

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
