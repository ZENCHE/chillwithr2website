import { episodes, guests, hosts, permanentGuests, type Episode } from '../data';
import { pageDates } from '../site-config';
import { chapterHref, episodePage, type EpisodePage } from './episode-pages';
import { capitalise, chaptersBetween, decapitalise, dedupeGuests, guestAliases, guestSlug, handlesIn, hasDash, latestDate, normaliseHandle, sentencesMentioning, speakerOf, splitClauses, toSeconds, ukSpelling, type NotePerson } from './hub-utils';
import { plainGuestRole } from './monetization';
import { topicHubs, topicsForEpisode, type TopicHub } from './topics';
import { guestSegments } from './guest-segments';

// One profile page per guest who has actually been on the show. Everything on a profile
// comes from src/data.ts (name, handle, role, permanent slot) and the verified show notes in
// src/content/episodes/ep-XX.json. Nothing is written by hand, so no bio can be invented:
// "notes" are the sentences (or, where a sentence moves on to another person, the clauses) of
// an episode summary whose subject is the guest, unchanged apart from UK spelling; "chapters"
// are the episode chapters from the guest's own segment (src/lib/guest-segments.ts);
// "takeaways" are the verified takeaways whose speaker is the guest.
//
// Individual and shared material are kept apart. A sentence or takeaway that names the guest
// only as someone else's collaborator ("Steven Vinyl explains ...: Justin Bebis came up with
// the idea") is not the guest's. Material credited jointly ("Justin Bebis and Steven Vinyl walk
// through", "The guests see"), and the chapters of a segment with several guests that the
// notes do not credit to one of them, go in the shared fields and are labelled as a shared
// conversation on the page, never as one guest's own words.
//
// Topics are attributed per guest, never per episode: a guest is only credited with a topic
// hub when that hub's evidence pattern matches the guest's own segment, notes or takeaways.
// The other hubs their episodes belong to are listed separately and labelled as topics from
// episodes featuring the guest, so nobody is credited with what another speaker covered.
export interface GuestChapter { seconds:number; label:string; title:string; href:string; }
export interface GuestAppearance {
  episode:Episode; page?:EpisodePage; parts:string[];
  /** Individually credited: the guest is the subject. */
  notes:string[]; chapters:GuestChapter[]; takeaways:string[];
  /** Shared conversation: credited jointly, or a shared segment chapter not credited to one guest. */
  sharedNotes:string[]; sharedChapters:GuestChapter[]; sharedTakeaways:string[];
  /** Names of the other guests in the guest's shared segment(s), for the neutral label. */
  sharedWith:string[];
  /** True when a shared takeaway mixes the hosts' commentary with the guest's own position. */
  sharedWithHosts:boolean;
  topics:TopicHub[];
}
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
    const inSegment=chaptersBetween(chapters,toSeconds(s.start),s.end===undefined?undefined:toSeconds(s.end)).map(c=>c.seconds);
    const owned=new Set<number>();
    for(const [h,times] of Object.entries(s.own??{})){
      if(s.guests.length<2) fail(`own chapters only apply to a segment with several guests`);
      if(!s.guests.some(x=>normaliseHandle(x)===normaliseHandle(h))) fail(`own chapters for @${h}, who is not in the segment`);
      for(const t of times){
        if(!inSegment.includes(toSeconds(t))) fail(`${t} (own chapter of @${h}) is not a chapter of the segment`);
        if(owned.has(toSeconds(t))) fail(`${t} is credited to more than one guest`);
        owned.add(toSeconds(t));
      }
    }
  }
  const starts=segs.map(s=>`${s.part??''}|${toSeconds(s.start)}`);
  if(new Set(starts).size!==starts.length) fail('two segments start at the same chapter');
}

/**
 * Chapters from the guest's segment(s) of an episode, linked to the replay at that time:
 * own chapters (a segment of their own, or chapters credited to them in a shared segment) and
 * shared chapters (the rest of a shared segment). Chapters credited to another guest are left out.
 */
function guestChapters(number:string,key:string,page?:EpisodePage){
  const segs=guestSegments[number]?.filter(s=>s.guests.some(h=>normaliseHandle(h)===key))??[];
  if(!segs.length||!page) return undefined;
  const own:GuestChapter[]=[], shared:GuestChapter[]=[], sharedWith=new Set<string>();
  for(const seg of segs){
    const partIndex=seg.part?(page.parts??[]).findIndex(p=>p.label===seg.part):-1;
    const chapters=partIndex>=0?page.parts![partIndex].chapters:page.chapters;
    const ownTimes=new Set<number>(), otherTimes=new Set<number>();
    for(const [h,times] of Object.entries(seg.own??{})) for(const t of times) (normaliseHandle(h)===key?ownTimes:otherTimes).add(toSeconds(t));
    const solo=seg.guests.length===1;
    if(!solo) for(const h of seg.guests) if(normaliseHandle(h)!==key) sharedWith.add(normaliseHandle(h));
    for(const c of chaptersBetween(chapters,toSeconds(seg.start),seg.end===undefined?undefined:toSeconds(seg.end))){
      const chapter={seconds:c.seconds,label:c.label,title:ukSpelling(c.title),href:chapterHref(page,c.seconds,partIndex)};
      if(solo||ownTimes.has(c.seconds)) own.push(chapter);
      else if(!otherTimes.has(c.seconds)) shared.push(chapter);
    }
  }
  return {own,shared,sharedWith:[...sharedWith]};
}

