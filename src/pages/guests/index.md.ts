import { guestsMarkdown, textResponse } from '../../lib/discovery';
export function GET(){return textResponse(guestsMarkdown(),'text/markdown');}
