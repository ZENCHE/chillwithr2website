import { z } from 'astro/zod';
import { hasDash, isCalendarDate } from './hub-utils.ts';

// Schema for src/content/articles/<slug>.json. Kept free of Vite-only imports (import.meta.glob)
// so tests/article-schema.test.mjs can load it directly with node --experimental-strip-types.
const text=(max:number)=>z.string().trim().min(1).max(max).refine(s=>!hasDash(s),'contains an em dash or en dash');
// A real calendar date: the format check alone would let 2026-12-32 into the sitemap and JSON-LD.
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/,'must be a YYYY-MM-DD date').refine(isCalendarDate,'must be a real calendar date');
const time=z.string().regex(/^(\d{1,2}:)?\d{1,2}:\d{2}$/,'must be a chapter time like 25:38 or 1:06:13');
export const articleFileSchema=z.object({
  slug:z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/,'must be lowercase-kebab-case'),
  status:z.enum(['published','draft']),
  title:text(110),
  seo_title:text(90),
  meta_description:text(170),
  dek:text(400),
  episode:z.string().regex(/^\d{2}$/,'must be a two digit episode number like "21"'),
  // Optional part number (1 or 2) for a split episode, so the embedded replay is the part the article covers.
  part:z.number().int().min(1).max(2).optional(),
  published:date.nullable().optional(),
  updated:date,
  // Optional opening paragraphs that come before the first section heading.
  intro:z.array(text(900)).min(1).max(6).optional(),
  key_points:z.array(text(300)).min(2).max(6),
  sections:z.array(z.object({
    heading:text(100),
    // Optional chapter start time from the source episode. It must be a real chapter.
    chapter:time.optional(),
    // Short paragraphs only. Long blocks of speech belong in the replay, not here.
    body:z.array(text(900)).min(1).max(4)
  }).strict()).min(2).max(10),
  // Optional source line shown at the end, e.g. "From Chill with R2 Episode 18, Part 1, ...".
  credit:text(300).optional(),
  // Optional hero image for the guide: a file under public/articles/images/, shown under the dek,
  // used as the /articles/ thumbnail, og:image and JSON-LD image. The build fails if the file is missing
  // (checked in src/lib/articles.ts, which can read the filesystem).
  hero_image:z.object({
    src:z.string().regex(/^\/articles\/images\/[a-z0-9][a-z0-9._-]*\.(webp|png|jpe?g|avif)$/,'must be a path under /articles/images/ such as /articles/images/<slug>.webp'),
    alt:text(200),
    width:z.number().int().positive().max(10000).optional(),
    height:z.number().int().positive().max(10000).optional()
  }).strict().optional(),
  topics:z.array(z.string()).min(1),
  guests:z.array(z.string().regex(/^@?[A-Za-z0-9_]{1,15}$/,'must be an X handle')).default([])
}).strict().refine(a=>a.status!=='published'||!!a.published,{message:'a published article needs a published date',path:['published']});
