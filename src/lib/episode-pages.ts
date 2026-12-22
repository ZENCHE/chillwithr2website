import { z } from 'astro/zod';
import { episodes, guests, hosts, type Episode } from '../data';
// ISO 8601 runtimes from the trimmed YouTube files, copied here so the GitHub Pages build can read them.
import durations from './youtube-durations.json';
import { ukSpelling as uk } from './hub-utils';

// Episode pages are generated from src/content/episodes/ep-XX.json (synced by
// scripts/sync-episodes.mjs). No transcripts are published. Every file is validated here at build time; any bad
// field throws and stops the build with the file name and the failing path.
const raw=import.meta.glob<unknown>('../content/episodes/ep-*.json',{eager:true,import:'default'});

const noEmDash=(s:string)=>!/[—–]/.test(s);
const text=(max:number)=>z.string().trim().min(1).max(max).refine(noEmDash,'contains an em-dash or en-dash');
const handle=z.string().trim().regex(/^@?[A-Za-z0-9_]{1,15}$/,'must be an X handle');
const time=z.union([z.string().trim().regex(/^(\d{1,2}:)?\d{1,2}:\d{2}$/,'must be HH:MM:SS or MM:SS'),z.number().nonnegative()]);
const chapter=z.object({time:time.optional(),start:time.optional(),timestamp:time.optional(),title:text(140)}).refine(c=>c.time??c.start??c.timestamp,'needs time');
// A YouTube video ID is exactly 11 characters from A-Z, a-z, 0-9, '_' and '-' (not a URL).
const youtubeIdField=z.string().trim().regex(/^[A-Za-z0-9_-]{11}$/,'must be an 11-character YouTube video ID (the part after watch?v=), not a URL');
const guest=z.union([handle,z.object({handle,name:text(80).optional(),role:text(160).optional()})]);
const partSchema=z.object({
  label:text(20),
  title:text(140),
  summary:text(600),
  youtube_id:youtubeIdField.nullable().optional(),
  duration:z.string().regex(/^PT(?:\d+H)?(?:\d+M)?(?:\d+S)?$/,'must be an ISO 8601 duration like PT1H4M58S').optional(),
  takeaways:z.array(text(400)).min(4,'needs 4 or 5 takeaways').max(5,'needs 4 or 5 takeaways'),
  chapters:z.array(chapter).min(1),
  // Optional short, sourced answer shown above this part's chapters. time must be one of the part's chapter times.
  key_answer:z.object({question:text(120),answer:text(400),time}).optional(),
  // A hosts-only part (no guest segment) can leave this empty.
  guests:z.array(handle)
});
export const episodePageSchema=z.object({
  slug:z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/,'must be lowercase-kebab-case'),
  seo_title:text(90),
  meta_description:text(320),
  summary:text(600),
  takeaways:z.array(text(400)).min(4,'needs 4 or 5 takeaways').max(5,'needs 4 or 5 takeaways').optional(),
  chapters:z.array(chapter).min(1).optional(),
  // Optional: split episodes (one page, one section per YouTube video). Replaces the top-level takeaways and chapters.
  parts:z.array(partSchema).min(2).max(4).optional(),
  guests:z.array(guest).optional(),
  topics:z.array(text(60)).min(1),
  community_line:text(400),
  community_url:z.string().regex(/^https:\/\/\S+$/,'must be an https URL').optional(),
  community_cta:text(60).optional(),
  youtube_id:youtubeIdField.nullable().optional(),
  youtubeId:youtubeIdField.nullable().optional(),
  episode:z.union([z.string(),z.number()]).optional(),
  // Last real content change (UTC date), set by the sync and auto-embed. Feeds the sitemap lastmod.
  updated:z.string().regex(/^\d{4}-\d{2}-\d{2}$/,'must be a YYYY-MM-DD date').optional(),
  number:z.union([z.string(),z.number()]).optional(),
  // Optional companion blocks. Omit them until the post-show notes are verified. Do not invent them.
  timestamped_takeaways:z.array(z.object({
    timestamp:z.string().trim().regex(/^\d{1,2}:\d{2}$/,'must be MM:SS'),
    seconds:z.number().int().nonnegative(),
    headline:text(75),
    summary:text(180),
    speakerHandle:handle
  }).refine(t=>toSeconds(t.timestamp)===t.seconds,'seconds must match timestamp')).length(5).optional(),
  links_mentioned:z.array(z.object({
    label:text(80),
    url:z.string().trim().refine(v=>v.startsWith('/')||/^https:\/\/\S+$/.test(v),'must be a site path or https URL'),
    category:z.enum(['Guest project','Tool / Data','Partner offer','Community']),
    disclosureNote:text(200).optional()
  })).max(12).optional(),
  transcript:z.string().trim().min(1).max(80000).refine(noEmDash,'contains an em-dash or en-dash').optional()
}).refine(d=>d.parts||(d.takeaways&&d.chapters),{message:'needs takeaways and chapters, or parts',path:['parts']}).refine(d=>!(d.youtube_id&&d.youtubeId&&d.youtube_id!==d.youtubeId),{message:'youtube_id and youtubeId disagree; keep one',path:['youtubeId']});

