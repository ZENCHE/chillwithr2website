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
