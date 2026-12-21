import { articleRoutes, type Article } from '../../../lib/articles';
import { articleMarkdown, textResponse } from '../../../lib/discovery';
// Published guides only. Drafts are built only in a local preview (CR2_PREVIEW_DRAFTS=1).
export function getStaticPaths(){return articleRoutes.map(article=>({params:{slug:article.slug},props:{article}}));}
export function GET({props}:{props:{article:Article}}){return textResponse(articleMarkdown(props.article),'text/markdown');}
