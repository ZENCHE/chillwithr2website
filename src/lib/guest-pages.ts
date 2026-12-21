import { episodes, guests, hosts, permanentGuests, type Episode } from '../data';
import { episodePage, type EpisodePage } from './episode-pages';
import { capitalise, decapitalise, dedupeGuests, guestSlug, handlesIn, hasDash, normaliseHandle, sentencesMentioning } from './hub-utils';
import { plainGuestRole } from './monetization';
import { topicsForEpisode, type TopicHub } from './topics';

// One profile page per guest who has actually been on the show. Everything on a profile
// comes from src/data.ts (name, handle, role, permanent slot) and the verified show notes in
// src/content/episodes/ep-XX.json. Nothing is written by hand, so no bio can be invented:
// "notes" are the sentences of an episode summary that mention the guest by name, unchanged.
export interface GuestAppearance { episode:Episode; page?:EpisodePage; parts:string[]; notes:string[]; }
export interface GuestProfile {
  name:string; handle:string; slug:string; path:string; role:string; xUrl:string;
  permanent?:{slot:string;topics:string};
  appearances:GuestAppearance[];
  topics:TopicHub[];
  lastmod:string; title:string; description:string; intro:string;
}

const hostHandles=new Set(hosts.map(h=>normaliseHandle(h.handle)));
const listJoin=(items:string[])=>items.length<2?items.join(''):`${items.slice(0,-1).join(', ')} and ${items.at(-1)}`;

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
      const notes=[...new Set(texts.flatMap(t=>sentencesMentioning(t,g.name)))];
      return {episode:e,page,parts:parts.map(pt=>pt.label),notes};
    });
    // A guest with no episode yet would be a thin page, so it is skipped until they are on air.
    if(!appearances.length) continue;
    const role=capitalise(plainGuestRole(g.role));
    const perm=permanentGuests.find(p=>normaliseHandle(p.handle)===key);
    const topicMap=new Map<string,TopicHub>();
    for(const a of appearances) for(const t of topicsForEpisode(a.episode.number)) topicMap.set(t.slug,t);
    const latest=appearances[0].episode;
    const n=appearances.length;
    const epList=listJoin(appearances.map(a=>`Episode ${a.episode.number}`).reverse());
    const intro=`${g.name} (@${g.handle}) has been on Chill with R2 ${n===1?'once':`${n} times`}, in ${epList}.`+(perm?` ${g.name} is a permanent guest on the show: ${decapitalise(perm.slot.replace(/ · /g,', '))}, covering ${perm.topics}.`:'');
    const title=`${g.name} (@${g.handle}) on Chill with R2 | CR2 guest`;
    const latestLabel=`Episode ${latest.number}: ${latest.title}`;
    const description=n===1?`${g.name} (@${g.handle}), ${role}. Watch ${latestLabel} on Chill with R2, with chapters and show notes.`:`${g.name} (@${g.handle}), ${role}. Watch all ${n} of their Chill with R2 episodes with chapters and show notes, latest ${latestLabel.replace(/([^?.!])$/,'$1.')}`;
    const profile:GuestProfile={name:g.name,handle:g.handle,slug:guestSlug(g.handle),path:`/guests/${guestSlug(g.handle)}/`,role,xUrl:`https://x.com/${g.handle}`,
      permanent:perm?{slot:perm.slot,topics:perm.topics}:undefined,appearances,topics:[...topicMap.values()],
      lastmod:appearances.map(a=>a.page?.lastmod??a.episode.dateTime).sort().at(-1)!,title,description,intro};
    for(const s of [profile.title,profile.description,profile.intro]) if(hasDash(s)) throw new Error(`[guests] @${g.handle}: copy contains an em dash or en dash`);
    profiles.push(profile);
  }
  // Every guest handle in every episode must resolve to exactly one profile.
  for(const e of episodes) for(const h of handlesIn(e.guests)) if(!hostHandles.has(h)&&!profiles.some(p=>normaliseHandle(p.handle)===h)) throw new Error(`[guests] @${h} (episode ${e.number}) has no entry in the guests list in src/data.ts`);
  // Most appearances first, then the most recent appearance, then name.
  return profiles.sort((a,b)=>b.appearances.length-a.appearances.length||b.lastmod.localeCompare(a.lastmod)||a.name.localeCompare(b.name));
}
export const guestProfiles=build();
export const guestByHandle=(handle:string)=>guestProfiles.find(g=>normaliseHandle(g.handle)===normaliseHandle(handle));
export const guestHref=(handle:string)=>guestByHandle(handle)?.path;
export const guestsLastmod=guestProfiles.map(g=>g.lastmod).sort().at(-1)!;
