export interface GuestRequest { name:string; xHandle:string; email:string; project:string; message:string; honey:string; }
export interface SponsorInquiry extends GuestRequest { website:string; interest:string; start:string; }
export type DeliveryResult = { ok:true } | { ok:false; message:string };

const interestOptions = new Set(['Livestream segment','Live product testing','Clips and posts','A recurring segment','Not sure yet']);
const startOptions = new Set(['','This month','Next month','Exploring for later']);

export async function sendGuestRequest(endpoint:string, data:GuestRequest, fetcher:typeof fetch = fetch):Promise<DeliveryResult> {
  return sendContactRequest(endpoint, data, 'guest', fetcher);
}

export async function sendSponsorInquiry(endpoint:string, data:SponsorInquiry, fetcher:typeof fetch = fetch):Promise<DeliveryResult> {
  return sendContactRequest(endpoint, data, 'sponsor', fetcher);
}

function validWebsite(value:string): boolean {
  if (!value) return true;
  if (value.length > 200) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch { return false; }
}

async function sendContactRequest(endpoint:string, data:GuestRequest | SponsorInquiry, kind:'guest'|'sponsor', fetcher:typeof fetch):Promise<DeliveryResult> {
  if (!/^https:\/\/formsubmit\.co\/ajax\/[^/\s?#]+$/.test(endpoint)) return { ok:false, message:'This form isn’t open yet. Please check back soon.' };
  if (data.honey) return { ok:false, message:'Unable to send this request. Please try again.' };
  const handle=data.xHandle.trim();
  const invalidHandle=(kind==='guest'||Boolean(handle))&&!/^@?[A-Za-z0-9_]{1,15}$/.test(handle);
  const sponsor = kind === 'sponsor' ? data as SponsorInquiry : null;
  const invalidSponsor = sponsor && (!interestOptions.has(sponsor.interest) || !startOptions.has(sponsor.start) || !validWebsite(sponsor.website.trim()));
  if (!data.name.trim() || data.name.length>100 || invalidHandle || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim()) || data.email.length>254 || !data.project.trim() || data.project.length>160 || !data.message.trim() || data.message.length>3000 || invalidSponsor) return { ok:false, message:'Please complete the required fields with valid details.' };
  const payload: Record<string, string> = {name:data.name.trim(),'X handle':handle,email:data.email.trim(),project:data.project.trim(),message:data.message.trim(),_subject:kind==='sponsor'?'CR2: Partnership enquiry':'CR2: Guest spot request',_template:'table',_honey:''};
  if (sponsor) {
    payload.website = sponsor.website.trim();
    payload.interest = sponsor.interest;
    payload.start = sponsor.start;
  }
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),15000);
  try {
    const response = await fetcher(endpoint, {
      method:'POST', headers:{'Content-Type':'application/json',Accept:'application/json'}, signal:controller.signal,
      body:JSON.stringify(payload)
    });
    if (!response.ok) return {ok:false,message:response.status===429?'Too many attempts. Please wait a moment and try again.':'Your request wasn’t sent. Please try again shortly.'};
    const result:unknown = await response.json();
    if (result && typeof result==='object' && 'success' in result && (result.success===true || result.success==='true')) return {ok:true};
    return {ok:false,message:'Your request wasn’t confirmed. Your details are still here; please try again later.'};
  } catch {
    return {ok:false,message:'We couldn’t confirm delivery. Check your connection and try again. Your details are still here.'};
  } finally { clearTimeout(timeout); }
}
