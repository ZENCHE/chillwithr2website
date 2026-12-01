import { goTargets } from './go-targets';

export interface GoRoute {
  slug: string;
  destination: string;
  label: string;
  disclosure: string;
}

// Destinations confirmed 1 Dec 2026. Nansen stays on the short link, never the expanded app URL.
export const goRoutes: Record<string, GoRoute> = {
  mosh: {
    slug: 'mosh',
    destination: goTargets.mosh,
    label: 'Mosh',
    disclosure: 'Mosh is a paid partner.'
  },
  nansen: {
    slug: 'nansen',
    destination: goTargets.nansen,
    label: 'Nansen',
    disclosure: 'Referral link. If you sign up through this link, R2D2 may earn a fee.'
  },
  greenfeed: {
    slug: 'greenfeed',
    destination: goTargets.greenfeed,
    label: 'Green Feed',
    disclosure: 'Some Green Feed links are referrals, and we may earn a reward if you use them.'
  },
  youtube: {
    slug: 'youtube',
    destination: goTargets.youtube,
    label: 'YouTube',
    disclosure: ''
  },
  spotify: {
    slug: 'spotify',
    destination: goTargets.spotify,
    label: 'Spotify',
    disclosure: ''
  },
  x: {
    slug: 'x',
    destination: goTargets.x,
    label: 'X',
    disclosure: ''
  }
};

export const goSlugs = Object.keys(goRoutes);

export function goHref(slug: string, ref?: string): string {
  const route = goRoutes[slug];
  if (!route) return '/';
  if (!ref) return `/go/${slug}`;
  return `/go/${slug}?ref=${encodeURIComponent(ref)}`;
}
