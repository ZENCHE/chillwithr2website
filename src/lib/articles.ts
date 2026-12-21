import { z } from 'astro/zod';
import { episodePage, youtubeWatch, clock, type EpisodePage } from './episode-pages';
import { topicBySlug, type TopicHub } from './topics';
import { guestByHandle, type GuestProfile } from './guest-pages';
import { hasDash, isPublished, normaliseHandle, toSeconds } from './hub-utils';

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
// Test fixtures are only read when CR2_ARTICLE_FIXTURES=1 (tests/hubs-build.test.mjs). Never set it in CI or deploys.
const fixtures=import.meta.glob<unknown>('../../tests/fixtures/articles/*.json',{eager:true,import:'default'});
const env=(globalThis as {process?:{env?:Record<string,string|undefined>}}).process?.env??{};
export const PREVIEW_DRAFTS=env.CR2_PREVIEW_DRAFTS==='1';
const USE_FIXTURES=env.CR2_ARTICLE_FIXTURES==='1';

const text=(max:number)=>z.string().trim().min(1).max(max).refine(s=>!hasDash(s),'contains an em dash or en dash');
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/,'must be a YYYY-MM-DD date');
const time=z.string().regex(/^(\d{1,2}:)?\d{1,2}:\d{2}$/,'must be a chapter time like 25:38 or 1:06:13');
export const articleFileSchema=z.object({
  slug:z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/,'must be lowercase-kebab-case'),
  status:z.enum(['published','draft']),
  title:text(110),
  seo_title:text(90),
  meta_description:text(170),
  dek:text(400),
  episode:z.string().regex(/^\d{2}$/,'must be a two digit episode number like "21"'),
  published:date.nullable().optional(),
  updated:date,
  key_points:z.array(text(300)).min(2).max(6),
  sections:z.array(z.object({
    heading:text(100),
    // Optional chapter start time from the source episode. It must be a real chapter.
    chapter:time.optional(),
    // Short paragraphs only. Long blocks of speech belong in the replay, not here.
    body:z.array(text(900)).min(1).max(4)
  }).strict()).min(2).max(10),
  topics:z.array(z.string()).min(1),
  guests:z.array(z.string().regex(/^@?[A-Za-z0-9_]{1,15}$/,'must be an X handle')).default([])
}).strict().refine(a=>a.status!=='published'||!!a.published,{message:'a published article needs a published date',path:['published']});

export interface ArticleSection { heading:string; body:string[]; chapter?:{seconds:number;label:string;href:string}; }
export interface Article {
  slug:string; status:'published'|'draft'; path:string; title:string; seoTitle:string; description:string; dek:string;
  episode:EpisodePage; youtubeId?:string; published?:string; updated:string; lastmod:string;
  keyPoints:string[]; sections:ArticleSection[]; topics:TopicHub[]; guests:GuestProfile[];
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
  const youtubeId=page.youtubeId??page.parts?.find(pt=>pt.youtubeId)?.youtubeId;
  const sections=d.sections.map(s=>{
    if(!s.chapter) return {heading:s.heading,body:s.body};
    const seconds=toSeconds(s.chapter);
    if(!chapters.some(c=>c.seconds===seconds)) fail(`section "${s.heading}" points at ${s.chapter}, which is not a chapter of Episode ${d.episode}`);
    const label=clock(seconds);
    // Split episodes: link the part that holds the chapter, on YouTube when it has a video.
    const partIndex=page.parts?.findIndex(pt=>pt.chapters.some(c=>c.seconds===seconds))??-1;
    const part=partIndex>=0?page.parts![partIndex]:undefined;
    const href=part?(part.youtubeId?`${youtubeWatch(part.youtubeId)}&t=${seconds}s`:`${page.path}#chapters-${partIndex+1}`):(youtubeId?`${youtubeWatch(youtubeId)}&t=${seconds}s`:`${page.path}#chapters`);
    return {heading:s.heading,body:s.body,chapter:{seconds,label,href}};
  });
  const topics=d.topics.map(t=>topicBySlug(t)??fail(`topic "${t}" is not a topic hub in src/lib/topics.ts`));
  const onEpisode=new Set(page.guests.map(g=>normaliseHandle(g.handle)));
  const guests=d.guests.map(h=>{
    if(!onEpisode.has(normaliseHandle(h))) fail(`guest ${h} is not on Episode ${d.episode}`);
    return guestByHandle(h)??fail(`guest ${h} has no guest profile`);
  });
  const published=d.published??undefined;
  return {slug:d.slug,status:d.status,path:`/articles/${d.slug}/`,title:d.title,seoTitle:d.seo_title,description:d.meta_description,dek:d.dek,
    episode:page,youtubeId,published,updated:d.updated,lastmod:[published??'',d.updated].sort().at(-1)!,keyPoints:d.key_points,sections,topics,guests};
}

function build(){
  const list=Object.entries({...raw,...(USE_FIXTURES?fixtures:{})}).map(([f,d])=>parse(f,d));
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
