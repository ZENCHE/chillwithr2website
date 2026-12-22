import { episodes, hosts, guests, communities, permanentGuests, listedCommunityChannels } from '../data';
import { ycv, ycvLongDate } from './ycv';
import { episodePages, replayLink, youtubeWatch, type EpisodePage } from './episode-pages';
import { SITE_URL, SITE_DESCRIPTION, YOUTUBE_SUBSCRIBE, bookingEndpoint, sponsorEndpoint, LIVE_STREAM_URL } from '../site-config';
import { audienceCopy, plainGuestRole } from './monetization';
import { guestProfiles, guestByHandle, hasShared, sharedLabel, type GuestProfile } from './guest-pages';
import { topicHubs, topicsForEpisode, type TopicHub } from './topics';
import { ukSpelling } from './hub-utils';
import { publishedArticles, articlesForEpisode, articlesForGuest, articlesForTopic, type Article } from './articles';
export const xml=(value:string)=>value.replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]!));
export const xmlResponse=(content:string)=>new Response('<?xml version="1.0" encoding="UTF-8"?>\n'+content,{headers:{'Content-Type':'application/xml; charset=utf-8'}});
export const textResponse=(content:string,type='text/plain')=>new Response(content,{headers:{'Content-Type':`${type}; charset=utf-8`}});
export const homeMarkdown=()=>`# Chill with R2: crypto livestream on Robinhood Chain and tokenised stocks

> ${SITE_DESCRIPTION}

Canonical page: ${SITE_URL}/

CR2 is independent media. Its flagship show, Chill with R2, goes live every Tuesday and Thursday at 15:00 UTC with conversations on Robinhood Chain, tokenised stocks and macro, from a TradFi to crypto angle. CR2 is not affiliated with Robinhood Markets, Inc.

## Latest broadcasts

${episodes.slice(0,3).map(e=>`- [Episode ${e.number}: ${e.title}](${e.url}), ${e.dateTime}. Guests: ${e.guests}.`).join('\n')}

## Episode archive

${episodes.map(e=>{const p=episodePages.find(x=>x.number===e.number);const r=replayLink(e);return p?`- [Episode ${e.number}: ${e.title}](${SITE_URL}${p.path}), ${e.dateTime}. ${e.guests}. [${r.label}](${r.url}).`:`- [Episode ${e.number}: ${e.title}](${e.url}), ${e.dateTime}. ${e.guests}.`;}).join('\n')}

## Hosts

${hosts.map(h=>`- [${h.name}](${h.url}), ${h.handle}. ${h.bio}`).join('\n')}

## Permanent guests

${permanentGuests.map(g=>`- [${g.name}](https://x.com/${g.handle}), @${g.handle}. ${g.role}. ${g.slot}. Topics: ${g.topics}.`).join('\n')}

## Guest appearances

${bookingEndpoint ? `Guest requests are open through the [booking form](${SITE_URL}/book/). The form asks for name, project or company, X handle, email or Telegram, preferred show day and what you want to talk about. A request is not a confirmed booking.` : 'Guest bookings are opening soon. The request form is currently closed and does not collect submissions.'}

## Partnerships

Put your brand in front of founders, investors and builders. [See the Partners page](${SITE_URL}/partners/) or use the [partnership form](${SITE_URL}/partners/#partner). ${sponsorEndpoint ? "Partnership inquiries are open." : "Partnership inquiries are opening soon; the form is currently closed and collects no details."}

## More from CR2

- [Every episode](${SITE_URL}/episodes/)
- [Guests](${SITE_URL}/guests/)
- [Topics](${SITE_URL}/topics/)
- [Next live show](${SITE_URL}/live/)
- [Join the CR2 community](${SITE_URL}/community/)
- [Book a spot](${SITE_URL}/book/)
- [Partner with CR2: audience, reach and formats](${SITE_URL}/partners/)
- [CR2 on X](https://x.com/chillwithr2)
- [Subscribe on YouTube](${YOUTUBE_SUBSCRIBE})
- [Broadcast feed](${SITE_URL}/feed.xml)
`;
export const partnersMarkdown=()=>`# Partner with CR2: put your brand in the front row

> Independent media for crypto, finance and tech, with Chill with R2 at the centre. This page is for partners and brands.

Canonical page: ${SITE_URL}/partners/

Chill with R2 goes live every Tuesday and Thursday with the founders and builders shaping Robinhood Chain. The audience includes founders, high net worth investors, technologists and finance professionals following crypto, finance and tech.

## November 2026 snapshot

- 800k+ X views on CR2 posts across @chillwithr2, @R2D2zen and @ripchillpill, September to November 2026 (a 16 November pull counted 512,863 excluding reposts and 646,527 including them; posts published after that pull through 30 November added 116,822 excluding reposts and 165,705 including them, for totals of 629,685 and 812,232). The 800k+ figure is the including-reposts total, rounded down. Views, not unique viewers.
- 24k+ livestream views: X replay totals for Episodes 01 to 15 as of 30 November (24,761), live and replay views combined.
- ${episodes.length} live episodes since 6 October 2026 and ${guests.length} guests on air.
- Top 1% of StreamYard streamers: StreamYard’s ranking of users who broadcast in the last 30 days, November 2026.
- 55,258 viewer minutes on one stream, on X.
- 6 live streams in November 2026.
- Chill Pill: approximately 100k X followers. R2D2: 15k X followers. Public X counts checked 17 November 2026.
- Main audience: ${audienceCopy.regions.join(', ')}. ${audienceCopy.caption}
- 7,500+ community memberships across the four public communities. Memberships may overlap.

${communities.map(c=>`- ${c.name}: ${c.count} ${c.label}.`).join('\n')}

## Formats

- On Air (TUE + THU, 15:00 UTC): Live guest slots and recurring segments inside the show, putting your team and story directly in front of the audience.
- Live product testing (HANDS-ON): We use your product live on stream: real walkthroughs, on-air testing and direct feedback for your team.
- Branding & distribution (EVERY EPISODE): On-screen brand placement across all livestreams, plus clipped highlights and posts across @chillwithr2, @R2D2zen, @ripchillpill and CR2’s communities.

## Guests who have appeared on CR2

${guests.map(g=>`- [${g.name}](https://x.com/${g.handle}): ${plainGuestRole(g.role)}.`).join('\n')}

Zona won the Open Category at the Arbitrum × Robinhood Chain Open House buildathon, which drew 1,200+ builders. Guest appearances do not imply endorsements.

## How to partner

1. Send an enquiry through the [partnership form](${SITE_URL}/partners/#partner). It asks for name, email, company or project, an optional company website, an optional X handle, and a message. There is no budget field.
2. Shape the fit: formats, segments, timing and posts.
3. Go live in front of the CR2 audience.

${sponsorEndpoint ? "Partnership inquiries are open." : "Partnership inquiries are opening soon; the form is currently closed and collects no details."} No rates, packages or audience guarantees are published. CR2 is not affiliated with Robinhood Markets, Inc.

- [CR2 homepage](${SITE_URL}/)
- [CR2 on X](https://x.com/chillwithr2)
`;
export const liveMarkdown=()=>`# Next live show

> Chill with R2 is live Tuesday and Thursday at 15:00 UTC.

Canonical page: ${SITE_URL}/live/

While the show is on (Tuesday and Thursday, 14:45 to 17:00 UTC), open the livestream: ${LIVE_STREAM_URL}

At any other time, watch the latest episode from ${SITE_URL}/episodes/.

- [CR2 homepage](${SITE_URL}/)
- [Every episode](${SITE_URL}/episodes/)
`;
export const bookMarkdown=()=>`# Book a spot

> Book a guest spot on Chill with R2. Guest slots are live every Tuesday and Thursday at 15:20 UTC.

Canonical page: ${SITE_URL}/book/

Come on the show. Join the lineup of guests. Guest slots are every Tuesday and Thursday at 15:20 UTC, a 20 to 30 minute segment.

${bookingEndpoint ? `The booking request form is open. It asks for your name, project or company, X handle, email or Telegram, preferred show day (Tuesday, Thursday, or either), and what you want to talk about. We review every request and reply with a booking link if it is a fit. A request is not a confirmed booking.` : 'Guest bookings are opening soon. The request form is currently closed and does not collect submissions.'}

- [CR2 homepage](${SITE_URL}/)
- [Every episode](${SITE_URL}/episodes/)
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

> Find the latest replay, or browse Chill with R2 episodes on Robinhood Chain, tokenised stocks and crypto markets. Each episode has chapters and show notes. Newest first, live Tuesday and Thursday at 15:00 UTC.

Canonical page: ${SITE_URL}/episodes/

Chill with R2 goes live every Tuesday and Thursday at 15:00 UTC. [Subscribe on YouTube](${YOUTUBE_SUBSCRIBE}).

${episodes.map(e=>{const p=episodePages.find(x=>x.number===e.number);const r=replayLink(e);return p?`- [Episode ${e.number}: ${e.title}](${SITE_URL}${p.path}), ${e.dateTime}. ${e.guests}. Topics: ${p.topics.join(', ')}. [${r.label}](${r.url}).`:`- [Episode ${e.number}: ${e.title}](${e.url}), ${e.dateTime}. ${e.guests}.`;}).join('\n')}

- [Browse by topic](${SITE_URL}/topics/)
- [Every guest](${SITE_URL}/guests/)
- [CR2 homepage](${SITE_URL}/)
- [Broadcast feed](${SITE_URL}/feed.xml)
- [CR2 on X](https://x.com/chillwithr2)
`;
export const episodeMarkdown=(p:EpisodePage)=>p.parts?`# Episode ${p.number}: ${p.episode.title}

> ${p.summary}

Canonical page: ${SITE_URL}${p.path}
Live on X: ${p.episode.dateTime}. The episode is published in ${p.parts.length} parts.

${p.parts.map(pt=>`## ${pt.label}: ${pt.title}

${pt.summary}${pt.youtubeId?` [Watch on YouTube](https://www.youtube.com/watch?v=${pt.youtubeId}).`:''}

### Key takeaways

${pt.takeaways.map(t=>`- ${t}`).join('\n')}

### Chapters

${pt.keyAnswer?`**${pt.keyAnswer.question}** ${pt.keyAnswer.answer} ${pt.youtubeId?`[Watch ${pt.label} from ${pt.keyAnswer.label}](${youtubeWatch(pt.youtubeId)}&t=${pt.keyAnswer.seconds}s)`:`${pt.label}, from ${pt.keyAnswer.label}.`}

`:''}${pt.chapters.map(c=>`- ${c.label} ${c.title}`).join('\n')}

${pt.guests.length?`### Guests

${pt.guests.map(g=>`- [${g.name}](${g.url}), @${g.handle}${g.role?`: ${g.role}`:''}`).join('\n')}
`:'### Hosts\n\nChill Pill and R2D2\n'}`).join('\n')}
Topics: ${p.topics.join(', ')}.

${p.communityLine}${p.communityUrl?` [${p.communityCta??'Join the community'}](${p.communityUrl})`:''}
${exploreMarkdown(p)}`:`# Episode ${p.number}: ${p.episode.title}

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
${p.timestampedTakeaways?.length?`\n## Timestamped takeaways\n\n${p.timestampedTakeaways.map(t=>`- ${t.timestamp} ${t.headline} (${t.speakerHandle}) ${t.summary}`).join('\n')}`:''}
${p.linksMentioned?.length?`\n## Links mentioned\n\n${p.linksMentioned.map(l=>`- [${l.label}](${l.url.startsWith('/')?SITE_URL+l.url:l.url}) (${l.category})${l.disclosureNote?`. ${l.disclosureNote}`:''}`).join('\n')}`:''}
${exploreMarkdown(p)}`;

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

// Guest profiles, topic hubs and guides. Same facts as the HTML pages, from the same data.
const md=(path:string)=>`${SITE_URL}${path}`;
const epLine=(p:EpisodePage)=>`[Episode ${p.number}: ${p.episode.title}](${md(p.path)}), ${p.episode.dateTime}`;
const ctaLines=`- [Every episode](${md('/episodes/')})
- [Guests](${md('/guests/')})
- [Topics](${md('/topics/')})
- [Book a spot on the show](${md('/book/')})
- [Partner with CR2](${md('/partners/')})`;
export function exploreMarkdown(p:EpisodePage){
  const people=p.guests.map(g=>guestByHandle(g.handle)).filter((g):g is GuestProfile=>!!g);
  const hubs=topicsForEpisode(p.number); const guides=articlesForEpisode(p.number);
  return `
## Explore

${people.map(g=>`- Guest profile: [${g.name}](${md(g.path)})`).join('\n')}${people.length?'\n':''}${hubs.map(t=>`- Topic: [${t.name}](${md(t.path)})`).join('\n')}${hubs.length?'\n':''}${guides.map(a=>`- Article: [${a.title}](${md(a.path)})`).join('\n')}${guides.length?'\n':''}- [Every episode](${md('/episodes/')})
`;
}
export const guestsMarkdown=()=>`# Chill with R2 guests

> Every guest who has been on Chill with R2, with their role and every episode they are on.

Canonical page: ${md('/guests/')}

${guestProfiles.map(g=>`- [${g.name}](${md(g.path)}), @${g.handle}: ${g.role}. ${g.appearances.length===1?'1 episode':`${g.appearances.length} episodes`}, latest Episode ${g.appearances[0].episode.number}.`).join('\n')}

${ctaLines}
`;
export const guestMarkdown=(g:GuestProfile)=>`# ${g.name} (@${g.handle}) on Chill with R2

> ${g.description}

Canonical page: ${md(g.path)}

${g.role}. [${g.name} on X](${g.xUrl}).

${g.intro}

## Episodes

${g.appearances.map(a=>a.page?`### ${epLine(a.page)}${a.parts.length?` (${a.parts.join(', ')})`:''}

${a.notes.length?`${a.notes.join(' ')}\n`:hasShared(a)?'':`${ukSpelling(a.page.description)}\n`}${a.takeaways.length?`\nTakeaways from ${g.name}:\n\n${a.takeaways.map(t=>`- ${t}`).join('\n')}\n`:''}${a.chapters.length?`\n${a.sharedWith.length?`${g.name}'s own chapters`:`${g.name}'s segment`}:\n\n${a.chapters.map(c=>`- [${c.label}](${c.href}) ${c.title}`).join('\n')}\n`:''}${hasShared(a)?`\n${sharedLabel(a)}\n${a.sharedNotes.length?`\n${a.sharedNotes.join(' ')}\n`:''}${a.sharedTakeaways.length?`\nShared takeaways:\n\n${a.sharedTakeaways.map(t=>`- ${t}`).join('\n')}\n`:''}${a.sharedChapters.length?`\nShared segment:\n\n${a.sharedChapters.map(c=>`- [${c.label}](${c.href}) ${c.title}`).join('\n')}\n`:''}`:''}`:`### [Episode ${a.episode.number}: ${a.episode.title}](${a.episode.url}), ${a.episode.dateTime}
`).join('\n')}
${g.topics.length?`## Topics ${g.name} discussed\n\nFrom ${g.name}'s own segment of each episode.\n\n${g.topics.map(t=>`- [${t.name}](${md(t.path)})`).join('\n')}\n`:''}${g.episodeTopics.length?`${g.topics.length?'\n':''}## ${g.topics.length?'More topics':'Topics'} from episodes featuring ${g.name}\n\n${g.topics.length?`Themes from the same episodes that the show notes do not credit to ${g.name}.`:`Covered on the same episodes, by ${g.name} or other speakers.`}\n\n${g.episodeTopics.map(t=>`- [${t.name}](${md(t.path)})`).join('\n')}\n`:''}${articlesForGuest(g.handle).length?`\n## Articles\n\n${articlesForGuest(g.handle).map(a=>`- [${a.title}](${md(a.path)})`).join('\n')}\n`:''}
${ctaLines}
`;
export const topicsMarkdown=()=>`# Chill with R2 topics

> The themes that keep coming back on Chill with R2, each with every matching episode and guest.

Canonical page: ${md('/topics/')}

${topicHubs.map(t=>`- [${t.name}](${md(t.path)}): ${t.episodes.length} episodes. ${t.description}`).join('\n')}

${ctaLines}
`;
export const topicMarkdown=(t:TopicHub)=>`# ${t.name} on Chill with R2

> ${t.description}

Canonical page: ${md(t.path)}

${t.intro.join('\n\n')}

## Episodes

${t.episodes.map(p=>`- ${epLine(p)}. ${ukSpelling(p.description)}`).join('\n')}

## Guests

${t.guests.map(g=>`- [${g.name}](${md('/guests/'+g.slug+'/')}), @${g.handle}${g.role?`: ${g.role}`:''}`).join('\n')}
${articlesForTopic(t.slug).length?`\n## Articles\n\n${articlesForTopic(t.slug).map(a=>`- [${a.title}](${md(a.path)})`).join('\n')}\n`:''}
${ctaLines}
`;
export const articlesMarkdown=()=>`# Chill with R2 articles

> Articles written from Chill with R2 episodes and guest insights, each linked to its source episode.

Canonical page: ${md('/articles/')}

${publishedArticles.map(a=>`- [${a.title}](${md(a.path)}), ${a.published}. From Episode ${a.episode.number}. ${a.description}`).join('\n')}

${ctaLines}
`;
export const articleMarkdown=(a:Article)=>`# ${a.title}

> ${a.dek}

Canonical page: ${md(a.path)}
By Chill Pill and R2D2, CR2.${a.published?` Published ${a.published}.`:' Draft, not published.'} Updated ${a.updated}.
Source: ${epLine(a.episode)}.${a.youtubeId?` [Watch on YouTube](${youtubeWatch(a.youtubeId)}).`:''}

## Key points

${a.keyPoints.map(k=>`- ${k}`).join('\n')}
${a.intro.length?`\n${a.intro.join('\n\n')}\n`:''}
${a.sections.map(s=>`## ${s.heading}

${s.body.join('\n\n')}${s.chapter?`\n\n[Watch from ${s.chapter.label}](${s.chapter.href.startsWith('/')?md(s.chapter.href):s.chapter.href})`:''}
`).join('\n')}
## Related

${a.topics.map(t=>`- Topic: [${t.name}](${md(t.path)})`).join('\n')}
${a.guests.map(g=>`- Guest: [${g.name}](${md(g.path)})`).join('\n')}
${a.credit?`\n*${a.credit}*\n`:''}${ctaLines}
`;
