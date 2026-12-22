import { episodes } from '../data';
import { SITE_URL, SITE_DESCRIPTION, pageDates } from '../site-config';
import { homeMarkdown, partnersMarkdown, communityMarkdown, episodeMarkdown, episodesMarkdown, ycvMarkdown, liveMarkdown, bookMarkdown, guestsMarkdown, guestMarkdown, topicsMarkdown, topicMarkdown, articlesMarkdown, articleMarkdown } from './discovery';
import { episodePages } from './episode-pages';
import { guestProfiles, guestsLastmod } from './guest-pages';
import { topicHubs, topicsLastmod } from './topics';
import { isCalendarDate } from './hub-utils';
import { publishedArticles, articlesIndexable, articlesLastmod, guestPageLastmod, topicPageLastmod } from './articles';

// One registry for every indexable page. The sitemap, llms.txt and llms-full.txt are
// generated from it at build time. Any .astro route that is missing here is still
// picked up by `discoveredRoutes()` so a new page never silently drops out of the sitemap.
export interface SitePage { path:string; name:string; summary:string; title:string; description:string; markdown:string; lastmod:string; text:()=>string; }
const latest=(...dates:string[])=>dates.filter(Boolean).sort().at(-1)!;
// Real content dates only, never the build time: the homepage and archive change when
// their own copy changes (pageDates) or when any episode page they list changes.
const newestEpisodeChange=latest(episodes[0].dateTime,...episodePages.map(p=>p.lastmod));
export const homeTitle='Chill with R2: Live Crypto Podcast and Robinhood Chain';
export const homeDescription=SITE_DESCRIPTION;
export const partnersTitle='Partner with CR2 | Chill with R2 crypto livestream';
export const partnersDescription='Partner with CR2 and Chill with R2: live shows every Tuesday and Thursday, posts five days a week, live product testing, 800k+ X views on CR2 posts (Sep to Nov 2026) and an audience of founders, investors and builders.';
export const communityTitle='Join the CR2 community | Chill with R2';
export const communityDescription='Join the CR2 community: watch Chill with R2 live every Tuesday and Thursday at 15:00 UTC, and stay with the show on YouTube, State of Blocks, GreenFeed, Mosh Pit and Gypsy Traders.';
export const ycvTitle='Young Crypto Voices | Chill with R2';
export const ycvDescription='Young Crypto Voices on Chill with R2: conversations with young founders, builders and traders, live Tuesday and Thursday at 15:00 UTC.';
export const episodesTitle='Chill with R2 episodes: replays, chapters and show notes';
export const episodesDescription='Find the latest replay, or browse Chill with R2 episodes on Robinhood Chain, tokenised stocks and crypto markets. Each episode has chapters and show notes. Live Tuesday and Thursday at 15:00 UTC.';
export const bookTitle='Book a spot | Chill with R2';
export const bookDescription='Book a guest spot on Chill with R2. Guest slots are live every Tuesday and Thursday at 15:20 UTC. Tell us what you are building and we reply with a booking link if it is a fit.';
export const liveTitle='Next live show | Chill with R2';
export const liveDescription='Chill with R2 is live Tuesday and Thursday at 15:00 UTC. Open the livestream while the show is on, or watch the latest episode.';
export const sitePages:SitePage[]=[
  {path:'/',name:'CR2 homepage',summary:'The show, latest broadcasts, every episode with its YouTube or X replay, hosts and guest booking.',title:homeTitle,description:homeDescription,markdown:'/index.md',lastmod:latest(pageDates.home,newestEpisodeChange),text:homeMarkdown},
  {path:'/episodes/',name:'Every episode',summary:'Every Chill with R2 episode, newest first, with links to the episode page and the YouTube or X replay.',title:episodesTitle,description:episodesDescription,markdown:'/episodes/index.md',lastmod:latest(pageDates.episodes,newestEpisodeChange),text:episodesMarkdown},
  {path:'/community/',name:'CR2 community',summary:'How to join: the weekly schedule, YouTube, State of Blocks, GreenFeed, Mosh Pit, Gypsy Traders, and Young Crypto Voices.',title:communityTitle,description:communityDescription,markdown:'/community/index.md',lastmod:pageDates.community,text:communityMarkdown},
  {path:'/young-crypto-voices/',name:'Young Crypto Voices',summary:'Young Crypto Voices, a Chill with R2 series of conversations with young founders, builders and traders.',title:ycvTitle,description:ycvDescription,markdown:'/young-crypto-voices/index.md',lastmod:pageDates.ycv,text:ycvMarkdown},
  {path:'/book/',name:'Book a spot',summary:'Request a guest spot on Chill with R2. Slots are Tuesday and Thursday at 15:20 UTC.',title:bookTitle,description:bookDescription,markdown:'/book/index.md',lastmod:pageDates.book,text:bookMarkdown},
  {path:'/partners/',name:'Partner with CR2',summary:'Partnerships: audience, reach, formats, guests and measurement notes.',title:partnersTitle,description:partnersDescription,markdown:'/partners/index.md',lastmod:pageDates.partners,text:partnersMarkdown},
  {path:'/live/',name:'Next live show',summary:'Live Tuesday and Thursday at 15:00 UTC, with the latest episode when the show is off air.',title:liveTitle,description:liveDescription,markdown:'/live/index.md',lastmod:pageDates.live,text:liveMarkdown}
];
// Episode pages (one per synced src/content/episodes/ep-XX.json), newest first.
sitePages.push(...episodePages.map(p=>({path:p.path,name:`Episode ${p.number}: ${p.episode.title}`,summary:p.description,title:p.title,description:p.description,markdown:p.path+'index.md',lastmod:p.lastmod,text:()=>episodeMarkdown(p)})));
// Guest profiles and topic hubs: lastmod is the latest of the hub copy's publication or edit date
// (pageDates and each hub's updated date), the episodes they list and the guides linked from them.
export const guestsTitle='Chill with R2 guests: founders, builders and traders on CR2';
export const guestsDescription=`Every guest on Chill with R2: ${guestProfiles.length} founders, builders, marketers and traders, each with their role and every CR2 episode they have been on.`;
export const topicsTitle='Chill with R2 topics: Robinhood Chain, AI, markets and more';
export const topicsDescription=`Browse Chill with R2 by topic: ${topicHubs.length} recurring themes, from Robinhood Chain and tokenised stocks to AI agents, macro and crypto marketing.`;
export const articlesTitle='Chill with R2 articles: lessons from the show';
export const articlesDescription='Articles written from Chill with R2 episodes and guest insights, each linked to its source episode, with chapters to watch the full conversation.';
sitePages.push(
  {path:'/guests/',name:'Guests',summary:'Every Chill with R2 guest, with their role and every episode they are on.',title:guestsTitle,description:guestsDescription,markdown:'/guests/index.md',lastmod:guestsLastmod,text:guestsMarkdown},
  ...guestProfiles.map(g=>({path:g.path,name:`Guest: ${g.name} (@${g.handle})`,summary:g.description,title:g.title,description:g.description,markdown:g.path+'index.md',lastmod:guestPageLastmod(g),text:()=>guestMarkdown(g)})),
  {path:'/topics/',name:'Topics',summary:'The recurring themes on Chill with R2, each with every matching episode and guest.',title:topicsTitle,description:topicsDescription,markdown:'/topics/index.md',lastmod:topicsLastmod,text:topicsMarkdown},
  ...topicHubs.map(t=>({path:t.path,name:`Topic: ${t.name}`,summary:t.description,title:t.title,description:t.description,markdown:t.path+'index.md',lastmod:topicPageLastmod(t),text:()=>topicMarkdown(t)}))
);
// Guides: only published articles, and /articles/ only once one is published. Drafts never appear here.
if(articlesIndexable) sitePages.push(
  {path:'/articles/',name:'Articles',summary:'Articles written from Chill with R2 episodes and guest insights.',title:articlesTitle,description:articlesDescription,markdown:'/articles/index.md',lastmod:articlesLastmod!,text:articlesMarkdown},
  ...publishedArticles.map(a=>({path:a.path,name:`Article: ${a.title}`,summary:a.description,title:a.seoTitle,description:a.description,markdown:a.path+'index.md',lastmod:a.lastmod,text:()=>articleMarkdown(a)}))
);
// Every lastmod ends up in the sitemap and in JSON-LD dateModified, so each must be a real
// calendar date: a typo such as 2026-12-32 fails the build instead of shipping.
for(const p of sitePages) if(p.lastmod&&!isCalendarDate(p.lastmod)) throw new Error(`[pages] ${p.path}: lastmod "${p.lastmod}" is not a real YYYY-MM-DD date`);
export const pageByPath=(path:string)=>sitePages.find(p=>p.path===path)!;

// Every static .astro route in src/pages, excluding the 404 page and dynamic routes.
// /about/ and /sponsors/ are noindex redirects to /partners/, so they are excluded too.
// /privacy/ is noindex (low-visibility uploader policy), so it is excluded too.
// /articles/ is noindex until a guide is published, so it is excluded until then.
const routeFiles=Object.keys(import.meta.glob('../pages/**/*.astro'));
export function discoveredRoutes(){
  return routeFiles.filter(f=>!/\/404\.astro$|\/privacy\.astro$|\/(about|sponsors)\/index\.astro$|\[/.test(f)&&(articlesIndexable||!/\/articles\/index\.astro$/.test(f))).map(f=>{
    const route=f.replace(/^\.\.\/pages/,'').replace(/\.astro$/,'').replace(/\/index$/,'');
    return route===''?'/':route+'/';
  });
}
export function indexablePages(){
  const extra=discoveredRoutes().filter(r=>!sitePages.some(p=>p.path===r));
  return [...sitePages.map(p=>({path:p.path,lastmod:p.lastmod as string|undefined})),...extra.map(path=>({path,lastmod:undefined}))];
}
export const pageUrl=(path:string)=>new URL(path,SITE_URL).href;
