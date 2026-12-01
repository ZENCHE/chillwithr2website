export const partnerInterests = [
  'Livestream segment',
  'Live product testing',
  'Clips and posts',
  'A recurring segment',
  'Not sure yet',
] as const;

export const partnerStarts = ['This month', 'Next month', 'Exploring for later'] as const;

export type PartnerInterest = (typeof partnerInterests)[number];
export type PartnerStart = (typeof partnerStarts)[number];
