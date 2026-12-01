import { episodes } from '../data';
import { SITE_URL, SITE_DESCRIPTION, pageDates } from '../site-config';
import { homeMarkdown, partnersMarkdown, communityMarkdown, episodeMarkdown, episodesMarkdown, ycvMarkdown, toolsMarkdown, liveMarkdown } from './discovery';
import { episodePages } from './episode-pages';

// One registry for every indexable page. The sitemap, llms.txt and llms-full.txt are
// generated from it at build time. Any .astro route that is missing here is still
// picked up by `discoveredRoutes()` so a new page never silently drops out of the sitemap.
export interface SitePage { path:string; name:string; summary:string; title:string; description:string; markdown:string; lastmod:string; text:()=>string; }
const latest=(...dates:string[])=>dates.sort().at(-1)!;
export const homeTitle='Chill with R2: crypto, finance and tech podcasts';
export const homeDescription=SITE_DESCRIPTION;
export const toolsTitle='Tools we mention on CR2 | Chill with R2';
export const toolsDescription='Partners and tools mentioned on Chill with R2, with paid partners and referral links labelled in plain English. Not financial advice.';
export const liveTitle='Next live show | Chill with R2';
export const liveDescription='Chill with R2, hosted by R2D2 and ChillPill, goes live every Tuesday and Thursday at 15:00 UTC. See the next show, or open the latest episode.';
export const partnersTitle='Partner with CR2 | Chill with R2 crypto livestream';
export const partnersDescription='Partner with CR2 and Chill with R2: live shows every Tuesday and Thursday, posts five days a week, live product testing, 800k+ X views on CR2 posts (Sep to Nov 2026) and an audience of founders, investors and builders.';
export const communityTitle='Join the CR2 community | Chill with R2';
export const communityDescription='Join the CR2 community: watch Chill with R2 live every Tuesday and Thursday at 15:00 UTC, and stay with the show on YouTube, State of Blocks, GreenFeed, Mosh Pit and Gypsy Traders.';
export const ycvTitle='Young Crypto Voices | Chill with R2';
export const ycvDescription='Young Crypto Voices on Chill with R2: conversations with young founders, builders and traders, live Tuesday and Thursday at 15:00 UTC.';
export const episodesTitle='Every Chill with R2 episode | CR2';
export const episodesDescription='Every Chill with R2 episode, newest first: titles, dates, guests and a link to the episode page. Full replays are on YouTube when a video is public, otherwise on X. The show is live Tuesday and Thursday at 15:00 UTC.';
export const sitePages:SitePage[]=[
  {path:'/',name:'CR2 homepage',summary:'The show, latest broadcasts, every episode with its YouTube or X replay, hosts and guest booking.',title:homeTitle,description:homeDescription,markdown:'/index.md',lastmod:latest(pageDates.home,episodes[0].dateTime),text:homeMarkdown},
  {path:'/episodes/',name:'Every episode',summary:'Every Chill with R2 episode, newest first, with links to the episode page and the YouTube or X replay.',title:episodesTitle,description:episodesDescription,markdown:'/episodes/index.md',lastmod:latest(pageDates.episodes,episodes[0].dateTime),text:episodesMarkdown},
  {path:'/community/',name:'CR2 community',summary:'How to join: the weekly schedule, YouTube, State of Blocks, GreenFeed, Mosh Pit, Gypsy Traders, and Young Crypto Voices.',title:communityTitle,description:communityDescription,markdown:'/community/index.md',lastmod:pageDates.community,text:communityMarkdown},
  {path:'/young-crypto-voices/',name:'Young Crypto Voices',summary:'Young Crypto Voices, a Chill with R2 series of conversations with young founders, builders and traders.',title:ycvTitle,description:ycvDescription,markdown:'/young-crypto-voices/index.md',lastmod:pageDates.ycv,text:ycvMarkdown},
  {path:'/partners/',name:'Partner with CR2',summary:'Partnerships: audience, reach, formats, guests and measurement notes.',title:partnersTitle,description:partnersDescription,markdown:'/partners/index.md',lastmod:pageDates.partners,text:partnersMarkdown},
  {path:'/tools/',name:'Tools we mention',summary:'Partners and tools mentioned on Chill with R2, with paid partners and referral links labelled in plain English.',title:toolsTitle,description:toolsDescription,markdown:'/tools/index.md',lastmod:pageDates.tools,text:toolsMarkdown},
  {path:'/live/',name:'Next live show',summary:'Countdown to the next Chill with R2 livestream, Tuesday and Thursday at 15:00 UTC, plus the latest episode.',title:liveTitle,description:liveDescription,markdown:'/live.md',lastmod:pageDates.live,text:liveMarkdown}
];
// Episode pages (one per synced src/content/episodes/ep-XX.json), newest first.
sitePages.push(...episodePages.map(p=>({path:p.path,name:`Episode ${p.number}: ${p.episode.title}`,summary:p.description,title:p.title,description:p.description,markdown:p.path+'index.md',lastmod:p.episode.dateTime,text:()=>episodeMarkdown(p)})));
export const pageByPath=(path:string)=>sitePages.find(p=>p.path===path)!;

// Every static .astro route in src/pages, excluding the 404 page and dynamic routes.
// /about/ and /sponsors/ are noindex redirects to /partners/, so they are excluded too.
const routeFiles=Object.keys(import.meta.glob('../pages/**/*.astro'));
export function discoveredRoutes(){
  return routeFiles.filter(f=>!/\/404\.astro$|\/(about|sponsors)\/index\.astro$|\[/.test(f)).map(f=>{
    const route=f.replace(/^\.\.\/pages/,'').replace(/\.astro$/,'').replace(/\/index$/,'');
    return route===''?'/':route+'/';
  });
}
export function indexablePages(){
  const extra=discoveredRoutes().filter(r=>!sitePages.some(p=>p.path===r));
  return [...sitePages.map(p=>({path:p.path,lastmod:p.lastmod as string|undefined})),...extra.map(path=>({path,lastmod:undefined}))];
}
export const pageUrl=(path:string)=>new URL(path,SITE_URL).href;
