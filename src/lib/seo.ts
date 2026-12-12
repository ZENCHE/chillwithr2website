import { episodes, hosts, guests, permanentGuests, show } from '../data';
import { SITE_URL, ORG_DESCRIPTION, SOCIAL_IMAGE, YOUTUBE_URL, YOUTUBE_LIVE } from '../site-config';
import { episodePage, youtubeWatch, type EpisodePage } from './episode-pages';

// All structured data is generated from src/data.ts, so a new episode, host or
// regular appears in JSON-LD on the next build without touching this file.
export const absolute=(path:string)=>new URL(path,SITE_URL).href;
const xUrl=(handle:string)=>`https://x.com/${handle.replace(/^@/,'')}`;
const slug=(handle:string)=>handle.replace(/^@/,'').toLowerCase();
export const personId=(handle:string)=>absolute(`/#person-${slug(handle)}`);
// A host without a public handle on the site is keyed by name instead.
const hostKey=(h:{name:string;handle:string})=>h.handle||h.name;
export const episodeId=(number:string)=>{const p=episodePage(number);return p?absolute(p.path+'#episode'):absolute(`/#episode-${number}`);};
const ORG_ID=absolute('/#organization');
const WEBSITE_ID=absolute('/#website');
const SERIES_ID=absolute('/#show');

const organization={'@type':'Organization','@id':ORG_ID,name:'CR2',alternateName:['Chill with R2','ChillwithR2'],url:absolute('/'),description:ORG_DESCRIPTION,logo:{'@type':'ImageObject',url:absolute('/apple-touch-icon.png'),width:180,height:180},image:SOCIAL_IMAGE,foundingDate:show.firstEpisode,founder:hosts.map(h=>({'@type':'Person','@id':personId(hostKey(h)),name:h.name})),sameAs:['https://x.com/chillwithr2',...(YOUTUBE_LIVE?[YOUTUBE_URL]:[]),'https://open.spotify.com/show/5JWjx7TDqlVgUEwuuccipa','https://t.me/GreenFeedTG']};
const website={'@type':'WebSite','@id':WEBSITE_ID,url:absolute('/'),name:'CR2',alternateName:'Chill with R2',description:ORG_DESCRIPTION,inLanguage:'en',publisher:{'@id':ORG_ID}};

const hostPeople=hosts.map(h=>({'@type':'Person','@id':personId(hostKey(h)),name:h.name,...(h.handle?{alternateName:h.handle}:{}),...(h.url?{url:h.url,sameAs:[h.url]}:{}),image:absolute(h.avatar),description:h.bio,jobTitle:'Co-host, Chill with R2',worksFor:{'@id':ORG_ID}}));
const regularPeople=permanentGuests.map(g=>({'@type':'Person','@id':personId(g.handle),name:g.name,alternateName:'@'+g.handle,url:xUrl(g.handle),sameAs:[xUrl(g.handle)],description:`${g.role}. Permanent guest on Chill with R2: ${g.slot}. ${g.topics}.`}));
const knownIds=new Set([...hosts.filter(h=>h.handle).map(h=>slug(h.handle)),...permanentGuests.map(g=>slug(g.handle))]);

