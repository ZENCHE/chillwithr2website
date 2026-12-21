// Where each guest is actually on air, so guest pages only credit a guest with what was
// discussed while they were on. Every boundary is a real chapter time of the episode
// (or of the part, for split episodes), read from the "X joins" style chapter titles in
// src/content/episodes/ep-XX.json. guest-pages.ts fails the build if a time is not a chapter.
//
//   start  first chapter of the guest's segment (inclusive)
//   end    first chapter after the segment (exclusive); omit when it runs to the end
//   part   for split episodes, the part label the times belong to
//
// An episode with no entry here falls back to the summary sentences that name the guest,
// so a new episode never breaks the build, it just gets less specific guest topics.
export interface GuestSegment { guests:string[]; start:string; end?:string; part?:string; }

export const guestSegments:Record<string,GuestSegment[]>={
  '02':[{guests:['Elizacreatez','BigNillCollect','srinigoes'],start:'14:57',end:'1:02:42'}],
  '03':[{guests:['that1618guy'],start:'22:39',end:'54:23'}],
  '04':[{guests:['OxSimpleFarmer'],start:'1:30',end:'26:14'},{guests:['DataLust_xyz'],start:'26:14',end:'58:40'}],
  '05':[{guests:['berdyn','banditxbt'],start:'13:56',end:'33:56'},{guests:['justinbebis'],start:'33:56',end:'1:27:41'}],
  '06':[{guests:['tomwanhh'],start:'18:10',end:'56:18'},{guests:['zjbrenner'],start:'56:18'}],
  '07':[{guests:['AndrewAsksHow','justinbebis'],start:'37:43'}],
  '08':[{guests:['CrypSaf'],start:'23:40',end:'1:02:22'},{guests:['AvgJoesCrypto'],start:'1:02:22'}],
  '09':[{guests:['mil_itia','nftboi_'],start:'23:30',end:'1:00:10'},{guests:['justinbebis'],start:'1:00:10'}],
  '10':[{guests:['phtevenstrong'],start:'21:22',end:'1:04:51'},{guests:['that1618guy'],start:'1:14:57'}],
  '11':[{guests:['Deebs_DeFi'],start:'23:30',end:'1:03:07'},{guests:['justinbebis'],start:'1:03:07'}],
  '12':[{guests:['honey8bb','horkays','marcellovtv'],start:'0:23',end:'36:31'},{guests:['that1618guy'],start:'1:02:14'}],
  '13':[{guests:['mfisher10x'],start:'21:14',end:'1:04:00'},{guests:['justinbebis'],start:'1:04:00'}],
  '14':[{guests:['that1618guy'],start:'1:14:35'}],
  '15':[{guests:['thegreatola'],start:'15:58',end:'1:01:42'},{guests:['justinbebis'],start:'1:01:42'}],
  '16':[{guests:['0xAbhiP'],start:'25:23',end:'1:05:32'},{guests:['that1618guy'],start:'1:19:20'}],
  '17':[{guests:['galileowilson'],start:'20:57',end:'1:04:39'},{guests:['justinbebis'],start:'1:04:39'}],
  '18':[{guests:['CaptainCKeth'],part:'Part 1',start:'18:37'},{guests:['that1618guy'],part:'Part 2',start:'0:00'}],
  '19':[{guests:['justinbebis','StevenVinyl'],part:'Part 2',start:'0:00'}],
  '20':[{guests:['sevenonchain','Chewie_xo'],start:'16:17'}],
  '21':[{guests:['GianTheRios'],start:'16:45',end:'59:07'},{guests:['justinbebis'],start:'59:07'}]
};
