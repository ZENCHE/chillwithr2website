import { episodes, guests, hosts, permanentGuests, type Episode } from '../data';
import { pageDates } from '../site-config';
import { chapterHref, episodePage, type EpisodePage } from './episode-pages';
import { capitalise, chaptersBetween, decapitalise, dedupeGuests, guestSlug, handlesIn, hasDash, latestDate, normaliseHandle, sentencesMentioning, toSeconds, ukSpelling } from './hub-utils';
import { plainGuestRole } from './monetization';
import { topicHubs, topicsForEpisode, type TopicHub } from './topics';
import { guestSegments } from './guest-segments';

// One profile page per guest who has actually been on the show. Everything on a profile
// comes from src/data.ts (name, handle, role, permanent slot) and the verified show notes in
// src/content/episodes/ep-XX.json. Nothing is written by hand, so no bio can be invented:
// "notes" are the sentences of an episode summary that mention the guest by name, unchanged
// apart from UK spelling; "chapters" are the episode chapters from the guest's own segment
// (src/lib/guest-segments.ts); "takeaways" are the verified takeaways that name the guest.
//
// Topics are attributed per guest, never per episode: a guest is only credited with a topic
// hub when that hub's evidence pattern matches the guest's own segment, notes or takeaways.
// The other hubs their episodes belong to are listed separately and labelled as topics from
// episodes featuring the guest, so nobody is credited with what another speaker covered.
export interface GuestChapter { seconds:number; label:string; title:string; href:string; }
export interface GuestAppearance { episode:Episode; page?:EpisodePage; parts:string[]; notes:string[]; chapters:GuestChapter[]; takeaways:string[]; topics:TopicHub[]; }
export interface GuestProfile {
  name:string; handle:string; slug:string; path:string; role:string; xUrl:string;
  permanent?:{slot:string;topics:string};
  appearances:GuestAppearance[];
  /** Topic hubs this guest discussed, from their own segment of each episode. */
  topics:TopicHub[];
  /** Other topic hubs of the episodes they were on, covered by other speakers or without guest specific evidence. */
  episodeTopics:TopicHub[];
  lastmod:string; title:string; description:string; intro:string;
}

const hostHandles=new Set(hosts.map(h=>normaliseHandle(h.handle)));
const listJoin=(items:string[])=>items.length<2?items.join(''):`${items.slice(0,-1).join(', ')} and ${items.at(-1)}`;
const hubOrder=(set:Set<string>)=>topicHubs.filter(t=>set.has(t.slug));

// Validate every curated segment once: real episode, guests on that episode, real chapter times.
for(const [n,segs] of Object.entries(guestSegments)){
  const fail=(msg:string):never=>{throw new Error(`[guest-segments] Episode ${n}: ${msg}`);};
  const e=episodes.find(x=>x.number===n)??fail('is not in src/data.ts');
  const page=episodePage(n)??fail('has no episode page');
  const onAir=handlesIn(e.guests);
  for(const s of segs){
    for(const h of s.guests) if(!onAir.includes(normaliseHandle(h))) fail(`@${h} is not a guest of this episode`);
    const partIndex=s.part?(page.parts??[]).findIndex(p=>p.label===s.part):-1;
    if(s.part&&partIndex<0) fail(`has no part labelled ${s.part}`);
    if(!s.part&&page.parts) fail('is a split episode; give each segment a part');
    const chapters=partIndex>=0?page.parts![partIndex].chapters:page.chapters;
    for(const t of [s.start,s.end]) if(t!==undefined&&!chapters.some(c=>c.seconds===toSeconds(t))) fail(`${t} is not a chapter time${s.part?` of ${s.part}`:''}`);
    if(s.end!==undefined&&toSeconds(s.end)<=toSeconds(s.start)) fail(`segment ends before it starts`);
  }
}

/** Chapters from the guest's own segment of an episode, linked to the replay at that time. */
function guestChapters(number:string,key:string,page?:EpisodePage):GuestChapter[]|undefined{
  const seg=guestSegments[number]?.find(s=>s.guests.some(h=>normaliseHandle(h)===key));
  if(!seg||!page) return undefined;
  const partIndex=seg.part?(page.parts??[]).findIndex(p=>p.label===seg.part):-1;
  const chapters=partIndex>=0?page.parts![partIndex].chapters:page.chapters;
  return chaptersBetween(chapters,toSeconds(seg.start),seg.end===undefined?undefined:toSeconds(seg.end))
    .map(c=>({seconds:c.seconds,label:c.label,title:ukSpelling(c.title),href:chapterHref(page,c.seconds,partIndex)}));
}

