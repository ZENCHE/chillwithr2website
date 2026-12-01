import { episodes, hosts, guests, communities, permanentGuests, listedCommunityChannels } from '../data';
import { ycv, ycvLongDate } from './ycv';
import { episodePages, replayLink, type EpisodePage } from './episode-pages';
import { SITE_URL, SITE_DESCRIPTION, YOUTUBE_SUBSCRIBE, bookingEndpoint, sponsorEndpoint } from '../site-config';
export const xml=(value:string)=>value.replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]!));
export const xmlResponse=(content:string)=>new Response('<?xml version="1.0" encoding="UTF-8"?>\n'+content,{headers:{'Content-Type':'application/xml; charset=utf-8'}});
export const textResponse=(content:string,type='text/plain')=>new Response(content,{headers:{'Content-Type':`${type}; charset=utf-8`}});
export const homeMarkdown=()=>`# Chill with R2: crypto livestream on Robinhood Chain and tokenized stocks

> ${SITE_DESCRIPTION}

Canonical page: ${SITE_URL}/

CR2 is independent media. Its flagship show, Chill with R2, goes live every Tuesday and Thursday at 15:00 UTC with conversations on Robinhood Chain, tokenized stocks and macro, from a TradFi to crypto angle. CR2 is not affiliated with Robinhood Markets, Inc.

## Latest broadcasts

${episodes.slice(0,3).map(e=>{const p=episodePages.find(x=>x.number===e.number);const href=p?`${SITE_URL}${p.path}`:e.url;return `- [Episode ${e.number}: ${e.title}](${href}), ${e.dateTime}. Guests: ${e.guests}.`;}).join('\n')}

## Episode archive

${episodes.map(e=>{const p=episodePages.find(x=>x.number===e.number);const r=replayLink(e);return p?`- [Episode ${e.number}: ${e.title}](${SITE_URL}${p.path}), ${e.dateTime}. ${e.guests}. [${r.label}](${r.url}).`:`- [Episode ${e.number}: ${e.title}](${e.url}), ${e.dateTime}. ${e.guests}.`;}).join('\n')}

## Hosts

${hosts.map(h=>`- [${h.name}](${h.url}), ${h.handle}. ${h.bio}`).join('\n')}

## Permanent guests

${permanentGuests.map(g=>`- [${g.name}](https://x.com/${g.handle}), @${g.handle}. ${g.role}. ${g.slot}. Topics: ${g.topics}.`).join('\n')}

## Guest appearances

${bookingEndpoint ? `Guest requests are open through the [booking form](${SITE_URL}/#guest-spot). The form asks for name, X handle, email, project and message. A request is not a confirmed booking.` : 'Guest bookings are opening soon. The request form is currently closed and does not collect submissions.'}

## Partnerships

Put your brand in front of founders, investors and builders. [See the Partners page](${SITE_URL}/partners/) or use the [partnership form](${SITE_URL}/partners/#partner). ${sponsorEndpoint ? "Partnership inquiries are open." : "Partnership inquiries are opening soon; the form is currently closed and collects no details."}

## More from CR2

- [Every episode](${SITE_URL}/episodes/)
- [Join the CR2 community](${SITE_URL}/community/)
- [Partner with CR2: audience, reach and formats](${SITE_URL}/partners/)
- [CR2 on X](https://x.com/chillwithr2)
- [Subscribe on YouTube](${YOUTUBE_SUBSCRIBE})
- [Broadcast feed](${SITE_URL}/feed.xml)
`;
export const partnersMarkdown=()=>`# Partner with CR2: put your brand in the front row

> Independent media for crypto, finance and tech, with Chill with R2 at the center. This page is for partners and brands.

Canonical page: ${SITE_URL}/partners/

Chill with R2 goes live every Tuesday and Thursday with the founders and builders shaping Robinhood Chain. The audience includes founders, high net worth investors, technologists and finance professionals. Chill with R2 is powered by Mosh, our founding paid partner. Mosh is a paid partner. Other brands can partner with CR2 in formats that do not compete with Mosh.

## November 2026 snapshot

- 800k+ X views on CR2 posts across @chillwithr2, @R2D2zen and @ripchillpill, September to November 2026 (a 16 November pull counted 512,863 excluding reposts and 646,527 including them; posts published after that pull through 30 November added 116,822 excluding reposts and 165,705 including them, for totals of 629,685 and 812,232). The 800k+ figure is the including-reposts total, rounded down. Views, not unique viewers.
- 24k+ livestream views: X replay totals for Episodes 01 to 15 as of 30 November (24,761), live and replay views combined.
- ${episodes.length} live episodes since 6 October 2026 and ${guests.length} guests on air.
- Top 1% of StreamYard streamers: StreamYard’s ranking of users who broadcast in the last 30 days, November 2026.
- 55,258 viewer minutes on one stream, on X.
- 6 live streams in November 2026.
- Chill Pill: approximately 100k X followers. R2D2: 15k X followers. Public X counts checked 17 November 2026.
- Site audience, 18 Nov to 1 Dec 2026, Cloudflare Web Analytics, bots excluded: 130 visits and 150 page views. 77% desktop, 23% mobile. United States 46%, Romania 15%. Also recorded: Germany, Indonesia, China, Canada and Japan. Cloudflare uses adaptive sampling. These are visits to chillwithr2.com, not unique people and not livestream viewers.
- 7,500+ community memberships across the four public communities. Memberships may overlap.

${communities.map(c=>`- ${c.name==='GreenFeed'?'Green Feed':c.name}: ${c.count} ${c.label}.`).join('\n')}

## Formats

- Chill with R2 livestream: Tuesday and Thursday, 15:00 UTC, about 90 minutes, with a replay. Recurring segments: State of Blocks and In the Hood.
- Live product testing: hands on usage and feedback on air.
- Clips and posts across @chillwithr2, @R2D2zen and @ripchillpill.

## Guests who have appeared on CR2

${guests.map(g=>`- [${g.name}](https://x.com/${g.handle}): ${g.role.replace(/[¹²]/g,'')}.`).join('\n')}

Zona won the Open Category at the Arbitrum × Robinhood Chain Open House buildathon, which drew 1,200+ builders. Guest appearances do not imply endorsements.

## How to partner

1. Send an enquiry through the [partnership form](${SITE_URL}/partners/#partner). It asks for name, email, company or project, an optional company website, an optional X handle, what you are interested in, an optional start window, and a message. There is no budget field.
2. Shape the fit: formats, segments, timing and posts.
3. Go live in front of the CR2 audience.

${sponsorEndpoint ? "Partnership enquiries are open." : "Partnership enquiries are opening soon; the form is currently closed and collects no details."} No rates, packages or audience guarantees are published. CR2 is not affiliated with Robinhood Markets, Inc.

- [CR2 homepage](${SITE_URL}/)
- [CR2 on X](https://x.com/chillwithr2)
`;
export const communityMarkdown=()=>`# Join the CR2 community

> Watch Chill with R2 live every Tuesday and Thursday at 15:00 UTC, and stay with the show on YouTube, State of Blocks, GreenFeed, Mosh Pit and Gypsy Traders.

Canonical page: ${SITE_URL}/community/

Chill with R2 is a live crypto show. There are two livestreams a week, every Tuesday and Thursday at 15:00 UTC, about 90 minutes each. Running order (UTC): 15:00 market updates with ChillPill and R2D2; 15:20 top industry guests and the Young Crypto Voices series; then State of Blocks with @that1618guy at 16:15 on Tuesdays, or In the Hood with Justin at 16:00 on Thursdays.

## How to join

${listedCommunityChannels.map(c=>`- [${c.name}](${c.url}) (${c.handle}): ${c.note}`).join('\n')}

GreenFeed's subscriber count is the November 2026 snapshot also used on the Partners page. YouTube is the official @chillwithr2official channel; subscriber counts are not listed until a dated public snapshot is confirmed.

## Young Crypto Voices

${ycv.intro} [Announcement on X](${ycv.announcement}). The series also has its own page at ${SITE_URL}/young-crypto-voices/.

${ycv.guests.map(g=>{
  const extra=g.episode?` [Watch the episode](${SITE_URL}${g.episode}).`:g.upcoming?' Upcoming.':'';
  return `- ${ycvLongDate(g.date)}: [${g.name}](https://x.com/${g.handle}) (@${g.handle}), ${g.role}${extra}`;
}).join('\n')}

Follow [@chillwithr2](https://x.com/chillwithr2) for who is on next. Watch every episode from the [episode archive](${SITE_URL}/episodes/).

- [CR2 homepage](${SITE_URL}/)
- [CR2 on X](https://x.com/chillwithr2)
`;
export const episodesMarkdown=()=>`# Every Chill with R2 episode

> Every Chill with R2 episode, newest first: titles, dates, guests and a link to the episode page. Full replays are on YouTube when a video is public, otherwise on X. The show is live Tuesday and Thursday at 15:00 UTC.

Canonical page: ${SITE_URL}/episodes/

Chill with R2 goes live every Tuesday and Thursday at 15:00 UTC. [Subscribe on YouTube](${YOUTUBE_SUBSCRIBE}).

${episodes.map(e=>{const p=episodePages.find(x=>x.number===e.number);const r=replayLink(e);return p?`- [Episode ${e.number}: ${e.title}](${SITE_URL}${p.path}), ${e.dateTime}. ${e.guests}. [${r.label}](${r.url}).`:`- [Episode ${e.number}: ${e.title}](${e.url}), ${e.dateTime}. ${e.guests}.`;}).join('\n')}

- [CR2 homepage](${SITE_URL}/)
- [Broadcast feed](${SITE_URL}/feed.xml)
- [CR2 on X](https://x.com/chillwithr2)
`;
export const episodeMarkdown=(p:EpisodePage)=>`# Episode ${p.number}: ${p.episode.title}

> ${p.summary}

Canonical page: ${SITE_URL}${p.path}
Live on X: ${p.episode.dateTime}. [Watch the replay on X](${p.episode.url}).${p.youtubeId?` [Watch on YouTube](https://www.youtube.com/watch?v=${p.youtubeId}).`:''}

## Key takeaways

${p.takeaways.map(t=>`- ${t}`).join('\n')}

## Chapters

${p.chapters.map(c=>`- ${c.label} ${c.title}`).join('\n')}

## Guests

${p.guests.map(g=>`- [${g.name}](${g.url}), @${g.handle}${g.role?`: ${g.role}`:''}`).join('\n')}

Topics: ${p.topics.join(', ')}.

${p.communityLine}${p.communityUrl?` [${p.communityCta??'Join the community'}](${p.communityUrl})`:''}

${p.timestampedTakeaways?.length?`## Timestamped takeaways\n\n${p.timestampedTakeaways.map(t=>`- ${t.timestamp} ${t.headline} (@${t.speakerHandle}): ${t.summary}`).join('\n')}\n`:''}
${p.linksMentioned?.length?`## Links mentioned\n\n${p.linksMentioned.map(l=>`- [${l.label}](${l.url}) (${l.category})${l.disclosureNote?`. ${l.disclosureNote}`:''}`).join('\n')}\n`:''}
${p.transcript?`## Transcript\n\n${p.transcript}\n`:''}
`;

export const toolsMarkdown=()=>`# Tools we mention on CR2

> Partners and tools mentioned on Chill with R2, with paid partners and referral links labelled in plain English. Not financial advice.

Canonical page: ${SITE_URL}/tools/

These are the partners and tools we point to from Chill with R2. Paid partners and referral links are labelled in plain English. This is research, not financial advice. Read the official terms before you sign up.

- [Mosh](${SITE_URL}/go/mosh): Mosh is a paid partner of Chill with R2. Sponsored by Mosh.
- [Nansen](${SITE_URL}/go/nansen): Open Nansen with R2D2's referral link. Use code R2D2ZEN when you sign up. Referral link. If you sign up through this link, R2D2 may earn a fee.

Paid partners and referral links are labelled in plain English. This is not financial advice.

- [CR2 homepage](${SITE_URL}/)
- [Partner with CR2](${SITE_URL}/partners/)
`;

export const liveMarkdown=()=>`# Next live show

> Chill with R2, hosted by R2D2 and ChillPill, goes live every Tuesday and Thursday at 15:00 UTC.

Canonical page: ${SITE_URL}/live/

During Tuesday and Thursday from 14:45 to 17:00 UTC, this page sends you to the active livestream. At other times it shows a countdown to the next Tuesday or Thursday at 15:00 UTC and a link to the latest episode.

- [Latest episode](${SITE_URL}${episodePages[0]?.path??'/episodes/'})
- [Every episode](${SITE_URL}/episodes/)
`;

export const ycvMarkdown=()=>`# Young Crypto Voices

> Conversations with young founders, builders and traders on Chill with R2, live Tuesday and Thursday at 15:00 UTC.

Canonical page: ${SITE_URL}/young-crypto-voices/

${ycv.intro} [Announcement on X](${ycv.announcement}).

${ycv.guests.map(g=>{
  const extra=g.episode?` [Watch the episode](${SITE_URL}${g.episode}).`:g.upcoming?' Upcoming.':'';
  return `- ${ycvLongDate(g.date)}: [${g.name}](https://x.com/${g.handle}) (@${g.handle}), ${g.role}${extra}`;
}).join('\n')}

Follow [@chillwithr2](https://x.com/chillwithr2) for who is on next. See the [community page](${SITE_URL}/community/) for how to watch, or the [episode archive](${SITE_URL}/episodes/).
`;
