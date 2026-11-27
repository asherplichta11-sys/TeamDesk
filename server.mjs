import http from 'node:http';
import {readFile,writeFile,rename,mkdir,unlink} from 'node:fs/promises';
import {randomBytes,createHmac,scryptSync,timingSafeEqual} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {accountPermissions, createTemporaryPassword, hashPassword, normalizePermissions, publicAccount, passwordPolicyError, validEmail, validUsername, verifyPassword} from './account-security.mjs';
import {collegeAlumniSeed, scanCollegeAlumnus} from './college-alumni.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const dataPath=path.join(root,'data/content.json');
const accountsPath=process.env.ACCOUNTS_FILE || path.join(root,'data/accounts.json');
const hosted = process.env.VERCEL === '1';
const loginUsername = process.env.SITE_LOGIN_USERNAME || '';
const passwordVerifier = (process.env.SITE_LOGIN_PASSWORD_HASH || '').split(':');
const passwordSalt = /^[a-f0-9]{32}$/.test(passwordVerifier[0] || '') ? Buffer.from(passwordVerifier[0], 'hex') : null;
const passwordHash = /^[a-f0-9]{128}$/.test(passwordVerifier[1] || '') ? Buffer.from(passwordVerifier[1], 'hex') : null;
const viewerUsername = process.env.GENERAL_LOGIN_USERNAME || '';
const coachPermissions = ['editRoster','editGames','editStats','editDeflections','editTeamColors','refreshStats'];
function accountPermissionsForRole(value, isCoach, isManager=false){const permissions=normalizePermissions(value);if(isCoach||isManager)for(const key of coachPermissions)permissions[key]=true;return permissions;}
const viewerPasswordVerifier = (process.env.GENERAL_LOGIN_PASSWORD_HASH || '').split(':');
const viewerPasswordAccount = {passwordSalt:viewerPasswordVerifier[0],passwordHash:viewerPasswordVerifier[1]};
const sessionKey = process.env.SITE_LOGIN_SESSION_KEY || process.env.ADMIN_SESSION_KEY;
const cookieSecurity = hosted ? '; Secure' : '';
const blobPath = 'basketball/content.json';
const accountsBlobPath = 'basketball/accounts.json';
const tigerShootingIndexPath='basketball/tiger-shooting/sessions.json';
const readSeed = async () => JSON.parse(await readFile(dataPath, 'utf8'));
function ensureOpponentTeams(content){
  content.opponentTeams ||= [];
  const slug=value=>String(value||'team').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const placeholder=game=>game?.isTournament===true||['kingofthebluegrass','louisvilleinvitationtournament'].includes(String(game?.opponent||'').toLowerCase().replace(/[^a-z]/g,''));
  for(const game of content.games||[]){
    if(placeholder(game))continue;
    const id=`opp-${slug(game.opponent)}`;
    if((content.deletedScoutingTeamIds||[]).includes(game.opponentTeamId)||(content.deletedScoutingTeamIds||[]).includes(id))continue;
    let team=content.opponentTeams.find(item=>item.id===game.opponentTeamId)||content.opponentTeams.find(item=>item.name.trim().toLowerCase()===String(game.opponent||'').trim().toLowerCase())||content.opponentTeams.find(item=>item.id===id);
    if(!team){team={id,name:game.opponent,notes:'',sources:[],players:structuredClone(game.opponentRoster||[])};content.opponentTeams.push(team)}
    if(!game.opponentTeamId)game.opponentTeamId=team.id;
    if(!team.players?.length&&game.opponentRoster?.length)team.players=structuredClone(game.opponentRoster);
  }
  return content;
}
let refreshRunning = false;
const opponentRosterRefreshes = new Set();
const alumniRefreshes = new Set();
let alumniCronRunning = false;

