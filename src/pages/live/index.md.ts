import { liveMarkdown, textResponse } from '../../lib/discovery';
export function GET(){return textResponse(liveMarkdown(),'text/markdown');}
