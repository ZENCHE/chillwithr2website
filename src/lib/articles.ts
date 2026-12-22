import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { episodePage, chapterHref, clock, type EpisodePage } from './episode-pages';
import { topicBySlug, type TopicHub } from './topics';
import { guestByHandle, type GuestProfile } from './guest-pages';
import { isPublished, latestDate, normaliseHandle, partForChapters, toSeconds } from './hub-utils';
import { articleFileSchema } from './article-schema';
export { articleFileSchema };

// Show grounded articles and guides: src/content/articles/<slug>.json.
// Each article is written from one episode's verified show notes (summary, takeaways and
// chapters in src/content/episodes/ep-XX.json). Raw transcripts are never published: the
// schema is strict, so a transcript field fails the build, and paragraphs are capped.
//
// Publishing pipeline:
//   status "draft"      never built in a normal build, never listed, never in the sitemap or llms.txt.
//                       Set CR2_PREVIEW_DRAFTS=1 to build drafts locally (noindex, with a draft banner) for review.
//   status "published"  needs a published date; built, listed, indexed and added to the sitemap.
// /articles/ itself stays noindex and out of the sitemap until at least one article is published.
const raw=import.meta.glob<unknown>('../content/articles/*.json',{eager:true,import:'default'});
// Test fixtures (tests/fixtures/articles/<set>/*.json) are only read when CR2_ARTICLE_FIXTURES names a
// set, for tests/hubs-build.test.mjs. The set then replaces src/content/articles entirely, so each
// fixture build is isolated from whatever is in production. Never set it in CI or deploys.
const fixtures=import.meta.glob<unknown>('../../tests/fixtures/articles/*/*.json',{eager:true,import:'default'});
const env=(globalThis as {process?:{env?:Record<string,string|undefined>}}).process?.env??{};
export const PREVIEW_DRAFTS=env.CR2_PREVIEW_DRAFTS==='1';
const FIXTURE_SET=(env.CR2_ARTICLE_FIXTURES??'').trim();
if(FIXTURE_SET&&!/^[a-z0-9-]+$/.test(FIXTURE_SET)) throw new Error(`[articles] CR2_ARTICLE_FIXTURES must name a fixture set folder, got "${FIXTURE_SET}"`);
const fixtureSet=FIXTURE_SET?Object.fromEntries(Object.entries(fixtures).filter(([f])=>f.split('/').at(-2)===FIXTURE_SET)):{};
if(FIXTURE_SET&&!Object.keys(fixtureSet).length) throw new Error(`[articles] no fixtures in tests/fixtures/articles/${FIXTURE_SET}/`);

export interface ArticleSection { heading:string; body:string[]; chapter?:{seconds:number;label:string;href:string}; }
export interface ArticleHeroImage { src:string; alt:string; width?:number; height?:number }
export interface Article {
  slug:string; status:'published'|'draft'; path:string; title:string; seoTitle:string; description:string; dek:string;
  episode:EpisodePage; youtubeId?:string; published?:string; updated:string; lastmod:string;
  intro:string[]; keyPoints:string[]; sections:ArticleSection[]; credit?:string; topics:TopicHub[]; guests:GuestProfile[]; heroImage?:ArticleHeroImage;
}

