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

export function railCopy(ref: string) {
  return {
    mosh: {
      eyebrow: 'Partner',
      title: 'Mosh',
      body: 'Powering Chill with R2.',
      button: 'Visit Mosh',
      href: goHref('mosh', ref),
      disclosure: 'Sponsored by Mosh.'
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
  founding: 'Chill with R2 is powered by Mosh, our founding partner. Other brands can partner with CR2 in formats that do not compete with Mosh.'
};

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
