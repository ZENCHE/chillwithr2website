import { topicHubs, type TopicHub } from '../../../lib/topics';
import { topicMarkdown, textResponse } from '../../../lib/discovery';
export function getStaticPaths(){return topicHubs.map(hub=>({params:{slug:hub.slug},props:{hub}}));}
export function GET({props}:{props:{hub:TopicHub}}){return textResponse(topicMarkdown(props.hub),'text/markdown');}
