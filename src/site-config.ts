export const SITE_URL = 'https://chillwithr2.com';
export const SITE_DESCRIPTION = 'ChillwithR2 (CR2), hosted by R2D2 and ChillPill, is live every Tuesday and Thursday at 15:00 UTC. Crypto, finance and tech, wherever you watch.';
export const ORG_DESCRIPTION = 'CR2 is independent media for crypto, finance and tech, and the home of Chill with R2, a live crypto show.';
export const SOCIAL_IMAGE = `${SITE_URL}/assets/cr2-studio-social.png`;
// YouTube channel for Organization sameAs. One-line switch: set YOUTUBE_LIVE to true once the channel is live.
export const YOUTUBE_URL = 'https://www.youtube.com/@chillwithr2official';
export const YOUTUBE_SUBSCRIBE = `${YOUTUBE_URL}?sub_confirmation=1`;
export const YOUTUBE_LIVE = true;
// Header social icons. Leave SPOTIFY_URL empty to hide the Spotify icon until the show URL is confirmed.
export const X_URL = 'https://x.com/chillwithr2';
export const SPOTIFY_URL = 'https://open.spotify.com/show/5JWjx7TDqlVgUEwuuccipa';
export const SOCIAL_IMAGE_ALT = 'Chill with R2 neon sign glowing violet, green and pink against a brick wall.';

// Set the receiving inbox, complete FormSubmit's email activation, then set activated.
// Do not enable a form with an unverified or placeholder destination.
export const guestBooking = { recipient: 'michael@ajlaweb3.com', activated: true };
export const bookingEndpoint = guestBooking.activated && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestBooking.recipient)
  ? `https://formsubmit.co/ajax/${encodeURIComponent(guestBooking.recipient)}` : '';
export const sponsorshipContact = { recipient: 'michael@ajlaweb3.com', activated: true };
export const sponsorEndpoint = sponsorshipContact.activated && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sponsorshipContact.recipient)
  ? `https://formsubmit.co/ajax/${encodeURIComponent(sponsorshipContact.recipient)}` : '';

// Change only when the corresponding page's content materially changes.
export const pageDates = { home: '2026-12-01', partners: '2026-12-01', community: '2026-11-30', episodes: '2026-11-19', ycv: '2026-11-30', tools: '2026-12-01', live: '2026-12-01' };

// Green Feed's public site was still a construction page on 1 Dec 2026.
// Keep the /go/greenfeed route, and hide every public card until this is true.
export const SHOW_GREENFEED_CARD = false;

// Where the show is actually live (X). Replays stay on the episode page, YouTube and Spotify.
export const LIVE_STREAM_URL = X_URL;

// Unsampled click logger. Empty string disables the beacon (Cloudflare Web Analytics still runs).
const publicEnv = import.meta.env ?? {};
export const analyticsEndpoint = String(publicEnv.PUBLIC_ANALYTICS_ENDPOINT ?? '');
// Episode "ask the next guest" posts. Empty string keeps the form from claiming a question was saved.
export const guestQuestionEndpoint = String(publicEnv.PUBLIC_GUEST_QUESTION_ENDPOINT ?? '');
