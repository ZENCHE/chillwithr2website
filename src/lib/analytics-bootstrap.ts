import { SHOW_DAYS, SHOW_HOUR_UTC, LIVE_WINDOW_END_MIN, LIVE_WINDOW_START_MIN } from './live-window.ts';

export interface AnalyticsBootstrapOptions {
  endpoint: string;
  go: Record<string, string>;
  liveUrl: string;
}

// Classic inline script (not a module) so /go and /live can redirect before paint.
// Pageviews and outbound clicks beacon to PUBLIC_ANALYTICS_ENDPOINT. Empty endpoint is a no-op.
// The Cloudflare Web Analytics snippet is separate and stays in place.
export function analyticsBootstrap(options: AnalyticsBootstrapOptions): string {
  const cfg = JSON.stringify({
    endpoint: options.endpoint,
    go: options.go,
    liveUrl: options.liveUrl,
    windowStart: LIVE_WINDOW_START_MIN,
    windowEnd: LIVE_WINDOW_END_MIN,
    showHour: SHOW_HOUR_UTC,
    showDays: SHOW_DAYS,
  });
  return `(()=>{var cfg=${cfg};
function hostOf(u){try{return new URL(u).host.replace(/^www\\./,'')}catch(e){return''}}
function clean(v){return typeof v==='string'&&/^[a-z0-9_]{1,64}$/.test(v)?v:''}
function refOf(v){return typeof v==='string'&&/^[a-z0-9][a-z0-9_.\\/-]{0,80}$/.test(v)&&v.indexOf('..')<0?v:''}
function norm(p){var x=String(p||'/').toLowerCase().replace(/\\/+/g,'/');if(x.charAt(0)!=='/')x='/'+x;if(x.length>1&&x.charAt(x.length-1)!=='/')x+='/';return x.slice(0,300)}
function inWindow(n){var d=n.getUTCDay();return cfg.showDays.indexOf(d)>=0&&(n.getUTCHours()*60+n.getUTCMinutes())>=cfg.windowStart&&(n.getUTCHours()*60+n.getUTCMinutes())<cfg.windowEnd}
function send(payload){if(!cfg.endpoint)return;var body=JSON.stringify(payload);try{if(navigator.sendBeacon&&navigator.sendBeacon(cfg.endpoint,body))return}catch(e){}try{fetch(cfg.endpoint,{method:'POST',body:body,keepalive:true,mode:'no-cors'})}catch(e){}}
var path=norm(location.pathname);var q=new URLSearchParams(location.search);
var utm={utm_source:clean(q.get('utm_source')),utm_medium:clean(q.get('utm_medium')),utm_campaign:clean(q.get('utm_campaign')),utm_content:clean(q.get('utm_content'))};
var refHost='';try{if(document.referrer)refHost=new URL(document.referrer).host.replace(/^www\\./,'')}catch(e){}
function base(extra){var o={path:path,referrer_host:refHost};for(var k in utm)o[k]=utm[k];for(var k2 in extra)o[k2]=extra[k2];return o}
var m=path.match(/^\\/go\\/([a-z0-9-]+)\\/$/);
if(m&&cfg.go[m[1]]){var dest=cfg.go[m[1]];send(base({event_type:'outbound_click',go_slug:m[1],go_target_host:hostOf(dest),ref_page:refOf(q.get('ref')),http_status:302}));location.replace(dest);return}
if(path==='/live/'&&inWindow(new Date())){send(base({event_type:'live_redirect',go_slug:'live',go_target_host:hostOf(cfg.liveUrl),ref_page:'',http_status:302}));location.replace(cfg.liveUrl);return}
send(base({event_type:'pageview',go_slug:'',go_target_host:'',ref_page:'',http_status:200}));
if(path!=='/live/')return;
document.addEventListener('DOMContentLoaded',function(){
  var days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];var months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function nextStart(now){var baseMs=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate(),cfg.showHour,0,0);for(var i=0;i<8;i++){var probe=new Date(baseMs+i*86400000);if(cfg.showDays.indexOf(probe.getUTCDay())>=0&&probe.getTime()>now.getTime())return probe.getTime()}return baseMs+7*86400000}
  var target=nextStart(new Date());var when=new Date(target);
  var whenEl=document.getElementById('live-when');
  if(whenEl)whenEl.textContent='Next show: '+days[when.getUTCDay()]+' '+when.getUTCDate()+' '+months[when.getUTCMonth()]+' '+when.getUTCFullYear()+', '+String(cfg.showHour).padStart(2,'0')+':00 UTC.';
  function pad(n){return n<10?'0'+n:String(n)}
  function tick(){var now=new Date();if(inWindow(now)){send(base({event_type:'live_redirect',go_slug:'live',go_target_host:hostOf(cfg.liveUrl),ref_page:'',http_status:302}));location.replace(cfg.liveUrl);return}var sec=Math.max(0,Math.floor((target-now.getTime())/1000));var parts=[Math.floor(sec/86400),Math.floor(sec%86400/3600),Math.floor(sec%3600/60),sec%60];var ids=['d','h','m','s'];for(var i=0;i<4;i++){var el=document.getElementById('live-'+ids[i]);if(el)el.textContent=i===0?String(parts[i]):pad(parts[i])}if(sec>0)window.setTimeout(tick,1000)}
  tick();
});
})();`;
}
