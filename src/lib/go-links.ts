import { X_URL, YOUTUBE_URL, SPOTIFY_URL } from '../site-config.ts';

// Outbound redirect map. Destinations are the approved December 2026 URLs.
// Green Feed stays routable even while its public cards are hidden.
export const goLinks = [
  { slug: 'mosh', href: 'https://mosh.trade', label: 'Mosh' },
  { slug: 'nansen', href: 'https://nsn.ai/R2D2zen', label: 'Nansen' },
  { slug: 'greenfeed', href: 'https://greenfeedhq.com', label: 'Green Feed' },
  { slug: 'youtube', href: YOUTUBE_URL, label: 'YouTube' },
  { slug: 'spotify', href: SPOTIFY_URL, label: 'Spotify' },
  { slug: 'x', href: X_URL, label: 'X' },
] as const;

export type GoSlug = (typeof goLinks)[number]['slug'];

export const goBySlug = Object.fromEntries(goLinks.map((link) => [link.slug, link])) as Record<GoSlug, (typeof goLinks)[number]>;

export function goHref(slug: GoSlug, ref?: string): string {
  const safe = ref && /^[a-z0-9][a-z0-9_./-]{0,80}$/.test(ref) && !ref.includes('..') ? ref : '';
  return safe ? `/go/${slug}?ref=${encodeURIComponent(safe)}` : `/go/${slug}`;
}