function parse(file:string,data:unknown):Article{
  const name=file.split('/').pop()!;
  const fail=(msg:string):never=>{throw new Error(`[articles] ${name}: ${msg}`);};
  const parsed=articleFileSchema.safeParse(data);
  if(!parsed.success) fail('invalid data\n'+parsed.error.issues.map(i=>`  - ${i.path.join('.')||'(root)'}: ${i.message}`).join('\n'));
  const d=parsed.data!;
  if(name!==`${d.slug}.json`) fail(`file name must be ${d.slug}.json`);
  const page=episodePage(d.episode)??fail(`Episode ${d.episode} has no episode page; articles must be grounded in a published episode`);
  if(d.published&&d.published<page.episode.dateTime) fail(`published ${d.published} is before the show date ${page.episode.dateTime}`);
  if(d.published&&d.updated<d.published) fail(`updated ${d.updated} is before published ${d.published}`);
  if(d.updated<page.episode.dateTime) fail(`updated ${d.updated} is before the show date ${page.episode.dateTime}`);
  const chapters=[...page.chapters,...(page.parts??[]).flatMap(pt=>pt.chapters)];
  const cited=d.sections.flatMap(s=>s.chapter?[toSeconds(s.chapter)]:[]);
  // Split episodes: embed the part that holds the cited chapters (most of them; ties go to the
  // first cited), not blindly Part 1. Falls back to the first part with a video.
  if(d.part!==undefined&&(!page.parts||d.part>page.parts.length)) fail(`part ${d.part} does not exist on Episode ${d.episode}`);
  const citedPart=d.part!==undefined&&page.parts?d.part-1:page.parts?partForChapters(page.parts,cited):-1;
  const youtubeId=page.youtubeId??(citedPart>=0?page.parts![citedPart].youtubeId:undefined)??page.parts?.find(pt=>pt.youtubeId)?.youtubeId;
  const sections=d.sections.map(s=>{
    if(!s.chapter) return {heading:s.heading,body:s.body};
    const seconds=toSeconds(s.chapter);
    if(!chapters.some(c=>c.seconds===seconds)) fail(`section "${s.heading}" points at ${s.chapter}, which is not a chapter of Episode ${d.episode}`);
    const label=clock(seconds);
    // Split episodes: link the part that holds the chapter (the cited part first, when times repeat across parts).
    const partIndex=page.parts?(citedPart>=0&&page.parts[citedPart].chapters.some(c=>c.seconds===seconds)?citedPart:page.parts.findIndex(pt=>pt.chapters.some(c=>c.seconds===seconds))):-1;
    return {heading:s.heading,body:s.body,chapter:{seconds,label,href:chapterHref(page,seconds,partIndex)}};
  });
  const topics=d.topics.map(t=>topicBySlug(t)??fail(`topic "${t}" is not a topic hub in src/lib/topics.ts`));
  const onEpisode=new Set(page.guests.map(g=>normaliseHandle(g.handle)));
  const guests=d.guests.map(h=>{
    if(!onEpisode.has(normaliseHandle(h))) fail(`guest ${h} is not on Episode ${d.episode}`);
    return guestByHandle(h)??fail(`guest ${h} has no guest profile`);
  });
  // Hero image: the file must exist in public/, otherwise the build fails rather than shipping a broken image.
  let heroImage:ArticleHeroImage|undefined;
  if(d.hero_image){
    const file=join(process.cwd(),'public',d.hero_image.src);
    if(!existsSync(file)) fail("hero_image "+d.hero_image.src+" is missing: expected the file at public"+d.hero_image.src);
    heroImage={src:d.hero_image.src,alt:d.hero_image.alt,...(d.hero_image.width?{width:d.hero_image.width}:{}),...(d.hero_image.height?{height:d.hero_image.height}:{})};
  }
  const published=d.published??undefined;
  return {slug:d.slug,status:d.status,path:`/articles/${d.slug}/`,title:d.title,seoTitle:d.seo_title,description:d.meta_description,dek:d.dek,
    episode:page,youtubeId,published,updated:d.updated,lastmod:[published??'',d.updated].sort().at(-1)!,intro:d.intro??[],keyPoints:d.key_points,sections,credit:d.credit,topics,guests,...(heroImage?{heroImage}:{})};
}

function build(){
  const list=Object.entries(FIXTURE_SET?fixtureSet:raw).map(([f,d])=>parse(f,d));
  const seen=new Set<string>();
  for(const a of list){if(seen.has(a.slug)) throw new Error(`[articles] duplicate slug ${a.slug}`);seen.add(a.slug);}
  return list.sort((a,b)=>(b.published??b.updated).localeCompare(a.published??a.updated)||a.slug.localeCompare(b.slug));
}
export const articles=build();
export const publishedArticles=articles.filter(a=>isPublished(a));
export const draftArticles=articles.filter(a=>!isPublished(a));
/** Article routes for this build: published always, drafts only in a local preview build. */
export const articleRoutes=PREVIEW_DRAFTS?articles:publishedArticles;
/** /articles/ is indexable, listed and in the sitemap only once something is published. */
export const articlesIndexable=publishedArticles.length>0;
export const articlesLastmod=publishedArticles.map(a=>a.lastmod).sort().at(-1);
export const articlesForEpisode=(number:string)=>publishedArticles.filter(a=>a.episode.number===number);
export const articlesForGuest=(handle:string)=>publishedArticles.filter(a=>a.guests.some(g=>normaliseHandle(g.handle)===normaliseHandle(handle)));
export const articlesForTopic=(slug:string)=>publishedArticles.filter(a=>a.topics.some(t=>t.slug===slug));
export const isPublishedArticle=(a:Article)=>isPublished(a);

// Guest and topic pages list the guides published from them, so a guide's publication is a
// real content change for those pages: their lastmod is the latest of their own date and that.
export const guestPageLastmod=(g:GuestProfile)=>latestDate(g.lastmod,...articlesForGuest(g.handle).map(a=>a.published));
export const topicPageLastmod=(t:TopicHub)=>latestDate(t.lastmod,...articlesForTopic(t.slug).map(a=>a.published));
