#!/usr/bin/env node
// Weekly flow: drop ep-XX.json into /workspace/cr2/episodes/pages, then run
//   npm run sync:episodes && npm run build
// One episode only:  npm run sync:episodes -- --episode 19   (or --episode 18,19, or EPISODE_ONLY=19)
// Other options: node scripts/sync-episodes.mjs [srcDir] [--out dir], or EPISODES_SRC, EPISODES_OUT,
// EPISODES_OVERRIDES and EPISODES_REDACTIONS for alternative paths (the tests use these).
// - Copies only page fields (editorial notes such as needs_check, and transcript_path, are dropped).
// - Applies scripts/episode-overrides.json (spelling fixes, community line rules, per-episode guest/takeaway/text decisions).
// - Applies the private redaction list (EPISODES_REDACTIONS, default /workspace/cr2/episodes/redactions.json).
// - YouTube: "youtube_id" per episode in scripts/episode-overrides.json, or per part for split episodes:
//     "19": { "parts": { "1": { "youtube_id": "<11 chars>" }, "2": { "youtube_id": "<11 chars>" } } }
//   (a parts array in the same order also works). youtube_id/youtubeId in the draft also count.
// - Never wipes or overwrites a YouTube ID that is already in src/content/episodes: a live ID is
//   carried forward when the draft has none, and a draft or override that names a different ID
//   stops the sync for that file. To really change an ID, remove it from the content file by hand first.
// - Sets "updated" (YYYY-MM-DD, UTC) when a synced page actually changes, so the sitemap lastmod is honest.
// - Normalises chapter times to HH:MM:SS and handles to @handle.
// - Fails with a clear message if an episode is not in src/data.ts yet. A file with errors is not written.
// Transcripts are never copied into this repo.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2);
const flag=(name)=>{const out=[];for(let i=0;i<args.length;i++){const a=args[i];if(a===`--${name}`){out.push(args[i+1]);i++;}else if(a.startsWith(`--${name}=`))out.push(a.slice(name.length+3));}return out;};
const positional=args.filter((a,i)=>!a.startsWith('--')&&!(i>0&&/^--(episode|out)$/.test(args[i-1])));
const src=positional[0]??process.env.EPISODES_SRC??'/workspace/cr2/episodes/pages';
const out=flag('out')[0]??process.env.EPISODES_OUT??join(root,'src/content/episodes');
const overridesPath=process.env.EPISODES_OVERRIDES??join(root,'scripts/episode-overrides.json');
const redactPath=process.env.EPISODES_REDACTIONS??'/workspace/cr2/episodes/redactions.json';
const today=process.env.SYNC_DATE??new Date().toISOString().slice(0,10);
const pad=(n)=>String(n).trim().padStart(2,'0');
const only=[...flag('episode'),process.env.EPISODE_ONLY].filter(Boolean).flatMap(v=>String(v).split(',')).map(s=>s.trim()).filter(Boolean);
for(const o of only) if(!/^\d{1,2}$/.test(o)){console.error(`--episode expects an episode number like 19, got "${o}"`);process.exit(1);}
const wanted=new Set(only.map(pad));

mkdirSync(out,{recursive:true});
const overrides=JSON.parse(readFileSync(overridesPath,'utf8'));
const rules=existsSync(redactPath)?JSON.parse(readFileSync(redactPath,'utf8')):(console.warn(`! no redaction file at ${redactPath}; the build guard still blocks known names`),[]);
const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const edge=(c,b)=>/\w/.test(c)?b:'';
// Whole-word match when the phrase starts or ends with a word character; longer phrases first.
const replacer=(list,flags)=>s=>[...list].sort((a,b)=>b.find.length-a.find.length).reduce((t,r)=>t.replace(new RegExp(`${edge(r.find[0],'\\b')}${esc(r.find)}${edge(r.find.at(-1),'\\b')}`,flags),r.replace),s);
const redact=replacer(rules,'gi'); const spell=replacer(overrides.spelling??[],'g');
const KEEP=['episode','slug','seo_title','meta_description','summary','takeaways','chapters','parts','guests','topics','community_line','community_url','community_cta','youtube_id','youtubeId'];
const pick=o=>Object.fromEntries(KEEP.filter(k=>k in o).map(k=>[k,o[k]]));
const deep=(v,f)=>typeof v==='string'?f(v):Array.isArray(v)?v.map(x=>deep(x,f)):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,deep(x,f)])):v;
const hms=t=>{if(typeof t==='number'){t=Math.floor(t);return [t/3600|0,(t%3600)/60|0,t%60].map(n=>String(n).padStart(2,'0')).join(':');}const p=String(t).trim().split(':').map(Number);while(p.length<3)p.unshift(0);return p.map(n=>String(n).padStart(2,'0')).join(':');};
const normChapters=(list,notes)=>list.map(c=>{const t=c.time??c.start??c.timestamp;const n=t===undefined?t:hms(t);if(n!==t)notes.push(`time ${t} -> ${n}`);const {start,timestamp,...rest}=c;return {...rest,time:n};});
const YT=/^[A-Za-z0-9_-]{11}$/;
// Key-order-insensitive comparison, so a reordered draft does not count as a content change.
const stable=v=>Array.isArray(v)?`[${v.map(stable).join(',')}]`:v&&typeof v==='object'?`{${Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')}}`:JSON.stringify(v);
const idOf=(o)=>{const v=o?.youtube_id??o?.youtubeId;return v===undefined||v===null||v===''?undefined:String(v).trim();};
// Part overrides: { "1": {...}, "2": {...} } keyed by part number, or an array in part order.
const partOverride=(ep,i)=>Array.isArray(ep?.parts)?ep.parts[i]:ep?.parts?.[String(i+1)];

