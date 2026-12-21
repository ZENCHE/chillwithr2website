import { episodePages, type EpisodePage } from './episode-pages';
import { capitalise, guestSlug, hasDash, matchesHub, normaliseHandle, type HubRule } from './hub-utils';
import { plainGuestRole } from './monetization';

// Topic hubs group real episodes by the themes that keep coming back on the show.
// Membership is computed from each episode's verified topics (src/content/episodes/ep-XX.json)
// and, where noted, from its verified summary. Intro copy only restates those show notes.
// The build fails if a hub has fewer than MIN_EPISODES episodes, so no thin hub can ship.
export const MIN_EPISODES=3;

interface TopicDef { slug:string; name:string; title:string; description:string; intro:string[]; rule:HubRule; }
const defs:TopicDef[]=[
  {
    slug:'robinhood-chain', name:'Robinhood Chain',
    title:'Robinhood Chain episodes and guests | Chill with R2',
    description:'Every Chill with R2 episode on Robinhood Chain: onchain data, builders shipping on the chain, listings and the State of Blocks view, with chapters and show notes.',
    intro:[
      'Robinhood Chain has been on Chill with R2 since the first episode, when Chill Pill and R2D2 looked back at how the Robinhood Chain thesis had played out and read the Entropy Advisors dashboard to see where money had moved on the chain. Later shows marked roughly 100 days of the chain, and Tom Wan of Entropy Advisors walked through what the data said three months in.',
      'Builders came on to explain what they are shipping, from DataLust on Zona to Drew on SlopCash and NFTboi on Umia, while that1618guy set out a framework for the Robinhood Chain ecosystem in State of Blocks. CR2 is not affiliated with Robinhood Markets, Inc.'
    ],
    rule:{topics:['Robinhood Chain']}
  },
  {
    slug:'tokenised-stocks', name:'Tokenised stocks',
    title:'Tokenised stocks on Chill with R2 | Episodes and guests',
    description:'Chill with R2 episodes on tokenised stocks: MiCA and StonkBrokers, Zona credit for tokenised stocks, and how Robinhood and Base approach tokenisation.',
    intro:[
      'Tokenised stocks keep coming up on Chill with R2. SimpleFarmer explained what MiCA compliance means for the StonkBrokers token in Europe, and DataLust described Zona, a borrowing and credit layer for tokenised stocks, including how it handles weekend liquidity.',
      'Tom Wan of Entropy Advisors compared how Robinhood and Coinbase’s Base are taking different routes to tokenisation, guests at Token2049 in Singapore described the talk on the floor about tokenisation, and Abhi of AP Collective covered tokenised stocks in Young Crypto Voices.'
    ],
    rule:{topics:['tokenized stocks']}
  },
  {
    slug:'social-trading', name:'Social and copy trading',
    title:'Social trading and copy trading | Chill with R2 episodes',
    description:'Chill with R2 episodes on social trading and copy trading: social traders as celebrities, social feeds, onchain checks before you follow a trader, and more.',
    intro:[
      'Social trading runs through the show. that1618guy explained how social trading is changing behaviour onchain, Berdyn and banditxbt of PonderCorp asked whether social traders are becoming celebrities, and Zack Brenner of OpenSea explained OpenSea Mobile and its aggregated social trading feed.',
      'The risks get airtime too. Deebs, lead detective at Bubblemaps, explained how onchain investigations into social traders work, why compensated token mentions and side wallets make copy trading risky, and how anyone can do basic checks before following a trader.'
    ],
    rule:{topics:['social trading','copy trading','trading']}
  },
  {
    slug:'ai-and-agents', name:'AI and AI agents',
    title:'AI and AI agents in crypto | Chill with R2 episodes',
    description:'Chill with R2 episodes on AI in crypto: AI agents in trading, AI workflows, the Anthropic IPO, making money with AI and which AI model is best right now.',
    intro:[
      'AI has moved from a side topic to a weekly one on Chill with R2. Justin talked about why VC funds are moving towards AI and deep tech, and later how AI agents are changing trading. Ola explained his workflow from notes to Claude Code and how he keeps his AI agents safe, and the hosts asked whether AI has pulled liquidity out of crypto around the Anthropic IPO.',
      'In Episode 20, Seven of CoConnect and Chewie of ChewieTech covered making money with AI and running a team of AI agents. In Episode 21, Justin Bebis discussed the AI trade and which AI model is best right now.'
    ],
    rule:{topics:['Agentic AI','AI agents','AI','AI productivity','AI bubble','Anthropic IPO']}
  },
  {
    slug:'macro-and-markets', name:'Macro and markets',
    title:'Crypto macro and markets | Chill with R2 episodes',
    description:'Chill with R2 episodes on macro and crypto markets: the dollar index and VIX, Bitcoin charts, CPI and the Fed, stablecoin flows, tariffs and Nvidia.',
    intro:[
      'Every show opens with the hosts on the week in markets, and the Tuesday State of Blocks segment with that1618guy goes deeper on macro and charts. He has read the dollar index and the VIX, explained why he read recent Bitcoin selling as forced, and looked at whether the bottom is in.',
      'Recent episodes covered CPI, the Fed and stablecoin inflows, a quieter market week with steadier stablecoin flows, and Jensen’s return to Nvidia alongside new China tariffs.'
    ],
    rule:{topics:['macro','Macro and charts','Markets','Fed and CPI','tariffs','Nvidia','Stablecoin inflows']}
  },
  {
    slug:'token-launches', name:'Token launches and launchpads',
    title:'Token launches and launchpads | Chill with R2 episodes',
    description:'Chill with R2 episodes on token launches: launchpad incentives, token auctions, who gets the earliest tokens, vesting and when a token makes sense for a product.',
    intro:[
      'How tokens launch, and who gets them first, is a recurring CR2 question. The first episode covered how token launches work on Mosh, Andrew Forte and Justin discussed how launchpad incentives shape the trenches, and NFTboi explained how Umia runs its token auction.',
      'Later shows covered pump.fun’s block zero fee, who gets the earliest tokens and how vesting works on Mosh V1, and, in Episode 21, when a token makes sense for a product and the launchpad race.'
    ],
    rule:{topics:['token launches','token listings','Launchpads','Airdrops and tokens','creator coins','pump.fun']}
  },
  {
    slug:'crypto-marketing', name:'Crypto marketing and creators',
    title:'Crypto marketing, creators and growth | Chill with R2',
    description:'Chill with R2 episodes on crypto marketing and growth: creator and influencer marketing, founder led marketing, small budgets, virality and careers in crypto.',
    intro:[
      'Marketing, creators and growth have become a core CR2 theme. Abhi of AP Collective shared how creator marketing has changed, CK of R3ACH explained why he sees quiet markets as the cheapest time for attention, and Seven and Chewie covered how to spend a small marketing budget and why virality needs conversion and retention.',
      'In Episode 21, Ruto asked whether your feed is your resume, covering breaking into crypto, founder led marketing, airdrops after InfoFi and how brands choose creators.'
    ],
    rule:{topics:['Creator marketing','Influencer marketing','Web3 marketing','Crypto marketing','Founder-led marketing','Creator partnerships','Creator economy','Attention economy','Careers in crypto']}
  },
  {
    slug:'young-crypto-voices', name:'Young Crypto Voices',
    title:'Young Crypto Voices episodes | Chill with R2',
    description:'Every Young Crypto Voices episode on Chill with R2: young founders, builders and marketers on how they got into crypto and what they are building now.',
    intro:[
      'Young Crypto Voices is the Chill with R2 series of conversations with young founders, builders and traders. It started with Matthew Fisher, CEO of Katana, in Episode 13, and has since featured Ola, Abhi of AP Collective, Galileo Wilson of Wilson Growth, CK of R3ACH and Ruto.',
      'Guests share how they got into crypto: Matthew through remittance fees and DeFi, Galileo from flipping sneakers to crypto growth, and Ruto from digital marketing to crypto.'
    ],
    rule:{topics:['Young Crypto Voices'],summary:/Young Crypto Voices/}
  },
  {
    slug:'mosh', name:'Mosh',
    title:'Mosh and Mosh V1 on Chill with R2 | Episodes',
    description:'Chill with R2 episodes on Mosh: token launches on Mosh, its bundle, partner launchpads and trading agents, the Mosh V1 beta and Mosh V1 in its first week.',
    intro:[
      'Justin Bebis, co founder of Mosh, joins the Thursday In the Hood segment, so Mosh comes up often. The show has covered how token launches work on Mosh, Mosh’s bundle, partner launchpads and trading agents, the history of the UV stack behind Mosh, and why Mosh builds for deployers.',
      'Justin walked through the Mosh V1 beta in Episode 13, Justin Bebis and Steven Vinyl explained who gets the earliest tokens and how vesting works in Episode 19, and Episode 21 covered Mosh V1 in its first week.'
    ],
    rule:{topics:['Mosh','Mosh V1'],summary:/\bMosh\b/}
  },
  {
    slug:'bitcoin-and-quantum', name:'Bitcoin and the quantum scare',
    title:'Bitcoin and the quantum scare | Chill with R2 episodes',
    description:'Chill with R2 episodes on Bitcoin: weekly chart reads, forced selling, red weeks and whether the quantum threat to Bitcoin is noise or a real risk.',
    intro:[
      'Bitcoin’s run of red weeks and the quantum scare shaped the late 2026 shows. that1618guy read Bitcoin’s weekly chart more than once, the hosts asked how a joint post quantum statement rattled markets in Bitcoin’s ninth red week, and Justin Bebis gave his view on what the quantum news means.',
      'In Episode 20, Seven and Chewie said they see the quantum threat to Bitcoin as a long term risk, not an immediate one.'
    ],
    rule:{topics:['Bitcoin','Quantum computing','Quantum fears','Quantum and Bitcoin'],summary:/\bBitcoin\b|quantum/i}
  },
  {
    slug:'defi-and-onchain-finance', name:'DeFi and onchain finance',
    title:'DeFi and onchain finance | Chill with R2 episodes',
    description:'Chill with R2 episodes on DeFi and onchain finance: Mezzanine tranches, credit for tokenised stocks, onchain data, stablecoins and the Elysium mainnet.',
    intro:[
      'Stephen of Mezzanine explained what onchain means to him, why he thinks most retail has left DeFi for meme coin gambling, and how Mezzanine’s senior and junior tranches work. DataLust described Zona, a borrowing and credit layer for tokenised stocks.',
      'Tom Wan of Entropy Advisors walked through what the data says about Robinhood Chain, and that1618guy discussed the Elysium mainnet launch and how he tracked Montra on Elysium with data.'
    ],
    rule:{topics:['onchain finance','DeFi yields','onchain credit','stablecoins','onchain data','Elysium']}
  },
  {
    slug:'security-and-investigations', name:'Security and onchain investigations',
    title:'Crypto security and onchain investigations | Chill with R2',
    description:'Chill with R2 episodes on crypto security: wallet security, keeping money safe, AI and DeFi security, hacks, and how onchain investigators check traders.',
    intro:[
      'Security comes up whenever the market gets rough. Guests at Token2049 talked about wallet security, the hosts discussed security fears and how to keep money safe after CR2’s first month, and Justin explained why he thinks AI is changing security in DeFi.',
      'Deebs, lead detective at Bubblemaps, explained how onchain investigations into social traders work and how anyone can do basic checks before following a trader, while later shows covered the hack claim around Ansem’s coin and a week of near daily hacks.'
    ],
    rule:{topics:['crypto security','onchain investigations'],summary:/\bsecurity\b|\bhacks?\b/i}
  }
];

