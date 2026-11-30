import { ycvMarkdown, textResponse } from '../../lib/discovery';
export function GET(){return textResponse(ycvMarkdown(),'text/markdown');}