// Guests are parsed from the episode's handle list. Hosts and permanent guests link to
// their Person node; other guests get a light inline Person with their X profile.
const episodeGuests=(list:string)=>(list.match(/@[A-Za-z0-9_]+/g)??[]).filter(h=>!hosts.some(host=>slug(host.handle)===slug(h))).map(h=>{
  if(knownIds.has(slug(h))) return {'@id':personId(h)};
  const g=guests.find(x=>slug(x.handle)===slug(h));
  return {'@type':'Person',name:g?.name??h.slice(1),url:xUrl(h),sameAs:[xUrl(h)]};
});
const episodeNodes=episodes.map(e=>{
  const page=episodePage(e.number);
  const people=page?page.guests.filter(g=>!hosts.some(h=>slug(h.handle)===slug(g.handle))).map(g=>knownIds.has(slug(g.handle))?{'@id':personId(g.handle)}:{'@type':'Person',name:g.name,url:g.url,sameAs:[g.url]}):episodeGuests(e.guests);
  const description=page?page.description:people.length?`Chill with R2 episode ${e.number}, with ${e.guests.replace(/ · /g,', ')}.`:`Chill with R2 episode ${e.number}, with hosts Chill Pill and R2D2.`;
  return {'@type':'PodcastEpisode','@id':episodeId(e.number),name:`Episode ${e.number}: ${e.title}`,episodeNumber:Number(e.number),datePublished:e.dateTime,url:page?absolute(page.path):e.url,inLanguage:'en',description,partOfSeries:{'@id':SERIES_ID},publisher:{'@id':ORG_ID},...(page?{sameAs:[e.url,...(page.youtubeId?[youtubeWatch(page.youtubeId)]:[])],abstract:page.summary,keywords:page.topics.join(', ')}:{}),...(people.length?{contributor:people}:{})};
});
const series={'@type':'PodcastSeries','@id':SERIES_ID,name:show.name,alternateName:'CR2',url:absolute('/'),description:`A live crypto show, ${show.schedule}. Robinhood Chain, tokenized stocks, macro and onchain finance from a TradFi to crypto angle.`,inLanguage:'en',image:SOCIAL_IMAGE,startDate:show.firstEpisode,genre:['Crypto','Finance','Technology'],keywords:show.topics.join(', '),publisher:{'@id':ORG_ID},author:hosts.map(h=>({'@id':personId(hostKey(h))})),sameAs:['https://x.com/chillwithr2','https://www.youtube.com/@chillwithr2official','https://open.spotify.com/show/5JWjx7TDqlVgUEwuuccipa']};

type Crumb={name:string;path:string};
const breadcrumb=(path:string,crumbs:Crumb[])=>({'@type':'BreadcrumbList','@id':absolute(path+'#breadcrumbs'),itemListElement:crumbs.map((c,i)=>({'@type':'ListItem',position:i+1,name:c.name,item:absolute(c.path)}))});
const webPage=(type:string,path:string,title:string,description:string,extra:Record<string,unknown>={})=>({'@type':type,'@id':absolute(path+'#webpage'),url:absolute(path),name:title,description,inLanguage:'en',isPartOf:{'@id':WEBSITE_ID},about:{'@id':ORG_ID},primaryImageOfPage:{'@type':'ImageObject',url:SOCIAL_IMAGE},breadcrumb:{'@id':absolute(path+'#breadcrumbs')},...extra});
// Non-episode pages carry only Organization, WebSite and their own page nodes. The show,
// hosts and permanent guests are added on the homepage and on episode pages, where they are
// the subject. No page repeats every episode any more; /episodes/ lists them as an ItemList.
const graph=(nodes:unknown[],extra:unknown[]=[])=>({'@context':'https://schema.org','@graph':[organization,website,...extra,...nodes]});
const showNodes=()=>[...hostPeople,...regularPeople,series];

