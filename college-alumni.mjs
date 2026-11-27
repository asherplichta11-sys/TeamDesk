import {load} from 'cheerio';

const currentSeason = value => String(value || '2026–27').replace('–','-');
const clean = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const unavailableStats = () => ({gamesPlayed:null,gamesStarted:null,minutesTotal:null,minutesPerGame:null,pointsTotal:null,pointsPerGame:null,reboundsTotal:null,reboundsPerGame:null,offensiveRebounds:null,defensiveRebounds:null,assistsTotal:null,assistsPerGame:null,turnovers:null,stealsTotal:null,stealsPerGame:null,blocksTotal:null,blocksPerGame:null,personalFouls:null,fieldGoalsMade:null,fieldGoalsAttempted:null,threePointersMade:null,threePointersAttempted:null,freeThrowsMade:null,freeThrowsAttempted:null,fieldGoalPct:null,threePointPct:null,freeThrowPct:null});

export const collegeAlumniSeed = [];
const statAliases={gamesPlayed:['gp','games','gamesplayed'],gamesStarted:['gs','starts','gamesstarted'],minutesTotal:['min','minutes','totalminutes'],minutesPerGame:['min/g','mpg','minutespergame'],pointsTotal:['pts','points','tp'],pointsPerGame:['pts/g','ppg','pointspergame'],reboundsTotal:['tot','reb','tr','totalrebounds'],reboundsPerGame:['reb/g','rpg','reboundspergame','totalreboundspergame'],offensiveRebounds:['off','orb','offensiverebounds'],defensiveRebounds:['def','drb','defensiverebounds'],assistsTotal:['ast','assists','a'],assistsPerGame:['ast/g','apg','assistspergame'],turnovers:['to','turnovers'],stealsTotal:['stl','steals','s'],stealsPerGame:['stl/g','spg','stealspergame'],blocksTotal:['blk','blocks','bk'],blocksPerGame:['blk/g','bpg','blockspergame'],personalFouls:['pf','personalfouls'],fieldGoalsMade:['fgm','fgmade','fieldgoalsmade'],fieldGoalsAttempted:['fga','fgattempted','fieldgoalsattempted'],threePointersMade:['3pm','3ptm','3fgm','3pt','3fg','threepointersmade'],threePointersAttempted:['3pa','3pta','3fga','threepointersattempted'],freeThrowsMade:['ftm','ftmade','ft','freethrowsmade'],freeThrowsAttempted:['fta','ftattempted','freethrowsattempted'],fieldGoalPct:['fg%','fgpct','fieldgoalpercentage'],threePointPct:['3p%','3pt%','3fg%','3ptpct','threepointpercentage'],freeThrowPct:['ft%','ftpct','freethrowpercentage']};
const cleanHeader=value=>String(value||'').toLowerCase().replace(/\s+/g,'').replace(/[()]/g,'');
function expandedTableHeaders($,rows,start,profile){
  const grid=[];
  for(let r=start;r<Math.min(rows.length,start+3);r++){
    const row=$(rows[r]),cells=row.children('th,td').toArray();if(!cells.length)break;
    const values=cells.map(cell=>$(cell).text().replace(/\s+/g,' ').trim());
    if(r>start&&values.some(value=>exactName(value,profile.name)))break;
    if(r>start&&!row.children('th').length)break;
    grid[r-start]||=[];let col=0;
    for(const cell of cells){while(grid[r-start][col]!==undefined)col++;const value=$(cell).text().replace(/\s+/g,' ').trim(),colspan=Math.max(1,Number($(cell).attr('colspan'))||1),rowspan=Math.max(1,Number($(cell).attr('rowspan'))||1);
      for(let c=0;c<colspan;c++)for(let rr=0;rr<rowspan&&r-start+rr<3;rr++){grid[r-start+rr]||=[];grid[r-start+rr][col+c]=value}col+=colspan;
    }
  }
  const width=Math.max(0,...grid.map(row=>row.length));return Array.from({length:width},(_,col)=>grid.map(row=>row?.[col]||'').filter(Boolean).join('|'));
}
export function parseAlumniSeasonStats(html, profile) {
  const $=load(html);let found=null;
  $('table').each((_,table)=>{
    const tr=$(table).find('tr').toArray();
    for(let hi=0;hi<Math.min(tr.length,5);hi++){
      const headers=expandedTableHeaders($,tr,hi,profile),leaves=headers.map(header=>header.split('|').at(-1)),groups=headers.map(header=>cleanHeader(header.split('|').slice(0,-1).join(' ')));
      const normalized=leaves.map(cleanHeader);if(!normalized.some(h=>['player','name','athlete'].includes(h)))continue;
      const nameAt=normalized.findIndex(h=>['player','name','athlete'].includes(h));
      for(const row of tr.slice(hi+1)){
        const cells=$(row).children('th,td').map((__,cell)=>$(cell).text().replace(/\s+/g,' ').trim()).get();
        if(nameAt<0||!exactName(cells[nameAt]||'',profile.name))continue;
        const contextual={minutesTotal:[/minutes?|playingtime/,/^(tot|total|min|minutes)$/],minutesPerGame:[/minutes?|playingtime/,/^(avg|min\/g|mpg|minutespergame)$/],pointsTotal:[/scoring|points?/,/^(pts|points|tp|total|tot)$/],pointsPerGame:[/scoring|points?/,/^(avg|pts\/g|ppg|pointspergame)$/],reboundsTotal:[/rebound/,/^(tot|total|reb|tr)$/],reboundsPerGame:[/rebound/,/^(avg|reb\/g|rpg|reboundspergame)$/]};
        const indexFor=(field)=>{const rule=contextual[field],contextualIndex=rule?normalized.findIndex((h,i)=>rule[0].test(groups[i])&&rule[1].test(h)):-1;if(contextualIndex>=0)return contextualIndex;return normalized.findIndex(h=>statAliases[field].map(cleanHeader).includes(h))};
        const values=Object.fromEntries(Object.entries(statAliases).map(([field])=>{
          const at=indexFor(field);return [field,at<0?null:(field.toLowerCase().includes('pct')?percentValue(cells[at]):numberValue(cells[at]))]
        }));
        // Sidearm cumulative tables place each average immediately after its total.
        for(const [total,average] of [['minutesTotal','minutesPerGame'],['pointsTotal','pointsPerGame'],['reboundsTotal','reboundsPerGame'],['assistsTotal','assistsPerGame'],['stealsTotal','stealsPerGame'],['blocksTotal','blocksPerGame']]){
          let avgAt=indexFor(average);if(avgAt<0){const totalAt=indexFor(total);avgAt=totalAt>=0?normalized.findIndex((h,i)=>i>totalAt&&h==='avg'):-1}
          if(avgAt>=0&&cells[avgAt])values[average]=numberValue(cells[avgAt]);
        }
        const parsePairColumn=(aliases,made,attempted)=>{const at=normalized.findIndex(h=>aliases.includes(h));if(at<0)return;const pair=String(cells[at]||'').match(/(\d+)\s*[-–/]\s*(\d+)/);if(pair){values[made]=Number(pair[1]);values[attempted]=Number(pair[2])}};
        parsePairColumn(['fg','fieldgoals','fgm-a','fgm/fga'], 'fieldGoalsMade','fieldGoalsAttempted');
        parsePairColumn(['3p','3pt','3fg','3pm-a','3pm/3pa'], 'threePointersMade','threePointersAttempted');
        if(values.gamesPlayed>0){
          for(const [total,average] of [['minutesTotal','minutesPerGame'],['pointsTotal','pointsPerGame'],['reboundsTotal','reboundsPerGame'],['assistsTotal','assistsPerGame'],['stealsTotal','stealsPerGame'],['blocksTotal','blocksPerGame']])if(values[average]==null&&values[total]!=null)values[average]=Number((values[total]/values.gamesPlayed).toFixed(1));
        }
        found={...(found||unavailableStats()),...Object.fromEntries(Object.entries(values).filter(([,v])=>v!=null))};
        if(found.gamesPlayed==null){const gp=normalized.findIndex(h=>['gp','games','gamesplayed'].includes(h));if(gp>=0)found.gamesPlayed=numberValue(cells[gp])}
      }
    }
  });
  return found;
}
export function parseAlumniSchedule(html, profile) {
  const $=load(html), found=new Map();
  const candidates=$('.sidearm-schedule-game, .sidearm-schedule-game-row, .sidearm-schedule-row, tr, li').toArray();
  for(const candidate of candidates){
    const node=$(candidate),tableCells=node.find('td,th').toArray().map(cell=>$(cell).text().replace(/\s+/g,' ').trim()).filter(Boolean),text=(tableCells.length?tableCells.join(' '):node.text()).replace(/\s+/g,' ').trim();
    if(text.length<15||text.length>1600||!/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\b\d{1,2}\/\d{1,2})/i.test(text))continue;
    if(new URL(profile.scheduleUrl).hostname.replace(/^www\./,'')!==new URL(profile.rosterUrl).hostname.replace(/^www\./,'')&&!clean(text).includes(clean(profile.college))&&!clean(text).includes(clean(profile.team)))continue;
    const opponentLink=node.find('a').toArray().map(a=>({text:$(a).text().replace(/\s+/g,' ').trim(),href:$(a).attr('href')||''})).find(link=>link.text&&!/box|recap|watch|live|stats|ticket|video|radio|pdf/i.test(link.text));
    const opponent=opponentLink?.text||'';if(!opponent||clean(opponent)===clean(profile.team))continue;
    const dateMatch=text.match(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2}(?:,?\s+20\d{2})?|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?/i);if(!dateMatch)continue;
    const year=(currentSeason(profile.season).match(/20\d{2}/)||[])[0]||String(new Date().getFullYear());let isoDate='';
    const parsed=new Date(/20\d{2}/.test(dateMatch[0])?dateMatch[0]:`${dateMatch[0]}, ${year}`);if(Number.isFinite(parsed.getTime()))isoDate=parsed.toISOString().slice(0,10);
    const time=text.match(/\b\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)/i)?.[0]||'';
    const isAway=/\bat\s+|(?:^|\s)@\s*/i.test(text), isNeutral=/neutral|vs\.?\s*\(/i.test(text);
    const scoreMatch=text.match(/\b([WL])\s*[, ]+\s*(\d{2,3})\s*[-–]\s*(\d{2,3})\b/i)||text.match(/\b(\d{2,3})\s*[-–]\s*(\d{2,3})\b/);
    const final=Boolean(scoreMatch||/\bfinal\b/i.test(text)),status=/\blive\b/i.test(text)?'Live':final?'Final':'Upcoming';
    let homeScore=null,awayScore=null,result='';if(scoreMatch){if(scoreMatch.length===4&&/^[WL]$/i.test(scoreMatch[1])){result=`${scoreMatch[1].toUpperCase()} ${scoreMatch[2]}-${scoreMatch[3]}`;homeScore=Number(scoreMatch[2]);awayScore=Number(scoreMatch[3])}else result=`${scoreMatch[1]}-${scoreMatch[2]}`}
    const links=node.find('a').toArray().map(a=>({href:$(a).attr('href')||'',text:$(a).text().replace(/\s+/g,' ').trim()}));
    const boxLink=links.find(link=>/box\s*score|boxscore|game\s*stats/i.test(link.text)||/boxscore|box-score|gamebook|game-book/i.test(link.href))?.href||'';
    const game={date:isoDate||dateMatch[0],opponent,location:isNeutral?'Neutral':isAway?'Away':'Home',time:time||'Unavailable',score:result||'Unavailable',status,boxScoreUrl:boxLink?new URL(boxLink,profile.scheduleUrl).href:'',sourceUrl:profile.scheduleUrl};
    found.set(`${game.date}-${clean(opponent)}`,game);
  }
  return [...found.values()].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
}
export function parseAlumniBoxscore(html, profile, game) {
  const $=load(html);let stats=null;
  $('table').each((_,table)=>{
    const rows=$(table).find('tr').toArray();
    for(let hi=0;hi<Math.min(rows.length,4);hi++){
      const headers=expandedTableHeaders($,rows,hi,profile),norm=headers.map(header=>cleanHeader(header.split('|').at(-1))),nameAt=norm.findIndex(h=>['player','name','athlete'].includes(h));if(nameAt<0)continue;
      for(const row of rows.slice(hi+1)){
        const cells=$(row).children('th,td').map((__,c)=>$(c).text().replace(/\s+/g,' ').trim()).get();if(!exactName(cells[nameAt]||'',profile.name))continue;
        const get=(...names)=>{const i=norm.findIndex(h=>names.map(cleanHeader).includes(h));return i<0?null:cells[i]};
        const parsePair=value=>{const m=String(value||'').match(/(\d+)\s*[-–]\s*(\d+)/);return m?[Number(m[1]),Number(m[2])]:[null,null]};
        const separatePair=(combined,madeNames,attemptNames)=>{const pair=parsePair(get(...combined));if(pair[0]!=null)return pair;return [numberValue(get(...madeNames)),numberValue(get(...attemptNames))]};
        const [fgm,fga]=separatePair(['FG','Field Goals','FGM/A','FGM-FGA'],['FGM','FG Made','Field Goals Made'],['FGA','FG Attempted','Field Goals Attempted']);
        const [tpm,tpa]=separatePair(['3PT','3FG','Three Point','3PM/A','3PM-3PA'],['3PM','3PTM','3FGM','3PT Made'],['3PA','3PTA','3FGA','3PT Attempted']);
        const [ftm,fta]=separatePair(['FT','Free Throws','FTM/A','FTM-FTA'],['FTM','FT Made','Free Throws Made'],['FTA','FT Attempted','Free Throws Attempted']);
        const [combinedOff,combinedDef]=parsePair(get('ORB-DRB','Off-Def Rebounds','Offensive-Defensive Rebounds'));
        const off=combinedOff??numberValue(get('OFF','OREB','ORB','Offensive Rebounds')),def=combinedDef??numberValue(get('DEF','DREB','DRB','Defensive Rebounds'));
        const minutes=numberValue(get('MIN','Minutes')),points=numberValue(get('PTS','Points'));
        const minutesMatch=String(get('MIN','Minutes')||'').match(/^(\d+):(\d{2})$/);
        stats={date:game.date,opponent:game.opponent,sourceUrl:game.boxScoreUrl||game.sourceUrl||'',minutes:minutesMatch?Number((Number(minutesMatch[1])+Number(minutesMatch[2])/60).toFixed(1)):minutes,points,rebounds:numberValue(get('REB','TR','Total Rebounds'))??(off!=null&&def!=null?off+def:null),offensiveRebounds:off,defensiveRebounds:def,assists:numberValue(get('A','AST','Assists')),steals:numberValue(get('STL','S','Steals')),blocks:numberValue(get('BLK','BK','Blocks')),turnovers:numberValue(get('TO','Turnovers')),personalFouls:numberValue(get('PF','Personal Fouls')),fieldGoalsMade:fgm,fieldGoalsAttempted:fga,threePointersMade:tpm,threePointersAttempted:tpa,freeThrowsMade:ftm,freeThrowsAttempted:fta};return;
      }
    }
  });
  return stats;
}
async function fetchHtml(url, allowedDomains) {
  if(!url)return null;
  const parsed=new URL(url);if(!allowedDomains.includes(parsed.hostname))throw Error('Configured source is outside the official college domain allowlist');
  const response=await fetch(url,{redirect:'follow',headers:{'User-Agent':'SaintXavierBasketballAlumniTracker/1.0 (official college athletics pages; contact: stats@stxavierbkbstats.site)','Accept':'text/html,application/xhtml+xml'},signal:AbortSignal.timeout(6500)});
  if(!response.ok)throw Error(`Official site returned HTTP ${response.status}`);
  const finalUrl=new URL(response.url);if(!allowedDomains.includes(finalUrl.hostname))throw Error('Official source redirected outside its allowed college domain');
  return await response.text();
}
export async function scanCollegeAlumnus(profile) {
  const hosts=[profile.rosterUrl,profile.scheduleUrl,profile.statsUrl,profile.officialProfileUrl].filter(Boolean).map(source=>new URL(source).hostname.replace(/^www\./,''));const explicitBoxscoreHosts=(profile.officialBoxscoreDomains||[]).map(host=>String(host).replace(/^www\./,''));const allowedDomains=[...new Set([...hosts,...explicitBoxscoreHosts].flatMap(host=>[host,`www.${host}`]))];
  let rosterPage=null,schedulePage=null,statsPage=null,rosterData=null,stats=unavailableStats(),schedule=[],errors=[];
  const results=await Promise.allSettled([fetchHtml(profile.rosterUrl,allowedDomains),fetchHtml(profile.scheduleUrl,allowedDomains),fetchHtml(profile.statsUrl,allowedDomains)]);
  [rosterPage,schedulePage,statsPage]=results.map(result=>result.status==='fulfilled'?result.value:null);
  for(const [i,result] of results.entries())if(result.status==='rejected')errors.push(`${['Roster','Schedule','Statistics'][i]}: ${result.reason?.message||'Unavailable'}`);
  if(rosterPage){rosterData=parseAlumniRoster(rosterPage,profile);if(!rosterData)errors.push('Roster: exact player match with St. Xavier listed as the high school was not found');else if(rosterData.profileUrl)profile.officialProfileUrl=rosterData.profileUrl;}
  if(schedulePage)schedule=parseAlumniSchedule(schedulePage,profile);
  if(statsPage)stats=parseAlumniSeasonStats(statsPage,profile)||stats;
  const profilePage=rosterData?.profileUrl?await fetchHtml(rosterData.profileUrl,allowedDomains).catch(()=>null):null;
  if(!statsPage&&profilePage)stats=parseAlumniSeasonStats(profilePage,profile)||stats;
  const hasOfficialSeasonLine=stats.gamesPlayed!=null||stats.pointsTotal!=null||stats.pointsPerGame!=null||stats.fieldGoalsMade!=null||stats.fieldGoalsAttempted!=null;
  if(!hasOfficialSeasonLine&&profilePage&&/no statistics available for this season|no statistics available for this player/i.test(profilePage)){
    for(const key of ['gamesPlayed','gamesStarted','minutesTotal','minutesPerGame','pointsTotal','pointsPerGame','reboundsTotal','reboundsPerGame','offensiveRebounds','defensiveRebounds','assistsTotal','assistsPerGame','turnovers','stealsTotal','stealsPerGame','blocksTotal','blocksPerGame','personalFouls','fieldGoalsMade','fieldGoalsAttempted','threePointersMade','threePointersAttempted','freeThrowsMade','freeThrowsAttempted'])stats[key]=0;
  }
  const finished=schedule.filter(game=>game.status==='Final'&&game.boxScoreUrl).slice(-60);
  const gameLines=[];
  for(let i=0;i<finished.length;i+=6){
    const batch=await Promise.allSettled(finished.slice(i,i+6).map(async game=>{const html=await fetchHtml(game.boxScoreUrl,allowedDomains);return parseAlumniBoxscore(html,profile,game)}));
    for(const result of batch)if(result.status==='fulfilled'&&result.value)gameLines.push(result.value);
  }
  const gameStats=gameLines.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  if(gameStats.length){
    const sum=key=>gameStats.reduce((total,game)=>total+(Number(game[key])||0),0),games=gameStats.length;
    const calculated={gamesPlayed:games,minutesTotal:sum('minutes'),minutesPerGame:Number((sum('minutes')/games).toFixed(1)),pointsTotal:sum('points'),pointsPerGame:Number((sum('points')/games).toFixed(1)),reboundsTotal:sum('rebounds'),reboundsPerGame:Number((sum('rebounds')/games).toFixed(1)),assistsTotal:sum('assists'),assistsPerGame:Number((sum('assists')/games).toFixed(1)),stealsTotal:sum('steals'),stealsPerGame:Number((sum('steals')/games).toFixed(1)),blocksTotal:sum('blocks'),blocksPerGame:Number((sum('blocks')/games).toFixed(1)),fieldGoalsMade:sum('fieldGoalsMade'),fieldGoalsAttempted:sum('fieldGoalsAttempted'),threePointersMade:sum('threePointersMade'),threePointersAttempted:sum('threePointersAttempted'),freeThrowsMade:sum('freeThrowsMade'),freeThrowsAttempted:sum('freeThrowsAttempted')};
    for(const [key,value] of Object.entries(calculated))if(stats[key]==null)stats[key]=value;
  }
  return {roster:rosterData,stats,schedule,gameStats,recentGames:gameStats.slice(0,5),errors,sourceUrls:{roster:profile.rosterUrl,schedule:profile.scheduleUrl,stats:profile.statsUrl,profile:rosterData?.profileUrl||profile.officialProfileUrl||''},season:profile.season};
}