function build():GuestProfile[]{
  const unique=dedupeGuests(guests);
  const profiles:GuestProfile[]=[];
  for(const g of unique){
    const key=normaliseHandle(g.handle);
    if(hostHandles.has(key)) continue;
    const appearances:GuestAppearance[]=episodes.filter(e=>handlesIn(e.guests).includes(key)).map(e=>{
      const page=episodePage(e.number);
      const parts=page?.parts?.filter(pt=>pt.guests.some(x=>normaliseHandle(x.handle)===key))??[];
      const texts=[page?.summary??'',...parts.map(pt=>pt.summary)];
      const notes=[...new Set(texts.flatMap(t=>sentencesMentioning(t,g.name)))].map(ukSpelling);
      const takeaways=[...new Set([...(page?.takeaways??[]),...parts.flatMap(pt=>pt.takeaways)].filter(t=>sentencesMentioning(t,g.name).length>0))].map(ukSpelling);
      const chapters=guestChapters(e.number,key,page)??[];
      // Only the guest's own words on the show count as evidence for a topic.
      const evidence=[...chapters.map(c=>c.title),...notes,...takeaways].join('\n');
      const topics=topicsForEpisode(e.number).filter(t=>t.evidence.test(evidence));
      return {episode:e,page,parts:parts.map(pt=>pt.label),notes,chapters,takeaways,topics};
    });
    // A guest with no episode yet would be a thin page, so it is skipped until they are on air.
    if(!appearances.length) continue;
    const role=capitalise(plainGuestRole(g.role));
    const perm=permanentGuests.find(p=>normaliseHandle(p.handle)===key);
    const own=new Set(appearances.flatMap(a=>a.topics.map(t=>t.slug)));
    const featured=new Set(appearances.flatMap(a=>topicsForEpisode(a.episode.number).map(t=>t.slug)).filter(s=>!own.has(s)));
    const latest=appearances[0].episode;
    const n=appearances.length;
    const epList=listJoin(appearances.map(a=>`Episode ${a.episode.number}`).reverse());
    const intro=`${g.name} (@${g.handle}) has been on Chill with R2 ${n===1?'once':`${n} times`}, in ${epList}.`+(perm?` ${g.name} is a permanent guest on the show: ${decapitalise(perm.slot.replace(/ · /g,', '))}, covering ${perm.topics}.`:'');
    const title=`${g.name} (@${g.handle}) on Chill with R2 | CR2 guest`;
    const latestLabel=`Episode ${latest.number}: ${latest.title}`;
    const description=n===1?`${g.name} (@${g.handle}), ${role}. Watch ${latestLabel} on Chill with R2, with chapters and show notes.`:`${g.name} (@${g.handle}), ${role}. Watch all ${n} of their Chill with R2 episodes with chapters and show notes, latest ${latestLabel.replace(/([^?.!])$/,'$1.')}`;
    const profile:GuestProfile={name:g.name,handle:g.handle,slug:guestSlug(g.handle),path:`/guests/${guestSlug(g.handle)}/`,role,xUrl:`https://x.com/${g.handle}`,
      permanent:perm?{slot:perm.slot,topics:perm.topics}:undefined,appearances,topics:hubOrder(own),episodeTopics:hubOrder(featured),
      // Real content dates only: the profile copy's publication date and the episodes it lists.
      lastmod:latestDate(pageDates.guests,...appearances.map(a=>a.page?.lastmod??a.episode.dateTime)),title,description,intro};
    for(const s of [profile.title,profile.description,profile.intro]) if(hasDash(s)) throw new Error(`[guests] @${g.handle}: copy contains an em dash or en dash`);
    profiles.push(profile);
  }
  // Every guest handle in every episode must resolve to exactly one profile.
  for(const e of episodes) for(const h of handlesIn(e.guests)) if(!hostHandles.has(h)&&!profiles.some(p=>normaliseHandle(p.handle)===h)) throw new Error(`[guests] @${h} (episode ${e.number}) has no entry in the guests list in src/data.ts`);
  // Most appearances first, then the most recent appearance, then name.
  const latestEpisode=(p:GuestProfile)=>latestDate(...p.appearances.map(a=>a.page?.lastmod??a.episode.dateTime));
  return profiles.sort((a,b)=>b.appearances.length-a.appearances.length||latestEpisode(b).localeCompare(latestEpisode(a))||a.name.localeCompare(b.name));
}
export const guestProfiles=build();
export const guestByHandle=(handle:string)=>guestProfiles.find(g=>normaliseHandle(g.handle)===normaliseHandle(handle));
export const guestHref=(handle:string)=>guestByHandle(handle)?.path;
export const guestsLastmod=guestProfiles.map(g=>g.lastmod).sort().at(-1)!;