// Guard: names that must never appear on the site are checked by hash, so the
// names themselves are not stored in this public repo.
const blocked=new Set(['e05bf0c','b71f3f74','e1dc3f2']);
const fnv=(w:string)=>{let h=0x811c9dc5;for(const c of w){h^=c.charCodeAt(0);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16);};
const blockedWord=(s:string)=>(s.toLowerCase().match(/[a-z]+/g)??[]).find(w=>blocked.has(fnv(w)));

const toSeconds=(t:string|number)=>typeof t==='number'?Math.floor(t):t.split(':').map(Number).reduce((a,n)=>a*60+n,0);
export const clock=(sec:number)=>{const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return (h?`${h}:${String(m).padStart(2,'0')}`:`${m}`)+`:${String(s).padStart(2,'0')}`;};

export const youtubeWatch=(id:string)=>`https://www.youtube.com/watch?v=${id}`;
export const youtubeEmbed=(id:string)=>`https://www.youtube-nocookie.com/embed/${id}`;
export const youtubeThumb=(id:string)=>`https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const durationIso=(number:string)=>{const iso=(durations as Record<string,string>)[number];return typeof iso==='string'&&/^PT(?:\d+H)?(?:\d+M)?(?:\d+S)?$/.test(iso)?iso:undefined;};
export const durationSeconds=(iso:string)=>{const m=iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);return m?(Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0)):undefined;};
// Split episodes keep their YouTube IDs on the parts; the replay link then uses Part 1.
export function replayLink(e:Episode){const p=episodePage(e.number);const id=p?.youtubeId??p?.parts?.find(pt=>pt.youtubeId)?.youtubeId;return id?{url:youtubeWatch(id),label:'Watch on YouTube',youtube:true as const}:{url:e.url,label:'Watch the replay on X',youtube:false as const};}

const bare=(h:string)=>h.replace(/^@/,'');

export interface TimestampedTakeaway { timestamp:string; seconds:number; headline:string; summary:string; speakerHandle:string; }
export interface LinkMentioned { label:string; url:string; category:string; disclosureNote?:string; }
export interface KeyAnswer { question:string; answer:string; seconds:number; label:string; }
export interface EpisodePart { label:string; title:string; summary:string; youtubeId?:string; durationIso?:string; keyAnswer?:KeyAnswer; takeaways:string[]; chapters:{seconds:number;label:string;title:string}[]; guests:{handle:string;name:string;role?:string;url:string}[]; }
export interface EpisodePage {
  number:string; episode:Episode; path:string; title:string; description:string; summary:string;
  takeaways:string[]; chapters:{seconds:number;label:string;title:string}[];
  guests:{handle:string;name:string;role?:string;url:string}[]; topics:string[]; communityLine:string; communityUrl?:string; communityCta?:string;
  youtubeId?:string; durationIso?:string;
  // Latest of the show date and the last content change, for sitemap lastmod.
  lastmod:string;
  timestampedTakeaways?:TimestampedTakeaway[];
  linksMentioned?:LinkMentioned[];
  transcript?:string;
  parts?:EpisodePart[];
}
// Every piece of show notes copy is normalised to UK spelling here, once, so episode pages, the
// archive, structured data (WebPage, VideoObject, PodcastEpisode), Markdown endpoints, llms.txt and
// llms-full.txt all read the same. URLs, handles and names are never touched.
function build():EpisodePage[]{
  const pages=Object.entries(raw).map(([file,data])=>{
    const name=file.split('/').pop()!; const number=name.match(/^ep-(\d{2})\.json$/)?.[1];
    const fail=(msg:string)=>{throw new Error(`[episode-pages] ${name}: ${msg}`);};
    if(!number) fail('file name must be ep-XX.json');
    const parsed=episodePageSchema.safeParse(data);
    if(!parsed.success) fail('invalid data\n'+parsed.error.issues.map(i=>`  - ${i.path.join('.')||'(root)'}: ${i.message}`).join('\n'));
    const d=parsed.data!;
    const declared=d.episode??d.number; if(declared!==undefined&&String(declared).padStart(2,'0')!==number) fail(`episode field ${declared} does not match file name`);
    const episode=episodes.find(e=>e.number===number) ?? fail(`Episode ${number} is not in src/data.ts yet. Add it to the episodes list there (number, title, guests, date, dateTime, url, accent) first; the date, replay URL and guests come from there.`) as never;
    // Guests come from src/data.ts (the episode's handle list). If the JSON lists guests too, they must match.
    const fromData=(episode.guests.match(/@[A-Za-z0-9_]+/g)??[]).map(bare).filter(h=>!hosts.some(x=>bare(x.handle).toLowerCase()===h.toLowerCase()));
    if(d.guests){
      const listed=d.guests.map(g=>bare(typeof g==='string'?g:g.handle).toLowerCase()); const want=fromData.map(h=>h.toLowerCase());
      const extra=listed.filter(h=>!want.includes(h)), missing=want.filter(h=>!listed.includes(h));
      if(extra.length||missing.length) fail(`guests do not match episode ${number} in src/data.ts`+(extra.length?`; not in data.ts: @${extra.join(', @')}`:'')+(missing.length?`; missing from JSON: @${missing.join(', @')}`:''));
    }
    const people=fromData.map(h=>{
      const known=guests.find(x=>x.handle.toLowerCase()===h.toLowerCase());
      if(!known) fail(`guest @${h} (episode ${number} in src/data.ts) has no entry in the guests list there; add name, role and a photo in src/assets/guests first`);
      const k=known!;
      return {handle:k.handle,name:k.name,role:k.role.replace(/[¹²]/g,''),url:`https://x.com/${k.handle}`};
    });
    const slug=d.slug.startsWith(`ep-${number}-`)?d.slug.slice(6):d.slug;
    if(d.updated&&d.updated<episode.dateTime) fail(`updated ${d.updated} is before the show date ${episode.dateTime}`);
    const page:EpisodePage={number:number!,episode,lastmod:d.updated&&d.updated>episode.dateTime?d.updated:episode.dateTime,path:`/episodes/ep-${number}-${slug}/`,title:uk(d.seo_title),description:uk(d.meta_description),summary:uk(d.summary),takeaways:(d.takeaways??[]).map(uk),
      chapters:(d.chapters??[]).map(c=>{const s=toSeconds((c.time??c.start??c.timestamp)!);return {seconds:s,label:clock(s),title:uk(c.title)};}).sort((a,b)=>a.seconds-b.seconds),
      guests:people,topics:d.topics.map(uk),communityLine:uk(d.community_line),communityUrl:d.community_url,communityCta:d.community_cta===undefined?undefined:uk(d.community_cta),youtubeId:d.youtubeId??d.youtube_id??undefined,
      timestampedTakeaways:d.timestamped_takeaways?.map(t=>({timestamp:t.timestamp,seconds:t.seconds,headline:uk(t.headline),summary:uk(t.summary),speakerHandle:t.speakerHandle.replace(/^@/,'')})),
      linksMentioned:d.links_mentioned,transcript:d.transcript};
    const chaps=(cs:NonNullable<typeof d.chapters>)=>cs.map(c=>{const t=toSeconds((c.time??c.start??c.timestamp)!);return {seconds:t,label:clock(t),title:uk(c.title)};}).sort((a,b)=>a.seconds-b.seconds);
    if(d.parts){
      page.parts=d.parts.map(pt=>{
        const ppl=pt.guests.map(g=>{const k=guests.find(x=>x.handle.toLowerCase()===bare(g).toLowerCase())??fail(`part guest ${g} has no entry in the guests list in src/data.ts`) as never;return {handle:k.handle,name:k.name,role:k.role.replace(/[¹²]/g,''),url:`https://x.com/${k.handle}`};});
        const chapters=chaps(pt.chapters);
        let keyAnswer:KeyAnswer|undefined;
        if(pt.key_answer){const s=toSeconds(pt.key_answer.time);if(!chapters.some(c=>c.seconds===s)) fail(`${pt.label} key_answer time ${pt.key_answer.time} is not one of its chapter times`);keyAnswer={question:uk(pt.key_answer.question),answer:uk(pt.key_answer.answer),seconds:s,label:clock(s)};}
        return {label:pt.label,title:uk(pt.title),summary:uk(pt.summary),youtubeId:pt.youtube_id??undefined,durationIso:pt.youtube_id?pt.duration:undefined,keyAnswer,takeaways:pt.takeaways.map(uk),chapters,guests:ppl};
      });
      page.youtubeId=undefined; page.durationIso=undefined;
    } else page.durationIso=page.youtubeId?durationIso(number!):undefined;
    const hit=blockedWord(JSON.stringify(d)); if(hit!==undefined) fail('contains a name that must not appear on the site. Replace it with the X handle (that1618guy) in the draft, or add it to the redaction list, and sync again.');
    return page;
  });
  return pages.sort((a,b)=>Number(b.number)-Number(a.number));
}
export const episodePages=build();
export const episodePage=(number:string)=>episodePages.find(p=>p.number===number);
export const episodeHref=(e:Episode)=>episodePage(e.number)?.path;

