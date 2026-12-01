import { toolsMarkdown, textResponse } from '../../lib/discovery';
export function GET(){return textResponse(toolsMarkdown(),'text/markdown');}
