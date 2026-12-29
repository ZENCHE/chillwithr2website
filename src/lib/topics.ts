import { episodePages, type EpisodePage } from './episode-pages';
import { capitalise, guestSlug, hasDash, isCalendarDate, latestDate, matchesHub, normaliseHandle, toSeconds, type HubRule } from './hub-utils';
import { plainGuestRole } from './monetization';
import { pageDates } from '../site-config';

// Topic hubs group real episodes by the themes that keep coming back on the show.
// Membership is computed from each episode's verified topics (src/content/episodes/ep-XX.json)
// and, where noted, from its verified summary. Episodes whose topic labels miss a theme they
// clearly cover are added in `also`, each with the chapter times that show the coverage; the
// build fails if any of those times is not a real chapter of that episode.
// Intro copy only restates those show notes.
// The build fails if a hub has fewer than MIN_EPISODES episodes, so no thin hub can ship.
//
// `evidence` matches the theme in a guest's own segment (chapter titles and the show note
// sentences that name the guest). guest-pages.ts uses it so a guest is only credited with a
// topic when it came up while they were on, never with what another speaker covered.
//
// `updated` is the date of the last substantive edit to a hub's own copy. Hub lastmod is the
// latest of that, the hubs' publication date (pageDates.topics) and the episodes listed.
export const MIN_EPISODES=3;

