// Pure helpers for the guest, topic and article hubs. No imports, so the unit tests in
// tests/ can load this file directly with node --experimental-strip-types.

/** X handle without the @, lower case. The one key used to deduplicate guests. */
export const normaliseHandle=(handle:string)=>handle.trim().replace(/^@/,'').toLowerCase();

/** URL slug for a guest page: the normalised handle, underscores as hyphens, no stray hyphens. */
export const guestSlug=(handle:string)=>normaliseHandle(handle).replace(/_+/g,'-').replace(/^-+|-+$/g,'');

/** Handles listed in an episode's guest string from src/data.ts, in order, normalised and deduplicated. */
export function handlesIn(list:string){
  return [...new Set((list.match(/@[A-Za-z0-9_]+/g)??[]).map(normaliseHandle))];
}

export interface GuestRecord { name:string; handle:string; role:string; }
/**
 * Deduplicate guests by normalised handle (first entry wins) and fail loudly when two
 * different handles would share a URL slug or a display name, so no two thin pages
 * ever describe the same person.
 */
export function dedupeGuests<T extends GuestRecord>(list:T[]):T[]{
  const byHandle=new Map<string,T>();
  for(const g of list){const key=normaliseHandle(g.handle);if(!byHandle.has(key)) byHandle.set(key,g);}
  const out=[...byHandle.values()];
  const slugs=new Map<string,string>(), names=new Map<string,string>();
  for(const g of out){
    const s=guestSlug(g.handle), n=g.name.trim().toLowerCase();
    if(slugs.has(s)) throw new Error(`[guests] @${g.handle} and @${slugs.get(s)} share the slug ${s}`);
    if(names.has(n)) throw new Error(`[guests] @${g.handle} and @${names.get(n)} share the name ${g.name}`);
    slugs.set(s,g.handle); names.set(n,g.handle);
  }
  return out;
}

/** Split show notes into sentences. Show notes are plain prose without abbreviations. */
export const sentences=(text:string)=>text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map(s=>s.trim()).filter(Boolean);

const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// First names that are ordinary words are never used alone as an alias.
const commonWords=new Set(['average','the','big','top']);
/** Names a guest is referred to by in show notes: the full name and, for two word names, the first name. */
export function guestAliases(name:string){
  const parts=name.trim().split(/\s+/);
  const out=[name.trim()];
  if(parts.length>1&&parts[0].length>=3&&!commonWords.has(parts[0].toLowerCase())) out.push(parts[0]);
  return out;
}
/** Sentences from verified show notes that mention the guest by name. Never rewritten, so nothing is invented. */
export function sentencesMentioning(text:string,name:string){
  const re=new RegExp(`(^|[^A-Za-z0-9])(${guestAliases(name).map(escape).join('|')})(?![A-Za-z0-9])`);
  return sentences(text).filter(s=>re.test(s));
}

/** Lower case, trimmed topic label from episode JSON, for matching topic hubs. */
export const normaliseTopic=(topic:string)=>topic.trim().toLowerCase().replace(/tokenized/g,'tokenised');

export interface HubRule { topics:string[]; summary?:RegExp; }
/** An episode belongs to a hub when one of its topic labels matches, or its verified summary names the theme. */
export function matchesHub(rule:HubRule,episode:{topics:string[];summary:string}){
  const own=new Set(episode.topics.map(normaliseTopic));
  return rule.topics.some(t=>own.has(normaliseTopic(t)))||(rule.summary?rule.summary.test(episode.summary):false);
}

/** Copy hygiene for every generated string: no em or en dashes. */
export const hasDash=(s:string)=>/[\u2013\u2014]/.test(s);

export type ArticleStatus='published'|'draft';
/** Only published articles with a publish date are public. Drafts are never indexed or listed. */
export const isPublished=(a:{status:ArticleStatus;published?:string|null})=>a.status==='published'&&!!a.published;

/** Seconds from an M:SS or H:MM:SS chapter time. */
export const toSeconds=(t:string)=>t.split(':').map(Number).reduce((a,n)=>a*60+n,0);

/** Capitalise the first letter only, for role lines that start a sentence or a card. */
export const capitalise=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
/** Lower case the first letter only, for a phrase used mid sentence. */
export const decapitalise=(s:string)=>s.charAt(0).toLowerCase()+s.slice(1);
