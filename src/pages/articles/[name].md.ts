import { articlesIndexable } from '../../lib/articles';
import { articlesMarkdown, textResponse } from '../../lib/discovery';
// /articles/index.md exists only once a guide is published, like the /articles/ listing in the sitemap.
export function getStaticPaths(){return articlesIndexable?[{params:{name:'index'}}]:[];}
export function GET(){return textResponse(articlesMarkdown(),'text/markdown');}