interface TopicDef { slug:string; name:string; title:string; description:string; intro:string[]; rule:HubRule; also?:Record<string,string[]>; evidence:RegExp; updated?:string; }
const defs:TopicDef[]=[
  {
    slug:'robinhood-chain', name:'Robinhood Chain',
    title:'Robinhood Chain episodes and guests | Chill with R2',
    description:'Every Chill with R2 episode on Robinhood Chain: onchain data, builders shipping on the chain, listings and the State of Blocks view, with chapters and show notes.',
    intro:[
      'Robinhood Chain has been on Chill with R2 since the first episode, when Chill Pill and R2D2 looked back at how the Robinhood Chain thesis had played out and read the Entropy Advisors dashboard to see where money had moved on the chain. Later shows marked roughly 100 days of the chain, and Tom Wan of Entropy Advisors walked through what the data said three months in.',
      'Builders came on to explain what they are shipping, from DataLust on Zona to Drew on SlopCash and NFTboi on Umia, while that1618guy set out a framework for the Robinhood Chain ecosystem in State of Blocks.',
      'In Episode 16 the hosts covered Robinhood Chain bouncing back and what is next for the chain, and in Episode 17 Justin Bebis explained Builder Boosts, agent managed markets with Mosh on Robinhood Chain. CR2 is not affiliated with Robinhood Markets, Inc.'
    ],
    rule:{topics:['Robinhood Chain']},
    // Ep 16: "Robinhood Chain bounces" and "Pons and what is next for Robinhood Chain". Ep 17: "Builder Boosts ... Mosh on Robinhood Chain".
    // Ep 23: "Robinhood Chain, liquidity and competing investments" (that1618guy's takeaway on the chain's stablecoin inflows).
    also:{'16':['12:05','1:50:17'],'17':['1:42:11'],'23':['30:55']},
    evidence:/Robinhood|\bPONS\b|hackathon/i,
    updated:'2026-12-21'
  },
  {
    slug:'tokenised-stocks', name:'Tokenised stocks',
    title:'Tokenised stocks on Chill with R2 | Episodes and guests',
    description:'Chill with R2 episodes on tokenised stocks: MiCA and StonkBrokers, Zona credit for tokenised stocks, and how Robinhood and Base approach tokenisation.',
    intro:[
      'Tokenised stocks keep coming up on Chill with R2. SimpleFarmer explained what MiCA compliance means for the StonkBrokers token in Europe, and DataLust described Zona, a borrowing and credit layer for tokenised stocks, including how it handles weekend liquidity.',
      'Tom Wan of Entropy Advisors compared how Robinhood and Coinbase’s Base are taking different routes to tokenisation, guests at Token2049 in Singapore described the talk on the floor about tokenisation, and Abhi of AP Collective covered tokenised stocks in Young Crypto Voices.',
      'Matthew Fisher, CEO of Katana, talked about tokenised stocks and why he thinks perps are still early, and that1618guy noted that the supply of tokenised stocks on Robinhood Chain kept rising over 30 days.'
    ],
    rule:{topics:['tokenized stocks']},
    // Ep 12: "Robinhood Chain TVL, stock token supply and PONS revenue". Ep 13: "Tokenized stocks, and why he thinks perps are still early".
    also:{'12':['1:43:18'],'13':['48:03']},
    evidence:/tokeni[sz]ed stocks?|stock tokens?|tokeni[sz]ation/i,
    updated:'2026-12-21'
  },
  {
    slug:'social-trading', name:'Social and copy trading',
    title:'Social trading and copy trading | Chill with R2 episodes',
    description:'Chill with R2 episodes on social trading and copy trading: social traders as celebrities, social feeds, onchain checks before you follow a trader, and more.',
    intro:[
      'Social trading runs through the show. that1618guy explained how social trading is changing behaviour onchain, Berdyn and banditxbt of PonderCorp asked whether social traders are becoming celebrities, and Zack Brenner of OpenSea explained OpenSea Mobile and its aggregated social trading feed.',
      'Guests at Solana’s Breakpoint described trading competitions drawing crowds and traders as athletes. The risks get airtime too. Deebs, lead detective at Bubblemaps, explained how onchain investigations into social traders work, why compensated token mentions and side wallets make copy trading risky, and how anyone can do basic checks before following a trader.'
    ],
    // The bare "trading" label is not used: it tagged Ep 08, whose notes never cover social or copy trading.
    rule:{topics:['social trading','copy trading']},
    // Ep 10: "Social trading exposés and Bubblemaps". Ep 12: "The trading competition and traders as athletes".
    // Ep 18: "A week in a trading competition: staying capital efficient". Ep 23: "that1618guy joins: social trading and Pump.fun".
    also:{'10':['16:02'],'12':['20:04'],'18':['3:55'],'23':['14:04']},
    evidence:/social trad|copy trad|traders? (as|are becoming|the new) (athletes|celebrities)|follow(ing)? (a|them|they)|trading competition|aggregated (social )?(trading )?feed/i,
    updated:'2026-12-21'
  },
  {
    slug:'ai-and-agents', name:'AI and AI agents',
    title:'AI and AI agents in crypto | Chill with R2 episodes',
    description:'Chill with R2 episodes on AI in crypto: AI agents in trading, AI workflows, the Anthropic IPO, making money with AI and which AI model is best right now.',
    intro:[
      'AI has moved from a side topic to a weekly one on Chill with R2. Justin talked about why VC funds are moving towards AI and deep tech, and later how AI agents are changing trading. Ola explained his workflow from notes to Claude Code and how he keeps his AI agents safe, and the hosts asked whether AI has pulled liquidity out of crypto around the Anthropic IPO.',
      'that1618guy asked whether the White House move around Nvidia was the start of an AI bailout and whether the AI fear on the timeline was overblown, and CK of R3ACH discussed how AI changes creator incentives.',
      'In Episode 20, Seven of CoConnect and Chewie of ChewieTech covered making money with AI and running a team of AI agents. In Episode 21, Justin Bebis discussed the AI trade and which AI model is best right now.'
    ],
    rule:{topics:['Agentic AI','AI agents','AI','AI productivity','AI bubble','Anthropic IPO']},
    // Ep 14: "Building the site with AI", "Jensen's return and an AI bailout". Ep 16: "AI fear on the timeline", "is the AI fear overblown?". Ep 18: "Is AI eating crypto?".
    // Ep 01: "Bundle fees sent to the AI agent swarm". Ep 02: "Side events: ... KPMG and agentic finance".
    // Ep 07: "Both wolves, token issuance and off-topic: politics and AI". Ep 19: "Holder rewards and the agentic liquid fund", "Justin's case for a break-even worst case with the agentic liquid fund".
    // Ep 22 Part 2: "Consumer AI stickiness and how AI agents are reshaping jobs", "AI taxes, corporate margins and what capitalism looks like next".
    // Ep 23: "AI agents, jobs and enterprise adoption", "Automation taxes and universal basic income".
    also:{'01':['1:06:46'],'02':['46:48'],'07':['1:49:16'],'14':['38:38','1:14:35'],'16':['4:35','1:19:20'],'18':['42:29'],'19':['33:20','1:01:56'],'22':['4:13','8:41'],'23':['38:24','52:57']},
    evidence:/\bAI\b|agentic|\bagents?\b|Claude|Anthropic|OpenAI/,
    updated:'2026-12-21'
  },
  {
    slug:'macro-and-markets', name:'Macro and markets',
    title:'Crypto macro and markets | Chill with R2 episodes',
    description:'Chill with R2 episodes on macro and crypto markets: the dollar index and VIX, Bitcoin charts, CPI and the Fed, stablecoin flows, tariffs and Nvidia.',
    intro:[
      'Every show opens with the hosts on the week in markets, and the Tuesday State of Blocks segment with that1618guy goes deeper on macro and charts. He has read the dollar index and the VIX, explained why he read recent Bitcoin selling as forced, and looked at whether the bottom is in.',
      'Recent episodes covered CPI, the Fed and stablecoin inflows, a quieter market week with steadier stablecoin flows, and Jensen’s return to Nvidia alongside new China tariffs.'
    ],
    rule:{topics:['macro','Macro and charts','Markets','Fed and CPI','tariffs','Nvidia','Stablecoin inflows']},
    // Ep 08: "How he sees the rest of Q4". Ep 11: "the week's market mood", "Volatility". Ep 15: "Ola's market view: bearish now, bullish on what comes next", "AI and crypto fighting over the same dollar, and has the bubble popped?" (verified topic "AI bubble"). Ep 16: "Market overview: Bitcoin risk off". Ep 17: "Market makers, and who is really selling".
    // Ep 22 Part 2: "Market stress index: S&P 500 and Bitcoin washout analogs", "Bitcoin and Nvidia correlation, AI stock positioning and peak fear".
    // Ep 23: "Robinhood Chain, liquidity and competing investments" (Bitcoin, Nvidia and Micron off their highs), "2027 predictions, market reactions and new launches".
    also:{'08':['1:13:11'],'11':['3:24','7:29'],'15':['57:16','1:09:27'],'16':['1:23:57'],'17':['1:28:47'],'22':['16:38','21:33'],'23':['30:55','59:31']},
    // "market view" is Ola's own Ep 15 chapter (57:16, in his segment), so the chapter that puts Ep 15
    // in this hub also credits him with it. It appears nowhere else in the show notes.
    evidence:/macro|\bDXY\b|dollar index|\bVIX\b|\bCPI\b|\bFed\b|tariffs?|Nvidia|stablecoin (flows|inflows|outflows)|market (overview|mood|view)|rest of Q4|read on Q4|forced selling|bottom|risk.off|who (is really|was) selling|AI trade|AI bubble|washouts?|\bEMAs?\b|altcoins?/i,
    updated:'2026-12-21'
  },
  {
    slug:'token-launches', name:'Token launches and launchpads',
    title:'Token launches and launchpads | Chill with R2 episodes',
    description:'Chill with R2 episodes on token launches: launchpad incentives, token auctions, who gets the earliest tokens, vesting and when a token makes sense for a product.',
    intro:[
      'How tokens launch, and who gets them first, is a recurring CR2 question. The first episode covered how token launches work on Mosh, Andrew Forte and Justin discussed how launchpad incentives shape the trenches, and NFTboi explained how Umia runs its token auction.',
      'Later shows covered pump.fun’s block zero fee, who gets the earliest tokens and how vesting works on Mosh V1, and, in Episode 21, when a token makes sense for a product and the launchpad race.'
    ],
    rule:{topics:['token launches','token listings','Launchpads','Airdrops and tokens','creator coins','pump.fun']},
    // Ep 02: "PONS listings and what a Robinhood listing would mean".
    // Ep 05: "How the Mosh bundle and post-bundle sales work", "Partner launchpads". Ep 12: "Launchpads, perps and trading on mobile".
    // Ep 13: "Mosh V1 ... walk through the beta", "Fairer bundles, serial deployers". Ep 16: "pump.fun on bundles and the block zero fee", "Montra and Elysium: why the launchpad war matters".
    // Ep 17: "Mosh V1 next week: a launchpad operating system".
    also:{'02':['4:42'],'05':['54:03','1:00:06'],'12':['1:54:22'],'13':['1:12:58','1:26:23'],'16':['18:02','1:35:23'],'17':['1:51:22']},
    evidence:/token launch|launchpad|launch(ing)? a token|launch curve|bundle|block zero|vesting|token auction|early bid|presale|airdrop|creator coin|listing|token make sense|deployer|cheapest tokens/i,
    updated:'2026-12-21'
  },
  {
    slug:'crypto-marketing', name:'Crypto marketing and creators',
    title:'Crypto marketing, creators and growth | Chill with R2',
    description:'Chill with R2 episodes on crypto marketing and growth: creator and influencer marketing, founder led marketing, small budgets, virality and careers in crypto.',
    intro:[
      'Marketing, creators and growth have become a core CR2 theme. Abhi of AP Collective shared how creator marketing has changed, CK of R3ACH explained why he sees quiet markets as the cheapest time for attention, and Seven and Chewie covered how to spend a small marketing budget and why virality needs conversion and retention.',
      'In Episode 21, Ruto asked whether your feed is your resume, covering breaking into crypto, founder led marketing, airdrops after InfoFi and how brands choose creators.'
    ],
    rule:{topics:['Creator marketing','Influencer marketing','Web3 marketing','Crypto marketing','Founder-led marketing','Creator partnerships','Creator economy','Attention economy','Careers in crypto']},
    // Ep 17: Galileo Wilson of Wilson Growth, "Working with Whop, and building in public", "Reaching new audiences".
    // Ep 04: "Creator capital markets meet social trading". Ep 11: "pump.fun's rewards and the KOL deals".
    // Ep 12: "Creators at the conference". Ep 14: "Ansem's coin, the hack claim and creator coin accountability".
    // Ep 22 Part 1: "What is a Crypto Twitter account worth? Creator monetisation", "1 million views on consumer short-form video vs B2B attention on X".
    also:{'04':['15:56'],'11':['34:07'],'12':['25:33'],'14':['7:41'],'17':['33:41','37:00'],'22':['28:24','35:02']},
    evidence:/marketing|creators?\b|influencer|\bKOL\b|campaign budget|clipp|\bgrowth\b|new audiences|\bbrands?\b|virality|viral|job in crypto|building in public|feed is your resume/i,
    updated:'2026-12-21'
  },
  {
    slug:'young-crypto-voices', name:'Young Crypto Voices',
    title:'Young Crypto Voices episodes | Chill with R2',
    description:'Every Young Crypto Voices episode on Chill with R2: young founders, builders and marketers on how they got into crypto and what they are building now.',
    intro:[
      'Young Crypto Voices is the Chill with R2 series of conversations with young founders, builders and traders. It started with Matthew Fisher, CEO of Katana, in Episode 13, and has since featured Ola, Abhi of AP Collective, Galileo Wilson of Wilson Growth, CK of R3ACH and Ruto.',
      'Guests share how they got into crypto: Matthew through remittance fees and DeFi, Galileo from flipping sneakers to crypto growth, and Ruto from digital marketing to crypto.'
    ],
    rule:{topics:['Young Crypto Voices'],summary:/Young Crypto Voices/},
    evidence:/Young Crypto Voices/
  },
  {
    slug:'mosh', name:'Mosh',
    title:'Mosh and Mosh V1 on Chill with R2 | Episodes',
    description:'Chill with R2 episodes on Mosh: token launches on Mosh, its bundle, partner launchpads and trading agents, the Mosh V1 beta and Mosh V1 in its first week.',
    intro:[
      'Justin Bebis, co founder of Mosh, joins the Thursday In the Hood segment, so Mosh comes up often. The show has covered how token launches work on Mosh, Mosh’s bundle, partner launchpads and trading agents, the history of the UV stack behind Mosh, and why Mosh builds for deployers.',
      'Justin walked through the Mosh V1 beta in Episode 13, Justin Bebis and Steven Vinyl explained who gets the earliest tokens and how vesting works in Episode 19, and Episode 21 covered Mosh V1 in its first week.'
    ],
    rule:{topics:['Mosh','Mosh V1'],summary:/\bMosh\b/},
    evidence:/\bMosh\b|\bbun\b|Builder Hub|UV (stack|harness)/i
  },
  {
    slug:'bitcoin-and-quantum', name:'Bitcoin and the quantum scare',
    title:'Bitcoin and the quantum scare | Chill with R2 episodes',
    description:'Chill with R2 episodes on Bitcoin: weekly chart reads, forced selling, red weeks and whether the quantum threat to Bitcoin is noise or a real risk.',
    intro:[
      'Bitcoin’s run of red weeks and the quantum scare shaped the late 2026 shows. that1618guy read Bitcoin’s weekly chart more than once, the hosts asked how a joint post quantum statement rattled markets in Bitcoin’s ninth red week, and Justin Bebis gave his view on what the quantum news means.',
      'In Episode 20, Seven and Chewie said they see the quantum threat to Bitcoin as a long term risk, not an immediate one.'
    ],
    rule:{topics:['Bitcoin','Quantum computing','Quantum fears','Quantum and Bitcoin'],summary:/\bBitcoin\b|quantum/i},
    // Ep 03: "the pullback and Bitcoin's trend change". Ep 06: "Tom's view on Bitcoin". Ep 13: "the IPO, liquidity and Bitcoin".
    // Ep 19: "There is hope, a week after the quantum panic". Ep 21: "Is the quantum scare overblown?".
    // Ep 23: "Adam Back and whether he knows Satoshi", "Justin's 2027 outlook: quantum fears, selling pressure and AI".
    also:{'03':['22:39'],'06':['51:33'],'13':['1:04:00'],'19':['21:55'],'21':['18:48'],'23':['7:01','1:04:11']},
    // "the Bitcoin chart" alone is not matched: in Ep 18 it describes an agency's revenue, not Bitcoin.
    evidence:/quantum|Bitcoin's|weekly (chart|candles?)|red week|forced selling|Bitcoin selling|Bitcoin risk|risk.off|Satoshi|view on Bitcoin|liquidity and Bitcoin|trend change on Bitcoin|\bBTC\b/i,
    updated:'2026-12-21'
  },
  {
    slug:'defi-and-onchain-finance', name:'DeFi and onchain finance',
    title:'DeFi and onchain finance | Chill with R2 episodes',
    description:'Chill with R2 episodes on DeFi and onchain finance: Mezzanine tranches, credit for tokenised stocks, onchain data, stablecoins and the Elysium mainnet.',
    intro:[
      'Stephen of Mezzanine explained what onchain means to him, why he thinks most retail has left DeFi for meme coin gambling, and how Mezzanine’s senior and junior tranches work. DataLust described Zona, a borrowing and credit layer for tokenised stocks.',
      'Tom Wan of Entropy Advisors walked through what the data says about Robinhood Chain, and that1618guy discussed the Elysium mainnet launch and how he tracked Montra on Elysium with data.'
    ],
    rule:{topics:['onchain finance','DeFi yields','onchain credit','stablecoins','onchain data','Elysium']},
    // Ep 03: "Dashboard: project tokens and the market dump" (the Robinhood Chain dashboard numbers).
    // Ep 09: "AI and security: hacks, audits and DeFi safeguards". Ep 13: "What Katana is, and how perps work", "Why Katana bought its core apps".
    also:{'03':['13:39'],'09':['1:38:15'],'13':['43:41','54:48']},
    evidence:/DeFi|onchain finance|onchain financial|tranches?|credit|yields?|stablecoins?|onchain data|dashboard|data says|with data|Elysium|Montra|\bperps\b|Katana|core apps|Zona|RWAs?/i,
    updated:'2026-12-21'
  },
  {
    slug:'security-and-investigations', name:'Security and onchain investigations',
    title:'Crypto security and onchain investigations | Chill with R2',
    description:'Chill with R2 episodes on crypto security: wallet security, keeping money safe, AI and DeFi security, hacks, and how onchain investigators check traders.',
    intro:[
      'Security comes up whenever the market gets rough. Guests at Token2049 talked about wallet security, the hosts discussed security fears and how to keep money safe after CR2’s first month, and Justin explained why he thinks AI is changing security in DeFi.',
      'Deebs, lead detective at Bubblemaps, explained how onchain investigations into social traders work and how anyone can do basic checks before following a trader, while later shows covered the hack claim around Ansem’s coin and a week of near daily hacks.'
    ],
    rule:{topics:['crypto security','onchain investigations'],summary:/\bsecurity\b|\bhacks?\b/i},
    // Ep 03: "Bubblemaps exposés". Ep 07: "Another exposé". Ep 10: "hack fears". Ep 12: "AI hacking risk". Ep 16: "a risky third-party link and staying safe".
    // Ep 17: "How safe are the agents? Security". Ep 20: "Funded products with security holes".
    also:{'03':['4:27'],'07':['12:17'],'10':['41:32'],'12':['1:15:13'],'16':['7:48'],'17':['1:43:50'],'20':['52:39']},
    evidence:/secur|\bhack|\bsafe|exposé|investigat|detective|check a trader|before (you )?follow/i,
    updated:'2026-12-21'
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
    // Every curated episode must exist and every evidence time must be one of its chapters.
    for(const [n,times] of Object.entries(d.also??{})){
      const p=episodePages.find(x=>x.number===n)??fail(`also lists Episode ${n}, which has no episode page`) as never;
      if(!times.length) fail(`also lists Episode ${n} without chapter evidence`);
      const all=[...p.chapters,...(p.parts??[]).flatMap(pt=>pt.chapters)];
      for(const t of times) if(!all.some(c=>c.seconds===toSeconds(t))) fail(`evidence ${t} is not a chapter of Episode ${n}`);
      if(matchesHub(d.rule,{topics:p.topics,summary:[p.summary,...(p.parts??[]).map(pt=>pt.summary)].join(' ')})) fail(`Episode ${n} already matches the rule; remove it from also`);
    }
    if(d.updated&&!isCalendarDate(d.updated)) fail('updated must be a real YYYY-MM-DD date');
    const eps=episodePages.filter(p=>!!d.also?.[p.number]||matchesHub(d.rule,{topics:p.topics,summary:[p.summary,...(p.parts??[]).map(pt=>pt.summary)].join(' ')}));
    if(eps.length<MIN_EPISODES) fail(`only ${eps.length} episodes; a hub needs at least ${MIN_EPISODES}`);
    return {...d,path:`/topics/${d.slug}/`,episodes:eps,guests:guestsOf(eps),lastmod:latestDate(pageDates.topics,d.updated,...eps.map(p=>p.lastmod))};
  });
}
export const topicHubs=build();
export const topicBySlug=(slug:string)=>topicHubs.find(t=>t.slug===slug);
/** Topic hubs an episode belongs to, in hub order. */
export const topicsForEpisode=(number:string)=>topicHubs.filter(t=>t.episodes.some(p=>p.number===number));
export const topicsLastmod=topicHubs.map(t=>t.lastmod).sort().at(-1)!;
