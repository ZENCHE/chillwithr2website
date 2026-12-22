import { guestProfiles, type GuestProfile } from '../../../lib/guest-pages';
import { guestMarkdown, textResponse } from '../../../lib/discovery';
export function getStaticPaths(){return guestProfiles.map(profile=>({params:{slug:profile.slug},props:{profile}}));}
export function GET({props}:{props:{profile:GuestProfile}}){return textResponse(guestMarkdown(props.profile),'text/markdown');}
