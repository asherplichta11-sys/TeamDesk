'use strict';
let data, siteAuthenticated=false, adminAuthenticated=false, currentSession=null, playerTab='stats', adminTab='coaches', search='', managerProgram='home';
let managerTigerSessions=[],managerTigerSessionId='',managerTigerSide=localStorage.getItem('stx-tiger-shooting-side')==='right'?'right':'left',managerTigerScoreQueue=Promise.resolve(),managerTigerPollTimer=null;
let teamEfficiencyFullscreen=false,teamEfficiencySessionId='',teamEfficiencySaveQueue=Promise.resolve(),teamEfficiencyQueuedSnapshot=null,teamEfficiencySaveRunning=false,teamEfficiencyOfflinePending=null,teamEfficiencySyncing=false,teamEfficiencyPollBusy=false;
const teamEfficiencyPendingKey='team-efficiency-local';
let managedAccounts=[], accountsLoaded=false, accountsLoading=false, accountsError='', oneTimeCredentials=null, editingAccountId='';
let playerStatsGameId = 'season';
let coachStatsScopeId = 'season';
let scanPanelOpen = false;
const app=document.getElementById('app');
let staffGroupIndex = 0;
let deflectionGameId = '';
let teamAnalyticsGameId = '';
let deflectionPrintOrder = 'both';
let editingGameId = '';
let addingTournamentId = '';
let reportGameId = '';
let scoutingReportDraft = null;
let scoutingReportTeamId = '';
let scanRows = [];
let scannedGameId = '';
let scanStatus = '';
let scanOcrText = '';
let scanImagePreview = '';
let scanImageNames = [];
let scanReady = false;
let scanBusy = false;
let scanOcrWorker;
let drivePickerScriptsPromise, drivePickerConfig=null, drivePickerState='idle', driveAccessToken='';
let teamGameFilter = '';
let staffMemberIndex = null;
let alumniFilter='all';
let alumniCollegeFilter='all';
let alumniScanBusy=false;
let alumniScanCurrent='';
let alumniScanProgress=[];
let practicePointerDrag=null, practicePointerDragListenersReady=false, practiceSuppressClickUntil=0;
window.addEventListener('click',event=>{if(Date.now()>=practiceSuppressClickUntil)return;practiceSuppressClickUntil=0;event.preventDefault();event.stopImmediatePropagation()},true);
let alumniScanIsBulk=false;
let alumniAutoRefreshStarted=false;
const alumniStatsView={};
const alumniExpandedProfiles=new Set();
let liveGameId = '';
let liveDeskExpanded = false;
let liveClockEditOpen = false;
let opponentRosterGameId = '';
let opponentBulkRefreshing = false;
let scoutingTeamId = '';
let opponentRosterMultiSelect = false;
const selectedOpponentRosterIds = new Set();
const opponentRosterAutoRefresh = new Set();
let liveOpponentPlayerId = '';
let liveTeamSelection = 'stx';
let liveRedoStack = [];
let liveHelpOpen = false;
let liveHelpFocus = 'guide';
let liveSubOpen = false;
let liveSubOutId = '';
let liveSubOutIds=[];
let liveSubInIds=[];
let liveSubSide = 'stx';
let liveTeamTotalMode = false;
let practiceSessionId='';
let practiceMonthSelection='';
let practiceWeekSelection='';
let practiceSelectedPlayers={};
let practiceActiveTeamId='';
let practiceEditPlayers={};
let practiceLocalLoaded=false;
let practiceClockInterval=null;
let jerseyEntryBuffer='';
let jerseyEntryTimer;
let livePlayerId = '';
let liveEditingPlayId = '';
let livePlaySearch = '';
let livePlayVisibleCount = 100;
let liveEditingPlayer = null;
let liveClockInterval = null;
let liveSaveQueue = Promise.resolve();
const liveClockPending = new Map();
const livePossessionPending = new Map();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rosterJerseyDisplay=value=>value==null||String(value).trim()===''||String(value).trim()==='-'?'00':String(value);
function formatDisplayDate(value){if(value==null||value==='')return '—';const raw=String(value).trim(),iso=raw.match(/^(\d{4})-(\d{2})-(\d{2})/);if(iso)return `${iso[2]}/${iso[3]}/${iso[1]}`;const mdy=raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(mdy)return `${mdy[1].padStart(2,'0')}/${mdy[2].padStart(2,'0')}/${mdy[3]}`;const date=new Date(raw);return Number.isNaN(date.getTime())?raw:`${String(date.getMonth()+1).padStart(2,'0')}/${String(date.getDate()).padStart(2,'0')}/${date.getFullYear()}`}
function formatDisplayDateTime(value){const date=formatDisplayDate(value);if(date==='—')return date;const raw=String(value||'');if(!/[T ]\d{2}:\d{2}/.test(raw))return date;const parsed=new Date(raw);return Number.isNaN(parsed.getTime())?date:`${date} ${parsed.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}`}
const url=v=>{try{const u=new URL(v,location.origin);return ['http:','https:'].includes(u.protocol)?esc(u.href):'#'}catch{return '#'}};
const n=v=>v===null||v===undefined||v===''?'—':Number(v).toLocaleString();
const avg=(v,g)=>v==null||!g?'—':(v/g).toFixed(1);
const pct=(m,a)=>m==null||!a?'—':(100*m/a).toFixed(1)+'%';
const uid=()=>crypto.randomUUID();
const teamSlug=name=>String(name||'team').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g);
function opponentTeams(){
  data.opponentTeams ||= [];
  for(const game of data.games.filter(item=>!isTournamentPlaceholder(item))){
    const id=`opp-${teamSlug(game.opponent)}`;
    if((data.deletedScoutingTeamIds||[]).includes(game.opponentTeamId)||(data.deletedScoutingTeamIds||[]).includes(id))continue;
    let team=data.opponentTeams.find(item=>item.id===game.opponentTeamId)||data.opponentTeams.find(item=>item.name.trim().toLowerCase()===String(game.opponent||'').trim().toLowerCase())||data.opponentTeams.find(item=>item.id===id);
    if(!team){team={id,name:game.opponent,notes:'',sources:[],players:structuredClone(game.opponentRoster||[])};data.opponentTeams.push(team)}
    if(!game.opponentTeamId)game.opponentTeamId=team.id;
    if(!team.players?.length&&game.opponentRoster?.length)team.players=structuredClone(game.opponentRoster);
  }
  return data.opponentTeams;
}
function practiceHomeTeam(game, source=data){return game?.practiceMatchup?.homeTeamId?source?.opponentTeams?.find(team=>team.id===game.practiceMatchup.homeTeamId):null}
function liveRosterForGame(game,side='stx',source=data){if(side==='stx'&&game?.practiceGame)return orderedRoster(practiceHomeTeam(game,source)?.players||[]);return side==='opponent'?orderedRoster(opponentRosterForGame(game)):orderedRoster(source?.players||[])}
function liveTeamName(game,side='stx',source=data){return side==='stx'?(game?.practiceGame?practiceHomeTeam(game,source)?.name||'Practice team':'Saint Xavier'):game?.opponent||'Opponent'}
function liveMatchupTitle(game,source=data){return game?.practiceGame?`${liveTeamName(game,'stx',source)} vs ${liveTeamName(game,'opponent',source)}`:game?.opponent||'Game'}
function opponentTeamForGame(game){
  const teams=opponentTeams();
  return teams.find(team=>team.id===game.opponentTeamId)||teams.find(team=>team.name.toLowerCase()===game.opponent.toLowerCase());
}
function opponentRosterForGame(game){return opponentTeamForGame(game)?.players?.length?opponentTeamForGame(game).players:(game?.opponentRoster||[])}
function jerseyNumber(value) {
  return /^\d{1,2}$/.test(String(value ?? '')) ? Number(value) : 100;
}

function orderedRoster(players = data.players) {
  return [...players].sort((a, b) => jerseyNumber(a.number) - jerseyNumber(b.number) || a.name.localeCompare(b.name));
}
function liveLineupPlayers(lineup = [], roster = []) {
  return orderedRoster(lineup.map(id => roster.find(player => player.id === id)).filter(Boolean));
}

const gameLocations = ['Home', 'Away', 'Neutral'];
const gameTypes = ['Regular season game', 'Postseason', 'Regular season tournament', 'Scrimmage'];
const defaultHeroPhoto = 'https://www.courier-journal.com/gcdn/authoring/authoring-images/2026/03/10/PLOU/89075598007-st-x-ballard-jpf-04638.jpg?width=700&height=452&fit=crop&format=pjpg&auto=webp';
function homepagePhotoCrop(){const saved=data.site?.heroPhotoPosition||{},x=Number(saved.x),y=Number(saved.y),scale=Number(saved.scale);return{x:Number.isFinite(x)?Math.max(0,Math.min(100,x)):50,y:Number.isFinite(y)?Math.max(0,Math.min(100,y)):55,scale:Number.isFinite(scale)?Math.max(1,Math.min(1.6,scale)):1.15}}
function syncHomepagePhotoPreview(){const x=Number(document.getElementById('homepage-photo-position-x')?.value??50),y=Number(document.getElementById('homepage-photo-position-y')?.value??55),scale=Number(document.getElementById('homepage-photo-position-scale')?.value??1.15),preview=document.getElementById('homepage-photo-preview');if(preview){preview.style.objectPosition=`${x}% ${y}%`;preview.style.transform=`scale(${scale})`}for(const[id,value]of [['homepage-photo-x-value',x],['homepage-photo-y-value',y],['homepage-photo-scale-value',scale]]){const output=document.getElementById(id);if(output)output.textContent=id.includes('scale')?`${Number(value).toFixed(2)}×`:`${value}%`}}
const publicPageTabs = [['players','Player stats'],['team','Team stats'],['history','Our history'],['staff','Staff']];
const pageTabEnabled = key => data.site.enabledPages?.[key] !== false;
const accountPermissionFields=[['adminPortal','Admin portal access'],['editRoster','Edit St. X roster'],['editGames','Edit schedule and opponent rosters'],['editStats','Enter and edit game stats'],['editTeamColors','Edit team colors'],['editDeflections','Edit deflections'],['editStaff','Edit staff'],['editContent','Edit site content and history'],['refreshStats','Refresh KHSAA and MaxPreps stats']];
const statsProgramRoleTabs=['coaches','program','games','teams','opponent','report','live','scan','refresh','deflections','players','team-analytics','analytics','team-efficiency'];
function canAdminTab(tab){if(currentSession?.isPrimaryAdmin)return true;if((currentSession?.isCoach||currentSession?.isManager)&&statsProgramRoleTabs.includes(tab))return true;if(currentSession?.isCoachViewer&&['coaches','opponent','report','live','scan','deflections','players','alumni','team-analytics','analytics'].includes(tab))return true;const p=currentSession?.permissions||{};const groups={'team-efficiency':['editStats'],program:['editRoster','editGames','editStats','editDeflections','editStaff','editContent','refreshStats'],live:['editStats'],'team-analytics':['editStats'],analytics:['editStats'],games:['editGames'],teams:['editGames','editTeamColors'],opponent:['editGames'],report:['editGames'],players:['editRoster','editStats'],staff:['editStaff'],scan:['editStats'],refresh:['refreshStats'],deflections:['editDeflections','editStats'],homepage:['editContent'],tabs:['editContent'],content:['editContent'],advanced:['editContent'],'player-widgets':['editContent']};return Boolean(groups[tab]?.some(key=>p[key]));}

function gameSelect(name, label, choices, selected, placeholder = '', required = true) {
  const options = selected && !choices.includes(selected) ? [selected, ...choices] : choices;
  return `<label>${label}<select name="${name}" ${required ? 'required' : ''}>
    ${placeholder ? `<option value="" ${required ? 'disabled' : ''} ${!selected ? 'selected' : ''}>${placeholder}</option>` : ''}
    ${options.map(choice => `<option value="${esc(choice)}" ${choice === selected ? 'selected' : ''}>${esc(choice)}</option>`).join('')}
  </select></label>`;
}

function isTournamentPlaceholder(game) {
  const name = (game?.opponent || '').toLowerCase().replace(/[^a-z]/g, '');
  return game?.isTournament === true || name === 'kingofthebluegrass' || name === 'louisvilleinvitationtournament';
}
function tournamentParents() { return [...data.games].filter(isTournamentPlaceholder).sort((a,b)=>a.date.localeCompare(b.date)); }
function tournamentGames(parentId) { return data.games.filter(game => !isTournamentPlaceholder(game) && game.tournamentId === parentId).sort((a,b)=>a.date.localeCompare(b.date)); }
function orderedGames() { return [...data.games].filter(game => !isTournamentPlaceholder(game)).sort((a, b) => a.date.localeCompare(b.date)); }

function gameLabel(game) {
  return game.practiceGame?`${game.tournamentTitle||'Practice'} · ${liveMatchupTitle(game)} · Date TBD`:`${formatDisplayDate(game.date)} · ${game.opponent}`;
}

function gameOptions(selected = '') {
  return orderedGames().map(game => `<option value="${esc(game.id)}" ${game.id === selected ? 'selected' : ''}>${esc(gameLabel(game))}</option>`).join('');
}

function playGameId(play) {
  if (play.gameId) return play.gameId;
  const sameDate = data.games.filter(game => game.date === play.date);
  if (sameDate.length === 1) return sameDate[0].id;
  const matches = sameDate.filter(game => game.opponent.toLowerCase() === String(play.opponent || '').toLowerCase());
  return matches.length === 1 ? matches[0].id : '';
}

function gameDeflectionEntries() {
  return data.gameDeflections || [];
}

function deflectionTotal() {
  const included=play=>{const game=data.games.find(item=>item.id===playGameId(play));return !game||gameCountsTowardSeasonStats(game)};
  return data.deflections.filter(included).length + gameDeflectionEntries().filter(entry=>gameCountsTowardSeasonStats(data.games.find(game=>game.id===entry.gameId))).reduce((sum, entry) => sum + entry.extra, 0);
}

const playerName=id=>{
  const game=['admin','coaches'].includes(page())&&adminTab==='live'?data?.games?.find(item=>item.id===liveGameId):null;
  const gamePlayer=game?[...liveRosterForGame(game,'stx'),...liveRosterForGame(game,'opponent')].find(player=>player.id===id):null;
  return gamePlayer?.name||data?.players?.find(player=>player.id===id)?.name||'Unknown player';
};
const page=()=>location.hash.slice(1)||'overview';
const statKeys=['games','gamesStarted','minutes','points','fgm','fga','tpm','tpa','ftm','fta','offensiveRebounds','defensiveRebounds','rebounds','personalFouls','technicalFouls','disqualifications','tp','assists','turnovers','blocks','steals'];
const statLabels={games:'Games played',gamesStarted:'Games started',minutes:'Minutes played',points:'Points',fgm:'FG made',fga:'FG attempted',tpm:'3PT made',tpa:'3PT attempted',ftm:'FT made',fta:'FT attempted',offensiveRebounds:'Offensive rebounds',defensiveRebounds:'Defensive rebounds',rebounds:'Total rebounds',personalFouls:'Personal fouls',technicalFouls:'Technical fouls',disqualifications:'Disqualifications',tp:'TP',assists:'Assists',turnovers:'Turnovers',blocks:'Blocks',steals:'Steals'};
const offlineDbName='stx-basketball-offline-v1',offlinePendingKey='pending-live-game';
let offlineDbPromise;
function readLocalOffline(key){try{return JSON.parse(localStorage.getItem(`stx-offline:${key}`)||'null')}catch{return null}}
function writeLocalOffline(key,value){try{localStorage.setItem(`stx-offline:${key}`,JSON.stringify(value));return true}catch{return false}}
function offlineDb(){if(!('indexedDB'in window))return Promise.resolve(null);if(!offlineDbPromise)offlineDbPromise=new Promise(resolve=>{try{const request=indexedDB.open(offlineDbName,1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('records'))request.result.createObjectStore('records')};request.onsuccess=()=>resolve(request.result);request.onerror=()=>resolve(null);request.onblocked=()=>resolve(null)}catch{resolve(null)}});return offlineDbPromise}
async function offlineRead(key){const db=await offlineDb();if(!db)return readLocalOffline(key);return new Promise(resolve=>{let settled=false;const finish=value=>{if(settled)return;settled=true;resolve(value)};try{const tx=db.transaction('records','readonly'),request=tx.objectStore('records').get(key);request.onsuccess=()=>finish(request.result??readLocalOffline(key));request.onerror=()=>finish(readLocalOffline(key));tx.onabort=()=>finish(readLocalOffline(key));tx.onerror=()=>finish(readLocalOffline(key))}catch{finish(readLocalOffline(key))}})}
async function offlineWrite(key,value){const db=await offlineDb();if(!db)return writeLocalOffline(key,value);return new Promise(resolve=>{let settled=false;const finish=ok=>{if(settled)return;settled=true;resolve(ok)};const fallback=()=>finish(writeLocalOffline(key,value));try{const tx=db.transaction('records','readwrite');tx.objectStore('records').put(value,key);tx.oncomplete=()=>finish(true);tx.onerror=fallback;tx.onabort=fallback}catch{fallback()}})}
async function offlineRemove(key){try{localStorage.removeItem(`stx-offline:${key}`)}catch{}const db=await offlineDb();if(!db)return;return new Promise(resolve=>{let settled=false;const finish=()=>{if(settled)return;settled=true;resolve()};try{const tx=db.transaction('records','readwrite');tx.objectStore('records').delete(key);tx.oncomplete=finish;tx.onerror=finish;tx.onabort=finish}catch{finish()}})}
async function clearPracticeSessionCaches(){
 const strip=value=>{if(!value||typeof value!=='object')return false;let changed=false;if(Object.hasOwn(value,'practiceSessions')){delete value.practiceSessions;changed=true}for(const key of ['value','base','data'])if(value[key]&&typeof value[key]==='object'&&strip(value[key]))changed=true;return changed};
 await offlineRemove('practice-sessions-local');
 try{localStorage.removeItem('stx-offline:practice-sessions-local')}catch{}
 for(const key of ['api:/api/data',offlinePendingKey]){
  const record=await offlineRead(key);if(record&&strip(record))await offlineWrite(key,record);
  try{const storageKey=`stx-offline:${key}`,raw=localStorage.getItem(storageKey);if(raw){const value=JSON.parse(raw);if(strip(value))localStorage.setItem(storageKey,JSON.stringify(value))}}catch{}
 }
}
function networkFailure(error){return navigator.onLine===false||error instanceof TypeError||error?.name==='AbortError'||/failed to fetch|networkerror|load failed|offline/i.test(error?.message||'')}
async function api(path,method='GET',body,options={}){
  const controller=method==='GET'?new AbortController():null;
  const timer=controller?setTimeout(()=>controller.abort(),options.networkOnly?15000:7000):null;
  try{
    const r=await fetch(path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:options.networkOnly?'no-store':'default',signal:controller?.signal});
    const x=await r.json();if(!r.ok)throw Error(x.error||'Request failed');
    if(method==='GET')await offlineWrite(`api:${path}`,{value:x,savedAt:Date.now()});
    if(path==='/api/data'&&!currentSession?.isPrimaryAdmin&&!options.roleNeutral)delete x.practiceSessions;
    return x;
  }catch(error){
    if(method==='GET'&&!options.networkOnly&&networkFailure(error)){
      if(path==='/api/data'){const pending=await offlineRead(offlinePendingKey);if(pending?.data)return pending.data}
      const cached=await offlineRead(`api:${path}`);
      if(cached?.value&&Date.now()-Number(cached.savedAt||0)<(path==='/api/session'?14:90)*86400000){if(path==='/api/data'&&!currentSession?.isPrimaryAdmin&&!options.roleNeutral)delete cached.value.practiceSessions;return cached.value}
    }
    throw error;
  }finally{if(timer)clearTimeout(timer)}
}
async function loadAuthenticatedContent(){const [sessionResult,contentResult,efficiencyPendingResult]=await Promise.allSettled([api('/api/session'),api('/api/data','GET',undefined,{roleNeutral:true}),offlineRead(teamEfficiencyPendingKey)]);if(sessionResult.status==='rejected')throw sessionResult.reason;const session=sessionResult.value;siteAuthenticated=session.authenticated;adminAuthenticated=session.adminAuthenticated;currentSession=session.user;if(!siteAuthenticated){data=null;return session}if(contentResult.status==='rejected')throw contentResult.reason;data=contentResult.value;if(!currentSession?.isPrimaryAdmin)delete data.practiceSessions;teamEfficiencyOfflinePending=efficiencyPendingResult.status==='fulfilled'?efficiencyPendingResult.value:null;if(teamEfficiencyOfflinePending)data=mergeTeamEfficiencyPending(data,teamEfficiencyOfflinePending);offlineSyncPending=Boolean(await offlineRead(offlinePendingKey)||teamEfficiencyOfflinePending);if(teamEfficiencyOfflinePending&&navigator.onLine)queueMicrotask(()=>syncOfflineTeamEfficiency());return session}
function mergeOfflineGame(remote,pending){const result=structuredClone(remote),base=pending.base||remote,local=pending.data,id=pending.gameId,baseGame=base.games?.find(game=>game.id===id),localGame=local.games?.find(game=>game.id===id),remoteGame=result.games?.find(game=>game.id===id);if(!baseGame||!localGame||!remoteGame)throw Error('The offline game could not be matched to the current season. Keep this iPad data and contact the administrator.');const numericMerge=(target,oldValue,newValue)=>{for(const key of new Set([...Object.keys(oldValue||{}),...Object.keys(newValue||{})])){const before=Number(oldValue?.[key]||0),after=Number(newValue?.[key]||0),delta=after-before;if(Number.isFinite(delta)&&delta!==0)target[key]=Math.max(0,Number(target[key]||0)+delta)}};for(const key of ['points','opponentPoints']){const delta=Number(localGame[key]||0)-Number(baseGame[key]||0);if(delta)remoteGame[key]=Math.max(0,Number(remoteGame[key]||0)+delta)}for(const key of ['liveLineScore','liveTeamFouls']){remoteGame[key]||={};for(const period of new Set([...Object.keys(baseGame[key]||{}),...Object.keys(localGame[key]||{})])){remoteGame[key][period]||={};numericMerge(remoteGame[key][period],baseGame[key]?.[period],localGame[key]?.[period])}}for(const key of ['playerStats','opponentPlayerStats']){remoteGame[key]||={};for(const playerId of new Set([...Object.keys(baseGame[key]||{}),...Object.keys(localGame[key]||{})])){remoteGame[key][playerId]||={};numericMerge(remoteGame[key][playerId],baseGame[key]?.[playerId],localGame[key]?.[playerId])}}const beforePlays=new Map((baseGame.livePlays||[]).map(play=>[play.id,play])),afterPlays=new Map((localGame.livePlays||[]).map(play=>[play.id,play])),removed=new Set([...beforePlays.keys()].filter(playId=>!afterPlays.has(playId))),added=[...afterPlays].filter(([playId])=>!beforePlays.has(playId)).map(([,play])=>play);remoteGame.livePlays=(remoteGame.livePlays||[]).filter(play=>!removed.has(play.id));const present=new Set(remoteGame.livePlays.map(play=>play.id));remoteGame.livePlays.push(...added.filter(play=>!present.has(play.id)));for(const key of ['liveLineup','opponentLiveLineup','liveScoreColors','livePeriod','liveClockSeconds','liveClockStartedAt','livePossession','liveCompletedAt','testSampleStats','testSampleStatsVersion','seasonStatsIncluded'])if(JSON.stringify(localGame[key])!==JSON.stringify(baseGame[key]))remoteGame[key]=structuredClone(localGame[key]);remoteGame.liveParticipantsAdded={...remoteGame.liveParticipantsAdded,...localGame.liveParticipantsAdded};for(const player of result.players||[]){const before=base.players?.find(item=>item.id===player.id),after=local.players?.find(item=>item.id===player.id);if(!before||!after)continue;for(const key of statKeys){if(key==='games')continue;const delta=Number(after[key]||0)-Number(before[key]||0);if(delta)player[key]=Math.max(0,Number(player[key]||0)+delta)}if(after.games!=null)player.games=Math.max(Number(player.games||0),Number(after.games||0));for(const key of ['name','number','position','grade','height'])if(after[key]!==before[key])player[key]=after[key]}const teamId=localGame.opponentTeamId||baseGame.opponentTeamId,baseTeam=base.opponentTeams?.find(team=>team.id===teamId),localTeam=local.opponentTeams?.find(team=>team.id===teamId),remoteTeam=result.opponentTeams?.find(team=>team.id===teamId);if(baseTeam&&localTeam&&remoteTeam)for(const after of localTeam.players||[]){const before=baseTeam.players?.find(player=>player.id===after.id),target=remoteTeam.players?.find(player=>player.id===after.id);if(before&&target)for(const key of ['name','number','position','grade','year'])if(after[key]!==before[key])target[key]=after[key]}for(const after of localGame.opponentRoster||[]){const before=baseGame.opponentRoster?.find(player=>player.id===after.id),target=remoteGame.opponentRoster?.find(player=>player.id===after.id);if(before&&target)for(const key of ['name','number','position','grade','year'])if(after[key]!==before[key])target[key]=after[key]}for(const after of localGame.livePlays||[]){const before=baseGame.livePlays?.find(play=>play.id===after.id),target=remoteGame.livePlays?.find(play=>play.id===after.id);if(before&&target)for(const key of ['playerName','playerNumber'])if(after[key]!==before[key])target[key]=after[key]}const defBefore=new Map((base.deflections||[]).map(row=>[row.id,row])),defAfter=new Map((local.deflections||[]).map(row=>[row.id,row]));const removedDef=new Set([...defBefore.keys()].filter(rowId=>!defAfter.has(rowId))),addedDef=[...defAfter].filter(([rowId])=>!defBefore.has(rowId)).map(([,row])=>row);result.deflections=(result.deflections||[]).filter(row=>!removedDef.has(row.id));const defIds=new Set(result.deflections.map(row=>row.id));result.deflections.push(...addedDef.filter(row=>!defIds.has(row.id)));return result}
function toast(message){const t=document.getElementById('toast');t.textContent=message;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3300)}
function toastLive(message,undo){const t=document.getElementById('toast');t.innerHTML=`<span>${esc(message)}</span> <button type="button" class="toast-undo">Undo</button>`;t.classList.add('show');t.querySelector('.toast-undo')?.addEventListener('click',undo,{once:true});setTimeout(()=>t.classList.remove('show'),4000)}
function heading(title,description,extra=''){return `<div class="page-heading"><div><p class="eyebrow">St. X · ${esc(data.season)}</p><h1>${title}</h1></div>${extra}</div>`}
function court(dots=[],interactive=false){return `<div class="court" ${interactive?'id="input-court"':''}><svg viewBox="0 0 600 500" fill="none" aria-label="Basketball court"><g stroke="#98CDA3" stroke-width="2"><rect x="23" y="23" width="554" height="454"/><path d="M23 250h554"/><circle cx="300" cy="250" r="64"/><rect x="220" y="23" width="160" height="170"/><rect x="220" y="307" width="160" height="170"/><circle cx="300" cy="193" r="62"/><circle cx="300" cy="307" r="62"/><path d="M75 23v80a225 225 0 0 0 450 0V23M75 477v-80a225 225 0 0 1 450 0v80"/><path d="M270 50h60M270 450h60"/><circle cx="300" cy="64" r="12"/><circle cx="300" cy="436" r="12"/></g></svg>${dots.filter(d=>d.x!=null&&d.y!=null).map(d=>`<span class="court-dot ${String(d.type||'').toLowerCase().includes('miss')?'shot-miss':''}" style="left:${Math.max(0,Math.min(100,Number(d.x)||0))}%;top:${Math.max(0,Math.min(100,Number(d.y)||0))}%" title="${esc(playerName(d.playerId))} · ${esc(d.type)}"></span>`).join('')}</div>`}
function sources(){return `<h2 class="section-title">Sources</h2><div class="sources">${data.sources.map(s=>`<a class="source" href="${url(s.url)}" target="_blank" rel="noopener"><span>↗</span><strong>${esc(s.name)}</strong><p>${esc(s.note)}</p></a>`).join('')}</div>`}

function updateSignedInDisplay(){const label=document.getElementById('signed-in-user-name');if(!label)return;const username=currentSession?.username||'';const name=currentSession?.name||'';label.textContent=username?(name&&name!==username?`${name} · ${username}`:username):'Not signed in'}
function renderSiteLogin(message='') {
  document.documentElement.classList.add('site-locked');
  updateSignedInDisplay();
  app.innerHTML = `<section class="site-gate site-entry-gate"><div class="gate-brand-panel"><div class="gate-brand-mark"><img src="/assets/basketball-stacked-gold.svg" alt="Saint Xavier High School basketball" width="270" height="150"></div><p class="gate-kicker">Louisville, Kentucky · Boys basketball</p><h1>We Are<br><em>St. X.</em></h1><p class="gate-brand-copy">A brotherhood connected.<br>All day, every day.</p><div class="gate-season">2026–27 season <span>Varsity</span></div><span class="gate-watermark" aria-hidden="true">X</span></div><div class="gate-form-panel"><div class="gate-form-content"><span class="gate-lock-icon" aria-hidden="true">✳</span><p class="eyebrow">St. X basketball</p><h2>Welcome in.</h2><p class="gate-form-copy">Sign in to enter the team stats website.</p><form id="site-login-form"><label>Username<input name="username" type="text" required autocomplete="username" autocapitalize="none" placeholder="Enter your username"></label><label>Password<input name="password" type="password" required autocomplete="current-password" placeholder="Enter your password"></label><div id="site-login-error" class="error" role="alert">${esc(message)}</div><button class="primary gate-submit">Enter website <span aria-hidden="true">→</span></button></form><p class="gate-help">Authorized access only</p></div><div class="gate-form-footer">SAINT XAVIER HIGH SCHOOL <span>·</span> LOUISVILLE, KY</div></div></section>`;
  titleCaseHeadings(app);
  document.getElementById('site-login-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      await api('/api/login','POST',{...Object.fromEntries(new FormData(event.currentTarget)),scope:'site'});
      await loadAuthenticatedContent();
      document.documentElement.classList.remove('site-locked');
      render();if(navigator.onLine)syncOfflineLiveGame();
    } catch(error) { document.getElementById('site-login-error').textContent=error.message; }
  });
}
function isScrimmageGame(game){return String(game?.gameType||'').trim().toLowerCase()==='scrimmage'}
function gameCountsTowardSeasonStats(game){return Boolean(game&&!game.practiceGame&&!game.testSampleStats&&!isScrimmageGame(game))}
function seasonStatsWereIncluded(game){return Boolean(game&&!game.practiceGame&&!game.testSampleStats&&game.seasonStatsIncluded!==false)}
function scrimmageSeasonOffsets(playerId,source=data){const offsets=Object.fromEntries(statKeys.filter(key=>key!=='games').map(key=>[key,0]));offsets.games=0;for(const game of source.games||[]){if(!isScrimmageGame(game)||!seasonStatsWereIncluded(game))continue;const stats=game.playerStats?.[playerId];if(!stats)continue;for(const key of Object.keys(offsets))if(key!=='games')offsets[key]+=Number(stats[key]||0);if(Object.keys(stats).length)offsets.games++}return offsets}
function seasonPlayerStats(player,source=data){if(!player)return {};const offsets=scrimmageSeasonOffsets(player.id,source),stats={...player};for(const [key,value] of Object.entries(offsets))if(stats[key]!=null)stats[key]=Math.max(0,Number(stats[key]||0)-value);return stats}
function applyGameStatsToSeason(next,game,previousStats={},nextStats={},wasIncluded=seasonStatsWereIncluded(game)){const shouldInclude=gameCountsTowardSeasonStats(game),countedKeys=statKeys.filter(key=>key!=='games');for(const player of next.players||[]){const oldLine=previousStats[player.id]||{},newLine=nextStats[player.id]||{};for(const key of countedKeys){const oldValue=wasIncluded?Number(oldLine[key]||0):0,newValue=shouldInclude?Number(newLine[key]||0):0;if(oldValue||newValue)player[key]=Math.max(0,Number(player[key]||0)-oldValue+newValue)}const oldGames=wasIncluded&&(Object.keys(oldLine).length>0||Boolean(game.liveParticipantsAdded?.[player.id]))?1:0,newGames=shouldInclude&&Object.keys(newLine).length>0?1:0,gamesDelta=newGames-oldGames;if(gamesDelta){if(player.games!=null||gamesDelta>0)player.games=Math.max(0,Number(player.games||0)+gamesDelta)}}game.seasonStatsIncluded=shouldInclude}
function gameResults(){return orderedGames().filter(g=>gameCountsTowardSeasonStats(g)&&Number.isFinite(g.points)&&Number.isFinite(g.opponentPoints))}
function record(){const games=gameResults();return `${games.filter(g=>g.points>g.opponentPoints).length} <span>–</span> ${games.filter(g=>g.points<g.opponentPoints).length}`}
function total(key){const vals=data.players.map(player=>seasonPlayerStats(player)[key]).filter(value=>value!=null);return vals.length?vals.reduce((a,b)=>a+Number(b),0):null}
function statCard(label,value,note){return `<div class="stat-card"><div class="stat-label">${label}</div><div class="display-number">${value}</div><div class="stat-note">${note}</div></div>`}
function playerRows(){const players=orderedRoster();return players.length?`<div class="meet-tigers-roster" role="region" aria-label="Meet the Tigers roster. Swipe horizontally or use the arrow keys to browse players." tabindex="0">${players.map(p=>{const stats=seasonPlayerStats(p);return `<div class="player-row"><div class="jersey">${esc(rosterJerseyDisplay(p.number))}</div><div class="player-info"><strong>${esc(p.name)}</strong><small>${esc(p.grade)} · ${esc(p.position)} · ${esc(p.height)}</small></div><span class="player-end">${stats.points==null?'Stats pending':avg(stats.points,stats.games)+' PPG'}</span></div>`}).join('')}</div>`:'<div class="empty">Roster will appear here.</div>'}
const playerWidgetStats=[['points','Points'],['ppg','Points per game'],['rebounds','Rebounds'],['rpg','Rebounds per game'],['assists','Assists'],['apg','Assists per game'],['steals','Steals'],['blocks','Blocks'],['minutes','Minutes'],['fg','FG made / attempted'],['fgPct','FG percentage'],['three','3PT made / attempted'],['threePct','3PT percentage'],['ft','FT made / attempted'],['ftPct','FT percentage']];
function playerWidgetValue(player,widget){
 const game=widget.gameId&&widget.gameId!=='season'?data.games.find(item=>item.id===widget.gameId):null;
 const stats=game?(game.playerStats?.[player.id]||{}):seasonPlayerStats(player), key=widget.stat;
 const pair=(made,attempted)=>stats[made]!=null||stats[attempted]!=null?`${n(stats[made])}/${n(stats[attempted])}`:'—';
 if(key==='fg')return pair('fgm','fga');if(key==='three')return pair('tpm','tpa');if(key==='ft')return pair('ftm','fta');
 if(key==='ppg')return stats.points!=null&&Number(stats.games)>0?(Number(stats.points)/Number(stats.games)).toFixed(1):'—';
 if(key==='rpg')return stats.rebounds!=null&&Number(stats.games)>0?(Number(stats.rebounds)/Number(stats.games)).toFixed(1):'—';
 if(key==='apg')return stats.assists!=null&&Number(stats.games)>0?(Number(stats.assists)/Number(stats.games)).toFixed(1):'—';
 if(key==='fgPct')return stats.fgm!=null&&Number(stats.fga)>0?`${Math.round(Number(stats.fgm)/Number(stats.fga)*100)}%`:'—';
 if(key==='threePct')return stats.tpm!=null&&Number(stats.tpa)>0?`${Math.round(Number(stats.tpm)/Number(stats.tpa)*100)}%`:'—';
 if(key==='ftPct')return stats.ftm!=null&&Number(stats.fta)>0?`${Math.round(Number(stats.ftm)/Number(stats.fta)*100)}%`:'—';
 return stats[key]==null?'—':n(stats[key]);
}
function playerStatWidgetsMarkup(){const widgets=data.site?.playerStatWidgets||[];if(!widgets.length)return '';const cards=widgets.map(widget=>{const player=data.players.find(item=>item.id===widget.playerId);if(!player)return '';const statLabel=playerWidgetStats.find(([key])=>key===widget.stat)?.[1]||'Stat';const game=widget.gameId&&widget.gameId!=='season'?data.games.find(item=>item.id===widget.gameId):null;return `<article class="player-stat-widget"><span class="player-stat-widget-number">#${esc(rosterJerseyDisplay(player.number))}</span><div class="player-stat-widget-player"><small>${esc(game?game.opponent:`${data.season} season`)}</small><strong>${esc(player.name)}</strong><span>${esc(statLabel)}</span></div><b class="player-stat-widget-value">${esc(playerWidgetValue(player,widget))}</b></article>`}).filter(Boolean).join('');return cards?`<section class="player-widgets-section"><div class="section-heading"><div><p class="eyebrow">Player spotlight</p><h2>Stats to watch</h2></div></div><div class="player-stat-widget-grid">${cards}</div></section>`:''}
function overview(){const viewer=currentSession?.isViewerOnly===true,crop=homepagePhotoCrop();return heading('St. X basketball','Saint Xavier High School · Louisville, Kentucky',!viewer&&pageTabEnabled('players')?`<a class="button" href="#players">Explore the roster <span>↗</span></a>`:'')+`<section class="hero"><div class="hero-copy"><span class="hero-season">Louisville, Kentucky · Boys Varsity</span><h2>We Are St. X<br><em>Basketball</em></h2><p>${esc(data.site.subtitle||'Your home for Saint Xavier basketball. Every player. Every possession. Every game.')}</p></div><div class="hero-logo"><img src="/assets/basketball-stacked-gold.svg" alt="Saint Xavier High School basketball logo" width="300" height="168"></div><span class="hero-bottom">Varsity season · ${esc(data.season)}</span></section>${data.site.showHeroPhoto !== false ? `<figure class="campus-photo"><img src="${esc(data.site.heroPhoto || defaultHeroPhoto)}" alt="Saint Xavier basketball team" style="object-position:${crop.x}% ${crop.y}%;transform:scale(${crop.scale})"><figcaption>${data.site.heroPhoto ? `Saint Xavier basketball · ${esc(data.season)} season` : `Saint Xavier vs. Ballard · 7th Region final · March 2026 <a href="https://www.courier-journal.com/picture-gallery/sports/preps/kentucky/2026/03/09/khsaa-st-x-vs-ballard-in-boys-basketball-7th-region-final-photos/89063057007/" target="_blank" rel="noopener">Courier Journal photo gallery ↗</a>`}</figcaption></figure>` : ``}<div class="stat-grid">${statCard('Season record',record(),'Recorded final results')}${statCard('Points per game',gameResults().length?(gameResults().reduce((a,g)=>a+g.points,0)/gameResults().length).toFixed(1):'—','Awaiting reported game stats')}${statCard('Listed players',data.players.length,'Verified roster · still developing')}${statCard('Deflections',deflectionTotal(),'Staff tracked · hustle matters')}</div>${playerStatWidgetsMarkup()}${data.site.showSeasonNote !== false && data.site.announcement ? `<div class="notice"><span>ⓘ</span><div><strong>Season note</strong><br>${esc(data.site.announcement)}</div></div>`:''}<div class="grid-2"><section class="panel"><div class="panel-head"><h2>Meet the Tigers</h2>${!viewer&&pageTabEnabled('players')?'<a class="text-link" href="#players">All players ↗</a>':''}</div>${playerRows()}<div class="panel-foot">2026–27 varsity roster. Only confirmed players are listed.</div></section><section class="panel"><div class="panel-head"><h2>Game center</h2><span class="badge gold">${orderedGames().length?'SEASON':'Preseason'}</span></div>${orderedGames().length?`<div class="panel-body">${orderedGames().slice(0,3).map(g=>`<div class="player-row"><div class="player-info"><strong>${esc(g.opponent)}</strong><small>${esc(formatDisplayDate(g.date))} · ${esc(g.location||'Location pending')}</small></div><strong>${g.points==null?'TBD':esc(g.points)+' – '+esc(g.opponentPoints)}</strong></div>`).join('')}</div>`:'<div class="empty"><div class="empty-icon">◷</div><strong>The next chapter is coming.</strong>Confirmed games and final scores<br>will appear here as they are added.</div>'}</section></div>${sources()}`}
function playerStatValues(player,game){return game?(game.playerStats?.[player.id]||{}):seasonPlayerStats(player)}
function playerStatsTable(){
  let isSeason=playerStatsGameId==='season';
  let selectedGame=isSeason?null:data.games.find(game=>game.id===playerStatsGameId);
  if(!isSeason&&!selectedGame){playerStatsGameId='season';isSeason=true;}
  const game=isSeason?null:selectedGame;
  const rows=orderedRoster().filter(player=>player.name.toLowerCase().includes(search.toLowerCase()));
  const stats=game?.playerStats||{};
  const headers=isSeason?['Player','Year','Pos','GP','PTS','PPG','FG','FG%','3PT','3P%','FT','FT%','OREB','DREB','REB','PF','TP','AST','TO','BK','STL']:['Player','Year','Pos','PTS','FG','FG%','3PT','3P%','FT','FT%','OREB','DREB','REB','PF','TP','AST','TO','BK','STL'];
  const body=rows.map(player=>{
    const value=playerStatValues(player,game);
    const cells=isSeason
      ? [n(value.games),n(value.points),avg(value.points,value.games),statPair(value.fgm,value.fga),pct(value.fgm,value.fga),statPair(value.tpm,value.tpa),pct(value.tpm,value.tpa),statPair(value.ftm,value.fta),pct(value.ftm,value.fta),...['offensiveRebounds','defensiveRebounds','rebounds','personalFouls','tp','assists','turnovers','blocks','steals'].map(key=>n(value[key]))]
      : [n(value.points),statPair(value.fgm,value.fga),pct(value.fgm,value.fga),statPair(value.tpm,value.tpa),pct(value.tpm,value.tpa),statPair(value.ftm,value.fta),pct(value.ftm,value.fta),...['offensiveRebounds','defensiveRebounds','rebounds','personalFouls','tp','assists','turnovers','blocks','steals'].map(key=>n(value[key]))];
    return `<tr><td class="player-name"><span class="table-num">${esc(rosterJerseyDisplay(player.number))}</span>${esc(player.name)}</td><td>${esc(player.grade)}</td><td>${esc(player.position)}</td>${cells.map(cell=>`<td>${cell}</td>`).join('')}</tr>`;
  }).join('');
  const hasGameStats=game&&Object.keys(stats).length>0;
  return `<div class="toolbar"><label class="player-game-select">Stats for<select id="player-stats-game"><option value="season" ${isSeason?'selected':''}>Season totals · ${esc(data.season)}</option>${orderedGames().map(item=>`<option value="${esc(item.id)}" ${item.id===game?.id?'selected':''}>${esc(gameLabel(item))}</option>`).join('')}</select></label><input id="search" type="search" placeholder="Search players…" value="${esc(search)}" aria-label="Search players"><span class="muted push">${rows.length} players shown · jersey number order</span></div>${game?`<p class="subtext player-game-context">${esc(gameLabel(game))} · ${esc(game.gameType||'Unspecified')}${hasGameStats?' · Box score entered':' · No box score entered yet'}</p>`:''}<div class="panel"><div class="table-wrap"><table><thead><tr>${headers.map(label=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${body||`<tr><td colspan="${headers.length}">No players match this search.</td></tr>`}</tbody></table></div><div class="table-note">${isSeason?'Season totals exclude scrimmages; PPG is points per game.':'Game totals are shown for the selected box score, including scrimmages.'} — = not yet reported. Shooting columns show made / attempted.</div></div>${game&&!hasGameStats?'<div class="notice">No scanned player box score has been entered for this game yet. Use Admin → Scan stats sheet to add one.</div>':''}<div class="notice">ⓘ &nbsp; The 2026–27 roster is currently partial. Names and published details come from MaxPreps; unreported statistics are left blank.</div>${sources()}`;
}
function exportCSV(){
  const game=playerStatsGameId==='season'?null:data.games.find(item=>item.id===playerStatsGameId);
  const keys=game?boxScoreKeys:statKeys;
  const metadata=['number','name','grade','position','height'];
  const columns=[...metadata,...keys];
  const rows=orderedRoster().map(player=>{const stats=playerStatValues(player,game);return columns.map(key=>metadata.includes(key)?player[key]??'':stats[key]??'')});
  const csv=[columns,...rows].map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  link.download=`stx-${data.season.replace(/[^0-9]/g,'')}-players-${game?game.date+'-'+game.opponent:'season'}.csv`.replace(/[^a-z0-9._-]/gi,'-');
  link.click();URL.revokeObjectURL(link.href);
}
function players(){return heading('Player stats','View the season totals or a single game box score.',playerTab==='deflections'?'':`<button id="export">↓ Export CSV</button>`)+`<div class="tabs"><button class="tab ${playerTab==='stats'?'active':''}" data-ptab="stats">Player statistics</button><button class="tab ${playerTab==='deflections'?'active':''}" data-ptab="deflections">Deflection chart <span class="badge">${deflectionTotal()}</span></button></div>`+(playerTab==='deflections'?deflections():playerStatsTable())}
function statPair(made,attempted){return made==null&&attempted==null?'—':`${n(made)} / ${n(attempted)}`}
function deflections() {
  return `<div class="toolbar">
    <label>Game<select id="def-game"><option value="">All games</option>${gameOptions()}</select></label>
    <label>Player<select id="def-player"><option value="">All players</option>${orderedRoster().map(p => `<option value="${esc(p.id)}">#${esc(rosterJerseyDisplay(p.number))} ${esc(p.name)}</option>`).join('')}</select></label>
    <label>Quarter<select id="def-quarter"><option value="">All quarters</option>${['1','2','3','4','OT'].map(q => `<option>${q}</option>`).join('')}</select></label>
    <label>Print order<select id="def-print-order"><option value="both" ${deflectionPrintOrder==='both'?'selected':''}>Both: jersey and high to low</option><option value="jersey" ${deflectionPrintOrder==='jersey'?'selected':''}>Jersey number</option><option value="high" ${deflectionPrintOrder==='high'?'selected':''}>Highest to lowest</option></select></label>
    <button type="button" class="push" id="print-deflections">Print chart / Save PDF</button>
  </div>
  <div id="def-content">${defContent(data.deflections)}</div>
  <section class="panel season-high-panel">
    <div class="panel-head"><h2>Season-high deflections</h2></div>
    <div class="panel-body"><p>Each player’s best game and average across games with recorded deflections.</p>
      <div class="toolbar"><label>Order by<select id="season-high-order">
        <option value="high">Season high</option><option value="jersey">Jersey number</option><option value="both">Both orders</option>
      </select></label><button type="button" id="print-season-high">Print duplex chart / Save PDF</button><button type="button" id="export-season-high">Download CSV</button></div>
      <p class="subtext">The duplex report puts season-high order on page 1 and jersey-number order on page 2. Print double-sided and flip on the long edge. To remove the date, time, and URL, turn off Headers and footers in your browser’s print settings.</p><div id="season-high-content">${seasonHighTable('high')}</div>
    </div>
  </section>`;
}

function selectedDeflections() {
  const game = document.getElementById('def-game')?.value || document.getElementById('admin-deflection-game')?.value || '';
  const player = document.getElementById('def-player')?.value || '';
  const quarter = document.getElementById('def-quarter')?.value || '';
  const rows = data.deflections.filter(d => (!game || playGameId(d) === game) &&
    (game || !data.games.some(item=>item.id===playGameId(d)) || gameCountsTowardSeasonStats(data.games.find(item=>item.id===playGameId(d)))) &&
    (!player || d.playerId === player) && (!quarter || String(d.quarter) === quarter));
  return {game, player, quarter, rows};
}

function deflectionCountsByGame() {
  const gameIds = new Set(orderedGames().map(game => game.id));
  const playerIds = new Set(data.players.map(player => player.id));
  const counts = new Map();
  function add(gameId, playerId, amount) {
    if (!gameIds.has(gameId) || !playerIds.has(playerId)) return;
    if (!counts.has(gameId)) counts.set(gameId, new Map());
    const players = counts.get(gameId);
    players.set(playerId, (players.get(playerId) ?? 0) + amount);
  }
  for (const entry of gameDeflectionEntries()) add(entry.gameId, entry.playerId, entry.extra);
  for (const play of data.deflections) add(playGameId(play), play.playerId, 1);
  return counts;
}

function seasonHighRows(order) {
  const games = orderedGames().filter(gameCountsTowardSeasonStats);
  const counts = deflectionCountsByGame();
  const totals = orderedRoster().map(player => {
    const recorded = games.filter(game => counts.get(game.id)?.has(player.id));
    const values = recorded.map(game => counts.get(game.id).get(player.id));
    const seasonTotal = values.reduce((sum, count) => sum + count, 0);
    const high = values.length ? Math.max(...values) : null;
    return {
      player, high, recordedGames: values.length, seasonTotal,
      average: values.length ? values.reduce((sum, count) => sum + count, 0) / values.length : null,
      games: recorded.filter(game => counts.get(game.id).get(player.id) === high),
    };
  });
  if (order === 'high') totals.sort((a, b) => (b.high ?? -1) - (a.high ?? -1));
  return totals;
}

function deflectionAverages(gameId) {
  const games = deflectionCountsByGame();
  const sum = values => [...values].reduce((total, value) => total + value, 0);
  const seasonGames=new Map([...games].filter(([id])=>gameCountsTowardSeasonStats(data.games.find(game=>game.id===id))));
  const seasonTotal = sum([...seasonGames.values()].map(players => sum(players.values())));
  const selected = games.get(gameId);
  const seasonAverage = seasonGames.size ? (seasonTotal / seasonGames.size).toFixed(1) : '—';
  const gameAverage = selected?.size ? (sum(selected.values()) / selected.size).toFixed(1) : '—';
  return `<section class="panel deflection-averages"><div class="panel-head"><h2>Team deflection averages</h2></div>
    <div class="table-wrap"><table><thead><tr><th>Season avg</th><th>Game avg</th></tr></thead><tbody><tr>
      <td><strong>${seasonAverage}</strong><span>Team season average per recorded game · ${games.size} recorded games</span></td>
      <td><strong>${gameAverage}</strong><span>${gameId ? 'Selected-game deflections per player with a recorded value · ' + (selected?.size ?? 0) + ' players' : 'Choose a game to see its separate average'}</span></td>
    </tr></tbody></table></div>
    <p class="subtext">These are separate measures: season average uses all recorded games; game average uses the selected game. Entered zeros count and blanks are excluded.</p>
  </section>`;
}

function seasonHighTable(order) {
  if (order === 'both') {
    return `<section class="season-high-order"><h3>Season-high ranking</h3>${seasonHighTable('high')}</section>
      <section class="season-high-order"><h3>Jersey number order</h3>${seasonHighTable('jersey')}</section>`;
  }
  const totals = seasonHighRows(order);
  return `<div class="table-wrap"><table><thead><tr><th>Jersey</th><th>Player</th><th>Season total</th><th>Player avg</th><th>Season high</th><th>Game at season high</th></tr></thead>
    <tbody>${totals.map(({player, high, games, recordedGames, average, seasonTotal}) => `<tr><td>${esc(rosterJerseyDisplay(player.number))}</td><td>${esc(player.name)}</td>
      <td>${seasonTotal}</td><td>${average?.toFixed(1) ?? '—'}</td><td>${high ?? '—'}</td><td>${games.map(game => esc(gameLabel(game))).join('<br>') || '—'}</td></tr>`).join('')}</tbody>
  </table></div>`;
}

function exportSeasonHighs(order) {
  const columns = ['Jersey', 'Player', 'Season total', 'Player avg', 'Season high', 'Game at season high'];
  const orderRows = sort => seasonHighRows(sort)
    .map(({player, high, games, recordedGames, average, seasonTotal}) => [player.number, player.name, seasonTotal, average?.toFixed(1) ?? '', high ?? '', games.map(gameLabel).join(' / ')]);
  const rows = order === 'both'
    ? [['Order', ...columns], ...orderRows('high').map(row => ['Season-high ranking', ...row]),
      ...orderRows('jersey').map(row => ['Jersey number order', ...row])]
    : [columns, ...orderRows(order)];
  const csv = rows.map(row => row.map(value => {
    const raw = String(value ?? '');
    const safe = /^[=+@\-]|^[\t\r\n]/.test(raw.trimStart()) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
  link.download = 'stx-deflection-season-highs-' + order + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function printDeflectionReport(title, context, content) {
  const report = document.createElement('section');
  report.className = 'deflection-print';
  report.innerHTML = `<header><img class="report-logo" src="/assets/basketball-full-color.svg" alt="Saint Xavier High School basketball" width="230" height="40"><div>Louisville, Kentucky</div>
    <h1>${esc(title)}</h1><p>${esc(data.season)} · ${esc(context)}</p></header>${content}`;
  document.querySelector('.deflection-print')?.remove();
  document.body.append(report);
  window.addEventListener('afterprint', () => report.remove(), {once: true});
  const logo = report.querySelector('.report-logo');
  if (logo?.decode) logo.decode().catch(() => {}).then(() => window.print());
  else window.print();
}

function deflectionPrintSheet(playerId, quarter, gameId, order='jersey') {
  const season = seasonHighRows('jersey');
  const byPlayer = new Map(season.map(row => [row.player.id, row]));
  const games = deflectionCountsByGame();
  const game = gameId ? data.games.find(item => item.id === gameId) : null;
  const players = orderedRoster().filter(player => !playerId || player.id === playerId);
  const jerseyValue=player=>Number.isFinite(Number(player.number))?Number(player.number):Number.MAX_SAFE_INTEGER;
  if(order==='high')players.sort((a,b)=>playerDeflectionCount(b.id,gameId,quarter)-playerDeflectionCount(a.id,gameId,quarter)||jerseyValue(a)-jerseyValue(b));
  const rows = players.map(player => {
    const entry = byPlayer.get(player.id);
    const gameTotal = gameId ? playerDeflectionCount(player.id, gameId, quarter) : '—';
    return `<tr><td>${esc(rosterJerseyDisplay(player.number))}</td><td>${esc(player.name)}</td><td>${gameTotal}</td><td>${entry?.average?.toFixed(1) ?? '—'}</td><td>${entry?.seasonTotal ?? 0}</td></tr>`;
  }).join('');
  const seasonGames = new Map([...games].filter(([id]) => gameCountsTowardSeasonStats(data.games.find(item => item.id === id))));
  const teamTotal = [...seasonGames.values()].reduce((sum, counts) => sum + [...counts.values()].reduce((total, value) => total + value, 0), 0);
  const teamAverage = seasonGames.size ? (teamTotal / seasonGames.size).toFixed(1) : '—';
  return `<section class="deflection-print-sheet"><p class="deflection-print-selection">${order==='high'?'Highest to lowest':'Jersey number order'} · ${game ? `Selected game: ${esc(gameLabel(game))}` : 'Selected game: —'}${quarter ? ` · ${quarter === 'OT' ? 'Overtime' : `Quarter ${esc(quarter)}`}` : ''}</p><table><thead><tr><th>Jersey</th><th>Player</th><th>${game ? esc(game.opponent) : 'Team'}</th><th>Player Avg</th><th>Season Total</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No players found.</td></tr>'}</tbody></table><div class="deflection-print-team-footer">Team Avg: ${teamAverage} = DPG</div></section>`;
}

function duplexSeasonHighPages() {
  return `<section class="duplex-season-page"><p class="duplex-side-label">Front · Season-high ranking</p>${seasonHighTable('high')}</section>
    <section class="duplex-season-page"><p class="duplex-side-label">Back · Jersey number order</p>${seasonHighTable('jersey')}</section>`;
}

function printDeflections() {
  const {game, player, quarter, rows} = selectedDeflections();
  const fixture = data.games.find(item => item.id === game);
  const context = [fixture ? gameLabel(fixture) : 'All games', player ? playerName(player) : 'All players',
    quarter === 'OT' ? 'Overtime' : quarter ? 'Quarter ' + quarter : 'All quarters'].join(' · ');
  const order=document.getElementById('def-print-order')?.value||deflectionPrintOrder;
  deflectionPrintOrder=order;
  const orders=order==='both'?['jersey','high']:[order];
  printDeflectionReport('Basketball deflection report', context, orders.map(value=>deflectionPrintSheet(player,quarter,game,value)).join(''));
}

function playerDeflectionCount(playerId,gameId='',quarter=''){
  const includeGame=id=>{if(gameId)return id===gameId;const game=data.games.find(item=>item.id===id);return !game||gameCountsTowardSeasonStats(game)};
  return data.deflections.filter(play=>play.playerId===playerId&&includeGame(playGameId(play))&&(!quarter||String(play.quarter)===quarter)).length+(quarter?0:gameDeflectionEntries().filter(entry=>entry.playerId===playerId&&includeGame(entry.gameId)).reduce((sum,entry)=>sum+entry.extra,0));
}
function defContent(rows, playerId = '', quarter = '', gameId = '') {
  const playerTotals = orderedRoster().map(p => ({p,count:playerDeflectionCount(p.id,gameId,quarter)}));
  const totals = playerId ? playerTotals.filter(entry => entry.p.id === playerId) : playerTotals;
  const totalCount = totals.reduce((sum, entry) => sum + entry.count, 0);
  const extraCount = totalCount - rows.length;
  const max = Math.max(1, ...playerTotals.map(entry => entry.count));
  return `${playerId?playerDeflectionsByGameChart(playerId):''}<div class="grid-2"><section class="panel"><div class="panel-head"><h2>Deflection chart</h2><span class="badge">${totalCount} deflections</span></div><div class="panel-body">${court(rows)}<div class="court-legend"><span><i></i> Logged deflection</span><span>Full court · staff tagged locations</span></div>${extraCount > 0 ? `<p class="subtext">${extraCount} deflections entered as game totals have no court location or quarter.</p>` : ''}${rows.length?'':'<p class="subtext">No individual plays for this selection.</p>'}</div></section><section class="panel"><div class="panel-head"><h2>Player totals</h2></div><div class="panel-body">${playerTotals.map(({p,count})=>`<div class="bar-row"><div class="bar-label"><button type="button" class="deflection-player-pick" data-deflection-pick="${esc(p.id)}" aria-pressed="${playerId===p.id}">${esc(p.name)}</button><strong>${count}</strong></div><div class="bar-track"><div class="bar-fill" style="width:${100*count/max}%"></div></div></div>`).join('')}<p class="subtext">Select a player name to view their game-by-game line graph. Deflections track disruptions: tipped passes, loose balls, and blocked passing lanes.</p></div></section></div><div class="panel"><div class="panel-head"><h2>Deflection log</h2></div><div class="table-wrap"><table><thead><tr><th>Player</th><th>Date</th><th>Opponent</th><th>Quarter</th><th>Type</th></tr></thead><tbody>${rows.map(d=>`<tr><td>${esc(playerName(d.playerId))}</td><td>${esc(formatDisplayDate(d.date))}</td><td>${esc(d.opponent)}</td><td>${esc(d.quarter)}</td><td>${esc(d.type)}</td></tr>`).join('')||'<tr><td colspan="5">No recorded deflections for this selection.</td></tr>'}</tbody></table></div></div>` + deflectionAverages(gameId)}
function buildOpponentAbbreviationMap(names){
  const normalize=name=>String(name||'Opponent').replace(/\([^)]*\)/g,' ').replace(/\s+/g,' ').trim()||'Opponent';
  const opponents=[...new Map(names.map(name=>[normalize(name).toLowerCase(),normalize(name)])).entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  const used=new Set(),result=new Map();
  for(const [key,name] of opponents){
    const schoolSuffix=/(?:\bhigh\s+school|\bhs)\.?$/i.test(name);
    const base=schoolSuffix?name.replace(/\bhigh\s+school\.?$|\bhs\.?$/i,''):name;
    const words=base.split(/[^a-z0-9]+/i).filter(Boolean).filter(word=>!['the','of','at','and'].includes(word.toLowerCase()));
    if(!words.length)words.push('Opponent');
    const lengths=words.map(word=>words.length===1?(schoolSuffix?1:Math.min(5,word.length)):1);
    const suffix=schoolSuffix?'HS':'';
    let label='';
    while(true){
      label=words.map((word,index)=>word.slice(0,lengths[index])).join('').toUpperCase()+suffix;
      if(!used.has(label))break;
      const expandable=lengths.findIndex((length,index)=>length<words[index].length);
      if(expandable<0){
        label=words.join('').toUpperCase()+suffix;
        let counter=2;
        while(used.has(label))label=`${words.join('').toUpperCase()}${counter++}${suffix}`;
        break;
      }
      lengths[expandable]+=1;
    }
    used.add(label);result.set(key,label);
  }
  return result;
}
function playerDeflectionsByGameChart(playerId){
  const player=data.players.find(item=>item.id===playerId);if(!player)return '';
  const counts=deflectionCountsByGame();
  const games=orderedGames().filter(game=>Number.isFinite(game.points)||counts.has(game.id));
  const values=games.map(game=>({game,count:counts.get(game.id)?.get(playerId)||0}));
  const opponentLabels=buildOpponentAbbreviationMap(values.map(({game})=>game.opponent));
  const total=values.reduce((sum,item)=>sum+item.count,0),average=values.length?(total/values.length).toFixed(1):'—';
  const height=270,width=Math.max(320,Math.min(760,92+Math.max(0,values.length-1)*28)),left=46,right=width-14,top=22,bottom=204,plotHeight=bottom-top,max=Math.max(1,...values.map(item=>item.count)),step=Math.max(1,Math.ceil(max/4)),axisMax=Math.ceil(max/step)*step,ticks=[];
  for(let value=0;value<=axisMax;value+=step)ticks.push(value);
  const points=values.map(({count},index)=>({x:values.length===1?(left+right)/2:left+index*(right-left)/(values.length-1),y:bottom-count/axisMax*plotHeight,count}));
  const grid=ticks.map(value=>{const y=bottom-value/axisMax*plotHeight;return `<g><line class="deflection-gridline" x1="${left}" x2="${right}" y1="${y}" y2="${y}"/><text x="${left-10}" y="${y+4}" text-anchor="end" class="deflection-axis-label">${value}</text></g>`}).join('');
  const path=points.map(point=>`${point.x},${point.y}`).join(' '),area=points.length?`${left},${bottom} ${path} ${right},${bottom}`:'';
  const marks=points.map((point,index)=>{const game=values[index].game,key=String(game.opponent||'Opponent').replace(/\([^)]*\)/g,' ').replace(/\s+/g,' ').trim().toLowerCase(),label=opponentLabels.get(key)||'OPP';return `<g class="deflection-trend-mark"><title>${esc(formatDisplayDate(game.date))} · ${esc(game.opponent)}: ${point.count} deflections · ${esc(label)}</title><circle class="deflection-trend-point" cx="${point.x}" cy="${point.y}" r="4"/><text x="${point.x}" y="${bottom+21}" text-anchor="middle" class="deflection-game-label">${esc(label)}</text>${values.length<=14?`<text x="${point.x}" y="${Math.max(top-4,point.y-11)}" text-anchor="middle" class="deflection-value-label">${point.count}</text>`:''}</g>`}).join('');
  return `<section class="panel player-deflection-trend" id="player-deflection-trend"><div class="panel-head"><div><h2>${esc(player.name)} · Deflections by game</h2><p class="subtext">Season total ${total} · Average ${average} per recorded game</p></div><span class="badge">${values.length} games</span></div><div class="panel-body"><div class="deflection-chart-heading"><span>Deflections</span><span>Opponent · abbreviated · Full names below</span></div>${values.length?`<div class="deflection-game-chart-scroll"><svg class="deflection-game-chart" width="${width}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(player.name)} deflections by opponent"><defs><linearGradient id="deflection-chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#3d8f66" stop-opacity=".2"/><stop offset="100%" stop-color="#3d8f66" stop-opacity="0"/></linearGradient></defs>${grid}<polygon points="${area}" fill="url(#deflection-chart-fill)"/><line class="deflection-axis" x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}"/><polyline class="deflection-trend-line" points="${path}" fill="none"/>${marks}<text x="${(left+right)/2}" y="${height-10}" text-anchor="middle" class="deflection-axis-label">Opponent</text></svg></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Opponent</th><th>Deflections</th></tr></thead><tbody>${values.map(({game,count})=>`<tr><td>${esc(formatDisplayDate(game.date))}</td><td>${esc(game.opponent)}</td><td>${count}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No completed games or recorded deflection totals for this player yet.</div>'}</div></section>`;
}
function team(){const g=gameResults();return heading('Team stats','Varsity results and team totals. Scrimmages are excluded from season totals.')+`<div class="stat-grid">${statCard('Season record',record(),g.length+' completed games')}${statCard('Points scored',g.length?n(g.reduce((s,x)=>s+x.points,0)):'—','From recorded final scores')}${statCard('Points allowed',g.length?n(g.reduce((s,x)=>s+x.opponentPoints,0)):'—','From recorded final scores')}${statCard('Scoring margin',g.length?((g.reduce((s,x)=>s+x.points-x.opponentPoints,0))/g.length).toFixed(1):'—','Average per completed game')}</div><div class="grid-2"><section class="panel"><div class="panel-head"><h2>Shooting breakdown</h2></div><div class="panel-body">${[['Field goals','fgm','fga'],['Three pointers','tpm','tpa'],['Free throws','ftm','fta']].map(([label,m,a])=>`<div class="bar-row"><div class="bar-label"><span>${label}</span><strong>${pct(total(m),total(a))}</strong></div><div class="bar-track"><div class="bar-fill" style="width:${total(a)?Math.min(100,total(m)/total(a)*100):0}%"></div></div><p class="subtext">${n(total(m))} made / ${n(total(a))} attempted</p></div>`).join('')}<p class="subtext">Aggregated from entered player totals. Missing player totals may make team totals incomplete.</p></div></section><section class="panel"><div class="panel-head"><h2>Other team totals</h2></div><div class="panel-body">${[['Rebounds','rebounds'],['Offensive rebounds','offensiveRebounds'],['Defensive rebounds','defensiveRebounds'],['Assists','assists'],['Steals','steals'],['Blocks','blocks'],['Personal fouls','personalFouls'],['Turnovers','turnovers'],['TP','tp']].map(([label,k])=>`<div class="bar-label" style="padding:13px 0;border-bottom:1px solid var(--line)"><span>${label}</span><strong>${n(total(k))}</strong></div>`).join('')}</div></section></div>`+teamSchedule()+sources()}

function teamScheduleRows() {
  const normalGames = orderedGames().filter(game => !game.tournamentId);
  const games = normalGames.filter(game => {
    if (teamGameFilter === 'regular') return !game.gameType?.trim() || game.gameType === 'Unspecified' || game.gameType === 'Regular season game';
    return !teamGameFilter || game.gameType === teamGameFilter;
  });
  const tournaments = tournamentParents().filter(parent => !teamGameFilter || teamGameFilter === 'Regular season tournament');
  const row = game => { const team=opponentTeamForGame(game); return `<tr><td>${esc(formatDisplayDate(game.date))}</td><td><details class="team-schedule-menu"><summary class="team-schedule-link">${esc(game.opponent)}</summary><div class="team-schedule-menu-options"><a href="#team/${encodeURIComponent(team?.id||'')}?section=schedule">Schedule</a><a href="#team/${encodeURIComponent(team?.id||'')}?section=roster">Roster</a></div></details></td><td>${esc(game.time || 'TBD')}</td><td>${esc(game.location || '—')}</td><td>${esc(game.venue || 'TBD')}</td><td>${esc(game.gameType || 'Unspecified')}</td><td>${n(game.points)}</td><td>${n(game.opponentPoints)}</td><td>${game.points == null || game.opponentPoints == null ? 'Upcoming' : game.points > game.opponentPoints ? 'W' : game.points < game.opponentPoints ? 'L' : 'T'}</td></tr>`; };
  const groups = tournaments.map(parent => {
    const children = tournamentGames(parent.id);
    return `<details class="tournament-dropdown"><summary><strong>${esc(parent.opponent)}</strong><span>Games will appear later</span></summary>${children.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Opponent</th><th>Time (ET)</th><th>Site</th><th>Venue</th><th>Game type</th><th>St. X</th><th>Opponent</th><th>Result</th></tr></thead><tbody>${children.map(row).join('')}</tbody></table></div>` : '<p class="panel-foot">Games will appear later</p>'}</details>`;
  }).join('');
  return `<p class="panel-foot" role="status">${games.length} ${games.length === 1 ? 'game' : 'games'} shown</p>${groups}<div class="table-wrap"><table><thead><tr><th>Date</th><th>Opponent</th><th>Time (ET)</th><th>Site</th><th>Venue</th><th>Game type</th><th>St. X</th><th>Opponent</th><th>Result</th></tr></thead><tbody>${games.map(row).join('') || (!groups ? '<tr><td colspan="9">No games match this filter.</td></tr>' : '')}</tbody></table></div>`;
}

function teamSchedule() {
  const filters = [
    ['', 'All games'],
    ['regular', 'Regular season / Unspecified'],
    ['Scrimmage', 'Scrimmages'],
    ['Regular season tournament', 'Regular season tournaments'],
    ['Postseason', 'Postseason'],
  ];
  return `<section class="panel">
    <div class="panel-head"><div><h2>${esc(data.season)} varsity schedule</h2><p class="panel-foot">Open a scheduled opponent to view its roster and full schedule.</p></div>${canAdminTab('opponent')?`<div class="opponent-bulk-refresh"><button class="button" id="refresh-opponent-team-data">${opponentBulkRefreshing?'Scanning opponents…':'Refresh all opponent rosters & schedules'}</button><small id="opponent-refresh-all-status" aria-live="polite">${opponentBulkRefreshing?'Scanning scheduled schools…':''}</small></div>`:''}</div>
    <div class="panel-body"><label>Game type<select id="team-game-filter" aria-controls="team-schedule-results">
      ${filters.map(([value, label]) => `<option value="${value}" ${teamGameFilter === value ? 'selected' : ''}>${label}</option>`).join('')}
    </select></label></div>
    <div id="team-schedule-results">${teamScheduleRows()}</div>
  </section>`;
}

function spotlightYear(player) {
  return player.graduationYear ?? player.spotlightYear ?? Infinity;
}

function spotlightClassLabel(player) {
  if (player.graduationLabel) return player.graduationLabel;
  if (player.graduationYear) return `Class of ${player.graduationYear}${player.graduationExpected ? ' (expected)' : ''}`;
  return player.spotlightYear ? `${player.spotlightYear} team · Class year unverified` : 'Class year unverified';
}

function history() {
  const eras = data.historyEras || [];
  const finals = data.championshipGames || [];
  const spotlights = [...(data.playerSpotlights || [])].sort((a, b) =>
    (spotlightYear(a) - spotlightYear(b)) || a.name.localeCompare(b.name));
  return heading('Our history', 'A timeline of St. X basketball in Louisville.') + `
    <section class="history-intro">
      <p class="eyebrow" style="color:var(--gold)">Saint Xavier High School</p>
      <h2>Basketball at St. X since 1911</h2>
      <p>Four Kentucky state championships, three National Catholic championships, and a return to the state final in 2026.</p>
    </section>
    <div class="program-cards">${eras.map(era => `<article class="panel program-card" data-history-fact>
      <p class="eyebrow">${esc(era.period)}</p><h2>${esc(era.title)}</h2>
      <p>${esc(era.body)}</p><a class="text-link" href="${url(era.source)}" target="_blank" rel="noopener">Read the source ↗</a>
    </article>`).join('')}</div>
    ${finals.length ? `<h2 class="section-title">Kentucky championship games</h2>
      <div class="program-cards history-finals">${finals.map(final => `<article class="panel program-card" data-history-fact>
        <p class="eyebrow">${esc(final.year)} state final</p>
        <h3>${esc(final.score)} vs. ${esc(final.opponent)}</h3>
        <p>${esc(final.detail)}</p>
        <a class="text-link" href="${url(final.source)}" target="_blank" rel="noopener">KHSAA record ↗</a>
      </article>`).join('')}</div>` : ''}
    ${spotlights.length ? `<section aria-labelledby="spotlights-heading">
      <h2 id="spotlights-heading" class="section-title">Player spotlights</h2>
      <div class="toolbar"><label>Choose a player<select id="spotlight-picker" aria-controls="spotlight-cards">
        <option value="">All players</option>
        ${spotlights.some(player => player.allAmerica?.length) ? '<option value="all-americans">All-Americans</option>' : ''}
        ${spotlights.map((player, index) => `<option value="${index}">${esc(spotlightClassLabel(player))} · ${esc(player.name)}</option>`).join('')}
      </select></label></div>
      <div id="spotlight-cards" class="program-cards player-spotlights">${spotlights.map((player, index) => `<article class="panel program-card" data-history-fact data-spotlight="${index}" ${player.allAmerica?.length ? 'data-all-american' : ''}>
        <p class="eyebrow">${player.graduationSource
          ? `<a class="text-link" href="${url(player.graduationSource)}" target="_blank" rel="noopener">${esc(spotlightClassLabel(player))}</a>`
          : esc(spotlightClassLabel(player))}</p>
        <h3>${esc(player.name)}</h3><p>${esc(player.headline)}</p>
        ${player.allAmerica?.length ? `<section class="spotlight-honors">
          <h4>All-America honors</h4>
          <ul>${player.allAmerica.map(award => `<li><span class="eyebrow">${esc(award.level)}</span>
            <a class="text-link" href="${url(award.source)}" target="_blank" rel="noopener">${esc(award.honor)} ↗</a>
          </li>`).join('')}</ul>
        </section>` : ''}
        <ul>${player.facts.map(fact => `<li>${esc(fact.text)}
          <a class="text-link" href="${url(fact.source)}" target="_blank" rel="noopener">${esc(fact.label)} ↗</a>
        </li>`).join('')}</ul>
        ${player.podcast ? `<div class="spotlight-podcast">
          <h4>${esc(player.podcast.title)}</h4><p>${esc(player.podcast.description)}</p>
          <div class="spotlight-links">${player.podcast.links.map(link => `<a class="text-link" href="${url(link.url)}" target="_blank" rel="noopener">${esc(link.label)} ↗</a>`).join('')}</div>
        </div>` : ''}
      </article>`).join('')}</div>
      </section>` : ''}
    <h2 class="section-title">Program timeline</h2>
    <div class="timeline">${data.history.map(h => `<article class="timeline-item" data-history-fact>
      <div class="timeline-year">${esc(h.year)}</div><h3>${esc(h.title)}</h3>
      <p>${esc(h.body)}</p>${h.source ? `<a href="${url(h.source)}" target="_blank" rel="noopener" class="text-link">Read the source ↗</a>` : ''}
    </article>`).join('')}</div>`;
}

function staff() {
  return heading('Staff and support staff', 'Coaches and the people who support St. X basketball.') +
    (data.staff || []).map(group => `<section class="staff-group">
      <h2 class="section-title">${esc(group.title)}</h2>
      ${group.note ? `<p class="subtext">${esc(group.note)}</p>` : ''}
      <div class="program-cards staff-cards">${group.members.map(member => `<article class="panel program-card staff-profile">
        <div class="staff-profile-copy"><h3>${esc(member.name)}</h3><p class="eyebrow">${esc(member.role)}</p>
        ${member.detail ? `<p>${esc(member.detail)}</p>` : ''}</div>
        ${member.photo ? `<img class="staff-profile-photo" src="${esc(member.photo)}" alt="${esc(member.name)}" loading="lazy">` : `<div class="staff-profile-photo staff-profile-photo-empty" aria-hidden="true">${esc(String(member.name||'').split(/\s+/).map(part=>part[0]||'').join('').slice(0,2).toUpperCase())}</div>`}
      </article>`).join('')}</div>
    </section>`).join('');
}
function input(name,label,value='',type='text'){return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${type==='number'?'min="0" step="any"':''}></label>`}
function permissionInputs(selected={}){return `<fieldset class="account-permission-set"><legend>Permissions</legend><p class="subtext">For stat corrections, enable “Enter and edit game stats.” For opponent team color changes, enable “Edit team colors.”</p><div class="account-permission-grid">${accountPermissionFields.map(([key,label])=>`<label><input type="checkbox" name="perm:${key}" ${selected[key]?'checked':''}><span>${label}</span></label>`).join('')}</div></fieldset>`}
const coachDefaultPermissions=['editRoster','editGames','editStats','editDeflections'];
function accountForm(account=null){return `<form id="managed-account-form"><input type="hidden" name="id" value="${esc(account?.id||'')}">${account?`<label>Username<input value="${esc(account.username)}" disabled></label>`:`<div class="form-grid">${input('username','Username','','text')}${input('name','Name')}${input('email','Email address','','email')}</div>`}${account?`<div class="form-grid">${input('name','Name',account.name)}${input('email','Email address',account.email,'email')}</div><label class="account-active-toggle"><input type="checkbox" name="active" ${account.active?'checked':''}> Account can sign in</label>`:''}<label class="account-coach-toggle"><input type="checkbox" name="isCoach" ${account?.isCoach?'checked':''}><span><strong>Coach account</strong><small>Show Coaches above Admin access and enable the coaching workspace.</small></span></label><label class="account-coach-toggle"><input type="checkbox" name="isManager" ${account?.isManager?'checked':''}><span><strong>Manager account</strong><small>Show Managers above Admin access and open the court wet-mop tracking workspace.</small></span></label>${permissionInputs(account?.permissions||{})}<button class="primary">${account?'Save account permissions':'Create account and generate password'}</button>${account?'<button type="button" class="small" id="cancel-account-edit">Cancel</button>':''}</form>`}
function managedAccountsPage(){
 if(!currentSession?.isPrimaryAdmin)return `<section class="panel"><div class="panel-body"><h2>Account directory</h2><p>This page is available only to BKBadmin.</p></div></section>`;
 const credential=oneTimeCredentials?`<section class="account-credentials" aria-live="polite"><div><p class="eyebrow">${oneTimeCredentials.isViewerOnly?'General viewer login':'Account login created'}</p><h3>${oneTimeCredentials.isViewerOnly?'Save or share this viewer password':'Save or share this password'}</h3><p>${oneTimeCredentials.isViewerOnly?'This shared read-only login can open Overview and Our history.':'The password stays active until an admin issues a reset.'}</p></div><dl><div><dt>Username</dt><dd>${esc(oneTimeCredentials.username)}</dd></div><div><dt>Password</dt><dd><code>${esc(oneTimeCredentials.password)}</code></dd></div></dl><div class="account-credential-actions"><button type="button" class="primary" id="email-account-credentials">Email login details</button><button type="button" class="small" id="copy-account-credentials">Copy invitation</button><button type="button" class="small" id="dismiss-account-credentials">Close</button></div><p class="subtext">Email opens your default mail app with the username and password filled in. Review it before sending.</p></section>`:'';
 const rows=managedAccounts.map(account=>account.isCoachViewer?`<article class="account-row"><div class="account-row-main"><strong>${esc(account.name)} · Coaches Panel viewer</strong><span>${esc(account.username)}</span><small>${account.active?'Active':'Disabled'} · Coaches Panel access · Read-only account</small></div></article>`:account.isViewerOnly?`<article class="account-row"><div class="account-row-main"><strong>${esc(account.name)}</strong><span>${esc(account.username)} · ${esc(account.email||'')}</span><small>${account.active?'Active':'Disabled'} · Overview and Our history only · Read-only shared login</small></div><div class="account-row-actions"><button type="button" class="small" data-reset-account="${esc(account.id)}">Issue password reset</button></div></article>`:`<article class="account-row"><div class="account-row-main"><strong>${esc(account.name)}${account.isCoach?' · Coach':''}${account.isManager?' · Manager':''}</strong><span>${esc(account.username)} · ${esc(account.email)}</span><small>${account.active?'Active':'Disabled'} · ${accountPermissionFields.filter(([key])=>account.permissions?.[key]).map(([,label])=>label).join(', ')||'Site viewer only'}</small></div><div class="account-row-actions"><button type="button" class="small" data-edit-account="${esc(account.id)}">Permissions</button><button type="button" class="small" data-reset-account="${esc(account.id)}">Issue password reset</button><button type="button" class="small danger" data-delete-account="${esc(account.id)}">Delete</button></div></article>`).join('');
 const editing=managedAccounts.find(account=>account.id===editingAccountId);
 return `<section class="account-directory"><div class="account-directory-head"><div><p class="eyebrow">Restricted · BKBadmin account only</p><h2>User accounts</h2><p>Create website logins and decide exactly which admin tools each person can use.</p></div><span class="badge">Private directory</span></div>${credential}<div class="account-directory-grid"><section class="panel"><div class="panel-head"><h3>${editing?'Edit account permissions':'Create a user account'}</h3></div><div class="panel-body">${accountForm(editing)}</div></section><section class="panel"><div class="panel-head"><h3>Managed accounts</h3><button type="button" class="small" id="refresh-accounts">Refresh</button></div><div class="panel-body">${accountsError?`<p class="error">${esc(accountsError)}</p>`:''}${rows||'<div class="empty">No managed accounts yet.</div>'}</div></section></div><p class="account-security-note">Passwords are generated on the server and stored only as salted hashes. A generated password is shown once and stays active until reset. Account changes are enforced by the server as well as the admin screen.</p></section>`
}
function renderPasswordChange(){
 app.innerHTML=`<section class="site-gate password-change-gate"><div class="gate-brand-panel"><div class="gate-brand-mark"><img src="/assets/basketball-stacked-gold.svg" alt="Saint Xavier High School basketball" width="250" height="140"></div><p class="gate-kicker">First sign-in · ${esc(currentSession?.username||'St. X account')}</p><h1>Welcome to<br><em>St. X.</em></h1><p class="gate-brand-copy">Create your private password to continue.</p></div><div class="gate-form-panel"><div class="gate-form-content"><p class="eyebrow">Secure your account</p><h2>Change your temporary password</h2><p class="gate-form-copy">Your BKBadmin-issued password works once, then you choose your own.</p><form id="first-password-form"><label>Temporary password<input name="currentPassword" type="password" required autocomplete="current-password"></label><label>New password<input name="newPassword" type="password" required minlength="12" autocomplete="new-password"><small>At least 12 characters, including one capital letter, one special character, and two numbers.</small></label><label>Confirm new password<input name="confirmPassword" type="password" required minlength="12" autocomplete="new-password"></label><div id="password-change-error" class="error" role="alert"></div><button class="primary gate-submit">Save password and continue →</button></form></div></div></section>`;
 titleCaseHeadings(app);
 document.getElementById('first-password-form')?.addEventListener('submit',async event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget));const password=fields.newPassword;const policyError=password.length<12?'Choose a password with at least 12 characters.':!/[A-Z]/.test(password)?'Add at least one capital letter.':!/[^A-Za-z0-9]/.test(password)?'Add at least one special character.':(password.match(/[0-9]/g)||[]).length<2?'Add at least two numbers.':'';if(policyError)return document.getElementById('password-change-error').textContent=policyError;if(fields.newPassword!==fields.confirmPassword)return document.getElementById('password-change-error').textContent='The new passwords do not match.';try{await api('/api/account/password','POST',{currentPassword:fields.currentPassword,newPassword:fields.newPassword});currentSession=(await api('/api/session')).user;render()}catch(error){document.getElementById('password-change-error').textContent=error.message}});
}
function admin(){
  if(!adminAuthenticated)return heading('Admin sign in','Sign in to the separate admin portal after entering the website.')+`<section class="site-gate admin-gate"><div class="gate-brand-panel"><div class="gate-brand-mark"><img src="/assets/basketball-stacked-gold.svg" alt="Saint Xavier High School basketball" width="270" height="150"></div><p class="gate-kicker">Louisville, Kentucky · Boys basketball</p><h1>We Are<br><em>St. X.</em></h1><p class="gate-brand-copy">A brotherhood connected.<br>All day, every day.</p><div class="gate-season">2026–27 season <span>Varsity</span></div><span class="gate-watermark" aria-hidden="true">X</span></div><div class="gate-form-panel"><div class="gate-form-content"><span class="gate-lock-icon" aria-hidden="true">✳</span><p class="eyebrow">Second sign-in · Admin portal</p><h2>Welcome back.</h2><p class="gate-form-copy">Sign in again to manage the team, stats, and site settings.</p><form id="login-form"><label>Username<input name="username" type="text" required autocomplete="username" autocapitalize="none" placeholder="Enter your username"></label><label>Password<input name="password" type="password" required autocomplete="current-password" placeholder="Enter your password"></label><div id="login-error" class="error" role="alert"></div><button class="primary gate-submit">Open admin portal <span aria-hidden="true">→</span></button></form><p class="gate-help">Admin portal · Authorized access only</p></div><div class="gate-form-footer">SAINT XAVIER HIGH SCHOOL <span>·</span> LOUISVILLE, KY</div></div></section>`;
  const groups=[['Program setup',[['program','Program setup'],['players','Public St. X roster'],['games','Schedule & results'],['staff','Staff']]],['Stats tools',[['teams','Team catalog'],['refresh','Refresh sources'],['deflections','Deflections']]],['Website',[['homepage','Homepage photo'],['player-widgets','Player stat widgets'],['tabs','Page tabs'],['content','Site content'],['advanced','Complete editor']]],['Access',[['users','User accounts']]]];
  const visibleGroups=groups.map(([title,items])=>[title,items.filter(([key])=>key==='users'?currentSession?.isPrimaryAdmin:canAdminTab(key))]).filter(([,items])=>items.length);
  const nav=visibleGroups.map(([title,items])=>`<div class="admin-nav-group"><span>${title}</span>${items.map(([key,label])=>`<button class="admin-nav-item ${adminTab===key?'active':''}" data-atab="${key}">${label}</button>`).join('')}</div>`).join('');
  const staffCount=(data.staff||[]).reduce((total,group)=>total+group.members.length,0);
  return `<section class="admin-console-head"><div><p class="eyebrow">Saint Xavier basketball · Staff workspace</p><h1>Admin portal</h1><p>Manage the roster, game operations, and public site.</p></div><button id="logout" class="admin-exit">Sign out ↗</button></section><div class="admin-summary-cards">${statCard('Players',data.players.length,'Roster records')}${statCard('Games',orderedGames().length,'Season schedule')}${statCard('Deflections',deflectionTotal(),'Staff tracked')}${statCard('Staff',staffCount,'Coaches and support')}</div><div class="admin-console-layout"><nav class="admin-console-nav">${nav}</nav><section class="admin-workspace">${adminContent()}</section></div>`;
}
function programSetupHome(){
  const visibleOpponentTeams=opponentTeams().filter(team=>!team.practiceOnly),opponentCount=visibleOpponentTeams.reduce((sum,team)=>sum+(team.players?.length||0),0);
  return `<div class="program-home-head"><div><p class="eyebrow">Game operations · ${esc(data.season)}</p><h2>Program setup</h2><p>Set the active season, prepare the schedule, and keep both rosters ready for game night.</p></div><button class="primary" type="button" data-admin-target="live">Open live desk →</button></div><section class="program-setup-grid"><article class="program-setup-card"><span class="setup-index">01</span><h3>Season</h3><form id="season-setup-form"><label>Active season<input name="season" value="${esc(data.season)}" required placeholder="2026–27"></label><button class="primary">Save active season</button></form><p class="subtext">This label appears across the site and live desk.</p></article><article class="program-setup-card"><span class="setup-index">02</span><h3>Games</h3><p>${orderedGames().length} scheduled or completed games</p><div class="setup-actions"><button type="button" class="small" data-admin-target="games">Manage schedule</button><button type="button" class="small" data-admin-target="games" data-add-game>+ Add game</button></div><div class="setup-mini-list">${orderedGames().slice(0,4).map(game=>`<div><span>${esc(formatDisplayDate(game.date))}</span><b>${esc(game.opponent)}</b><small>${game.points==null?'Upcoming':`${n(game.points)}–${n(game.opponentPoints)}`}</small></div>`).join('')||'<p class="subtext">No games yet.</p>'}</div></article><article class="program-setup-card"><span class="setup-index">03</span><h3>St. X roster</h3><p>${data.players.length} players · sorted by jersey 0–99</p><button type="button" class="small" data-admin-target="players">Manage St. X roster</button><div class="setup-jersey-list">${orderedRoster().slice(0,9).map(player=>`<span><b>${esc(rosterJerseyDisplay(player.number))}</b>${esc(player.name)}</span>`).join('')}</div></article><article class="program-setup-card"><span class="setup-index">04</span><h3>Opponent rosters</h3><p>${opponentCount} players loaded from published team pages</p><button type="button" class="small" data-admin-target="opponent">Review opponent rosters</button><div class="setup-mini-list">${visibleOpponentTeams.filter(team=>team.players?.length).slice(0,4).map(team=>`<div><span>${team.rosterSeason||data.season}</span><b>${esc(team.name)}</b><small>${team.players.length} players</small></div>`).join('')||'<p class="subtext">Open an opponent notebook to check its published roster.</p>'}</div></article></section><section class="program-shortcut-note"><strong>Game desk shortcuts</strong><span>Jersey + Enter · 1–5 lineup · ←/→ players · M, 3, F, X, R, A, S, B, T, P stats · Z undo · ⌘/Ctrl+Shift+Z redo · Space clock · Q period · U substitutions · ? help</span><button type="button" class="small" data-admin-target="live">Open keyboard guide</button></section>`;
}
function opponentRosterEditor(){
 const teams=opponentTeams().filter(team=>!team.practiceOnly);if(!scoutingTeamId||!teams.some(team=>team.id===scoutingTeamId))scoutingTeamId=teams[0]?.id||'';
 const team=teams.find(item=>item.id===scoutingTeamId);
 const sources=(team?.sources||[]).map(source=>`${source.name||'Source'} | ${source.url||''}`).join('\n');
 const roster=orderedRoster(team?.players||[]);for(const id of [...selectedOpponentRosterIds])if(!roster.some(player=>player.id===id))selectedOpponentRosterIds.delete(id);
 const searches=team?[
  ['MaxPreps','https://www.google.com/search?q='+encodeURIComponent(`site:maxpreps.com ${team.name} basketball`)],
  ['ESPN','https://www.google.com/search?q='+encodeURIComponent(`site:espn.com ${team.name} basketball`)],
  ['KHSAA / association','https://www.google.com/search?q='+encodeURIComponent(`${team.name} basketball KHSAA stats`)],
  ['School athletics','https://www.google.com/search?q='+encodeURIComponent(`${team.name} athletics boys basketball roster`)],
  ['Instagram','https://www.google.com/search?q='+encodeURIComponent(`site:instagram.com ${team.name} basketball`)],
  ['X','https://www.google.com/search?q='+encodeURIComponent(`site:x.com ${team.name} basketball`)],
  ['Facebook','https://www.google.com/search?q='+encodeURIComponent(`site:facebook.com ${team.name} basketball`)],
  ['TikTok','https://www.google.com/search?q='+encodeURIComponent(`site:tiktok.com ${team.name} basketball`)],
 ]:[];
 return `<div class="scouting-workspace"><section class="panel"><div class="panel-head"><div><p class="eyebrow">Opponent scouting</p><h2>Team notebook</h2></div><span class="badge">Staff workspace</span></div><div class="panel-body"><p>Searches public indexed web pages for the selected school and ${esc(data.season)} roster/stats, including Prep Hoops, MaxPreps, KHSAA, official athletics pages, and other matching results. Each imported field keeps its source; missing stats appear as -.</p><form id="scout-new-team" class="form-grid"><label>Add tournament/opponent team<input name="name" required placeholder="School or tournament team"></label><button class="small">Add team</button></form><label>Choose team<select id="scouting-team-select">${teams.map(item=>`<option value="${esc(item.id)}" ${item.id===scoutingTeamId?'selected':''}>${esc(item.name)}</option>`).join('')}</select></label>${team?`<a class="text-link" href="#scout/${esc(team.id)}">Open ${esc(team.name)} scouting page →</a><button type="button" class="small scouting-report-open" id="open-scouting-report">Open scouting report editor & print →</button>${currentSession?.isCoach||currentSession?.isPrimaryAdmin?`<button type="button" class="small danger" data-delete-scouting-notebook="${esc(team.id)}">Delete team notebook</button>`:''}<div class="scout-search-links">${searches.map(([label,href])=>`<a class="small" href="${url(href)}" target="_blank" rel="noopener">Search ${label} ↗</a>`).join('')}</div><div class="roster-sync-bar"><div><strong>${team.rosterCheckedAt?`Last checked ${esc(formatDisplayDateTime(team.rosterCheckedAt))}`:'Checking published roster…'}</strong><p class="subtext">${esc(team.rosterSyncMessage|| (team.rosterSourceUrl?`Roster source: ${team.rosterSeason||data.season} · ${team.rosterSource||'Public web search'}`:'Public web roster and stats search'))}</p></div><button type="button" class="small" id="refresh-opponent-roster">Search public web for ${esc(data.season)} roster &amp; stats</button></div><form id="scouting-team-form"><input type="hidden" name="id" value="${esc(team.id)}"><label>Team scouting brief<textarea name="notes" rows="5" placeholder="Style of play, pace, defensive looks, key matchups, tendencies…">${esc(team.notes||'')}</textarea></label><label>Source links, one per line: Label | URL<textarea name="sources" rows="4" placeholder="MaxPreps | https://…">${esc(sources)}</textarea></label><button class="primary">Save team brief and sources</button></form><h3>Roster and player notes</h3><div class="roster-cleanup-bar"><p>Choose roster entries to remove. Select players when you need to remove more than one.</p><button type="button" class="small" id="toggle-roster-multiselect">${opponentRosterMultiSelect?'Done':'Multi-select'}</button>${opponentRosterMultiSelect?'<button type="button" class="small danger" id="remove-selected-roster">Remove selected</button>':''}</div><details class="manual-roster-entry"><summary>Add a player manually if the school has not published its roster</summary><form id="scouting-player-form" class="form-grid"><label>Jersey<input name="number" type="text" inputmode="numeric" required placeholder="0–99 or -"></label><label>Player name<input name="name" required></label><label>Position<input name="position" placeholder="G, F, C"></label><label>Grade / class<input name="grade" placeholder="FR, SO, JR, SR"></label><button class="small">Add player</button></form></details><div class="opponent-roster-list">${roster.map(player=>`<details class="scout-player-row"><summary><input class="roster-select-checkbox" type="checkbox" data-select-roster-player="${esc(player.id)}" aria-label="Select ${esc(player.name)} for removal" ${selectedOpponentRosterIds.has(player.id)?'checked':''} ${opponentRosterMultiSelect?'':'hidden'}><b>#${esc(rosterJerseyDisplay(player.number))} ${esc(player.name)}</b><span>${esc([player.position,player.grade].filter(Boolean).join(' · '))}${player.rosterSource?' · Source roster':''}</span></summary>${opponentSeasonStatsMarkup(player)}<form class="scout-player-note-form" data-player-id="${esc(player.id)}"><div class="form-grid"><label>Player name<input name="name" required value="${esc(player.name)}"></label><label>Jersey number<input name="number" type="text" inputmode="numeric" required value="${esc(player.number||'')}" placeholder="0–99 or -"></label><label>Position<input name="position" value="${esc(player.position||'')}" placeholder="G, F, C"></label><label>Grade / class<input name="grade" value="${esc(player.grade||'')}" placeholder="FR, SO, JR, SR"></label></div><label>Basketball notes<textarea name="notes" rows="3" placeholder="Role, strengths, tendencies, matchup notes…">${esc(player.notes||'')}</textarea></label><div class="form-grid"><label>Public sports source URL<input name="sourceUrl" type="url" value="${esc(player.sourceUrl||'')}" placeholder="https://…"></label><button class="small">Save player notes</button><button class="small danger" type="button" data-remove-scout-player="${esc(player.id)}">Remove</button></div></form></details>`).join('')||`<div class="empty">${esc(team.rosterSyncMessage||'Waiting for the school to publish its current roster.')}</div>`}</div><h3>Source log</h3>${(team.sources||[]).map(source=>`<p class="scout-source"><a href="${url(source.url)}" target="_blank" rel="noopener">${esc(source.name)} ↗</a></p>`).join('')||'<p class="subtext">No links saved yet. Use a search link above, then record useful facts and the direct source URL.</p>'}</section>`:''}</div>`;
}
function opponentSeasonStatsMarkup(player){
 const s=player.seasonStats||{},fields=[['GP','gamesPlayed'],['GS','gamesStarted'],['MIN','minutesTotal'],['MIN/G','minutesPerGame'],['PTS','pointsTotal'],['PTS/G','pointsPerGame'],['REB','reboundsTotal'],['REB/G','reboundsPerGame'],['AST','assistsTotal'],['AST/G','assistsPerGame'],['STL','stealsTotal'],['STL/G','stealsPerGame'],['BLK','blocksTotal'],['BLK/G','blocksPerGame'],['FG%','fieldGoalPercentage'],['3PT%','threePointPercentage'],['FT%','freeThrowPercentage']];
 const pair=(made,attempted)=>s[made]!=null&&s[attempted]!=null?`${s[made]}/${s[attempted]}`:'-';
 const shooting=[['FG M/A',pair('fieldGoalsMade','fieldGoalsAttempted')],['3PT M/A',pair('threePointersMade','threePointersAttempted')],['FT M/A',pair('freeThrowsMade','freeThrowsAttempted')]];
 return `<section class="opponent-season-stats"><strong>${esc(s.season||player.rosterSeason||data.season)} season stats</strong><div>${[...fields.map(([label,key])=>[label,s[key]??'-']),...shooting].map(([label,value])=>`<span><small>${label}</small><b>${esc(value)}</b></span>`).join('')}</div>${s.sourceUrl||player.statsSourceUrl?`<a href="${url(s.sourceUrl||player.statsSourceUrl)}" target="_blank" rel="noopener">Stats source ↗</a>`:''}${player.statsCheckedAt?`<small>Checked ${esc(formatDisplayDate(player.statsCheckedAt))}</small>`:''}</section>`;
}
function rosterDuplicateKey(name){
 const text=String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\([^)]*\)|\[[^\]]*\]|["“”‘’][^"“”‘’]*["“”‘’]/g,' ').toLowerCase();
 const parts=text.replace(/['’]/g,'').split(/[^a-z0-9]+/).filter(Boolean),suffixes=new Set(['jr','junior','sr','senior','ii','iii','iv','v','2nd','3rd','4th']);
 while(parts.length>1&&suffixes.has(parts.at(-1)))parts.pop();
 if(parts.length<2)return parts[0]||'';
 const nicknames={alex:'alexander',andy:'andrew',ben:'benjamin',benny:'benjamin',bill:'william',billy:'william',bob:'robert',bobby:'robert',brad:'bradley',charlie:'charles',chris:'christopher',dan:'daniel',danny:'daniel',dave:'david',eddie:'edward',ed:'edward',frank:'francis',greg:'gregory',jack:'john',jake:'jacob',jim:'james',jimmy:'james',joe:'joseph',joey:'joseph',johnny:'john',matt:'matthew',mike:'michael',mikey:'michael',nick:'nicholas',pat:'patrick',rick:'richard',rob:'robert',ron:'ronald',sam:'samuel',steve:'steven',tom:'thomas',tony:'anthony',will:'william',willy:'william'};
 return `${nicknames[parts[0]]||parts[0]}|${parts.at(-1)}`;
}
function rosterValueFilled(value){return value!==undefined&&value!==null&&!(typeof value==='string'&&!value.trim())}
function rosterCompleteness(player){
 const fields=['number','position','grade','notes','sourceUrl','sourceCheckedAt','rosterSource','rosterSeason','statsSourceUrl','statsCheckedAt','leftHanded','hand','matchup'];
 return fields.filter(key=>rosterValueFilled(player[key])).length+Object.values(player.seasonStats||{}).filter(rosterValueFilled).length+Object.values(player.gameStats||{}).filter(rosterValueFilled).length;
}
function mergeRosterEntry(keeper,source){
 for(const [key,value]of Object.entries(source||{})){
  if(key==='id'||key==='name')continue;
  if(key==='notes'&&rosterValueFilled(value)){const notes=[keeper.notes,value].filter(rosterValueFilled);keeper.notes=[...new Set(notes)].join('\n\n');continue}
  if(key==='seasonStats'||key==='gameStats'){keeper[key]={...(keeper[key]||{})};for(const [stat,value]of Object.entries(value||{}))if(!rosterValueFilled(keeper[key][stat])&&rosterValueFilled(value))keeper[key][stat]=value;continue}
  if(!rosterValueFilled(keeper[key])&&rosterValueFilled(value))keeper[key]=value;
 }
}
function mergeRosterDuplicates(records){
 const groups=new Map();for(const player of records||[]){const key=rosterDuplicateKey(player.name);if(!key)continue;const group=groups.get(key)||[];group.push(player);groups.set(key,group)}
 let removed=0;const result=[],idRemap={};
 for(const group of groups.values()){
  group.sort((a,b)=>rosterCompleteness(b)-rosterCompleteness(a));const keeper=structuredClone(group[0]);
  for(const duplicate of group.slice(1)){
   for(const [key,value] of Object.entries(duplicate)){
    if(key==='id'||key==='name')continue;
    if(key==='notes'&&rosterValueFilled(value)){const notes=[keeper.notes,value].filter(rosterValueFilled);keeper.notes=[...new Set(notes)].join('\n\n');continue}
    if(key==='seasonStats'||key==='gameStats'){const base=keeper[key]||{};keeper[key]={...base};for(const [stat,statValue]of Object.entries(value||{}))if(!rosterValueFilled(keeper[key][stat])&&rosterValueFilled(statValue))keeper[key][stat]=statValue;continue}
    if(!rosterValueFilled(keeper[key])&&rosterValueFilled(value))keeper[key]=value;
   }
   if(duplicate.id&&keeper.id)idRemap[duplicate.id]=keeper.id;
   removed++;
  }
  result.push(keeper);
 }
 return {players:result,removed,idRemap};
}
function reportGamesForTeam(team){return orderedGames().filter(game=>!isTournamentPlaceholder(game)&&(game.opponentTeamId===team.id||game.opponent.toLowerCase()===team.name.toLowerCase()))}
function reportBlankRow(type='player'){return {type,playerId:'',number:'',year:'',average:'',ftLine:'',ftPercent:'',threeLine:'',threePercent:'',matchup:'',name:'',comments:''}}
function reportDate(date){return date?formatDisplayDate(date):''}
function reportGrade(player){const grade=String(player.grade||player.year||'').trim().toUpperCase();return ({FRESHMAN:'FR',FROSH:'FR',SOPHOMORE:'SO',JUNIOR:'JR',SENIOR:'SR','8TH GRADE':'8TH','EIGHTH GRADE':'8TH'})[grade]||grade}
function scoutingReportRosterRows(team,game){
 const schedule=reportGamesForTeam(team),aggregate=new Map();
 for(const scheduled of schedule)for(const [playerId,stats] of Object.entries(scheduled.opponentPlayerStats||{})){
  const row=aggregate.get(playerId)||{games:0,points:0,ftm:0,fta:0,tpm:0,tpa:0};
  if(Object.keys(stats||{}).length){row.games+=1;for(const key of ['points','ftm','fta','tpm','tpa'])row[key]+=Number(stats[key]||0)}
  aggregate.set(playerId,row);
 }
 const roster=team.players?.length?orderedRoster(team.players):orderedRoster(game?.opponentRoster||[]);
 return roster.map(player=>{
  const stat=aggregate.get(player.id)||{},games=stat.games||0,ftPercent=stat.fta?`${Math.round(100*stat.ftm/stat.fta)}%`:'',threePercent=stat.tpa?`${Math.round(100*stat.tpm/stat.tpa)}%`:'';
  const name=String(player.name||'').trim().split(/\s+/).at(-1)||'';
  return {type:'player',playerId:player.id,number:player.number??'',year:reportGrade(player),average:games?(stat.points/games).toFixed(1):'',ftLine:stat.fta?`${stat.ftm}-${stat.fta}`:'',ftPercent,threeLine:stat.tpa?`${stat.tpm}-${stat.tpa}`:'',threePercent,matchup:player.matchup||'',name:`${name.toUpperCase()}${player.leftHanded||String(player.hand||'').toUpperCase()==='L'?'\n(L)':''}`,comments:player.notes||''};
 });
}
function scoutingReportFromState(team,game){
 const rows=[reportBlankRow(),reportBlankRow(),reportBlankRow()];
 return {teamId:team.id,gameId:game?.id||'manual',schoolTitle:'Saint Xavier Basketball',metadataLabels:{opponent:'OPPONENT:',date:'DATE:',location:'LOCATION:'},metadata:{opponent:team.name,date:reportDate(game?.date),location:game?.location||game?.venue||''},headers:{number:'#',year:'YR',average:'AVG',ft:'FT','three':'3FG',matchup:'Matchup',name:'Name',comments:'Comments/Tendencies'},rows,keysTitle:'KEYS TO VICTORY #1',defenseTitle:'DEFENSE (START 55 to 5)',offenseTitle:'OFFENSE',defenseText:'',offenseText:''};
}
function editableReportText(value,attrs,className='') {return `<div class="report-editable ${className}" contenteditable="true" spellcheck="false" ${attrs}>${esc(value||'').replace(/\r?\n/g,'<br>')}</div>`}
function editableReportInline(value,attrs,className='') {return `<span class="report-editable ${className}" contenteditable="true" spellcheck="false" ${attrs}>${esc(value||'')}</span>`}
function scoutingReportEditor(){
 const teams=opponentTeams().filter(team=>!team.practiceOnly);if(!scoutingReportTeamId||!teams.some(team=>team.id===scoutingReportTeamId))scoutingReportTeamId=scoutingTeamId||teams[0]?.id||'';
 const team=teams.find(item=>item.id===scoutingReportTeamId);if(!team)return `<section class="panel"><div class="panel-body"><h2>No opponent teams yet</h2><p>Add a team in Scouting Report before creating a scouting sheet.</p><button class="small" data-report-back>← Scouting Report</button></div></section>`;
 const games=reportGamesForTeam(team);if(!games.some(game=>game.id===reportGameId))reportGameId=games.find(game=>game.points==null)?.id||games.at(-1)?.id||'manual';
 const game=games.find(item=>item.id===reportGameId)||null;
 if(!scoutingReportDraft||scoutingReportDraft.teamId!==team.id||scoutingReportDraft.gameId!==(game?.id||'manual'))scoutingReportDraft=structuredClone(team.scoutingReports?.[game?.id||'manual']||scoutingReportFromState(team,game));
 const draft=scoutingReportDraft,rows=draft.rows||[],reportRoster=scoutingReportRosterRows(team,game);
 for(const row of rows)if(row.type!=='spacer'&&!row.playerId){const legacyName=String(row.name||'').replace(/\(L\)/gi,'').trim().toLowerCase();const matched=reportRoster.find(player=>String(player.number)===String(row.number)&&legacyName&&legacyName.includes(String(player.name).trim().split(/\s+/).at(-1).toLowerCase()));if(matched)row.playerId=matched.playerId}
 const includedPlayerIds=new Set(rows.map(row=>row.playerId).filter(Boolean)),head=(key)=>editableReportText(draft.headers?.[key]||key,`data-report-header="${key}"`),field=(key)=>editableReportText(draft.metadata?.[key]||'',`data-report-field="metadata.${key}"`);
 const controls=index=>`<div class="report-row-controls" aria-label="Table row actions"><button type="button" data-report-row-action="spacer" data-report-row-index="${index}" title="Insert blank spacer row">+ Spacer</button><button type="button" data-report-row-action="player" data-report-row-index="${index}" title="Add player row">+ Player</button><button type="button" data-report-row-action="delete" data-report-row-index="${index}" title="Delete row">×</button></div>`;
 const rowHtml=(row,index)=>row.type==='spacer'?`<tr class="report-spacer-row"><td colspan="8"><span aria-hidden="true"></span>${controls(index)}</td></tr>`:`<tr class="report-player-row"><td class="report-shaded">${editableReportText((row.playerId||String(row.number??'').trim()==='-')?rosterJerseyDisplay(row.number):row.number,`data-report-row="${index}" data-report-key="number"`,'report-centered')}</td><td class="report-shaded">${editableReportText(row.year,`data-report-row="${index}" data-report-key="year"`,'report-centered')}</td><td class="report-shaded">${editableReportText(row.average,`data-report-row="${index}" data-report-key="average"`,'report-centered')}</td><td class="report-shaded report-pair-cell"><div>${editableReportText(row.ftLine,`data-report-row="${index}" data-report-key="ftLine"`,'report-centered')}</div><div>${editableReportText(row.ftPercent,`data-report-row="${index}" data-report-key="ftPercent"`,'report-centered')}</div></td><td class="report-pair-cell"><div>${editableReportText(row.threeLine,`data-report-row="${index}" data-report-key="threeLine"`,'report-centered')}</div><div>${editableReportText(row.threePercent,`data-report-row="${index}" data-report-key="threePercent"`,'report-centered')}</div></td><td>${editableReportText(row.matchup,`data-report-row="${index}" data-report-key="matchup"`,'report-centered')}</td><td>${editableReportText(row.name,`data-report-row="${index}" data-report-key="name"`,'report-centered')}</td><td class="report-comments-cell">${editableReportText(row.comments,`data-report-row="${index}" data-report-key="comments"`)}${controls(index)}</td></tr>`;
 return `<div class="scouting-report-editor"><section class="scouting-report-toolbar"><button type="button" class="small" data-report-back>← Scouting Report</button><label>Opponent<select id="report-team-select">${teams.map(item=>`<option value="${esc(item.id)}" ${item.id===team.id?'selected':''}>${esc(item.name)}</option>`).join('')}</select></label><label>Game<select id="report-game-select"><option value="manual" ${!game?'selected':''}>General / no scheduled game</option>${games.map(item=>`<option value="${esc(item.id)}" ${item.id===game?.id?'selected':''}>${esc(formatDisplayDate(item.date))} · ${esc(item.opponent)} · ${esc(item.location||item.venue||'')}</option>`).join('')}</select></label><button type="button" class="small" id="report-sync-roster">Reset report</button><button type="button" class="small" id="report-save">Save report</button><button type="button" class="primary" id="report-print">Export PDF / Print</button>${currentSession?.isCoach||currentSession?.isPrimaryAdmin?`<button type="button" class="small danger" data-delete-scouting-notebook="${esc(team.id)}">Delete team notebook</button>`:''}</section><details class="report-team-editor"><summary>Edit Opponent Team</summary><form id="report-team-edit-form"><label>Team Name<input name="name" value="${esc(team.name)}" required maxlength="100"></label><label>Team Notes<textarea name="notes" rows="3" placeholder="Add scouting notes for this team">${esc(team.notes||'')}</textarea></label><button class="small primary">Save Team Details</button></form></details><p class="report-editor-hint">Choose players from the roster below to place their stats and notes into the printable table. Click report text to edit it.</p><section class="report-roster-picker"><div class="report-roster-picker-head"><div><strong>Select players for this report</strong><span>${includedPlayerIds.size} selected · ${reportRoster.length} roster players</span></div><button type="button" class="small" id="report-add-selected" ${!reportRoster.length?'disabled':''}>Add selected players to report</button></div><div class="report-roster-pick-list">${reportRoster.map(player=>`<label><input type="checkbox" data-report-pick-player="${esc(player.playerId)}" ${includedPlayerIds.has(player.playerId)?'checked disabled':''}><span><b>#${esc(rosterJerseyDisplay(player.number))} ${esc(player.name)}</b><small>${esc([player.position,player.year,player.average?`${player.average} PPG`:'' ].filter(Boolean).join(' · '))}${includedPlayerIds.has(player.playerId)?' · In report':''}</small></span></label>`).join('')||'<p class="subtext">No roster players are available yet. Add or refresh this opponent’s roster first.</p>'}</div></section><article class="scouting-report-paper" aria-label="Printable opponent scouting report"><header class="report-document-header"><img src="/assets/basketball-full-color.svg" alt="Saint Xavier basketball logo"><p>${editableReportInline(draft.schoolTitle,'data-report-field="schoolTitle"')} · ${esc(data.season)}</p></header><div class="report-meta-banner"><div><strong>${editableReportInline(draft.metadataLabels?.opponent||'OPPONENT:','data-report-meta-label="opponent"')}</strong>${field('opponent')}</div><div><strong>${editableReportInline(draft.metadataLabels?.date||'DATE:','data-report-meta-label="date"')}</strong>${field('date')}</div><div><strong>${editableReportInline(draft.metadataLabels?.location||'LOCATION:','data-report-meta-label="location"')}</strong>${field('location')}</div></div><table class="scouting-report-table"><colgroup><col style="width:5%"><col style="width:6%"><col style="width:7%"><col style="width:9%"><col style="width:9%"><col style="width:12%"><col style="width:13%"><col style="width:39%"></colgroup><thead><tr><th>${head('number')}</th><th>${head('year')}</th><th>${head('average')}</th><th>${head('ft')}</th><th>${head('three')}</th><th>${head('matchup')}</th><th>${head('name')}</th><th>${head('comments')}</th></tr></thead><tbody>${rows.map(rowHtml).join('')}</tbody></table><section class="report-keys-section"><h2>${editableReportText(draft.keysTitle,'data-report-field="keysTitle"')}</h2><div class="report-keys-columns"><div><h3>${editableReportText(draft.defenseTitle,'data-report-field="defenseTitle"')}</h3>${editableReportText(draft.defenseText,'data-report-field="defenseText"','report-key-notes')}</div><div><h3>${editableReportText(draft.offenseTitle,'data-report-field="offenseTitle"')}</h3>${editableReportText(draft.offenseText,'data-report-field="offenseText"','report-key-notes')}</div></div></section></article></div>`;
}
function opponentScoutPage(){
 const teamPageRoute=location.hash.startsWith('#team/');
 const routeValue=location.hash.slice(teamPageRoute?'#team/'.length:'#scout/'.length);
 const routePath=routeValue.split('?')[0];
 const selectedSection=new URLSearchParams(routeValue.split('?')[1]||'').get('section')||'overview';
 const id=decodeURIComponent(routePath);
 const team=opponentTeams().find(item=>item.id===id);
 if(!team)return heading(teamPageRoute?'Team profile':'Opponent scouting','No team record exists for this schedule entry yet.')+`<a href="#team" class="text-link">Back to team stats</a>`;
 const maxprepsPaths={
  'nazareth (ny)':'ny/brooklyn/nazareth-kingsmen','butler':'ky/louisville/butler-bears','moore':'ky/louisville/moore-mustangs',
  'louisville collegiate school':'ky/louisville/louisville-collegiate-amazons-and-titans','princeton (oh)':'oh/cincinnati/princeton-vikings',
  'massanutten (va)':'va/woodstock/massanutten-military-academy-colonels','seton hall prep (nj) at achievement first':'nj/west-orange/seton-hall-prep-pirates',
  'eagle academy (ny) at achievement first':'ny/bronx/eagle-academy-eagles','bishop loughlin (ny) at bishop loughlin':'ny/brooklyn/bishop-loughlin-lions',
  'link academy (mo)':'mo/branson/link-academy-lions','seneca high school':'ky/louisville/seneca-red-hawks','desales high school':'ky/louisville/desales-colts',
  'male high school':'ky/louisville/male-bulldogs','eastern high school':'ky/louisville/eastern-eagles','trinity high school':'ky/louisville/trinity-shamrocks',
  'jeffersontown high school':'ky/louisville/jeffersontown-chargers','ballard high school':'ky/louisville/ballard-bruins','brown school':'ky/louisville/brown-bears',
  'christian academy-louisville':'ky/louisville/christian-academy-louisville-centurions','north oldham high school':'ky/goshen/north-oldham-mustangs',
  'dupont manual high school':'ky/louisville/dupont-manual-crimsons','henry clay high school':'ky/lexington/henry-clay-blue-devils',
  'great crossing':'ky/georgetown/great-crossing-warhawks','great crossing high school':'ky/georgetown/great-crossing-warhawks'
 };
 const maxprepsRosterSource=team.rosterSourceUrl?.includes('maxpreps.com')?team.rosterSourceUrl:(team.sources||[]).find(source=>String(source.url||'').includes('maxpreps.com'))?.url||'';
 const maxprepsBase=maxprepsPaths[String(team.name||'').trim().toLowerCase()]?`https://www.maxpreps.com/${maxprepsPaths[String(team.name||'').trim().toLowerCase()]}/basketball`:'';
 const maxprepsRosterUrl=maxprepsRosterSource|| (maxprepsBase?`${maxprepsBase}/roster/`:'');
 const maxprepsScheduleUrl=maxprepsBase?`${maxprepsBase}/schedule/`:maxprepsRosterSource.replace(/\/roster\/?(?:[?#].*)?$/i,'/schedule/');
 const schedule=orderedGames().filter(game=>game.opponentTeamId===team.id||game.opponent.toLowerCase()===team.name.toLowerCase());
 const teamScheduleGames=[...(team.scheduleGames||[])].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
 const totals={games:schedule.filter(game=>game.opponentPoints!=null).length,points:schedule.reduce((sum,game)=>sum+Number(game.opponentPoints||0),0)};
 const playerTotals=new Map();for(const game of schedule.filter(gameCountsTowardSeasonStats))for(const [playerId,stats] of Object.entries(game.opponentPlayerStats||{})){const row=playerTotals.get(playerId)||{};for(const key of boxScoreKeys)row[key]=Number(row[key]||0)+Number(stats[key]||0);playerTotals.set(playerId,row)}
 return heading(team.name,teamPageRoute?'Opponent team profile · roster and results recorded against Saint Xavier.':'Opponent notebook · roster details from Prep Hoops or MaxPreps when published.')+`<div class="stat-grid">${statCard('Team games',n(teamScheduleGames.length),team.scheduleSourceUrl?'MaxPreps schedule':'Refresh to load schedule')}${statCard('Points scored',n(totals.points),'Recorded opponent final scores')}${statCard('Roster',n((team.players||[]).length),team.rosterSource?`${team.rosterSeason} ${team.rosterSource} roster`:'Roster players')}${statCard('Sourced notes',n((team.sources||[]).length),'Reference links')}</div>${teamPageRoute?`<nav class="team-profile-nav" aria-label="Opponent profile sections"><a href="#team/${encodeURIComponent(team.id)}?section=schedule">Schedule</a><a href="#team/${encodeURIComponent(team.id)}?section=roster">Roster</a></nav>`:''}${selectedSection!=='schedule'?`<section class="panel" id="opponent-team-roster"><div class="panel-head"><h2>Roster and player stats</h2><div class="team-profile-sources">${canAdminTab('opponent')?`<button class="button" type="button" data-refresh-opponent-team="${esc(team.id)}">${opponentRosterAutoRefresh.has(team.id)?'Refreshing…':'Refresh roster & schedule'}</button>`:''}${team.rosterSourceUrl? `<a class="text-link" href="${url(team.rosterSourceUrl)}" target="_blank" rel="noopener">Open ${esc(team.rosterSource||'roster')} source ↗</a>`:''}${maxprepsRosterUrl? `<a class="text-link" href="${url(maxprepsRosterUrl)}" target="_blank" rel="noopener">MaxPreps roster ↗</a>`:''}</div></div>${orderedRoster(team.players||[]).map(player=>`<article class="scout-public-player"><span class="jersey">${esc(rosterJerseyDisplay(player.number))}</span><div><h3>${esc(player.name)} <small>${esc([player.position,player.grade].filter(Boolean).join(' · '))}</small></h3><p>${esc(player.notes||'')}</p>${player.sourceUrl?`<a href="${url(player.sourceUrl)}" target="_blank" rel="noopener">Player source ↗</a>`:''}<small> St. X game stats · ${n(playerTotals.get(player.id)?.points||0)} PTS · ${n(playerTotals.get(player.id)?.rebounds||0)} REB · ${n(playerTotals.get(player.id)?.assists||0)} AST · ${n(playerTotals.get(player.id)?.steals||0)} STL</small>${player.seasonStats? `<small>Published season stats · ${esc(Object.entries(player.seasonStats).filter(([key,value])=>key!=='sourceUrl'&&value!=null&&value!=='').map(([key,value])=>`${key}: ${value}`).join(' · '))}</small>`:''}</div></article>`).join('')||`<p class="panel-foot">${esc(team.rosterSyncMessage||'Current roster has not been published.')}</p>`}</section>`:''}${selectedSection!=='roster'?`<section class="panel" id="opponent-team-schedule"><div class="panel-head"><div><h2>Full schedule and results</h2><span class="badge">${teamScheduleGames.length} games</span></div>${maxprepsScheduleUrl? `<a class="text-link" href="${url(maxprepsScheduleUrl)}" target="_blank" rel="noopener">Open MaxPreps schedule ↗</a>`:''}</div>${teamScheduleGames.length?`<div class="table-wrap"><table><thead><tr><th>Date</th><th>Time</th><th>Opponent</th><th>Site</th><th>Result</th><th>Status</th></tr></thead><tbody>${teamScheduleGames.map(game=>{const result=game.teamPoints==null||game.opponentPoints==null?'—':`${n(game.teamPoints)}–${n(game.opponentPoints)}`;const outcome=game.teamPoints==null||game.opponentPoints==null?'':game.teamPoints>game.opponentPoints?'W':game.teamPoints<game.opponentPoints?'L':'T';return `<tr><td>${esc(formatDisplayDate(game.date))}</td><td>${esc(game.time||'TBD')}</td><td>${esc(game.opponent)}</td><td>${esc(game.location||'—')}</td><td>${result}${outcome?` · ${outcome}`:''}</td><td>${esc(game.status||'Upcoming')}</td></tr>`}).join('')}</tbody></table></div>`:`<p class="panel-foot">${esc(team.scheduleSyncMessage||'The MaxPreps schedule has not been imported yet. Coaches and managers can refresh this team from the schedule page.')}</p>`}${team.scheduleCheckedAt?`<p class="panel-foot">MaxPreps checked ${esc(formatDisplayDate(team.scheduleCheckedAt))}</p>`:''}${schedule.length?`<section class="team-stx-matchups"><h3>St. X matchups</h3>${schedule.map(game=>`<div class="admin-row"><span>${esc(formatDisplayDate(game.date))}</span><strong>St. X vs. ${esc(team.name)}</strong><span>${game.points==null||game.opponentPoints==null?'Upcoming':`${n(game.points)}–${n(game.opponentPoints)} · ${game.points>game.opponentPoints?'St. X win':game.points<game.opponentPoints?'St. X loss':'Tie'}`}</span></div>`).join('')}</section>`:''}</section>`:''}`;
}
function homepageEditor(){
  const photo=data.site.heroPhoto||defaultHeroPhoto;
  const crop=homepagePhotoCrop();
  return `<section class="panel"><div class="panel-head"><div><p class="eyebrow">Homepage feature</p><h2>Team photo</h2></div><span class="badge">Overview</span></div><div class="panel-body"><p>Choose and frame the basketball photo shown on the overview. Drag the image itself to reposition it; use the sliders for precise adjustments.</p><form id="homepage-photo-form"><label class="season-note-toggle"><input type="checkbox" role="switch" name="showHeroPhoto" ${data.site.showHeroPhoto!==false?'checked':''}><span>Show the team photo on the overview</span></label><label>Upload a team photo<input id="homepage-photo-file" name="photo" type="file" accept="image/*"></label><figure id="homepage-photo-position-stage" class="homepage-photo-preview" tabindex="0" role="group" aria-label="Photo positioning preview. Drag to reposition or use arrow keys"><img id="homepage-photo-preview" src="${esc(photo)}" alt="Current overview photo" style="object-position:${crop.x}% ${crop.y}%;transform:scale(${crop.scale})"><figcaption>Drag image or use the controls below</figcaption></figure><fieldset class="homepage-photo-position"><legend>Adjust photo position</legend><label>Horizontal <output id="homepage-photo-x-value">${crop.x}%</output><input type="range" id="homepage-photo-position-x" name="photoPositionX" min="0" max="100" step="1" value="${crop.x}" aria-label="Horizontal photo position"></label><label>Vertical <output id="homepage-photo-y-value">${crop.y}%</output><input type="range" id="homepage-photo-position-y" name="photoPositionY" min="0" max="100" step="1" value="${crop.y}" aria-label="Vertical photo position"></label><label class="homepage-photo-scale">Zoom <output id="homepage-photo-scale-value">${crop.scale.toFixed(2)}×</output><input type="range" id="homepage-photo-position-scale" name="photoPositionScale" min="1" max="1.6" step="0.01" value="${crop.scale}" aria-label="Photo zoom"></label></fieldset><button class="primary">Save homepage photo settings</button></form></div></section>`;
}
function playerWidgetRow(widget={}){const playerOptions=orderedRoster().map(player=>`<option value="${esc(player.id)}" ${player.id===widget.playerId?'selected':''}>#${esc(rosterJerseyDisplay(player.number))} ${esc(player.name)}</option>`).join('');return `<div class="player-widget-editor-row"><label>Player<select name="widgetPlayer" required><option value="">Choose player</option>${playerOptions}</select></label><label>Statistic<select name="widgetStat">${playerWidgetStats.map(([key,label])=>`<option value="${key}" ${key===widget.stat?'selected':''}>${esc(label)}</option>`).join('')}</select></label><label>Stats from<select name="widgetGame"><option value="season" ${!widget.gameId||widget.gameId==='season'?'selected':''}>Season totals</option>${orderedGames().map(game=>`<option value="${esc(game.id)}" ${game.id===widget.gameId?'selected':''}>${esc(game.opponent)} · ${esc(formatDisplayDate(game.date))}${game.playerStats?.[widget.playerId]?'':' · no box score yet'}</option>`).join('')}</select></label><button type="button" class="small danger" data-remove-player-widget aria-label="Remove player stat widget">Remove</button></div>`}
function playerWidgetsEditor(){const widgets=data.site?.playerStatWidgets||[];return `<section class="panel player-widgets-editor"><div class="panel-head"><div><p class="eyebrow">Overview page</p><h2>Player stat widgets</h2></div><span class="badge">${widgets.length} active</span></div><div class="panel-body"><p>Add player highlights that appear on the public Overview page. Each widget can show a season total, average, shooting line, or an individual game's stat when its box score is entered.</p><form id="player-widgets-form"><div id="player-widget-rows">${widgets.map(playerWidgetRow).join('')||'<p class="player-widget-empty">No player widgets yet. Add one to feature a player stat on the Overview page.</p>'}</div><div class="player-widget-editor-actions"><button type="button" class="small" id="add-player-widget">+ Add player stat</button><button class="primary">Save player widgets</button></div></form></div></section>`}
async function loadManagedAccounts(){if(accountsLoading||accountsLoaded)return;accountsLoading=true;accountsError='';try{const response=await api('/api/accounts');managedAccounts=response.accounts;accountsLoaded=true}catch(error){accountsError=error.message;accountsLoaded=true}finally{accountsLoading=false;render()}}
function selectedAccountPermissions(form){return Object.fromEntries(accountPermissionFields.map(([key])=>[key,form.elements[`perm:${key}`]?.checked===true]))}
function invitationText(credentials){return `Hello ${credentials.name},\n\nYour Saint Xavier basketball stats website account is ready.\n\nUsername: ${credentials.username}\nPassword: ${credentials.password}\n\nSign in at https://www.stxavierbkbstats.site.${credentials.isViewerOnly?' This shared account can view Overview and Our history.':' Your password stays active until an admin issues a reset.'}\n\nSt. X Basketball Stats`}
function bindAccountManager(){
 document.getElementById('refresh-accounts')?.addEventListener('click',async()=>{accountsLoaded=false;await loadManagedAccounts()});
 const coachToggle=document.querySelector('#managed-account-form [name="isCoach"]');
 coachToggle?.addEventListener('change',()=>{if(coachToggle.checked)for(const key of coachDefaultPermissions){const field=document.querySelector(`#managed-account-form [name="perm:${key}"]`);if(field)field.checked=true}});
 document.getElementById('managed-account-form')?.addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget,fields=Object.fromEntries(new FormData(form)),permissions=selectedAccountPermissions(form),isCoach=form.elements.isCoach.checked,isManager=form.elements.isManager.checked;try{if(fields.id){const response=await api('/api/accounts','PUT',{id:fields.id,name:fields.name,email:fields.email,active:form.elements.active.checked,isCoach,isManager,permissions});managedAccounts=managedAccounts.map(account=>account.id===response.account.id?response.account:account);editingAccountId='';toast('Account permissions saved')}else{const response=await api('/api/accounts','POST',{username:fields.username,name:fields.name,email:fields.email,isCoach,isManager,permissions});managedAccounts=[...managedAccounts,response.account].sort((a,b)=>a.username.localeCompare(b.username));oneTimeCredentials={...response.account,password:response.temporaryPassword};toast('Account created. Save or share its password now.')}render()}catch(error){toast(error.message)}});
 document.getElementById('cancel-account-edit')?.addEventListener('click',()=>{editingAccountId='';render()});
 document.querySelectorAll('[data-edit-account]').forEach(button=>button.addEventListener('click',()=>{editingAccountId=button.dataset.editAccount;render()}));
 document.querySelectorAll('[data-delete-account]').forEach(button=>button.addEventListener('click',async()=>{const account=managedAccounts.find(item=>item.id===button.dataset.deleteAccount);if(!account||!confirm(`Delete the ${account.username} account? Their existing sessions will stop working.`))return;try{await api('/api/accounts','DELETE',{id:account.id});managedAccounts=managedAccounts.filter(item=>item.id!==account.id);if(editingAccountId===account.id)editingAccountId='';render()}catch(error){toast(error.message)}}));
 document.querySelectorAll('[data-reset-account]').forEach(button=>button.addEventListener('click',async()=>{const account=managedAccounts.find(item=>item.id===button.dataset.resetAccount);if(!account||!confirm(`Issue a password reset for ${account.username}? Their current password will stop working. A new password will be shown once.`))return;try{const response=await api('/api/accounts/reset-password','POST',{id:account.id});managedAccounts=managedAccounts.map(item=>item.id===account.id?response.account:item);oneTimeCredentials={...response.account,password:response.temporaryPassword};toast('Password reset issued. Save or share the new password now.');render()}catch(error){toast(error.message)}}));
 document.getElementById('email-account-credentials')?.addEventListener('click',()=>{if(!oneTimeCredentials)return;const subject='Your St. X Basketball Stats account';const body=invitationText(oneTimeCredentials);window.location.href=`mailto:${encodeURIComponent(oneTimeCredentials.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`});
 document.getElementById('copy-account-credentials')?.addEventListener('click',async()=>{if(!oneTimeCredentials)return;try{await navigator.clipboard.writeText(invitationText(oneTimeCredentials));toast('Invitation copied')}catch{toast('Clipboard access unavailable; copy the displayed credentials')}});
 document.getElementById('dismiss-account-credentials')?.addEventListener('click',()=>{oneTimeCredentials=null;render()});
}
async function optimizeHomepagePhoto(file){
  if(!file.type.startsWith('image/'))throw Error('Choose an image file');
  if(file.size>15*1024*1024)throw Error('Choose an image smaller than 15 MB');
  const bitmap=await createImageBitmap(file);const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  for(const quality of [.84,.76,.66,.56]){const image=canvas.toDataURL('image/jpeg',quality);if(image.length<1350000)return image;}
  throw Error('This photo is still too large after resizing. Choose a smaller image.');
}
async function optimizeStaffPhoto(file){
  if(!file.type.startsWith('image/'))throw Error('Choose an image file for the staff photo');
  if(file.size>15*1024*1024)throw Error('Choose a photo smaller than 15 MB');
  const bitmap=await createImageBitmap(file),edge=560,scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  for(const quality of [.78,.68,.58,.48,.38]){const image=canvas.toDataURL('image/jpeg',quality);if(image.length<=85000)return image;}
  throw Error('This photo is still too large after resizing. Choose a smaller image.');
}
function alumniRecords(){
  const start=Number(String(data.season||'').match(/^20\d{2}/)?.[0]||new Date().getFullYear());
  return [...(data.playerSpotlights||[])]
    .filter(player=>!player.graduationExpected&&(player.graduationYear==null||Number(player.graduationYear)<start+1))
    .sort((a,b)=>(Number(a.graduationYear??a.spotlightYear??0)-Number(b.graduationYear??b.spotlightYear??0))||a.name.localeCompare(b.name));
}
function coachesPanel(){
  const tools=[
    {tab:'analytics',title:'Analytics',detail:'Game-by-game team metrics, goal highlights, and season rollups.',meta:`${analyticsTrackedGames().length} games with box scores`},
    {tab:'team-efficiency',title:'OER / DER tracker',detail:'Track possessions and points for three practice teams, with saved sessions.',meta:`${(data.teamEfficiencySessions||[]).length} saved sessions`},
    {tab:'opponent',title:'Scouting report',detail:'Opponent pages, current rosters, and player notes.',meta:`${opponentTeams().length} team notebooks`},
    {tab:'live',title:'Stats platform',detail:'Run the live game desk with keyboard-first stat entry.',meta:`${orderedGames().length} scheduled games`},
    {tab:'scan',title:'Edit/Add stats',detail:'Upload a stat sheet or enter a game box score.',meta:`${gameResults().length} completed games`},
    {tab:'deflections',title:'Deflections',detail:'Enter deflections by game and print the season or jersey report.',meta:`${deflectionTotal()} deflections tracked`},
    {tab:'players',title:'Roster',detail:'Manage player records and season totals.',meta:`${data.players.length} St. X players`},
    {tab:'alumni',title:'Alumni tracker',detail:'Maintain graduate profiles, career highlights, and source links.',meta:`${alumniRecords().length} alumni profiles`},
  ].filter(item=>canAdminTab(item.tab));
  return `${currentSession?.isCoachViewer?'<div class="coach-viewer-notice" role="status"><strong>View-only access</strong><span>You can review the Coaches Panel. Controls that change team data are disabled.</span></div>':''}<section class="coach-panel-head"><div><p class="eyebrow">Saint Xavier basketball · Coaches workspace</p><h1>Coaches panel</h1></div><span class="badge gold">${esc(data.season)}</span></section><div class="coach-panel-grid">${tools.map((item,index)=>`<article class="coach-panel-card"><span class="coach-panel-index">${String(index+1).padStart(2,'0')}</span><div><h2>${esc(item.title)}</h2><p>${esc(item.detail)}</p></div><div class="coach-panel-card-foot"><small>${esc(item.meta)}</small><button type="button" class="small" data-coach-target="${item.tab}">Open ${esc(item.title)} →</button></div></article>`).join('')}</div>`;
}
function wetMopHistoryRow(entry,index,isAdmin){const adminControl=isAdmin?`<button type="button" class="small" data-edit-cleaning-log="${esc(entry.id)}">Edit</button><button type="button" class="small danger" data-delete-cleaning-log="${esc(entry.id)}" aria-label="Delete cleaning entry ${index+1}">Delete</button>`:'';const editor=isAdmin?`<tr hidden data-cleaning-editor="${esc(entry.id)}"><td colspan="6"><form class="manager-mop-edit-form" data-cleaning-edit-form="${esc(entry.id)}"><label>Date<input name="date" type="date" value="${esc(entry.date)}" required></label><label>Person<input name="cleanedBy" maxlength="100" value="${esc(entry.cleanedBy)}" required></label><label>Assisted by<input name="assistedBy" maxlength="100" value="${esc(entry.assistedBy||'')}" placeholder="Optional"></label><label>${entry.isAdjustment?'Point change':'Wet mops used'}<input name="wetMops" type="number" min="${entry.isAdjustment?'-100':'0'}" max="100" step="1" value="${entry.wetMops}" required></label><label class="manager-cleaning-notes">${entry.isAdjustment?'Reason':'Notes'}<input name="notes" maxlength="500" value="${esc(entry.notes||'')}"></label><label class="mop-chart-toggle"><input name="countTowardsActual" type="checkbox" ${(entry.countTowardsActual??(entry.isAdjustment?false:entry.countTowardsChart!==false))?'checked':''}> Count this entry toward actual-mop totals</label><input type="hidden" name="isAdjustment" value="${entry.isAdjustment?'true':'false'}"><button class="small">Save changes</button><button type="button" class="small" data-cancel-cleaning-edit="${esc(entry.id)}">Cancel</button></form></td></tr>`:'';return `<tr><td>${esc(formatDisplayDate(entry.date))}</td><td>${esc(entry.cleanedBy)}${entry.isAdjustment?'<small class="mop-adjustment-tag"> · Point adjustment</small>':''}${(entry.countTowardsActual??(entry.isAdjustment?false:entry.countTowardsChart!==false))===false?'<small class="mop-adjustment-tag"> · Excluded from actual totals</small>':''}</td><td>${esc(entry.assistedBy||'—')}</td><td>${entry.wetMops}</td><td>${esc(entry.notes||'—')}</td><td>${adminControl}</td></tr>${editor}`}
function managerWetMopTracker(){
 const logs=Array.isArray(data.courtCleaningLogs)?data.courtCleaningLogs:[],isAdmin=currentSession?.isPrimaryAdmin===true;
 const ordered=logs.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 const dryMopLedger=dryMopCreditLedger(data.dryMopLogs||[]),totals=new Map();for(const entry of logs){const name=String(entry.cleanedBy||'').trim(),key=name.toLocaleLowerCase();if(!name)continue;const person=totals.get(key)||{name,points:0,actualMops:0};person.points+=Number(entry.wetMops)||0;if(entry.countTowardsActual??(entry.isAdjustment?false:entry.countTowardsChart!==false))person.actualMops+=Number(entry.wetMops)||0;totals.set(key,person)}for(const earned of dryMopLedger.people){const key=earned.name.toLocaleLowerCase(),person=totals.get(key)||{name:earned.name,points:0,actualMops:0};person.points+=earned.credits;person.dryMopCredits=earned.credits;totals.set(key,person)}
 const people=[...totals.values()].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name)),max=Math.max(1,...people.map(person=>Math.abs(person.points))),step=84,barWidth=38,baseline=140,plotHeight=94,chartWidth=Math.max(320,people.length*step+36),chartHeight=278;
 const bars=people.map((person,index)=>{const center=26+index*step+barWidth/2,height=Math.max(2,Math.round(Math.abs(person.points)/max*plotHeight)),positive=person.points>=0,top=positive?baseline-height:baseline,words=person.name.trim().split(/\s+/),first=words[0]||'',last=words.slice(1).join(' '),valueY=positive?top-8:top+height+14;return `<g><title>${esc(person.name)}: ${person.points} chart points</title><rect x="${center-barWidth/2}" y="${top}" width="${barWidth}" height="${height}" rx="3" fill="${positive?'#12543F':'#B87914'}"/><text x="${center}" y="${valueY}" text-anchor="middle" class="mop-chart-value">${person.points}</text><text x="${center}" y="263" text-anchor="middle" class="mop-chart-person"><tspan x="${center}">${esc(first)}</tspan>${last?`<tspan x="${center}" dy="13">${esc(last)}</tspan>`:''}</text></g>`}).join('');
 const chart=people.length?`<div class="manager-mop-chart-wrap"><svg class="manager-mop-chart" width="${chartWidth}" height="${chartHeight}" viewBox="0 0 ${chartWidth} ${chartHeight}" role="img" aria-label="Wet-mop chart points by person, including negative scores"><line x1="14" y1="${baseline}" x2="${chartWidth-8}" y2="${baseline}" stroke="#7b8580" stroke-width="1.5"/>${bars}</svg></div>`:`<div class="empty">Log a court cleaning to see the wet-mop points chart.</div>`;
 const wetMopPeople=new Set(logs.map(entry=>String(entry.cleanedBy||'').trim().toLocaleLowerCase()).filter(Boolean)),actualTotal=people.reduce((sum,person)=>sum+person.actualMops,0),actualRows=people.filter(person=>wetMopPeople.has(person.name.toLocaleLowerCase())).sort((a,b)=>b.actualMops-a.actualMops||a.name.localeCompare(b.name)).map(person=>`<tr><td>${esc(person.name)}</td><td>${person.actualMops}</td></tr>`).join('');
 const historyRows=[...ordered.map((entry,index)=>({date:String(entry.date||''),kind:0,index,html:wetMopHistoryRow(entry,index,isAdmin)})),...dryMopLedger.milestones.map((item,index)=>({date:String(item.date||''),kind:1,index,html:`<tr class="mop-dry-credit-history"><td>${esc(formatDisplayDate(item.date))}</td><td>${esc(item.name)}<small class="mop-adjustment-tag"> · Dry-mop milestone</small></td><td>—</td><td>+1 point</td><td>${item.threshold} Completed Dry Mops</td><td><small class="mop-adjustment-tag">Point system only · not wet-mop use</small></td></tr>`}))].sort((a,b)=>b.date.localeCompare(a.date)||a.kind-b.kind||a.index-b.index).map(item=>item.html).join('');
 const adjustments=isAdmin?`<form id="court-cleaning-adjustment-form" class="manager-mop-adjustment"><h2 class="section-title">Adjust Chart Points</h2><p>The chart includes every point change. Use the checkbox to decide whether an adjustment also changes actual-mop totals below.</p><div class="form-grid"><label>Date<input name="date" type="date" value="${new Date().toISOString().slice(0,10)}" required></label><label>Person<input name="cleanedBy" list="wet-mop-people" maxlength="100" required placeholder="Choose or enter a name"><datalist id="wet-mop-people">${[...totals.values()].map(person=>`<option value="${esc(person.name)}">`).join('')}</datalist></label><label>Assisted by<input name="assistedBy" maxlength="100" placeholder="Optional"></label><label>Point change (+ or −)<input name="wetMops" type="number" min="-100" max="100" step="1" value="-1" required></label><label class="manager-cleaning-notes">Reason<input name="notes" maxlength="500" placeholder="Optional reason"></label><label class="mop-chart-toggle"><input name="countTowardsActual" type="checkbox"> Count this adjustment toward actual-mop totals</label><button class="small">Apply point change</button></div></form>`:'';
 return `<section class="panel manager-cleaning"><div class="panel-head"><div><p class="eyebrow">Managers workspace</p><h1>Court Wet-Mop Tracker</h1><p>Track chart points and actual wet-mop usage by person.</p></div><span class="badge gold">${logs.length} entries</span></div><div class="panel-body"><form id="court-cleaning-form" class="form-grid manager-cleaning-form"><label>Date<input name="date" type="date" value="${new Date().toISOString().slice(0,10)}" required></label><label>Cleaned by<input name="cleanedBy" maxlength="100" value="${esc(currentSession?.name||'')}" required></label><label>Assisted by<input name="assistedBy" maxlength="100" placeholder="Optional"></label><label>Wet mops used<input name="wetMops" type="number" min="0" max="100" step="1" value="1" required></label><label class="manager-cleaning-notes">Notes<textarea name="notes" rows="2" maxlength="500" placeholder="Optional cleaning notes"></textarea></label><button class="primary">Save cleaning log</button></form><section class="manager-mop-chart-panel"><h2 class="section-title">Wet-Mop Points by Person</h2><p>Every 5 dry-mop points adds 1 chart point. Milestones appear in Cleaning History and do not count as wet-mop usage.</p>${chart}</section>${adjustments}<section class="manager-mop-actuals"><h2 class="section-title">Actual Wet-Mop Totals</h2><p>Only recorded wet-mop usage appears in these totals. Dry-mop milestones add chart points only.</p><div class="table-wrap"><table><thead><tr><th>Person</th><th>Wet mops used</th></tr></thead><tbody>${actualRows||'<tr><td colspan="2">No cleaning totals recorded yet.</td></tr>'}<tr class="mop-actual-total"><th>Total Actual Mops</th><th>${actualTotal}</th></tr></tbody></table></div></section><h2 class="section-title">Cleaning History</h2><div class="table-wrap"><table><thead><tr><th>Date</th><th>Cleaned by</th><th>Assisted by</th><th>Mops / Points</th><th>Notes</th><th></th></tr></thead><tbody>${historyRows||`<tr><td colspan="6">No court cleanings or dry-mop milestones have been logged yet.</td></tr>`}</tbody></table></div></div></section>`;
}
function dryMopCreditLedger(logs=[]){const byPerson=new Map(),milestones=[];const add=(rawName,points,date)=>{const name=String(rawName||'').trim();if(!name||!points)return;const key=name.toLocaleLowerCase(),person=byPerson.get(key)||{name,points:0,credits:0,remainder:0};person.points+=points;while(person.points+1e-9>=(person.credits+1)*5){person.credits++;milestones.push({name:person.name,threshold:person.credits*5,date})}person.remainder=Number((person.points-person.credits*5).toFixed(1));byPerson.set(key,person)};const chronological=logs.map((entry,index)=>({entry,index})).sort((a,b)=>String(a.entry.date||'').localeCompare(String(b.entry.date||''))||a.index-b.index);for(const {entry} of chronological){const date=String(entry.date||''),cleaner=String(entry.cleanedBy||'').trim(),assistant=String(entry.assistedBy||'').trim();add(cleaner,Number(entry.dryMops)||0,date);if(assistant&&assistant.toLocaleLowerCase()!==cleaner.toLocaleLowerCase())add(assistant,.5,date)}return {people:[...byPerson.values()].sort((a,b)=>a.name.localeCompare(b.name)),milestones}}
function managerDryMopTracker(){
 const logs=Array.isArray(data.dryMopLogs)?data.dryMopLogs:[],isAdmin=currentSession?.isPrimaryAdmin===true,ordered=logs.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))),totals=new Map();
 const addPoints=(name,points)=>{const cleanName=String(name||'').trim();if(!cleanName)return;const key=cleanName.toLocaleLowerCase(),person=totals.get(key)||{name:cleanName,points:0};person.points+=points;totals.set(key,person)};
 for(const entry of logs){addPoints(entry.cleanedBy,Number(entry.dryMops)||0);const assistant=String(entry.assistedBy||'').trim(),cleaner=String(entry.cleanedBy||'').trim();if(assistant&&assistant.toLocaleLowerCase()!==cleaner.toLocaleLowerCase())addPoints(assistant,.5)}
 const people=[...totals.values()].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name)),max=Math.max(1,...people.map(person=>person.points)),step=84,barWidth=38,baseline=194,plotHeight=148,width=Math.max(320,people.length*step+36),height=258,showPoints=value=>Number.isInteger(value)?String(value):value.toFixed(1);
 const bars=people.map((person,index)=>{const x=26+index*step+barWidth/2,h=Math.max(2,Math.round(person.points/max*plotHeight)),top=baseline-h,[first,...rest]=person.name.trim().split(/\s+/);return `<g><title>${esc(person.name)}: ${showPoints(person.points)} points</title><rect x="${x-barWidth/2}" y="${top}" width="${barWidth}" height="${h}" rx="3" fill="#12543F"/><text x="${x}" y="${top-8}" text-anchor="middle" class="mop-chart-value">${showPoints(person.points)}</text><text x="${x}" y="${baseline+22}" text-anchor="middle" class="mop-chart-person"><tspan x="${x}">${esc(first||'')}</tspan>${rest.length?`<tspan x="${x}" dy="13">${esc(rest.join(' '))}</tspan>`:''}</text></g>`}).join('');
 const chart=people.length?`<div class="manager-mop-chart-wrap"><svg class="manager-mop-chart" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Dry-mop points by person; each logged mop is one point and assistance is one half-point"><line x1="14" y1="${baseline}" x2="${width-8}" y2="${baseline}" stroke="#a9b0ab" stroke-width="1"/>${bars}</svg></div>`:'<div class="empty">Log dry-mop use to see the chart.</div>';
 const rows=ordered.map((entry,index)=>{const controls=isAdmin?`<button type="button" class="small" data-edit-dry-mop="${esc(entry.id)}">Edit</button><button type="button" class="small danger" data-delete-dry-mop="${esc(entry.id)}" aria-label="Delete dry-mop entry ${index+1}">Delete</button>`:'';const editor=isAdmin?`<tr hidden data-dry-mop-editor="${esc(entry.id)}"><td colspan="6"><form class="manager-mop-edit-form" data-dry-mop-edit-form="${esc(entry.id)}"><label>Date<input name="date" type="date" value="${esc(entry.date)}" required></label><label>Used by<input name="cleanedBy" maxlength="100" value="${esc(entry.cleanedBy)}" required></label><label>Assisted by<input name="assistedBy" maxlength="100" value="${esc(entry.assistedBy||'')}" placeholder="Optional"></label><label>Dry mops used<input name="dryMops" type="number" min="1" max="100" step="1" value="${entry.dryMops}" required></label><label class="manager-cleaning-notes">Notes<input name="notes" maxlength="500" value="${esc(entry.notes||'')}"></label><button class="small">Save changes</button><button type="button" class="small" data-cancel-dry-mop-edit="${esc(entry.id)}">Cancel</button></form></td></tr>`:'';return `<tr><td>${esc(formatDisplayDate(entry.date))}</td><td>${esc(entry.cleanedBy)}</td><td>${esc(entry.assistedBy||'—')}</td><td>${entry.dryMops}</td><td>${esc(entry.notes||'—')}</td><td>${controls}</td></tr>${editor}`}).join('');
 return `<section class="panel manager-cleaning"><div class="panel-head"><div><p class="eyebrow">Managers workspace</p><h1>Dry Mop Tracker</h1><p>Each dry mop is 1 point; assisting adds 0.5 point.</p></div><span class="badge gold">${logs.length} entries</span></div><div class="panel-body"><form id="dry-mop-form" class="form-grid manager-cleaning-form"><label>Date<input name="date" type="date" value="${new Date().toISOString().slice(0,10)}" required></label><label>Used by<input name="cleanedBy" maxlength="100" value="${esc(currentSession?.name||'')}" required></label><label>Assisted by<input name="assistedBy" maxlength="100" placeholder="Optional"></label><label>Dry mops used<input name="dryMops" type="number" min="1" max="100" step="1" value="1" required></label><label class="manager-cleaning-notes">Notes<textarea name="notes" rows="2" maxlength="500" placeholder="Optional notes"></textarea></label><button class="primary">Save dry-mop log</button></form><section class="manager-mop-chart-panel"><h2 class="section-title">Dry Mops by Person</h2>${chart}</section><h2 class="section-title">Dry-Mop History</h2><div class="table-wrap"><table><thead><tr><th>Date</th><th>Used by</th><th>Assisted by</th><th>Dry mops</th><th>Notes</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="6">No dry-mop entries have been logged yet.</td></tr>'}</tbody></table></div></div></section>`;
}
function managersPortal(){
 const programs=[{key:'wetmops',title:'Wet Mop Tracker',detail:'Log court cleanings, edit entries as BKBadmin, and compare chart points with actual totals.',meta:`${(data.courtCleaningLogs||[]).length} cleaning entries`},{key:'drymops',title:'Dry Mop Tracker',detail:'Record dry-mop use and view the chart by person.',meta:`${(data.dryMopLogs||[]).length} dry-mop entries`},{key:'tigershooting',title:'Tiger Shooting',detail:'Track 2- and 3-point makes at the left-side Banner and right-side Videoboard from two iPads. Finish to combine scores against the 225-point goal.',meta:'Two-side score tracker · Goal 225'}];
 if(managerProgram==='tigershooting')return managerTigerShooting();
 if(managerProgram==='wetmops')return `<div class="coach-tool-top"><button type="button" class="small" data-manager-home>← Managers programs</button><span class="badge gold">${esc(data.season)}</span></div>${managerWetMopTracker()}`;
 if(managerProgram==='drymops')return `<div class="coach-tool-top"><button type="button" class="small" data-manager-home>← Managers programs</button><span class="badge gold">${esc(data.season)}</span></div>${managerDryMopTracker()}`;
 managerProgram='home';
 return `<section class="coach-panel-head"><div><p class="eyebrow">Saint Xavier basketball · Managers workspace</p><h1>Managers panel</h1></div><span class="badge gold">${esc(data.season)}</span></section><div class="coach-panel-grid">${programs.map((program,index)=>`<article class="coach-panel-card"><span class="coach-panel-index">${String(index+1).padStart(2,'0')}</span><div><h2>${esc(program.title)}</h2><p>${esc(program.detail)}</p></div><div class="coach-panel-card-foot"><small>${esc(program.meta)}</small><button type="button" class="small" data-manager-target="${program.key}">Open ${esc(program.title)} →</button></div></article>`).join('')}</div>`;
}
function managerTigerShooting(){
 const selected=managerTigerSessions.find(item=>item.id===managerTigerSessionId)||managerTigerSessions.find(item=>item.status==='active')||managerTigerSessions[0];if(selected)managerTigerSessionId=selected.id;
 const left=Number(selected?.scores?.left)||0,right=Number(selected?.scores?.right)||0,total=left+right,finished=selected?.status==='finished';
 const result=selected?.result;
 return `<div class="coach-tool-top"><button type="button" class="small" data-manager-home>Managers programs</button><span class="badge gold">Tiger Shooting</span></div><section class="panel tiger-shooting"><div class="panel-head"><div><p class="eyebrow">Managers workspace · Two iPads</p><h1>Tiger Shooting</h1><p>Record every made shot from both sides. A make is worth 2 or 3 points.</p></div><button type="button" class="small" id="tiger-shooting-refresh">Refresh sessions</button></div><div class="panel-body"><div class="tiger-shooting-setup"><form id="tiger-shooting-create" class="tiger-create-form"><label>New shooting session<input name="label" maxlength="80" placeholder="e.g. Tuesday practice"></label><button class="primary">Start new session</button></form><label class="tiger-session-select">Choose session<select id="tiger-shooting-session">${managerTigerSessions.map(item=>`<option value="${esc(item.id)}" ${item.id===selected?.id?'selected':''}>${esc(item.label)} · ${item.status==='finished'?'Finished':'Active'}</option>`).join('')||'<option value="">No sessions yet</option>'}</select></label>${currentSession?.isPrimaryAdmin?'<button type="button" class="small danger" id="tiger-shooting-delete">Delete session</button>':''}<p class="tiger-sync-note" id="tiger-shooting-sync" role="status">${selected?'Scores sync between iPads automatically.':'Start a session, then open it on both iPads.'}</p></div>${selected?`<div class="tiger-score-summary"><div><span>Left side · Banner</span><strong id="tiger-left-total">${left}</strong></div><b>+</b><div><span>Right side · Videoboard</span><strong id="tiger-right-total">${right}</strong></div><b>=</b><div class="tiger-combined"><span>Combined</span><strong id="tiger-combined-total">${total}</strong></div><div class="tiger-goal-progress"><span>Goal: 225</span><div><i id="tiger-goal-fill" style="width:${Math.min(100,total/225*100)}%"></i></div></div></div><section class="tiger-entry-panel"><div class="tiger-side-tabs" role="group" aria-label="Choose the side assigned to this iPad"><button type="button" data-tiger-side="left" aria-pressed="${managerTigerSide==='left'}" class="${managerTigerSide==='left'?'active':''}">This iPad: Left side · Banner</button><button type="button" data-tiger-side="right" aria-pressed="${managerTigerSide==='right'}" class="${managerTigerSide==='right'?'active':''}">This iPad: Right side · Videoboard</button></div><div class="tiger-active-side"><div><span id="tiger-active-side-label">${managerTigerSide==='left'?'Left side · Banner':'Right side · Videoboard'}</span><strong id="tiger-active-score">${managerTigerSide==='left'?left:right}</strong></div>${finished?'<p class="tiger-finished-note">This session is finished. Start a new one to keep scoring.</p>':`<div class="tiger-shot-buttons"><button type="button" data-tiger-shot="2" aria-label="Add 2 points">+2</button><button type="button" data-tiger-shot="3" aria-label="Add 3 points">+3</button></div>`}</div></section><div class="tiger-finish-row"><span>Each iPad updates its side as you shoot.</span><button type="button" class="primary" id="tiger-shooting-finish" ${finished?'disabled':''}>Finish and combine scores</button></div>${result?`<p class="tiger-last-result">Last result: ${result.total} points · ${result.hitGoal?'Goal reached':'Goal not reached'} (225)</p>`:''}`:'<div class="empty tiger-empty">Create a session above. Open that same session on both iPads; assign one to the left-side Banner and one to the right-side Videoboard.</div>'}</div></section><div class="tiger-result-backdrop" id="tiger-result-modal" hidden><section class="tiger-result-card" role="dialog" aria-modal="true" aria-labelledby="tiger-result-title"><button type="button" class="tiger-result-close" id="tiger-result-close" aria-label="Close result">×</button><div class="tiger-result-burst" aria-hidden="true">${(result?.hitGoal)?'★':'🏀'}</div><p class="eyebrow">${selected?.label?esc(selected.label):'Tiger Shooting'}</p><h2 id="tiger-result-title">${(result?.hitGoal)?'Goal reached!':'Keep shooting!'}</h2><p class="tiger-result-total"><strong id="tiger-result-total">${result?.total??total}</strong><span> / 225 points</span></p><div class="tiger-result-breakdown"><span>Left side · Banner <b id="tiger-result-left">${result?.left??left}</b></span><span>Right side · Videoboard <b id="tiger-result-right">${result?.right??right}</b></span></div><p id="tiger-result-message">${(result?.hitGoal)?'The Tigers hit the target. Great work!':`${Math.max(0,225-(result?.total??total))} points short of the goal. Bring it next round!`}</p><button type="button" class="primary" id="tiger-result-done">Done</button></section></div>`;
}
async function refreshTigerShooting(renderUI=false){try{const previous=managerTigerSessions,previousSelected=previous.find(item=>item.id===managerTigerSessionId),result=await api('/api/tiger-shooting','GET',undefined,{networkOnly:true});managerTigerSessions=result.sessions||[];if(!managerTigerSessions.some(item=>item.id===managerTigerSessionId))managerTigerSessionId=managerTigerSessions.find(item=>item.status==='active')?.id||managerTigerSessions[0]?.id||'';const selected=managerTigerSessions.find(item=>item.id===managerTigerSessionId),sessionListChanged=previous.length!==managerTigerSessions.length||previousSelected?.status!==selected?.status;if(page()==='managers'&&managerProgram==='tigershooting'&&(renderUI||sessionListChanged)){render();return}if(selected&&page()==='managers'&&managerProgram==='tigershooting'){const left=Number(selected.scores?.left)||0,right=Number(selected.scores?.right)||0,total=left+right;for(const [id,value] of [['tiger-left-total',left],['tiger-right-total',right],['tiger-combined-total',total],['tiger-active-score',managerTigerSide==='left'?left:right]]){const node=document.getElementById(id);if(node)node.textContent=String(value)}const fill=document.getElementById('tiger-goal-fill');if(fill)fill.style.width=`${Math.min(100,total/225*100)}%`}}catch(error){const node=document.getElementById('tiger-shooting-sync');if(node)node.textContent=`Unable to sync right now: ${error.message}`}}
function analyticsPortal(){return `<div class="coach-tool-top"><a class="small analytics-back-link" href="#coaches">← Coaches panel</a><span class="badge gold">${esc(data.season)}</span></div>${teamAnalytics()}`}
function coachesPortal(){
 if(adminTab==='coaches')return coachesPanel();
 return `<div class="coach-tool-top"><button type="button" class="small" data-coach-home>← Coaches panel</button><span class="badge gold">${esc(data.season)}</span></div>${adminContent()}`;
}
const analyticsGoalDefaults={oer:1,fg:50,three:40,ft:73,ptr:55,assists:16,toRate:15,defOer:1,oppFg:40,oppThree:33,forcedTurnovers:15,steals:8,blocks:4,offReboundRate:33,defRebounds:25,totalRebounds:35,reboundMargin:0};
const analyticsGoalLabels={oer:'OER minimum',fg:'Field goal % minimum',three:'3-point % minimum',ft:'Free throw % minimum',ptr:'Paint points % minimum',assists:'Assists minimum',toRate:'Turnover rate maximum',defOer:'Opponent OER maximum',oppFg:'Opponent FG % maximum',oppThree:'Opponent 3-point % maximum',forcedTurnovers:'Forced turnovers minimum',steals:'Steals minimum',blocks:'Blocks minimum',offReboundRate:'Offensive rebound % minimum',defRebounds:'Defensive rebounds minimum',totalRebounds:'Total rebounds minimum',reboundMargin:'Rebound margin minimum'};
function analyticsGoals(){return {...analyticsGoalDefaults,...(data.teamAnalyticsGoals||{})}}
function analyticsTrackedGames(){return orderedGames().filter(game=>game&&typeof game==='object'&&!game.practiceGame&&!game.testSampleStats&&((game.livePlays||[]).length>0||[game.playerStats,game.opponentPlayerStats].some(stats=>stats&&Object.values(stats).some(line=>line&&Object.values(line).some(value=>value!=null&&value!==''&&Number.isFinite(Number(value))))))).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')))}
function analyticsTotals(stats={}){return Object.values(stats||{}).reduce((total,line)=>{for(const key of ['points','fgm','fga','tpm','tpa','ftm','fta','offensiveRebounds','defensiveRebounds','rebounds','assists','turnovers','steals','blocks'])total[key]+=Number(line?.[key]||0);return total},{points:0,fgm:0,fga:0,tpm:0,tpa:0,ftm:0,fta:0,offensiveRebounds:0,defensiveRebounds:0,rebounds:0,assists:0,turnovers:0,steals:0,blocks:0})}
function analyticsPaint(game,side){const enhanced=game.enhancedScoring||{},candidates=side==='stx'?(game.location==='Away'?[enhanced.visitor,enhanced.stx,enhanced.away]:[enhanced.stx,enhanced.home,enhanced.visitor]):(game.location==='Away'?[enhanced.home,enhanced.opponent,enhanced.stx]:[enhanced.opponent,enhanced.visitor,enhanced.away]);for(const item of candidates)for(const key of ['pointsInPaint','paint','paintPoints'])if(item?.[key]!=null&&Number.isFinite(Number(item[key])))return Number(item[key]);return null}
function analyticsGameValues(game){const stx=analyticsTotals(game.playerStats),opp=analyticsTotals(game.opponentPlayerStats),points=game.points!=null&&game.points!==''&&Number.isFinite(Number(game.points))?Number(game.points):stx.points,oppPoints=game.opponentPoints!=null&&game.opponentPoints!==''&&Number.isFinite(Number(game.opponentPoints))?Number(game.opponentPoints):opp.points,possRaw=stx.fga+.44*stx.fta-stx.offensiveRebounds+stx.turnovers,oppPossRaw=opp.fga+.44*opp.fta-opp.offensiveRebounds+opp.turnovers,poss=possRaw>0?Math.round(possRaw):null,oppPoss=oppPossRaw>0?Math.round(oppPossRaw):null,paint=analyticsPaint(game,'stx'),orbDenom=stx.offensiveRebounds+opp.defensiveRebounds;return {possessions:poss,oer:poss?points/poss:null,fg:stx.fga?100*stx.fgm/stx.fga:null,three:stx.tpa?100*stx.tpm/stx.tpa:null,ft:stx.fta?100*stx.ftm/stx.fta:null,ptr:paint!=null&&points?100*paint/points:null,assists:stx.assists,toRate:poss?100*stx.turnovers/poss:null,defOer:oppPoss?oppPoints/oppPoss:null,oppFg:opp.fga?100*opp.fgm/opp.fga:null,oppThree:opp.tpa?100*opp.tpm/opp.tpa:null,forcedTurnovers:opp.turnovers,steals:stx.steals,blocks:stx.blocks,offReboundRate:orbDenom?100*stx.offensiveRebounds/orbDenom:null,defRebounds:stx.defensiveRebounds,totalRebounds:stx.rebounds||stx.offensiveRebounds+stx.defensiveRebounds,reboundMargin:(stx.rebounds||stx.offensiveRebounds+stx.defensiveRebounds)-(opp.rebounds||opp.offensiveRebounds+opp.defensiveRebounds),_raw:{stx,opp,points,oppPoints,possRaw,oppPossRaw,paint}}}
const analyticsMetricDefs=[{key:'possessions',label:'POSSESSIONS',format:'int',aggregate:'total'},{section:'OFFENSE'},{key:'oer',label:'OER',format:'decimal',goal:'oer',direction:'min',aggregate:'oer'},{key:'fg',label:'FG',format:'percent',goal:'fg',direction:'min',aggregate:'fg'},{key:'three',label:'3FG',format:'percent',goal:'three',direction:'min',aggregate:'three'},{key:'ft',label:'FT',format:'percent',goal:'ft',direction:'min',aggregate:'ft'},{key:'ptr',label:'PTR · points in paint / team points',format:'percent',goal:'ptr',direction:'min',aggregate:'ptr'},{key:'assists',label:'Assists',format:'int',goal:'assists',direction:'min',aggregate:'average'},{key:'toRate',label:'TO Rate',format:'percent',goal:'toRate',direction:'max',aggregate:'toRate'},{section:'DEFENSE'},{key:'defOer',label:'Opponent OER',format:'decimal',goal:'defOer',direction:'max',aggregate:'defOer'},{key:'oppFg',label:'Opponent FG',format:'percent',goal:'oppFg',direction:'max',aggregate:'oppFg'},{key:'oppThree',label:'Opponent 3FG',format:'percent',goal:'oppThree',direction:'max',aggregate:'oppThree'},{key:'forcedTurnovers',label:'Forced turnovers',format:'int',goal:'forcedTurnovers',direction:'min',aggregate:'average'},{key:'steals',label:'Steals',format:'int',goal:'steals',direction:'min',aggregate:'average'},{key:'blocks',label:'Blocks',format:'int',goal:'blocks',direction:'min',aggregate:'average'},{section:'REBOUNDING'},{key:'offReboundRate',label:'Off Reb %',format:'percent',goal:'offReboundRate',direction:'min',aggregate:'offReboundRate'},{key:'defRebounds',label:'Defensive rebounds',format:'int',goal:'defRebounds',direction:'min',aggregate:'average'},{key:'totalRebounds',label:'Total rebounds',format:'int',goal:'totalRebounds',direction:'min',aggregate:'average'},{key:'reboundMargin',label:'Rebound margin',format:'signed',goal:'reboundMargin',direction:'min',aggregate:'average'}];
function analyticsFormat(value,format){if(value==null||!Number.isFinite(Number(value)))return '—';if(format==='percent')return `${Math.round(value)}%`;if(format==='decimal')return Number(value).toFixed(2);if(format==='signed')return `${value>0?'+':''}${Math.round(value)}`;return String(Math.round(value))}
function analyticsSeasonValue(games,key,aggregate){const vals=games.map(game=>game[key]).filter(value=>value!=null&&Number.isFinite(Number(value)));if(!vals.length)return null;if(aggregate==='total')return vals.reduce((sum,value)=>sum+Number(value),0);if(aggregate==='average')return vals.reduce((sum,value)=>sum+Number(value),0)/vals.length;const sum=field=>games.reduce((total,game)=>total+Number(game._raw?.[field]||0),0),rate=(made,attempted)=>attempted?made/attempted*100:null,stxPoss=games.reduce((total,game)=>total+(game._raw?.possRaw>0?game._raw.possRaw:0),0),oppPoss=games.reduce((total,game)=>total+(game._raw?.oppPossRaw>0?game._raw.oppPossRaw:0),0);switch(aggregate){case'oer':return stxPoss?sum('points')/stxPoss:null;case'defOer':return oppPoss?sum('oppPoints')/oppPoss:null;case'fg':return rate(sumStat(games,'stx','fgm'),sumStat(games,'stx','fga'));case'three':return rate(sumStat(games,'stx','tpm'),sumStat(games,'stx','tpa'));case'ft':return rate(sumStat(games,'stx','ftm'),sumStat(games,'stx','fta'));case'oppFg':return rate(sumStat(games,'opp','fgm'),sumStat(games,'opp','fga'));case'oppThree':return rate(sumStat(games,'opp','tpm'),sumStat(games,'opp','tpa'));case'toRate':return stxPoss?sumStat(games,'stx','turnovers')/stxPoss*100:null;case'offReboundRate':{const orb=sumStat(games,'stx','offensiveRebounds'),denom=orb+sumStat(games,'opp','defensiveRebounds');return denom?orb/denom*100:null}case'ptr':{const points=sum('points'),paint=games.reduce((total,game)=>total+Number(game._raw?.paint||0),0);return points?paint/points*100:null}default:return vals.reduce((total,value)=>total+Number(value),0)/vals.length}}
function teamEfficiencyRate(points,possessions){const p=Number(points),n=Number(possessions);return Number.isFinite(p)&&Number.isFinite(n)&&n>0?p/n:null}
function teamEfficiencyMetrics(session,index){const teams=Array.isArray(session?.teams)?session.teams:[],team=teams[index];if(!team)return {oer:null,der:null,turnoverRate:null,opponentPoints:null,opponentPossessions:null,hasOpponents:false};const opponents=teams.filter((_,i)=>i!==index),opponentPossessions=opponents.reduce((total,item)=>total+Number(item.possessions||0),0),opponentPoints=opponents.reduce((total,item)=>total+Number(item.points||0),0);return {oer:teamEfficiencyRate(team.points,team.possessions),der:opponents.length?teamEfficiencyRate(opponentPoints,opponentPossessions):null,turnoverRate:teamEfficiencyRate(team.turnovers||0,team.possessions),opponentPoints,opponentPossessions,hasOpponents:opponents.length>0}}
function teamEfficiencySessions(){return Array.isArray(data.teamEfficiencySessions)?data.teamEfficiencySessions:[]}
function mergeTeamEfficiencyPending(remote,pending){const merged=structuredClone(remote),sessions=new Map((merged.teamEfficiencySessions||[]).map(session=>[session.id,session]));for(const id of pending?.deletedIds||[])sessions.delete(id);for(const session of pending?.upserts||[])sessions.set(session.id,structuredClone(session));merged.teamEfficiencySessions=[...sessions.values()];return merged}
function updateTeamEfficiencyPending(previous,next){const pending=teamEfficiencyOfflinePending||{upserts:[],deletedIds:[]},upserts=new Map((pending.upserts||[]).map(session=>[session.id,session])),deleted=new Set(pending.deletedIds||[]),before=new Map((previous||[]).map(session=>[session.id,session])),after=new Map((next||[]).map(session=>[session.id,session]));for(const[id,session]of before)if(!after.has(id)){upserts.delete(id);deleted.add(id)}for(const[id,session]of after){const old=before.get(id);if(!old||JSON.stringify(old)!==JSON.stringify(session)){const updated={...session,modifiedAt:new Date().toISOString()};after.set(id,updated);upserts.set(id,updated);deleted.delete(id)}}return {upserts:[...upserts.values()],deletedIds:[...deleted],savedAt:Date.now()}}
function teamEfficiencySelected(){const selected=teamEfficiencySessions().find(session=>session.id===teamEfficiencySessionId)||teamEfficiencySessions().slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt)))[0]||null;teamEfficiencySessionId=selected?.id||'';return selected}
function teamEfficiencyDateLabel(value){return formatDisplayDate(value)}
function createTeamEfficiencySession(date,label,teamCount){const count=Number(teamCount);if(!Number.isInteger(count)||count<1||count>3)throw Error('Choose 1, 2, or 3 teams');return {id:uid(),date,label:String(label||'').trim()||`Session ${teamEfficiencySessions().filter(item=>item.date===date).length+1}`,createdAt:new Date().toISOString(),teams:Array.from({length:count},(_,index)=>({id:`team-${index+1}`,name:`Team ${index+1}`,points:0,possessions:0,turnovers:0}))}}
function teamEfficiencyMenu(session,sessions,today){
 const savedPicker=sessions.length?`<label>Saved session<select id="team-efficiency-session">${sessions.map(item=>`<option value="${esc(item.id)}" ${item.id===session?.id?'selected':''}>${esc(teamEfficiencyDateLabel(item.date))} · ${esc(item.label||'Team session')} · ${item.teams.length} team${item.teams.length===1?'':'s'}</option>`).join('')}</select></label>`:'';
 const editForm=session?`<form id="team-efficiency-edit" class="efficiency-edit-session"><input type="hidden" name="id" value="${esc(session.id)}"><div class="efficiency-edit-fields"><label>Session date<input name="date" type="date" value="${esc(session.date)}" required></label><label>Session name<input name="label" maxlength="60" value="${esc(session.label||'')}" placeholder="Practice, scrimmage, etc."></label><label>Teams<select name="teamCount">${[1,2,3].map(count=>`<option value="${count}" ${session.teams.length===count?'selected':''}>${count} team${count===1?'':'s'}</option>`).join('')}</select></label></div><div class="efficiency-team-name-fields">${session.teams.map((team,index)=>`<label>Team ${index+1} name<input name="teamName${index}" maxlength="40" value="${esc(team.name)}" required></label>`).join('')}</div><button type="submit" class="small primary">Save session settings</button></form><button type="button" class="small danger efficiency-delete-session" id="team-efficiency-delete">Delete this session</button>`:'<p class="subtext">Create a session to start editing its settings.</p>';
 const newForm=`<details class="efficiency-new-session-menu"><summary>New session</summary><form id="team-efficiency-new" class="efficiency-new-session"><label>Session date<input name="date" type="date" value="${today}" required></label><label>Session name<input name="label" maxlength="60" placeholder="Practice, scrimmage, etc."></label><label>Teams<select name="teamCount"><option value="1">1 team</option><option value="2" selected>2 teams</option><option value="3">3 teams</option></select></label><button class="primary">Create session</button></form></details>`;
 return `<details class="efficiency-tools-menu"><summary aria-label="Open session settings" title="Session and team settings"><span></span><span></span><span></span></summary><div class="efficiency-tools-dropdown"><h3>Session settings</h3>${savedPicker}${editForm}${newForm}</div></details>`;
}
function teamEfficiencyFullscreenButton(){return `<button type="button" class="small efficiency-fullscreen-toggle" id="team-efficiency-fullscreen-toggle" aria-pressed="${teamEfficiencyFullscreen}">${teamEfficiencyFullscreen?'Exit full screen':'Full screen'}</button>`}
function teamEfficiencyTracker(){const sessions=teamEfficiencySessions().slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt))),session=teamEfficiencySelected(),today=new Date().toISOString().slice(0,10),menu=teamEfficiencyMenu(session,sessions,today),fullscreen=teamEfficiencyFullscreenButton();if(!session)return `<section class="team-efficiency"><div class="panel-head"><div><p class="eyebrow">Coaches workspace</p><h2>Team OER / DER Tracker</h2><p>Track possessions, points, and turnovers for 1–3 teams. No rosters needed.</p></div><div class="efficiency-header-actions">${fullscreen}${menu}</div></div><div class="panel-body"><div class="empty">Open the menu to create your first efficiency session.</div></div></section>`;const teamCards=session.teams.map((team,index)=>{const {oer,der,turnoverRate,opponentPoints,opponentPossessions,hasOpponents}=teamEfficiencyMetrics(session,index);return `<article class="efficiency-team"><div class="efficiency-team-heading"><strong>${esc(team.name)}</strong><span class="efficiency-team-index">Team ${index+1}</span></div><div class="efficiency-score-row efficiency-points-row"><span class="efficiency-label">Points</span><strong>${Number(team.points)||0}</strong><div class="efficiency-points-controls"><div class="efficiency-stepper"><button type="button" class="efficiency-add" data-efficiency-points="${index}" data-delta="1" aria-label="Add 1 point to ${esc(team.name)}">+1</button><button type="button" class="efficiency-add" data-efficiency-points="${index}" data-delta="2" aria-label="Add 2 points to ${esc(team.name)}">+2</button><button type="button" class="efficiency-add" data-efficiency-points="${index}" data-delta="3" aria-label="Add 3 points to ${esc(team.name)}">+3</button></div><div class="efficiency-stepper"><button type="button" data-efficiency-points="${index}" data-delta="-1" aria-label="Remove 1 point from ${esc(team.name)}">−1</button><button type="button" data-efficiency-points="${index}" data-delta="-2" aria-label="Remove 2 points from ${esc(team.name)}">−2</button><button type="button" data-efficiency-points="${index}" data-delta="-3" aria-label="Remove 3 points from ${esc(team.name)}">−3</button></div></div></div><div class="efficiency-score-row"><span class="efficiency-label">Turnovers</span><strong>${Number(team.turnovers)||0}</strong><div class="efficiency-stepper"><button type="button" data-efficiency-turnover="${index}" data-delta="-1" aria-label="Remove a turnover from ${esc(team.name)}">−</button><button type="button" class="efficiency-add" data-efficiency-turnover="${index}" data-delta="1" aria-label="Add a turnover to ${esc(team.name)}">+</button></div></div><div class="efficiency-score-row"><span class="efficiency-label">Possessions</span><strong>${Number(team.possessions)||0}</strong><div class="efficiency-stepper"><button type="button" data-efficiency-possession="${index}" data-delta="-1" aria-label="Remove a possession from ${esc(team.name)}">−</button><button type="button" class="efficiency-add" data-efficiency-possession="${index}" data-delta="1" aria-label="Add a possession to ${esc(team.name)}">+</button></div></div><div class="efficiency-rates"><div><small>OER · Points ÷ possessions</small><strong>${oer==null?'—':oer.toFixed(2)}</strong></div><div><small>DER · ${hasOpponents?'Other teams’ points ÷ their possessions':'Unavailable · add another team'}</small><strong>${der==null?'—':der.toFixed(2)}</strong><span>${opponentPossessions?`${opponentPoints} pts / ${opponentPossessions} poss allowed`:''}</span></div></div><div class="efficiency-turnover-rate"><span>Turnover rate</span><strong>${turnoverRate==null?'—':`${(turnoverRate*100).toFixed(1)}%`}</strong><small>Turnovers ÷ possessions</small></div></article>`}).join('');return `<section class="team-efficiency"><div class="panel-head"><div><p class="eyebrow">Coaches workspace</p><h2>Team OER / DER Tracker</h2><p>${session.teams.length} team${session.teams.length===1?'':'s'} · ${esc(teamEfficiencyDateLabel(session.date))} · ${esc(session.label||'Team session')}</p></div><div class="efficiency-header-actions">${fullscreen}${menu}</div></div><div class="panel-body"><p class="efficiency-formula-note"><strong>OER</strong> = team points ÷ its possessions. <strong>DER</strong> = points scored by the other selected teams ÷ their combined possessions. <strong>Turnover rate</strong> = turnovers ÷ possessions. DER is unavailable for one-team sessions.</p><div class="efficiency-team-grid">${teamCards}</div></div></section>`}
function saveTeamEfficiency(next){const previous=data?.teamEfficiencySessions||[];teamEfficiencyOfflinePending=updateTeamEfficiencyPending(previous,next.teamEfficiencySessions||[]);data=next;render();teamEfficiencyQueuedSnapshot=structuredClone(next);offlineWrite(teamEfficiencyPendingKey,teamEfficiencyOfflinePending).then(ok=>{if(!ok)toast('Could not save OER/DER changes on this device')});startTeamEfficiencySaveQueue();return teamEfficiencySaveQueue}
function startTeamEfficiencySaveQueue(){if(teamEfficiencySaveRunning||teamEfficiencySyncing)return teamEfficiencySaveQueue;teamEfficiencySaveRunning=true;teamEfficiencySaveQueue=teamEfficiencySaveQueue.catch(()=>{}).then(async()=>{while(teamEfficiencyQueuedSnapshot){const snapshot=teamEfficiencyQueuedSnapshot;teamEfficiencyQueuedSnapshot=null;if(!navigator.onLine){await offlineWrite(teamEfficiencyPendingKey,teamEfficiencyOfflinePending);offlineSyncPending=true;updateConnectivityBadge();toast('OER/DER saved on this iPad · it will sync when online');break}const ok=await save(snapshot,{renderUI:false,notify:false,keepOptimistic:true});if(!ok){await offlineWrite(teamEfficiencyPendingKey,teamEfficiencyOfflinePending);offlineSyncPending=true;updateConnectivityBadge();toast(navigator.onLine?'OER/DER is saved locally · sync will retry':'OER/DER saved on this iPad · it will sync when online');break}if(!teamEfficiencyQueuedSnapshot){teamEfficiencyOfflinePending=null;await offlineRemove(teamEfficiencyPendingKey);offlineSyncPending=Boolean(await offlineRead(offlinePendingKey));updateConnectivityBadge()}}}).finally(()=>{teamEfficiencySaveRunning=false;if(teamEfficiencyQueuedSnapshot&&navigator.onLine)startTeamEfficiencySaveQueue()});return teamEfficiencySaveQueue}
async function syncOfflineTeamEfficiency(){if(!navigator.onLine||teamEfficiencySyncing)return;if(teamEfficiencySaveRunning){await teamEfficiencySaveQueue.catch(()=>{});if(teamEfficiencySaveRunning)return}const pending=teamEfficiencyOfflinePending||await offlineRead(teamEfficiencyPendingKey);if(!pending)return;teamEfficiencySyncing=true;offlineSyncing=true;updateConnectivityBadge();try{const remote=await api('/api/data','GET',undefined,{networkOnly:true}),merged=mergeTeamEfficiencyPending(remote,pending);await api('/api/data','PUT',merged);const latestPending=teamEfficiencyOfflinePending;if(latestPending&&JSON.stringify(latestPending)!==JSON.stringify(pending)){const mergedLatest=mergeTeamEfficiencyPending(merged,latestPending);data={...data,teamEfficiencySessions:mergedLatest.teamEfficiencySessions};teamEfficiencyQueuedSnapshot=structuredClone(data)}else{teamEfficiencyOfflinePending=null;await offlineRemove(teamEfficiencyPendingKey);data={...data,teamEfficiencySessions:merged.teamEfficiencySessions}}offlineSyncPending=Boolean(await offlineRead(offlinePendingKey));if(['admin','coaches'].includes(page())&&adminTab==='team-efficiency')render();if(!teamEfficiencyQueuedSnapshot)toast('OER/DER changes synced')}catch(error){offlineSyncPending=true;await offlineWrite(teamEfficiencyPendingKey,teamEfficiencyOfflinePending||pending);toast(`OER/DER changes remain saved on this iPad: ${error.message}`)}finally{offlineSyncing=false;teamEfficiencySyncing=false;updateConnectivityBadge();if(teamEfficiencyQueuedSnapshot&&navigator.onLine)startTeamEfficiencySaveQueue()}}
async function pollTeamEfficiency(){if(teamEfficiencyPollBusy||!navigator.onLine||document.visibilityState!=='visible'||!siteAuthenticated||!data||!['admin','coaches'].includes(page())||adminTab!=='team-efficiency'||teamEfficiencySaveRunning||teamEfficiencyQueuedSnapshot||teamEfficiencySyncing||teamEfficiencyOfflinePending)return;teamEfficiencyPollBusy=true;try{const remote=await api('/api/data','GET',undefined,{networkOnly:true}),sessions=Array.isArray(remote.teamEfficiencySessions)?remote.teamEfficiencySessions:[];if(JSON.stringify(sessions)!==JSON.stringify(data.teamEfficiencySessions||[])){data={...data,teamEfficiencySessions:sessions};teamEfficiencySelected();render()}}catch{}finally{teamEfficiencyPollBusy=false}}
setInterval(pollTeamEfficiency,5000);
function sumStat(games,team,key){return games.reduce((total,game)=>total+Number(game._raw?.[team]?.[key]||0),0)}
function teamAnalyticsEditor(){const goals=analyticsGoals();return `<details class="analytics-goal-settings"><summary>Edit goal targets</summary><form id="team-analytics-goals-form"><div class="analytics-goal-grid">${Object.entries(analyticsGoalLabels).map(([key,label])=>`<label>${esc(label)}<input name="${key}" type="number" min="0" step="${key==='oer'||key==='defOer'?'0.01':'1'}" value="${esc(goals[key])}" required></label>`).join('')}</div><button class="small primary">Save goal targets</button></form></details>`}
function teamAnalytics(){
  const tracked=analyticsTrackedGames(),goals=analyticsGoals(),fmt=(value,format)=>analyticsFormat(value,format);
  if(teamAnalyticsGameId&&!tracked.some(game=>game.id===teamAnalyticsGameId))teamAnalyticsGameId='';
  const selected=tracked.find(game=>game.id===teamAnalyticsGameId)||null;
  const visible=selected?[selected]:tracked;
  const games=tracked.map(game=>({game,...analyticsGameValues(game)}));
  const visibleGames=games.filter(item=>!selected||item.game.id===selected.id);
  const opponent=game=>String(game?.opponent||game?.opponentName||opponentTeams().find(team=>team.id===game?.opponentTeamId)?.name||'Opponent');
  if(!tracked.length)return `<section class="panel team-analytics"><div class="panel-head"><div><p class="eyebrow">Coaches workspace</p><h2>Season Team Analytics &amp; Goals Tracker</h2><p>Game-by-game team metrics with editable goal targets.</p></div></div><div class="panel-body"><div class="empty"><strong>No team box scores tracked yet.</strong><br>Log or finalize a game in the stats tracker to generate this table.<br><button type="button" class="small" data-coach-target="live">Open stats tracker →</button></div>${teamAnalyticsEditor()}</div></section>`;
  const met=(item,key,format)=>fmt(item[key],format);
  const header=`<thead><tr><th class="analytics-metric-label">Team metric</th>${visible.map(game=>`<th><span>${esc(opponent(game))}</span><small>${esc(game.date?formatDisplayDate(game.date):'Date unavailable')}</small></th>`).join('')}<th class="analytics-season-col">Season Avg / Total</th></tr></thead>`;
  const rows=analyticsMetricDefs.map(def=>{
    if(def.section)return `<tr class="analytics-section"><th colspan="${visible.length+2}">${esc(def.section)}</th></tr>`;
    const targetValue=goals[def.goal],targetLabel=def.format==='decimal'?Number(targetValue).toFixed(1):targetValue;
    const label=def.goal?`${def.label} · ${def.direction==='min'?'≥':'≤'} ${targetLabel}${def.format==='percent'?'%':''}`:def.label;
    const season=analyticsSeasonValue(games.filter(item=>gameCountsTowardSeasonStats(item.game)),def.key,def.aggregate);
    const target=def.goal?Number(targetValue):null;
    const highlight=value=>value!=null&&target!=null&&(def.direction==='min'?value>=target:value<=target);
    const seasonTone=highlight(season)?' analytics-goal-hit':'';
    return `<tr class="analytics-metric-row"><th scope="row" class="analytics-metric-label">${esc(label)}</th>${visibleGames.map(item=>`<td class="${highlight(item[def.key])?'analytics-goal-hit':''}">${met(item,def.key,def.format)}</td>`).join('')}<td class="analytics-season-col${seasonTone}">${fmt(season,def.format)}</td></tr>`;
  }).join('');
  const selectedLabel=selected?`${opponent(selected)} · ${selected.date?formatDisplayDate(selected.date):'Date unavailable'}`:'All tracked games';
  return `<section class="panel team-analytics"><div class="panel-head"><div><p class="eyebrow">Coaches workspace</p><h2>Season Team Analytics &amp; Goals Tracker</h2><p>${selected?esc(selectedLabel):`${tracked.length} games with recorded box scores · chronological`}</p></div><span class="badge gold">${esc(data.season)}</span></div><div class="panel-body"><div class="analytics-print-controls"><label for="analytics-game-select">Game to print</label><select id="analytics-game-select" aria-label="Select game analytics to print"><option value="">All games — select a game to print</option>${tracked.map(game=>`<option value="${esc(game.id)}" ${game.id===teamAnalyticsGameId?'selected':''}>${esc(opponent(game))} · ${esc(game.date?formatDisplayDate(game.date):'Date unavailable')}</option>`).join('')}</select><button type="button" class="small primary" id="print-selected-analytics" ${selected?'':'disabled'}>Print selected game</button></div><div class="analytics-scroll"><table class="analytics-table" aria-label="Season team analytics by game">${header}<tbody>${rows}</tbody></table></div><p class="analytics-note">Possessions estimated as FGA + 0.44 × FTA − offensive rebounds + turnovers. PTR uses points in the paint ÷ team points when that score is recorded. Offensive rebound rate is team ORB ÷ (team ORB + opponent DRB). Yellow cells meet the goal.</p>${teamAnalyticsEditor()}</div></section>`
}
function alumniPlayerForm(player={}){
  const facts=(player.facts||[]).map(fact=>[fact.text||'',fact.label||'',fact.source||''].join(' | ')).join('\n');
  return `<form class="alumni-profile-form" data-alumni-original="${esc(player.name||'')}"><div class="form-grid"><label>Player name<input name="name" required maxlength="100" value="${esc(player.name||'')}"></label><label>Graduation year<input name="graduationYear" type="number" min="1900" max="2100" value="${esc(player.graduationYear??'')}"></label></div><label>Headline<input name="headline" maxlength="140" value="${esc(player.headline||'')}" placeholder="A defining achievement"></label><label>Highlights, one per line: Fact | Source label | Source URL<textarea name="facts" rows="4" placeholder="State champion | KHSAA | https://…">${esc(facts)}</textarea></label><div class="form-grid"><button class="small">Save alumni profile</button>${player.name?`<button class="small danger" type="button" data-delete-alumni="${esc(player.name)}">Remove profile</button>`:''}</div></form>`;
}
function collegeAlumniMetric(profile,key,suffix='') {if(key.includes('/')){const [madeKey,attemptedKey]=key.split('/'),made=profile.stats?.[madeKey],attempted=profile.stats?.[attemptedKey];return made==null||attempted==null?'—':`${made} / ${attempted}`}const value=profile.stats?.[key];if(value==null||value==='')return '—';const number=Number(value);const rendered=['gamesPlayed','gamesStarted','minutesTotal','pointsTotal','reboundsTotal','offensiveRebounds','defensiveRebounds','assistsTotal','turnovers','stealsTotal','blocksTotal','personalFouls','fieldGoalsMade','fieldGoalsAttempted','threePointersMade','threePointersAttempted','freeThrowsMade','freeThrowsAttempted'].includes(key)?String(Math.round(number)):number.toFixed(1);return `${rendered}${key.toLowerCase().includes('pct')?'%':suffix}`}
function collegeAlumniDate(value){return formatDisplayDate(value)}
function collegeAlumniDashboard(){
  const all=data.collegeAlumni||[],today=new Date().toISOString().slice(0,10),colleges=[...new Set(all.map(profile=>profile.college))].sort();
  const visible=all.filter(profile=>(alumniCollegeFilter==='all'||profile.college===alumniCollegeFilter)&&(alumniFilter==='all'||(alumniFilter==='upcoming'&&profile.schedule?.some(game=>game.status==='Upcoming'&&String(game.date)>=today))||(alumniFilter==='recent'&&profile.recentGames?.length)));
  const average=(rows,key)=>{const values=(rows||[]).map(row=>row[key]).filter(value=>value!=null&&value!=='').map(Number);return values.length?(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1):'—'};

  const card=profile=>{
    const schedule=profile.schedule||[],games=profile.gameStats?.length?profile.gameStats:(profile.recentGames||[]);
    const recent=games.slice(0,5),view=alumniStatsView[profile.id]||'season';
    const selected=view.startsWith('game:')?games.find(g=>g.date+'|'+g.opponent===decodeURIComponent(view.slice(5))):null;
    const meta=esc(profile.status==='updated'?'Source checked':profile.status==='unavailable'?'Source unavailable':'Not scanned')+' · '+(profile.lastUpdated?'Updated '+collegeAlumniDate(profile.lastUpdated):'No successful scan yet');
    const seasonRows=[['Games played','gamesPlayed'],['Games started','gamesStarted'],['Minutes total','minutesTotal'],['Minutes per game','minutesPerGame'],['Points total','pointsTotal'],['Points per game','pointsPerGame'],['Rebounds total','reboundsTotal'],['Rebounds per game','reboundsPerGame'],['Offensive rebounds','offensiveRebounds'],['Defensive rebounds','defensiveRebounds'],['Assists total','assistsTotal'],['Assists per game','assistsPerGame'],['Steals total','stealsTotal'],['Steals per game','stealsPerGame'],['Blocks total','blocksTotal'],['Blocks per game','blocksPerGame'],['Turnovers','turnovers'],['Personal fouls','personalFouls'],['FG made / attempted','fieldGoalsMade/fieldGoalsAttempted'],['3PT made / attempted','threePointersMade/threePointersAttempted'],['FT made / attempted','freeThrowsMade/freeThrowsAttempted']];
    const shoot=(g,a,b)=>g[a]==null||g[b]==null?'—':g[a]+'/'+g[b];
    const table=rows=>'<div class="table-wrap"><table class="college-alumni-table college-alumni-game-log"><thead><tr><th>Date</th><th>Opponent</th><th>MIN</th><th>PTS</th><th>REB</th><th>OREB</th><th>DREB</th><th>AST</th><th>STL</th><th>BLK</th><th>TO</th><th>PF</th><th>FG M/A</th><th>3PT M/A</th><th>FT M/A</th><th>Source</th></tr></thead><tbody>'+rows.map(g=>'<tr><td>'+collegeAlumniDate(g.date)+'</td><td>'+esc(g.opponent)+'</td><td>'+(g.minutes??'—')+'</td><td>'+(g.points??'—')+'</td><td>'+(g.rebounds??'—')+'</td><td>'+(g.offensiveRebounds??'—')+'</td><td>'+(g.defensiveRebounds??'—')+'</td><td>'+(g.assists??'—')+'</td><td>'+(g.steals??'—')+'</td><td>'+(g.blocks??'—')+'</td><td>'+(g.turnovers??'—')+'</td><td>'+(g.personalFouls??'—')+'</td><td>'+shoot(g,'fieldGoalsMade','fieldGoalsAttempted')+'</td><td>'+shoot(g,'threePointersMade','threePointersAttempted')+'</td><td>'+shoot(g,'freeThrowsMade','freeThrowsAttempted')+'</td><td>'+(g.sourceUrl?'<a href="'+url(g.sourceUrl)+'" target="_blank" rel="noopener">Box score ↗</a>':'—')+'</td></tr>').join('')+'</tbody></table></div>';
    const seasonGrid='<div class="college-alumni-stat-grid">'+seasonRows.map(([label,key])=>'<div><small>'+label+'</small><strong>'+collegeAlumniMetric(profile,key)+'</strong></div>').join('')+'</div>';
    const select='<label>Choose season or game<select aria-label="Choose season totals or an individual game" data-alumni-view="'+esc(profile.id)+'"><optgroup label="Season totals"><option value="season" '+(view==='season'?'selected':'')+'>Season stats</option></optgroup>'+(games.length?'<optgroup label="Individual games">'+games.map(g=>{const value='game:'+encodeURIComponent(g.date+'|'+g.opponent);return '<option value="'+esc(value)+'" '+(view===value?'selected':'')+'>'+collegeAlumniDate(g.date)+' · '+esc(g.opponent)+'</option>'}).join('')+'</optgroup>':'<option disabled>No published game box scores</option>')+'</select></label>';
    const viewBody=view==='season'?seasonGrid:(selected?'<p class="college-alumni-meta">'+collegeAlumniDate(selected.date)+' · '+esc(selected.opponent)+'</p>'+table([selected]):'<p class="subtext">No verified player game stats have been published yet.</p>');
    const summary='<summary class="college-alumni-summary"><span class="college-alumni-name">'+(profile.headshotUrl?'<img src="'+url(profile.headshotUrl)+'" alt="" loading="lazy" onerror="this.hidden=true">':'')+'<strong>'+esc(profile.name)+'</strong></span><span>'+esc(profile.college)+'<small>'+esc(profile.team)+'</small></span><span>'+esc(profile.position||'Position unavailable')+'<small>'+esc(profile.classYear||'Class unavailable')+(profile.jerseyNumber==null?'':' · #'+esc(profile.jerseyNumber))+'</small></span><span><b>'+collegeAlumniMetric(profile,'pointsPerGame')+'</b> PPG<small>'+collegeAlumniMetric(profile,'reboundsPerGame')+' RPG · '+collegeAlumniMetric(profile,'assistsPerGame')+' APG</small></span></summary>';
    const actions='<div class="college-alumni-actions"><button type="button" class="small primary" data-alumni-refresh="'+esc(profile.id)+'" '+(alumniScanBusy?'disabled':'')+'>Refresh this player</button><button type="button" class="small" data-alumni-schedule="'+esc(profile.id)+'">View Full Schedule</button><a class="small" href="#college-stats-'+esc(profile.id)+'">View Player Statistics</a><a class="small" href="'+url(profile.officialProfileUrl||profile.sources?.profile||profile.sources?.roster)+'" target="_blank" rel="noopener">Open Official College Profile ↗</a></div>';
    const scheduleTable=schedule.length?'<div class="table-wrap"><table class="college-alumni-table"><thead><tr><th>Date</th><th>Opponent</th><th>Home / away</th><th>Time</th><th>Result</th><th>Status</th></tr></thead><tbody>'+schedule.map(g=>'<tr><td>'+collegeAlumniDate(g.date)+'</td><td>'+esc(g.opponent)+'</td><td>'+esc(g.location||'—')+'</td><td>'+esc(g.time||'—')+'</td><td>'+esc(g.score||'—')+'</td><td>'+esc(g.status||'—')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="subtext">The current schedule is unavailable from the official source.</p>';
    const sources=Object.entries(profile.sources||{}).filter(([,source])=>source).map(([kind,source])=>'<a href="'+url(source)+'" target="_blank" rel="noopener">Official '+esc(kind)+' ↗</a>').join('');
    return '<details class="college-alumni-card" data-alumni-profile="'+esc(profile.id)+'" '+(alumniExpandedProfiles.has(profile.id)?'open':'')+'>'+summary+'<div class="college-alumni-detail">'+actions+'<p class="college-alumni-meta">'+meta+(profile.position?' · '+esc(profile.position):'')+(profile.classYear?' · '+esc(profile.classYear):'')+(profile.jerseyNumber==null?'':' · #'+esc(profile.jerseyNumber))+(profile.height?' · '+esc(profile.height):'')+'</p>'+(profile.lastError?'<p class="college-alumni-warning">'+esc(profile.lastError)+' · Unverified fields are shown as unavailable.</p>':'')+'<section id="college-stats-'+esc(profile.id)+'" class="college-alumni-section"><div class="college-alumni-view-head"><h3>'+(view==='season'?'Season stats · '+esc(profile.season||data.season):'Game stats')+'</h3>'+select+'</div>'+viewBody+'</section><section class="college-alumni-section"><h3>Recent performance · last five games</h3>'+(recent.length?table(recent):'<p class="subtext">No verified individual game lines have been published for this player yet.</p>')+'<div class="college-alumni-averages"><b>Season average</b> · PTS '+collegeAlumniMetric(profile,'pointsPerGame')+' · REB '+collegeAlumniMetric(profile,'reboundsPerGame')+' · AST '+collegeAlumniMetric(profile,'assistsPerGame')+'</div></section><section class="college-alumni-section"><h3>All game stats · '+games.length+' games</h3>'+(games.length?table(games):'<p class="subtext">No player box scores are available from the official schedule yet.</p>')+'</section><details class="college-alumni-schedule" id="college-schedule-'+esc(profile.id)+'"><summary>Full schedule ('+schedule.length+' games)</summary>'+scheduleTable+'</details><div class="college-alumni-sources"><span>Sources</span>'+sources+'<small>Last updated: '+(profile.lastUpdated?formatDisplayDateTime(profile.lastUpdated):'Never')+'</small></div></div></details>';
  };
  return '<section class="panel college-alumni-tracker"><div class="panel-head"><div><p class="eyebrow">Coaches workspace</p><h2>COLLEGE ALUMNI TRACKER</h2><p>Official college roster, statistics, recent performances, and schedules.</p></div><button type="button" class="primary" id="alumni-rescan-all" '+(alumniScanBusy?'disabled':'')+'>↻ RESCAN ALL ALUMNI</button></div><div class="panel-body"><div class="college-alumni-filters"><label>Games<select id="alumni-game-filter"><option value="all" '+(alumniFilter==='all'?'selected':'')+'>All players</option><option value="upcoming" '+(alumniFilter==='upcoming'?'selected':'')+'>Upcoming games</option><option value="recent" '+(alumniFilter==='recent'?'selected':'')+'>Recent games</option></select></label><label>College<select id="alumni-college-filter"><option value="all">All colleges</option>'+colleges.map(c=>'<option value="'+esc(c)+'" '+(alumniCollegeFilter===c?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label><span>'+visible.length+' of '+all.length+' alumni profiles</span></div>'+(alumniScanBusy?'<div class="college-alumni-progress" role="status"><strong>Scanning '+esc(alumniScanCurrent)+'…</strong><progress max="'+alumniScanProgress.length+'" value="'+alumniScanProgress.filter(i=>i.done).length+'"></progress><ol>'+alumniScanProgress.map(i=>'<li class="'+(i.done?(i.ok?'complete':'failed'):i.name===alumniScanCurrent?'active':'')+'">'+(i.done?(i.ok?'✓':'!'):'○')+' '+esc(i.name)+(i.done?' — '+(i.ok?'updated':'unavailable'):'')+'</li>').join('')+'</ol></div>':'')+'<div class="college-alumni-list">'+(visible.map(card).join('')||'<p class="subtext">No profiles match this filter yet. Use RESCAN ALL ALUMNI to check the official college sites.</p>')+'</div>'+(alumniScanProgress.length&&!alumniScanBusy?'<p class="college-alumni-result">'+esc(alumniScanProgress.filter(i=>i.ok).length)+' of '+(alumniScanIsBulk?all.length:alumniScanProgress.length)+' profiles successfully updated. Unverified fields remain unavailable.</p>':'')+'</div></section>';
}
async function refreshCollegeAlumni(profileId,{bulk=false}={}){
  const profile=(data.collegeAlumni||[]).find(item=>item.id===profileId);if(!profile)return {ok:false};
  alumniScanCurrent=profile.name;if(!bulk){alumniScanProgress=[{name:profile.name,done:false,ok:false}];alumniScanIsBulk=false;alumniScanBusy=true;render()}
  try{const result=await api('/api/alumni-scan','POST',{profileId});const next=structuredClone(data);next.collegeAlumni||=[];const index=next.collegeAlumni.findIndex(item=>item.id===profileId);if(index<0)next.collegeAlumni.push(result.profile);else next.collegeAlumni[index]=result.profile;data=next;const record=alumniScanProgress.find(item=>item.name===profile.name);if(record){record.done=true;record.ok=Boolean(result.updated)}if(!result.updated&&result.errors?.length)toast(`${profile.name}: official information unavailable`);return {ok:Boolean(result.updated)}
  }catch(error){const next=structuredClone(data),stored=next.collegeAlumni?.find(item=>item.id===profileId);if(stored){stored.lastAttemptAt=new Date().toISOString();stored.status='unavailable';stored.lastError=error.message||'Official source unavailable';data=next}const record=alumniScanProgress.find(item=>item.name===profile.name);if(record){record.done=true;record.ok=false}return {ok:false,error:error.message}}
  finally{if(!bulk){alumniScanBusy=false;alumniScanCurrent='';render()}}
}
async function rescanAllCollegeAlumni(){
  if(alumniScanBusy)return;const profiles=data.collegeAlumni||[];alumniScanIsBulk=true;alumniScanBusy=true;alumniScanProgress=profiles.map(profile=>({name:profile.name,done:false,ok:false}));render();let completed=0;
  try{for(const profile of profiles){alumniScanCurrent=profile.name;render();const result=await refreshCollegeAlumni(profile.id,{bulk:true});completed+=result.ok?1:0;render()}toast(`${completed} of ${profiles.length} alumni profiles updated from official college sources`)}
  finally{alumniScanBusy=false;alumniScanCurrent='';render()}
}
function alumniEditor(){
  const alumni=alumniRecords();
  return `${collegeAlumniDashboard()}<section class="panel"><div class="panel-head"><div><p class="eyebrow">Coaches workspace</p><h2>Alumni history and highlights</h2></div><span class="badge">${alumni.length} profiles</span></div><div class="panel-body"><p>Maintain the source-backed St. X history spotlights used on the public history page.</p><details class="alumni-add-form"><summary>Add a history spotlight</summary>${alumniPlayerForm()}</details><div class="alumni-profile-list">${alumni.map(player=>`<details class="alumni-profile-row"><summary><strong>${esc(player.name)}</strong><span>${esc(player.graduationYear??player.spotlightYear??'Class year not recorded')}</span><span>${esc(player.headline||'No headline')}</span></summary>${alumniPlayerForm(player)}</details>`).join('')||'<div class="empty">No alumni profiles yet.</div>'}</div></div></section>`;
}
const practiceStatFields=[['games','GP'],['gamesStarted','GS'],['minutes','MIN'],['fgm','FGM'],['fga','FGA'],['tpm','3PM'],['tpa','3PA'],['ftm','FTM'],['fta','FTA'],['points','PTS'],['offensiveRebounds','ORB'],['defensiveRebounds','DRB'],['rebounds','REB'],['personalFouls','PF'],['technicalFouls','TF'],['disqualifications','DQ'],['tp','TP'],['assists','AST'],['turnovers','TO'],['blocks','BLK'],['steals','STL']];
const practiceActionDeltas={twoMade:{label:'2PT made',delta:{points:2,fgm:1,fga:1}},threeMade:{label:'3PT made',delta:{points:3,fgm:1,fga:1,tpm:1,tpa:1}},ftMade:{label:'Free throw made',delta:{points:1,ftm:1,fta:1}},twoMiss:{label:'2PT missed',delta:{fga:1}},threeMiss:{label:'3PT missed',delta:{fga:1,tpa:1}},ftMiss:{label:'Free throw missed',delta:{fta:1}},offRebound:{label:'Offensive rebound',delta:{offensiveRebounds:1,rebounds:1}},defRebound:{label:'Defensive rebound',delta:{defensiveRebounds:1,rebounds:1}},assist:{label:'Assist',delta:{assists:1}},steal:{label:'Steal',delta:{steals:1}},block:{label:'Block',delta:{blocks:1}},turnover:{label:'Turnover',delta:{turnovers:1}},foul:{label:'Personal foul',delta:{personalFouls:1}},tp:{label:'TP',delta:{tp:1}}};
const practiceMonthsShort=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function practiceFormatDate(iso){const match=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return match?`${match[2]}/${match[3]}/${match[1]}`:'—'}
function localDateISO(date=new Date()){const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);return local.toISOString().slice(0,10)}
function practiceLabel(session){return `${practiceFormatDate(session.date)} - practice #${session.practiceNumber}`}
function practiceMonthKey(session){return String(session.date||'').slice(0,7)}
function practiceWeekNumber(session){return Math.ceil(Number(String(session.date||'').slice(8,10))/7)}
function practiceClockRemaining(session){const base=Number(session?.clockSeconds??480);return session?.clockStartedAt?Math.max(0,base-(Date.now()-session.clockStartedAt)/1000):base}
function practiceClockLabel(seconds){const tenths=Math.ceil(Math.max(0,seconds||0)*10)/10,minutes=Math.floor(tenths/60),whole=Math.floor(tenths%60),decimal=Math.floor(tenths*10)%10;return `${minutes}:${String(whole).padStart(2,'0')}.${decimal}`}
function practiceRecordAction(session,team,player,actionKey){const action=practiceActionDeltas[actionKey];if(!session||!team||!player||!action)return false;team.stats||={};const line=team.stats[player.id]||={games:1};for(const [key,value]of Object.entries(action.delta))line[key]=Number(line[key]||0)+value;session.plays||=[];session.plays.push({id:uid(),teamId:team.id,teamName:team.name,playerId:player.id,playerName:player.name,number:player.number,label:action.label,delta:action.delta,segment:Number(session.segment??session.period)||1,period:Number(session.segment??session.period)||1,clock:practiceClockLabel(practiceClockRemaining(session)),createdAt:new Date().toISOString()});session.modifiedAt=new Date().toISOString();render();persistPracticeSessions('Practice stat saved');return true}
function handlePracticeStatShortcut(event){if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||!['admin','coaches'].includes(page())||adminTab!=='practice-stats'||!practiceSessionId)return;const tag=document.activeElement?.tagName;if(['INPUT','SELECT','TEXTAREA'].includes(tag)||document.activeElement?.isContentEditable)return;const session=data.practiceSessions?.find(item=>item.id===practiceSessionId),team=session?.teams?.find(item=>item.id===practiceActiveTeamId),playerId=practiceSelectedPlayers[practiceActiveTeamId],player=team?.players?.find(item=>item.id===playerId);if(!currentSession?.isPrimaryAdmin||!session||!team||!player)return;const physicalKey=event.code==='Space'?'space':event.code?.startsWith('Key')?event.code.slice(3).toLowerCase():event.code?.startsWith('Digit')?event.code.slice(5):String(event.key||'').toLowerCase(),expected=`${event.shiftKey?'shift+':''}${physicalKey}`,norm=value=>String(value||'').toLowerCase().replace(/\s+/g,''),stat=(window.STX_STATS_CONFIG?.basketball||[]).find(item=>norm(getLiveBinding(item.key))===norm(expected));if(!stat||!practiceActionDeltas[stat.key])return;if(currentSession?.isCoachViewer&&!currentSession?.isCoach&&!currentSession?.isPrimaryAdmin)return;event.preventDefault();practiceRecordAction(session,team,player,stat.key)}
async function hydratePracticeSessions(){if(!currentSession?.isPrimaryAdmin)return [];data.practiceSessions||=[];const local=await offlineRead('practice-sessions-local');if(local?.sessions){const merged=new Map((data.practiceSessions||[]).map(session=>[session.id,session]));for(const session of local.sessions){const saved=merged.get(session.id);if(!saved||String(session.modifiedAt||'')>String(saved.modifiedAt||''))merged.set(session.id,session)}data.practiceSessions=[...merged.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.practiceNumber-b.practiceNumber);if(navigator.onLine){try{await api('/api/data','PUT',structuredClone(data));await offlineRemove('practice-sessions-local')}catch(error){if(!networkFailure(error))toast(`Could not sync offline practices: ${error.message}`)}}}practiceLocalLoaded=true;return data.practiceSessions}
async function persistPracticeSessions(message='Practice saved'){if(!currentSession?.isPrimaryAdmin)return false;data.practiceSessions||=[];await offlineWrite('practice-sessions-local',{sessions:structuredClone(data.practiceSessions),savedAt:Date.now()});if(!navigator.onLine){toast('Practice saved on this device · it will sync when internet returns');return true}try{await api('/api/data','PUT',structuredClone(data));await offlineRemove('practice-sessions-local');toast(message);return true}catch(error){if(networkFailure(error)){toast('Practice saved on this device · it will sync when internet returns');return true}toast(error.message||'Practice could not be saved');return false}}
async function syncOfflinePracticeSessions(){if(!currentSession?.isPrimaryAdmin||!navigator.onLine)return;const pending=await offlineRead('practice-sessions-local');if(!pending?.sessions?.length)return;try{const remote=await api('/api/data','GET',undefined,{networkOnly:true}),merged=new Map((remote.practiceSessions||[]).map(session=>[session.id,session]));for(const session of pending.sessions){const saved=merged.get(session.id);if(!saved||String(session.modifiedAt||'')>String(saved.modifiedAt||''))merged.set(session.id,session)}remote.practiceSessions=[...merged.values()];await api('/api/data','PUT',remote);data.practiceSessions=remote.practiceSessions;await offlineRemove('practice-sessions-local');if(adminTab==='practice-stats'&&['admin','coaches'].includes(page()))render();toast('Offline practice stats synced')}catch(error){toast(`Practice stats remain saved on this device: ${error.message}`)}}
function practiceStatProgram(){
  if(!currentSession?.isPrimaryAdmin)return `<section class="panel"><div class="panel-body"><h2>BKBadmin only</h2><p>Practice stats are private and available only to BKBadmin.</p></div></section>`;
  data.practiceSessions||=[];
  if(currentSession?.isCoachViewer&&!currentSession?.isCoach&&!currentSession?.isPrimaryAdmin)return `<section class="panel"><div class="panel-head"><h2>Practice stats</h2><span class="badge">View only</span></div><div class="panel-body"><p>This practice desk is available to coaches and BKBadmin accounts.</p></div></section>`;
  if(!practiceLocalLoaded)return `<section class="live-welcome"><div><p class="eyebrow">Coaches workspace · Practice only</p><h2>Loading saved practices…</h2><p>Practice sessions are stored separately from season games and player totals.</p></div></section>`;
  const sessions=[...data.practiceSessions].sort((a,b)=>b.date.localeCompare(a.date)||b.practiceNumber-a.practiceNumber),monthKeys=[...new Set(sessions.map(practiceMonthKey))].sort().reverse();
  if(!practiceMonthSelection||!monthKeys.includes(practiceMonthSelection))practiceMonthSelection=monthKeys[0]||'';
  const monthSessions=sessions.filter(session=>practiceMonthKey(session)===practiceMonthSelection),weekKeys=[...new Set(monthSessions.map(practiceWeekNumber))].sort((a,b)=>a-b);
  if(!weekKeys.includes(Number(practiceWeekSelection)))practiceWeekSelection=String(weekKeys[0]||'');
  const daySessions=monthSessions.filter(session=>practiceWeekNumber(session)===Number(practiceWeekSelection));
  if(!daySessions.some(session=>session.id===practiceSessionId))practiceSessionId=daySessions[0]?.id||'';
  const session=sessions.find(item=>item.id===practiceSessionId),dateValue=localDateISO(),clock=practiceClockRemaining(session),segment=Number(session?.segment??session?.period)||1,segmentCount=Math.max(4,Number(session?.segmentCount)||0,segment);
  const sessionPicker=`<section class="practice-session-picker"><div><p class="eyebrow">Practice library</p><h2>Find a saved practice</h2><p>Choose a month, week, and day. Practices have their own rosters and stats.</p></div><div class="practice-filter-row"><label>Month<select id="practice-month"><option value="">No practices yet</option>${monthKeys.map(key=>{const [year,month]=key.split('-');return `<option value="${key}" ${key===practiceMonthSelection?'selected':''}>${practiceMonthsShort[Number(month)-1]} ${year}</option>`}).join('')}</select></label><label>Week<select id="practice-week" ${weekKeys.length?'':'disabled'}>${weekKeys.map(week=>`<option value="${week}" ${week===Number(practiceWeekSelection)?'selected':''}>Week ${week} · days ${((week-1)*7+1)}–${Math.min(week*7,31)}</option>`).join('')||'<option value="">No weeks</option>'}</select></label><label>Day / practice<select id="practice-session-select" ${daySessions.length?'':'disabled'}>${daySessions.map(item=>`<option value="${esc(item.id)}" ${item.id===practiceSessionId?'selected':''}>${esc(practiceLabel(item))}</option>`).join('')||'<option value="">No practices this week</option>'}</select></label></div><form id="new-practice-form" class="practice-create-form"><label>Practice date<input type="date" name="date" value="${dateValue}" required></label><button type="submit" class="primary">+ New practice</button></form></section>`;
  if(!session)return `${sessionPicker}<section class="panel"><div class="panel-body"><div class="empty"><strong>No practice selected.</strong><br>Create a practice to start a three-team stat session. These stats will never be added to game or season totals.</div></div></section>`;
  const teams=(session.teams||[]).slice(0,3);
  const score=team=>Object.values(team.stats||{}).reduce((sum,stats)=>sum+Number(stats.points||0),0);
  const teamPanels=teams.map((team,teamIndex)=>{const selectedId=practiceSelectedPlayers[team.id]||'',players=[...(team.players||[])].sort((a,b)=>Number(a.number)-Number(b.number)||a.name.localeCompare(b.name)),selected=players.find(player=>player.id===selectedId),stats=team.stats||{},totals=Object.values(stats).reduce((out,line)=>{for(const [key] of practiceStatFields)out[key]=(out[key]||0)+Number(line[key]||0);return out;},{}),actions=(window.STX_STATS_CONFIG?.basketball||[]).filter(item=>practiceActionDeltas[item.key]).map(item=>`<button type="button" class="live-action ${['twoMade','threeMade'].includes(item.key)?'made-action':''}" data-practice-action="${item.key}" data-practice-team="${team.id}" ${selected?'':'disabled'}><span>${esc(getLiveBinding(item.key))}</span><b>${esc(item.label)}</b><kbd>${esc(getLiveBinding(item.key))}</kbd></button>`).join('');return `<section class="panel practice-team-panel" data-practice-team-panel="${team.id}"><header class="practice-team-header"><label>Team name<input type="text" maxlength="60" value="${esc(team.name)}" data-practice-team-name="${team.id}" aria-label="Rename team ${teamIndex+1}"></label><strong class="practice-team-score">${score(team)}</strong></header><div class="practice-team-roster"><div class="practice-roster-title"><strong>Roster</strong><small>Tap to select · drag to move</small></div><div class="practice-roster-chips">${players.map(player=>`<button type="button" draggable="true" class="live-player-chip practice-draggable-player ${selectedId===player.id?'active':''}" data-practice-player="${player.id}" data-practice-team="${team.id}" aria-pressed="${selectedId===player.id}" title="Drag ${esc(player.name)} to another team"><b>${esc(rosterJerseyDisplay(player.number))}</b><span>${esc(player.name)}</span></button>`).join('')||'<p class="subtext">Add players to this practice roster.</p>'}</div></div><div class="practice-selected-player">${selected?`Selected · #${esc(rosterJerseyDisplay(selected.number))} ${esc(selected.name)}`:'Select a player before recording a play'}</div><div class="live-action-grid practice-actions">${actions}</div><details class="practice-edit-stats"><summary>Edit box score totals</summary><form data-practice-edit-stats="${team.id}"><label>Player<select name="playerId" required><option value="">Choose player</option>${players.map(player=>`<option value="${player.id}" ${practiceEditPlayers[team.id]===player.id?'selected':''}>#${esc(rosterJerseyDisplay(player.number))} ${esc(player.name)}</option>`).join('')}</select></label><div class="practice-stat-input-grid">${practiceStatFields.map(([key,label])=>`<label>${label}<input type="number" name="${key}" min="0" step="1" value="${Number(stats[practiceEditPlayers[team.id]]?.[key]||0)}"></label>`).join('')}</div><button class="small">Save totals</button></form></details><div class="practice-boxscore"><h4>${esc(team.name)} box score</h4><div class="table-wrap"><table class="practice-boxscore-table"><thead><tr><th>#</th><th>Player</th>${practiceStatFields.map(([,label])=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${players.map(player=>{const line=stats[player.id]||{};return `<tr><th>${esc(rosterJerseyDisplay(player.number))}</th><td>${esc(player.name)}</td>${practiceStatFields.map(([key])=>`<td>${Number(line[key]||0)}</td>`).join('')}</tr>`}).join('')||`<tr><td colspan="${practiceStatFields.length+2}">Roster players appear here.</td></tr>`}<tr class="practice-total-row"><th colspan="2">Team totals</th>${practiceStatFields.map(([key])=>`<td>${totals[key]||0}</td>`).join('')}</tr></tbody></table></div></div></section>`}).join('');
  const plays=[...(session.plays||[])].reverse().map(play=>`<div class="practice-play-row"><span>Segment ${esc(play.segment||play.period||1)} · ${esc(play.clock||'—')} · ${esc(play.teamName)} · #${esc(rosterJerseyDisplay(play.number))} ${esc(play.playerName)}</span><strong>${esc(play.label)}</strong><button type="button" class="small danger" data-delete-practice-play="${play.id}">Undo</button></div>`).join('');
  const rosterPool=orderedRoster().map(player=>{const assigned=teams.find(team=>team.players?.some(item=>item.id===player.id));return `<article class="practice-roster-pool-row" draggable="true" data-practice-pool-player="${esc(player.id)}" title="Drag ${esc(player.name)} onto a team"><div class="practice-roster-pool-person"><span class="practice-roster-pool-number">${esc(rosterJerseyDisplay(player.number))}</span><strong>${esc(player.name)}</strong>${player.grade?`<small>${esc(player.grade)}</small>`:''}</div><div class="practice-roster-pool-actions">${teams.map((team,index)=>`<button type="button" class="small ${assigned?.id===team.id?'practice-roster-assigned':''}" data-practice-roster-assign="${esc(player.id)}" data-practice-roster-team="${esc(team.id)}" ${assigned?.id===team.id?'disabled':''} aria-label="${assigned?'Move':'Add'} ${esc(player.name)} ${assigned?'to':'to'} ${esc(team.name)}">${assigned?.id===team.id?`On ${esc(team.name)}`:`${assigned?'Move to':'Add to'} ${esc(team.name||`Team ${index+1}`)}`}</button>`).join('')}</div></article>`}).join('');
  const rosterPoolSection=`<section class="panel practice-roster-pool"><div class="panel-head"><div><h2>St. X roster</h2><p class="subtext">Select a team to add a player. Players without jersey numbers are included. Assignments and stats stay within this practice.</p></div><span class="badge">${data.players.length} players</span></div><div class="practice-roster-pool-list">${rosterPool||'<p class="empty">No St. X players are in the roster yet.</p>'}</div><form class="practice-add-player practice-add-player-only" data-practice-add-player><h3>Add a player to this practice only</h3><label>Team<select name="teamId" required>${teams.map((team,index)=>`<option value="${esc(team.id)}">${esc(team.name||`Team ${index+1}`)}</option>`).join('')}</select></label><label>Player name<input name="name" maxlength="80" placeholder="Player name" required></label><label>Jersey number (optional)<input name="number" inputmode="numeric" maxlength="2" placeholder="—" aria-label="Optional jersey number"></label><button type="submit" class="primary">Add to practice</button><p>This player is saved only in this practice and won’t change the St. X roster or season stats.</p></form></section>`;
  const printableTeams=teams.map(team=>{const players=orderedRoster(team.players||[]),totals=Object.fromEntries(practiceStatFields.map(([key])=>[key,players.reduce((sum,player)=>sum+Number(team.stats?.[player.id]?.[key]||0),0)]));return `<section class="practice-print-team"><h2>${esc(team.name)}</h2><table><thead><tr><th>#</th><th>Player</th>${practiceStatFields.map(([,label])=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${players.map(player=>`<tr><td>${esc(rosterJerseyDisplay(player.number))}</td><td>${esc(player.name)}</td>${practiceStatFields.map(([key])=>`<td>${Number(team.stats?.[player.id]?.[key]||0)}</td>`).join('')}</tr>`).join('')}<tr class="practice-print-total"><th colspan="2">Team totals</th>${practiceStatFields.map(([key])=>`<td>${totals[key]}</td>`).join('')}</tr></tbody></table></section>`}).join('');
  const practicePrintReport=`<article class="practice-print-report"><header><h1>Saint Xavier Basketball · Practice Stats</h1><p>${esc(practiceLabel(session))}</p></header>${printableTeams}</article>`;
  const exportTools=`<section class="practice-export-tools"><div><h2>Practice totals</h2><p>Print a team-by-team totals sheet or download it as a CSV. This export is separate from game and season stats.</p></div><div><button type="button" class="primary" id="print-practice-totals">Print practice totals</button><button type="button" class="small" id="download-practice-totals">Download CSV</button></div></section>${practicePrintReport}`;
  return `<div class="practice-desk"><div class="live-session-top"><div><p class="eyebrow">Practice stats · isolated from season games</p><h2>${esc(practiceLabel(session))}</h2><p>Three team practice desk · saved independently</p></div><button type="button" class="small" id="back-practice-library">Practice library</button></div>${sessionPicker}<section class="practice-scoreboard"><div><span>Segment</span><select id="practice-period" aria-label="Current practice segment">${Array.from({length:segmentCount},(_,index)=>index+1).map(value=>`<option value="${value}" ${value===segment?'selected':''}>Segment ${value}</option>`).join('')}</select><button type="button" class="small" id="practice-add-segment">+ Add segment</button></div><strong id="practice-clock">${practiceClockLabel(clock)}</strong><label>Set clock<input id="practice-clock-input" value="${practiceClockLabel(clock)}" inputmode="decimal" aria-label="Practice clock MM:SS.t"></label><button type="button" class="primary" id="practice-clock-toggle">${session.clockStartedAt?'Pause clock':'Start clock'}</button><button type="button" class="small" id="practice-clock-set">Set time</button></section><section class="practice-three-team-grid">${teamPanels}</section><section class="panel practice-play-by-play"><div class="panel-head"><h2>Practice play-by-play</h2><span class="badge">${(session.plays||[]).length} recorded</span></div><div class="panel-body">${plays||'<p class="live-empty">Recorded practice plays will appear here.</p>'}</div></section>${rosterPoolSection}${exportTools}</div>`;
}
function movePracticePlayer(session,playerId,targetTeamId){
 const target=session.teams.find(team=>team.id===targetTeamId),source=session.teams.find(team=>team.players?.some(player=>player.id===playerId));
 if(!target||source?.id===target.id||target.players?.some(player=>player.id===playerId))return false;
 const player=source?.players.find(item=>item.id===playerId)||data.players.find(item=>item.id===playerId);
 if(!player)return false;
 target.players||=[];target.stats||={};
 if(source){source.players=source.players.filter(item=>item.id!==playerId);const line=source.stats?.[playerId];if(line){target.stats[playerId]={...(target.stats[playerId]||{}),...line};delete source.stats[playerId]}for(const play of session.plays||[])if(play.playerId===playerId&&play.teamId===source.id){play.teamId=target.id;play.teamName=target.name}}
 target.players.push({...player});target.players=orderedRoster(target.players);practiceActiveTeamId=target.id;practiceSelectedPlayers[target.id]=player.id;
 if(source&&practiceSelectedPlayers[source.id]===playerId)delete practiceSelectedPlayers[source.id];session.modifiedAt=new Date().toISOString();render();persistPracticeSessions(source?'Practice player moved':'St. X roster player added');return true;
}
function bindPracticeTouchDrag(session){
 const sources=[...document.querySelectorAll('.practice-draggable-player,[data-practice-pool-player]')];
 for(const source of sources)source.addEventListener('pointerdown',event=>{
  if(!['touch','pen'].includes(event.pointerType)||event.button!==0)return;
  if(event.target.closest('button:not(.practice-draggable-player),input,select,textarea,a'))return;
  const playerId=source.dataset.practicePlayer||source.dataset.practicePoolPlayer;
  if(!playerId)return;
  source.draggable=false;
  practicePointerDrag={session,source,playerId,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,active:false};
 });
 if(practicePointerDragListenersReady)return;
 practicePointerDragListenersReady=true;
 window.addEventListener('pointermove',event=>{
  const drag=practicePointerDrag;if(!drag||event.pointerId!==drag.pointerId)return;
  if(!drag.active&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<9)return;
  event.preventDefault();drag.active=true;drag.source.classList.add('practice-player-dragging');
  const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-practice-team-panel]');
  document.querySelectorAll('.practice-team-panel.practice-drop-target').forEach(panel=>panel.classList.remove('practice-drop-target'));
  target?.classList.add('practice-drop-target');
 },{passive:false});
 const finish=event=>{
  const drag=practicePointerDrag;if(!drag||event.pointerId!==drag.pointerId)return;
  const target=drag.active?document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-practice-team-panel]'):null;
  drag.source.classList.remove('practice-player-dragging');drag.source.draggable=true;document.querySelectorAll('.practice-team-panel.practice-drop-target').forEach(panel=>panel.classList.remove('practice-drop-target'));
  practicePointerDrag=null;
  if(drag.active)practiceSuppressClickUntil=Date.now()+250;
  if(target)movePracticePlayer(drag.session,drag.playerId,target.dataset.practiceTeamPanel);
 };
 window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',event=>{if(practicePointerDrag?.pointerId===event.pointerId){practicePointerDrag.source.classList.remove('practice-player-dragging');practicePointerDrag.source.draggable=true;document.querySelectorAll('.practice-team-panel.practice-drop-target').forEach(panel=>panel.classList.remove('practice-drop-target'));practicePointerDrag=null}});
}
function bindPracticeDesk(){
  data.practiceSessions||=[];
  if(!currentSession?.isPrimaryAdmin)return;
  if(!practiceLocalLoaded){hydratePracticeSessions().then(()=>render());return}
  const createSession=date=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return toast('Choose a practice date');const practiceNumber=data.practiceSessions.filter(item=>item.date===date).reduce((high,item)=>Math.max(high,Number(item.practiceNumber)||0),0)+1;const session={id:uid(),date,practiceNumber,createdAt:new Date().toISOString(),modifiedAt:new Date().toISOString(),period:1,segment:1,segmentCount:4,clockSeconds:480,clockStartedAt:null,teams:[0,1,2].map(index=>({id:`team${index+1}`,name:`Team ${index+1}`,players:[],stats:{}})),plays:[]};data.practiceSessions.push(session);practiceSessionId=session.id;practiceSelectedPlayers={};practiceActiveTeamId='';practiceEditPlayers={};practiceMonthSelection=date.slice(0,7);practiceWeekSelection=String(Math.ceil(Number(date.slice(8,10))/7));render();persistPracticeSessions('Practice created')};
  document.getElementById('new-practice-form')?.addEventListener('submit',event=>{event.preventDefault();createSession(String(new FormData(event.currentTarget).get('date')||''))});
  document.getElementById('practice-month')?.addEventListener('change',event=>{practiceMonthSelection=event.currentTarget.value;practiceWeekSelection='';practiceSessionId='';render()});
  document.getElementById('practice-week')?.addEventListener('change',event=>{practiceWeekSelection=event.currentTarget.value;practiceSessionId='';render()});
  document.getElementById('practice-session-select')?.addEventListener('change',event=>{practiceSessionId=event.currentTarget.value;practiceSelectedPlayers={};practiceActiveTeamId='';practiceEditPlayers={};clearInterval(practiceClockInterval);practiceClockInterval=null;render()});
  document.getElementById('back-practice-library')?.addEventListener('click',()=>{practiceSessionId='';practiceSelectedPlayers={};render()});
  const session=data.practiceSessions.find(item=>item.id===practiceSessionId);if(!session)return;
  document.getElementById('practice-period')?.addEventListener('change',event=>{session.period=Number(event.currentTarget.value);session.segment=session.period;session.modifiedAt=new Date().toISOString();persistPracticeSessions('Practice segment saved')});
  document.getElementById('practice-add-segment')?.addEventListener('click',()=>{session.segmentCount=Math.max(4,Number(session.segmentCount)||0,Number(session.period)||1)+1;session.period=session.segmentCount;session.segment=session.segmentCount;session.modifiedAt=new Date().toISOString();render();persistPracticeSessions(`Segment ${session.segmentCount} added`)});
  document.getElementById('print-practice-totals')?.addEventListener('click',()=>{document.body.classList.add('practice-printing');window.addEventListener('afterprint',()=>document.body.classList.remove('practice-printing'),{once:true});window.print()});
  document.getElementById('download-practice-totals')?.addEventListener('click',()=>{const quote=value=>`"${String(value??'').replaceAll('"','""')}"`,headers=['Practice','Team','Row type','Jersey','Player',...practiceStatFields.map(([,label])=>label)],rows=[headers];for(const team of session.teams||[]){const players=orderedRoster(team.players||[]);for(const player of players){const line=team.stats?.[player.id]||{};rows.push([practiceLabel(session),team.name,'Player',player.number||'',player.name,...practiceStatFields.map(([key])=>Number(line[key]||0))])}rows.push([practiceLabel(session),team.name,'Team totals','','',...practiceStatFields.map(([key])=>players.reduce((sum,player)=>sum+Number(team.stats?.[player.id]?.[key]||0),0))])}const csv=rows.map(row=>row.map(quote).join(',')).join('\r\n'),url=URL.createObjectURL(new Blob([`\ufeff${csv}`],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=`${practiceLabel(session).replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')}-totals.csv`;link.click();URL.revokeObjectURL(url)});
  document.getElementById('practice-clock-set')?.addEventListener('click',()=>{const match=String(document.getElementById('practice-clock-input')?.value||'').trim().match(/^(\d{1,2}):([0-5]\d)(?:\.([0-9]))?$/);if(!match)return toast('Enter clock as MM:SS.t');session.clockSeconds=Number(match[1])*60+Number(match[2])+Number(match[3]||0)/10;session.clockStartedAt=null;session.modifiedAt=new Date().toISOString();clearInterval(practiceClockInterval);practiceClockInterval=null;render();persistPracticeSessions('Practice clock updated')});
  document.getElementById('practice-clock-toggle')?.addEventListener('click',()=>{session.clockSeconds=practiceClockRemaining(session);session.clockStartedAt=session.clockStartedAt?null:Date.now();session.modifiedAt=new Date().toISOString();render();persistPracticeSessions('Practice clock saved');if(session.clockStartedAt&&!practiceClockInterval)practiceClockInterval=setInterval(()=>{if(adminTab!=='practice-stats'||session.id!==practiceSessionId){clearInterval(practiceClockInterval);practiceClockInterval=null;return}const clock=practiceClockRemaining(session),element=document.getElementById('practice-clock');if(element)element.textContent=practiceClockLabel(clock);if(clock<=0){session.clockSeconds=0;session.clockStartedAt=null;clearInterval(practiceClockInterval);practiceClockInterval=null;render();persistPracticeSessions('Practice clock stopped')}},100);else{clearInterval(practiceClockInterval);practiceClockInterval=null}});
  document.querySelectorAll('[data-practice-team-name]').forEach(input=>input.addEventListener('change',()=>{const team=session.teams.find(item=>item.id===input.dataset.practiceTeamName);if(!team)return;team.name=input.value.trim()||team.name;session.modifiedAt=new Date().toISOString();render();persistPracticeSessions('Practice team renamed')}));
  document.querySelectorAll('[data-practice-add-player]').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(form)),team=session.teams.find(item=>item.id===fields.teamId);if(!team)return;const number=String(fields.number||'').trim(),name=String(fields.name||'').trim();if(!name)return;if(number&&!/^\d{1,2}$/.test(number))return toast('Use a jersey number from 0 to 99');if(number&&team.players.some(player=>String(player.number)===number))return toast('That jersey number is already on this team');const player={id:uid(),number,name};team.players.push(player);practiceActiveTeamId=team.id;practiceSelectedPlayers[team.id]=player.id;session.modifiedAt=new Date().toISOString();render();persistPracticeSessions('Practice-only player added')}));
  document.querySelectorAll('[data-practice-roster-assign]').forEach(button=>button.addEventListener('click',()=>movePracticePlayer(session,button.dataset.practiceRosterAssign,button.dataset.practiceRosterTeam)));
  document.querySelectorAll('.practice-draggable-player').forEach(player=>{player.addEventListener('dragstart',event=>{event.dataTransfer?.setData('text/plain',player.dataset.practicePlayer);if(event.dataTransfer)event.dataTransfer.effectAllowed='move';player.classList.add('practice-player-dragging')});player.addEventListener('dragend',()=>player.classList.remove('practice-player-dragging'))});
  document.querySelectorAll('[data-practice-pool-player]').forEach(player=>{player.addEventListener('dragstart',event=>{event.dataTransfer?.setData('text/plain',player.dataset.practicePoolPlayer);if(event.dataTransfer)event.dataTransfer.effectAllowed='move';player.classList.add('practice-player-dragging')});player.addEventListener('dragend',()=>player.classList.remove('practice-player-dragging'))});
  document.querySelectorAll('[data-practice-team-panel]').forEach(panel=>{panel.addEventListener('dragover',event=>{event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='move';panel.classList.add('practice-drop-target')});panel.addEventListener('dragleave',event=>{if(!panel.contains(event.relatedTarget))panel.classList.remove('practice-drop-target')});panel.addEventListener('drop',event=>{event.preventDefault();panel.classList.remove('practice-drop-target');document.querySelectorAll('.practice-player-dragging').forEach(item=>item.classList.remove('practice-player-dragging'));const playerId=event.dataTransfer?.getData('text/plain');if(playerId)movePracticePlayer(session,playerId,panel.dataset.practiceTeamPanel)})});
  bindPracticeTouchDrag(session);
  document.querySelectorAll('[data-practice-player]').forEach(button=>button.addEventListener('click',()=>{const teamId=button.dataset.practiceTeam,playerId=button.dataset.practicePlayer;practiceActiveTeamId=teamId;practiceSelectedPlayers[teamId]=practiceSelectedPlayers[teamId]===playerId?'':playerId;render()}));
  document.querySelectorAll('[data-practice-action]').forEach(button=>button.addEventListener('click',()=>{const team=session.teams.find(item=>item.id===button.dataset.practiceTeam),playerId=practiceSelectedPlayers[button.dataset.practiceTeam],player=team?.players.find(item=>item.id===playerId);practiceActiveTeamId=team?.id||practiceActiveTeamId;if(!practiceRecordAction(session,team,player,button.dataset.practiceAction))toast('Select a player first')}));
  document.querySelectorAll('[data-practice-edit-stats]').forEach(form=>{const team=session.teams.find(item=>item.id===form.dataset.practiceEditStats);form.querySelector('[name="playerId"]')?.addEventListener('change',event=>{practiceEditPlayers[team.id]=event.currentTarget.value;practiceActiveTeamId=team.id;practiceSelectedPlayers[team.id]=event.currentTarget.value;render()});form.addEventListener('submit',event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(form)),player=team.players.find(item=>item.id===fields.playerId);if(!player)return toast('Choose a player');team.stats||={};const old=team.stats[player.id]||{};const updated={};for(const [key] of practiceStatFields){const value=Number(fields[key]||0);if(!Number.isSafeInteger(value)||value<0)return toast('Enter nonnegative whole numbers');updated[key]=value}for(const [key,value] of Object.entries(updated))if(value===0&&!Object.hasOwn(old,key))delete updated[key];team.stats[player.id]=updated;practiceEditPlayers[team.id]=player.id;practiceActiveTeamId=team.id;practiceSelectedPlayers[team.id]=player.id;session.modifiedAt=new Date().toISOString();render();persistPracticeSessions('Practice box score updated')})});
  document.querySelectorAll('[data-delete-practice-play]').forEach(button=>button.addEventListener('click',()=>{const index=session.plays.findIndex(play=>play.id===button.dataset.deletePracticePlay);if(index<0)return;const [play]=session.plays.splice(index,1),team=session.teams.find(item=>item.id===play.teamId),line=team?.stats?.[play.playerId];if(line)for(const [key,value] of Object.entries(play.delta||{})){line[key]=Math.max(0,Number(line[key]||0)-value);if(!line[key])delete line[key]}session.modifiedAt=new Date().toISOString();render();persistPracticeSessions('Practice play undone')}));
}
function adminContent(){
if(adminTab==='users')return managedAccountsPage();
if(!canAdminTab(adminTab))return `<section class="panel"><div class="panel-body"><h2>No admin tools assigned</h2><p>Your account can access the Admin portal, but BKBadmin has not assigned editing permissions.</p></div></section>`;
if(adminTab==='coaches')return `<section class="panel"><div class="panel-body"><h2>Choose a tool</h2><p>The Coaches panel is available from its own site navigation tab.</p><a href="#coaches">Open Coaches panel →</a></div></section>`;
if(adminTab==='program')return programSetupHome();
if(adminTab==='teams')return teamCatalogEditor();
if(adminTab==='opponent')return opponentRosterEditor();
if(adminTab==='report')return scoutingReportEditor();
if(adminTab==='live')return liveStatProgram();
if(['team-analytics','analytics'].includes(adminTab))return teamAnalytics();
if(adminTab==='team-efficiency')return teamEfficiencyTracker();
if(adminTab==='scan')return coachStatsEditor();
if(adminTab==='homepage')return homepageEditor();
if(adminTab==='player-widgets')return playerWidgetsEditor();
if(adminTab==='tabs')return `<section class="panel"><div class="panel-head"><h2>Public page tabs</h2><span class="badge">Navigation</span></div><div class="panel-body"><p>Choose which sections appear in the public navigation. Hidden sections also send direct links back to the overview. The overview and admin access stay available.</p><form id="page-tabs-form">${publicPageTabs.map(([key,label])=>`<label class="season-note-toggle page-tab-toggle"><input type="checkbox" role="switch" name="${key}" ${pageTabEnabled(key)?'checked':''}><span>${label}</span></label>`).join('')}<button class="primary">Save tab settings</button></form></div></section>`;
if (adminTab === 'staff') return staffEditor();
if (adminTab === 'alumni') return alumniEditor();
if(adminTab==='refresh')return `<section class="panel"><div class="panel-head"><h2>Refresh published stats</h2></div><div class="panel-body">
<p>Check KHSAA and MaxPreps for ${esc(data.season)} varsity player totals. Staff-entered stats and deflections are preserved.</p>
<button class="primary" id="refresh-stats">Refresh stats</button><div id="refresh-results" class="refresh-results" role="status" aria-live="polite"></div>
</div></section>`;
if(adminTab==='players')return `<div class="split"><section class="panel"><div class="panel-head"><h2>Roster</h2><button id="new-player" class="small">+ Add player</button></div>${orderedRoster().map(p=>`<div class="admin-row"><span class="jersey">${esc(rosterJerseyDisplay(p.number))}</span><strong>${esc(p.name)}</strong><button class="small" data-edit-player="${esc(p.id)}">Edit</button><button class="small danger" data-delete-player="${esc(p.id)}">Delete</button></div>`).join('')}</section><section class="panel"><div class="panel-head"><h2>Player details</h2></div><div class="panel-body" id="player-editor">${playerForm()}</div></section></div>`;
if(adminTab==='deflections')return deflectionTotalsEditor() + `<details class="deflection-play-editor"><summary>Individual plays and court locations</summary><div class="split"><section class="panel"><div class="panel-head"><h2>Log a deflection</h2></div><div class="panel-body"><form id="def-form"><label>Player<select name="playerId" required>${orderedRoster().map(p=>`<option value="${esc(p.id)}">#${esc(rosterJerseyDisplay(p.number))} ${esc(p.name)}</option>`).join('')}</select></label><div class="form-grid"><label>Game<select name="gameId" required><option value="">Choose a game</option>${gameOptions(deflectionGameId)}</select></label></div><div class="form-grid"><label>Quarter<select name="quarter">${['1','2','3','4','OT'].map(q=>`<option>${q}</option>`).join('')}</select></label><label>Play type<select name="type"><option>Tipped pass</option><option>Disrupted dribble</option><option>Loose ball</option><option>Other</option></select></label></div><p class="subtext">Optional: tap the court to mark the play location.</p>${court([],true)}<input type="hidden" name="x"><input type="hidden" name="y"><button class="primary">Save deflection</button></form></div></section><section class="panel"><div class="panel-head"><h2>Recent deflections</h2></div>${data.deflections.slice().reverse().map(d=>`<div class="admin-row"><div class="player-info"><strong>${esc(playerName(d.playerId))}</strong><small>${esc(formatDisplayDate(d.date))} · ${esc(d.type)} · Q${esc(d.quarter)}</small></div><button class="small danger" data-delete-def="${esc(d.id)}">Delete</button></div>`).join('')||'<div class="empty">No deflections logged yet.</div>'}</section></div></details>`;
if(adminTab==='games')return gameEditor();
if(adminTab==='content')return `<section class="panel"><div class="panel-head"><h2>Site content</h2></div><div class="panel-body"><form id="content-form">${input('title','Site title',data.site.title)}${input('subtitle','Homepage description',data.site.subtitle)}${input('season','Season',data.season)}<label class="season-note-toggle"><input type="checkbox" role="switch" name="showSeasonNote" ${data.site.showSeasonNote !== false ? 'checked' : ''}> <span>Show season note on the overview</span></label><label>Season announcement<textarea name="announcement" rows="3">${esc(data.site.announcement)}</textarea></label><p class="subtext">History and source links can be edited in the Complete editor.</p><button class="primary">Save content</button></form></div></section>`;
return `<section class="panel"><div class="panel-head"><h2>Complete site editor</h2><span class="badge">All content and data</span></div><div class="panel-body"><p class="subtext" style="margin:0 0 17px">Edit every site field, player total, game, history entry, source, and deflection below. Use null for unreported numbers. Keep IDs unique and preserve the data structure.</p><form id="json-form"><label>Site data (JSON)<textarea class="editor" name="json" spellcheck="false">${esc(JSON.stringify(data,null,2))}</textarea></label><div id="json-error" class="error"></div><button class="primary">Save all changes</button></form></div></section>`}
function playerForm(p={}){const stats=seasonPlayerStats(p);return `<form id="player-form"><input type="hidden" name="id" value="${esc(p.id||'')}"><div class="form-grid">${input('name','Full name',p.name)}<label>Jersey number<input name="number" type="number" min="0" max="99" step="1" placeholder="Optional" value="${esc(p.number??'')}"></label>${input('grade','Year',p.grade)}${input('position','Position',p.position)}${input('height','Height',p.height)}</div><p class="subtext">Season totals · scrimmage stats are excluded · leave blank when unreported.</p><div class="form-grid">${statKeys.map(k=>input(k,statLabels[k],stats[k]??'','number')).join('')}</div><button class="primary">Save player</button></form>`}

const boxScoreKeys = ['gamesStarted','minutes','points','fgm','fga','tpm','tpa','ftm','fta','offensiveRebounds','defensiveRebounds','rebounds','personalFouls','technicalFouls','disqualifications','tp','assists','turnovers','blocks','steals'];
const liveActions={
  twoMade:{label:'2PT made',delta:{points:2,fgm:1,fga:1},score:2},twoMiss:{label:'2PT missed',delta:{fga:1},score:0},
  threeMade:{label:'3PT made',delta:{points:3,fgm:1,fga:1,tpm:1,tpa:1},score:3},threeMiss:{label:'3PT missed',delta:{fga:1,tpa:1},score:0},
  ftMade:{label:'Free throw made',delta:{points:1,ftm:1,fta:1},score:1},ftMiss:{label:'Free throw missed',delta:{fta:1},score:0},
  offRebound:{label:'Offensive rebound',delta:{rebounds:1,offensiveRebounds:1},score:0},defRebound:{label:'Defensive rebound',delta:{rebounds:1,defensiveRebounds:1},score:0},
  assist:{label:'Assist',delta:{assists:1},score:0},steal:{label:'Steal',delta:{steals:1},score:0},turnover:{label:'Turnover',delta:{turnovers:1},score:0},
  block:{label:'Block',delta:{blocks:1},score:0},foul:{label:'Personal foul',delta:{personalFouls:1},score:0},tp:{label:'TP',delta:{tp:1},score:0},
  opponentOne:{label:'Opponent free throw made',team:'opponent',delta:{points:1,ftm:1,fta:1},score:1},opponentTwo:{label:'Opponent 2PT made',team:'opponent',delta:{points:2,fgm:1,fga:1},score:2},opponentThree:{label:'Opponent 3PT made',team:'opponent',delta:{points:3,fgm:1,fga:1,tpm:1,tpa:1},score:3},opponentMissTwo:{label:'Opponent 2PT missed',team:'opponent',delta:{fga:1},score:0},opponentMissThree:{label:'Opponent 3PT missed',team:'opponent',delta:{fga:1,tpa:1},score:0},opponentMissFt:{label:'Opponent free throw missed',team:'opponent',delta:{fta:1},score:0},opponentFoul:{label:'Opponent personal foul',team:'opponent',delta:{personalFouls:1},score:0},opponentOffRebound:{label:'Opponent offensive rebound',team:'opponent',delta:{rebounds:1,offensiveRebounds:1},score:0},opponentDefRebound:{label:'Opponent defensive rebound',team:'opponent',delta:{rebounds:1,defensiveRebounds:1},score:0},opponentAssist:{label:'Opponent assist',team:'opponent',delta:{assists:1},score:0},opponentSteal:{label:'Opponent steal',team:'opponent',delta:{steals:1},score:0},opponentTurnover:{label:'Opponent turnover',team:'opponent',delta:{turnovers:1},score:0},opponentBlock:{label:'Opponent block',team:'opponent',delta:{blocks:1},score:0},opponentTp:{label:'Opponent TP',team:'opponent',delta:{tp:1},score:0},
};
function currentLiveGame(){
  const game=data?.games?.find(game=>game.id===liveGameId);
  const pending=liveClockPending.get(liveGameId);
  const possession=livePossessionPending.get(liveGameId);
  return game?{...game,...(pending?.state||{}),...(possession?{livePossession:possession.side}:{})}:game;
}
function livePeriodName(period,game){if(game?.practiceGame)return period===1?'1st Half':period===2?'2nd Half':`OT${period-2||''}`;return period<=4?`Q${period}`:`OT${period-4||''}`}
function livePeriodSeconds(game,period){if(game?.practiceGame)return period>2?300:1200;return period>4?240:480}
function liveRemaining(game){const base=Number(game?.liveClockSeconds??livePeriodSeconds(game,Number(game?.livePeriod)||1));return game?.liveClockStartedAt?Math.max(0,base-(Date.now()-game.liveClockStartedAt)/1000):base}
function clockLabel(seconds){const safe=Math.max(0,Math.floor(seconds||0));return `${Math.floor(safe/60)}:${String(safe%60).padStart(2,'0')}`}
function liveClockLabel(seconds){const tenths=Math.ceil(Math.max(0,seconds||0)*10)/10,minutes=Math.floor(tenths/60),wholeSeconds=Math.floor(tenths%60),decimal=Math.floor(tenths*10)%10;return `<span class="live-clock-main">${minutes}:${String(wholeSeconds).padStart(2,'0')}</span><span class="live-clock-tenth">.${decimal}</span>`}
function liveClockAccessibleLabel(seconds){const tenths=Math.ceil(Math.max(0,seconds||0)*10)/10;return `${clockLabel(tenths)} and ${Math.round((tenths%1)*10)} tenths`}
function syncLiveGameControls(){
  const game=currentLiveGame();
  if(!game)return;
  const period=Number(game.livePeriod)||1;
  const periodLabel=document.getElementById('live-period-label');
  if(periodLabel)periodLabel.textContent=livePeriodName(period,game);
  const clock=document.getElementById('live-clock');
  if(clock){const remaining=liveRemaining(game);clock.innerHTML=liveClockLabel(remaining);clock.setAttribute('aria-label',liveClockAccessibleLabel(remaining))}
  const toggle=document.getElementById('live-clock-toggle');
  if(toggle){const running=Boolean(game.liveClockStartedAt);toggle.textContent=running?'Pause clock':'Start clock';toggle.setAttribute('aria-pressed',String(running));toggle.classList.toggle('is-running',running)}
  document.querySelectorAll('[data-score-team]').forEach(team=>{const fouls=team.querySelector('.live-score-details span:first-child b');if(fouls)fouls.textContent=String(Number(game.liveTeamFouls?.[period]?.[team.dataset.scoreTeam]||0))});
  document.querySelectorAll('[data-live-possession]').forEach(button=>{const active=button.dataset.livePossession===(game.livePossession||'stx');button.classList.toggle('has-possession',active);button.setAttribute('aria-pressed',String(active))});
}
function persistLiveClockState(gameId,state){
  const next=structuredClone(data),game=next.games.find(item=>item.id===gameId);if(!game)return Promise.resolve(false);Object.assign(game,state);data=next;const update={state};liveClockPending.set(gameId,update);syncLiveGameControls();ensureLiveClockTicker();
  liveSaveQueue=liveSaveQueue.catch(()=>{}).then(()=>{const snapshot=structuredClone(data),target=snapshot.games.find(item=>item.id===gameId),latest=liveClockPending.get(gameId);if(target&&latest?.state)Object.assign(target,latest.state);return save(snapshot,{renderUI:false,notify:false,keepOptimistic:true})}).finally(()=>{if(liveClockPending.get(gameId)===update){liveClockPending.delete(gameId);syncLiveGameControls();ensureLiveClockTicker()}});
  return liveSaveQueue;
}
function gameBoxScorePaper(game){
  // Away games put St. X in the visitor position; home and neutral games put
  // the opponent first, matching the printed venue designation.
  const plays=game.livePlays||[],visitorIsStx=game.location==='Away';
  const teams=[
    {side:visitorIsStx?'stx':'opponent',name:visitorIsStx?liveTeamName(game,'stx'):liveTeamName(game,'opponent'),roster:visitorIsStx?liveRosterForGame(game,'stx'):liveRosterForGame(game,'opponent'),stats:visitorIsStx?(game.playerStats||{}):(game.opponentPlayerStats||{}),label:'Visitor'},
    {side:visitorIsStx?'opponent':'stx',name:visitorIsStx?liveTeamName(game,'opponent'):liveTeamName(game,'stx'),roster:visitorIsStx?liveRosterForGame(game,'opponent'):liveRosterForGame(game,'stx'),stats:visitorIsStx?(game.opponentPlayerStats||{}):(game.playerStats||{}),label:'Home'}
  ];
  const n=value=>Number.isFinite(Number(value))?Number(value):0;
  const num=(obj,...keys)=>{for(const key of keys)if(obj?.[key]!=null&&obj[key]!=='')return n(obj[key]);return 0};
  const show=value=>value==null||value===''?'—':esc(value);
  const pct=(made,attempted,digits=0)=>attempted?`${(100*made/attempted).toFixed(digits)}%`:'—';
  const ratio=(made,attempted,digits=1)=>attempted?`${(100*made/attempted).toFixed(digits)}%`:'—';
  const shotCounts=(team,kind,periods)=>{let made=0,attempted=0;const keys=team.side==='opponent'?{fgMade:['opponentTwo','opponentThree'],fgMiss:['opponentMissTwo','opponentMissThree'],threeMade:['opponentThree'],threeMiss:['opponentMissThree'],ftMade:['opponentOne'],ftMiss:['opponentMissFt']}:{fgMade:['twoMade','threeMade'],fgMiss:['twoMiss','threeMiss'],threeMade:['threeMade'],threeMiss:['threeMiss'],ftMade:['ftMade'],ftMiss:['ftMiss']};for(const play of plays){if(play.team!==team.side||!periods.includes(Number(play.period)))continue;const key=play.actionKey||'',madeKeys=kind==='fg'?keys.fgMade:kind==='three'?keys.threeMade:keys.ftMade,missKeys=kind==='fg'?keys.fgMiss:kind==='three'?keys.threeMiss:keys.ftMiss;if(madeKeys.includes(key)||missKeys.includes(key)){attempted++;if(madeKeys.includes(key))made++}}return {made,attempted}};
  const secondsFor=stats=>{const value=stats?.secondsPlayed??stats?.minutes??stats?.min??stats?.minutesPlayed;if(value==null||value==='')return null;if(typeof value==='string'&&/^\d{1,3}:\d{2}$/.test(value)){const [m,s]=value.split(':').map(Number);return m*60+s}return Math.max(0,n(value)*(stats?.secondsPlayed!=null?1:60))};
  const minuteLabel=seconds=>seconds==null?'—':seconds===0?'DNP':clockLabel(seconds);
  const nameOf=player=>String(player.name||'').trim();
  const starters=team=>new Set([...(game[team.side==='stx'?'startingLineup':'opponentStartingLineup']||[]),...team.roster.filter(player=>player.isStarter||player.starter||num(team.stats[player.id],'gamesStarted','started')>0).map(player=>player.id)]);
  const deflectionsFor=(team,player)=>{const recorded=team.stats[player.id]?.deflections??team.stats[player.id]?.defensiveActions;if(recorded!=null)return n(recorded);if(team.side==='opponent')return null;const manual=(data.gameDeflections||[]).filter(entry=>entry.gameId===game.id&&entry.playerId===player.id).reduce((sum,entry)=>sum+n(entry.extra),0),logged=(data.deflections||[]).filter(entry=>entry.playerId===player.id&&playGameId(entry)===game.id).length;return manual+logged};
  const totalsFor=team=>team.roster.reduce((sum,player)=>{const s=team.stats[player.id]||{};for(const [key,aliases] of Object.entries({fgm:['fgm'],fga:['fga'],tpm:['tpm'],tpa:['tpa'],ftm:['ftm'],fta:['fta'],orb:['offensiveRebounds','orb'],drb:['defensiveRebounds','drb'],pf:['personalFouls','pf'],fd:['foulsDrawn','fouls_drawn','fd'],ast:['assists','ast'],aa:['assistAttempts','potentialAssists','aa'],to:['turnovers','to'],bs:['blocks','blk'],st:['steals','stl'],technical:['technicalFouls'],dq:['disqualifications']}))sum[key]+=num(s,...aliases);sum.points+=num(s,'points')||num(s,'tp');sum.tr+=s.rebounds!=null?n(s.rebounds):s.totalRebounds!=null?n(s.totalRebounds):num(s,'offensiveRebounds','orb')+num(s,'defensiveRebounds','drb');sum.seconds+=secondsFor(s)||0;const deflections=deflectionsFor(team,player);if(deflections==null)sum.daAvailable=false;else sum.da+=deflections;return sum},{points:0,fgm:0,fga:0,tpm:0,tpa:0,ftm:0,fta:0,orb:0,drb:0,tr:0,pf:0,fd:0,ast:0,aa:0,to:0,bs:0,st:0,da:0,daAvailable:true,seconds:0,technical:0,dq:0});
  const teamBoard=(team,key)=>{const source=team.side==='stx'?game.teamRebounds:game.opponentTeamRebounds,aliases=key==='orb'?['orb','offensive','offensiveRebounds']:key==='drb'?['drb','defensive','defensiveRebounds']:key==='tr'?['tr','total','rebounds']:['deadball','deadBall','deadBallRebounds'];for(const alias of aliases)if(source?.[alias]!=null)return n(source[alias]);return null};
  const possFor=team=>{const t=totalsFor(team);return t.fga+.44*t.fta-t.orb+t.to};
  const defenseFor=team=>{const offense=teams.find(item=>item.side!==team.side),attack=offense?.side;let open=false,streak=0,kills=0,stops=0,hasData=false;for(const play of plays){const key=play.actionKey||'';if(play.team===attack){const made=Number(play.scoreDelta)>0;if(made){open=false;streak=0;hasData=true}else if(/Miss/.test(key)){open=true;hasData=true}else if(/Turnover$/.test(key)||key==='turnover'){stops++;streak++;open=false;hasData=true;if(streak===3){kills++;streak=0}}else if(/OffRebound$/.test(key)||key==='offRebound'){open=true;hasData=true}}else if(play.team===team.side&&(/DefRebound$/.test(key)||key==='defRebound'||key==='steal'||key==='opponentSteal')){if(open||key==='steal'||key==='opponentSteal'){stops++;streak++;open=false;hasData=true;if(streak===3){kills++;streak=0}}}}const possessions=offense?possFor(offense):0;return {stops:hasData?stops:null,kills,rate:hasData&&possessions>0?ratio(kills,possessions):'—'}};
  const readEnhanced=(team,...keys)=>{const source=team.side==='stx'?(game.enhancedScoring?.stx||game.enhancedScoring?.home||{}):(game.enhancedScoring?.opponent||game.enhancedScoring?.visitor||{});for(const key of keys)if(source[key]!=null)return n(source[key]);return null};
  const teamRow=team=>{const start=starters(team),t=totalsFor(team),stat=(player,...keys)=>num(team.stats[player.id]||{},...keys),boardValue=key=>teamBoard(team,key)??'—',rows=team.roster.map(player=>{const s=team.stats[player.id]||{},fgm=num(s,'fgm'),fga=num(s,'fga'),tpm=num(s,'tpm'),tpa=num(s,'tpa'),ftm=num(s,'ftm'),fta=num(s,'fta'),points=num(s,'points')||num(s,'tp'),tr=s.rebounds!=null?n(s.rebounds):num(s,'offensiveRebounds')+num(s,'defensiveRebounds'),name=`${start.has(player.id)?'* ':''}${nameOf(player)}`;return `<tr><td>${show(rosterJerseyDisplay(player.number))}</td><td class="col-name">${esc(name)}</td><td>${show(player.position)}</td><td>${fgm}/${fga}</td><td>${fgm-tpm}/${fga-tpa}</td><td>${tpm}/${tpa}</td><td>${ftm}/${fta}</td><td>${points}</td><td>${stat(player,'offensiveRebounds','orb')}</td><td>${stat(player,'defensiveRebounds','drb')}</td><td>${tr}</td><td>${stat(player,'personalFouls','pf')}</td><td>${show(s.foulsDrawn??s.fouls_drawn??s.fd)}</td><td>${stat(player,'assists','ast')}</td><td>${show(s.assistAttempts??s.potentialAssists??s.aa)}</td><td>${stat(player,'turnovers','to')}</td><td>${stat(player,'blocks','blk')}</td><td>${stat(player,'steals','stl')}</td><td>${show(deflectionsFor(team,player))}</td><td>${minuteLabel(secondsFor(s))}</td></tr>`}).join('');const board=`<tr class="ts-team-row"><td></td><td class="col-name">Team</td><td></td><td></td><td></td><td></td><td></td><td></td><td>${boardValue('orb')}</td><td>${boardValue('drb')}</td><td>${boardValue('tr')}</td><td colspan="9"></td></tr>`;const total=`<tr class="ts-totals-row"><td></td><td class="col-name">Totals</td><td></td><td>${t.fgm}/${t.fga}</td><td>${t.fgm-t.tpm}/${t.fga-t.tpa}</td><td>${t.tpm}/${t.tpa}</td><td>${t.ftm}/${t.fta}</td><td>${t.points}</td><td>${t.orb}</td><td>${t.drb}</td><td>${t.tr}</td><td>${t.pf}</td><td>${t.fd||'—'}</td><td>${t.ast}</td><td>${t.aa||'—'}</td><td>${t.to}</td><td>${t.bs}</td><td>${t.st}</td><td>${t.daAvailable?t.da:'—'}</td><td>${t.seconds?clockLabel(t.seconds):'—'}</td></tr>`;return {rows:rows+board+total,t,starters:start}};
  const shotSplit=(team,kind)=>{const first=shotCounts(team,kind,game.practiceGame?[1]:[1,2]),second=shotCounts(team,kind,game.practiceGame?[2]:[3,4]),t=totalsFor(team),gameLine=kind==='fg'?{made:t.fgm,attempted:t.fga}:kind==='three'?{made:t.tpm,attempted:t.tpa}:{made:t.ftm,attempted:t.fta},format=value=>plays.length&&value.attempted?`${value.made}/${value.attempted}`:'—',percent=value=>plays.length&&value.attempted?pct(value.made,value.attempted):'—';return `<tr><td class="split-label">${kind==='fg'?'Total FG':kind==='three'?'3 PT FG':'Free Throws'}</td><td class="split-period">1st Half</td><td>${format(first)}</td><td>${percent(first)}</td><td class="split-period">2nd Half</td><td>${format(second)}</td><td>${percent(second)}</td><td class="split-period">Game</td><td>${gameLine.made}/${gameLine.attempted}</td><td>${pct(gameLine.made,gameLine.attempted)}</td></tr>`};
  const teamSections=teams.map(team=>{const {rows}=teamRow(team);return `<div class="ts-team-title">${team.label==='Visitor'?'Visitors':'Home'}: ${esc(team.name)}</div><table class="ts-main-table"><thead><tr>${['##','Name','P','TFG','2FG','3 Pt','FT','PTS','ORB','DRB','TR','PF','FD','AST','AA','TO','BS','ST','DA','MIN'].map((label,index)=>`<th${index===1?' class="col-name"':''}>${label}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table><table class="ts-splits-table"><tbody>${['fg','three','ft'].map(kind=>shotSplit(team,kind)).join('')}</tbody></table>`}).join('');
  const metricsFor=team=>{const t=totalsFor(team),other=teams.find(item=>item.side!==team.side),o=other?totalsFor(other):null,p=possFor(team),def=defenseFor(team),paint=readEnhanced(team,'pointsInPaint','paint','paintPoints'),knownStarters=starters(team).size,bench=team.roster.reduce((sum,player)=>sum+(starters(team).has(player.id)?0:num(team.stats[player.id]||{},'points','tp')),0),deadball=teamBoard(team,'deadball');return {'Pts/Poss':p>0?(t.points/p).toFixed(2):'—','TO Rate':p>0?ratio(t.to,p):'—','Total Rebounds':String(t.tr),'Off Reb %':pct(t.orb,t.orb+(o?.drb||0)),'Def Reb %':pct(t.drb,t.drb+(o?.orb||0)),'Free Throw Pts':String(t.ftm),'Points in Paint':paint==null?'—':String(paint),'3Pt Points':String(t.tpm*3),'Pts/Shot':t.fga?(t.points/t.fga).toFixed(2):'—','3Pt Eff':pct(t.tpm,t.tpa),'Effective FG%':pct(t.fgm+.5*t.tpm,t.fga),'Def Stops':def.stops==null?'—':String(def.stops),'Def Kill Rate':def.rate,'FT Rate':t.fga?ratio(t.fta,t.fga):'—','Pts off Bench':knownStarters?String(bench):'—','Dead Ball Reb':deadball==null?'—':String(deadball),'Total Reb %':pct(t.tr,t.tr+(o?.tr||0))}};
  const metrics=teams.map(metricsFor),metricRows=[[['Pts/Poss','Pts/Poss'],['Free Throw Pts','Free Throw Pts'],['Effective FG%','Effective FG%']],[['TO Rate','TO Rate'],['Points in Paint','Points in Paint'],['Def Stops','Def Stops']],[['Total Rebounds','Total Rebounds'],['3Pt Points','3Pt Points'],['Def Kill Rate','Def Kill Rate']],[['Off Reb %','Off Reb %'],['Pts/Shot','Pts/Shot'],['FT Rate','FT Rate']],[['Def Reb %','Def Reb %'],['3Pt Eff','3Pt Eff'],['Pts off Bench','Pts off Bench']],[['',''],['',''],['Dead Ball Reb','Dead Ball Reb']],[['',''],['',''],['Total Reb %','Total Reb %']]];
  const abbreviations=buildOpponentAbbreviationMap(teams.map(team=>team.name)),teamAbbr=team=>team.side==='stx'?'STX':abbreviations.get(String(team.name).toLowerCase())||String(team.name).slice(0,5).toUpperCase();
  const adv=`<table class="ts-adv-table"><thead><tr>${[0,1,2].map(()=>`<th></th><th>${esc(teamAbbr(teams[0]))}</th><th>${esc(teamAbbr(teams[1]))}</th><th class="adv-spacer"></th>`).join('')}</tr></thead><tbody>${metricRows.map(row=>`<tr>${row.map(([label,key])=>label?`<td class="adv-label">${label}</td><td class="adv-val">${show(metrics[0][key])}</td><td class="adv-val">${show(metrics[1][key])}</td><td class="adv-spacer"></td>`:'<td></td><td></td><td></td><td></td>').join('')}</tr>`).join('')}</tbody></table>`;
  const technical=team=>{const value=game.technicalFouls?.[team.side]??game.technicalFouls?.[team.label.toLowerCase()]??team.stats.technicalFouls??'None';return Array.isArray(value)?value.join(', ')||'None':value||'None'};
  const officials=Array.isArray(game.officials)?game.officials.join(', '):game.officials||'—',date=game.date?(()=>{const match=String(game.date).match(/^(\d{4})-(\d{2})-(\d{2})/);return match?`${match[2]}/${match[3]}/${match[1]}`:formatDisplayDate(game.date)})():'—',title=game.eventTitle||game.tournamentTitle||game.tournament||game.gameType||data.season||'Basketball';
  const teamPeriodScore=(team,period)=>n(game.liveLineScore?.[period]?.[team.side]);
  const maxScoringPeriod=()=>{const recorded=Object.keys(game.liveLineScore||{}).map(Number).filter(Number.isFinite),active=Number(game.livePeriod)||0;return Math.min(13,Math.max(4,active,...recorded))};
  const periodScore=team=>{const maxPeriod=maxScoringPeriod(),quarters=[1,2,3,4].map(period=>teamPeriodScore(team,period)),overtime=Array.from({length:Math.max(0,maxPeriod-4)},(_,index)=>teamPeriodScore(team,index+5)),calculated=[...quarters,...overtime].reduce((sum,value)=>sum+value,0),stored=team.side==='stx'?game.points:game.opponentPoints;return {quarters,overtime,total:stored==null?calculated:n(stored)}};
  const periodTable=`<table class="ts-period-table"><thead><tr><th class="period-blank"></th>${['1st QTR','2nd QTR','3rd QTR','4th QTR'].map(label=>`<th>${label}</th>`).join('')}${Array.from({length:Math.max(0,maxScoringPeriod()-4)},(_,index)=>`<th>OT ${index+1}</th>`).join('')}<th>Total</th></tr></thead><tbody>${teams.map(team=>{const score=periodScore(team);return `<tr><td class="period-team">${esc(team.name)}</td>${score.quarters.map(value=>`<td>${value}</td>`).join('')}${score.overtime.map(value=>`<td>${value}</td>`).join('')}<td class="period-total">${score.total}</td></tr>`}).join('')}</tbody></table>`;
  const flow=()=>{let scores={stx:0,opponent:0},ties=0,leadChanges=0,lastLeader=0,lastFg='—',largest={stx:{margin:0,clock:''},opponent:{margin:0,clock:''}};for(const play of plays){const key=play.actionKey||'',points=n(play.scoreDelta);if(points>0){scores[play.team]=(scores[play.team]||0)+points;if(!['ftMade','opponentOne'].includes(key)){const team=teams.find(item=>item.side===play.team);lastFg=`${team?.name||play.team} · ${play.playerName||'Team'} · ${play.clock||''}`.trim()}const margin=scores.stx-scores.opponent;if(margin===0)ties++;const lead=Math.sign(margin);if(lead&&lastLeader&&lead!==lastLeader)leadChanges++;if(lead)lastLeader=lead;if(lead){const key=lead>0?'stx':'opponent';if(Math.abs(margin)>largest[key].margin)largest[key]={margin:Math.abs(margin),clock:play.clock||''}}}}const leader=largest.stx.margin>=largest.opponent.margin?'stx':'opponent',largestText=largest[leader].margin?`${teams.find(t=>t.side===leader).name} by ${largest[leader].margin}${largest[leader].clock?` at ${largest[leader].clock}`:''}`:game.largestLead||'—';return `<div class="ts-footer"><div><strong>Largest Lead</strong> ${esc(largestText)} <span class="footer-gap"><strong>Lead Changes</strong> ${plays.length?leadChanges:show(game.leadChangesCount)}</span><span class="footer-gap"><strong>Number of Ties</strong> ${plays.length?ties:show(game.scoreTiedCount)}</span></div><div><strong>Longest Run</strong> ${esc(game.longestRunText||game.longestRun||'—')}</div><div><strong>Comments:</strong> ${esc(game.comments||game.notes||'—')}</div></div>`};
  return `<article class="game-box-score-paper"><div class="turbostats-wrapper"><div class="turbostats-boxscore"><header class="ts-header"><h1>${esc(title)} - Game Box Score</h1><div class="ts-matchup">${esc(teams[1].name)} vs. ${esc(teams[0].name)}</div><p class="ts-meta"><span>Date: ${esc(date)}</span><span>Time: ${esc(game.time||'—')}</span><span>Site: ${esc(game.venue||game.arena||'—')}</span><span>Attendance: ${esc(game.attendance??'Unknown')}</span></p></header>${teamSections}${adv}<table class="ts-officials-table"><tbody><tr><td class="off-label">Technical Fouls</td><td><strong>${esc(teams[0].name)}</strong></td><td>${esc(technical(teams[0]))}</td></tr><tr><td></td><td><strong>${esc(teams[1].name)}</strong></td><td>${esc(technical(teams[1]))}</td></tr><tr><td class="off-label">Officials</td><td colspan="2">${esc(officials)}</td></tr></tbody></table>${periodTable}${flow()}</div></div></article>`;
}
function liveScoreColor(game, side) {
  const fallback = side === 'opponent' ? '#12543f' : '#062d20';
  const catalogColor=side==='opponent'?(opponentTeamForGame(game)?.colors?.main||opponentTeamForGame(game)?.colors?.color||opponentTeamForGame(game)?.colors?.primary):null;
  const value = game?.liveScoreColors?.[side]||catalogColor;
  return /^#[\da-f]{6}$/i.test(String(value || '')) ? value : fallback;
}
function liveScoreInk(color) {
  const rgb=String(color).slice(1).match(/.{2}/g)?.map(value=>parseInt(value,16))||[6,45,32];
  return (rgb[0]*299+rgb[1]*587+rgb[2]*114)/1000>155?'#062d20':'#ffffff';
}
function liveScoreColorControls(game) {
  return liveTeamColorManager(game);
}
function liveTeamColorManager(game){
  const teams=opponentTeams().filter(team=>!team.practiceOnly).sort((a,b)=>a.name.localeCompare(b.name)),activeTeam=game?opponentTeamForGame(game):null,stxColors=[['White','#FFFFFF'],['Green','#062D20'],['Gold','#F3BA29']];
  return `<details class="live-team-color-manager" id="live-team-color-manager"><summary>Team colors</summary><div class="live-team-color-manager-body"><p>Set St. X’s game color or choose a main color and a white color for each saved opponent. Changes apply to that team’s games.</p><h3>St. X</h3><div class="live-stx-color-options">${stxColors.map(([name,color])=>`<button type="button" class="live-stx-color-option ${game&&liveScoreColor(game,'stx').toLowerCase()===color.toLowerCase()?'active':''}" data-stx-score-color="${color}" ${game?'':'disabled'} aria-label="Set St. X scoreboard color to ${name}" aria-pressed="${Boolean(game&&liveScoreColor(game,'stx').toLowerCase()===color.toLowerCase())}"><i style="--live-color:${color}"></i><span>${name}</span></button>`).join('')}</div><hr><h3>Saved teams</h3><div class="live-team-color-list">${teams.map(team=>{const color=team.colors||{};return `<form class="live-team-color-row" data-live-team-color-form="${esc(team.id)}"><strong>${esc(team.name)}${activeTeam?.id===team.id?'<small> · this game</small>':''}</strong><label>Main color<input type="color" name="main" value="${color.main||color.color||color.primary||catalogTeamColorDefaults.main}" aria-label="Main color for ${esc(team.name)}"></label><label>White<input type="color" name="white" value="${color.white||color.secondary||'#FFFFFF'}" aria-label="White color for ${esc(team.name)}"></label><button type="submit" class="small">Save colors</button></form>`}).join('')||'<p class="subtext">Add teams to the team catalog to edit their colors here.</p>'}</div></div></details>`;
}
function liveScoreboardTeam(game, side, period) {
  const name=liveTeamName(game,side),opponent=side==='opponent';
  const fallbackColor=opponent?'#12543f':'#062d20',savedTeams=typeof data!=='undefined'?data.opponentTeams||[]:[],savedTeam=opponent?savedTeams.find(team=>team.id===game?.opponentTeamId||String(team.name||'').toLowerCase()===String(game?.opponent||'').toLowerCase()):null,catalogColor=savedTeam?.colors?.main||savedTeam?.colors?.color||savedTeam?.colors?.primary,teamWhite=opponent?(savedTeam?.colors?.white||savedTeam?.colors?.secondary||'#FFFFFF'):'#FFFFFF',requestedColor=game?.liveScoreColors?.[side]||catalogColor,scoreColor=/^#[\da-f]{6}$/i.test(String(requestedColor||''))?requestedColor:fallbackColor,scoreRgb=scoreColor.slice(1).match(/.{2}/g)?.map(value=>parseInt(value,16))||[6,45,32],scoreInk=(scoreRgb[0]*299+scoreRgb[1]*587+scoreRgb[2]*114)/1000>155?'#062d20':'#ffffff';
  const stats=opponent?game.opponentPlayerStats:game.playerStats;
  const playerTurnovers=Object.values(stats||{}).reduce((sum,line)=>sum+Number(line.turnovers||0),0);
  const teamTurnovers=(game.livePlays||[]).filter(play=>play.team===side&&!play.playerId)
    .reduce((sum,play)=>sum+Number(play.delta?.turnovers||0),0);
  const turnovers=playerTurnovers+teamTurnovers;
  const fouls=game.liveTeamFouls?.[period]?.[side]??0;
  const possession=(game.livePossession||'stx')===side;
  return `<div class="live-team-score ${opponent?'opponent-score':''}" data-score-team="${side}" style="--score-team-bg:${scoreColor};--score-team-ink:${scoreInk};--score-team-white:${teamWhite}">
    <span class="live-team-name">${esc(name.toUpperCase())}</span>
    <strong class="live-score-value">${n((opponent?game.opponentPoints:game.points)??0)}</strong>
    <div class="live-score-details"><span>Fouls <b>${n(fouls)}</b></span><span>Turnovers <b>${n(turnovers)}</b></span></div>
    <button type="button" class="live-possession ${possession?'has-possession':''}" data-live-possession="${side}"
      aria-pressed="${possession}" aria-label="Set possession arrow to ${esc(name)}">
      <span aria-hidden="true">${opponent?'→':'←'}</span> Possession
    </button>
  </div>`;
}

function liveActionButtons(opponent=false){
  const opposite={twoMade:'opponentTwo',twoMiss:'opponentMissTwo',threeMade:'opponentThree',threeMiss:'opponentMissThree',ftMade:'opponentOne',ftMiss:'opponentMissFt',offRebound:'opponentOffRebound',defRebound:'opponentDefRebound',assist:'opponentAssist',steal:'opponentSteal',turnover:'opponentTurnover',block:'opponentBlock',foul:'opponentFoul',tp:'opponentTp'};
  const badges={twoMade:'2PT',twoMiss:'X2',threeMade:'3PT',threeMiss:'X3',ftMade:'FT',ftMiss:'XFT',offRebound:'OREB',defRebound:'DREB',assist:'AST',steal:'STL',turnover:'TO',block:'BLK',foul:'PF',tp:'TP'};
  return Object.entries(liveActions).filter(([key])=>!key.startsWith('opponent')).map(([key])=>{
    const actionKey=opponent?opposite[key]:key,action=liveActions[actionKey];if(!action)return '';
    return '<button type="button" class="live-action '+(['twoMade','threeMade'].includes(key)?'made-action':'')+'" data-live-action="'+actionKey+'" aria-label="'+esc(liveActions[key].label)+'"><span>'+esc(badges[key]||key.toUpperCase())+'</span><b>'+esc(liveActions[key].label)+'</b><kbd>'+esc(getLiveBinding(key)||'—')+'</kbd></button>';
  }).join('');
}
function toggleLiveClock() {
  const current=currentLiveGame();if(!current)return Promise.resolve(false);
  const gameId=current.id,state={liveClockSeconds:liveRemaining(current),liveClockStartedAt:current.liveClockStartedAt?null:Date.now()},next=structuredClone(data),game=next.games.find(item=>item.id===gameId);if(!game)return Promise.resolve(false);Object.assign(game,state);data=next;
  const update={state};liveClockPending.set(gameId,update);syncLiveGameControls();ensureLiveClockTicker();
  liveSaveQueue=liveSaveQueue.catch(()=>{}).then(()=>{const snapshot=structuredClone(data),target=snapshot.games.find(item=>item.id===gameId),latest=liveClockPending.get(gameId);if(target&&latest?.state)Object.assign(target,latest.state);return save(snapshot,{renderUI:false,notify:false,keepOptimistic:true})}).finally(()=>{if(liveClockPending.get(gameId)===update){liveClockPending.delete(gameId);syncLiveGameControls();ensureLiveClockTicker()}});
  return liveSaveQueue;
}

function ensureLiveClockTicker(){
  if(liveClockInterval)return;
  liveClockInterval=setInterval(()=>{const game=currentLiveGame();if(!game?.liveClockStartedAt)return;const remaining=liveRemaining(game);syncLiveGameControls();if(remaining<=0){clearInterval(liveClockInterval);liveClockInterval=null;const next=structuredClone(data);const target=next.games.find(item=>item.id===liveGameId);target.liveClockSeconds=0;target.liveClockStartedAt=null;save(next,{renderUI:false,notify:false})}},100);
}
function liveTeamEntryPanel(game,side,roster){
  const opponent=side==='opponent',name=liveTeamName(game,side),lineup=opponent?(game.opponentLiveLineup||[]):(game.liveLineup||[]),selectedId=opponent?liveOpponentPlayerId:livePlayerId,selected=liveTeamSelection===side,teamMode=selected&&liveTeamTotalMode&&!selectedId,lineupPlayers=liveLineupPlayers(lineup,roster);
  const court=lineupPlayers.map(player=>`<button type="button" class="live-player-chip ${selectedId===player.id&&selected?'active':''}" data-live-player="${esc(player.id)}" data-player-side="${side}" aria-pressed="${selectedId===player.id&&selected}"><b>${esc(rosterJerseyDisplay(player.number))}</b><span>${esc(player.name)}</span></button>`).join('');
  const all=roster.map(player=>{const onCourt=lineup.includes(player.id);return `<button type="button" class="live-player-chip live-roster-add ${onCourt?'already-on-court':''}" data-add-live-lineup="${esc(player.id)}" data-remove-from-lineup="${onCourt}" data-team-side="${side}" aria-label="${onCourt?'Remove player from lineup':'Add player to lineup'}"><b>${esc(rosterJerseyDisplay(player.number))}</b><span>${esc(player.name)}</span><small>${onCourt?'Remove −':'Add to lineup +'}</small></button>`}).join('');
  const identity=selectedId?roster.find(player=>player.id===selectedId):null;
  return `<section class="live-panel live-roster-panel live-team-entry" data-team-entry="${side}"><div class="live-panel-heading"><div><span>${opponent?'02':'01'}</span><h3>${esc(name)} Players</h3></div><small>${selected?'Choose a play or tap the selected name to return':'Select an on-court player'}</small></div>${selected&&(selectedId||teamMode)?`<section class="live-selected-actions" aria-label="Play actions for ${esc(identity?.name||name)}"><div class="live-on-court-heading"><strong>${identity?'Choose a play':teamMode?'Team play actions':'Choose a play'}</strong><span>${lineupPlayers.length}/5 on court</span></div><button type="button" class="live-selected-player live-player-change" data-live-clear-selection="${side}" aria-label="Deselect ${esc(identity?.name||name)}"><strong>${identity?`#${esc(rosterJerseyDisplay(identity.number))} ${esc(identity.name)}`:teamMode?`${esc(name)} · Team play`:'Selected player'}</strong><small>Tap name to deselect</small></button>${identity?`<div class="live-lineup-control"><button type="button" class="small" data-live-sub-player="${esc(identity.id)}" data-team-side="${side}">Substitute</button><button type="button" class="small" data-remove-live-lineup="${esc(identity.id)}" data-team-side="${side}">Remove from lineup</button></div>`:''}<div class="live-action-grid live-inline-actions">${liveActionButtons(opponent)}</div></section>`:`<section class="live-on-court" aria-label="${esc(name)} on-court lineup"><div class="live-on-court-heading"><strong>On-court lineup</strong><span>${lineupPlayers.length}/5</span></div><div class="live-on-court-grid">${court||'<p class="subtext">Add players from All players below.</p>'}</div></section><div class="live-lineup-control"><button type="button" class="small opponent-team-select" data-live-team-total="${side}">Select team play</button></div>`}<details class="live-all-roster" ${selectedId?'':'open'}><summary>All players · ${roster.length}</summary><div class="live-roster-grid">${all||'<p>Add players to the roster first.</p>'}</div></details></section>`;
}

function statsProgramToolMenu(){
  if((!currentSession?.isCoach&&!currentSession?.isManager&&!currentSession?.isPrimaryAdmin)||currentSession?.isCoachViewer)return '';
  const items=[['program','Program setup'],['games','Schedule & games'],['teams','Team colors'],['refresh','Refresh KHSAA / MaxPreps'],['team-efficiency','OER / DER tracker']].filter(([tab])=>canAdminTab(tab));
  return `${items.map(([tab,label])=>`<button type="button" data-stats-program-target="${tab}">${label}</button>`).join('')}`;
}

function liveStatProgram(){
  const current=[...data.games].filter(item=>!isTournamentPlaceholder(item)).sort((a,b)=>a.date.localeCompare(b.date));
  const game=currentLiveGame();
  if(!game)return `<section class="live-welcome"><div><p class="eyebrow">DakStats-style · Live entry</p><h2>Run the game from one screen.</h2><p>Track the clock, score, player box score, and play-by-play as the action happens. Pick an existing game to begin.</p></div><label>Select game<select id="live-game-select"><option value="">Choose a scheduled game</option>${current.map(item=>`<option value="${esc(item.id)}">${esc(gameLabel(item))}${item.testSampleStats?' · Test sample stats':item.livePlays?.length?' · Live stats saved':''}</option>`).join('')}</select></label><button type="button" class="primary" id="open-live-game">Open live game →</button><p class="subtext">Live stat entry works best with one person watching the action and another entering plays. Changes save automatically after every play.</p>${(currentSession?.isCoach||currentSession?.isManager||currentSession?.isPrimaryAdmin)&&!currentSession?.isCoachViewer?`<details class="live-tools-menu"><summary aria-label="Open stats program tools" title="Stats program tools"><span></span><span></span><span></span></summary><div class="live-tools-dropdown">${statsProgramToolMenu()}</div></details>`:''}<p class="offline-prep-note"><b>Before tipoff:</b> open the stats program once while connected so this iPad can save the roster and game for offline use. In Safari, use Share → Add to Home Screen for an app-like game-day view.</p></section>`;
  const period=Number(game.livePeriod)||1;const remaining=liveRemaining(game);const homeName=liveTeamName(game,'stx'),visitorName=liveTeamName(game,'opponent');const roster=liveRosterForGame(game,'stx'),opponentRoster=liveRosterForGame(game,'opponent');if(livePlayerId&&(!(game.liveLineup||[]).includes(livePlayerId)||!roster.some(player=>player.id===livePlayerId)))livePlayerId='';if(liveOpponentPlayerId&&(!(game.opponentLiveLineup||[]).includes(liveOpponentPlayerId)||!opponentRoster.some(player=>player.id===liveOpponentPlayerId)))liveOpponentPlayerId='';
  const line=game.liveLineScore||{};const players=game.playerStats||{};const livePlays=game.livePlays||[];
  const lineRows=game.practiceGame?[1,2,...Array.from({length:Math.max(0,period-2)},(_,i)=>i+3)]:[1,2,3,4,...Array.from({length:Math.max(0,period-4)},(_,i)=>i+5)];

  const events=livePlayListHtml(game);
  return `<div class="live-program-screen"><div class="live-session-top"><div><p class="eyebrow">Live game desk · ${esc(data.season)}</p><h2>${esc(liveMatchupTitle(game))}${game.practiceGame?' · practice only':''}${game.testSampleStats?' · test sample':''}</h2>${game.practiceGame?'<p class="test-sample-note">Practice matchup · stats excluded from St. X season totals · 2025–26 rosters</p>':''}${game.testSampleStats?'<p class=\"test-sample-note\">Synthetic sample stats · excluded from season totals</p>':''}<p>${game.practiceGame?'Date TBD · 2027 SEC Tournament · ':`${esc(formatDisplayDate(game.date))} · `}${game.venue?esc(game.venue)+' · ':''}${esc(game.gameType||'Unspecified')}</p><div class="live-top-actions"><button type="button" class="small live-save-refresh" id="live-save-refresh" title="Save the current game to the server and refresh this screen">↻ Save &amp; Refresh</button><span class="live-refresh-status" role="status" aria-live="polite"></span></div></div><details class="live-tools-menu"><summary aria-label="Open live game menu" title="Live game menu"><span></span><span></span><span></span></summary><div class="live-tools-dropdown"><button type="button" id="live-fullscreen-toggle">${liveDeskExpanded?'Full screen':'Exit full screen'}</button><button type="button" id="live-print-boxscore">Print box score</button><button type="button" id="live-undo-button" aria-label="Undo last play" ${(game.livePlays||[]).length?'':'disabled'}>Undo</button><button type="button" id="live-redo-button" aria-label="Redo last undone play" ${liveRedoStack.length?'':'disabled'}>Redo</button><button type="button" id="live-help-button">? Shortcuts</button><button type="button" id="live-keys-button">Configure keys</button>${!currentSession?.isCoachViewer&&canAdminTab('players')?'<button type="button" id="live-edit-stx-roster">Edit St. X roster</button>':''}${!currentSession?.isCoachViewer&&canAdminTab('opponent')?'<button type="button" id="live-edit-opponent-roster">Edit opponent roster</button>':''}${statsProgramToolMenu()}<button type="button" id="close-live-game">All games</button>${liveScoreColorControls(game)}<button type="button" class="danger" id="live-finish">Finish game</button></div></details></div>
  <section class="live-scoreboard" aria-label="Live scoreboard">
    ${liveScoreboardTeam(game,'stx',period)}
    <div class="live-clock-center"><span id="live-period-label">${livePeriodName(period,game)}</span><strong id="live-clock" aria-label="${liveClockAccessibleLabel(remaining)}">${liveClockLabel(remaining)}</strong>
      <button type="button" id="live-clock-toggle" class="primary" aria-pressed="${Boolean(game.liveClockStartedAt)}">${game.liveClockStartedAt?'Pause clock':'Start clock'}</button>
      ${liveClockEditOpen?`<form id="live-clock-edit-form" class="live-clock-edit"><label for="live-clock-edit-input">Set time · MM:SS.t</label><div><input id="live-clock-edit-input" name="clock" inputmode="decimal" autocomplete="off" value="${clockLabel(remaining)}.${Math.floor(Math.max(0,remaining)*10)%10}" aria-label="Clock time, minutes seconds and tenths"><button type="submit">Set</button><button type="button" id="live-clock-edit-cancel">Cancel</button></div></form>`:'<button type="button" id="live-clock-edit-toggle" class="live-clock-edit-toggle">Edit clock</button>'}
      <div class="live-clock-buttons"><button type="button" id="live-period-prev" aria-label="Previous period">−</button><button type="button" id="live-period-next" ${!game.practiceGame&&period>=13?'disabled':''}>${game.practiceGame?'Next half →':period>=13?'Max OT 9':'Next period →'}</button><button type="button" id="live-clock-reset">Reset</button></div>
    </div>
    ${liveScoreboardTeam(game,'opponent',period)}
  </section>
  <div class="live-line-score"><table><thead><tr><th>Line score</th>${lineRows.map(row=>`<th>${livePeriodName(row,game)}</th>`).join('')}<th>Final</th></tr></thead><tbody><tr><th>${esc(homeName)}</th>${lineRows.map(row=>`<td>${n(line[row]?.stx??0)}</td>`).join('')}<td><b>${n(game.points??0)}</b></td></tr><tr><th>${esc(visitorName)}</th>${lineRows.map(row=>`<td>${n(line[row]?.opponent??0)}</td>`).join('')}<td><b>${n(game.opponentPoints??0)}</b></td></tr></tbody></table></div>
  <div class="live-workbench live-workbench-single"><div class="live-entry-column">
  <div class="live-team-rosters">${liveTeamEntryPanel(game,'stx',roster)}${liveTeamEntryPanel(game,'opponent',opponentRoster)}</div>
  <section class="live-panel live-play-list"><div class="live-panel-heading live-sticky-heading"><div><span>05</span><h3>Play-by-play</h3></div><small id="live-play-count" aria-live="polite"></small></div><div class="live-play-search"><label for="live-play-search-input">Find a play</label><input type="search" id="live-play-search-input" value="${esc(livePlaySearch)}" placeholder="Player, stat, or 1:30 Q1" autocomplete="off"><button type="button" class="small" id="live-play-search-clear">Clear</button></div>${liveEditingPlayId?liveEditPlayForm(game,livePlays.find(play=>play.id===liveEditingPlayId)):''}<div class="live-play-list-body" id="live-play-list-body">${events}</div>${liveEditingPlayId?liveEditPlayForm(game,livePlays.find(play=>play.id===liveEditingPlayId)):''}<div class="live-play-list-body">${events||'<p class="live-empty">Game actions will appear here.</p>'}</div></section>
  ${liveEditingPlayer?livePlayerEditorDialog(game):''}<section class="live-boxscores-bottom"><section class="live-panel live-stat-panel"><div class="live-panel-heading live-sticky-heading"><div><span>BOX</span><h3>${esc(homeName)} Box Score</h3></div><small>GP · GS · MIN · shooting · rebounds · playmaking · defense · fouls</small></div>${liveBoxScoreTable(roster,players)}</section><section class="live-panel live-stat-panel opponent-entry"><div class="live-panel-heading live-sticky-heading"><div><span>BOX</span><h3>${esc(visitorName)} Box Score</h3></div><small>Same columns · full game stats</small></div>${liveBoxScoreTable(opponentRoster,game.opponentPlayerStats||{})}</section></section>
  </div></div>
  ${liveHelpOpen?liveShortcutDialog():''}${liveSubOpen?liveSubDialog(game):''}</div>${gameBoxScorePaper(game)}`;
}

function livePlayerEligibleForStat(game,side,playerId){
  if(!playerId)return true;
  const team=side==='opponent'?'opponent':'stx',lineup=team==='opponent'?(game?.opponentLiveLineup||[]):(game?.liveLineup||[]);
  return lineup.some(id=>String(id)===String(playerId))&&liveRosterForGame(game,team).some(player=>String(player.id)===String(playerId));
}
function livePlaySearchMatches(play,game,query){
  const term=String(query||'').trim().toLocaleLowerCase();if(!term)return true;
  const side=play?.team==='opponent'?'opponent':'stx',roster=liveRosterForGame(game,side),player=roster.find(item=>String(item.id)===String(play?.playerId||'')),playerName=play?.playerName||player?.name||'',period=Number(play?.period)||1,clock=String(play?.clock||''),action=play?.label||liveActions[play?.actionKey]?.label||'Play';
  const timestamps=[clock+' Q'+period,clock+' '+livePeriodName(period,game),'Q'+period,'Period '+period].join(' ');
  const text=[playerName,play?.playerNumber,action,play?.actionKey,liveTeamName(game,side),timestamps].filter(Boolean).join(' ').toLocaleLowerCase();
  return text.includes(term);
}
function liveFilteredPlays(game){return (game?.livePlays||[]).slice().reverse().filter(play=>livePlaySearchMatches(play,game,livePlaySearch))}
function livePlayListHtml(game,entries=liveFilteredPlays(game)){
  const visible=entries.slice(0,Math.max(100,Number(livePlayVisibleCount)||100)),roster=[...liveRosterForGame(game,'stx'),...liveRosterForGame(game,'opponent')];
  const rows=visible.map(play=>{
    const player=roster.find(item=>String(item.id)===String(play.playerId||'')),name=play.playerName||player?.name||'',number=play.playerNumber??player?.number??'',actor=play.team==='opponent'?(name?'#'+esc(rosterJerseyDisplay(number))+' '+esc(name):esc(liveTeamName(game,'opponent'))):(name?'#'+esc(rosterJerseyDisplay(number))+' '+esc(name):esc(liveTeamName(game,'stx'))),label=play.label||liveActions[play.actionKey]?.label||'Play';
    return '<div class="live-play-row"><time>'+esc(play.clock||'')+' <b>'+esc(livePeriodName(play.period,game))+'</b></time><span class="live-play-copy">'+actor+' · '+esc(label)+'</span><span class="live-play-controls"><button type="button" class="live-undo" data-live-edit-play="'+esc(play.id)+'" aria-label="Edit '+esc(label)+' by '+esc(name||liveTeamName(game,play.team))+'">Edit</button><button type="button" class="live-undo danger" data-live-delete-play="'+esc(play.id)+'" aria-label="Delete '+esc(label)+' by '+esc(name||liveTeamName(game,play.team))+'">Delete</button></span></div>';
  }).join('');
  const more=entries.length>visible.length?'<button type="button" class="small live-play-load-more" data-live-more-plays>Show '+Math.min(100,entries.length-visible.length)+' older plays</button>':'';
  return rows||more?rows+more:'<p class="live-empty">'+(livePlaySearch?'No plays match this search.':'Game actions will appear here.')+'</p>';
}
function updateLivePlayList(game){
  const body=document.getElementById('live-play-list-body'),count=document.getElementById('live-play-count');if(!body)return;
  const entries=liveFilteredPlays(game);body.innerHTML=livePlayListHtml(game,entries);
  if(count)count.textContent=livePlaySearch?entries.length+' matching play'+(entries.length===1?'':'s'):(game.livePlays||[]).length+' plays · newest first';
}

function liveEditPlayForm(game,play){
  if(!play)return '';
  const opponent=play.team==='opponent',side=opponent?'opponent':'stx',lineup=opponent?(game.opponentLiveLineup||[]):(game.liveLineup||[]),fullRoster=liveRosterForGame(game,side),roster=fullRoster.filter(player=>lineup.some(id=>String(id)===String(player.id))),unavailable=play.playerId&&!roster.some(player=>String(player.id)===String(play.playerId))?fullRoster.find(player=>String(player.id)===String(play.playerId)):null,chosen=play.actionKey||Object.entries(liveActions).find(([,spec])=>spec.label===play.label)?.[0]||'',actions=Object.entries(liveActions).filter(([key])=>opponent?key.startsWith('opponent'):!key.startsWith('opponent'));
  const periods=Array.from({length:Math.min(13,Math.max(4,Number(game.livePeriod)||1,Number(play.period)||1))},(_,i)=>i+1);
  return `<form id="live-edit-play-form" class="live-edit-form" data-play-id="${esc(play.id)}"><strong>Edit Play</strong>${unavailable?'<p class="live-edit-lineup-warning">This player is not in the on-court lineup. Add them to the lineup before editing their stat, or choose a current lineup player.</p>':''}<label>Player<select name="playerId"><option value="" ${play.playerId?'':'selected'}>Team total</option>${unavailable?`<option value="${esc(unavailable.id)}" selected>#${esc(rosterJerseyDisplay(unavailable.number))} ${esc(unavailable.name)} · not in lineup</option>`:''}${roster.map(player=>`<option value="${esc(player.id)}" ${player.id===play.playerId?'selected':''}>#${esc(rosterJerseyDisplay(player.number))} ${esc(player.name)}</option>`).join('')}</select></label><label>Play type<select name="actionKey" required>${actions.map(([key,spec])=>`<option value="${esc(key)}" ${key===chosen?'selected':''}>${esc(spec.label)}</option>`).join('')}</select></label><label>Period<select name="period">${periods.map(period=>`<option value="${period}" ${Number(play.period)===period?'selected':''}>${esc(livePeriodName(period,game))}</option>`).join('')}</select></label><label>Clock (MM:SS)<input name="clock" value="${esc(play.clock||'0:00')}" pattern="[0-9]{1,2}:[0-5][0-9]" required></label><input type="hidden" name="x" value="${esc(play.x??'')}"><input type="hidden" name="y" value="${esc(play.y??'')}"><div class="live-edit-form-actions"><button class="primary">Save Play</button><button type="button" class="small" id="live-edit-play-cancel">Cancel</button></div></form>`;
}
function livePlayerEditorDialog(game){
  const {id,team:side}=liveEditingPlayer||{},roster=liveRosterForGame(game,side==='opponent'?'opponent':'stx'),player=roster.find(item=>item.id===id);
  if(!player)return '';
  return `<div class="live-shortcut-backdrop" id="live-player-edit-backdrop"><form class="live-shortcut-dialog live-player-edit-dialog" id="live-edit-player-form" data-team="${esc(side)}" data-player-id="${esc(id)}"><button type="button" class="live-dialog-close" id="live-player-edit-close" aria-label="Close player editor">×</button><p class="eyebrow">${esc(liveTeamName(game,side==='opponent'?'opponent':'stx'))} roster</p><h3>Edit Player</h3><label>Player name<input name="name" value="${esc(player.name)}" maxlength="100" required></label><label>Jersey number<input name="number" type="text" inputmode="numeric" value="${esc(player.number)}" required></label><div class="form-grid"><label>Position<input name="position" value="${esc(player.position||'')}" maxlength="30"></label><label>Grade<input name="grade" value="${esc(player.grade||player.year||'')}" maxlength="20"></label></div><div class="live-edit-form-actions"><button class="primary">Save Player</button><button type="button" class="small" id="live-player-edit-cancel">Cancel</button></div></form></div>`;
}
function getLiveBinding(action){const configured=JSON.parse(localStorage.getItem('stx-live-bindings')||'{}');return configured[action]||window.STX_STATS_CONFIG?.basketball?.find(item=>item.key===action)?.shortcut||window.STX_STATS_CONFIG?.controls?.[action]||''}
function openLiveSubstitution(side=liveTeamSelection,playerId=''){liveTeamSelection=side;liveSubSide=side;liveSubOutId=playerId;liveSubOutIds=playerId?[playerId]:[];liveSubInIds=[];liveSubOpen=true;render()}
function liveSubDialog(game){const side=liveSubSide==='opponent'?'opponent':'stx',roster=liveRosterForGame(game,side),lineup=side==='opponent'?(game.opponentLiveLineup||[]):(game.liveLineup||[]),onCourt=liveLineupPlayers(lineup,roster),available=roster.filter(player=>!lineup.includes(player.id)),name=liveTeamName(game,side),outCount=liveSubOutIds.length,inCount=liveSubInIds.length,canApply=outCount>0&&outCount===inCount;return `<div class="live-shortcut-backdrop" id="live-sub-backdrop"><section class="live-shortcut-dialog live-sub-dialog" role="dialog" aria-modal="true" aria-labelledby="live-sub-title"><button type="button" class="live-dialog-close" id="live-sub-close" aria-label="Close substitution panel">×</button><p class="eyebrow">${esc(name)} lineup</p><h3 id="live-sub-title">Quick substitutions</h3><p class="subtext">Select one or more players coming off, then select the same number of replacements.</p><div class="live-sub-counts" aria-live="polite"><span>Coming off <b>${outCount}</b></span><span>Replacing <b>${inCount}</b></span></div><h4>On court (${onCourt.length}/5)</h4><div class="substitution-grid">${onCourt.map(player=>{const selected=liveSubOutIds.includes(player.id);return `<button type="button" class="small ${selected?'active':''}" data-sub-out="${esc(player.id)}" data-team-side="${side}" aria-pressed="${selected}">#${esc(rosterJerseyDisplay(player.number))} ${esc(player.name)}${selected?' · Coming off':''}</button>`}).join('')||'<p class="subtext">Add players to the lineup first.</p>'}</div><h4>Available players (${available.length})</h4><div class="substitution-grid">${available.map(player=>{const selected=liveSubInIds.includes(player.id),disabled=!selected&&(outCount===0||inCount>=outCount);return `<button type="button" class="small ${selected?'active':''}" data-sub-in="${esc(player.id)}" data-team-side="${side}" ${disabled?'disabled':''} aria-pressed="${selected}">#${esc(rosterJerseyDisplay(player.number))} ${esc(player.name)}${selected?' · Sub in':''}</button>`}).join('')||'<p class="subtext">All listed players are on court.</p>'}</div><div class="live-sub-actions"><button type="button" class="small" id="live-sub-clear" ${outCount||inCount?'':'disabled'}>Clear selections</button><button type="button" class="primary" id="live-sub-apply" ${canApply?'':'disabled'}>Apply ${outCount||''} substitution${outCount===1?'':'s'}</button></div></section></div>`}
function liveShortcutDialog(){const entries=window.STX_STATS_CONFIG?.basketball||[];const controls=[['jerseyEntry','Jersey selection'],['lineupSlots','On-court lineup'],['undo','Undo'],['redo','Redo'],['clock','Start / stop clock'],['nextPeriod','Next period'],['substitution','Substitution panel'],['previousPlayer','Previous player'],['nextPlayer','Next player'],['help','Shortcut guide']];return `<div class="live-shortcut-backdrop" role="presentation"><section class="live-shortcut-dialog" role="dialog" aria-modal="true" aria-labelledby="live-shortcuts-title"><button type="button" class="live-dialog-close" id="live-help-close" aria-label="Close shortcuts">×</button><p class="eyebrow">Live desk controls</p><h3 id="live-shortcuts-title">Keyboard shortcuts</h3><div class="shortcut-cheatsheet">${entries.map(item=>`<div><span>${esc(item.label)}</span><kbd>${esc(getLiveBinding(item.key))}</kbd></div>`).join('')}${controls.map(([key,label])=>`<div><span>${esc(label)}</span><kbd>${esc(getLiveBinding(key))}</kbd></div>`.join(''))}<div><span>Type jersey number</span><kbd>0–99 + ${esc(getLiveBinding('jerseyEntry'))}</kbd></div></div><form id="live-bindings-form"><h4>Rebind stats</h4><div class="shortcut-bind-grid">${entries.map(item=>`<label>${esc(item.label)}<input name="${esc(item.key)}" value="${esc(getLiveBinding(item.key))}" data-shortcut-input="${esc(item.key)}" maxlength="12" aria-label="Shortcut for ${esc(item.label)}"></label>`).join('')}</div><p class="subtext">Choose a unique key or Shift + key. Bindings are saved in this browser.</p><button type="button" class="small" id="live-bindings-reset">Reset defaults</button><button class="primary">Save key bindings</button></form></section></div>`}
function isTestGame(game){const labels=[game?.opponent,game?.id,game?.eventTitle,game?.tournamentTitle,game?.gameName].map(value=>String(value||'').trim());return Boolean(game&&(game.testGame===true||labels.some(value=>/(?:^|[\s_-])test(?:$|[\s_-])/i.test(value))))}
function samplePlayerLine(points,index){const threes=Math.min(Math.floor(points/9),3),freeThrows=(points-3*threes)%2,twos=(points-3*threes-freeThrows)/2,fgm=threes+twos,fta=freeThrows+(index%3===0?2:1);return {points,fgm,fga:fgm+3+(index%3),tpm:threes,tpa:threes+2,ftm:freeThrows,fta,offensiveRebounds:[1,2,1,0,2,1,0,1][index%8],defensiveRebounds:[4,3,5,2,4,3,2,3][index%8],rebounds:0,personalFouls:1+(index%3),tp:0,assists:[4,3,2,2,1,2,1,2][index%8],turnovers:[2,1,2,1,0,2,1,2][index%8],blocks:[1,0,1,0,1,0,1,0][index%8],steals:[2,1,1,2,1,1,0,1][index%8],deflections:[3,2,2,2,1,2,1,2][index%8]}}
function sampleStatsForRoster(roster,plannedPoints){const scoring=[...plannedPoints],active=roster.slice(0,scoring.length);if(active.length<scoring.length){const reduced=scoring.slice(0,active.length);return Object.fromEntries(active.map((p,i)=>[p.id,samplePlayerLine(reduced[i],i)]))}return Object.fromEntries(active.map((p,i)=>[p.id,samplePlayerLine(scoring[i],i)]))}
async function addTestGameSample(game){if(!isTestGame(game)||game.testSampleStats)return false;const hasRecordedStats=Object.values(game.playerStats||{}).concat(Object.values(game.opponentPlayerStats||{})).some(line=>Object.values(line||{}).some(value=>Number(value)>0));if(hasRecordedStats||game.livePlays?.length){toast('TEST game already has stats, so I left them untouched');return false}const next=structuredClone(data),target=next.games.find(item=>item.id===game.id);if(!target)return false;const stxRoster=orderedRoster(next.players),sampleCount=Math.max(1,Math.min(stxRoster.length,8));if(!target.opponentRoster?.length){target.opponentRoster=Array.from({length:sampleCount},(_,i)=>({id:`${target.id}-opponent-${i+1}`,number:i+2,name:`Test Opponent Player ${i+1}`,position:i<4?'G':'F'}))}const visitorRoster=orderedRoster(target.opponentRoster);const stxPlan=[16,13,11,9,8,6,5,6],oppPlan=[14,11,9,8,7,6,4,3],sampleLineupSize=Math.min(stxRoster.length,visitorRoster.length,8),stxPlayers=stxRoster.slice(0,sampleLineupSize),oppPlayers=visitorRoster.slice(0,sampleLineupSize),stxPoints=stxPlan.slice(0,stxPlayers.length).reduce((a,b)=>a+b,0),oppPoints=oppPlan.slice(0,oppPlayers.length).reduce((a,b)=>a+b,0);if(!stxPlayers.length||!oppPlayers.length){toast('The TEST game needs both rosters before sample stats can be added');return false}const stxStats=sampleStatsForRoster(stxRoster,stxPlan),oppStats=sampleStatsForRoster(visitorRoster,oppPlan);for(const [id,s] of [...Object.entries(stxStats),...Object.entries(oppStats)])s.rebounds=s.offensiveRebounds+s.defensiveRebounds;target.playerStats=stxStats;target.opponentPlayerStats=oppStats;target.points=stxPoints;target.opponentPoints=oppPoints;const split=(total,weights)=>{const sum=weights.reduce((a,b)=>a+b,0);let used=0;return weights.map((weight,i)=>{if(i===weights.length-1)return total-used;const value=Math.floor(total*weight/sum);used+=value;return value})};const stxQ=split(stxPoints,[18,20,16,20]),oppQ=split(oppPoints,[14,16,15,17]);target.liveLineScore=Object.fromEntries([1,2,3,4].map(q=>[q,{stx:stxQ[q-1],opponent:oppQ[q-1]}]));target.testSampleStats=true;target.testSampleStatsVersion=1;target.livePlays=[];target.liveCompletedAt=new Date().toISOString();if(!await save(next))return false;toast('Synthetic TEST-game stats saved; season totals are unchanged');return true}
function liveBoxScoreTable(roster,stats){const listed=roster.map(player=>({player,stat:stats[player.id]||{}})),sum=key=>Object.values(stats).reduce((total,value)=>total+Number(value[key]||0),0),ratio=(made,attempted)=>attempted?`${Math.round(100*made/attempted)}%`:'–',ato=(a,turnovers)=>turnovers?(a/turnovers).toFixed(2):a?'∞':'–',poss=sum('fga')+.44*sum('fta')-sum('offensiveRebounds')+sum('turnovers'),columns=['#','Player','GP','GS','MIN','FG','FGA','FG%','3P','3PA','3P%','FT','FTA','FT%','PTS','PPG','OFF','DEF','TOT','RPG','AST','TO','A/TO','STL','BLK','PF','TF','DQ','DA'];const values=stat=>[stat.games??(Object.keys(stat).length?1:'–'),stat.gamesStarted??'–',stat.minutes??'–',stat.fgm??0,stat.fga??0,ratio(Number(stat.fgm||0),Number(stat.fga||0)),stat.tpm??0,stat.tpa??0,ratio(Number(stat.tpm||0),Number(stat.tpa||0)),stat.ftm??0,stat.fta??0,ratio(Number(stat.ftm||0),Number(stat.fta||0)),stat.points??0,Object.keys(stat).length?Number(stat.points||0)/Number(stat.games||1):'–',stat.offensiveRebounds??0,stat.defensiveRebounds??0,stat.rebounds??(Number(stat.offensiveRebounds||0)+Number(stat.defensiveRebounds||0)),Object.keys(stat).length?Number(stat.rebounds??(Number(stat.offensiveRebounds||0)+Number(stat.defensiveRebounds||0)))/Number(stat.games||1):'–',stat.assists??0,stat.turnovers??0,ato(Number(stat.assists||0),Number(stat.turnovers||0)),stat.steals??0,stat.blocks??0,stat.personalFouls??0,stat.technicalFouls??0,stat.disqualifications??0,stat.deflections??stat.deflection??0];return `<div class="live-boxscore-table-wrap"><table class="live-boxscore-table"><thead><tr>${columns.map(label=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${listed.map(({player,stat})=>`<tr>${values(stat).map((value,index)=>index===0?`<th>${esc(rosterJerseyDisplay(player.number))}</th>`:index===1?`<td>${esc(player.name)}</td>`:`<td>${typeof value==='number'?value.toFixed(index===13||index===17?1:0):esc(value)}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><th colspan="2">Team totals · ${poss>0?Math.round(poss):'–'} POSS</th>${columns.slice(2).map((_,index)=>{const key=['games','gamesStarted','minutes','fgm','fga','fgpct','tpm','tpa','tpct','ftm','fta','ftpct','points','ppg','offensiveRebounds','defensiveRebounds','rebounds','rpg','assists','turnovers','ato','steals','blocks','personalFouls','technicalFouls','disqualifications','deflections'][index];if(key==='fgpct')return `<td>${ratio(sum('fgm'),sum('fga'))}</td>`;if(key==='tpct')return `<td>${ratio(sum('tpm'),sum('tpa'))}</td>`;if(key==='ftpct')return `<td>${ratio(sum('ftm'),sum('fta'))}</td>`;if(key==='ppg'||key==='rpg')return `<td>–</td>`;if(key==='ato')return `<td>${ato(sum('assists'),sum('turnovers'))}</td>`;if(key==='games')return `<td>${listed.filter(({stat})=>Object.keys(stat).length).length}</td>`;return `<td>${sum(key)}</td>`}).join('')}</tr></tfoot></table></div>`}
function queueOptimisticLiveSave(){liveSaveQueue=liveSaveQueue.catch(()=>{}).then(()=>save(structuredClone(data),{renderUI:false,notify:false,keepOptimistic:true}));return liveSaveQueue}
function changeLiveLineup(side,playerId,removeOnly=false){const next=structuredClone(data),game=next.games.find(item=>item.id===liveGameId);if(!game)return Promise.resolve(false);const key=side==='opponent'?'opponentLiveLineup':'liveLineup',lineup=[...(game[key]||[])],index=lineup.indexOf(playerId);if(index>=0){if(!removeOnly)return Promise.resolve(false);lineup.splice(index,1);if(side==='stx'&&livePlayerId===playerId)livePlayerId='';if(side==='opponent'&&liveOpponentPlayerId===playerId)liveOpponentPlayerId=''}else{if(removeOnly)return Promise.resolve(false);if(lineup.length>=5){toast('Substitute a player off before adding a sixth');return Promise.resolve(false)}lineup.push(playerId)}game[key]=lineup;data=next;liveTeamTotalMode=false;render();return queueOptimisticLiveSave()}
function submitLiveAction(actionKey,location=null){const gameId=liveGameId,opponent=liveActions[actionKey]?.team==='opponent',playerId=opponent?liveOpponentPlayerId:livePlayerId,opponentPlayerId=liveOpponentPlayerId;const play=commitLiveAction(actionKey,location,gameId,playerId,opponentPlayerId);if(!play)return Promise.resolve(false);const actionSide=play.team;livePlayerId='';liveOpponentPlayerId='';liveTeamTotalMode=false;liveTeamSelection=actionSide;render();const actor=play.playerName?`#${play.playerNumber} ${play.playerName}`:liveTeamName(currentLiveGame(),play.team);toastLive(`${actor} · ${play.label}`,()=>{const last=currentLiveGame()?.livePlays?.at(-1);if(last)undoLivePlay(last.id)});return queueOptimisticLiveSave()}
function commitLiveAction(actionKey,location,gameId,playerId,opponentPlayerId=liveOpponentPlayerId){
  const spec=liveActions[actionKey],current=data.games.find(item=>item.id===gameId);if(!current||!spec)return;
  if(!spec.team&&!playerId&&!liveTeamTotalMode)return toast('Select a player or a St. X team play first');
  const team=spec.team||'stx',selectedPlayerId=team==='opponent'?opponentPlayerId:playerId;if(selectedPlayerId&&!livePlayerEligibleForStat(current,team,selectedPlayerId))return toast('Add this player to the on-court lineup before recording a stat');
  const next=structuredClone(data),target=next.games.find(item=>item.id===gameId),effective=currentLiveGame();if(effective?.id===gameId)for(const key of ['livePeriod','liveClockSeconds','liveClockStartedAt','livePossession'])if(effective[key]!==undefined)target[key]=effective[key];const player=team==='stx'?liveRosterForGame(target,'stx',next).find(item=>item.id===playerId):null;
  const period=Number(target.livePeriod)||1;const scoreDelta=Number(spec.score)||0;const seconds=liveRemaining(target);
  const opponentPlayer=team==='opponent'?liveRosterForGame(target,'opponent',next).find(item=>item.id===opponentPlayerId):null;const playDelta={...spec.delta};
  target.playerStats||={};if(target.seasonStatsIncluded==null){if(isScrimmageGame(target))applyGameStatsToSeason(next,target,target.playerStats,target.playerStats);else target.seasonStatsIncluded=gameCountsTowardSeasonStats(target)}const oldPlayerStats=player?(target.playerStats[player.id]||{}):{};const hadGameBox=Object.keys(oldPlayerStats).length>0;const hasPriorLivePlay=player&&(target.livePlays||[]).some(item=>item.playerId===player.id);const play={id:uid(),team,playerId:player?.id||opponentPlayer?.id||'',playerName:player?.name||opponentPlayer?.name||'',playerNumber:player?.number??opponentPlayer?.number??'',period,clock:clockLabel(seconds),label:spec.label,actionKey,scoreDelta,delta:playDelta,priorStatKeys:Object.keys(oldPlayerStats),hadGameBox,addedGamePlayed:Boolean(player&&gameCountsTowardSeasonStats(target)&&!hadGameBox&&!hasPriorLivePlay),x:location?.x??null,y:location?.y??null};
  if(player){target.playerStats[player.id]||={};if(play.addedGamePlayed){target.liveParticipantsAdded||={};target.liveParticipantsAdded[player.id]={previousGames:player.games??null};player.games=Number(player.games||0)+1;}for(const [key,value] of Object.entries(play.delta)){target.playerStats[player.id][key]=Number(target.playerStats[player.id][key]||0)+value;if(gameCountsTowardSeasonStats(target))player[key]=Number(player[key]||0)+value;}}
  if(opponentPlayer){target.opponentPlayerStats||={};target.opponentPlayerStats[opponentPlayer.id]||={};play.priorStatKeys=Object.keys(target.opponentPlayerStats[opponentPlayer.id]);for(const [key,value] of Object.entries(play.delta))target.opponentPlayerStats[opponentPlayer.id][key]=Number(target.opponentPlayerStats[opponentPlayer.id][key]||0)+value;}
  const scoreKey=team==='stx'?'points':'opponentPoints';target[scoreKey]=Number(target[scoreKey]||0)+scoreDelta;
  target.liveLineScore||={};target.liveLineScore[period]||={stx:0,opponent:0};target.liveLineScore[period][team==='stx'?'stx':'opponent']+=scoreDelta;play.teamFoulDelta=actionKey==='foul'||actionKey==='opponentFoul'?1:0;if(play.teamFoulDelta){target.liveTeamFouls||={};target.liveTeamFouls[period]||={stx:0,opponent:0};target.liveTeamFouls[period][team==='stx'?'stx':'opponent']+=1;}
  target.livePlays||=[];target.livePlays.push(play);
  liveRedoStack=[];data=next;return play;
}
function undoLivePlay(playId){const gameId=liveGameId;const original=currentLiveGame()?.livePlays?.find(item=>item.id===playId);if(!original||!commitUndoLivePlay(playId,gameId))return Promise.resolve(false);liveRedoStack.push({...original});render();return queueOptimisticLiveSave()}
function redoLivePlay(){const previous=liveRedoStack.pop();if(!previous)return toast('Nothing to redo');livePlayerId=previous.playerId||livePlayerId;liveOpponentPlayerId=previous.team==='opponent'?previous.playerId:'';return submitLiveAction(previous.actionKey||Object.entries(liveActions).find(([,spec])=>spec.label===previous.label)?.[0],previous.x==null?null:{x:previous.x,y:previous.y})}
function commitUndoLivePlay(playId,gameId){
  const current=data.games.find(item=>item.id===gameId);if(!current)return;const play=current.livePlays?.find(item=>item.id===playId);if(!play)return;
  const next=structuredClone(data),game=next.games.find(item=>item.id===gameId);if(game.seasonStatsIncluded==null){if(isScrimmageGame(game))applyGameStatsToSeason(next,game,game.playerStats||{},game.playerStats||{});else game.seasonStatsIncluded=gameCountsTowardSeasonStats(game)}game.livePlays=game.livePlays.filter(item=>item.id!==playId);
  const scoreKey=play.team==='stx'?'points':'opponentPoints';game[scoreKey]=Math.max(0,Number(game[scoreKey]||0)-Number(play.scoreDelta||0));
  const period=game.liveLineScore?.[play.period];if(period)period[play.team==='stx'?'stx':'opponent']=Math.max(0,Number(period[play.team==='stx'?'stx':'opponent']||0)-Number(play.scoreDelta||0));
  if(play.teamFoulDelta&&game.liveTeamFouls?.[play.period])game.liveTeamFouls[play.period][play.team==='stx'?'stx':'opponent']=Math.max(0,Number(game.liveTeamFouls[play.period][play.team==='stx'?'stx':'opponent']||0)-play.teamFoulDelta);
  if(play.playerId&&play.team==='stx'&&game.playerStats?.[play.playerId]){const player=liveRosterForGame(game,'stx',next).find(item=>item.id===play.playerId);for(const [key,value] of Object.entries(play.delta||{})){game.playerStats[play.playerId][key]=Math.max(0,Number(game.playerStats[play.playerId][key]||0)-value);if(player&&gameCountsTowardSeasonStats(game))player[key]=Math.max(0,Number(player[key]||0)-value);if(!play.priorStatKeys?.includes(key)&&game.playerStats[play.playerId][key]===0)delete game.playerStats[play.playerId][key];}const stillHasLivePlays=game.livePlays.some(item=>item.playerId===play.playerId);if(gameCountsTowardSeasonStats(game)&&!stillHasLivePlays&&game.liveParticipantsAdded?.[play.playerId]){if(player)player.games=game.liveParticipantsAdded[play.playerId].previousGames;delete game.liveParticipantsAdded[play.playerId];delete game.playerStats[play.playerId];}}
  if(play.playerId&&play.team==='opponent'&&game.opponentPlayerStats?.[play.playerId]){for(const [key,value] of Object.entries(play.delta||{})){game.opponentPlayerStats[play.playerId][key]=Math.max(0,Number(game.opponentPlayerStats[play.playerId][key]||0)-value);if(!play.priorStatKeys?.includes(key)&&game.opponentPlayerStats[play.playerId][key]===0)delete game.opponentPlayerStats[play.playerId][key];}}
  if(play.label==='Deflection')next.deflections=next.deflections.filter(item=>item.livePlayId!==playId);
  data=next;return true;
}
function bindLiveGame(){
  document.getElementById('live-save-refresh')?.addEventListener('click',refreshStatsDeskData);
  document.getElementById('live-fullscreen-toggle')?.addEventListener('click',()=>{liveDeskExpanded=!liveDeskExpanded;render()});
  document.getElementById('live-print-boxscore')?.addEventListener('click',()=>{document.querySelector('.live-tools-menu')?.removeAttribute('open');window.print()});
  document.querySelectorAll('[data-stats-program-target]').forEach(button=>button.addEventListener('click',async()=>{const target=button.dataset.statsProgramTarget;if((!currentSession?.isCoach&&!currentSession?.isManager&&!currentSession?.isPrimaryAdmin)||currentSession?.isCoachViewer||!canAdminTab(target))return toast('This stats tool is not available to this account');if(liveGameId){while(true){const queue=liveSaveQueue;await queue.catch(()=>{});if(queue===liveSaveQueue)break}}document.querySelector('.live-tools-menu')?.removeAttribute('open');adminTab=target;render()}));
  document.getElementById('live-edit-stx-roster')?.addEventListener('click',()=>{document.querySelector('.live-tools-menu')?.removeAttribute('open');adminTab='players';render()});
  document.getElementById('live-edit-opponent-roster')?.addEventListener('click',()=>{const game=currentLiveGame();if(game?.opponentTeamId)scoutingTeamId=game.opponentTeamId;else{const team=opponentTeams().find(item=>item.name.trim().toLowerCase()===String(game?.opponent||'').trim().toLowerCase());if(team)scoutingTeamId=team.id}opponentRosterGameId=liveGameId;document.querySelector('.live-tools-menu')?.removeAttribute('open');adminTab='opponent';render()});
  const chooseLiveGame=async()=>{const selected=document.getElementById('live-game-select')?.value;if(!selected)return toast('Choose a game first');liveGameId=selected;liveOpponentPlayerId='';liveTeamSelection='stx';livePlayerId='';livePlaySearch='';livePlayVisibleCount=100;const game=data.games.find(item=>item.id===selected);if(isTestGame(game)&&!game.testSampleStats)await addTestGameSample(game);render()};
  document.getElementById('open-live-game')?.addEventListener('click',chooseLiveGame);
  document.getElementById('live-game-select')?.addEventListener('change',chooseLiveGame);
  document.getElementById('close-live-game')?.addEventListener('click',async event=>{const button=event.currentTarget,gameId=liveGameId;button.disabled=true;while(true){const queue=liveSaveQueue;await queue.catch(()=>{});if(queue===liveSaveQueue)break}if(liveGameId!==gameId)return;liveGameId='';render();syncOfflineLiveGame()});
  document.querySelectorAll('[data-live-player]').forEach(button=>button.addEventListener('click',()=>{const side=button.dataset.playerSide||'stx',id=button.dataset.livePlayer;liveTeamSelection=side;liveTeamTotalMode=false;if(side==='opponent'){liveOpponentPlayerId=liveOpponentPlayerId===id?'':id;livePlayerId=''}else{livePlayerId=livePlayerId===id?'':id;liveOpponentPlayerId=''}render()}));document.querySelectorAll('[data-add-live-lineup]').forEach(button=>button.addEventListener('click',()=>changeLiveLineup(button.dataset.teamSide,button.dataset.addLiveLineup,button.dataset.removeFromLineup==='true')));document.querySelectorAll('[data-remove-live-lineup]').forEach(button=>button.addEventListener('click',()=>changeLiveLineup(button.dataset.teamSide,button.dataset.removeLiveLineup,true)));document.querySelectorAll('[data-live-clear-selection]').forEach(button=>button.addEventListener('click',()=>{liveTeamTotalMode=false;if(button.dataset.liveClearSelection==='opponent')liveOpponentPlayerId='';else livePlayerId='';render()}));document.querySelectorAll('[data-live-team-total]').forEach(button=>button.addEventListener('click',()=>{liveTeamSelection=button.dataset.liveTeamTotal;liveTeamTotalMode=true;livePlayerId='';liveOpponentPlayerId='';render()}));
  const selectJersey=()=>{const jersey=Number(document.getElementById('live-jersey-number')?.value),game=currentLiveGame();const player=(game?.liveLineup||[]).map(id=>liveRosterForGame(game,'stx').find(item=>item.id===id)).find(item=>item&&Number(item.number)===jersey);if(!player)return toast('Add that player to the lineup first');liveTeamSelection='stx';liveTeamTotalMode=false;livePlayerId=player.id;render()};
  document.getElementById('live-select-jersey')?.addEventListener('click',selectJersey);document.getElementById('live-jersey-number')?.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();selectJersey()}});
  
  document.querySelectorAll('[data-live-action]').forEach(button=>button.addEventListener('click',()=>submitLiveAction(button.dataset.liveAction)));
  document.getElementById('live-undo-button')?.addEventListener('click',()=>{const last=currentLiveGame()?.livePlays?.at(-1);if(last)undoLivePlay(last.id)});document.getElementById('live-redo-button')?.addEventListener('click',redoLivePlay);document.getElementById('live-sub-close')?.addEventListener('click',()=>{liveSubOpen=false;liveSubOutId='';liveSubOutIds=[];liveSubInIds=[];render()});document.getElementById('live-sub-backdrop')?.addEventListener('click',event=>{if(event.target===event.currentTarget){liveSubOpen=false;liveSubOutId='';liveSubOutIds=[];liveSubInIds=[];render()}});document.getElementById('live-sub-clear')?.addEventListener('click',()=>{liveSubOutIds=[];liveSubInIds=[];liveSubOutId='';render()});document.querySelectorAll('[data-live-sub-player]').forEach(button=>button.addEventListener('click',()=>openLiveSubstitution(button.dataset.teamSide||'stx',button.dataset.liveSubPlayer)));document.querySelectorAll('[data-sub-out]').forEach(button=>button.addEventListener('click',()=>{const id=button.dataset.subOut;liveSubSide=button.dataset.teamSide||'stx';liveSubOutIds=liveSubOutIds.includes(id)?liveSubOutIds.filter(item=>item!==id):[...liveSubOutIds,id];if(liveSubInIds.length>liveSubOutIds.length)liveSubInIds=liveSubInIds.slice(0,liveSubOutIds.length);liveSubOutId=liveSubOutIds[0]||'';render()}));document.querySelectorAll('[data-sub-in]').forEach(button=>button.addEventListener('click',()=>{const id=button.dataset.subIn,side=button.dataset.teamSide||liveSubSide;if(side!==liveSubSide||!liveSubOutIds.length)return;liveSubInIds=liveSubInIds.includes(id)?liveSubInIds.filter(item=>item!==id):liveSubInIds.length<liveSubOutIds.length?[...liveSubInIds,id]:liveSubInIds;render()}));document.getElementById('live-sub-apply')?.addEventListener('click',()=>{const side=liveSubSide,gameId=liveGameId,key=side==='opponent'?'opponentLiveLineup':'liveLineup',current=data.games.find(item=>item.id===gameId),out=[...liveSubOutIds],incoming=[...liveSubInIds];if(!current||!out.length||out.length!==incoming.length)return;const lineup=[...(current[key]||[])];if(out.some(id=>!lineup.includes(id))||incoming.some(id=>lineup.includes(id))||new Set(incoming).size!==incoming.length)return toast('The selected lineup changed. Review the substitutions and try again');const swaps=out.map((id,index)=>[lineup.indexOf(id),incoming[index]]).sort((a,b)=>a[0]-b[0]);for(const [index,id] of swaps)lineup[index]=id;const next=structuredClone(data),game=next.games.find(item=>item.id===gameId);game[key]=lineup;data=next;liveTeamSelection=side;liveTeamTotalMode=false;livePlayerId='';liveOpponentPlayerId='';liveSubOutId='';liveSubOutIds=[];liveSubInIds=[];liveSubOpen=true;render();toast(`${out.length} substitution${out.length===1?'':'s'} applied`);queueOptimisticLiveSave()});
  const playSearch=document.getElementById('live-play-search-input');
  playSearch?.addEventListener('input',event=>{livePlaySearch=event.currentTarget.value;livePlayVisibleCount=100;updateLivePlayList(currentLiveGame())});
  document.getElementById('live-play-search-clear')?.addEventListener('click',()=>{livePlaySearch='';livePlayVisibleCount=100;const input=document.getElementById('live-play-search-input');if(input)input.value='';updateLivePlayList(currentLiveGame());input?.focus()});
  document.getElementById('live-play-list-body')?.addEventListener('click',event=>{const more=event.target.closest('[data-live-more-plays]');if(more){livePlayVisibleCount+=100;updateLivePlayList(currentLiveGame());return}const edit=event.target.closest('[data-live-edit-play]');if(edit){liveEditingPlayId=edit.dataset.liveEditPlay;render();document.getElementById('live-edit-play-form')?.scrollIntoView({block:'nearest',behavior:'smooth'});return}const remove=event.target.closest('[data-live-delete-play]');if(remove){const play=currentLiveGame()?.livePlays?.find(item=>item.id===remove.dataset.liveDeletePlay);if(!play||!confirm(`Delete ${play.label} from the play-by-play? Its player stats and score will be corrected.`))return;if(commitUndoLivePlay(play.id,liveGameId)){liveRedoStack=liveRedoStack.filter(item=>item.id!==play.id);render();toast('Play deleted and totals corrected');queueOptimisticLiveSave()}}});
  updateLivePlayList(currentLiveGame());
  document.getElementById('live-edit-play-cancel')?.addEventListener('click',()=>{liveEditingPlayId='';render()});
  document.getElementById('live-edit-play-form')?.addEventListener('submit',event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget)),game=currentLiveGame(),play=game?.livePlays?.find(item=>item.id===liveEditingPlayId),action=liveActions[fields.actionKey];if(!play||!action)return toast('This play is no longer available to edit');if((play.team==='opponent')!==Boolean(action.team==='opponent'))return toast('Choose a play type for the same team');const time=String(fields.clock||'').trim().match(/^(\d{1,2}):([0-5]\d)$/);if(!time)return toast('Enter the clock as MM:SS');const side=play.team==='opponent'?'opponent':'stx',playerId=String(fields.playerId||'');if(playerId&&!livePlayerEligibleForStat(game,side,playerId))return toast('Add this player to the on-court lineup before editing this play');const original=structuredClone(data),existingPlayIds=new Set(game.livePlays.map(item=>item.id)),index=game.livePlays.findIndex(item=>item.id===play.id),period=Number(fields.period),seconds=Number(time[1])*60+Number(time[2]),originalPeriod=Number(game.livePeriod)||1,originalRemaining=liveRemaining(game),wasRunning=Boolean(game.liveClockStartedAt),gameId=game.id;if(!commitUndoLivePlay(play.id,gameId))return;const target=data.games.find(item=>item.id===gameId);target.livePeriod=period;target.liveClockSeconds=seconds;target.liveClockStartedAt=null;liveTeamSelection=play.team;liveTeamTotalMode=play.team==='stx'&&!playerId;livePlayerId=play.team==='stx'?playerId:'';liveOpponentPlayerId=play.team==='opponent'?playerId:'';const location=fields.x!==''&&fields.y!==''?{x:Number(fields.x),y:Number(fields.y)}:null;const replacement=commitLiveAction(fields.actionKey,location,gameId,playerId);if(!replacement){data=original;liveEditingPlayId=play.id;render();return}const updated=structuredClone(data),updatedGame=updated.games.find(item=>item.id===gameId),newIndex=updatedGame.livePlays.findIndex(item=>!existingPlayIds.has(item.id));if(newIndex>=0){const [entry]=updatedGame.livePlays.splice(newIndex,1);updatedGame.livePlays.splice(Math.min(index,updatedGame.livePlays.length),0,entry)}updatedGame.livePeriod=originalPeriod;updatedGame.liveClockSeconds=originalRemaining;updatedGame.liveClockStartedAt=wasRunning?Date.now():null;data=updated;liveEditingPlayId='';livePlayerId='';liveOpponentPlayerId='';liveTeamSelection='stx';render();ensureLiveClockTicker();toast('Play updated; box score corrected');queueOptimisticLiveSave()});
  document.querySelectorAll('[data-live-edit-player]').forEach(button=>button.addEventListener('click',()=>{liveEditingPlayer={id:button.dataset.liveEditPlayer,team:button.dataset.livePlayerTeam};render()}));
  const closePlayerEditor=()=>{liveEditingPlayer=null;render()};
  document.getElementById('live-player-edit-close')?.addEventListener('click',closePlayerEditor);document.getElementById('live-player-edit-cancel')?.addEventListener('click',closePlayerEditor);document.getElementById('live-player-edit-backdrop')?.addEventListener('click',event=>{if(event.target===event.currentTarget)closePlayerEditor()});
  document.getElementById('live-edit-player-form')?.addEventListener('submit',async event=>{
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget)),id=event.currentTarget.dataset.playerId,side=event.currentTarget.dataset.team,name=String(fields.name||'').trim(),rawNumber=String(fields.number||'').trim(),number=rawNumber==='-'?'-':Number(rawNumber),position=String(fields.position||'').trim(),grade=String(fields.grade||'').trim();
    if(!name||!(number==='-'||(Number.isInteger(number)&&number>=0&&number<=99)))return toast('Enter a name and jersey number from 0 to 99, or -');
    const game=currentLiveGame(),next=structuredClone(data),practiceRoster=game?.practiceGame?practiceHomeTeam(game,next):null,opponentRosterTeam=opponentTeamForGame(game),isPracticeHome=side==='stx'&&Boolean(practiceRoster),team=side==='opponent'?next.opponentTeams?.find(item=>item.id===opponentRosterTeam?.id):isPracticeHome?next.opponentTeams?.find(item=>item.id===practiceRoster.id):null;
    const playerList=team?.players||(side==='opponent'?next.games.find(item=>item.id===liveGameId)?.opponentRoster||[]:next.players),player=playerList.find(item=>item.id===id);
    if(!player)return toast('Player no longer exists');
    if(playerList.some(item=>item.id!==id&&String(item.number)===String(number)))return toast('That jersey number is already in use');
    Object.assign(player,{name,number,position,grade});
    if(side==='opponent'&&!team)for(const row of next.games.find(item=>item.id===liveGameId)?.opponentRoster||[])if(row.id===id)Object.assign(row,{name,number,position,grade});
    for(const item of next.games||[])for(const play of item.livePlays||[])if(play.playerId===id&&play.team===side){play.playerName=name;play.playerNumber=number}
    liveEditingPlayer=null;if(await save(next))toast('Player details updated');else liveEditingPlayer={id,team:side}
  });
  document.querySelectorAll('[data-live-opponent]').forEach(button=>button.addEventListener('click',()=>{liveTeamSelection='opponent';liveOpponentPlayerId=button.dataset.liveOpponent;livePlayerId='';render()}));
  document.querySelector('[data-live-opponent-team]')?.addEventListener('click',()=>{liveTeamSelection='opponent';liveOpponentPlayerId='';livePlayerId='';render()});
  document.querySelectorAll('[data-live-back-players]').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.liveBackPlayers==='opponent'){liveTeamSelection='stx';liveOpponentPlayerId=''}else{liveTeamSelection='stx';livePlayerId='';liveOpponentPlayerId=''}render()}));
  document.getElementById('live-clock-toggle')?.addEventListener('click',toggleLiveClock);
  document.getElementById('live-clock-edit-toggle')?.addEventListener('click',()=>{liveClockEditOpen=true;render();document.getElementById('live-clock-edit-input')?.focus()});
  document.getElementById('live-clock-edit-cancel')?.addEventListener('click',()=>{liveClockEditOpen=false;render()});
  document.getElementById('live-clock-edit-form')?.addEventListener('submit',event=>{event.preventDefault();const game=currentLiveGame(),value=String(new FormData(event.currentTarget).get('clock')||'').trim(),match=value.match(/^(\d{1,2}):([0-5]\d)(?:\.([0-9]))?$/);if(!match)return toast('Enter clock as MM:SS or MM:SS.t');if(!game)return;const seconds=Number(match[1])*60+Number(match[2])+Number(match[3]||0)/10;liveClockEditOpen=false;persistLiveClockState(game.id,{liveClockStartedAt:null,liveClockSeconds:seconds});render()});
  document.querySelectorAll('[data-stx-score-color]').forEach(button=>button.addEventListener('click',()=>{const color=button.dataset.stxScoreColor,next=structuredClone(data),game=next.games.find(item=>item.id===liveGameId);if(!game)return;game.liveScoreColors={...(game.liveScoreColors||{}),stx:color};data=next;const panel=document.querySelector('[data-score-team="stx"]');if(panel){panel.style.setProperty('--score-team-bg',color);panel.style.setProperty('--score-team-ink',liveScoreInk(color))}document.querySelectorAll('[data-stx-score-color]').forEach(item=>{const active=item===button;item.classList.toggle('active',active);item.setAttribute('aria-pressed',String(active))});queueOptimisticLiveSave()}));
  document.querySelectorAll('[data-live-team-color-form]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const teamId=form.dataset.liveTeamColorForm,fields=Object.fromEntries(new FormData(form)),next=structuredClone(data),team=next.opponentTeams?.find(item=>item.id===teamId);if(!team)return toast('Saved team not found');if(!/^#[\da-f]{6}$/i.test(String(fields.main||''))||!/^#[\da-f]{6}$/i.test(String(fields.white||'')))return toast('Choose valid main and white colors');team.colors={main:fields.main,white:fields.white};for(const game of next.games||[])if(game.opponentTeamId===teamId||String(game.opponent||'').trim().toLowerCase()===String(team.name||'').trim().toLowerCase())game.liveScoreColors={...(game.liveScoreColors||{}),opponent:fields.main};if(await save(next,{renderUI:false,notify:false}))toast(`${team.name} colors saved`)}));
  document.getElementById('live-clock-reset')?.addEventListener('click',()=>{const game=currentLiveGame();if(!game)return;persistLiveClockState(game.id,{liveClockStartedAt:null,liveClockSeconds:livePeriodSeconds(game,Number(game.livePeriod)||1)});render()});
  document.querySelectorAll('[data-live-possession]').forEach(button=>button.addEventListener('click',()=>{
    const gameId=liveGameId,side=button.dataset.livePossession;
    const next=structuredClone(data),game=next.games.find(item=>item.id===gameId);if(!game)return;game.livePossession=side;data=next;const update={side};livePossessionPending.set(gameId,update);syncLiveGameControls();
    liveSaveQueue=liveSaveQueue.catch(()=>{}).then(()=>save(structuredClone(data),{renderUI:false,notify:false,keepOptimistic:true})).finally(()=>{if(livePossessionPending.get(gameId)===update){livePossessionPending.delete(gameId);syncLiveGameControls()}});
  }));
  for(const [id,step] of [['live-period-prev',-1],['live-period-next',1]])document.getElementById(id)?.addEventListener('click',()=>{const game=currentLiveGame();if(!game)return;const maxPeriod=game.practiceGame?Number.MAX_SAFE_INTEGER:13,livePeriod=Math.max(1,Math.min(maxPeriod,(Number(game.livePeriod)||1)+step));if(livePeriod===(Number(game.livePeriod)||1))return;persistLiveClockState(game.id,{livePeriod,liveClockStartedAt:null,liveClockSeconds:livePeriodSeconds(game,livePeriod)});render()});
  document.getElementById('live-finish')?.addEventListener('click',async()=>{if(!confirm('Finish this game and stop the live clock?'))return;const next=structuredClone(data),game=next.games.find(item=>item.id===liveGameId);game.liveClockStartedAt=null;game.liveClockSeconds=liveRemaining(game);game.points=Number(game.points||0);game.opponentPoints=Number(game.opponentPoints||0);game.liveCompletedAt=new Date().toISOString();await save(next);liveGameId='';render();syncOfflineLiveGame()});
  document.getElementById('live-help-button')?.addEventListener('click',()=>{liveHelpOpen=true;render();requestAnimationFrame(()=>document.querySelector('.shortcut-cheatsheet')?.scrollIntoView({behavior:'smooth',block:'start'}))});document.getElementById('live-keys-button')?.addEventListener('click',()=>{liveHelpOpen=true;render();requestAnimationFrame(()=>{const field=document.querySelector('[data-shortcut-input]');field?.scrollIntoView({behavior:'smooth',block:'center'});field?.focus()})});document.getElementById('live-help-close')?.addEventListener('click',()=>{liveHelpOpen=false;render()});document.querySelector('.live-shortcut-backdrop')?.addEventListener('click',event=>{if(event.target===event.currentTarget){liveHelpOpen=false;render()}});document.getElementById('live-bindings-reset')?.addEventListener('click',()=>{localStorage.removeItem('stx-live-bindings');render()});document.getElementById('live-bindings-form')?.addEventListener('submit',event=>{event.preventDefault();const values=Object.fromEntries(new FormData(event.currentTarget));const norm=value=>String(value).toLowerCase().replace(/\s+/g,'');const normalized=Object.values(values).map(norm);if(new Set(normalized).size!==normalized.length)return toast('Each action needs a different key');if(normalized.some(key=>! /^(shift\+)?[a-z0-9]$/.test(key)))return toast('Use one letter/number or Shift + letter/number');localStorage.setItem('stx-live-bindings',JSON.stringify(values));toast('Shortcut keys saved');render()});
  window.onkeydown=event=>{if(liveStatsRefreshInProgress||!['admin','coaches'].includes(page())||adminTab!=='live'||!currentLiveGame()||event.repeat)return;const tag=document.activeElement?.tagName;if(['INPUT','SELECT','TEXTAREA'].includes(tag)||document.activeElement?.isContentEditable)return;const key=event.key.toLowerCase();const physicalKey=event.code==='Space'?'space':event.code?.startsWith('Key')?event.code.slice(3).toLowerCase():event.code?.startsWith('Digit')?event.code.slice(5):key==='?'?'?':key;const norm=value=>String(value||'').toLowerCase().replace(/\s+/g,'');const matches=(action)=>norm(getLiveBinding(action))===`${event.shiftKey?'shift+':''}${physicalKey}`;
    if(event.key==='Escape'){if(liveHelpOpen||liveSubOpen){liveHelpOpen=false;liveSubOpen=false;liveSubOutId='';liveSubOutIds=[];liveSubInIds=[];render()}else{livePlayerId='';liveOpponentPlayerId='';liveTeamTotalMode=false;render()}return}
    if(matches('help')){event.preventDefault();liveHelpOpen=true;render();return}
    if((event.ctrlKey||event.metaKey)&&matches('redo')){event.preventDefault();redoLivePlay();return}
    if((event.ctrlKey||event.metaKey)&&matches('undo')){event.preventDefault();const last=currentLiveGame().livePlays?.at(-1);if(last)undoLivePlay(last.id);return}
    if(matches('undo')||key==='z'&&!event.ctrlKey&&!event.metaKey){const last=currentLiveGame().livePlays?.at(-1);if(last)undoLivePlay(last.id);return}
    if(liveHelpOpen||liveSubOpen)return;
    if(matches('clock')){event.preventDefault();document.getElementById('live-clock-toggle')?.click();return}
    if(matches('nextPeriod')){document.getElementById('live-period-next')?.click();return}
    if(matches('substitution')){const side=liveTeamSelection==='opponent'?'opponent':'stx',playerId=side==='opponent'?liveOpponentPlayerId:livePlayerId;openLiveSubstitution(side,playerId);return}
    if(matches('previousPlayer')||matches('nextPlayer')){event.preventDefault();const game=currentLiveGame(),side=liveTeamSelection==='opponent'?'opponent':'stx',lineup=side==='opponent'?(game.opponentLiveLineup||[]):(game.liveLineup||[]),roster=liveLineupPlayers(lineup,liveRosterForGame(game,side));if(!roster.length)return;const current=side==='opponent'?liveOpponentPlayerId:livePlayerId,index=roster.findIndex(player=>player.id===current),forward=matches('nextPlayer'),chosen=roster[(index<0?0:(index+(forward?1:-1)+roster.length)%roster.length)];liveTeamSelection=side;liveTeamTotalMode=false;if(side==='opponent')liveOpponentPlayerId=chosen.id;else livePlayerId=chosen.id;render();return}
    const stats=window.STX_STATS_CONFIG?.basketball||[];const action=stats.find(item=>matches(item.key));if(action&&(liveTeamSelection==='opponent'?Boolean(liveOpponentPlayerId)||liveTeamTotalMode:Boolean(livePlayerId)||liveTeamTotalMode)){event.preventDefault();const opposite={twoMade:'opponentTwo',threeMade:'opponentThree',ftMade:'opponentOne',twoMiss:'opponentMissTwo',threeMiss:'opponentMissThree',ftMiss:'opponentMissFt',offRebound:'opponentOffRebound',defRebound:'opponentDefRebound',assist:'opponentAssist',steal:'opponentSteal',turnover:'opponentTurnover',block:'opponentBlock',foul:'opponentFoul',tp:'opponentTp'};const actionKey=liveTeamSelection==='opponent'?(opposite[action.key]||action.key):action.key;submitLiveAction(actionKey);return}
    if(/^[1-5]$/.test(key)){const game=currentLiveGame(),side=liveTeamSelection==='opponent'?'opponent':'stx',lineup=side==='opponent'?(game.opponentLiveLineup||[]):(game.liveLineup||[]),selected=liveLineupPlayers(lineup,liveRosterForGame(game,side)),target=selected[Number(key)-1];if(target){liveTeamSelection=side;liveTeamTotalMode=false;if(side==='opponent'){liveOpponentPlayerId=target.id;livePlayerId=''}else{livePlayerId=target.id;liveOpponentPlayerId=''}render();return}}
    if(/^\d$/.test(key)&&!livePlayerId){jerseyEntryBuffer+=key;clearTimeout(jerseyEntryTimer);jerseyEntryTimer=setTimeout(()=>{jerseyEntryBuffer=''},1100);return}
    if(event.key==='Enter'&&jerseyEntryBuffer){const game=currentLiveGame(),side=liveTeamSelection==='opponent'?'opponent':'stx',lineup=side==='opponent'?(game.opponentLiveLineup||[]):(game.liveLineup||[]),player=lineup.map(id=>liveRosterForGame(game,side).find(item=>item.id===id)).find(item=>item&&String(item.number)===jerseyEntryBuffer);jerseyEntryBuffer='';if(player){liveTeamSelection=side;liveTeamTotalMode=false;if(side==='opponent'){liveOpponentPlayerId=player.id;livePlayerId=''}else{livePlayerId=player.id;liveOpponentPlayerId=''}render()}else toast('Add that player to the lineup first');return}
  };
  if(currentLiveGame())ensureLiveClockTicker();
}
function statsScanEditor(){
  const game = data.games.find(item => item.id === scannedGameId);
  const recorded = game?.playerStats || {};
  return `<section class="panel"><div class="panel-head"><h2>Scan a stats sheet</h2><span class="badge">Image OCR</span></div><div class="panel-body">
    <p>Upload one or more photos of a box score. The scanner reads both team sections, matches each side to its roster, and lets you review every number before applying anything.</p>
    <div class="scan-controls"><label>Game<select id="scan-game" ${scanBusy?'disabled':''}><option value="">Choose a game</option>${gameOptions(scannedGameId)}</select></label>${game?`<label class="scan-drop ${scanBusy?'scan-busy':''}" id="scan-drop"><input id="stats-image" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple ${scanBusy?'disabled':''}><span><strong>${scanBusy?'Reading your box score…':'Choose stats-sheet photos'}</strong><small>${scanBusy?'Keep this page open while the image is processed.':'or drag and drop up to 4 JPG, PNG or WebP images · 12 MB each'}</small></span></label><button type="button" class="small scan-drive-button" id="scan-from-drive" ${scanBusy||['idle','loading','error'].includes(drivePickerState)?'disabled':''}>${drivePickerState==='ready'?'Choose from Google Drive':drivePickerState==='loading'?'Preparing Google Drive…':drivePickerState==='setup'?'Google Drive setup needed':'Google Drive unavailable'}</button>`:`<div class="scan-game-gate"><strong>Select a game to continue</strong><span>The photo upload will appear here after you choose a game.</span></div>`}</div>
    <p class="subtext">Use a sharp, straight-on photo that includes the St. X rows, player names or jersey numbers, and these columns: PT, FG/FGA, 3PT FG/FGA, FT/FTA, REB OFF/DEF/TOT, PF, TP, A, TO, BK, S. If OCR misses a player, add that row and enter the numbers manually.</p>
    ${game&&!opponentRosterForGame(game).length?`<div class="notice">No ${esc(game.opponent)} roster is loaded, so opponent rows cannot be matched yet. <button type="button" class="small" data-admin-target="opponent">Open opponent rosters</button></div>`:''}
    ${scanImagePreview?`<div class="scan-preview"><img src="${esc(scanImagePreview)}" alt="Preview of uploaded stats sheet"><span>${esc(scanImageNames.join(' · '))}</span><button type="button" class="small" id="clear-scan-image" ${scanBusy?'disabled':''}>Clear photos</button></div>`:''}
    <div id="scan-status" class="refresh-results" role="status" aria-live="polite">${esc(scanStatus)}</div>
    ${scanReady?`<div class="scan-review-head"><div><h3>Review both team box scores</h3><p class="subtext">Confirm the side, player match, and every number against the original sheet.</p></div><button type="button" id="add-scan-player">+ Add player row</button></div><div class="table-wrap scan-table-wrap"><table class="scan-table"><thead><tr><th>Team</th><th>Jersey</th><th>Player</th>${boxScoreKeys.map(k=>`<th>${({gamesStarted:'GS',minutes:'MIN',points:'PT',fgm:'FG',fga:'FGA',tpm:'3PT FG',tpa:'3PT FGA',ftm:'FT',fta:'FTA',offensiveRebounds:'REB OFF',defensiveRebounds:'REB DEF',rebounds:'REB TOT',personalFouls:'PF',technicalFouls:'TF',disqualifications:'DQ',tp:'TP',assists:'A',turnovers:'TO',blocks:'BK',steals:'S'})[k]}</th>`).join('')}<th>Row</th></tr></thead><tbody>${scanRows.map((row,i)=>`<tr><td><select data-scan-team="${i}" aria-label="Team for ${esc(row.name||'player')}"><option value="stx" ${row.team!=='opponent'?'selected':''}>Saint Xavier</option><option value="opponent" ${row.team==='opponent'?'selected':''}>${esc(game?.opponent||'Opponent')}</option></select></td><td>${esc(row.number)}</td><td><select data-scan-player="${i}"><option value="">Match player</option>${orderedRoster(row.team==='opponent'?opponentRosterForGame(game):data.players).map(p=>`<option value="${esc(p.id)}" ${row.playerId===p.id?'selected':''}>#${esc(rosterJerseyDisplay(p.number))} ${esc(p.name)}</option>`).join('')}</select></td>${boxScoreKeys.map(k=>`<td><input data-scan-value="${i}" data-key="${k}" type="number" min="0" step="1" aria-label="${esc(statLabels[k])} for ${esc(row.name||'player')}" value="${row.stats[k]??''}"></td>`).join('')}<td><button type="button" class="small danger" data-remove-scan-row="${i}" aria-label="Remove row for ${esc(row.name||'unmatched player')}">Remove</button></td></tr>`).join('')||`<tr><td colspan="${boxScoreKeys.length+4}" class="scan-empty">No player rows matched. Add a row for each player you want to enter.</td></tr>`}</tbody></table></div>
    ${scanOcrText?`<details class="scan-ocr-text"><summary>Show text read from the image</summary><pre>${esc(scanOcrText)}</pre></details>`:''}
    <div class="scan-actions"><span class="subtext">Only team sides with matched rows are replaced. Saint Xavier season totals adjust by the difference.</span><button class="primary" id="apply-scan" ${!game?'disabled':''}>Apply reviewed stats</button></div>`:''}
    ${game&&(Object.keys(recorded).length||Object.keys(game.opponentPlayerStats||{}).length)?`<div class="notice">This game already has player stats for one or both teams. Applying a new sheet replaces both box scores and adjusts Saint Xavier season totals by the difference.</div>`:''}
  </div></section>`;
}
function coachStatsEditor(){
  const isSeason=coachStatsScopeId==='season';
  const game=isSeason?null:data.games.find(item=>item.id===coachStatsScopeId);
  const scopeExists=isSeason||Boolean(game);
  if(!scopeExists)coachStatsScopeId='season';
  const keys=isSeason?statKeys:boxScoreKeys;
  const labels={games:'GP',gamesStarted:'GS',minutes:'MIN',technicalFouls:'TF',disqualifications:'DQ',points:'PT',fgm:'FG',fga:'FGA',tpm:'3PT FG',tpa:'3PT FGA',ftm:'FT',fta:'FTA',offensiveRebounds:'REB OFF',defensiveRebounds:'REB DEF',rebounds:'REB TOT',personalFouls:'PF',tp:'TP',assists:'A',turnovers:'TO',blocks:'BK',steals:'S'};
  const rows=orderedRoster().map(player=>{const values=isSeason?seasonPlayerStats(player):(game?.playerStats?.[player.id]||{});return `<tr><th scope="row"><span class="table-num">${esc(rosterJerseyDisplay(player.number))}</span>${esc(player.name)}</th>${keys.map(key=>`<td><input class="coach-stat-input" type="number" min="0" step="1" inputmode="numeric" data-coach-stat-player="${esc(player.id)}" data-coach-stat-key="${key}" aria-label="${esc(player.name)} ${esc(statLabels[key]||key)}" value="${values[key]??''}"></td>`).join('')}</tr>`}).join('');
  return `<section class="panel coach-stats-editor"><div class="panel-head"><div><p class="eyebrow">Coaches workspace</p><h2>Edit/Add player stats</h2></div><span class="badge">${data.players.length} players</span></div><div class="panel-body"><p>Edit season totals or select a game to edit every player's box score. Players are listed by jersey number.</p><label class="player-game-select">Edit stats for<select id="coach-stats-scope"><option value="season" ${isSeason?'selected':''}>Season totals · ${esc(data.season)}</option>${orderedGames().map(item=>`<option value="${esc(item.id)}" ${item.id===game?.id?'selected':''}>${esc(gameLabel(item))}</option>`).join('')}</select></label>${game?`<p class="subtext player-game-context">${esc(gameLabel(game))} · ${esc(game.gameType||'Unspecified')}</p>`:''}<div class="table-wrap coach-stat-table-wrap"><table><thead><tr><th scope="col">Player</th>${keys.map(key=>`<th scope="col">${esc(labels[key]||key)}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="${keys.length+1}">No players are on the roster yet.</td></tr>`}</tbody></table></div><div class="scan-actions"><span class="subtext">${isSeason?'Saving updates season totals only.':'Saving replaces this game box score; scrimmages stay out of season totals.'}</span><button class="primary" id="save-coach-stats" ${!data.players.length?'disabled':''}>Save player stats</button></div></div></section><details class="coach-scan-details" ${scanPanelOpen?'open':''}><summary>Scan a stats sheet</summary>${statsScanEditor()}</details>`;
}

function parseScannedRows(text, roster=orderedRoster(), team='stx'){
  const lines=text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const rows=[]; const used=new Set();
  const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
  const editDistance=(a,b)=>{const row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let diagonal=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const above=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,diagonal+(a[i-1]===b[j-1]?0:1));diagonal=above}}return row[b.length]};
  for(const player of orderedRoster(roster)){
    const target=norm(player.name);
    let line=lines.find(candidate=>!used.has(candidate)&&norm(candidate).includes(target));
    const jersey=String(player.number);
    if(!line){const surname=norm(player.name.split(' ').at(-1));line=lines.find(candidate=>!used.has(candidate)&&new RegExp(`(?:^|\\D)${jersey}(?:\\D|$)`).test(candidate)&&norm(candidate).includes(surname));}
    if(!line){const candidates=lines.filter(candidate=>!used.has(candidate)).map(candidate=>({candidate,score:1-editDistance(target,norm(candidate).replace(/\d/g,''))/Math.max(target.length,norm(candidate).replace(/\d/g,'').length)})).filter(item=>item.score>=.82).sort((a,b)=>b.score-a.score);if(candidates.length===1||candidates[0]?.score>(candidates[1]?.score??0)+.12)line=candidates[0]?.candidate}
    if(!line)continue;
    used.add(line);
    const cleaned=line.replace(new RegExp(player.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'),' ');
    const values=[...cleaned.matchAll(/\b\d+\b/g)].map(match=>Number(match[0]));
    const isJerseyFirst=values[0]===Number(player.number);
    let statsValues=values.slice(isJerseyFirst?1:0);
    // Some standard box scores place minutes before points; skip that extra leading value.
    if(statsValues.length>boxScoreKeys.length)statsValues=statsValues.slice(statsValues.length-boxScoreKeys.length);
    const stats=Object.fromEntries(boxScoreKeys.map((key,index)=>[key,statsValues[index]??'']));
    rows.push({number:player.number,name:player.name,playerId:player.id,team,stats});
  }
  return rows;
}

async function getStatsOcrWorker(statusElement,totalFiles){
  if(!window.Tesseract){await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';script.onload=resolve;script.onerror=()=>reject(Error('Could not load image recognition. Check your internet connection and try again.'));document.head.append(script)})}
  if(!scanOcrWorker)scanOcrWorker=await Tesseract.createWorker('eng',1,{logger:message=>{if(message.status==='recognizing text'&&statusElement)statusElement.textContent=`Reading stats sheet ${message.fileIndex||''}… ${Math.round((message.progress||0)*100)}%`}});
  return scanOcrWorker;
}

async function prepareStatsPhoto(file){
  const bitmap=await createImageBitmap(file);
  const longest=Math.max(bitmap.width,bitmap.height);
  const scale=Math.min(2800/longest,Math.max(1,1800/longest));
  const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const image=context.getImageData(0,0,canvas.width,canvas.height);
  for(let i=0;i<image.data.length;i+=4){const gray=.299*image.data[i]+.587*image.data[i+1]+.114*image.data[i+2];const contrast=Math.max(0,Math.min(255,(gray-128)*1.28+128));image.data[i]=image.data[i+1]=image.data[i+2]=contrast}
  context.putImageData(image,0,0);return canvas;
}
function loadDriveScript(id,src){
  if(document.getElementById(id)?.dataset.loaded==='true')return Promise.resolve();
  return new Promise((resolve,reject)=>{let script=document.getElementById(id);if(!script){script=document.createElement('script');script.id=id;script.src=src;script.async=true}script.addEventListener('load',()=>{script.dataset.loaded='true';resolve()},{once:true});script.addEventListener('error',()=>reject(Error('Google Drive could not be loaded. Check your internet connection.')),{once:true});if((id==='google-drive-picker-loader'&&window.gapi)||(id==='google-identity-loader'&&window.google?.accounts?.oauth2)){script.dataset.loaded='true';resolve()}else if(!script.isConnected)document.head.append(script)})
}
async function ensureDrivePicker(){
  if(!drivePickerScriptsPromise)drivePickerScriptsPromise=Promise.all([loadDriveScript('google-drive-picker-loader','https://apis.google.com/js/api.js'),loadDriveScript('google-identity-loader','https://accounts.google.com/gsi/client')]).then(()=>new Promise((resolve,reject)=>window.gapi.load('picker',{callback:resolve,onerror:()=>reject(Error('Google Picker did not load.')),ontimeout:()=>reject(Error('Google Picker took too long to load.')),timeout:12000})));
  return drivePickerScriptsPromise;
}
function updateDrivePickerControl(){const button=document.getElementById('scan-from-drive');if(!button)return;button.disabled=scanBusy||['idle','loading','error'].includes(drivePickerState);button.textContent=drivePickerState==='ready'?'Choose from Google Drive':drivePickerState==='loading'?'Preparing Google Drive…':drivePickerState==='setup'?'Google Drive setup needed':'Google Drive unavailable';button.title=drivePickerState==='setup'?'Configure Google Picker API, Drive API, and the three GOOGLE_DRIVE_* Vercel variables.':''}
function prepareDrivePicker(){
  if(drivePickerState!=='idle')return;
  drivePickerState='loading';updateDrivePickerControl();
  api('/api/google-drive-config').then(async config=>{drivePickerConfig=config;if(!config.configured){drivePickerState='setup';return}await ensureDrivePicker();drivePickerState='ready'}).catch(()=>{drivePickerState='error'}).finally(updateDrivePickerControl);
}
function useDriveStatsSheet(button){
  if(!scannedGameId)return toast('Choose a game before selecting a stats sheet');
  if(drivePickerState==='setup')return toast('Set the Google Drive API key, OAuth client ID, and project number in Vercel first');
  if(drivePickerState!=='ready'||!drivePickerConfig)return toast('Google Drive is still preparing. Try again in a moment.');
  button.disabled=true;scanStatus='Sign in to Google to choose stats-sheet photos.';const status=document.getElementById('scan-status');if(status)status.textContent=scanStatus;
  const tokenClient=google.accounts.oauth2.initTokenClient({client_id:drivePickerConfig.clientId,scope:'https://www.googleapis.com/auth/drive.file',callback:async response=>{
    if(response.error||!response.access_token){scanStatus='Google Drive sign-in was not completed.';const current=document.getElementById('scan-status');if(current)current.textContent=scanStatus;updateDrivePickerControl();return}
    driveAccessToken=response.access_token;
    const view=new google.picker.DocsView(google.picker.ViewId.DOCS).setIncludeFolders(false).setSelectFolderEnabled(false).setMimeTypes('image/jpeg,image/png,image/webp');
    const picker=new google.picker.PickerBuilder().setAppId(String(drivePickerConfig.appId)).setDeveloperKey(drivePickerConfig.apiKey).setOAuthToken(driveAccessToken).setTitle('Choose stats-sheet photos').enableFeature(google.picker.Feature.MULTISELECT_ENABLED).setMaxItems(4).addView(view).setCallback(async result=>{
      if(result.action!==google.picker.Action.PICKED){updateDrivePickerControl();return}
      try{
        const docs=result.docs||[];if(!docs.length)throw Error('No photos were selected.');
        const files=await Promise.all(docs.map(async doc=>{if(!['image/jpeg','image/png','image/webp'].includes(doc.mimeType))throw Error(`${doc.name||'Selected file'} is not a JPG, PNG or WebP image.`);const response=await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}?alt=media`,{headers:{Authorization:`Bearer ${driveAccessToken}`}});if(!response.ok)throw Error(`Could not download ${doc.name||'the selected image'} from Drive (${response.status}).`);const blob=await response.blob();return new File([blob],doc.name||'stats-sheet-image',{type:doc.mimeType})}));
        await processStatsImages(files);
      }catch(error){scanStatus=error.message||'Could not read the selected Drive images.';const current=document.getElementById('scan-status');if(current)current.textContent=scanStatus;updateDrivePickerControl()}
    }).build();picker.setVisible(true);
  }});
  tokenClient.requestAccessToken({prompt:driveAccessToken?'':'consent'});
}
const stxPinnedColors=[['White','#FFFFFF'],['Green (Pine)','#062D20'],['Gold','#F3BA29']];
const catalogTeamColorDefaults={main:'#12543F',white:'#FFFFFF'};
function teamCatalogEditor(){
  const teams=opponentTeams().filter(team=>!team.practiceOnly).sort((a,b)=>a.name.localeCompare(b.name));
  const permissions=currentSession?.permissions||{},canAddTeams=currentSession?.isPrimaryAdmin||currentSession?.isCoach||permissions.editGames,canEditColors=canAddTeams||permissions.editStats||permissions.editTeamColors;
  return `<section class="panel team-catalog"><div class="panel-head"><div><p class="eyebrow">Stats program setup</p><h2>Team catalog</h2></div><span class="badge">${teams.length} saved teams</span></div><div class="panel-body"><p>Save a main color and white color for each opponent. ${canEditColors?'Changes apply to that team’s scoreboard in the live stat program.':'Team colors are view only for this account.'}</p><h3>St. X colors</h3><div class="team-catalog-pinned">${stxPinnedColors.map(([name,color])=>`<span><i style="--team-swatch:${color}"></i><b>${name}</b></span>`).join('')}</div><hr><h3>Saved teams</h3>${canAddTeams?'<form id="team-catalog-add" class="form-grid"><label>Add team<input name="name" maxlength="80" placeholder="School or team name" required></label><button class="small" type="submit">Save team</button></form>':''}<div class="team-catalog-list">${teams.map(team=>{const colors={...catalogTeamColorDefaults,...team.colors,main:team.colors?.main||team.colors?.color||team.colors?.primary||catalogTeamColorDefaults.main,white:team.colors?.white||team.colors?.secondary||'#FFFFFF'};return `<form class="team-catalog-row" data-team-catalog-form="${esc(team.id)}"><strong>${esc(team.name)}</strong><label>Main color<input type="color" name="main" value="${esc(colors.main)}" ${canEditColors?'':'disabled'} aria-label="Main color for ${esc(team.name)}"></label><label>White<input type="color" name="white" value="${esc(colors.white)}" ${canEditColors?'':'disabled'} aria-label="White color for ${esc(team.name)}"></label>${canEditColors?'<button type="submit" class="small">Save colors</button>':''}</form>`}).join('')||`<p class="empty">${canAddTeams?'No saved opponent teams yet. Add a team above or add an opponent in the schedule.':'No saved teams yet.'}</p>`}</div></div></section>`;
}
function gameEditor() {
  const game = data.games.find(item => item.id === editingGameId);
  const values = game || {};
  const catalogTeams=opponentTeams().filter(team=>!team.practiceOnly).sort((a,b)=>a.name.localeCompare(b.name));
  return `<section class="panel"><div class="panel-head"><h2>${game ? 'Edit game' : addingTournamentId ? 'Add tournament game' : 'Add a game'}</h2></div>
    <div class="panel-body"><form id="game-form">
      <div class="form-grid">
        ${input('date', 'Date', values.date, 'date')}
        <label>Saved team (optional)<select name="opponentTeamId"><option value="">Enter a new opponent below</option>${catalogTeams.map(team=>`<option value="${esc(team.id)}" ${values.opponentTeamId===team.id?'selected':''}>${esc(team.name)}</option>`).join('')}</select></label>
        ${input('opponent', 'Opponent', values.opponent)}
        ${gameSelect('location', 'Home / Away / Neutral', gameLocations, values.location,
          game ? 'Unspecified' : 'Choose a location', !game)}
        ${gameSelect('gameType', 'Game type', gameTypes, game ? values.gameType : (addingTournamentId ? 'Regular season tournament' : gameTypes[0]),
          game ? 'Unspecified' : '', !game)}
        <label>Tournament<select name="tournamentId"><option value="">No tournament</option>${tournamentParents().map(parent=>`<option value="${esc(parent.id)}" ${(values.tournamentId || addingTournamentId)===parent.id?'selected':''}>${esc(parent.opponent)}</option>`).join('')}</select></label>
        ${input('time', 'Time (ET)', values.time)}
        ${input('venue', 'Venue', values.venue)}
        ${input('points', 'St. X points (blank if upcoming)', values.points, 'number')}
        ${input('opponentPoints', 'Opponent points (blank if upcoming)', values.opponentPoints, 'number')}
      </div>
      <button class="primary">${game ? 'Save changes' : 'Save game'}</button>
      ${game || addingTournamentId ? '<button type="button" id="cancel-game-edit">Cancel</button>' : ''}
    </form></div></section>
    <section class="panel"><div class="panel-head"><h2>Game schedule</h2><button type="button" class="primary small" id="add-schedule-game">+ Add game</button></div>
      ${tournamentParents().map(parent=>`<details class="tournament-dropdown"><summary><strong>${esc(parent.opponent)}</strong><span>${tournamentGames(parent.id).length ? `${tournamentGames(parent.id).length} games` : 'Games will appear later'}</span></summary><button type="button" class="small" data-add-tournament-game="${esc(parent.id)}">+ Add game to tournament</button>${tournamentGames(parent.id).map(item=>`<div class="admin-row"><div class="player-info"><strong>${esc(formatDisplayDate(item.date))} · ${esc(item.opponent)} · ${n(item.points)} – ${n(item.opponentPoints)}</strong><small>${[item.location,item.gameType].filter(Boolean).map(esc).join(' · ')}</small></div><button type="button" class="small" data-edit-game="${esc(item.id)}">Edit</button><button type="button" class="small danger" data-delete-game="${esc(item.id)}">Delete</button></div>`).join('')}</details>`).join('')}${orderedGames().filter(item=>!item.tournamentId).map(item => `<div class="admin-row">
        <div class="player-info"><strong>${esc(formatDisplayDate(item.date))} · ${esc(item.opponent)} · ${n(item.points)} – ${n(item.opponentPoints)}</strong>
          <small>${[item.location,item.gameType].filter(Boolean).map(esc).join(' · ')}</small></div>
        <button type="button" class="small" data-edit-game="${esc(item.id)}">Edit</button>
        <button type="button" class="small danger" data-delete-game="${esc(item.id)}">Delete</button>
      </div>`).join('') || '<div class="empty">No games entered.</div>'}
    </section>`;
}

function bindGameEditor() {
  document.querySelector('#game-form [name="opponentTeamId"]')?.addEventListener('change',event=>{const team=opponentTeams().find(item=>item.id===event.currentTarget.value),field=document.querySelector('#game-form [name="opponent"]');if(team&&field)field.value=team.name});
  document.getElementById('add-schedule-game')?.addEventListener('click',()=>{editingGameId='';addingTournamentId='';render();document.querySelector('#game-form [name="date"]')?.focus()});
  document.querySelectorAll('[data-add-tournament-game]').forEach(button=>button.onclick=()=>{editingGameId='';addingTournamentId=button.dataset.addTournamentGame;render();document.querySelector('#game-form [name="opponent"]').focus()});
  document.querySelectorAll('[data-edit-game]').forEach(button => {
    button.onclick = () => {
      editingGameId = button.dataset.editGame;
      addingTournamentId = '';
      render();
      document.querySelector('#game-form [name="opponent"]').focus();
    };
  });
  document.getElementById('cancel-game-edit')?.addEventListener('click', () => {
    editingGameId = '';
    render();
    document.querySelector('#game-form [name="date"]').focus();
  });
  document.getElementById('game-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    const existing = data.games.find(item => item.id === editingGameId);
    fields.opponent = fields.opponent.trim();
    const selectedTeamId=String(fields.opponentTeamId||'').trim();
    if(selectedTeamId){const selectedTeam=opponentTeams().find(team=>team.id===selectedTeamId);if(!selectedTeam)return toast('Choose a saved team');fields.opponent=selectedTeam.name;fields.opponentTeamId=selectedTeam.id;}else delete fields.opponentTeamId;
    if (!fields.opponent || !fields.date) return toast('Enter a date and opponent');
    if (!existing && (!gameLocations.includes(fields.location) || !gameTypes.includes(fields.gameType))) {
      return toast('Choose a location and game type');
    }
    for (const key of ['points', 'opponentPoints']) {
      fields[key] = fields[key] === '' ? null : Number(fields[key]);
      if (fields[key] !== null && (!Number.isSafeInteger(fields[key]) || fields[key] < 0)) {
        return toast('Enter scores as nonnegative whole numbers');
      }
    }
    const tournamentId = fields.tournamentId || addingTournamentId || '';
    if (tournamentId && !tournamentParents().some(parent=>parent.id===tournamentId)) return toast('Choose a valid tournament');
    if (tournamentId) fields.gameType = 'Regular season tournament';
    if (tournamentId) fields.tournamentId = tournamentId; else delete fields.tournamentId;
    const next = structuredClone(data);
    const updated = {...existing, ...fields, season: existing?.season || data.season, id: existing?.id || uid()};
    if (!tournamentId) delete updated.tournamentId;
    if (existing) {
      applyGameStatsToSeason(next,updated,existing.playerStats||{},existing.playerStats||{},seasonStatsWereIncluded(existing));
      const index = next.games.findIndex(item => item.id === existing.id);
      next.games[index] = updated;
      if (existing.date !== updated.date || existing.opponent !== updated.opponent) {
        next.deflections = next.deflections.map(play => playGameId(play) === existing.id
          ? {...play, gameId: existing.id, date: updated.date, opponent: updated.opponent}
          : play);
      }
    } else {
      updated.seasonStatsIncluded=gameCountsTowardSeasonStats(updated);
      next.games.push(updated);
    }
    form.inert = true;
    if (!await save(next)) form.inert = false;
  });
}

function deflectionTotalsEditor() {
  const roster = orderedRoster();
  const game = data.games.find(item => item.id === deflectionGameId);
  const legacyTotal = roster.reduce((sum, player) => sum + (player.unchartedDeflections || 0), 0);
  return `<section class="panel"><div class="panel-head"><h2>Deflections by game</h2></div><div class="panel-body">
    <label>Game<select id="admin-deflection-game">
      <option value="">Choose a game</option>${gameOptions(deflectionGameId)}
    </select></label><label>Print order<select id="def-print-order"><option value="both" ${deflectionPrintOrder==='both'?'selected':''}>Both: jersey and high to low</option><option value="jersey" ${deflectionPrintOrder==='jersey'?'selected':''}>Jersey number</option><option value="high" ${deflectionPrintOrder==='high'?'selected':''}>Highest to lowest</option></select></label><button type="button" class="small" id="print-deflections">Print chart / Save PDF</button>
    ${legacyTotal ? '<p class="subtext">Previously entered season counts are preserved in the Complete editor. Assign counts to individual games here to include them in reports.</p>' : ''}
    ${game && roster.length ? `<form id="deflection-totals-form">
      <p>Enter each player’s total for this game, including any individual plays already logged. Leave blank if unrecorded.</p>
      ${roster.map(player => {
        const logged = data.deflections.filter(play => play.playerId === player.id && playGameId(play) === game.id).length;
        const entry = gameDeflectionEntries().find(item => item.playerId === player.id && item.gameId === game.id);
        const value = entry || logged ? logged + (entry?.extra || 0) : '';
        return `<label class="deflection-total-row">
          <span class="jersey">${esc(rosterJerseyDisplay(player.number))}</span><span>${esc(player.name)}</span>
          <input type="number" name="${esc(player.id)}" aria-label="Deflection total for ${esc(player.name)}"
            min="${logged}" max="${Number.MAX_SAFE_INTEGER}" step="1" value="${value}">
        </label>`;
      }).join('')}
      <button class="primary">Save game totals</button>
    </form>` : '<p class="subtext">Choose a scheduled game to enter totals for the roster.</p>'}
  </div></section>`;
}

function staffOrderButtons(kind, index, count, label) {
  return `<div class="staff-order" role="group" aria-label="Reorder ${esc(label)}">
    <button type="button" class="small" data-staff-order="${kind}" data-index="${index}" data-step="-1"
      aria-label="Move ${esc(label)} up" title="Move up" ${index === 0 ? 'disabled' : ''}>↑</button>
    <button type="button" class="small" data-staff-order="${kind}" data-index="${index}" data-step="1"
      aria-label="Move ${esc(label)} down" title="Move down" ${index === count - 1 ? 'disabled' : ''}>↓</button>
  </div>`;
}

function staffEditor() {
  const groups = data.staff || [];
  staffGroupIndex = Math.min(staffGroupIndex, groups.length);
  const group = groups[staffGroupIndex];
  const member = group?.members[staffMemberIndex];
  if (!member) staffMemberIndex = null;
  return `<div class="split" id="staff-editor">
    <section class="panel">
      <div class="panel-head"><h2>Staff sections</h2><button type="button" class="small" id="add-staff-group">+ Add section</button></div>
      <div class="panel-body">
        ${groups.length ? `<label>Section<select id="staff-group">
          ${groups.map((item, index) => `<option value="${index}" ${index === staffGroupIndex ? 'selected' : ''}>${esc(item.title)}</option>`).join('')}
          ${group ? '' : `<option value="${groups.length}" selected>New section</option>`}
        </select></label>` : ''}
        ${group ? `<div class="staff-section-order">
          <span>Section ${staffGroupIndex + 1} of ${groups.length}</span>
          ${staffOrderButtons('section', staffGroupIndex, groups.length, group.title)}
        </div>` : ''}
        <form id="staff-group-form">
          ${input('title', 'Section title', group?.title)}
          <label>Section note<textarea name="note" rows="2">${esc(group?.note)}</textarea></label>
          <button class="primary">${group ? 'Save section' : 'Create section'}</button>
        </form>
      </div>
      ${group ? `<div class="panel-head"><h2>People in this section</h2><button type="button" class="small" id="add-staff-member">+ Add person</button></div>
        ${group.members.map((item, index) => `<div class="admin-row staff-member-row">
          <div class="player-info"><strong>${esc(item.name)}</strong><small>${esc(item.role)}</small></div>
          ${staffOrderButtons('person', index, group.members.length, item.name)}
          <button type="button" class="small" data-edit-staff="${index}">Edit</button>
          <button type="button" class="small danger" data-remove-staff="${index}">Remove</button>
        </div>`).join('') || '<p class="panel-body">No entries yet.</p>'}` : ''}
    </section>
    ${group ? `<section class="panel">
      <div class="panel-head"><h2>${staffMemberIndex == null ? 'Add a staff member' : 'Edit staff member'}</h2></div>
      <div class="panel-body"><form id="staff-member-form">
        ${input('name','Name',member?.name)}
        ${input('role','Role',member?.role)}
        <label>Description<textarea name="detail" rows="3">${esc(member?.detail)}</textarea></label>
        <div class="staff-photo-editor">${member?.photo?`<img src="${esc(member.photo)}" alt="Current photo of ${esc(member.name)}">`:'<div class="staff-photo-empty">No photo uploaded</div>'}<label>Staff photo<input type="file" name="photoFile" accept="image/*"><small>Photos are resized before saving.</small></label>${member?.photo?'<label class="staff-photo-remove"><input type="checkbox" name="removePhoto"> Remove current photo</label>':''}</div>
        <button class="primary">Save staff member</button>
      </form></div>
    </section>` : ''}
  </div>`;
}

function bindStaffEditor() {
  document.querySelectorAll('[data-staff-order]').forEach(button => {
    button.onclick = async () => {
      const {staffOrder, index, step} = button.dataset;
      const from = Number(index);
      const to = from + Number(step);
      const next = structuredClone(data);
      const isSection = staffOrder === 'section';
      const list = isSection ? next.staff : next.staff[staffGroupIndex].members;
      if (to < 0 || to >= list.length) return;
      const [entry] = list.splice(from, 1);
      list.splice(to, 0, entry);

      const previousGroup = staffGroupIndex;
      const previousMember = staffMemberIndex;
      if (isSection) staffGroupIndex = to;
      else if (staffMemberIndex === from) staffMemberIndex = to;
      else if (staffMemberIndex === to) staffMemberIndex = from;

      const editor = document.getElementById('staff-editor');
      editor.inert = true;
      if (!await save(next)) {
        staffGroupIndex = previousGroup;
        staffMemberIndex = previousMember;
        editor.inert = false;
        button.focus();
        return;
      }
      const moved = `[data-staff-order="${staffOrder}"][data-index="${to}"]`;
      (document.querySelector(`${moved}[data-step="${step}"]:enabled`) ||
        document.querySelector(`${moved}:enabled`))?.focus();
    };
  });
  document.getElementById('staff-group')?.addEventListener('change', event => {
    staffGroupIndex = Number(event.target.value);
    staffMemberIndex = null;
    render();
  });
  document.getElementById('add-staff-group')?.addEventListener('click', () => {
    staffGroupIndex = (data.staff || []).length;
    staffMemberIndex = null;
    render();
    document.querySelector('#staff-group-form [name="title"]').focus();
  });
  document.getElementById('add-staff-member')?.addEventListener('click', () => {
    staffMemberIndex = null;
    render();
    document.querySelector('#staff-member-form [name="name"]').focus();
  });
  document.querySelectorAll('[data-edit-staff]').forEach(button => {
    button.onclick = () => {
      staffMemberIndex = Number(button.dataset.editStaff);
      render();
      document.querySelector('#staff-member-form [name="name"]').focus();
    };
  });
  document.querySelectorAll('[data-remove-staff]').forEach(button => {
    button.onclick = async () => {
      const index = Number(button.dataset.removeStaff);
      const member = data.staff[staffGroupIndex].members[index];
      if (!confirm(`Remove ${member.name} from the Staff page?`)) return;
      const next = structuredClone(data);
      next.staff[staffGroupIndex].members.splice(index, 1);
      staffMemberIndex = null;
      await save(next);
    };
  });
  document.getElementById('staff-group-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = new FormData(event.target);
    const title = form.get('title').trim();
    if (!title) return toast('Enter a section title');
    const next = structuredClone(data);
    next.staff ??= [];
    const group = next.staff[staffGroupIndex] || {members: []};
    next.staff[staffGroupIndex] = {...group, title, note: form.get('note').trim()};
    await save(next);
  });
  document.getElementById('staff-member-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget, values = new FormData(form);
    const fields = {name:String(values.get('name')||'').trim(),role:String(values.get('role')||'').trim(),detail:String(values.get('detail')||'').trim()};
    if (!fields.name || !fields.role) return toast('Enter a name and role');
    const next = structuredClone(data);
    const members = next.staff[staffGroupIndex].members;
    const index = staffMemberIndex ?? members.length;
    const previousPhoto=members[index]?.photo||'';let photo=values.get('removePhoto')==='on'?'':previousPhoto;
    const photoFile=values.get('photoFile');
    if(photoFile?.size)try{photo=await optimizeStaffPhoto(photoFile)}catch(error){return toast(error.message)}
    members[index] = {...members[index], ...fields, photo};
    if (await save(next)) {
      staffMemberIndex = null;
      render();
    }
  });
}

function isLiveStatsContext(){return ['admin','coaches'].includes(page())&&adminTab==='live'&&Boolean(liveGameId)}
let offlineSyncing=false,offlineSyncPending=false,liveStatsRefreshInProgress=false;
function updateConnectivityBadge(){const badge=document.getElementById('connection-status');if(!badge)return;badge.classList.toggle('is-offline',!navigator.onLine);badge.textContent=!navigator.onLine?'Offline · saved on this iPad':offlineSyncing?'Syncing…':offlineSyncPending?(currentLiveGame()?'Online · sync after game':'Online · sync pending'):'Online';badge.setAttribute('aria-label',badge.textContent)}
function persistRefreshContext(){if(!siteAuthenticated||!data)return;try{sessionStorage.setItem('stx-refresh-context',JSON.stringify({page:page(),adminTab,playerTab,playerStatsGameId,liveGameId,scrollY:window.scrollY}))}catch{}}
function restoreRefreshContext(){let saved;try{saved=JSON.parse(sessionStorage.getItem('stx-refresh-context')||'null')}catch{return}if(!saved||typeof saved.page!=='string'||!/^[a-z0-9/_-]+$/i.test(saved.page))return;if(saved.page!==page())window.history.replaceState(null,'',`${location.pathname}${location.search}#${saved.page}`);if(saved.adminTab&&saved.adminTab!=='practice-stats'&&(saved.adminTab==='users'?currentSession?.isPrimaryAdmin:canAdminTab(saved.adminTab)))adminTab=saved.adminTab;if(saved.playerTab)playerTab=saved.playerTab;if(saved.playerStatsGameId==='season'||data.games.some(game=>game.id===saved.playerStatsGameId))playerStatsGameId=saved.playerStatsGameId;if(data.games.some(game=>game.id===saved.liveGameId))liveGameId=saved.liveGameId;requestAnimationFrame(()=>window.scrollTo(0,Math.max(0,Number(saved.scrollY)||0)))}
async function refreshWholeWebsite(){if(['admin','coaches'].includes(page())&&adminTab==='live'){await refreshStatsDeskData();return}const button=document.getElementById('stats-refresh');if(button){button.disabled=true;button.textContent='Refreshing…'}try{if(liveGameId&&['admin','coaches'].includes(page())&&adminTab==='live'){while(true){const queue=liveSaveQueue;await queue.catch(()=>{});if(queue===liveSaveQueue)break}}if(teamEfficiencySaveRunning||teamEfficiencyQueuedSnapshot)await teamEfficiencySaveQueue.catch(()=>{});sessionStorage.setItem('stx-refresh-context',JSON.stringify({page:page(),adminTab,playerTab,playerStatsGameId,liveGameId,scrollY:window.scrollY}));window.location.reload()}catch(error){if(button){button.disabled=false;button.textContent='↻ Refresh'}toast(`Refresh failed: ${error.message}`)}}
async function syncOfflineLiveGame(){if(!navigator.onLine||offlineSyncing)return;const pending=await offlineRead(offlinePendingKey);if(!pending)return;offlineSyncPending=true;offlineSyncing=true;updateConnectivityBadge();try{const remote=await api('/api/data','GET',undefined,{networkOnly:true}),merged=mergeOfflineGame(remote,pending);await api('/api/data','PUT',merged);const synced=await api('/api/data','GET',undefined,{networkOnly:true});data=currentLiveGame()?.id===pending.gameId?mergeOfflineGame(synced,{base:pending.data,data:structuredClone(data),gameId:pending.gameId}):synced;await offlineRemove(offlinePendingKey);offlineSyncPending=false;toast('Offline game stats synced');render()}catch(error){offlineSyncPending=true;toast(`Offline stats are still saved on this iPad. Sync will retry: ${error.message}`)}finally{offlineSyncing=false;updateConnectivityBadge()}}
async function refreshStatsDeskData(){
  const button=document.getElementById('live-save-refresh')||document.getElementById('stats-refresh'),inLiveProgram=['admin','coaches'].includes(page())&&adminTab==='live';
  if(button){button.disabled=true;button.textContent='Saving…'}
  if(inLiveProgram){liveStatsRefreshInProgress=true;app.inert=true;app.setAttribute('aria-busy','true')}
  try{
    if(!navigator.onLine){render();toast('Offline · live stats are saved on this device and will sync when internet returns');return}
    if(teamEfficiencySaveRunning||teamEfficiencyQueuedSnapshot)await teamEfficiencySaveQueue.catch(()=>{});
    let merged,hasPending=false;
    while(true){
      const queueAtStart=liveSaveQueue;
      if(inLiveProgram){const saved=await queueAtStart;if(saved===false)throw Error('A live stat could not be saved. Keep this game open and try Refresh again.')}
      const remote=await api('/api/data','GET',undefined,{networkOnly:true});
      if(inLiveProgram&&queueAtStart!==liveSaveQueue)continue;
      let candidate=remote,pendingChanged=false;
      const livePending=await offlineRead(offlinePendingKey),practicePending=currentSession?.isPrimaryAdmin?await offlineRead('practice-sessions-local'):null,efficiencyPending=teamEfficiencyOfflinePending||await offlineRead(teamEfficiencyPendingKey);
      if(livePending){candidate=mergeOfflineGame(candidate,livePending);pendingChanged=true}
      if(practicePending?.sessions){const sessions=new Map((candidate.practiceSessions||[]).map(session=>[session.id,session]));for(const session of practicePending.sessions){const saved=sessions.get(session.id);if(!saved||String(session.modifiedAt||'')>String(saved.modifiedAt||''))sessions.set(session.id,session)}candidate.practiceSessions=[...sessions.values()];pendingChanged=true}
      if(efficiencyPending){candidate=mergeTeamEfficiencyPending(candidate,efficiencyPending);pendingChanged=true}
      if(pendingChanged)await api('/api/data','PUT',candidate);
      if(inLiveProgram&&queueAtStart!==liveSaveQueue)continue;
      if(livePending){await offlineRemove(offlinePendingKey);offlineSyncPending=false}
      if(practicePending?.sessions)await offlineRemove('practice-sessions-local');
      if(efficiencyPending){await offlineRemove(teamEfficiencyPendingKey);teamEfficiencyOfflinePending=null;offlineSyncPending=Boolean(await offlineRead(offlinePendingKey))}
      merged=candidate;hasPending=pendingChanged;break;
    }
    data=merged;
    if(adminTab==='practice-stats'&&['admin','coaches'].includes(page()))practiceLocalLoaded=true;
    render();toast(hasPending?'Refreshed · pending offline stats synced':'Live stats saved to server · game refreshed');
  }catch(error){toast(`Refresh failed. Local stats are still on this device: ${error.message}`)}
  finally{liveStatsRefreshInProgress=false;if(inLiveProgram){app.inert=false;app.removeAttribute('aria-busy')}const current=document.getElementById('live-save-refresh')||document.getElementById('stats-refresh');if(current){current.disabled=false;current.innerHTML=current.id==='live-save-refresh'?'↻ Save &amp; Refresh':'Refresh'}updateConnectivityBadge()}
}
async function save(next,{renderUI=true,notify=true,keepOptimistic=false}={}){const preserveLive=isLiveStatsContext();let liveBaseline;try{const pending=await offlineRead(offlinePendingKey);if(pending&&preserveLive&&navigator.onLine){const remote=await api('/api/data','GET',undefined,{networkOnly:true});next=mergeOfflineGame(remote,{...pending,data:next})}liveBaseline=structuredClone(next);if(preserveLive&&!keepOptimistic)data=next;const saved=await api('/api/data','PUT',next);if(!keepOptimistic)data=saved.data||next;await offlineRemove(offlinePendingKey);offlineSyncPending=false;if(notify)toast('Changes saved');if(renderUI)render();else{syncLiveGameControls();updateConnectivityBadge()}return true}catch(error){if(networkFailure(error)&&preserveLive){const existing=await offlineRead(offlinePendingKey),baseline=existing?.base||structuredClone(liveBaseline||data),gameId=liveGameId,snapshot=structuredClone(data);const saved=await offlineWrite(offlinePendingKey,{base:baseline,data:snapshot,gameId,savedAt:Date.now()});if(!saved){toast('This iPad could not save the offline game. Free up device storage and try again.');return false}offlineSyncPending=true;updateConnectivityBadge();if(renderUI)render();else syncLiveGameControls();if(notify)toast('Saved on this iPad · it will sync when internet returns');return true}toast(networkFailure(error)&&!navigator.onLine?'Internet is needed for this change. Live game stats can still be entered offline.':error.message);return false}}
window.addEventListener('online',()=>{updateConnectivityBadge();syncOfflineLiveGame();if(adminTab==='practice-stats')syncOfflinePracticeSessions();if(teamEfficiencyQueuedSnapshot)startTeamEfficiencySaveQueue();else syncOfflineTeamEfficiency()});window.addEventListener('offline',updateConnectivityBadge);
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const activeMotion = new Set();
let detachCardHover;
let detachHistoryScroll;
let detachCardReveal;

function animateElement(element, keyframes, options) {
  const animation = window.Motion.animate(element, keyframes, options);
  activeMotion.add(animation);
  animation.then(() => activeMotion.delete(animation), () => activeMotion.delete(animation));
  return animation;
}

function stopPageMotion() {
  detachCardHover?.();
  detachCardHover = undefined;
  detachHistoryScroll?.();
  detachHistoryScroll = undefined;
  detachCardReveal?.();
  detachCardReveal = undefined;
  for (const animation of activeMotion) animation.cancel();
  activeMotion.clear();
  app.querySelectorAll('.source, .program-card, .stat-card, .panel, .coach-panel-card, .player-stat-widget, .timeline-item')
    .forEach(card => { card.style.removeProperty('transform'); card.style.removeProperty('opacity'); });
}

function animateView(entering) {
  if (!window.Motion || motionPreference.matches) return;
  if (entering) {
    [...app.children].slice(0, 5).forEach((element, index) => {
      animateElement(element, {opacity: [0, 1], transform: ['translateY(8px)', 'translateY(0)']},
        {duration: 0.26, delay: Math.min(index * 0.025, 0.075), ease: 'easeOut'});
    });
    const logo = app.querySelector('.hero-logo');
    if (logo) animateElement(logo, {opacity: [0, 1], transform: ['scale(.97)', 'scale(1)']},
      {duration: 0.32, delay: 0.065, ease: 'easeOut'});
  }
  const historyFacts = app.querySelectorAll('[data-history-fact]');
  if (historyFacts.length && window.Motion.inView) {
    detachHistoryScroll = window.Motion.inView(historyFacts, fact => {
      animateElement(fact, {transform: ['scale(.93)', 'scale(1)'], opacity: [0.65, 1]},
        {duration: 0.42, ease: 'easeOut'});
    }, {amount: 0.35});
  }
  const liveDesk = app.querySelector('.live-stats-fullscreen, .live-program-screen');
  const cards = app.querySelectorAll('.source, .program-card:not([data-history-fact]), .coach-panel-card, .player-stat-widget, .timeline-item');
  if (!liveDesk && window.Motion.inView) {
    const revealCards = app.querySelectorAll('.stat-card, .coach-panel-card, .player-stat-widget, .timeline-item');
    if (revealCards.length) detachCardReveal = window.Motion.inView(revealCards, card => {
      animateElement(card, {opacity: [0.82, 1], transform: ['translateY(7px)', 'translateY(0)']},
        {duration: 0.3, ease: 'easeOut'});
    }, {amount: 0.12});
  }
  if (cards.length) detachCardHover = window.Motion.hover(cards, card => {
    const lift = animateElement(card, {transform: 'translateY(-3px) scale(1.008)'}, {duration: 0.2, ease: 'easeOut'});
    return () => {
      lift.stop();
      animateElement(card, {transform: 'translateY(0) scale(1)'}, {duration: 0.2, ease: 'easeOut'});
    };
  });
}
function animateDeflectionTrend(){
  const panel=document.querySelector('#player-deflection-trend');
  if(!panel||!window.Motion||motionPreference.matches)return;
  animateElement(panel,{opacity:[0,1],transform:['translateY(10px)','translateY(0)']},{duration:.28,ease:'easeOut'});
  const line=panel.querySelector('.deflection-trend-line');
  if(line){const length=line.getTotalLength();line.style.strokeDasharray=String(length);line.style.strokeDashoffset=String(length);animateElement(line,{strokeDashoffset:[length,0]},{duration:.65,ease:'easeOut'}).then(()=>{line.style.strokeDasharray='none';line.style.strokeDashoffset='0'});}
  panel.querySelectorAll('.deflection-trend-point').forEach((point,index)=>animateElement(point,{opacity:[0,1],transform:['scale(.5)','scale(1)']},{duration:.2,delay:index*.025,ease:'easeOut'}));
}

motionPreference.addEventListener('change', () => {
  stopPageMotion();
  animateView(false);
});
window.addEventListener('beforeprint', stopPageMotion);
window.addEventListener('afterprint', () => animateView(false));

let renderedView;

function titleCaseHeadings(root=app){
 const smallWords=new Set(['a','an','and','as','at','but','by','for','from','if','in','into','nor','of','off','on','onto','or','per','the','to','up','via','with','yet']);
 const fixedWords=new Map([['x','X'],['st','St'],['khsaa','KHSAA'],['khsbb','KHSBB'],['espn','ESPN'],['pdf','PDF'],['ppg','PPG'],['rpg','RPG'],['apg','APG'],['mpg','MPG'],['fg','FG'],['fga','FGA'],['fgm','FGM'],['3pt','3PT'],['3fg','3FG'],['fta','FTA'],['ftm','FTM'],['ast','AST'],['stl','STL'],['blk','BLK'],['dnp','DNP'],['usa','USA'],['ot','OT'],['gp','GP'],['gs','GS'],['pg','PG'],['sg','SG'],['sf','SF'],['pf','PF'],['jr','JR'],['sr','SR'],['fr','FR'],['so','SO'],['g','G'],['f','F'],['c','C']]);
 const wordPattern=/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu;
 for(const header of root.querySelectorAll('h1,h2,h3,h4,h5,h6')){
  const walker=document.createTreeWalker(header,NodeFilter.SHOW_TEXT),nodes=[];let node;
  while((node=walker.nextNode()))nodes.push(node);
  const total=(header.textContent.match(wordPattern)||[]).length;let index=0;
  for(const textNode of nodes)textNode.textContent=textNode.textContent.replace(wordPattern,word=>{
   const normalized=word.toLowerCase(),at=index++;
   if(smallWords.has(normalized)&&at>0&&at<total-1)return normalized;
   const parts=word.split(/([-–])/).map(part=>{
    if(part==='-'||part==='–')return part;
    const key=part.toLowerCase().replace(/\.$/,'');
    if(fixedWords.has(key))return fixedWords.get(key)+(part.endsWith('.')?'.':'');
    if(part&&/[A-Z]/.test(part.slice(1)))return part;
    return part?part[0].toLocaleUpperCase()+part.slice(1).toLocaleLowerCase():part;
   });
   return parts.join('');
  });
 }
}

function render() {
  if(currentSession?.mustChangePassword){renderPasswordChange();return}
  const managerLinks=[...document.querySelectorAll('.sidebar nav a[data-page="managers"]')];
  managerLinks.slice(1).forEach(link=>link.remove());
  updateSignedInDisplay();
  updateConnectivityBadge();
  const requestedPage = page();
  const scoutingRoute=requestedPage.startsWith('scout/');
  const teamProfileRoute=requestedPage.startsWith('team/');
  const viewerBlockedPage = currentSession?.isViewerOnly && !['overview','history'].includes(requestedPage);
  const coachBlockedPage=requestedPage==='coaches'&&!currentSession?.isCoach&&!currentSession?.isCoachViewer&&!currentSession?.isManager&&!currentSession?.isPrimaryAdmin;
  const analyticsBlockedPage=requestedPage==='analytics'&&!canAdminTab('analytics');
  const managerBlockedPage=requestedPage==='managers'&&!currentSession?.isManager&&!currentSession?.isPrimaryAdmin;
  const currentPage = viewerBlockedPage || coachBlockedPage || analyticsBlockedPage || managerBlockedPage || (!scoutingRoute && !teamProfileRoute && requestedPage!=='analytics' && !['admin','coaches'].includes(requestedPage) && !pageTabEnabled(requestedPage)) || (scoutingRoute&&!adminAuthenticated&&!currentSession?.isCoach&&!currentSession?.isCoachViewer) ? 'overview' : (scoutingRoute?'scout':teamProfileRoute?'team-profile':requestedPage);
  if (currentPage === 'overview' && requestedPage !== 'overview') window.history.replaceState(null, '', '#overview');
  const currentTab = currentPage === 'players' ? playerTab : ['admin','coaches'].includes(currentPage)
    ? (adminAuthenticated ? adminTab : 'sign-in') : '';
  const viewKey = currentPage + ':' + currentTab;
  const liveDeskOpen=['admin','coaches'].includes(currentPage)&&adminTab==='live'&&Boolean(liveGameId);
  const practiceDeskOpen=['admin','coaches'].includes(currentPage)&&adminTab==='practice-stats'&&currentSession?.isPrimaryAdmin===true;
  const statsRefreshButton=document.getElementById('stats-refresh');if(statsRefreshButton)statsRefreshButton.hidden=false;
  app.classList.toggle('player-stats-view',currentPage==='players');
  if(!liveDeskOpen)liveDeskExpanded=false;
  document.documentElement.classList.toggle('live-stats-fullscreen',liveDeskOpen&&!liveDeskExpanded);
  document.documentElement.classList.toggle('team-efficiency-fullscreen',['admin','coaches'].includes(currentPage)&&adminTab==='team-efficiency'&&teamEfficiencyFullscreen);

  document.querySelector('.sidebar-season').innerHTML = esc(data.season) + ' Season <span>Varsity</span>';
  document.querySelector('.season-pill').innerHTML = '<i></i> ' + esc(data.season) + ' Season';
  document.title = (data.site.title || 'St. X Basketball') + ' | ' + data.season;
  document.querySelectorAll('[data-page]').forEach(link => {
    const coachEntry=link.hasAttribute('data-coach-entry'),managerEntry=link.hasAttribute('data-manager-entry');
    link.classList.toggle('active', link.dataset.page === currentPage && (!coachEntry&&!managerEntry ? currentPage!=='admin'||adminTab!=='coaches' : coachEntry?currentPage==='coaches':currentPage==='managers'));
    const key = link.dataset.page;
    link.hidden = (coachEntry && currentSession?.isCoach!==true && currentSession?.isCoachViewer!==true && currentSession?.isManager!==true && currentSession?.isPrimaryAdmin!==true) || (managerEntry && currentSession?.isManager!==true && currentSession?.isPrimaryAdmin!==true) || (currentSession?.isViewerOnly && !['overview','history'].includes(key)) || (publicPageTabs.some(([tab]) => tab === key) && !pageTabEnabled(key));
  });

  const views = {overview, players, team, 'team-profile':opponentScoutPage, history, staff, admin,coaches:coachesPortal,analytics:analyticsPortal,managers:managersPortal,scout:opponentScoutPage};
  stopPageMotion();
  app.innerHTML = (views[currentPage] || overview)();
  app.classList.toggle('coach-viewer-mode',Boolean(currentSession?.isCoachViewer&&['admin','coaches'].includes(currentPage)));
  if(currentSession?.isCoachViewer&&['admin','coaches'].includes(currentPage)){
    app.querySelectorAll('button:not([data-coach-target]):not([data-coach-home]):not(#open-live-game):not(#close-live-game):not(#live-print-boxscore):not(#live-fullscreen-toggle)').forEach(button=>{button.disabled=true;button.setAttribute('aria-disabled','true');button.title='View-only account'});
    app.querySelectorAll('input,select,textarea,[contenteditable="true"]').forEach(control=>{
      if(['live-game-select','alumni-game-filter','alumni-college-filter','live-player-stats-game'].includes(control.id)||control.matches('[data-view-filter]'))return;
      control.disabled=true;control.setAttribute('aria-disabled','true');
    });
  }
  titleCaseHeadings(app);
  const entering = viewKey !== renderedView;
  renderedView = viewKey;
  bind();
  if(managerTigerPollTimer){clearInterval(managerTigerPollTimer);managerTigerPollTimer=null}
  if(currentPage==='managers'&&managerProgram==='tigershooting')managerTigerPollTimer=setInterval(()=>refreshTigerShooting(false),2500);
  animateView(entering);
  if(['admin','coaches'].includes(currentPage)&&adminTab==='opponent')syncOpponentRoster(scoutingTeamId,false);
  if(currentPage==='team-profile'&&canAdminTab('opponent')){const route=location.hash.slice('#team/'.length).split('?')[0];syncOpponentRoster(decodeURIComponent(route),false)}
  if(currentPage==='admin'&&adminAuthenticated&&adminTab==='users')loadManagedAccounts();
  if(['admin','coaches'].includes(currentPage)&&adminTab==='alumni'&&(currentSession?.isCoach||currentSession?.isPrimaryAdmin)&&!alumniScanBusy&&!alumniAutoRefreshStarted&&(data.collegeAlumni||[]).some(profile=>profile.status==='refresh-needed')){alumniAutoRefreshStarted=true;queueMicrotask(rescanAllCollegeAlumni)}
  persistRefreshContext();
}
async function refreshAllOpponentTeams(){
  if(opponentBulkRefreshing)return;
  const scheduledGames=orderedGames().filter(game=>!isTournamentPlaceholder(game));
  const teams=opponentTeams().filter(team=>!team.practiceOnly&&scheduledGames.some(game=>game.opponentTeamId===team.id||String(game.opponent||'').trim().toLowerCase()===String(team.name||'').trim().toLowerCase()));
  if(!teams.length)return toast('No scheduled opponent teams are available to scan');
  opponentBulkRefreshing=true;
  const button=document.getElementById('refresh-opponent-team-data'),status=document.getElementById('opponent-refresh-all-status');
  if(button){button.disabled=true;button.textContent='Scanning 0 of '+teams.length+'…'}
  let succeeded=0,failed=0;
  for(let i=0;i<teams.length;i++){
    const team=teams[i],message='Scanning '+(i+1)+' of '+teams.length+': '+team.name;
    if(status)status.textContent=message;
    if(button)button.textContent='Scanning '+(i+1)+' of '+teams.length+'…';
    try{await api('/api/opponent-roster/refresh','POST',{id:team.id});succeeded++}catch(error){failed++;if(status)status.textContent=message+' · '+error.message}
  }
  try{data=await api('/api/data')}catch(error){failed++}
  opponentBulkRefreshing=false;
  render();
  toast('Opponent refresh complete: '+succeeded+' updated, '+failed+' failed');
}
async function syncOpponentRoster(teamId, force){
  if(!teamId||opponentRosterAutoRefresh.has(teamId))return;
  const team=opponentTeams().find(item=>item.id===teamId);if(!team)return;
  const checked=Date.parse(team.scheduleCheckedAt||team.rosterCheckedAt||'');
  if(!force&&Number.isFinite(checked)&&Date.now()-checked<12*60*60*1000)return;
  opponentRosterAutoRefresh.add(teamId);
  try{
    const result=await api('/api/opponent-roster/refresh','POST',{id:teamId});
    data=await api('/api/data');
    if(result.updated)toast(result.message);else if(force||result.message)toast(result.message||'No roster update available');
    render();
  }catch(error){if(force)toast(error.message);}
  finally{opponentRosterAutoRefresh.delete(teamId)}
}
function bind(){
document.getElementById('refresh-opponent-team-data')?.addEventListener('click',refreshAllOpponentTeams);
document.querySelectorAll('[data-refresh-opponent-team]').forEach(button=>button.addEventListener('click',()=>syncOpponentRoster(button.dataset.refreshOpponentTeam,true)));

document.getElementById('team-catalog-add')?.addEventListener('submit',async event=>{event.preventDefault();const name=String(new FormData(event.currentTarget).get('name')||'').trim();if(!name)return;if(opponentTeams().some(team=>team.name.trim().toLowerCase()===name.toLowerCase()))return toast('That team is already saved');const next=structuredClone(data);next.opponentTeams||=[];next.opponentTeams.push({id:uid(),name,notes:'',sources:[],players:[],colors:{...catalogTeamColorDefaults}});if(await save(next)){adminTab='teams';render();toast(`${name} added to the team catalog`)}});
document.querySelectorAll('[data-team-catalog-form]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const teamId=form.dataset.teamCatalogForm,fields=Object.fromEntries(new FormData(form)),next=structuredClone(data),team=next.opponentTeams?.find(item=>item.id===teamId);if(!team)return toast('Saved team not found');if((!/^#[\da-f]{6}$/i.test(String(fields.main||''))||!/^#[\da-f]{6}$/i.test(String(fields.white||''))))return toast('Choose valid main and white colors');team.colors={main:fields.main,white:fields.white};for(const game of next.games||[])if(game.opponentTeamId===teamId||String(game.opponent||'').trim().toLowerCase()===String(team.name||'').trim().toLowerCase())game.liveScoreColors={...(game.liveScoreColors||{}),opponent:fields.main};if(await save(next)){adminTab='teams';render();toast(`${team.name} colors saved`)}}));
document.querySelector('[data-coach-entry]')?.addEventListener('click',event=>{adminTab='coaches';if(page()==='coaches'){event.preventDefault();render()}});
document.querySelector('[data-manager-entry]')?.addEventListener('click',event=>{managerProgram='home';if(page()==='managers'){event.preventDefault();render()}});
document.querySelectorAll('[data-manager-target]').forEach(button=>button.addEventListener('click',()=>{managerProgram=button.dataset.managerTarget;render();if(managerProgram==='tigershooting')refreshTigerShooting(true)}));
document.querySelector('[data-manager-home]')?.addEventListener('click',()=>{managerProgram='home';render()});
document.getElementById('tiger-shooting-refresh')?.addEventListener('click',()=>refreshTigerShooting(true));
document.getElementById('tiger-shooting-create')?.addEventListener('submit',async event=>{event.preventDefault();const label=String(new FormData(event.currentTarget).get('label')||'').trim();try{const result=await api('/api/tiger-shooting','POST',{action:'create',label});managerTigerSessions=[result.session,...managerTigerSessions];managerTigerSessionId=result.session.id;render();toast('Tiger Shooting session started · open this session on both iPads')}catch(error){toast(error.message)}});
document.getElementById('tiger-shooting-session')?.addEventListener('change',event=>{managerTigerSessionId=event.currentTarget.value;render()});
document.getElementById('tiger-shooting-delete')?.addEventListener('click',async()=>{if(!currentSession?.isPrimaryAdmin)return toast('Only BKBadmin can delete Tiger Shooting sessions');const session=managerTigerSessions.find(item=>item.id===managerTigerSessionId);if(!session)return toast('Choose a session first');if(!confirm(`Delete “${session.label}” and permanently remove both side scores?`))return;const button=document.getElementById('tiger-shooting-delete');button.disabled=true;try{await api('/api/tiger-shooting','POST',{action:'delete',id:session.id});managerTigerSessions=managerTigerSessions.filter(item=>item.id!==session.id);managerTigerSessionId=managerTigerSessions.find(item=>item.status==='active')?.id||managerTigerSessions[0]?.id||'';render();toast('Tiger Shooting session deleted')}catch(error){const current=document.getElementById('tiger-shooting-delete');if(current)current.disabled=false;toast(error.message)}});
document.querySelectorAll('[data-tiger-side]').forEach(button=>button.addEventListener('click',()=>{managerTigerSide=button.dataset.tigerSide;localStorage.setItem('stx-tiger-shooting-side',managerTigerSide);document.querySelectorAll('[data-tiger-side]').forEach(option=>{const active=option.dataset.tigerSide===managerTigerSide;option.classList.toggle('active',active);option.setAttribute('aria-pressed',String(active))});const session=managerTigerSessions.find(item=>item.id===managerTigerSessionId);const score=document.getElementById('tiger-active-score');if(score)score.textContent=String(Number(session?.scores?.[managerTigerSide])||0);const label=document.getElementById('tiger-active-side-label');if(label)label.textContent=managerTigerSide==='left'?'Left side · Banner':'Right side · Videoboard'}));
document.querySelectorAll('[data-tiger-shot]').forEach(button=>button.addEventListener('click',()=>{const id=managerTigerSessionId,side=managerTigerSide,delta=Number(button.dataset.tigerShot);if(!id||![2,3].includes(delta))return;button.disabled=true;managerTigerScoreQueue=managerTigerScoreQueue.catch(()=>{}).then(async()=>{try{const result=await api('/api/tiger-shooting-score','POST',{id,side,delta}),session=managerTigerSessions.find(item=>item.id===id);if(session){session.scores||={left:0,right:0};session.scores[side]=result.score}const left=Number(session?.scores?.left)||0,right=Number(session?.scores?.right)||0,total=left+right;for(const [nodeId,value] of [['tiger-left-total',left],['tiger-right-total',right],['tiger-combined-total',total],['tiger-active-score',Number(session?.scores?.[managerTigerSide])||0]]){const node=document.getElementById(nodeId);if(node)node.textContent=String(value)}const fill=document.getElementById('tiger-goal-fill');if(fill)fill.style.width=`${Math.min(100,total/225*100)}%`;const sync=document.getElementById('tiger-shooting-sync');if(sync)sync.textContent=`Saved · ${side==='left'?'Left side · Banner':'Right side · Videoboard'} +${delta}`;navigator.vibrate?.(18)}catch(error){toast(`Shot not saved: ${error.message}`)}finally{document.querySelectorAll('[data-tiger-shot]').forEach(item=>item.disabled=false)}})}));
document.getElementById('tiger-shooting-finish')?.addEventListener('click',async()=>{const button=document.getElementById('tiger-shooting-finish');button.disabled=true;try{const result=await api('/api/tiger-shooting','POST',{action:'finish',id:managerTigerSessionId}),session=result.session;managerTigerSessions=managerTigerSessions.map(item=>item.id===session.id?session:item);const outcome=result.result,modal=document.getElementById('tiger-result-modal'),card=modal?.querySelector('.tiger-result-card');if(!modal||!card)return;modal.hidden=false;card.classList.remove('tiger-hit','tiger-miss');void card.offsetWidth;card.classList.add(outcome.hitGoal?'tiger-hit':'tiger-miss');document.getElementById('tiger-result-title').textContent=outcome.hitGoal?'Goal reached!':'Keep shooting!';document.getElementById('tiger-result-total').textContent=String(outcome.total);document.getElementById('tiger-result-left').textContent=String(outcome.left);document.getElementById('tiger-result-right').textContent=String(outcome.right);document.getElementById('tiger-result-message').textContent=outcome.hitGoal?'The Tigers hit the target. Great work!':`${Math.max(0,225-outcome.total)} points short of the goal. Bring it next round!`;card.querySelector('.tiger-result-burst').textContent=outcome.hitGoal?'★':'🏀';render();document.getElementById('tiger-result-modal').hidden=false;document.getElementById('tiger-result-modal').querySelector('.tiger-result-card')?.classList.add(outcome.hitGoal?'tiger-hit':'tiger-miss')}catch(error){button.disabled=false;toast(`Could not finish session: ${error.message}`)}});
const closeTigerResult=()=>{const modal=document.getElementById('tiger-result-modal');if(modal)modal.hidden=true};
document.getElementById('tiger-result-close')?.addEventListener('click',closeTigerResult);document.getElementById('tiger-result-done')?.addEventListener('click',closeTigerResult);
document.querySelector('a[data-page="admin"]:not([data-coach-entry])')?.addEventListener('click',()=>{if(adminTab==='coaches')adminTab='program'});
document.querySelectorAll('[data-coach-target]').forEach(button=>button.addEventListener('click',()=>{const target=button.dataset.coachTarget;if(target==='analytics'){location.hash='analytics';return}adminTab=target;render()}));
document.querySelector('[data-coach-home]')?.addEventListener('click',()=>{adminTab='coaches';render()});
document.getElementById('court-cleaning-form')?.addEventListener('submit',async event=>{event.preventDefault();if(!currentSession?.isManager&&!currentSession?.isPrimaryAdmin)return toast('Managers access is required');const fields=Object.fromEntries(new FormData(event.currentTarget)),entry={id:uid(),date:String(fields.date||''),cleanedBy:String(fields.cleanedBy||'').trim(),assistedBy:String(fields.assistedBy||'').trim(),wetMops:Number(fields.wetMops),notes:String(fields.notes||'').trim(),countTowardsActual:true};if(!entry.cleanedBy||!Number.isSafeInteger(entry.wetMops)||entry.wetMops<0||entry.wetMops>100)return toast('Complete the cleaning details');const next=structuredClone(data);next.courtCleaningLogs=(Array.isArray(next.courtCleaningLogs)?next.courtCleaningLogs:[]).map(({id,date,cleanedBy,assistedBy,wetMops,notes,isAdjustment,countTowardsChart,countTowardsActual})=>({id,date,cleanedBy,assistedBy,wetMops,notes,...(isAdjustment?{isAdjustment:true}:{}),...(countTowardsActual===undefined?(countTowardsChart===undefined?{}:{countTowardsActual:countTowardsChart!==false}):{countTowardsActual})}));next.courtCleaningLogs.push(entry);if(await save(next))toast('Court cleaning logged')});
document.getElementById('dry-mop-form')?.addEventListener('submit',async event=>{event.preventDefault();if(!currentSession?.isManager&&!currentSession?.isPrimaryAdmin)return toast('Managers access is required');const fields=Object.fromEntries(new FormData(event.currentTarget)),entry={id:uid(),date:String(fields.date||''),cleanedBy:String(fields.cleanedBy||'').trim(),assistedBy:String(fields.assistedBy||'').trim(),dryMops:Number(fields.dryMops),notes:String(fields.notes||'').trim()};if(!entry.cleanedBy||!Number.isSafeInteger(entry.dryMops)||entry.dryMops<1||entry.dryMops>100)return toast('Complete the dry-mop details');const next=structuredClone(data);next.dryMopLogs=Array.isArray(next.dryMopLogs)?next.dryMopLogs.slice():[];next.dryMopLogs.push(entry);if(await save(next))toast('Dry-mop log saved')});
document.getElementById('court-cleaning-adjustment-form')?.addEventListener('submit',async event=>{event.preventDefault();if(!currentSession?.isPrimaryAdmin)return toast('Only BKBadmin can adjust chart points');const fields=Object.fromEntries(new FormData(event.currentTarget)),change=Number(fields.wetMops),cleanedBy=String(fields.cleanedBy||'').trim(),notes=String(fields.notes||'').trim();if(!cleanedBy||!Number.isSafeInteger(change)||change===0||Math.abs(change)>100)return toast('Choose a person and enter a point change from -100 to 100');const next=structuredClone(data);next.courtCleaningLogs=(Array.isArray(next.courtCleaningLogs)?next.courtCleaningLogs:[]).map(({id,date,cleanedBy,assistedBy,wetMops,notes,isAdjustment,countTowardsChart,countTowardsActual})=>({id,date,cleanedBy,assistedBy,wetMops,notes,...(isAdjustment?{isAdjustment:true}:{}),...(countTowardsActual===undefined?(countTowardsChart===undefined?{}:{countTowardsActual:countTowardsChart!==false}):{countTowardsActual})}));next.courtCleaningLogs.push({id:uid(),date:String(fields.date||''),cleanedBy,assistedBy:String(fields.assistedBy||'').trim(),wetMops:change,notes,isAdjustment:true,countTowardsActual:fields.countTowardsActual==='on'});if(await save(next))toast(`Applied ${change>0?'+':''}${change} chart point${Math.abs(change)===1?'':'s'} to ${cleanedBy}`)});
document.querySelectorAll('[data-edit-cleaning-log]').forEach(button=>button.addEventListener('click',()=>{if(!currentSession?.isPrimaryAdmin)return toast('Only BKBadmin can edit wet-mop logs');const row=document.querySelector(`[data-cleaning-editor="${CSS.escape(button.dataset.editCleaningLog)}"]`);if(row)row.hidden=!row.hidden}));
document.querySelectorAll('[data-cancel-cleaning-edit]').forEach(button=>button.addEventListener('click',()=>{const row=document.querySelector(`[data-cleaning-editor="${CSS.escape(button.dataset.cancelCleaningEdit)}"]`);if(row)row.hidden=true}));
document.querySelectorAll('[data-cleaning-edit-form]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();if(!currentSession?.isPrimaryAdmin)return toast('Only BKBadmin can edit wet-mop logs');const fields=Object.fromEntries(new FormData(form)),isAdjustment=fields.isAdjustment==='true',wetMops=Number(fields.wetMops),cleanedBy=String(fields.cleanedBy||'').trim();if(!cleanedBy||!Number.isSafeInteger(wetMops)||(isAdjustment?(wetMops===0||Math.abs(wetMops)>100):(wetMops<0||wetMops>100)))return toast('Enter a valid person and mop count or point change');const next=structuredClone(data);next.courtCleaningLogs=(next.courtCleaningLogs||[]).map(entry=>entry.id===form.dataset.cleaningEditForm?{...entry,date:String(fields.date||''),cleanedBy,assistedBy:String(fields.assistedBy||'').trim(),wetMops,notes:String(fields.notes||'').trim(),...(isAdjustment?{isAdjustment:true}:{isAdjustment:false}),countTowardsActual:fields.countTowardsActual==='on'}:entry);if(await save(next))toast('Wet-mop entry updated')}));
document.querySelectorAll('[data-edit-dry-mop]').forEach(button=>button.addEventListener('click',()=>{if(!currentSession?.isPrimaryAdmin)return toast('Only BKBadmin can edit dry-mop logs');const row=document.querySelector(`[data-dry-mop-editor="${CSS.escape(button.dataset.editDryMop)}"]`);if(row)row.hidden=!row.hidden}));
document.querySelectorAll('[data-cancel-dry-mop-edit]').forEach(button=>button.addEventListener('click',()=>{const row=document.querySelector(`[data-dry-mop-editor="${CSS.escape(button.dataset.cancelDryMopEdit)}"]`);if(row)row.hidden=true}));
document.querySelectorAll('[data-dry-mop-edit-form]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();if(!currentSession?.isPrimaryAdmin)return toast('Only BKBadmin can edit dry-mop logs');const fields=Object.fromEntries(new FormData(form)),dryMops=Number(fields.dryMops),cleanedBy=String(fields.cleanedBy||'').trim();if(!cleanedBy||!Number.isSafeInteger(dryMops)||dryMops<1||dryMops>100)return toast('Enter a valid person and dry-mop count');const next=structuredClone(data);next.dryMopLogs=(next.dryMopLogs||[]).map(entry=>entry.id===form.dataset.dryMopEditForm?{...entry,date:String(fields.date||''),cleanedBy,assistedBy:String(fields.assistedBy||'').trim(),dryMops,notes:String(fields.notes||'').trim()}:entry);if(await save(next))toast('Dry-mop entry updated')}));
document.querySelectorAll('[data-delete-dry-mop]').forEach(button=>button.addEventListener('click',async()=>{if(!currentSession?.isPrimaryAdmin)return toast('Only BKBadmin can delete dry-mop logs');if(!confirm('Delete this dry-mop history entry? This also removes its chart points.'))return;const next=structuredClone(data);next.dryMopLogs=(next.dryMopLogs||[]).filter(entry=>entry.id!==button.dataset.deleteDryMop);if(await save(next))toast('Dry-mop entry deleted')}));
document.querySelectorAll('[data-delete-cleaning-log]').forEach(button=>button.addEventListener('click',async()=>{if(!confirm('Delete this court-cleaning entry?'))return;const next=structuredClone(data);next.courtCleaningLogs=(next.courtCleaningLogs||[]).filter(entry=>entry.id!==button.dataset.deleteCleaningLog).map(({id,date,cleanedBy,assistedBy,wetMops,notes,isAdjustment,countTowardsChart,countTowardsActual})=>({id,date,cleanedBy,assistedBy,wetMops,notes,...(isAdjustment?{isAdjustment:true}:{}),...(countTowardsActual===undefined?(countTowardsChart===undefined?{}:{countTowardsActual:countTowardsChart!==false}):{countTowardsActual})}));await save(next)}));
document.getElementById('analytics-game-select')?.addEventListener('change',event=>{teamAnalyticsGameId=event.currentTarget.value;render()});
document.getElementById('print-selected-analytics')?.addEventListener('click',()=>{if(!teamAnalyticsGameId)return toast('Select a game before printing');document.body.classList.add('analytics-print-mode');window.addEventListener('afterprint',()=>document.body.classList.remove('analytics-print-mode'),{once:true});window.print()});
document.getElementById('team-analytics-goals-form')?.addEventListener('submit',async event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget)),goals={};for(const key of Object.keys(analyticsGoalDefaults)){const value=Number(fields[key]);if(!Number.isFinite(value)||value<0)return toast('Goal targets must be zero or greater');goals[key]=value}const next=structuredClone(data);next.teamAnalyticsGoals=goals;await save(next)});
document.getElementById('team-efficiency-session')?.addEventListener('change',event=>{teamEfficiencySessionId=event.currentTarget.value;render()});
document.getElementById('team-efficiency-fullscreen-toggle')?.addEventListener('click',()=>{teamEfficiencyFullscreen=!teamEfficiencyFullscreen;render()});
document.getElementById('team-efficiency-delete')?.addEventListener('click',()=>{const session=teamEfficiencySessions().find(item=>item.id===teamEfficiencySessionId)||teamEfficiencySelected();if(!session)return toast('Choose a saved session first');if(!confirm(`Delete “${session.label||'Team session'}” from ${teamEfficiencyDateLabel(session.date)} and all of its tracked points, possessions, and turnovers?`))return;const next=structuredClone(data);next.teamEfficiencySessions=(next.teamEfficiencySessions||[]).filter(item=>item.id!==session.id);teamEfficiencySessionId=next.teamEfficiencySessions.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt)))[0]?.id||'';saveTeamEfficiency(next)});
document.getElementById('team-efficiency-edit')?.addEventListener('submit',event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget)),id=String(fields.id||''),date=String(fields.date||''),label=String(fields.label||'').trim(),count=Number(fields.teamCount),next=structuredClone(data),session=next.teamEfficiencySessions?.find(item=>item.id===id);if(!session)return toast('Saved session not found');if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return toast('Choose a valid session date');if(!Number.isInteger(count)||count<1||count>3)return toast('Choose 1, 2, or 3 teams');const names=Array.from({length:count},(_,index)=>String(fields[`teamName${index}`]??session.teams[index]?.name??`Team ${index+1}`).trim());if(names.some(name=>!name||name.length>40))return toast('Enter a name up to 40 characters for each team');if(count<session.teams.length&&session.teams.slice(count).some(team=>Number(team.points)||Number(team.possessions)||Number(team.turnovers))&&!confirm('Reducing the team count removes the extra team and its tracked stats. Continue?'))return;while(session.teams.length<count){const index=session.teams.length;session.teams.push({id:uid(),name:`Team ${index+1}`,points:0,possessions:0,turnovers:0})}session.teams=session.teams.slice(0,count);session.teams.forEach((team,index)=>{team.name=names[index]});session.date=date;session.label=label||'Team session';saveTeamEfficiency(next)});
document.getElementById('team-efficiency-new')?.addEventListener('submit',event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget)),date=String(fields.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return toast('Choose a session date');const next=structuredClone(data);next.teamEfficiencySessions=Array.isArray(next.teamEfficiencySessions)?next.teamEfficiencySessions:[];try{const session=createTeamEfficiencySession(date,fields.label,fields.teamCount);next.teamEfficiencySessions.push(session);teamEfficiencySessionId=session.id;saveTeamEfficiency(next)}catch(error){toast(error.message)}});
document.querySelectorAll('[data-efficiency-points],[data-efficiency-possession],[data-efficiency-turnover]').forEach(button=>button.addEventListener('click',()=>{const index=Number(button.dataset.efficiencyPoints??button.dataset.efficiencyPossession??button.dataset.efficiencyTurnover),delta=Number(button.dataset.delta),key=button.hasAttribute('data-efficiency-points')?'points':button.hasAttribute('data-efficiency-possession')?'possessions':'turnovers',next=structuredClone(data),session=next.teamEfficiencySessions?.find(item=>item.id===teamEfficiencySessionId);if(!session||!session.teams?.[index]||!Number.isSafeInteger(delta))return;session.teams[index][key]=Math.max(0,Number(session.teams[index][key]||0)+delta);saveTeamEfficiency(next)}));
document.querySelectorAll('.alumni-profile-form').forEach(form=>form.addEventListener('submit',async event=>{
  event.preventDefault();
  const fields=Object.fromEntries(new FormData(form)),name=fields.name.trim(),original=form.dataset.alumniOriginal||'';
  const facts=fields.facts.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{const [text,label,...sourceParts]=line.split('|');return {text:text.trim(),label:(label||'').trim(),source:sourceParts.join('|').trim()}}).filter(fact=>fact.text);
  if(!name)return toast('Enter the alumnus name');
  if(fields.graduationYear&&(!Number.isInteger(Number(fields.graduationYear))||Number(fields.graduationYear)<1900||Number(fields.graduationYear)>2100))return toast('Enter a valid graduation year');
  if(facts.some(fact=>fact.source&&!/^https?:\/\//i.test(fact.source)))return toast('Each source must be a full HTTP or HTTPS URL');
  const next=structuredClone(data);next.playerSpotlights||=[];
  if(next.playerSpotlights.some(player=>player.name.toLowerCase()===name.toLowerCase()&&player.name!==original))return toast('That alumni profile already exists');
  let profile=original?next.playerSpotlights.find(player=>player.name===original):null;
  if(original&&!profile)return toast('This alumni profile no longer exists');
  if(!profile){profile={facts:[]};next.playerSpotlights.push(profile)}
  profile.name=name;profile.headline=fields.headline.trim();profile.facts=facts;profile.graduationExpected=false;
  if(fields.graduationYear)profile.graduationYear=Number(fields.graduationYear);else delete profile.graduationYear;
  await save(next);
}));
document.querySelectorAll('[data-delete-alumni]').forEach(button=>button.addEventListener('click',async()=>{
  const name=button.dataset.deleteAlumni;if(!confirm(`Remove ${name} from the alumni tracker?`))return;
  const next=structuredClone(data);next.playerSpotlights=(next.playerSpotlights||[]).filter(player=>player.name!==name);await save(next);
}));
document.querySelectorAll('.college-alumni-card').forEach(card=>card.addEventListener('toggle',()=>{const id=card.dataset.alumniProfile;if(card.open)alumniExpandedProfiles.add(id);else alumniExpandedProfiles.delete(id)}));
document.querySelectorAll('[data-alumni-view]').forEach(select=>select.addEventListener('change',()=>{alumniStatsView[select.dataset.alumniView]=select.value;alumniExpandedProfiles.add(select.dataset.alumniView);render()}));
document.getElementById('alumni-game-filter')?.addEventListener('change',event=>{alumniFilter=event.currentTarget.value;render()});
document.getElementById('alumni-college-filter')?.addEventListener('change',event=>{alumniCollegeFilter=event.currentTarget.value;render()});
document.getElementById('alumni-rescan-all')?.addEventListener('click',rescanAllCollegeAlumni);
document.querySelectorAll('[data-alumni-refresh]').forEach(button=>button.addEventListener('click',()=>refreshCollegeAlumni(button.dataset.alumniRefresh)));
document.querySelectorAll('[data-alumni-schedule]').forEach(button=>button.addEventListener('click',()=>{const schedule=document.getElementById(`college-schedule-${button.dataset.alumniSchedule}`);if(schedule){schedule.open=true;schedule.scrollIntoView({behavior:'smooth',block:'center'})}}));
document.querySelectorAll('[data-delete-scouting-notebook]').forEach(button=>button.addEventListener('click',async()=>{
  const id=button.dataset.deleteScoutingNotebook,team=data.opponentTeams?.find(item=>item.id===id);
  if(!team||!confirm(`Delete the ${team.name} team notebook? This permanently removes its roster, scouting notes, sources, and saved scouting reports. Scheduled games and recorded game stats will be kept.`))return;
  button.disabled=true;
  try{
    await api('/api/scouting-notebook','DELETE',{id});
    data=await api('/api/data','GET',undefined,{networkOnly:true});
    scoutingTeamId='';scoutingReportTeamId='';scoutingReportDraft=null;reportGameId='';
    selectedOpponentRosterIds.clear();opponentRosterMultiSelect=false;
    adminTab='opponent';render();toast('Team notebook deleted');
  }catch(error){button.disabled=false;toast(error.message)}
}));
document.getElementById('scouting-team-select')?.addEventListener('change',event=>{scoutingTeamId=event.currentTarget.value;selectedOpponentRosterIds.clear();opponentRosterMultiSelect=false;render();syncOpponentRoster(scoutingTeamId,false)});
document.getElementById('open-scouting-report')?.addEventListener('click',()=>{scoutingReportTeamId=scoutingTeamId;const team=opponentTeams().find(item=>item.id===scoutingReportTeamId);const games=team?reportGamesForTeam(team):[];reportGameId=games.find(game=>game.points==null)?.id||games.at(-1)?.id||'manual';scoutingReportDraft=null;adminTab='report';render()});
document.querySelectorAll('[data-report-back]').forEach(button=>button.addEventListener('click',()=>{adminTab='opponent';scoutingTeamId=scoutingReportTeamId;scoutingReportDraft=null;render()}));
document.getElementById('report-team-select')?.addEventListener('change',event=>{scoutingReportTeamId=event.currentTarget.value;scoutingTeamId=scoutingReportTeamId;reportGameId='';scoutingReportDraft=null;render()});
document.getElementById('report-team-edit-form')?.addEventListener('submit',async event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget)),name=String(fields.name||'').trim(),notes=String(fields.notes||'').trim();if(!name)return toast('Enter a team name');const next=structuredClone(data),team=next.opponentTeams?.find(item=>item.id===scoutingReportTeamId);if(!team)return toast('Opponent team no longer exists');const previousName=team.name;const duplicate=next.opponentTeams.some(item=>item.id!==team.id&&item.name.trim().toLowerCase()===name.toLowerCase());if(duplicate)return toast('A scouting page for that team already exists');team.name=name;team.notes=notes;const renamedGameIds=new Set();for(const game of next.games||[])if(game.opponentTeamId===team.id||String(game.opponent||'').trim().toLowerCase()===String(previousName||'').trim().toLowerCase()){game.opponent=name;game.opponentTeamId=team.id;renamedGameIds.add(game.id)}for(const row of next.deflections||[])if(renamedGameIds.has(row.gameId)||(!row.gameId&&String(row.opponent||'').trim().toLowerCase()===String(previousName||'').trim().toLowerCase())){row.opponent=name;if(!row.gameId){const sameDate=[...renamedGameIds].map(id=>next.games.find(game=>game.id===id)).filter(game=>game?.date===row.date);if(sameDate.length===1)row.gameId=sameDate[0].id}}for(const report of Object.values(team.scoutingReports||{}))if(report.metadata?.opponent===previousName)report.metadata.opponent=name;const previousDraft=scoutingReportDraft?structuredClone(scoutingReportDraft):null;if(scoutingReportDraft?.metadata?.opponent===previousName)scoutingReportDraft.metadata.opponent=name;if(await save(next))toast('Opponent team details updated');else scoutingReportDraft=previousDraft});
document.getElementById('report-game-select')?.addEventListener('change',event=>{reportGameId=event.currentTarget.value;scoutingReportDraft=null;render()});
document.getElementById('report-sync-roster')?.addEventListener('click',()=>{const team=opponentTeams().find(item=>item.id===scoutingReportTeamId),game=team?reportGamesForTeam(team).find(item=>item.id===reportGameId)||null:null;if(team){scoutingReportDraft=scoutingReportFromState(team,game);render()}});
document.getElementById('report-add-selected')?.addEventListener('click',()=>{if(!scoutingReportDraft)return;const team=opponentTeams().find(item=>item.id===scoutingReportTeamId),game=team?reportGamesForTeam(team).find(item=>item.id===reportGameId)||null:null;if(!team)return;const checked=[...document.querySelectorAll('[data-report-pick-player]:checked:not(:disabled)')].map(input=>input.dataset.reportPickPlayer),available=new Map(scoutingReportRosterRows(team,game).map(row=>[row.playerId,row]));let insertAt=Math.max(3,scoutingReportDraft.rows.findIndex(row=>row.type==='player'));if(insertAt<3)insertAt=scoutingReportDraft.rows.length;const additions=checked.map(id=>available.get(id)).filter(Boolean);scoutingReportDraft.rows.splice(insertAt,0,...additions);if(additions.length)render();else toast('Select at least one player who is not already in the report')});
document.getElementById('report-print')?.addEventListener('click',()=>window.print());
document.getElementById('report-save')?.addEventListener('click',async()=>{if(!scoutingReportDraft)return;const next=structuredClone(data),team=next.opponentTeams?.find(item=>item.id===scoutingReportTeamId);if(!team)return toast('Opponent team no longer exists');team.scoutingReports||={};team.scoutingReports[scoutingReportDraft.gameId||'manual']=structuredClone(scoutingReportDraft);await save(next)});
document.querySelectorAll('[data-report-row-action]').forEach(button=>button.addEventListener('click',()=>{if(!scoutingReportDraft)return;const index=Number(button.dataset.reportRowIndex),action=button.dataset.reportRowAction;if(action==='delete')scoutingReportDraft.rows.splice(index,1);else scoutingReportDraft.rows.splice(index,0,action==='spacer'?reportBlankRow('spacer'):reportBlankRow());render()}));
app.querySelectorAll('[contenteditable="true"][data-report-field],[contenteditable="true"][data-report-header],[contenteditable="true"][data-report-row],[contenteditable="true"][data-report-meta-label]').forEach(element=>element.addEventListener('input',()=>{if(!scoutingReportDraft)return;const value=element.innerText.replace(/\r/g,'');if(element.dataset.reportHeader)scoutingReportDraft.headers[element.dataset.reportHeader]=value;else if(element.dataset.reportMetaLabel)scoutingReportDraft.metadataLabels[element.dataset.reportMetaLabel]=value;else if(element.dataset.reportField?.startsWith('metadata.'))scoutingReportDraft.metadata[element.dataset.reportField.slice(9)]=value;else if(element.dataset.reportField)scoutingReportDraft[element.dataset.reportField]=value;else scoutingReportDraft.rows[Number(element.dataset.reportRow)][element.dataset.reportKey]=value}));
document.getElementById('refresh-opponent-roster')?.addEventListener('click',()=>syncOpponentRoster(scoutingTeamId,true));
document.getElementById('toggle-roster-multiselect')?.addEventListener('click',()=>{opponentRosterMultiSelect=!opponentRosterMultiSelect;if(!opponentRosterMultiSelect)selectedOpponentRosterIds.clear();render()});
document.querySelectorAll('[data-select-roster-player]').forEach(input=>{
 const removeButton=document.getElementById('remove-selected-roster');if(removeButton)removeButton.disabled=selectedOpponentRosterIds.size===0;
 input.addEventListener('click',event=>event.stopPropagation());
 input.addEventListener('change',event=>{
  const id=event.currentTarget.dataset.selectRosterPlayer;
  if(event.currentTarget.checked)selectedOpponentRosterIds.add(id);else selectedOpponentRosterIds.delete(id);
  const count=selectedOpponentRosterIds.size,label=document.getElementById('roster-selected-count'),button=document.getElementById('remove-selected-roster');
  if(label)label.textContent=String(count);if(button)button.disabled=count===0;
 });
});
document.getElementById('remove-selected-roster')?.addEventListener('click',async()=>{
 const next=structuredClone(data),team=next.opponentTeams?.find(item=>item.id===scoutingTeamId);if(!team)return;
 const selected=new Set([...selectedOpponentRosterIds].filter(id=>team.players?.some(player=>player.id===id)));
 if(!selected.size)return toast('Select at least one roster entry to remove');
 const removed=team.players.filter(player=>selected.has(player.id)),remaining=team.players.filter(player=>!selected.has(player.id)),idRemap={};
 for(const player of removed){
  const keeper=remaining.filter(candidate=>rosterDuplicateKey(candidate.name)===rosterDuplicateKey(player.name)).sort((a,b)=>rosterCompleteness(b)-rosterCompleteness(a))[0];
  if(keeper){mergeRosterEntry(keeper,player);if(player.id&&keeper.id)idRemap[player.id]=keeper.id}
 }
 team.players=remaining;
 for(const report of Object.values(team.scoutingReports||{}))for(const row of report.rows||[])if(idRemap[row.playerId])row.playerId=idRemap[row.playerId];
 for(const game of next.games||[]){
  if(game.opponentTeamId!==team.id&&game.opponent?.toLowerCase()!==team.name.toLowerCase())continue;
  for(const [duplicateId,keeperId]of Object.entries(idRemap)){
   const stats=game.opponentPlayerStats?.[duplicateId];
   if(stats){game.opponentPlayerStats[keeperId]||={};for(const [key,value]of Object.entries(stats))if(!rosterValueFilled(game.opponentPlayerStats[keeperId][key]))game.opponentPlayerStats[keeperId][key]=value;delete game.opponentPlayerStats[duplicateId]}
   for(const play of game.livePlays||[])if(play.playerId===duplicateId)play.playerId=keeperId;
   if(Array.isArray(game.liveParticipantsAdded))game.liveParticipantsAdded=game.liveParticipantsAdded.map(id=>id===duplicateId?keeperId:id);
  }
  const seenRosterIds=new Set();game.opponentRoster=(game.opponentRoster||[]).map(player=>({...player,id:idRemap[player.id]||player.id})).filter(player=>{if(seenRosterIds.has(player.id))return false;seenRosterIds.add(player.id);return true});
 }
 const selectedIds=[...selectedOpponentRosterIds];selectedOpponentRosterIds.clear();opponentRosterMultiSelect=false;
 if(await save(next))toast(`Removed ${removed.length} selected ${removed.length===1?'roster entry':'roster entries'}.`);else{selectedIds.forEach(id=>selectedOpponentRosterIds.add(id));opponentRosterMultiSelect=true;render()}
});
document.getElementById('scout-new-team')?.addEventListener('submit',async event=>{event.preventDefault();const name=new FormData(event.currentTarget).get('name').trim();if(!name)return;const next=structuredClone(data);next.opponentTeams||=[];if(next.opponentTeams.some(team=>team.name.toLowerCase()===name.toLowerCase()))return toast('That team already has a scouting page');const id=`opp-${teamSlug(name)}`;next.deletedScoutingTeamIds=(next.deletedScoutingTeamIds||[]).filter(item=>item!==id);next.opponentTeams.push({id,name,notes:'',sources:[],players:[]});if(await save(next))scoutingTeamId=id});
document.getElementById('scouting-team-form')?.addEventListener('submit',async event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget));const next=structuredClone(data),team=next.opponentTeams.find(item=>item.id===fields.id);if(!team)return;team.notes=fields.notes.trim();const sources=[];for(const line of fields.sources.split(/\r?\n/).filter(Boolean)){const [name,...rest]=line.split('|'),raw=rest.join('|').trim();try{const parsed=new URL(raw);if(!['http:','https:'].includes(parsed.protocol))throw Error();sources.push({name:name.trim()||parsed.hostname,url:parsed.href,checkedAt:team.sources?.find(item=>item.url===parsed.href)?.checkedAt||new Date().toISOString()})}catch{return toast(`Invalid source URL: ${raw}`)}}team.sources=sources;await save(next)});
document.getElementById('scouting-player-form')?.addEventListener('submit',async event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget)),rawNumber=String(fields.number||'').trim(),number=rawNumber==='-'?'-':Number(rawNumber),name=fields.name.trim();if(!name||!(number==='-'||(Number.isInteger(number)&&number>=0&&number<=99)))return toast('Enter a player name and jersey from 0 to 99, or -');const next=structuredClone(data),team=next.opponentTeams.find(item=>item.id===scoutingTeamId);team.players||=[];if(number!=='-'&&team.players.some(player=>Number(player.number)===number))return toast('That jersey number is already listed');team.players.push({id:uid(),number,name,position:fields.position.trim(),grade:fields.grade.trim(),notes:'',sourceUrl:''});await save(next)});
document.querySelectorAll('.scout-player-note-form').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget)),next=structuredClone(data),team=next.opponentTeams.find(item=>item.id===scoutingTeamId),player=team?.players.find(item=>item.id===form.dataset.playerId);if(!player)return;const name=fields.name.trim(),rawNumber=String(fields.number||'').trim(),number=rawNumber==='-'?'-':Number(rawNumber);if(!name||!(number==='-'||(Number.isInteger(number)&&number>=0&&number<=99)))return toast('Enter a player name and a jersey number from 0 to 99, or -');if(number!=='-'&&team.players.some(item=>item.id!==player.id&&Number(item.number)===number))return toast('That jersey number is already listed');player.name=name;player.number=number;player.position=fields.position.trim();player.grade=fields.grade.trim();player.notes=fields.notes.trim();player.sourceUrl=fields.sourceUrl.trim();player.sourceCheckedAt=player.sourceUrl?new Date().toISOString():null;await save(next)}));
document.querySelectorAll('[data-remove-scout-player]').forEach(button=>button.addEventListener('click',async()=>{const next=structuredClone(data),team=next.opponentTeams.find(item=>item.id===scoutingTeamId);team.players=team.players.filter(player=>player.id!==button.dataset.removeScoutPlayer);await save(next)}));
document.getElementById('season-setup-form')?.addEventListener('submit',async event=>{event.preventDefault();const season=new FormData(event.currentTarget).get('season').trim();if(!/^\d{4}\s*[–-]\s*\d{2,4}$/.test(season))return toast('Use a season like 2026–27');const next=structuredClone(data);next.season=season;await save(next)});
document.querySelectorAll('[data-admin-target]').forEach(button=>button.addEventListener('click',()=>{adminTab=button.dataset.adminTarget;if(button.hasAttribute('data-add-game'))editingGameId='';render();if(button.hasAttribute('data-add-game'))document.querySelector('#game-form [name="date"]')?.focus()}));
document.getElementById('opponent-roster-game')?.addEventListener('change',event=>{opponentRosterGameId=event.currentTarget.value;render()});
document.querySelectorAll('[data-delete-opponent]').forEach(button=>button.addEventListener('click',async()=>{const next=structuredClone(data),game=next.games.find(item=>item.id===opponentRosterGameId);game.opponentRoster=(game.opponentRoster||[]).filter(player=>player.id!==button.dataset.deleteOpponent);await save(next)}));
document.querySelectorAll('[data-edit-opponent]').forEach(button=>button.addEventListener('click',()=>{const player=data.games.find(item=>item.id===opponentRosterGameId)?.opponentRoster?.find(item=>item.id===button.dataset.editOpponent);if(!player)return;const form=document.getElementById('opponent-player-form');form.elements.id.value=player.id;form.elements.number.value=player.number;form.elements.name.value=player.name;form.elements.position.value=player.position||'';form.querySelector('button').textContent='Save opponent player';form.elements.name.focus()}));
document.getElementById('opponent-player-form')?.addEventListener('submit',async event=>{event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget));const number=Number(fields.number),name=String(fields.name||'').trim();if(!Number.isInteger(number)||number<0||number>99||!name)return toast('Enter a name and jersey from 0 to 99');const next=structuredClone(data),game=next.games.find(item=>item.id===opponentRosterGameId);game.opponentRoster||=[];if(game.opponentRoster.some(item=>item.id!==fields.id&&Number(item.number)===number))return toast('That opponent jersey number is already in use');const player={id:fields.id||uid(),number,name,position:String(fields.position||'').trim()};const index=game.opponentRoster.findIndex(item=>item.id===fields.id);if(index>=0)game.opponentRoster[index]=player;else game.opponentRoster.push(player);if(await save(next))opponentRosterGameId=game.id});
document.getElementById('site-logout')?.addEventListener('click',async()=>{await api('/api/logout','POST',{scope:'site'});liveGameId='';driveAccessToken='';await offlineRemove('api:/api/session');await offlineRemove('api:/api/data');siteAuthenticated=false;adminAuthenticated=false;currentSession=null;data=null;renderSiteLogin()});
document.getElementById('team-game-filter')?.addEventListener('change', event => {
  teamGameFilter = event.target.value;
  document.getElementById('team-schedule-results').innerHTML = teamScheduleRows();
});
document.getElementById('spotlight-picker')?.addEventListener('change', event => {
  const selection = event.target.value;
  app.querySelectorAll('[data-spotlight]').forEach(card => {
    card.hidden = selection === 'all-americans'
      ? !card.hasAttribute('data-all-american')
      : selection !== '' && card.dataset.spotlight !== selection;
  });
});
if (page() === 'admin' && adminAuthenticated && adminTab === 'users') bindAccountManager();
if (page() === 'admin' && adminAuthenticated && adminTab === 'staff') bindStaffEditor();
if (page() === 'admin' && adminAuthenticated && adminTab === 'games') bindGameEditor();
if ((page() === 'admin' && adminAuthenticated || page() === 'coaches' && (currentSession?.isCoach||currentSession?.isManager||currentSession?.isPrimaryAdmin)) && adminTab === 'live') bindLiveGame();
if (currentSession?.isPrimaryAdmin && (page() === 'admin' && adminAuthenticated || page() === 'coaches') && adminTab === 'practice-stats') bindPracticeDesk();
document.getElementById('scan-game')?.addEventListener('change', event => {
  const nextGameId=event.target.value;
  if((scanReady||scanImagePreview)&&nextGameId!==scannedGameId){
    if(!confirm('Changing the game will discard the current scan and review rows. Continue?')){event.target.value=scannedGameId;return}
    if(scanImagePreview)URL.revokeObjectURL(scanImagePreview);
    scanImagePreview='';scanImageNames=[];scanRows=[];scanOcrText='';scanReady=false;
  }
  scannedGameId = nextGameId;
  render();
});
document.getElementById('coach-stats-scope')?.addEventListener('change',event=>{coachStatsScopeId=event.currentTarget.value;render()});
document.querySelector('.coach-scan-details')?.addEventListener('toggle',event=>{scanPanelOpen=event.currentTarget.open;if(scanPanelOpen)prepareDrivePicker()});
document.getElementById('save-coach-stats')?.addEventListener('click',async()=>{
  const isSeason=coachStatsScopeId==='season',game=isSeason?null:data.games.find(item=>item.id===coachStatsScopeId);
  if(!isSeason&&!game)return toast('Choose a game first');
  const keys=isSeason?statKeys:boxScoreKeys,next=structuredClone(data);
  const getStats=player=>{const values={};for(const key of keys){const raw=document.querySelector(`[data-coach-stat-player="${player.id}"][data-coach-stat-key="${key}"]`)?.value??'';if(raw==='')continue;const value=Number(raw);if(!Number.isSafeInteger(value)||value<0)throw Error(`${player.name}: ${statLabels[key]} must be a nonnegative whole number`);values[key]=value}return values};
  let rows;try{rows=new Map(next.players.map(player=>[player.id,getStats(player)]))}catch(error){return toast(error.message)}
  if(isSeason){for(const player of next.players){const values=rows.get(player.id),offsets=scrimmageSeasonOffsets(player.id,next);for(const key of statKeys)player[key]=Object.hasOwn(values,key)?Number(values[key])+Number(offsets[key]||0):null;}}
  else{
    const nextGame=next.games.find(item=>item.id===game.id),previous=nextGame.playerStats||{};
    if((Object.keys(previous).length||nextGame.livePlays?.length)&&!confirm(`Replace the player box score for ${gameLabel(game)}?${!gameCountsTowardSeasonStats(nextGame)?' This game will stay out of season totals.':' Player season totals will be adjusted.'}`))return;
    const replacements=Object.fromEntries([...rows].filter(([,values])=>Object.keys(values).length));applyGameStatsToSeason(next,nextGame,previous,replacements);
    nextGame.playerStats=replacements;nextGame.livePlays=[];nextGame.liveParticipantsAdded={};nextGame.liveClockStartedAt=null;
  }
  await save(next);
});
async function processStatsImages(fileList){
  if(!scannedGameId){scanStatus='Choose the game before adding stat-sheet photos.';render();return}
  const files=[...fileList];
  if(!files.length)return;
  if(files.length>4){scanStatus='Choose up to 4 photos at a time.';render();return}
  const invalid=files.find(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024);
  if(invalid){scanStatus=invalid.size>12*1024*1024?`${invalid.name} is over 12 MB. Choose a smaller photo.`:`${invalid.name} is not a JPG, PNG or WebP image.`;render();return}
  if(scanImagePreview)URL.revokeObjectURL(scanImagePreview);
  scanImagePreview=URL.createObjectURL(files[0]);scanImageNames=files.map(file=>file.name);scanRows=[];scanReady=false;scanBusy=true;scanOcrText='';
  render();
  const status=document.getElementById('scan-status');
  try{
    const worker=await getStatsOcrWorker(status,files.length);
    const rowsByPlayer=new Map();const textParts=[];
    for(let index=0;index<files.length;index++){
      status.textContent=`Preparing photo ${index+1} of ${files.length}: ${files[index].name}`;
      const image=await prepareStatsPhoto(files[index]);
      status.textContent=`Reading photo ${index+1} of ${files.length}: ${files[index].name}`;
      const result=await worker.recognize(image);textParts.push(`--- ${files[index].name} ---\n${result.data.text}`);
      for(const [team,roster] of [['stx',data.players],['opponent',opponentRosterForGame(data.games.find(item=>item.id===scannedGameId))]])for(const row of parseScannedRows(result.data.text,roster,team)){
        const rowKey=`${team}:${row.playerId}`,previous=rowsByPlayer.get(rowKey)||row;
        for(const key of boxScoreKeys)if(row.stats[key]!==''&&row.stats[key]!=null)previous.stats[key]=row.stats[key];
        rowsByPlayer.set(rowKey,previous);
      }
    }
    scanOcrText=textParts.join('\n\n');scanRows=[...rowsByPlayer.values()];scanReady=true;scanBusy=false;
    const stxMatched=scanRows.filter(row=>row.team==='stx').length,oppMatched=scanRows.filter(row=>row.team==='opponent').length;
    scanStatus=scanRows.length?`Matched Saint Xavier ${stxMatched}/${data.players.length} and ${gameLabel(data.games.find(item=>item.id===scannedGameId)).split(' · ')[1]} ${oppMatched}/${opponentRosterForGame(data.games.find(item=>item.id===scannedGameId)).length}. Review every value before applying.`:'The text was read, but no roster names matched. Add player rows manually or try a tighter, clearer crop.';
    render();
  }catch(error){scanStatus=error.message||'Could not read these images.';scanReady=true;scanBusy=false;render()}
}
document.getElementById('stats-image')?.addEventListener('change',event=>processStatsImages(event.currentTarget.files));
document.getElementById('scan-from-drive')?.addEventListener('click',event=>useDriveStatsSheet(event.currentTarget));
document.getElementById('scan-drop')?.addEventListener('dragover',event=>{event.preventDefault();event.currentTarget.classList.add('drag-over')});
document.getElementById('scan-drop')?.addEventListener('dragleave',event=>event.currentTarget.classList.remove('drag-over'));
document.getElementById('scan-drop')?.addEventListener('drop',event=>{event.preventDefault();event.currentTarget.classList.remove('drag-over');processStatsImages(event.dataTransfer.files)});
document.getElementById('clear-scan-image')?.addEventListener('click',()=>{if(scanImagePreview)URL.revokeObjectURL(scanImagePreview);scanImagePreview='';scanImageNames=[];scanRows=[];scanOcrText='';scanReady=false;scanStatus='Photos cleared. Choose a new box score to scan.';render()});
document.getElementById('add-scan-player')?.addEventListener('click',()=>{scanRows.push({number:'—',name:'',playerId:'',team:'stx',stats:Object.fromEntries(boxScoreKeys.map(key=>[key,'']))});render();document.querySelector(`[data-scan-player="${scanRows.length-1}"]`)?.focus()});
document.querySelectorAll('[data-remove-scan-row]').forEach(button=>button.addEventListener('click',()=>{scanRows.splice(Number(button.dataset.removeScanRow),1);render()}));
document.querySelectorAll('[data-scan-player]').forEach(select=>select.addEventListener('change',()=>{const index=Number(select.dataset.scanPlayer),row=scanRows[index],roster=row.team==='opponent'?opponentRosterForGame(data.games.find(item=>item.id===scannedGameId)):data.players;row.playerId=select.value;const player=roster.find(item=>item.id===select.value);if(player){row.number=player.number;row.name=player.name;select.closest('tr').querySelector('td:nth-child(2)').textContent=player.number}}));
document.querySelectorAll('[data-scan-team]').forEach(select=>select.addEventListener('change',()=>{const index=Number(select.dataset.scanTeam);scanRows[index].team=select.value;scanRows[index].playerId='';const roster=select.value==='opponent'?opponentRosterForGame(data.games.find(item=>item.id===scannedGameId)):data.players;scanRows[index].number='—';scanRows[index].name='';const numberCell=select.closest('tr').querySelector('td:nth-child(2)');if(numberCell)numberCell.textContent='—';render()}));
document.querySelectorAll('[data-scan-value]').forEach(field=>field.addEventListener('input',()=>{const index=Number(field.dataset.scanValue);scanRows[index].stats[field.dataset.key]=field.value===''?'':Number(field.value)}));
document.getElementById('apply-scan')?.addEventListener('click', async () => {
  const game = data.games.find(item => item.id === scannedGameId);
  if (!game) return toast('Choose a game first');
  const stxRows = new Map(), opponentRows = new Map();
  for (let index = 0; index < scanRows.length; index++) {
    const playerId = document.querySelector(`[data-scan-player="${index}"]`)?.value;
    if (!playerId) continue;
    const team=scanRows[index].team==='opponent'?'opponent':'stx',rows=team==='opponent'?opponentRows:stxRows;
    if (rows.has(playerId)) return toast('A player can only appear once per team in the scanned box score');
    const stats = {};
    for (const key of boxScoreKeys) {
      const raw = document.querySelector(`[data-scan-value="${index}"][data-key="${key}"]`)?.value ?? '';
      if (raw === '') continue;
      const value = Number(raw);
      if (!Number.isSafeInteger(value) || value < 0) return toast('Stats must be nonnegative whole numbers');
      stats[key] = value;
    }
    rows.set(playerId, stats);
  }
  if (!stxRows.size&&!opponentRows.size) return toast('Match at least one player before applying');
  const replaceStx=stxRows.size>0,replaceOpponent=opponentRows.size>0;
  if (!confirm(`Apply scanned stats to ${gameLabel(game)}? ${replaceStx?`Saint Xavier: ${stxRows.size} players. `:''}${replaceOpponent?`${game.opponent}: ${opponentRows.size} players. `:''}${gameCountsTowardSeasonStats(game)?'Saint Xavier season totals will be adjusted.':'This game will stay out of season totals.'} A team with no matched rows will keep its current stats.`)) return;
  const next = structuredClone(data);
  const nextGame = next.games.find(item => item.id === game.id);
  const previous = nextGame.playerStats || {};
  if(replaceStx){const replacements=Object.fromEntries([...stxRows].filter(([,stats])=>Object.keys(stats).length));applyGameStatsToSeason(next,nextGame,previous,replacements);nextGame.playerStats=replacements}
  if(replaceOpponent)nextGame.opponentPlayerStats = Object.fromEntries(opponentRows);
  if(!nextGame.opponentRoster?.length&&opponentRows.size){const opponentRoster=opponentRosterForGame(game);nextGame.opponentRoster=structuredClone(opponentRoster)}
  nextGame.livePlays=[];nextGame.liveParticipantsAdded={};nextGame.liveClockStartedAt=null;
  if (!await save(next)) return;
  scanRows = [];
  scanReady = false;
  scanOcrText = '';
  if(scanImagePreview)URL.revokeObjectURL(scanImagePreview);
  scanImagePreview = '';
  scanImageNames = [];
  scanStatus = `Stats saved for ${[replaceStx?`Saint Xavier (${stxRows.size})`:null,replaceOpponent?`${game.opponent} (${opponentRows.size})`:null].filter(Boolean).join(' and ')}.${gameCountsTowardSeasonStats(nextGame)?' Saint Xavier season totals are updated.':' Scrimmage stats remain available in this game but are excluded from season totals.'}`;
  scanPanelOpen = true;
  adminTab = 'scan';
  render();
});
document.getElementById('refresh-stats')?.addEventListener('click', async event => {
  const button = event.currentTarget;
  const results = document.getElementById('refresh-results');
  button.disabled = true;
  results.textContent = 'Checking KHSAA and MaxPreps…';
  try {
    const result = await api('/api/refresh', 'POST', {});
    data = await api('/api/data');
    results.textContent = `${result.updated} stat values updated. ` +
      result.reports.map(report => `${report.source}: ${report.message}`).join(' ');
  } catch (error) {
    results.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
document.getElementById('player-stats-game')?.addEventListener('change',event=>{playerStatsGameId=event.currentTarget.value;render()});document.getElementById('export')?.addEventListener('click',exportCSV);document.querySelectorAll('[data-ptab]').forEach(b=>b.onclick=()=>{playerTab=b.dataset.ptab;render()});document.querySelectorAll('[data-atab]').forEach(b=>b.onclick=()=>{adminTab=b.dataset.atab;render()});document.getElementById('search')?.addEventListener('input',e=>{const pos=e.target.selectionStart;search=e.target.value;render();const i=document.getElementById('search');i.focus();i.setSelectionRange(pos,pos)});for (const id of ['def-game','def-player','def-quarter']) {
  document.getElementById(id)?.addEventListener('change', () => {
    const {rows, player, quarter, game} = selectedDeflections();
    document.getElementById('def-content').innerHTML = defContent(rows, player, quarter, game);
    animateDeflectionTrend();
  });
}
document.getElementById('def-content')?.addEventListener('click',event=>{
  const button=event.target.closest('[data-deflection-pick]');if(!button)return;
  const select=document.getElementById('def-player');if(!select)return;
  select.value=button.dataset.deflectionPick;
  select.dispatchEvent(new Event('change',{bubbles:true}));
  document.getElementById('player-deflection-trend')?.scrollIntoView({behavior:motionPreference.matches?'auto':'smooth',block:'start'});
});
if(page()==='players'&&playerTab==='deflections')animateDeflectionTrend();
document.getElementById('def-print-order')?.addEventListener('change',event=>{deflectionPrintOrder=event.currentTarget.value});
document.getElementById('print-deflections')?.addEventListener('click', printDeflections);
document.getElementById('login-form')?.addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/login','POST',{...Object.fromEntries(new FormData(e.target)),scope:'admin'});adminTab='program';await loadAuthenticatedContent();render();if(navigator.onLine)syncOfflineLiveGame()}catch(err){document.getElementById('login-error').textContent=err.message}});document.getElementById('logout')?.addEventListener('click',async()=>{await api('/api/logout','POST',{scope:'admin'});liveGameId='';await loadAuthenticatedContent();render()});
document.getElementById('homepage-photo-file')?.addEventListener('change',event=>{const file=event.currentTarget.files[0];if(!file)return;const preview=document.getElementById('homepage-photo-preview');preview.src=URL.createObjectURL(file);syncHomepagePhotoPreview()});
for(const id of ['homepage-photo-position-x','homepage-photo-position-y','homepage-photo-position-scale'])document.getElementById(id)?.addEventListener('input',syncHomepagePhotoPreview);
const photoStage=document.getElementById('homepage-photo-position-stage');let photoDrag=null;
photoStage?.addEventListener('pointerdown',event=>{if(event.button!==0)return;photoDrag={pointerId:event.pointerId,x:event.clientX,y:event.clientY};photoStage.setPointerCapture(event.pointerId);photoStage.classList.add('is-dragging');event.preventDefault()});
photoStage?.addEventListener('pointermove',event=>{if(!photoDrag||photoDrag.pointerId!==event.pointerId)return;const bounds=photoStage.getBoundingClientRect(),dx=event.clientX-photoDrag.x,dy=event.clientY-photoDrag.y,x=document.getElementById('homepage-photo-position-x'),y=document.getElementById('homepage-photo-position-y');if(x)x.value=String(Math.max(0,Math.min(100,Number(x.value)-dx/bounds.width*100)));if(y)y.value=String(Math.max(0,Math.min(100,Number(y.value)-dy/bounds.height*100)));photoDrag.x=event.clientX;photoDrag.y=event.clientY;syncHomepagePhotoPreview()});
for(const eventName of ['pointerup','pointercancel','lostpointercapture'])photoStage?.addEventListener(eventName,()=>{photoDrag=null;photoStage.classList.remove('is-dragging')});
photoStage?.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();const x=document.getElementById('homepage-photo-position-x'),y=document.getElementById('homepage-photo-position-y'),step=event.shiftKey?5:1;if(x&&['ArrowLeft','ArrowRight'].includes(event.key))x.value=String(Math.max(0,Math.min(100,Number(x.value)+(event.key==='ArrowRight'?-step:step))));if(y&&['ArrowUp','ArrowDown'].includes(event.key))y.value=String(Math.max(0,Math.min(100,Number(y.value)+(event.key==='ArrowDown'?-step:step))));syncHomepagePhotoPreview()});
document.getElementById('homepage-photo-form')?.addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget;const values=new FormData(form);const site={...data.site,showHeroPhoto:values.get('showHeroPhoto')==='on',heroPhotoPosition:{x:Number(values.get('photoPositionX')??50),y:Number(values.get('photoPositionY')??55),scale:Number(values.get('photoPositionScale')??1.15)}};const file=values.get('photo');if(file?.size){try{site.heroPhoto=await optimizeHomepagePhoto(file)}catch(error){return toast(error.message)}}await save({...data,site})});document.getElementById('add-player-widget')?.addEventListener('click',()=>{const rows=document.getElementById('player-widget-rows');rows.querySelector('.player-widget-empty')?.remove();rows.insertAdjacentHTML('beforeend',playerWidgetRow({stat:'points',gameId:'season'}))});document.getElementById('player-widget-rows')?.addEventListener('click',event=>{const button=event.target.closest('[data-remove-player-widget]');if(!button)return;button.closest('.player-widget-editor-row').remove();const rows=document.getElementById('player-widget-rows');if(!rows.querySelector('.player-widget-editor-row'))rows.innerHTML='<p class="player-widget-empty">No player widgets yet. Add one to feature a player stat on the Overview page.</p>'});document.getElementById('player-widgets-form')?.addEventListener('submit',async event=>{event.preventDefault();const rows=[...event.currentTarget.querySelectorAll('.player-widget-editor-row')];const widgets=rows.map(row=>({id:uid(),playerId:row.querySelector('[name="widgetPlayer"]').value,stat:row.querySelector('[name="widgetStat"]').value,gameId:row.querySelector('[name="widgetGame"]').value||'season'}));if(widgets.some(widget=>!widget.playerId))return toast('Choose a player for each widget');await save({...data,site:{...data.site,playerStatWidgets:widgets}})});document.getElementById('new-player')?.addEventListener('click',()=>{document.getElementById('player-editor').innerHTML=playerForm();bindPlayerForm()});document.querySelectorAll('[data-edit-player]').forEach(b=>b.onclick=()=>{document.getElementById('player-editor').innerHTML=playerForm(data.players.find(p=>p.id===b.dataset.editPlayer));bindPlayerForm()});bindPlayerForm();
for(const [attr,key]of [['delete-player','players'],['delete-def','deflections'],['delete-game','games']])document.querySelectorAll(`[data-${attr}]`).forEach(b=>b.onclick=async()=>{if(!confirm('Delete this entry?'))return;const id=b.getAttribute('data-'+attr);const next=structuredClone(data);if(key==='games'){const game=next.games.find(item=>item.id===id);if(game&&isScrimmageGame(game)&&seasonStatsWereIncluded(game))applyGameStatsToSeason(next,game,game.playerStats||{},{} ,true);}next[key]=next[key].filter(x=>x.id!==id);if(key==='players'){next.deflections=next.deflections.filter(d=>d.playerId!==id);next.gameDeflections=(next.gameDeflections||[]).filter(d=>d.playerId!==id);}if(key==='games'){next.gameDeflections=(next.gameDeflections||[]).filter(d=>d.gameId!==id);if(editingGameId===id)editingGameId='';}await save(next)});
document.getElementById('input-court')?.addEventListener('click',e=>{const c=e.currentTarget,r=c.getBoundingClientRect(),x=100*(e.clientX-r.left)/r.width,y=100*(e.clientY-r.top)/r.height;document.querySelector('[name="x"]').value=x.toFixed(2);document.querySelector('[name="y"]').value=y.toFixed(2);c.querySelectorAll('.court-dot').forEach(d=>d.remove());const dot=document.createElement('span');dot.className='court-dot';dot.style.left=x+'%';dot.style.top=y+'%';c.append(dot)});
document.getElementById('season-high-order')?.addEventListener('change', event => {
  document.getElementById('season-high-content').innerHTML = seasonHighTable(event.target.value);
});
document.getElementById('export-season-high')?.addEventListener('click', () => {
  exportSeasonHighs(document.getElementById('season-high-order').value);
});
document.getElementById('print-season-high')?.addEventListener('click', () => {
  printDeflectionReport('Season-high deflections', 'Two-sided report · print double-sided and flip on the long edge', duplexSeasonHighPages());
});
document.getElementById('admin-deflection-game')?.addEventListener('change', event => {
  deflectionGameId = event.target.value;
  render();
  document.getElementById('admin-deflection-game').focus();
});
document.getElementById('deflection-totals-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const values = new FormData(event.target);
  const next = structuredClone(data);
  next.gameDeflections = gameDeflectionEntries().filter(entry => entry.gameId !== deflectionGameId);
  for (const player of next.players) {
    const value = values.get(player.id);
    if (value == null || value === '') continue;
    const logged = next.deflections.filter(play => play.playerId === player.id && playGameId(play) === deflectionGameId).length;
    const total = Number(value);
    if (!Number.isSafeInteger(total) || total < logged) return toast(`Enter at least ${logged} for ${player.name}`);
    next.gameDeflections.push({gameId: deflectionGameId, playerId: player.id, extra: total - logged});
  }
  await save(next);
});
document.getElementById('def-form')?.addEventListener('submit',async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));if(!f.playerId)return toast('Add a player first');const game=data.games.find(item=>item.id===f.gameId);if(!game)return toast('Choose a game');const next=structuredClone(data);next.deflections.push({...f,date:game.date,opponent:game.opponent,id:uid(),x:f.x===''?null:Number(f.x),y:f.y===''?null:Number(f.y)});await save(next)});

document.getElementById('content-form')?.addEventListener('submit',async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));await save({...data,season:f.season,site:{...data.site,title:f.title,subtitle:f.subtitle,announcement:f.announcement,showSeasonNote:f.showSeasonNote==='on'}})});
document.getElementById('page-tabs-form')?.addEventListener('submit',async e=>{e.preventDefault();const form=new FormData(e.currentTarget);const enabledPages=Object.fromEntries(publicPageTabs.map(([key])=>[key,form.get(key)==='on']));await save({...data,site:{...data.site,enabledPages}})});
document.getElementById('json-form')?.addEventListener('submit',async e=>{e.preventDefault();try{const next=JSON.parse(new FormData(e.target).get('json'));await save(next)}catch(err){document.getElementById('json-error').textContent=err.message}})}
function bindPlayerForm(){const form=document.getElementById('player-form');if(!form)return;form.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(form));if(!f.name.trim())return toast('Enter a player name');if(String(f.number||'').trim()&&jerseyNumber(f.number)>99)return toast('Enter a jersey number from 0 to 99');f.number=String(f.number||'').trim()===''?'':Number(f.number);for(const k of statKeys)f[k]=f[k]===''?null:Number(f[k]);const next=structuredClone(data);if(f.id){const i=next.players.findIndex(p=>p.id===f.id);const offsets=scrimmageSeasonOffsets(f.id,next);for(const key of statKeys)if(f[key]!=null)f[key]+=Number(offsets[key]||0);next.players[i]={...next.players[i],...f}}else next.players.push({...f,id:uid()});await save(next)}}
document.getElementById('stats-refresh')?.addEventListener('click',refreshWholeWebsite);
window.addEventListener('keydown',handlePracticeStatShortcut);
window.addEventListener('keydown',event=>{if(event.key==='Escape'&&teamEfficiencyFullscreen){teamEfficiencyFullscreen=false;render()}});
window.addEventListener('hashchange',()=>{if(data)render()});
clearPracticeSessionCaches().then(()=>loadAuthenticatedContent()).then(()=>{if(!siteAuthenticated)return renderSiteLogin();navigator.storage?.persist?.().catch(()=>{});document.documentElement.classList.remove('site-locked');restoreRefreshContext();render();if(navigator.onLine)syncOfflineLiveGame()}).catch(error=>{renderSiteLogin(error.message||'Unable to load sign in. Please refresh and try again.');console.error(error)});
