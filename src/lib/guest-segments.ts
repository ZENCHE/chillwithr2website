// Where each guest is actually on air, so guest pages only credit a guest with what was
// discussed while they were on. Every boundary is a real chapter time of the episode
// (or of the part, for split episodes), read from the "X joins" style chapter titles in
// src/content/episodes/ep-XX.json. guest-pages.ts fails the build if a time is not a chapter.
//
//   start  first chapter of the guest's segment (inclusive)
//   end    first chapter after the segment (exclusive); omit when it runs to the end
//   part   for split episodes, the part label the times belong to
//   own    for segments with several guests: the chapter times the show notes credit to one
//          guest (a chapter title, summary clause or takeaway that names them as the speaker).
//          Every other chapter of a shared segment is shown on each guest's page under a
//          neutral "shared conversation" label, never as one guest's own contribution, and a
//          chapter owned by one guest is not listed on the other guest's page at all.
//
// A guest may be in more than one segment of an episode (Ep 19: Justin Bebis alone from 0:00,
// then with Steven Vinyl from 1:55, when Steven joins).
//
// An episode with no entry here falls back to the summary sentences that name the guest,
// so a new episode never breaks the build, it just gets less specific guest topics.
export interface GuestSegment { guests:string[]; start:string; end?:string; part?:string; own?:Record<string,string[]>; }

export const guestSegments:Record<string,GuestSegment[]>={
  // Chapters whose titles name one guest: Eliza joining (Ep 02), Berdyn's bull case (Ep 05), Andrew Forte joining (Ep 07).
  '02':[{guests:['Elizacreatez','BigNillCollect','srinigoes'],start:'14:57',end:'1:02:42',own:{Elizacreatez:['14:57']}}],
  '03':[{guests:['that1618guy'],start:'22:39',end:'54:23'}],
  '04':[{guests:['OxSimpleFarmer'],start:'1:30',end:'26:14'},{guests:['DataLust_xyz'],start:'26:14',end:'58:40'}],
  '05':[{guests:['berdyn','banditxbt'],start:'13:56',end:'33:56',own:{berdyn:['24:17']}},{guests:['justinbebis'],start:'33:56',end:'1:27:41'}],
  '06':[{guests:['tomwanhh'],start:'18:10',end:'56:18'},{guests:['zjbrenner'],start:'56:18'}],
  '07':[{guests:['AndrewAsksHow','justinbebis'],start:'37:43',own:{AndrewAsksHow:['37:43']}}],
  '08':[{guests:['CrypSaf'],start:'23:40',end:'1:02:22'},{guests:['AvgJoesCrypto'],start:'1:02:22'}],
  // Ep 09: the summary credits SlopCash to Drew and Umia's auction and decision markets to NFTboi.
  // Drew: SlopCash (24:56) and private security findings (38:30, takeaway "which Drew says ...
  // security findings go privately to the maintainer"). NFTboi: the Umia auction (28:14), token
  // only ventures and the full stack launch (35:20) with investor information (44:13, takeaway
  // "NFTboi describes Umia as a full-stack launch route ... investor information"), the early
  // bid (47:20) and decision markets (51:59). The joining chapter is shared.
  '09':[{guests:['mil_itia','nftboi_'],start:'23:30',end:'1:00:10',own:{mil_itia:['24:56','38:30'],nftboi_:['28:14','35:20','44:13','47:20','51:59']}},{guests:['justinbebis'],start:'1:00:10'}],
  '10':[{guests:['phtevenstrong'],start:'21:22',end:'1:04:51'},{guests:['that1618guy'],start:'1:14:57'}],
  '11':[{guests:['Deebs_DeFi'],start:'23:30',end:'1:03:07'},{guests:['justinbebis'],start:'1:03:07'}],
  '12':[{guests:['honey8bb','horkays','marcellovtv'],start:'0:23',end:'36:31'},{guests:['that1618guy'],start:'1:02:14'}],
  '13':[{guests:['mfisher10x'],start:'21:14',end:'1:04:00'},{guests:['justinbebis'],start:'1:04:00'}],
  '14':[{guests:['that1618guy'],start:'1:14:35'}],
  '15':[{guests:['thegreatola'],start:'15:58',end:'1:01:42'},{guests:['justinbebis'],start:'1:01:42'}],
  '16':[{guests:['0xAbhiP'],start:'25:23',end:'1:05:32'},{guests:['that1618guy'],start:'1:19:20'}],
  '17':[{guests:['galileowilson'],start:'20:57',end:'1:04:39'},{guests:['justinbebis'],start:'1:04:39'}],
  '18':[{guests:['CaptainCKeth'],part:'Part 1',start:'18:37'},{guests:['that1618guy'],part:'Part 2',start:'0:00'}],
  // Ep 19 Part 2: Justin Bebis joins at 0:00, Steven Vinyl at 1:55. Steven: his joining chapter and
  // the launch video (takeaway "Steven Vinyl explains how the Mosh launch video was made").
  // Justin, from takeaways that name him as the speaker: V1 landing on the beach (8:26), block
  // zero (22:13), meme coins versus real businesses (28:04), rug risk (31:18), listings (37:43),
  // public profiles (42:13), his agentic liquid fund case (1:01:56), the launch curve (1:10:11)
  // and many small wins (1:24:10).
  '19':[
    {guests:['justinbebis'],part:'Part 2',start:'0:00',end:'1:55'},
    {guests:['justinbebis','StevenVinyl'],part:'Part 2',start:'1:55',own:{StevenVinyl:['1:55','3:13'],justinbebis:['8:26','22:13','28:04','31:18','37:43','42:13','1:01:56','1:10:11','1:24:10']}}
  ],
  // Ep 20: separate chapters for Chewie's story (22:46), Seven's background (25:53) and how Seven
  // would spend a small campaign budget (55:03). The rest is one shared conversation.
  '20':[{guests:['sevenonchain','Chewie_xo'],start:'16:17',own:{Chewie_xo:['22:46'],sevenonchain:['25:53','55:03']}}],
  '21':[{guests:['GianTheRios'],start:'16:45',end:'59:07'},{guests:['justinbebis'],start:'59:07'}]
};
