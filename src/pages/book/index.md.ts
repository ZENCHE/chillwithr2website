import { bookMarkdown, textResponse } from '../../lib/discovery';
export function GET(){return textResponse(bookMarkdown(),'text/markdown');}
