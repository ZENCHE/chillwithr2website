export const SITE_URL = 'https://chillwithr2.com';
export const SITE_DESCRIPTION = 'ChillPill and R2D2 talk crypto markets, Robinhood Chain and tokenised stocks with the people building them. Live every Tue and Thu at 15:00 UTC.';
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

// Both open forms post JSON to the CR2 contact worker. Set activated to false to close a form.
// The delivery inbox is configured on the contact worker, never in this public repo.
export const contactEndpoint = 'https://api.chillwithr2.com/contact';
export const guestBooking = { activated: true };
export const bookingEndpoint = guestBooking.activated ? contactEndpoint : '';
export const sponsorshipContact = { activated: true };
export const sponsorEndpoint = sponsorshipContact.activated ? contactEndpoint : '';

// Change only when the corresponding page's content materially changes.
// guests and topics: publication date of the guest profile and topic hub templates and copy.
// Each guest and topic page uses the latest of this, its episodes and the guides linked from it.
export const pageDates = { home: '2026-12-12', partners: '2026-12-12', community: '2026-11-30', episodes: '2026-12-12', ycv: '2026-11-30', live: '2026-12-01', book: '2026-12-01', guests: '2026-12-21', topics: '2026-12-21' };

// Green Feed's public site was still a construction page on 1 Dec 2026.
// Keep the /go/greenfeed route, and hide every public card until this is true.
export const SHOW_GREENFEED_CARD = false;

// Where the show is actually live (X). Replays stay on the episode page, YouTube and Spotify.
export const LIVE_STREAM_URL = X_URL;

// Cloudflare Turnstile public site key for the contact forms (GitHub repository variable).
// Empty string renders no widget. The contact worker rejects submissions without a token.
export const turnstileSiteKey = String((import.meta.env ?? {}).PUBLIC_TURNSTILE_SITE_KEY ?? '');

// First party analytics beacon (D1 cr2_web_events), opt in: when PUBLIC_ANALYTICS_ENDPOINT is unset
// the build emits no beacon script at all (Cloudflare Web Analytics still runs).
const publicEnv = import.meta.env ?? {};
export const analyticsEndpoint = String(publicEnv.PUBLIC_ANALYTICS_ENDPOINT ?? '');
// Episode "ask the next guest" posts. Empty string keeps the form from claiming a question was saved.
export const guestQuestionEndpoint = String(publicEnv.PUBLIC_GUEST_QUESTION_ENDPOINT ?? '');
