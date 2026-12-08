import { xml, xmlResponse } from '../lib/discovery';
import { episodePages, youtubeEmbed, youtubeThumb, durationSeconds } from '../lib/episode-pages';
import { pageUrl } from '../lib/pages';
// Google video sitemap: one URL per episode that has a public YouTube ID.
// publication_date is the original show date at 15:00 UTC, same as the RSS pubDate.
const entries=(p:typeof episodePages[number])=>p.parts?p.parts.filter(x=>x.youtubeId).map(x=>({id:x.youtubeId!,iso:x.durationIso,title:`Episode ${p.number} ${x.label}: ${x.title}`,description:x.summary})):p.youtubeId?[{id:p.youtubeId,iso:p.durationIso,title:`Episode ${p.number}: ${p.episode.title}`,description:p.description}]:[];
const videos=episodePages.filter(p=>entries(p).length>0);
export function GET(){
  return xmlResponse(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${videos.map(p=>{
    return `  <url>
    <loc>${xml(pageUrl(p.path))}</loc>
${entries(p).map(v=>{const id=v.id;const secs=v.iso?durationSeconds(v.iso):undefined;const duration=Number.isFinite(secs)&&secs!>0?`      <video:duration>${secs}</video:duration>\n`:'';return `    <video:video>
      <video:thumbnail_loc>${xml(youtubeThumb(id))}</video:thumbnail_loc>
      <video:title>${xml(v.title)}</video:title>
      <video:description>${xml(v.description)}</video:description>
      <video:player_loc>${xml(youtubeEmbed(id))}</video:player_loc>
${duration}      <video:publication_date>${p.episode.dateTime}T15:00:00+00:00</video:publication_date>
    </video:video>`;}).join('\n')}
  </url>`;
  }).join('\n')}
</urlset>`);
}