// One YouTube slot (the page, or one part). Order of trust: the ID already live in the repo,
// then the override, then the draft. Never guess and never overwrite.
function resolveId(where,{live,override,draft},errors,notes){
  for(const [name,v] of [['override',override],['draft',draft]]) if(v!==undefined&&!YT.test(v)) errors.push(`${where}: ${name} youtube id "${v}" is not an 11-character YouTube video ID (use the part after watch?v=).`);
  if(live!==undefined){
    for(const [name,v] of [['override',override],['draft',draft]]) if(v!==undefined&&v!==live) errors.push(`${where}: the page already has youtube id ${live} but the ${name} says ${v}. Not overwriting. If the live ID is really wrong, remove it from the content file by hand and sync again.`);
    if(draft===undefined&&override===undefined) notes.push(`kept live youtube id ${live}`);
    return live;
  }
  if(override!==undefined&&draft!==undefined&&override!==draft){errors.push(`${where}: override youtube id ${override} and draft youtube id ${draft} disagree. Not guessing.`);return undefined;}
  const id=override??draft;
  if(id!==undefined) notes.push(`youtube ${id}`);
  return id;
}

const known=new Set([...readFileSync(join(root,'src/data.ts'),'utf8').matchAll(/number:\s*'(\d{2})'/g)].map(m=>m[1]));
const all=existsSync(src)?readdirSync(src).filter(f=>/^ep-\d{2}\.json$/.test(f)).sort():[];
const errors=[]; const log=[];
for(const n of wanted) if(!all.includes(`ep-${n}.json`)) errors.push(`ep-${n}.json: no draft in ${src} for --episode ${Number(n)}.`);
const files=wanted.size?all.filter(f=>wanted.has(f.slice(3,5))):all;
if(!files.length&&!errors.length){console.log(`No ep-XX.json files in ${src}. Nothing synced.`);process.exit(0);}
for(const f of files){
  const num=f.slice(3,5);
  const fileErrors=[];
  if(!known.has(num)){errors.push(`${f}: episode ${num} is not in src/data.ts yet. Add it to the episodes list there (number, title, guests, date, dateTime, url, accent), then run the sync again.`);continue;}
  let d; try{d=JSON.parse(readFileSync(join(src,f),'utf8'));}catch(e){errors.push(`${f}: not valid JSON (${e.message})`);continue;}
  const outPath=join(out,f);
  let prev={}; if(existsSync(outPath)){try{prev=JSON.parse(readFileSync(outPath,'utf8'));}catch(e){errors.push(`${f}: the existing content file is not valid JSON (${e.message}); fix it before syncing so no live ID is lost.`);continue;}}
  const before=JSON.stringify(pick(d));
  d=deep(deep(pick(d),redact),spell);
  const notes=[];
  if(JSON.stringify(d)!==before) notes.push('text fixes');
  if(Array.isArray(d.chapters)) d.chapters=normChapters(d.chapters,notes);
  if(Array.isArray(d.parts)) d.parts=d.parts.map(pt=>Array.isArray(pt?.chapters)?{...pt,chapters:normChapters(pt.chapters,notes)}:pt);
  if(Array.isArray(d.guests)) d.guests=d.guests.map(g=>typeof g==='string'?'@'+g.trim().replace(/^@/,''):{...g,handle:'@'+String(g.handle).trim().replace(/^@/,'')});
  for(const rule of overrides.community??[]) if(new RegExp(rule.when,'i').test(d.community_line??'')){Object.assign(d,rule.set);notes.push('community line override');}
  const ep=overrides.episodes?.[num];
  if(ep?.drop_guests&&Array.isArray(d.guests)){const drop=ep.drop_guests.map(h=>h.toLowerCase());const n=d.guests.length;d.guests=d.guests.filter(g=>!drop.includes((typeof g==='string'?g:g.handle).replace(/^@/,'').toLowerCase()));if(d.guests.length!==n)notes.push(`dropped guest ${ep.drop_guests.join(', ')}`);}
  for(const r of ep?.replace??[]){const t=JSON.stringify(d);if(!t.includes(JSON.stringify(r.find).slice(1,-1))){fileErrors.push(`${f}: override text not found in the draft (episode ${num} replace): "${r.find.slice(0,60)}..." Update scripts/episode-overrides.json.`);continue;}d=deep(d,v=>v===r.find?r.replace:v.split(r.find).join(r.replace));notes.push('softened line');}
  for(const k of ep?.drop_takeaways??[]){const n=(d.takeaways??[]).length;d.takeaways=(d.takeaways??[]).filter(t=>!t.includes(k));if(d.takeaways.length===n)fileErrors.push(`${f}: takeaway to drop not found (episode ${num}): "${k}". Update scripts/episode-overrides.json.`);else notes.push(`dropped ${n-d.takeaways.length} takeaway`);}
  if(ep?.set) Object.assign(d,ep.set);

  // YouTube IDs: top level for single-video pages, per part for split pages.
  const draftTop=idOf(d); delete d.youtubeId; delete d.youtube_id;
  const prevParts=Array.isArray(prev.parts)?prev.parts:[];
  if(Array.isArray(d.parts)){
    if(idOf(prev)) fileErrors.push(`${f}: the page has a top-level youtube id ${idOf(prev)} but the draft is split into parts. Move the ID onto the right part by hand first; not dropping it.`);
    if(idOf(ep)) fileErrors.push(`${f}: episode ${num} is split into parts, so set youtube_id per part ("parts": {"1": {...}}) in scripts/episode-overrides.json, not at the top level.`);
    if(draftTop) fileErrors.push(`${f}: the draft has a top-level youtube id on a split episode; put it on the right part.`);
    prevParts.forEach((pp,i)=>{if(idOf(pp)&&!d.parts[i]) fileErrors.push(`${f}: the page has youtube id ${idOf(pp)} on part ${i+1} but the draft has only ${d.parts.length} parts. Not dropping it.`);});
    const po=ep?.parts; if(po&&!Array.isArray(po)) for(const k of Object.keys(po)) if(!/^\d+$/.test(k)||!d.parts[Number(k)-1]) fileErrors.push(`${f}: part override "${k}" does not match a part in the draft (it has ${d.parts.length}).`);
    d.parts=d.parts.map((pt,i)=>{
      const ov=partOverride(ep,i)??{}; const pp=prevParts[i]??{};
      const {youtube_id:_a,youtubeId:_b,...ovRest}=ov;
      const draftId=idOf(pt);
      const {youtube_id:_c,youtubeId:_d,...rest}={...pt,...ovRest};
      const id=resolveId(`${f} part ${i+1}`,{live:idOf(pp),override:idOf(ov),draft:draftId},fileErrors,notes);
      // Keep the live runtime when the draft does not carry one.
      if(rest.duration===undefined&&pp.duration!==undefined) rest.duration=pp.duration;
      // Same key order as the content files: label, title, summary, youtube_id, duration, then the rest.
      const {label,title,summary,duration,...tail}=rest;
      const has=(k,v)=>v!==undefined?{[k]:v}:{};
      return {...has('label',label),...has('title',title),...has('summary',summary),...has('youtube_id',id),...has('duration',duration),...tail};
    });
  } else {
    prevParts.forEach((pp,i)=>{if(idOf(pp)) fileErrors.push(`${f}: the page has youtube id ${idOf(pp)} on part ${i+1} but the draft has no parts. Not dropping it.`);});
    if(ep?.parts) fileErrors.push(`${f}: scripts/episode-overrides.json has part overrides for episode ${num} but the draft has no parts.`);
    const id=resolveId(f,{live:idOf(prev),override:idOf(ep),draft:draftTop},fileErrors,notes);
    if(id) d.youtube_id=id;
  }

  // Final guard: every ID that was live before is still in the output.
  const ids=o=>[idOf(o),...(Array.isArray(o.parts)?o.parts.map(idOf):[])].filter(Boolean);
  const lost=ids(prev).filter(id=>!ids(d).includes(id));
  if(lost.length) fileErrors.push(`${f}: the sync would remove youtube id ${lost.join(', ')}. Not writing.`);

  // "updated" moves only when the page content really changes.
  const {updated:prevUpdated,...prevBody}=prev;
  if(existsSync(outPath)&&stable(d)!==stable(prevBody)){d.updated=today;notes.push(`updated ${today}`);}
  else if(prevUpdated) d.updated=prevUpdated;

  if(ep?._todo) console.warn(`! TODO ep-${num}: ${ep._todo}`);
  if(fileErrors.length){errors.push(...fileErrors);log.push(`not written ${f} (see errors)`);continue;}
  writeFileSync(outPath,JSON.stringify(d,null,2)+'\n');
  log.push(`synced ${f}${notes.length?` (${[...new Set(notes)].join('; ')})`:''}`);
}
log.forEach(l=>console.log(l));
if(errors.length){console.error('\nSync failed:\n- '+errors.join('\n- '));process.exit(1);}