export function homeSchema(title:string,description:string){const crumbs=[{name:'CR2',path:'/'}];return graph([webPage('WebPage','/',title,description,{mainEntity:{'@id':SERIES_ID}}),breadcrumb('/',crumbs)],showNodes());}
export function partnersSchema(title:string,description:string,people:Array<{name:string;handle:string;role:string;image:string}>){
  const crumbs=[{name:'CR2',path:'/'},{name:'Partners',path:'/partners/'}];
  const guestNodes=people.filter(g=>!knownIds.has(slug(g.handle))).map(g=>({'@type':'Person','@id':personId(g.handle),name:g.name,url:xUrl(g.handle),sameAs:[xUrl(g.handle)],image:absolute(g.image),description:g.role.replace(/[¹²]/g,'')}));
  return graph([...guestNodes,webPage('WebPage','/partners/',title,description,{...(guestNodes.length?{mentions:guestNodes.map(g=>({'@id':g['@id']}))}:{})}),breadcrumb('/partners/',crumbs)]);
}
export function communitySchema(title:string,description:string,people:Array<{name:string;handle:string;role:string;image:string}>=[]){
  const crumbs=[{name:'CR2',path:'/'},{name:'Community',path:'/community/'}];
  const guestNodes=people.filter(g=>!knownIds.has(slug(g.handle))).map(g=>({'@type':'Person','@id':personId(g.handle),name:g.name,url:xUrl(g.handle),sameAs:[xUrl(g.handle)],image:absolute(g.image),description:g.role.replace(/[¹²]/g,'')}));
  return graph([...guestNodes,webPage('WebPage','/community/',title,description,{...(guestNodes.length?{mentions:guestNodes.map(g=>({'@id':g['@id']}))}:{})}),breadcrumb('/community/',crumbs)]);
}
export function ycvSchema(title:string,description:string,people:Array<{name:string;handle:string;role:string;image:string}>=[]){
  const crumbs=[{name:'CR2',path:'/'},{name:'Young Crypto Voices',path:'/young-crypto-voices/'}];
  const guestNodes=people.filter(g=>!knownIds.has(slug(g.handle))).map(g=>({'@type':'Person','@id':personId(g.handle),name:g.name,url:xUrl(g.handle),sameAs:[xUrl(g.handle)],image:absolute(g.image),description:g.role.replace(/[¹²]/g,'')}));
  return graph([...guestNodes,webPage('WebPage','/young-crypto-voices/',title,description,{...(guestNodes.length?{mentions:guestNodes.map(g=>({'@id':g['@id']}))}:{})}),breadcrumb('/young-crypto-voices/',crumbs)]);
}
export function notFoundSchema(){return {'@context':'https://schema.org','@graph':[organization,website]};}
export function episodeSchema(page:EpisodePage){
  const crumbs=[{name:'CR2',path:'/'},{name:'Episodes',path:'/episodes/'},{name:`Ep ${page.number}`,path:page.path}];
  // Episode pages carry the show, hosts and permanent guests plus this episode only.
  const found=episodeNodes.find(n=>n['@id']===episodeId(page.number));
  // VideoObject only when the episode has a YouTube ID. duration is ISO 8601 from src/lib/youtube-durations.json (from the trimmed YouTube file); omitted if missing.
  const mk=(id:string,suffix:string,name:string,description:string,iso?:string)=>({'@type':'VideoObject','@id':absolute(page.path+'#video'+suffix),name,description,thumbnailUrl:[`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,`https://i.ytimg.com/vi/${id}/hqdefault.jpg`],uploadDate:page.episode.dateTime,embedUrl:`https://www.youtube-nocookie.com/embed/${id}`,contentUrl:`https://www.youtube.com/watch?v=${id}`,inLanguage:'en',publisher:{'@id':ORG_ID},isPartOf:{'@id':episodeId(page.number)},...(iso?{duration:iso}:{})});
  const videos=page.parts?page.parts.map((pt,i)=>pt.youtubeId?mk(pt.youtubeId,'-part'+(i+1),`Episode ${page.number} ${pt.label}: ${pt.title}`,pt.summary,pt.durationIso):undefined).filter((v):v is ReturnType<typeof mk>=>!!v):page.youtubeId?[mk(page.youtubeId,'',`Episode ${page.number}: ${page.episode.title}`,page.description,page.durationIso)]:[];
  const own=found&&videos.length?{...found,video:page.parts?videos.map(v=>({'@id':v['@id']})):{'@id':videos[0]['@id']}}:found;
  return graph([...(own?[own]:[]),...videos,webPage('WebPage',page.path,page.title,page.description,{mainEntity:{'@id':episodeId(page.number)},datePublished:page.episode.dateTime}),breadcrumb(page.path,crumbs)],showNodes());
}
export function bookSchema(title:string,description:string){
  const crumbs=[{name:'CR2',path:'/'},{name:'Book a spot',path:'/book/'}];
  return graph([webPage('WebPage','/book/',title,description),breadcrumb('/book/',crumbs)]);
}
export function liveSchema(title:string,description:string){
  const crumbs=[{name:'CR2',path:'/'},{name:'Live',path:'/live/'}];
  return graph([webPage('WebPage','/live/',title,description),breadcrumb('/live/',crumbs)]);
}
export function episodesSchema(title:string,description:string){
  const crumbs=[{name:'CR2',path:'/'},{name:'Episodes',path:'/episodes/'}];
  const list={'@type':'ItemList','@id':absolute('/episodes/#list'),name:'Chill with R2 episodes',numberOfItems:episodes.length,itemListOrder:'https://schema.org/ItemListOrderDescending',itemListElement:episodes.map((e,i)=>{const p=episodePage(e.number);return {'@type':'ListItem',position:i+1,name:`Episode ${e.number}: ${e.title}`,url:p?absolute(p.path):e.url};})};
  return graph([webPage('CollectionPage','/episodes/',title,description,{mainEntity:{'@id':absolute('/episodes/#list')}}),breadcrumb('/episodes/',crumbs),list]);
}