function ensureCollegeAlumni(content){
  const saved=Array.isArray(content.collegeAlumni)?content.collegeAlumni:[];
  const byId=new Map(saved.map(profile=>[profile.id,profile]));
  content.collegeAlumni=collegeAlumniSeed.map(seed=>{const previous=byId.get(seed.id),profile={...structuredClone(seed),...(previous||{}),id:seed.id,name:seed.name,college:seed.college,team:seed.team,rosterUrl:seed.rosterUrl,scheduleUrl:seed.scheduleUrl,statsUrl:seed.statsUrl,officialProfileUrl:previous?.officialProfileUrl||seed.officialProfileUrl};if(previous&&(previous.statsVersion||0)<(seed.statsVersion||0)){for(const key of ['stats','schedule','gameStats','recentGames','sources','jerseyNumber','position','classYear','height','status','lastUpdated'])profile[key]=structuredClone(seed[key]);profile.statsVersion=seed.statsVersion;profile.lastError=''}else if(previous&&(previous.statsVersion||0)<3){profile.statsVersion=3;profile.status='refresh-needed'}return profile});
  return content;
}
function mergeAlumniGameStats(existing=[],scanned=[]){
  const merged=new Map((Array.isArray(existing)?existing:[]).map(game=>[`${game.date}|${String(game.opponent||'').toLowerCase()}`,game]));
  for(const game of scanned||[]){const key=`${game.date}|${String(game.opponent||'').toLowerCase()}`;merged.set(key,game)}
  return [...merged.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
function mergeAlumniSeasonStats(existing={},scanned={}){
  const merged={...(existing||{})};
  for(const [key,value] of Object.entries(scanned||{}))if(value!==null&&value!==undefined&&value!=='')merged[key]=value;
  return merged;
}

async function readContent() {
  if (hosted) {
    const {get} = await import('@vercel/blob');
    const content = await get(blobPath, {access: 'private', useCache: false});
    if (content?.stream) {
      const saved = await new Response(content.stream).json();
      delete saved.rosterArchive;
      if (Object.hasOwn(saved, 'practiceSessions')) {
        delete saved.practiceSessions;
        await saveContent(saved);
      }
      const seed = await readSeed();
      if (saved.season === seed.season && saved.scheduleVersion !== seed.scheduleVersion) {
        // Seed fixtures once for existing content. Keep scores and staff-edited details.
        const opponentKey = value => String(value || '').toLowerCase()
          .replace(/ high school$| school$/g, '').replace(/[^a-z0-9]/g, '');
        for (const fixture of seed.games) {
          const existing = saved.games.find(game => game.id === fixture.id ||
            (game.date === fixture.date && opponentKey(game.opponent) === opponentKey(fixture.opponent)));
          if (existing) {
            existing.time ??= fixture.time;
            existing.venue ??= fixture.venue;
          } else {
            saved.games.push(fixture);
          }
        }
        saved.games.sort((a, b) => a.date.localeCompare(b.date));
        saved.scheduleVersion = seed.scheduleVersion;
      }
      if ((saved.programContentVersion ?? 0) < 2) {
        const years = new Set(saved.history.map(entry => String(entry.year)));
        saved.history.push(...seed.history.filter(entry => !years.has(String(entry.year))));
        saved.history.sort((a, b) => String(a.year).localeCompare(String(b.year)));
        saved.historyEras ??= seed.historyEras;
        // Correct the previous stock copy while retaining custom era descriptions.
        const titleEra = saved.historyEras.find(era => era.period === '1958–1962' &&
          era.body?.startsWith('A late shot by Larry Duddy kept the 1958 regional run alive'));
        if (titleEra) {
          titleEra.body = titleEra.body.replace('1958 regional run', '1958 district tournament run');
          titleEra.source = seed.historyEras.find(era => era.period === '1958–1962').source;
        }
        saved.championshipGames ??= seed.championshipGames;
        saved.staff ??= seed.staff;
        saved.programContentVersion = 2;
      }
      if (saved.programContentVersion < 3) {
        saved.playerSpotlights ??= seed.playerSpotlights;
        saved.programContentVersion = 3;
      }
      if (saved.programContentVersion < 4) {
        saved.playerSpotlights ??= [];
        const existing = new Map(saved.playerSpotlights.map(player => [player.name, player]));
        for (const spotlight of seed.playerSpotlights) {
          const savedPlayer = existing.get(spotlight.name);
          if (!savedPlayer) saved.playerSpotlights.push(spotlight);
          else if (spotlight.podcast) savedPlayer.podcast ??= spotlight.podcast;
        }
        saved.programContentVersion = 4;
      }
      if (saved.programContentVersion < 5) {
        const honors = new Map(seed.playerSpotlights.filter(player => player.allAmerica)
          .map(player => [player.name, player.allAmerica]));
        for (const player of saved.playerSpotlights || []) {
          if (honors.has(player.name)) player.allAmerica ??= honors.get(player.name);
        }
        saved.programContentVersion = 5;
      }
      if (saved.programContentVersion < 6) {
        const profiles = new Map(seed.playerSpotlights.map(player => [player.name, player]));
        const classFields = ['graduationYear', 'graduationExpected', 'graduationLabel', 'graduationSource', 'spotlightYear'];
        for (const player of saved.playerSpotlights || []) {
          const profile = profiles.get(player.name);
          for (const field of classFields) {
            if (profile?.[field] !== undefined) player[field] ??= profile[field];
          }
        }
        saved.programContentVersion = 6;
      }
      if (saved.programContentVersion < 9) saved.programContentVersion = 9;
      if (saved.programContentVersion < 10) {
        for (const game of (saved.games || [])) {
          const name = (game.opponent || '').toLowerCase().replace(/[^a-z]/g, '');
          if (name === 'kingofthebluegrass' || name === 'louisvilleinvitationtournament') {
            game.isTournament = true;
            game.gameType = 'Regular season tournament';
            game.tournamentId = game.id;
          }
        }
        saved.programContentVersion = 10;
      }
      if ((saved.programContentVersion ?? 0) < 11) {
        // Add the Kentucky–LSU training matchup from the seed while preserving
        // the independently edited content and box scores already in Blob.
        const seed = await readSeed();
        const practiceTeams = (seed.opponentTeams || []).filter(team => team.practiceOnly === true &&
          ['practice-kentucky-2025-26', 'practice-lsu-2025-26'].includes(team.id));
        const practiceGames = (seed.games || []).filter(game => game.practiceGame === true &&
          /^practice-kentucky-vs-lsu(?:-|$)/i.test(game.id || ''));
        const normalizeTeamName = value => String(value || '').toLowerCase()
          .replace(/university of/g, '').replace(/[^a-z]/g, '');
        const practiceNames = new Set(['kentuckywildcats', 'lsutigers']);
        const linkedToRegularGame = team => (saved.games || []).some(game => !game.practiceGame &&
          (game.opponentTeamId === team.id || normalizeTeamName(game.opponent) === normalizeTeamName(team.name)));
        saved.opponentTeams ||= [];
        // Remove the old scouting notebooks for these two teams when no actual
        // non-practice schedule game depends on them. The archived-season
        // practice rosters are then kept as hidden practice-only team records.
        saved.opponentTeams = saved.opponentTeams.filter(team => {
          if (team.practiceOnly || !practiceNames.has(normalizeTeamName(team.name))) return true;
          return linkedToRegularGame(team);
        });
        for (const team of practiceTeams) {
          const existing = saved.opponentTeams.find(item => item.id === team.id);
          if (!existing) saved.opponentTeams.push(structuredClone(team));
          else {
            existing.practiceOnly = true;
            existing.rosterSeason ||= team.rosterSeason;
            existing.rosterSourceUrl ||= team.rosterSourceUrl;
            if (!Array.isArray(existing.players) || !existing.players.length) existing.players = structuredClone(team.players || []);
          }
        }
        for (const fixture of practiceGames) {
          const existing = saved.games.find(game => game.id === fixture.id ||
            (game.practiceGame && game.practiceMatchup?.homeTeamId === fixture.practiceMatchup?.homeTeamId &&
              game.opponentTeamId === fixture.opponentTeamId));
          if (!existing) saved.games.push(structuredClone(fixture));
          else {
            // Fill setup metadata only; never replace score or stat data.
            for (const key of ['practiceGame', 'practiceMatchup', 'opponentTeamId', 'opponent', 'eventTitle', 'tournamentTitle', 'gameType', 'location', 'dateStatus']) existing[key] ??= structuredClone(fixture[key]);
            existing.opponentRoster ||= structuredClone(fixture.opponentRoster || []);
          }
        }
        saved.games.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
        saved.programContentVersion = 11;
        await saveContent(saved);
      }
      return ensureCollegeAlumni(ensureOpponentTeams(saved));
    }
  }
  return ensureCollegeAlumni(ensureOpponentTeams(await readSeed()));
}

async function saveContent(data) {
  if (hosted) {
    const {put} = await import('@vercel/blob');
    await put(blobPath, JSON.stringify(data), {
      access: 'private', allowOverwrite: true, contentType: 'application/json',
    });
    return;
  }
  const temp = dataPath + '.' + randomBytes(8).toString('hex') + '.tmp';
  await writeFile(temp, JSON.stringify(data, null, 2));
  await rename(temp, dataPath);
}

const tigerShootingLocalDir=path.join(root,'data','tiger-shooting');
function tigerShootingPath(id,side='session'){return hosted?`basketball/tiger-shooting/${id}/${side}.json`:path.join(tigerShootingLocalDir,`${id}-${side}.json`)}
async function readTigerShootingDoc(key){
  if(hosted){try{const {get}=await import('@vercel/blob');const blob=await get(key,{access:'private',useCache:false});return blob?.stream?await new Response(blob.stream).json():null}catch{return null}}
  try{return JSON.parse(await readFile(key,'utf8'))}catch(error){if(error.code==='ENOENT')return null;throw error}
}
async function writeTigerShootingDoc(key,value){
  if(hosted){const {put}=await import('@vercel/blob');await put(key,JSON.stringify(value),{access:'private',allowOverwrite:true,contentType:'application/json'});return}
  await mkdir(tigerShootingLocalDir,{recursive:true});const temp=`${key}.${randomBytes(6).toString('hex')}.tmp`;await writeFile(temp,JSON.stringify(value));await rename(temp,key)
}
async function deleteTigerShootingDoc(key){if(hosted){const {del}=await import('@vercel/blob');await del(key);return}try{await unlink(key)}catch(error){if(error.code!=='ENOENT')throw error}}
async function tigerShootingSessions(){const index=await readTigerShootingDoc(hosted?tigerShootingIndexPath:path.join(tigerShootingLocalDir,'sessions.json'));return Array.isArray(index?.sessions)?index.sessions:[]}
async function saveTigerShootingSessions(sessions){await writeTigerShootingDoc(hosted?tigerShootingIndexPath:path.join(tigerShootingLocalDir,'sessions.json'),{sessions})}
async function tigerShootingResponse(session){const [left,right]=await Promise.all(['left','right'].map(side=>readTigerShootingDoc(tigerShootingPath(session.id,side))));return {...session,scores:{left:Number(left?.score)||0,right:Number(right?.score)||0}}}

async function readAccounts() {
  if (hosted) {
    const {get} = await import('@vercel/blob');
    const saved = await get(accountsBlobPath, {access:'private', useCache:false});
    if (saved?.stream) return await new Response(saved.stream).json();
    return {users:[]};
  }
  try { return JSON.parse(await readFile(accountsPath, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return {users:[]}; throw error; }
}

async function saveAccounts(accounts) {
  if (hosted) {
    const {put} = await import('@vercel/blob');
    await put(accountsBlobPath, JSON.stringify(accounts), {access:'private', allowOverwrite:true, contentType:'application/json'});
    return;
  }
  const temp = accountsPath + '.' + randomBytes(8).toString('hex') + '.tmp';
  await writeFile(temp, JSON.stringify(accounts, null, 2), {mode:0o600});
  await rename(temp, accountsPath);
}

function signSession(payload) {
  return createHmac('sha256', sessionKey).update(payload).digest('hex');
}
const sessions=new Map(), attempts=new Map();
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
async function body(req){let content='';for await(const chunk of req){content+=chunk;if(content.length>2e6)throw Error('Request too large');}return JSON.parse(content||'{}');}
function cookieToken(req, scope) {
  const cookieName = scope === 'site' ? 'stx_site_session' : 'stx_admin_session';
  const escapedName = cookieName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${escapedName}=([a-z]+\\.[a-zA-Z0-9._-]+)`))?.[1] || '';
}
function rootUser() {
  if (!loginUsername) return null;
  return {id:'root', username:loginUsername, name:'BKBadmin', email:'', active:true,
    permissions:Object.fromEntries(accountPermissions.map(({key})=>[key,true])), isPrimaryAdmin:loginUsername.toLowerCase()==='bkbadmin', mustChangePassword:false};
}
function viewerUser() {
  if (!viewerUsername) return null;
  return {id:'viewer',username:viewerUsername,name:'Website viewer',email:'',active:true,
    permissions:Object.fromEntries(accountPermissions.map(({key})=>[key,false])),isPrimaryAdmin:false,
    isViewerOnly:true,mustChangePassword:false};
}
function overviewHistoryContent(content) {
  const enabledPages={overview:true,history:true,players:false,team:false,staff:false};
  return {
    season:content.season,
    site:{title:content.site?.title,subtitle:content.site?.subtitle,showHeroPhoto:content.site?.showHeroPhoto,heroPhotoPosition:content.site?.heroPhotoPosition,
      heroPhoto:content.site?.heroPhoto,showSeasonNote:content.site?.showSeasonNote,announcement:content.site?.announcement,playerStatWidgets:content.site?.playerStatWidgets||[],enabledPages},
    players:(content.players||[]).map(({id,number,name,grade,position,height,games,gamesStarted,minutes,points,fgm,fga,tpm,tpa,ftm,fta,offensiveRebounds,defensiveRebounds,rebounds,personalFouls,technicalFouls,disqualifications,tp,assists,turnovers,blocks,steals})=>({id,number,name,grade,position,height,games,gamesStarted,minutes,points,fgm,fga,tpm,tpa,ftm,fta,offensiveRebounds,defensiveRebounds,rebounds,personalFouls,technicalFouls,disqualifications,tp,assists,turnovers,blocks,steals})),
    games:(content.games||[]).map(({id,date,opponent,location,points,opponentPoints,gameType,isTournament,tournamentId,playerStats})=>({id,date,opponent,location,points,opponentPoints,gameType,isTournament,tournamentId,playerStats})),
    deflections:(content.deflections||[]).map(()=>({})),
    gameDeflections:(content.gameDeflections||[]).map(({extra})=>({extra})),
    sources:content.sources||[],history:content.history||[],historyEras:content.historyEras||[],
    championshipGames:content.championshipGames||[],playerSpotlights:content.playerSpotlights||[],
  };
}
function visibleContentForUser(content,user,adminUser=null){
  if(user?.isViewerOnly)return overviewHistoryContent(content);
  if(user?.isPrimaryAdmin)return content;
  const {practiceSessions,...withoutPractice}=content;
  const {courtCleaningLogs,dryMopLogs,...withoutManagerLogs}=withoutPractice;
  if(user?.isManager)return withoutPractice;
  if((adminUser&&adminUser.id===user?.id)||user?.isCoach||user?.isCoachViewer)return withoutManagerLogs;
  const {opponentTeams,teamEfficiencySessions,...publicVisible}=withoutManagerLogs;
  const visible=user?.isManager?{...publicVisible,courtCleaningLogs:withoutPractice.courtCleaningLogs}:publicVisible;
  return visible;
}
async function sessionUser(req, scope) {
  const token = cookieToken(req, scope);
  if (!token) return null;
  let userId='';
  if (!hosted) {
    const session=sessions.get(token);
    if (!session || session.expires <= Date.now() || session.scope !== scope) return null;
    userId=session.userId;var sessionVersion=session.sessionVersion||0;
  } else {
    if (!sessionKey) return null;
    const parts=token.split('.');
    if (![4,5,6].includes(parts.length) || parts[0]!==scope || !/^\d+$/.test(parts[1]) || Number(parts[1])<=Date.now()) return null;
    const payload=parts.slice(0,-1).join('.');
    const signature=parts.at(-1);
    if (!/^[a-f0-9]{64}$/.test(signature)) return null;
    const expected=Buffer.from(signSession(payload),'hex');
    if (!timingSafeEqual(Buffer.from(signature,'hex'),expected)) return null;
    userId=parts.length===4?'root':parts[3];var sessionVersion=parts.length===6?Number(parts[4]):0;
  }
  if (userId==='root') return rootUser();
  if (userId==='viewer') return (await readAccounts()).generalViewer ? null : viewerUser();
  if (userId==='general-viewer') {
    const record=(await readAccounts()).generalViewer;
    if(!record||record.active!==true||Number(record.sessionVersion||0)!==sessionVersion)return null;
    return {...publicAccount(record),isPrimaryAdmin:false,isViewerOnly:true};
  }
  const record=(await readAccounts()).users?.find(account=>account.id===userId && account.active===true);
  if(!record||Number(record.sessionVersion||0)!==sessionVersion)return null;
  return {...publicAccount(record), isPrimaryAdmin:false,mustChangePassword:false};
}
function signedSessionToken(scope, userId, sessionVersion=0) {
  const expiration=Date.now()+8*3600000;
  const payload=`${scope}.${expiration}.${randomBytes(32).toString('hex')}.${userId}.${sessionVersion}`;
  return hosted ? `${payload}.${signSession(payload)}` : payload;
}
function authorizedPermissions(user) {
  if(user?.isPrimaryAdmin)return Object.fromEntries(accountPermissions.map(({key})=>[key,true]));
  const permissions=normalizePermissions(user?.permissions);
  if(user?.isCoach||user?.isManager)for(const key of coachPermissions)permissions[key]=true;
  return permissions;
}
function canWriteData(user, oldData, nextData) {
  const oldDryLogs=Array.isArray(oldData.dryMopLogs)?oldData.dryMopLogs:[],nextDryLogs=Array.isArray(nextData.dryMopLogs)?nextData.dryMopLogs:[],nextDryById=new Map(nextDryLogs.map(entry=>[entry?.id,entry]));
  if(!user?.isPrimaryAdmin&&oldDryLogs.some(entry=>JSON.stringify(entry)!==JSON.stringify(nextDryById.get(entry?.id))))return false;
  if (user?.isPrimaryAdmin) return true;
  const p=authorizedPermissions(user);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  for (const key of new Set([...Object.keys(oldData),...Object.keys(nextData)])) {
    if (same(oldData[key],nextData[key])) continue;
    if (key==='teamAnalyticsGoals'||key==='teamEfficiencySessions') { if(!p.editStats)return false; continue; }
    if (key==='season') {if(!p.editStats)return false;continue;}
    if (key==='dryMopLogs') {if(!user?.isManager)return false;continue;}
    if (key==='courtCleaningLogs') {
      if(!user?.isManager)return false;
      const oldLogs=Array.isArray(oldData.courtCleaningLogs)?oldData.courtCleaningLogs:[];
      const nextLogs=Array.isArray(nextData.courtCleaningLogs)?nextData.courtCleaningLogs:[];
      if(!user?.isPrimaryAdmin){
        const nextById=new Map(nextLogs.map(entry=>[entry?.id,entry]));
        const managerSafeRow=entry=>({
          id:entry?.id,date:entry?.date,cleanedBy:entry?.cleanedBy,
          assistedBy:String(entry?.assistedBy||''),wetMops:entry?.wetMops,
          notes:String(entry?.notes||''),isAdjustment:entry?.isAdjustment===true,
          countTowardsActual:entry?.countTowardsActual??(entry?.isAdjustment===true?false:entry?.countTowardsChart!==false),
        });
        // Managers can append ordinary wet-mop records, but cannot edit or remove
        // existing records or create BKBadmin-only chart adjustments.
        if(oldLogs.some(entry=>!same(managerSafeRow(entry),managerSafeRow(nextById.get(entry?.id)))))return false;
        const oldIds=new Set(oldLogs.map(entry=>entry?.id));
        const added=nextLogs.filter(entry=>!oldIds.has(entry?.id));
        if(added.some(entry=>entry?.isAdjustment===true||entry?.countTowardsActual===false||entry?.countTowardsChart===false))return false;
      }
      continue;
    }
    if (key==='practiceSessions') return false;
    if (key==='players') {
      if (!Array.isArray(oldData.players)||!Array.isArray(nextData.players)||oldData.players.length!==nextData.players.length) { if(!p.editRoster)return false; continue; }
      const stats=new Set(['games','gamesStarted','minutes','points','fgm','fga','tpm','tpa','ftm','fta','offensiveRebounds','defensiveRebounds','rebounds','personalFouls','technicalFouls','disqualifications','tp','assists','turnovers','blocks','steals','unchartedDeflections']);
      for (const oldPlayer of oldData.players) {
        const next=nextData.players.find(player=>player.id===oldPlayer.id);
        if (!next) {if(!p.editRoster)return false;continue;}
        for (const field of new Set([...Object.keys(oldPlayer),...Object.keys(next)])) if(!same(oldPlayer[field],next[field])) {
          if(stats.has(field) ? !p.editStats : !p.editRoster) return false;
        }
      }
      continue;
    }
    if (key==='games') {
      if (!Array.isArray(oldData.games)||!Array.isArray(nextData.games)||oldData.games.length!==nextData.games.length) {if(!p.editGames)return false;continue;}
      const statFields=new Set(['points','opponentPoints','playerStats','opponentPlayerStats','livePlays','liveParticipantsAdded','liveLineScore','livePeriod','liveClockSeconds','liveClockStartedAt','liveTeamFouls','livePossession','liveLineup','liveCompletedAt','testSampleStats','testSampleStatsVersion']);
      const scheduleFields=new Set(['date','opponent','location','gameType','time','venue','season','tournamentId','isTournament','opponentRoster']);
      for(const oldGame of oldData.games){const next=nextData.games.find(game=>game.id===oldGame.id);if(!next){if(!p.editGames)return false;continue;}
        for(const field of new Set([...Object.keys(oldGame),...Object.keys(next)])) if(!same(oldGame[field],next[field])) {
          if(field==='liveScoreColors'?(!p.editTeamColors&&!p.editStats):statFields.has(field)?!p.editStats:scheduleFields.has(field)?!p.editGames:!p.editContent)return false;
        }
      }
      continue;
    }
    if (key==='opponentTeams') {
      if(p.editGames)continue;
      if((!p.editTeamColors&&!p.editStats)||!Array.isArray(oldData.opponentTeams)||!Array.isArray(nextData.opponentTeams)||oldData.opponentTeams.length!==nextData.opponentTeams.length)return false;
      const nextTeams=new Map(nextData.opponentTeams.map(team=>[team?.id,team]));
      for(const oldTeam of oldData.opponentTeams){const nextTeam=nextTeams.get(oldTeam?.id);if(!nextTeam)return false;const oldWithoutColors={...oldTeam},nextWithoutColors={...nextTeam};delete oldWithoutColors.colors;delete nextWithoutColors.colors;if(!same(oldWithoutColors,nextWithoutColors))return false;}
      continue;
    }
    if (key==='deletedScoutingTeamIds') {if(!p.editGames)return false;continue;}
    if (key==='deflections'||key==='gameDeflections') {if(!p.editDeflections&&!p.editStats)return false;continue;}
    if (key==='staff') {if(!p.editStaff)return false;continue;}
    if (key==='playerSpotlights') {if(!p.editContent&&!user?.isCoach)return false;continue;}
    if (key==='site'||key==='history'||key==='historyEras'||key==='championshipGames'||key==='sources'||key==='seasons'||key==='season') {if(!p.editContent)return false;continue;}
    if (!p.editContent) return false;
  }
  return true;
}
function validate(data){if(!data||typeof data!=='object'||!data.site||typeof data.site.title!=='string')throw Error('Site title is required');if(data.site.heroPhotoPosition!=null){const position=data.site.heroPhotoPosition;if(!position||!Number.isFinite(position.x)||!Number.isFinite(position.y)||position.x<0||position.x>100||position.y<0||position.y>100||(position.scale!=null&&(!Number.isFinite(position.scale)||position.scale<1||position.scale>1.6)))throw Error('Homepage photo position must be between 0 and 100');}for(const key of ['players','games','deflections','history','sources'])if(!Array.isArray(data[key]))throw Error(key+' must be a list');if(data.courtCleaningLogs!=null){if(!Array.isArray(data.courtCleaningLogs)||data.courtCleaningLogs.length>2000)throw Error('Court-cleaning log must be a list of up to 2,000 entries');const ids=new Set();for(const entry of data.courtCleaningLogs){if(!entry||typeof entry.id!=='string'||!entry.id||ids.has(entry.id)||!/^\d{4}-\d{2}-\d{2}$/.test(entry.date||'')||typeof entry.cleanedBy!=='string'||!entry.cleanedBy.trim()||entry.cleanedBy.length>100||!Number.isSafeInteger(entry.wetMops)||(entry.isAdjustment===true?(entry.wetMops===0||entry.wetMops< -100||entry.wetMops>100):(entry.wetMops<0||entry.wetMops>100))||(entry.countTowardsChart!=null&&typeof entry.countTowardsChart!=='boolean')||(entry.countTowardsActual!=null&&typeof entry.countTowardsActual!=='boolean')||(entry.assistedBy!=null&&(typeof entry.assistedBy!=='string'||entry.assistedBy.length>100))||typeof entry.notes!=='string'||entry.notes.length>500)throw Error('Court-cleaning entries need a date, staff name, mop count, and optional notes');ids.add(entry.id)}}if(data.dryMopLogs!=null){if(!Array.isArray(data.dryMopLogs)||data.dryMopLogs.length>2000)throw Error('Dry-mop log must be a list of up to 2,000 entries');const ids=new Set();for(const entry of data.dryMopLogs){if(!entry||typeof entry.id!=='string'||!entry.id||ids.has(entry.id)||!/^\d{4}-\d{2}-\d{2}$/.test(entry.date||'')||typeof entry.cleanedBy!=='string'||!entry.cleanedBy.trim()||entry.cleanedBy.length>100||!Number.isSafeInteger(entry.dryMops)||entry.dryMops<1||entry.dryMops>100||(entry.assistedBy!=null&&(typeof entry.assistedBy!=='string'||entry.assistedBy.length>100))||typeof entry.notes!=='string'||entry.notes.length>500)throw Error('Dry-mop entries need a date, staff name, mop count, and optional notes');ids.add(entry.id)}}if(data.teamEfficiencySessions!=null&&!Array.isArray(data.teamEfficiencySessions))throw Error('Efficiency sessions must be a list');if((data.teamEfficiencySessions||[]).length>500)throw Error('No more than 500 efficiency sessions can be stored');const efficiencySessionIds=new Set();for(const session of data.teamEfficiencySessions||[]){if(!session||typeof session.id!=='string'||!session.id||efficiencySessionIds.has(session.id)||!/^\d{4}-\d{2}-\d{2}$/.test(session.date||'')||!Array.isArray(session.teams)||(session.teams.length<1||session.teams.length>3))throw Error('Efficiency sessions need a unique ID, date, and 1 to 3 teams');efficiencySessionIds.add(session.id);const teamIds=new Set();for(const team of session.teams){if(!team||typeof team.id!=='string'||!team.id||teamIds.has(team.id)||typeof team.name!=='string'||!team.name.trim()||team.name.length>40)throw Error('Efficiency teams need unique IDs and names no longer than 40 characters');teamIds.add(team.id);for(const field of ['points','possessions'])if(!Number.isSafeInteger(team[field])||team[field]<0||team[field]>10000000)throw Error('Efficiency points and possessions must be whole numbers from 0 to 10,000,000');if(team.turnovers!=null&&(!Number.isSafeInteger(team.turnovers)||team.turnovers<0||team.turnovers>10000000))throw Error('Efficiency turnovers must be whole numbers from 0 to 10,000,000');}}if(data.practiceSessions!=null&&!Array.isArray(data.practiceSessions))throw Error('Practice sessions must be a list');for(const session of data.practiceSessions||[]){if(!session.id||!/^\d{4}-\d{2}-\d{2}$/.test(session.date||'')||!Array.isArray(session.teams)||session.teams.length!==3)throw Error('Practice sessions require a date and exactly three teams');}for(const p of data.players){if(!p.id||!p.name)throw Error('Players need an ID and name');if(p.unchartedDeflections!=null&&(!Number.isSafeInteger(p.unchartedDeflections)||p.unchartedDeflections<0))throw Error('Deflection totals must be nonnegative whole numbers');for(const key of ['games','points','rebounds','offensiveRebounds','defensiveRebounds','personalFouls','tp','assists','turnovers','steals','blocks','fgm','fga','tpm','tpa','ftm','fta'])if(p[key]!=null&&(!Number.isFinite(p[key])||p[key]<0))throw Error('Player statistics must be positive numbers or null');}if(new Set(data.players.map(p=>p.id)).size!==data.players.length)throw Error('Player IDs must be unique');for(const d of data.deflections)if(!data.players.some(p=>p.id===d.playerId))throw Error('Deflections must reference an existing player');}
function validateGameDeflections(data) {
  if (data.gameDeflections === undefined) return;
  if (!Array.isArray(data.gameDeflections)) throw Error('Game deflections must be a list');
  const playerIds = new Set(data.players.map(player => player.id));
  const gameIds = new Set(data.games.map(game => game.id));
  const pairs = new Set();
  for (const entry of data.gameDeflections) {
    if (!entry || !gameIds.has(entry.gameId) || !playerIds.has(entry.playerId) ||
      !Number.isSafeInteger(entry.extra) || entry.extra < 0) throw Error('Invalid game deflection entry');
    const key = JSON.stringify([entry.gameId, entry.playerId]);
    if (pairs.has(key)) throw Error('Only one deflection entry is allowed per game and player');
    pairs.add(key);
  }
}

export async function handleRequest(req,res){try{
res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
const url=new URL(req.url,'http://localhost');
if(req.method!=='GET'&&req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return json(res,403,{error:'Invalid request origin'});
if(url.pathname==='/api/google-drive-config'&&req.method==='GET'){
  const user=await sessionUser(req,'site');
  if(!user||(!user.isPrimaryAdmin&&!user.isCoach&&!user.permissions?.editStats))return json(res,403,{error:'Only coaches and BKBadmin can use the stats-sheet scanner'});
  const config={apiKey:process.env.GOOGLE_DRIVE_PICKER_API_KEY||'',clientId:process.env.GOOGLE_DRIVE_OAUTH_CLIENT_ID||'',appId:process.env.GOOGLE_DRIVE_APP_ID||''};
  return json(res,200,{configured:Boolean(config.apiKey&&config.clientId&&config.appId),...config});
}
if(url.pathname==='/api/tiger-shooting'){
  const user=await sessionUser(req,'site');if(!user||(!user.isManager&&!user.isPrimaryAdmin))return json(res,403,{error:'Managers access is required'});
  if(req.method==='GET'){const sessions=(await tigerShootingSessions()).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));return json(res,200,{sessions:await Promise.all(sessions.map(tigerShootingResponse))})}
  if(req.method==='POST'){
    const bodyData=await body(req),sessions=await tigerShootingSessions();
    if(bodyData.action==='create'){
      const label=String(bodyData.label||'').trim().slice(0,80)||`Tiger Shooting · ${new Date().toLocaleDateString('en-US')}`,id=randomBytes(12).toString('hex'),session={id,label,createdAt:new Date().toISOString(),createdBy:String(user.name||user.username||'Manager'),status:'active',goal:225};
      sessions.push(session);await saveTigerShootingSessions(sessions);await Promise.all(['left','right'].map(side=>writeTigerShootingDoc(tigerShootingPath(id,side),{score:0,updatedAt:session.createdAt})));return json(res,201,{session:await tigerShootingResponse(session)});
    }
    if(bodyData.action==='finish'){
      const session=sessions.find(item=>item.id===bodyData.id);if(!session)return json(res,404,{error:'Tiger Shooting session not found'});
      const completed=await tigerShootingResponse(session),total=completed.scores.left+completed.scores.right;
      if(session.status!=='finished'){session.status='finished';session.finishedAt=new Date().toISOString();session.result={left:completed.scores.left,right:completed.scores.right,total,goal:225,hitGoal:total>=225};await saveTigerShootingSessions(sessions)}
      return json(res,200,{session:await tigerShootingResponse(session),result:session.result||{left:completed.scores.left,right:completed.scores.right,total,goal:225,hitGoal:total>=225}});
    }
    if(bodyData.action==='delete'){
      if(!user.isPrimaryAdmin)return json(res,403,{error:'Only BKBadmin can delete Tiger Shooting sessions'});
      const session=sessions.find(item=>item.id===bodyData.id);if(!session)return json(res,404,{error:'Tiger Shooting session not found'});
      await Promise.all(['left','right'].map(side=>deleteTigerShootingDoc(tigerShootingPath(session.id,side))));
      await saveTigerShootingSessions(sessions.filter(item=>item.id!==session.id));return json(res,200,{ok:true,id:session.id});
    }
    return json(res,400,{error:'Choose a valid Tiger Shooting action'});
  }
  return json(res,405,{error:'Method not allowed'});
}
if(url.pathname==='/api/tiger-shooting-score'&&req.method==='POST'){
  const user=await sessionUser(req,'site');if(!user||(!user.isManager&&!user.isPrimaryAdmin))return json(res,403,{error:'Managers access is required'});
  const fields=await body(req),id=String(fields.id||''),side=String(fields.side||''),delta=Number(fields.delta);
  if(!/^[a-f0-9]{24}$/.test(id)||!['left','right'].includes(side)||![2,3].includes(delta))return json(res,400,{error:'Choose a valid session, side, and 2- or 3-point shot'});
  const session=(await tigerShootingSessions()).find(item=>item.id===id);if(!session)return json(res,404,{error:'Tiger Shooting session not found'});if(session.status!=='active')return json(res,409,{error:'This Tiger Shooting session has been finished'});
  const key=tigerShootingPath(id,side),current=await readTigerShootingDoc(key),score=Math.max(0,Number(current?.score)||0)+delta;if(score>1000000)return json(res,400,{error:'Score limit reached'});
  await writeTigerShootingDoc(key,{score,updatedAt:new Date().toISOString()});return json(res,200,{id,side,score});
}
if(url.pathname==='/api/data'&&req.method==='GET'){const user=await sessionUser(req,'site');if(!user)return json(res,401,{error:'Sign in to the website to view its content'});const content=await readContent(),admin=user.isPrimaryAdmin||user.isViewerOnly?null:await sessionUser(req,'admin');return json(res,200,visibleContentForUser(content,user,admin));}
if(url.pathname==='/api/session'){
  const siteUser=await sessionUser(req,'site');const adminUser=await sessionUser(req,'admin');
  return json(res,200,{authenticated:Boolean(siteUser),adminAuthenticated:Boolean(siteUser&&adminUser&&siteUser.id===adminUser.id),user:siteUser,adminUser:adminUser?{id:adminUser.id,username:adminUser.username}:null});
}
if(url.pathname==='/api/login'&&req.method==='POST'){
  if(hosted&&!sessionKey)return json(res,503,{error:'Site login is not configured'});
  const ip=(hosted ? req.headers['x-vercel-forwarded-for'] : null) || req.socket.remoteAddress;let record=attempts.get(ip);if(!record||record.until<Date.now()){record={count:0,until:Date.now()+600000};attempts.set(ip,record);}if(record.count>=10)return json(res,429,{error:'Too many attempts. Try again in 10 minutes.'});
  const {username,password,scope}=await body(req);if(!['site','admin'].includes(scope))return json(res,400,{error:'Choose a valid sign-in'});
  const entered=String(username||'').trim();let user=null,valid=false;
  if(entered.toLowerCase()===(loginUsername||'').toLowerCase()&&passwordSalt&&passwordHash){
    const supplied=Buffer.from(entered.toLowerCase()),expected=Buffer.from(loginUsername.toLowerCase());const usernameOk=supplied.length===expected.length&&timingSafeEqual(supplied,expected);const candidate=scryptSync(typeof password==='string'&&password.length<=256?password:'',passwordSalt,64);valid=usernameOk&&timingSafeEqual(candidate,passwordHash);if(valid)user=rootUser();
  } else {
    const accounts=await readAccounts(),viewer=accounts.generalViewer;
    if(viewer&&viewer.username.toLowerCase()===entered.toLowerCase()){
      if(viewer.active===true&&verifyPassword(String(password||''),viewer)){user={...publicAccount(viewer),isPrimaryAdmin:false,isViewerOnly:true};valid=true;}
    }else if(!viewer&&entered.toLowerCase()===(viewerUsername||'').toLowerCase()&&verifyPassword(String(password||''),viewerPasswordAccount)){
      user=viewerUser();valid=Boolean(user);
    }else{
      const account=accounts.users?.find(item=>item.username.toLowerCase()===entered.toLowerCase()&&item.active===true);
      if(account&&verifyPassword(String(password||''),account)){user={...publicAccount(account),isPrimaryAdmin:false,mustChangePassword:false};valid=true;}
    }
  }
  if(!valid||!user){record.count++;return json(res,401,{error:'Incorrect username or password'});}
  if(scope==='admin'){
    const siteUser=await sessionUser(req,'site');if(!siteUser)return json(res,401,{error:'Sign in to the website first'});
    if(siteUser.id!==user.id)return json(res,401,{error:'Use the same account for both sign-ins'});
    if(!user.isPrimaryAdmin&&!user.permissions?.adminPortal)return json(res,403,{error:'This account does not have Admin portal access'});
  }
  attempts.delete(ip);const token=signedSessionToken(scope,user.id,user.sessionVersion||0);if(!hosted)sessions.set(token,{expires:Date.now()+8*3600000,userId:user.id,sessionVersion:user.sessionVersion||0,scope});
  const cookieName=scope==='site'?'stx_site_session':'stx_admin_session';res.setHeader('Set-Cookie',`${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${cookieSecurity}`);return json(res,200,{authenticated:true,scope});
}
if(url.pathname==='/api/logout'&&req.method==='POST'){
  const {scope}=await body(req);const logoutScope=scope==='site'?'site':'admin';const clear='; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+cookieSecurity;const clearCookies=logoutScope==='site'?['stx_site_session=','stx_admin_session='].map(cookie=>cookie+clear):['stx_admin_session='+clear];
  for(const cookie of (req.headers.cookie||'').split(';')){const match=cookie.trim().match(/^(stx_(?:site|admin)_session)=([^;]+)$/);if(match)sessions.delete(match[2]);}
  res.setHeader('Set-Cookie',clearCookies);return json(res,200,{ok:true});
}
if(url.pathname==='/api/accounts'){
  const siteUser=await sessionUser(req,'site'),adminUser=await sessionUser(req,'admin');
  if(!siteUser||!adminUser||siteUser.id!==adminUser.id||!siteUser.isPrimaryAdmin)return json(res,403,{error:'Only the BKBadmin account can manage user accounts'});
  const accounts=await readAccounts();accounts.users||=[];
  if(req.method==='GET'){
    const listed=accounts.users.map(publicAccount);
    if(accounts.generalViewer)listed.push({...publicAccount(accounts.generalViewer),isViewerOnly:true});
    else if(viewerUsername)listed.push({...viewerUser(),id:'general-viewer',name:'General website viewer',email:process.env.GENERAL_LOGIN_EMAIL||'',isViewerOnly:true});
    return json(res,200,{accounts:listed.sort((a,b)=>a.username.localeCompare(b.username))});
  }
  if(req.method==='POST'){
    const fields=await body(req);const username=String(fields.username||'').trim(),name=String(fields.name||'').trim(),email=String(fields.email||'').trim();
    if(!validUsername(username))return json(res,400,{error:'Username must be 3–32 characters using letters, numbers, dots, dashes, or underscores'});
    if(username.toLowerCase()==='bkbadmin'||username.toLowerCase()===(loginUsername||'').toLowerCase()||username.toLowerCase()===(viewerUsername||'').toLowerCase()||username.toLowerCase()===(accounts.generalViewer?.username||'').toLowerCase()||accounts.users.some(item=>item.username.toLowerCase()===username.toLowerCase()))return json(res,409,{error:'That username is already reserved or in use'});
    if(!name||name.length>100||!validEmail(email))return json(res,400,{error:'Enter a name and valid email address'});
    const isCoach=fields.isCoach===true,isManager=fields.isManager===true;const password=createTemporaryPassword(),credentials=hashPassword(password);const account={id:randomBytes(12).toString('base64url'),username,name,email,active:true,isCoach,isManager,permissions:accountPermissionsForRole(fields.permissions,isCoach,isManager),mustChangePassword:false,createdAt:new Date().toISOString(),sessionVersion:0,...credentials};
    accounts.users.push(account);await saveAccounts(accounts);return json(res,201,{account:publicAccount(account),temporaryPassword:password});
  }
  if(req.method==='PUT'){
    const fields=await body(req);const account=accounts.users.find(item=>item.id===fields.id);if(!account)return json(res,404,{error:'Account not found'});
    const name=String(fields.name||'').trim(),email=String(fields.email||'').trim();if(!name||name.length>100||!validEmail(email))return json(res,400,{error:'Enter a name and valid email address'});
    account.name=name;account.email=email;account.active=fields.active===true;account.isCoach=fields.isCoach===true;account.isManager=fields.isManager===true;account.permissions=accountPermissionsForRole(fields.permissions,account.isCoach,account.isManager);await saveAccounts(accounts);return json(res,200,{account:publicAccount(account)});
  }
  if(req.method==='DELETE'){
    const fields=await body(req);const before=accounts.users.length;accounts.users=accounts.users.filter(item=>item.id!==fields.id);if(accounts.users.length===before)return json(res,404,{error:'Account not found'});await saveAccounts(accounts);return json(res,200,{ok:true});
  }
}
if(url.pathname==='/api/accounts/reset-password'&&req.method==='POST'){
  const siteUser=await sessionUser(req,'site'),adminUser=await sessionUser(req,'admin');if(!siteUser?.isPrimaryAdmin||adminUser?.id!==siteUser.id)return json(res,403,{error:'Only the BKBadmin account can reset user passwords'});
  const fields=await body(req),accounts=await readAccounts();let account;
  if(fields.id==='general-viewer'){
    account=accounts.generalViewer;
    if(!account){
      const username=viewerUsername||'TeamDeskViewer';
      if(accounts.users?.some(item=>item.username.toLowerCase()===username.toLowerCase()))return json(res,409,{error:'The general viewer username is already assigned to another account'});
      account={id:'general-viewer',username,name:'General website viewer',email:process.env.GENERAL_LOGIN_EMAIL||'',active:true,permissions:normalizePermissions(),isViewerOnly:true,mustChangePassword:false,createdAt:new Date().toISOString(),sessionVersion:0};
      accounts.generalViewer=account;
    }
  }else account=accounts.users?.find(item=>item.id===fields.id);
  if(!account)return json(res,404,{error:'Account not found'});
  const password=createTemporaryPassword(),credentials=hashPassword(password);Object.assign(account,credentials,{mustChangePassword:false,sessionVersion:Number(account.sessionVersion||0)+1});await saveAccounts(accounts);return json(res,200,{account:publicAccount(account),temporaryPassword:password});
}
if(url.pathname==='/api/account/password'&&req.method==='POST'){
  const user=await sessionUser(req,'site');if(!user||user.id==='root')return json(res,403,{error:'This account cannot change its password here'});
  const fields=await body(req),policyError=passwordPolicyError(fields.newPassword);if(policyError)return json(res,400,{error:policyError});
  const accounts=await readAccounts(),account=accounts.users.find(item=>item.id===user.id&&item.active===true);if(!account||!verifyPassword(String(fields.currentPassword||''),account))return json(res,401,{error:'Enter the temporary password you were given'});
  Object.assign(account,hashPassword(fields.newPassword),{mustChangePassword:false,sessionVersion:Number(account.sessionVersion||0)+1});await saveAccounts(accounts);const siteToken=signedSessionToken('site',account.id,account.sessionVersion);res.setHeader('Set-Cookie',[`stx_site_session=${siteToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${cookieSecurity}`,`stx_admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${cookieSecurity}`]);if(!hosted)sessions.set(siteToken,{expires:Date.now()+8*3600000,userId:account.id,sessionVersion:account.sessionVersion,scope:'site'});return json(res,200,{ok:true});
}
if(url.pathname==='/api/data'&&req.method==='PUT'){
  const siteUser=await sessionUser(req,'site'),adminUser=await sessionUser(req,'admin');const authorizedWorkspace=Boolean(siteUser?.isCoach||siteUser?.isManager||siteUser?.isPrimaryAdmin);if(!siteUser||(!authorizedWorkspace&&(!adminUser||siteUser.id!==adminUser.id)))return json(res,401,{error:'Sign in to the website and Admin portal with the same account'});
  const next=await body(req),old=await readContent();
  // Coaches receive a redacted view of manager-only logs. Preserve those server-side
  // fields when they submit the shared site-data document, or every ordinary edit
  // appears to delete protected records and is rejected by canWriteData.
  for(const key of ['courtCleaningLogs','dryMopLogs'])if(!Object.hasOwn(next,key)&&Object.hasOwn(old,key))next[key]=old[key];
  delete next.practiceSessions;delete old.practiceSessions;next.practiceStatsRemovalVersion=1;validate(next);validateGameDeflections(next);if(!canWriteData(siteUser,old,next))return json(res,403,{error:'Your account is missing the permission for this change. Ask BKBadmin to enable “Enter and edit game stats” for stats, or “Edit team colors” for team colors.'});delete next.rosterArchive;await saveContent(next);return json(res,200,{ok:true,data:visibleContentForUser(next,siteUser,adminUser)});
}
if(url.pathname==='/api/scouting-notebook'&&req.method==='DELETE'){
  const user=await sessionUser(req,'site');
  if(!user||(!user.isCoach&&!user.isPrimaryAdmin))return json(res,403,{error:'Only coaches and BKBadmin can delete team notebooks'});
  const {id}=await body(req);
  if(typeof id!=='string'||!id||id.length>120)return json(res,400,{error:'Choose a team notebook'});
  const content=await readContent(),team=content.opponentTeams?.find(item=>item.id===id);
  if(!team||team.practiceOnly)return json(res,404,{error:'Team notebook not found'});
  content.opponentTeams=content.opponentTeams.filter(item=>item.id!==id);
  const slug=value=>String(value||'team').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  content.deletedScoutingTeamIds=[...new Set([...(content.deletedScoutingTeamIds||[]),id,`opp-${slug(team.name)}`])];
  await saveContent(content);
  return json(res,200,{ok:true});
}
if(url.pathname==='/api/opponent-roster/refresh'&&req.method==='POST'){
  const siteUser=await sessionUser(req,'site'),adminUser=await sessionUser(req,'admin');
  const coachAccess=Boolean(siteUser?.isCoach||siteUser?.isManager||siteUser?.isPrimaryAdmin);if(!siteUser||(!coachAccess&&(!adminUser||siteUser.id!==adminUser.id)))return json(res,401,{error:'Sign in to the website and Admin portal with the same account'});
  if(!siteUser.isPrimaryAdmin&&!siteUser.permissions?.editGames)return json(res,403,{error:'Your account cannot refresh opponent schedules and rosters'});
  const {id}=await body(req);if(typeof id!=='string'||id.length>120)return json(res,400,{error:'Choose a scheduled opponent'});
  if(opponentRosterRefreshes.has(id))return json(res,409,{error:'That opponent is already being refreshed'});
  opponentRosterRefreshes.add(id);
  try{
    const content=await readContent(),team=content.opponentTeams?.find(item=>item.id===id);
    if(!team)return json(res,404,{error:'Opponent team not found'});
    const {fetchOpponentRoster,fetchOpponentSchedule,mergePublishedRoster}=await import('./opponent-rosters.mjs');
    const [result,scheduleResult]=await Promise.all([fetchOpponentRoster(team.name,content.season),fetchOpponentSchedule(team.name,content.season)]);
    const checkedAt=new Date().toISOString();
    team.scheduleGames=scheduleResult.games||[];
    team.scheduleSourceUrl=scheduleResult.source||team.scheduleSourceUrl||'';
    team.scheduleCheckedAt=checkedAt;
    team.scheduleSyncMessage=scheduleResult.error||'';
    if(scheduleResult.source&&!((team.sources||[]).some(item=>item.url===scheduleResult.source)))(team.sources||=[]).push({name:'MaxPreps schedule',url:scheduleResult.source,checkedAt});
    let updated=0;
    if(result.players.length){
      updated=mergePublishedRoster(team,result.players,result.source,result.season,result.provider||'MaxPreps');
      team.rosterSyncMessage=result.error||'';
      for(const source of result.sources||[])if(!(team.sources||[]).some(item=>item.url===source))(team.sources||=[]).push({name:new URL(source).hostname.replace(/^www\./,''),url:source,checkedAt});
    }else{
      team.rosterCheckedAt=checkedAt;
      team.rosterSyncMessage=result.error||'No verified roster data was found.';
      if(result.source)team.rosterSourceUrl=result.source;
      for(const source of result.sources||[])if(!(team.sources||[]).some(item=>item.url===source))(team.sources||=[]).push({name:new URL(source).hostname.replace(/^www\./,''),url:source,checkedAt});
    }
    team.rosterCheckedAt=checkedAt;
    await saveContent(content);
    const statsPlayers=result.players.filter(player=>Object.keys(player.seasonStats||{}).some(key=>!['season','sourceUrl'].includes(key))).length;
    const message='Scanned ' + team.name + ': ' + (updated ? updated + ' roster players' : (team.players?.length||0) + ' saved roster players') + ', ' + team.scheduleGames.length + ' schedule games.' + (statsPlayers ? ' ' + statsPlayers + ' players have verified season stats.' : ' MaxPreps did not provide parseable player season totals in this scan.') + ((result.error||scheduleResult.error) ? ' ' + [result.error,scheduleResult.error].filter(Boolean).join(' ') : '');
    return json(res,200,{updated,players:team.players?.length||0,message,source:result.source,sources:result.sources||[],season:result.season||content.season,provider:result.provider||'MaxPreps',statsPlayers,scheduleCount:team.scheduleGames.length,scheduleSource:team.scheduleSourceUrl,scheduleMessage:team.scheduleSyncMessage});
  }finally{opponentRosterRefreshes.delete(id)}
}
if(url.pathname==='/api/alumni-scan'&&req.method==='POST'){
  const siteUser=await sessionUser(req,'site');
  if(!siteUser||(!siteUser.isCoach&&!siteUser.isPrimaryAdmin))return json(res,403,{error:'The College Alumni Tracker is available to coaches and BKBadmin only'});
  const {profileId}=await body(req);if(typeof profileId!=='string'||profileId.length>100)return json(res,400,{error:'Choose an alumni profile'});
  if(alumniRefreshes.has(profileId))return json(res,409,{error:'This alumni profile is already being scanned'});
  alumniRefreshes.add(profileId);
  try{
    const content=ensureCollegeAlumni(await readContent()),profile=content.collegeAlumni.find(item=>item.id===profileId);
    if(!profile)return json(res,404,{error:'Alumni profile not found'});
    const result=await scanCollegeAlumnus(profile),now=new Date().toISOString();
    profile.lastAttemptAt=now;profile.lastError=result.errors.join(' · ');profile.sources=result.sourceUrls;
    if(result.roster){profile.jerseyNumber=result.roster.jerseyNumber??profile.jerseyNumber;profile.position=result.roster.position||profile.position;profile.classYear=result.roster.classYear||profile.classYear;profile.height=result.roster.height||profile.height;profile.headshotUrl=result.roster.headshotUrl||profile.headshotUrl;profile.officialProfileUrl=result.roster.profileUrl||profile.officialProfileUrl;}
    const hasStats=Object.values(result.stats||{}).some(value=>value!=null),hasData=Boolean(result.roster||result.schedule.length||hasStats);
    if(hasStats)profile.stats=mergeAlumniSeasonStats(profile.stats,result.stats);profile.statsVersion=Math.max(profile.statsVersion||0,5);if(result.schedule.length)profile.schedule=result.schedule;if(result.gameStats?.length)profile.gameStats=mergeAlumniGameStats(profile.gameStats,result.gameStats);profile.recentGames=(profile.gameStats||result.recentGames||[]).slice(0,5);profile.status=hasData?'updated':'unavailable';
    if(hasData)profile.lastUpdated=now;
    await saveContent(content);
    return json(res,200,{profile,updated:hasData,errors:result.errors});
  }finally{alumniRefreshes.delete(profileId)}
}
if(url.pathname==='/api/alumni-refresh'&&req.method==='GET'){
  const secret=process.env.CRON_SECRET||'';const supplied=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
  if(!secret)return json(res,503,{error:'Scheduled alumni refresh requires the CRON_SECRET environment variable'});
  const expected=Buffer.from(secret),actual=Buffer.from(supplied);
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return json(res,401,{error:'Invalid scheduled refresh credential'});
  if(alumniCronRunning)return json(res,409,{error:'An alumni refresh is already running'});
  alumniCronRunning=true;
  try{
    const content=ensureCollegeAlumni(await readContent()),profiles=content.collegeAlumni;
    const results=await Promise.all(profiles.map(async profile=>{try{const scan=await scanCollegeAlumnus(profile),now=new Date().toISOString();profile.lastAttemptAt=now;profile.lastError=scan.errors.join(' · ');profile.sources=scan.sourceUrls;if(scan.roster){profile.jerseyNumber=scan.roster.jerseyNumber??profile.jerseyNumber;profile.position=scan.roster.position||profile.position;profile.classYear=scan.roster.classYear||profile.classYear;profile.height=scan.roster.height||profile.height;profile.headshotUrl=scan.roster.headshotUrl||profile.headshotUrl;profile.officialProfileUrl=scan.roster.profileUrl||profile.officialProfileUrl}const hasStats=Object.values(scan.stats||{}).some(value=>value!=null),hasData=Boolean(scan.roster||scan.schedule.length||hasStats);if(hasStats)profile.stats=mergeAlumniSeasonStats(profile.stats,scan.stats);profile.statsVersion=Math.max(profile.statsVersion||0,5);if(scan.schedule.length)profile.schedule=scan.schedule;if(scan.gameStats?.length)profile.gameStats=mergeAlumniGameStats(profile.gameStats,scan.gameStats);profile.recentGames=(profile.gameStats||scan.recentGames||[]).slice(0,5);profile.status=hasData?'updated':'unavailable';if(hasData)profile.lastUpdated=now;return {id:profile.id,updated:hasData,error:profile.lastError}}catch(error){profile.lastAttemptAt=new Date().toISOString();profile.lastError=error.message||'Official source unavailable';profile.status='unavailable';return {id:profile.id,updated:false,error:profile.lastError}}}));
    await saveContent(content);return json(res,200,{updated:results.filter(result=>result.updated).length,total:profiles.length,results});
  }finally{alumniCronRunning=false}
}
if(url.pathname==='/api/refresh' && req.method==='POST'){
  const siteUser=await sessionUser(req,'site'),adminUser=await sessionUser(req,'admin');const hasStatsRole=Boolean(siteUser?.isCoach||siteUser?.isManager||siteUser?.isPrimaryAdmin);if(!siteUser||(!hasStatsRole&&(!adminUser||siteUser.id!==adminUser.id)))return json(res,401,{error:'Sign in to the website and Admin portal with the same account'});if(!siteUser.isPrimaryAdmin&&!authorizedPermissions(siteUser).refreshStats)return json(res,403,{error:'Your account cannot refresh published stats'});
  if(refreshRunning) return json(res,409,{error:'A refresh is already running'});
  refreshRunning = true;
  try {
    const {scanSources, applySourceStats} = await import('./stats-refresh.mjs');
    const {season} = await readContent();
    const scans = await scanSources(season);
    const latest = await readContent();
    if(latest.season !== season) return json(res,409,{error:'Season changed during refresh. Try again.'});
    const result = applySourceStats(latest, scans);
    if(result.updated) await saveContent(latest);
    return json(res,200,{...result, season});
  } finally {
    refreshRunning = false;
  }
}
if(url.pathname.startsWith('/api/'))return json(res,404,{error:'Not found'});
const relative=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).replace(/^\/+/, '');const file=path.resolve(root,'public',relative);if(!file.startsWith(path.join(root,'public')+path.sep))return json(res,403,{error:'Forbidden'});const bytes=await readFile(file);res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'}[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(bytes);
}catch(error){json(res,error.code==='ENOENT'?404:400,{error:error.code==='ENOENT'?'Not found':error.message});}}
if (!hosted && process.env.NODE_ENV !== 'test') http.createServer(handleRequest).listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log(`TeamDesk: http://localhost:${process.env.PORT||3000}`));