export interface HubGuest { name:string; handle:string; slug:string; role:string; }
export interface TopicHub extends TopicDef { path:string; episodes:EpisodePage[]; guests:HubGuest[]; lastmod:string; }

const guestsOf=(pages:EpisodePage[])=>{
  const seen=new Map<string,HubGuest>();
  for(const p of pages) for(const g of p.guests){const k=normaliseHandle(g.handle);if(!seen.has(k)) seen.set(k,{name:g.name,handle:g.handle,slug:guestSlug(g.handle),role:capitalise(plainGuestRole(g.role??''))});}
  return [...seen.values()];
};

function build():TopicHub[]{
  const slugs=new Set<string>();
  return defs.map(d=>{
    const fail=(msg:string)=>{throw new Error(`[topics] ${d.slug}: ${msg}`);};
    if(slugs.has(d.slug)) fail('duplicate slug'); slugs.add(d.slug);
    if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug)) fail('slug must be lowercase kebab case');
    for(const s of [d.name,d.title,d.description,...d.intro]) if(hasDash(s)) fail('contains an em dash or en dash');
    if(d.description.length>170) fail(`description is ${d.description.length} characters; keep it under 170`);
    const eps=episodePages.filter(p=>matchesHub(d.rule,{topics:p.topics,summary:[p.summary,...(p.parts??[]).map(pt=>pt.summary)].join(' ')}));
    if(eps.length<MIN_EPISODES) fail(`only ${eps.length} episodes; a hub needs at least ${MIN_EPISODES}`);
    return {...d,path:`/topics/${d.slug}/`,episodes:eps,guests:guestsOf(eps),lastmod:eps.map(p=>p.lastmod).sort().at(-1)!};
  });
}
export const topicHubs=build();
export const topicBySlug=(slug:string)=>topicHubs.find(t=>t.slug===slug);
/** Topic hubs an episode belongs to, in hub order. */
export const topicsForEpisode=(number:string)=>topicHubs.filter(t=>t.episodes.some(p=>p.number===number));
export const topicsLastmod=topicHubs.map(t=>t.lastmod).sort().at(-1)!;