const hostPeople:NotePerson[]=hosts.map(h=>({key:normaliseHandle(h.handle),names:guestAliases(h.name)}));
// "The hosts" as a speaker, used to spot a takeaway whose sentences move between the hosts and the guest.
const HOSTS_KEY='\u0000hosts';
const hostsGroup:NotePerson={key:HOSTS_KEY,names:['the hosts','The hosts']};
const nameOf=(key:string)=>guests.find(g=>normaliseHandle(g.handle)===key)?.name??key;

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
      // Everyone the notes can name on this episode: its guests and the hosts.
      const people:NotePerson[]=[...handlesIn(e.guests).filter(h=>!hostHandles.has(h)).map(h=>({key:h,names:guestAliases(nameOf(h))})),...hostPeople];
      const allNames=people.flatMap(p=>p.names);
      const seg=guestChapters(e.number,key,page);
      // "The guests" is only shared with this guest when every guest on the episode (or on
      // their parts of it) was on air with them; otherwise it is unclear who is meant.
      const together=new Set([key,...(seg?.sharedWith??[])]);
      const episodeGuests=(parts.length?parts.flatMap(pt=>pt.guests.map(x=>normaliseHandle(x.handle))):handlesIn(e.guests)).filter(h=>!hostHandles.has(h));
      const groupIsShared=episodeGuests.length>1&&episodeGuests.every(h=>together.has(h));
      const classify=(text:string):'own'|'shared'|undefined=>{
        const who=speakerOf(text,people);
        if(!who) return undefined;
        if(who.kind==='own') return who.key===key?'own':undefined;
        if(who.kind==='joint') return who.keys.includes(key)?'shared':undefined;
        return groupIsShared?'shared':undefined;
      };
      const clauses=[...new Set(texts.flatMap(t=>sentencesMentioning(t,g.name)).flatMap(s=>splitClauses(s,allNames)).filter(c=>sentencesMentioning(c,g.name).length>0))];
      const notes=clauses.filter(c=>classify(c)==='own').map(ukSpelling);
      const sharedNotes=clauses.filter(c=>classify(c)==='shared').map(ukSpelling);
      const allTakeaways=[...new Set([...(page?.takeaways??[]),...parts.flatMap(pt=>pt.takeaways)])];
      // A takeaway whose sentences credit the guest and also another speaker (the hosts, a host or
      // another guest), such as "the hosts say ... that1618guy thinks ...", is mixed: it is shown whole
      // under the neutral shared label, never as the guest's own words and never cut up.
      const speakersIn=(t:string)=>t.split(/(?<=[.!?])\s+/).map(s=>speakerOf(s,[...people,hostsGroup]));
      const mixed=(t:string)=>{const who=speakersIn(t);return who.some(w=>w?.kind==='own'&&w.key===key)&&who.some(w=>(w?.kind==='own'&&w.key!==key)||(w?.kind==='joint'&&!w.keys.includes(key)));};
      const mixedWithHosts=(t:string)=>speakersIn(t).some(w=>w?.kind==='own'&&w.key===HOSTS_KEY);
      const takeawayClass=(t:string)=>{const c=classify(t);return c==='own'&&mixed(t)?'shared':c;};
      const takeaways=allTakeaways.filter(t=>takeawayClass(t)==='own').map(ukSpelling);
      const sharedRaw=allTakeaways.filter(t=>takeawayClass(t)==='shared');
      const sharedTakeaways=sharedRaw.map(ukSpelling);
      const sharedWithHosts=sharedRaw.some(t=>classify(t)==='own'&&mixedWithHosts(t));
      const chapters=seg?.own??[];
      const sharedChapters=seg?.shared??[];
      const sharedWith=(seg?.sharedWith??[]).map(nameOf);
      // Only what the notes credit to the guest, alone or jointly by name, counts as evidence for
      // a topic. Shared segment chapters credited to nobody in particular never do.
      const evidence=[...chapters.map(c=>c.title),...notes,...takeaways,...sharedNotes,...sharedTakeaways].join('\n');
      const topics=topicsForEpisode(e.number).filter(t=>t.evidence.test(evidence));
      return {episode:e,page,parts:parts.map(pt=>pt.label),notes,chapters,takeaways,sharedNotes,sharedChapters,sharedTakeaways,sharedWith,sharedWithHosts,topics};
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

/** True when an appearance has shared conversation material to show under the neutral label. */
export const hasShared=(a:GuestAppearance)=>a.sharedNotes.length+a.sharedTakeaways.length+a.sharedChapters.length>0;
/** Neutral label for shared material: credited to the guests together, not to one speaker. */
export const sharedLabel=(a:GuestAppearance)=>a.sharedWith.length||a.sharedWithHosts
  ?`Shared conversation with ${listJoin([...a.sharedWith,...(a.sharedWithHosts?['the hosts']:[])])}, not credited to one speaker.`
  :'Shared conversation with the other guests, not credited to one speaker.';