// Archive neighbours by episode number. Previous is older. Next is newer.
export function adjacentEpisodes(number:string){
  const ordered=[...episodes].sort((a,b)=>Number(a.number)-Number(b.number));
  const index=ordered.findIndex(e=>e.number===number);
  return {previous:index>0?ordered[index-1]:undefined,next:index>=0&&index<ordered.length-1?ordered[index+1]:undefined};
}

// Up to 3 related episodes: shared guests first, then the nearest episodes by number.
export function relatedEpisodes(number:string){
  const self=episodes.find(e=>e.number===number)!;
  const handles=(e:Episode)=>(e.guests.toLowerCase().match(/@[a-z0-9_]+/g)??[]);
  const mine=new Set(handles(self));
  return episodes.filter(e=>e.number!==number).map(e=>({e,shared:handles(e).filter(h=>mine.has(h)).length,dist:Math.abs(Number(e.number)-Number(number))}))
    .sort((a,b)=>b.shared-a.shared||a.dist-b.dist).slice(0,3).map(x=>x.e);
}

/**
 * Link to a chapter: the YouTube video at that time when there is one (the part's own video
 * for split episodes), otherwise the chapter list on the episode page.
 */
export function chapterHref(page:EpisodePage,seconds:number,partIndex=-1){
  const part=partIndex>=0?page.parts?.[partIndex]:undefined;
  if(part) return part.youtubeId?`${youtubeWatch(part.youtubeId)}&t=${seconds}s`:`${page.path}#chapters-${partIndex+1}`;
  return page.youtubeId?`${youtubeWatch(page.youtubeId)}&t=${seconds}s`:`${page.path}#chapters`;
}
