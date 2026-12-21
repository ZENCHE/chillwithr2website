import { topicsMarkdown, textResponse } from '../../lib/discovery';
export function GET(){return textResponse(topicsMarkdown(),'text/markdown');}
