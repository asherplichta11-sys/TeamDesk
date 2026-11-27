import {load} from 'cheerio';

const slugByName = new Map([
  ['nazareth (ny)', 'ny/brooklyn/nazareth-kingsmen'],
  ['butler', 'ky/louisville/butler-bears'],
  ['moore', 'ky/louisville/moore-mustangs'],
  ['louisville collegiate school', 'ky/louisville/louisville-collegiate-amazons-and-titans'],
  ['princeton (oh)', 'oh/cincinnati/princeton-vikings'],
  ['massanutten (va)', 'va/woodstock/massanutten-military-academy-colonels'],
  ['seton hall prep (nj) at achievement first', 'nj/west-orange/seton-hall-prep-pirates'],
  ['eagle academy (ny) at achievement first', 'ny/bronx/eagle-academy-eagles'],
  ['bishop loughlin (ny) at bishop loughlin', 'ny/brooklyn/bishop-loughlin-lions'],
  ['link academy (mo)', 'mo/branson/link-academy-lions'],
  ['seneca high school', 'ky/louisville/seneca-red-hawks'],
  ['desales high school', 'ky/louisville/desales-colts'],
  ['male high school', 'ky/louisville/male-bulldogs'],
  ['eastern high school', 'ky/louisville/eastern-eagles'],
  ['trinity high school', 'ky/louisville/trinity-shamrocks'],
  ['jeffersontown high school', 'ky/louisville/jeffersontown-chargers'],
  ['ballard high school', 'ky/louisville/ballard-bruins'],
  ['brown school', 'ky/louisville/brown-bears'],
  ['christian academy-louisville', 'ky/louisville/christian-academy-louisville-centurions'],
  ['north oldham high school', 'ky/goshen/north-oldham-mustangs'],
  ['dupont manual high school', 'ky/louisville/dupont-manual-crimsons'],
  ['henry clay high school', 'ky/lexington/henry-clay-blue-devils'],
  ['great crossing', 'ky/georgetown/great-crossing-warhawks'],
  ['great crossing high school', 'ky/georgetown/great-crossing-warhawks'],
]);

const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const duplicateNameKey = value => {
  const parts=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\([^)]*\)|\[[^\]]*\]|["“”‘’][^"“”‘’]*["“”‘’]/g,' ').toLowerCase().replace(/['’]/g,'').split(/[^a-z0-9]+/).filter(Boolean);
  const suffixes=new Set(['jr','junior','sr','senior','ii','iii','iv','v','2nd','3rd','4th']);
  while(parts.length>1&&suffixes.has(parts.at(-1)))parts.pop();
  if(parts.length<2)return parts[0]||'';
  const nicknames={alex:'alexander',andy:'andrew',ben:'benjamin',benny:'benjamin',bill:'william',billy:'william',bob:'robert',bobby:'robert',brad:'bradley',charlie:'charles',chris:'christopher',dan:'daniel',danny:'daniel',dave:'david',eddie:'edward',ed:'edward',frank:'francis',greg:'gregory',jack:'john',jake:'jacob',jim:'james',jimmy:'james',joe:'joseph',joey:'joseph',johnny:'john',matt:'matthew',mike:'michael',mikey:'michael',nick:'nicholas',pat:'patrick',rick:'richard',rob:'robert',ron:'ronald',sam:'samuel',steve:'steven',tom:'thomas',tony:'anthony',will:'william',willy:'william'};
  return `${nicknames[parts[0]]||parts[0]}|${parts.at(-1)}`;
};
function dedupePlayersByName(records) {
  const unique = new Map();
  for (const record of records || []) {
    const key = duplicateNameKey(record?.name);
    if (!key) continue;
    const old = unique.get(key);
    if (!old) { unique.set(key, {...record}); continue; }
    unique.set(key, {
      ...old,
      ...record,
      // Preserve populated roster fields when another site has only a name row.
      number: old.number ?? record.number ?? null,
      position: old.position || record.position || '',
      grade: old.grade || record.grade || '',
      seasonStats: {...(old.seasonStats || {}), ...(record.seasonStats || {})},
    });
  }
  return [...unique.values()];
}
const rosterKey = player => player.sourceKey || (/^\d{1,2}$/.test(String(player.number??'')) ? `number:${Number(player.number)}` : `name:${normalize(player.name)}`);
const titleCaseSeason = season => season.replace('-', '–');

const prepHoopsPaths = new Map([
  ['st. xavier high school', 'ky/st-xavier'], ['saint xavier high school', 'ky/st-xavier'], ['st xavier high school', 'ky/st-xavier'],
  
  ['trinity high school', 'ky/louisville-trinity'], ['louisville trinity high school', 'ky/louisville-trinity'],
  ['seneca high school', 'ky/seneca'],
]);

function parseRoster(html, season, {requireSeason = true, requireJerseyHeader = false} = {}) {
  const $ = load(html);
  const title = `${$('h1').first().text()} ${$('title').text()} ${$('body').text().slice(0, 1800)}`;
  const seasonMatch = /^(20\d{2})[–-](\d{2})$/.exec(season);
  if (requireSeason && (!seasonMatch || !new RegExp(`${seasonMatch[1]}[-–]${seasonMatch[2]}|${seasonMatch[1]}\\s*[-–]\\s*20${seasonMatch[2]}`).test(title))) return [];

  const players = [];
  $('table').each((_, table) => {
    const rows = $(table).find('tr').toArray();
    const cells = row => $(row).children('th,td').map((__, cell) => $(cell).text().replace(/\s+/g, ' ').trim()).get();
    const headerAt = rows.findIndex(row => {
      const headerCells=cells(row).map(text=>text.toLowerCase().replace(/[^a-z]/g,''));
      const hasPlayer=headerCells.some(text=>/^(player|athlete)$/.test(text));
      return hasPlayer&&(!requireJerseyHeader||headerCells.some(text=>/^(jersey|number|jerseynumber)$/.test(text)));
    });
    if (headerAt < 0) return;
    const headers = cells(rows[headerAt]).map(text => text.toLowerCase().replace(/[^a-z]/g, ''));
    const index = (...aliases) => headers.findIndex(header => aliases.includes(header));
    const numberAt = index('number', 'jersey', 'jerseynumber') >= 0 ? index('number', 'jersey', 'jerseynumber') : (headers[0] === '' ? 0 : -1);
    const nameAt = index('player', 'athlete');
    const positionAt = index('position', 'pos');
    const gradeAt = index('grade', 'year');
    for (const row of rows.slice(headerAt + 1)) {
      const values = cells(row);
      const name = values[nameAt]?.replace(/\s+(Claimed profile|View Profile)$/i, '').trim();
      if (!name || /^(player|athlete)$/i.test(name)) continue;
      const rawNumber = numberAt < 0 ? '' : values[numberAt];
      const number = /^\d{1,2}$/.test(rawNumber) ? Number(rawNumber) : null;
      players.push({
        number,
        name,
        position: positionAt < 0 ? '' : values[positionAt],
        grade: gradeAt < 0 ? '' : values[gradeAt],
      });
    }
  });
  return players;
}

const statHeaderMap = [
  ['gamesPlayed', ['gp', 'games', 'gamesplayed']], ['gamesStarted', ['gs', 'started', 'gamesstarted']],
  ['minutesPerGame', ['mpg', 'min/g', 'minutespergame']], ['pointsPerGame', ['ppg', 'pts/g', 'pointspergame']],
  ['reboundsPerGame', ['rpg', 'reb/g', 'reboundspergame']], ['assistsPerGame', ['apg', 'ast/g', 'assistspergame']],
  ['stealsPerGame', ['spg', 'stl/g', 'stealspergame']], ['blocksPerGame', ['bpg', 'blk/g', 'blockspergame']],
  ['pointsTotal', ['pts', 'points', 'pointstotal']], ['reboundsTotal', ['reb', 'rebounds', 'reboundstotal']],
  ['assistsTotal', ['ast', 'assists', 'assiststotal']], ['stealsTotal', ['stl', 'steals', 'stealstotal']],
  ['blocksTotal', ['blk', 'blocks', 'blockstotal']], ['minutesTotal', ['min', 'minutes', 'minutestotal']],
  ['fieldGoalsMade', ['fgm', 'fgmade']], ['fieldGoalsAttempted', ['fga', 'fgatt']],
  ['threePointersMade', ['3pm', '3ptm', '3fgm']], ['threePointersAttempted', ['3pa', '3pta', '3fga']],
  ['freeThrowsMade', ['ftm', 'ftmade']], ['freeThrowsAttempted', ['fta', 'ftatt']],
  ['fieldGoalPercentage', ['fg%', 'fgpct', 'fieldgoalpercentage']],
  ['threePointPercentage', ['3p%', '3pt%', '3fg%', '3ptpct']], ['freeThrowPercentage', ['ft%', 'ftpct', 'freethrowpercentage']],
];
const cellKey = value => String(value || '').toLowerCase().replace(/[^a-z0-9%/]/g, '');
const numericCell = value => {
  const cleaned = String(value || '').replace(/,/g, '').match(/^-?\d+(?:\.\d+)?/);
  return cleaned ? Number(cleaned[0]) : null;
};
const schoolIdentity = (text, teamName) => {
  const expected = cleanPrepSchoolName(teamName);
  const cleaned = cleanPrepSchoolName(text);
  return Boolean(expected && (cleaned.includes(expected) || expected.includes(cleaned)));
};
const exactSeasonIn = (text, season) => {
  const [first, last] = season.replace('–', '-').split('-');
  return new RegExp(`${first}\\s*[-–/]\\s*(?:20)?${last}`).test(String(text || ''));
};

function parsePublicTeamPage(html, url, teamName, season) {
  const $ = load(html);
  const pageText = `${$('title').text()} ${$('h1,h2').map((_, el) => $(el).text()).get().join(' ')} ${$('body').text().slice(0, 12000)}`;
  // Reject pages for a similarly named school, a different season, or a generic search landing page.
  if (!schoolIdentity(pageText.slice(0, 2200), teamName) || !exactSeasonIn(pageText, season)) return {players: [], verified: false};
  const players = new Map();
  $('table').each((_, table) => {
    const rows = $(table).find('tr').toArray();
    const cells = row => $(row).children('th,td').map((__, cell) => $(cell).text().replace(/\s+/g, ' ').trim()).get();
    const headerAt = rows.findIndex(row => cells(row).some(cell => /^(player|athlete|name)$/i.test(cell)));
    if (headerAt < 0) return;
    const headers = cells(rows[headerAt]).map(cellKey);
    const col = (...names) => headers.findIndex(value => names.includes(value));
    const nameAt = col('player', 'athlete', 'name');
    const jerseyAt = col('jersey', 'number', 'jerseynumber', '#');
    const gradeAt = col('grade', 'class', 'year', 'academicyear');
    const positionAt = col('position', 'pos');
    const statAt = Object.fromEntries(statHeaderMap.map(([key, aliases]) => [key, col(...aliases)]));
    for (const row of rows.slice(headerAt + 1)) {
      const values = cells(row), name = values[nameAt]?.replace(/\s+(view profile|claimed profile)$/i, '').trim();
      if (!name || name.length > 90 || /^(team|totals|players?)$/i.test(name)) continue;
      const rawNumber = jerseyAt < 0 ? '' : values[jerseyAt];
      const player = {name, number: /^\d{1,2}$/.test(rawNumber) ? Number(rawNumber) : null,
        grade: gradeAt < 0 ? '' : values[gradeAt], position: positionAt < 0 ? '' : values[positionAt],
        seasonStats: {season, sourceUrl: url}};
      for (const [key, at] of Object.entries(statAt)) if (at >= 0) {
        const value = numericCell(values[at]); if (value !== null) player.seasonStats[key] = value;
      }
      // Keep only actual stats from the page; never turn a missing cell into a zero.
      if (Object.keys(player.seasonStats).length === 2) delete player.seasonStats;
      const id = normalize(name);
      const previous = players.get(id);
      players.set(id, previous ? {...previous, ...player,
        seasonStats: {...(previous.seasonStats || {}), ...(player.seasonStats || {})}} : player);
    }
  });
  return {players: [...players.values()], verified: true};
}

function searchResultLinks(html, engine) {
  const $ = load(html), links = [];
  if (engine === 'bing') {
    $('li.b_algo h2 a').each((_, a) => { const href = $(a).attr('href'); if (href) links.push(href); });
  } else {
    $('a.result__a').each((_, a) => {
      const href = $(a).attr('href'); if (!href) return;
      try { const parsed = new URL(href, 'https://duckduckgo.com'); links.push(parsed.searchParams.get('uddg') || parsed.href); } catch {}
    });
  }
  return links;
}

async function discoverPublicPages(teamName, season) {
  const queries = [
    `"${teamName}" basketball "${season}" roster statistics`,
    `"${teamName}" "${season}" basketball stats players`,
    `site:khsaa.org "${teamName}" basketball roster statistics ${season}`,
    `site:maxpreps.com "${teamName}" basketball ${season} stats roster`,
    `site:prephoops.com "${teamName}" basketball roster ${season}`,
    `"${teamName}" "${season}" boys basketball player stats`,
  ];
  const headers = {'User-Agent': 'Mozilla/5.0 (compatible; StXBasketballStats/1.0; +https://stxavierbkbstats.site)', Accept: 'text/html'};
  const searches = await Promise.all(queries.map(async query => {
    const q = encodeURIComponent(query), urls = [
      [`https://www.google.com/search?q=${q}&num=10`, 'google'],
      [`https://www.bing.com/search?q=${q}&count=10`, 'bing'],
      [`https://html.duckduckgo.com/html/?q=${q}`, 'duckduckgo'],
    ];
    return Promise.all(urls.map(async ([url, engine]) => {
      try {
        const response = await fetch(url, {headers, signal: AbortSignal.timeout(5000), redirect: 'follow'});
        if (!response.ok) return [];
        return searchResultLinks(await response.text(), engine);
      } catch { return []; }
    }));
  }));
  const found = searches.flat(2), seen = new Set();
  return found.filter(raw => {
    try {
      const parsed = new URL(raw);
      if (!/^https?:$/.test(parsed.protocol) || /google\.|bing\.com|duckduckgo\.com|facebook\.com|instagram\.com|tiktok\.com|x\.com|twitter\.com|youtube\.com/.test(parsed.hostname)) return false;
      parsed.hash = ''; const key = parsed.href.replace(/\/$/, '');
      if (seen.has(key)) return false; seen.add(key); return true;
    } catch { return false; }
  }).slice(0, 12);
}

async function fetchSearchCandidates(teamName, season) {
  const urls = await discoverPublicPages(teamName, season);
  const headers = {'User-Agent': 'Mozilla/5.0 (compatible; StXBasketballStats/1.0; +https://stxavierbkbstats.site)', Accept: 'text/html'};
  const fetched = await Promise.all(urls.map(async sourceUrl => {
    try {
      const response = await fetch(sourceUrl, {headers, signal: AbortSignal.timeout(6500), redirect: 'follow'});
      if (!response.ok || !/text\/html/i.test(response.headers.get('content-type') || 'text/html')) return null;
      const result = parsePublicTeamPage(await response.text(), response.url || sourceUrl, teamName, season);
      return result.verified && result.players.length ? {source: response.url || sourceUrl, players: result.players} : null;
    } catch { return null; }
  }));
  return fetched.filter(Boolean);
}

const prepDirectoryByState={ky:'kentucky',oh:'ohio',mo:'missouri',va:'virginia',ny:'new-york',nj:'new-jersey',in:'indiana',tn:'tennessee',il:'illinois',pa:'pennsylvania',wv:'west-virginia'};
let prepHoopsDirectoryCache=new Map();
async function prepHoopsDirectory(state) {
  if(prepHoopsDirectoryCache.has(state))return prepHoopsDirectoryCache.get(state);
  const region=prepDirectoryByState[state];if(!region)return [];
  try{
    const response=await fetch(`https://prephoops.com/sitemap/${region}/high-schools/`,{headers:{'User-Agent':'StXBasketballStats/1.0 (+https://www.stxavierbkbstats.site)',Accept:'text/html'},signal:AbortSignal.timeout(7000),redirect:'follow'});
    if(!response.ok)return [];
    const $=load(await response.text()),teams=[];
    $('a[href*="/team/"]').each((_,anchor)=>{const href=$(anchor).attr('href'),name=$(anchor).text().replace(/\s+/g,' ').trim();if(href&&name)teams.push({name,url:new URL(href,'https://prephoops.com').href})});
    prepHoopsDirectoryCache.set(state,teams);return teams;
  }catch{return []}
}

function prepHoopsTeamPath(teamName) {
  const name = String(teamName || '').trim();
  const exact = prepHoopsPaths.get(name.toLowerCase());
  if (exact) return exact;
  const stateMatch = /\((ny|nj|oh|mo|va|pa|in|tn|il|wv)\)/i.exec(name);
  const state = stateMatch?.[1]?.toLowerCase() || 'ky';
  const slug = name
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\b(high school|boys basketball|basketball|at achievement first)\b/gi, ' ')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .replace(/-+/g, '-')
    .toLowerCase();
  return slug ? `${state}/${slug}` : null;
}

function cleanPrepSchoolName(value){return normalize(String(value||'').replace(/\([^)]*\)/g,' ').replace(/\b(high school|boys basketball|basketball|at achievement first)\b/gi,' ').replace(/\bst\b/gi,'saint'))}
async function findPrepHoopsTeamUrl(teamName, route){
  const state=route?.split('/')[0]||'ky',directory=await prepHoopsDirectory(state),target=cleanPrepSchoolName(teamName);
  const exact=directory.find(item=>cleanPrepSchoolName(item.name)===target);
  if(exact)return exact.url;
  const targetTokens=String(teamName||'').toLowerCase().replace(/\([^)]*\)/g,' ').replace(/\b(high school|boys basketball|basketball|at achievement first)\b/g,' ').match(/[a-z0-9]+/g)||[];
  const score=(value)=>{const candidate=cleanPrepSchoolName(value),candidateTokens=String(value||'').toLowerCase().match(/[a-z0-9]+/g)||[];if(!candidate||!target)return 0;if(candidate===target)return 1;if(candidate.includes(target)||target.includes(candidate))return Math.min(candidate.length,target.length)/Math.max(candidate.length,target.length);if(targetTokens.length&&targetTokens.every(token=>candidateTokens.includes(token)))return .96;let common=0;for(const token of target.match(/[a-z0-9]+/g)||[])if(candidate.includes(token))common+=token.length;return common/Math.max(candidate.length,target.length)};
  const ranked=directory.map(item=>({item,score:score(item.name)})).sort((a,b)=>b.score-a.score);
  return ranked[0]?.score>=.9&&ranked[0].score-(ranked[1]?.score||0)>=.08?ranked[0].item.url:null;
}

async function fetchPrepHoopsRoster(teamName, season) {
  const route = prepHoopsTeamPath(teamName);
  if (!route) return {players: [], source: null, provider: 'Prep Hoops', error: 'Could not determine the Prep Hoops team page.'};
  const explicit=prepHoopsPaths.has(String(teamName||'').trim().toLowerCase());
  const source = explicit?`https://prephoops.com/team/${route}/`:await findPrepHoopsTeamUrl(teamName,route)||`https://prephoops.com/team/${route}/`;
  try {
    const response = await fetch(source, {
      headers: {'User-Agent': 'StXBasketballStats/1.0 (+https://www.stxavierbkbstats.site)', Accept: 'text/html'},
      signal: AbortSignal.timeout(7500),
      redirect: 'follow',
    });
    if (!response.ok) return {players: [], source, provider: 'Prep Hoops', error: `Prep Hoops returned HTTP ${response.status}.`};
    const html = await response.text();
    const $ = load(html);
    const pageTitle = `${$('h1').first().text()} ${$('title').text()}`;
    const expected = cleanPrepSchoolName(teamName);
    if (!expected || !cleanPrepSchoolName(pageTitle).includes(expected)) return {players: [], source, provider: 'Prep Hoops', error: `The Prep Hoops page could not be verified as ${teamName}.`};
    let players = parseRoster(html, season, {requireSeason: false,requireJerseyHeader:true});
    let rosterSource=source;
    if(!players.length){
      const state=route.split('/')[0],directory=await prepHoopsDirectory(state);
      const target=cleanPrepSchoolName(teamName),match=directory.find(item=>cleanPrepSchoolName(item.name)===target);
      if(match&&match.url!==source){
        const directoryResponse=await fetch(match.url,{headers:{'User-Agent':'StXBasketballStats/1.0 (+https://www.stxavierbkbstats.site)',Accept:'text/html'},signal:AbortSignal.timeout(7000),redirect:'follow'});
        if(directoryResponse.ok){rosterSource=match.url;players=parseRoster(await directoryResponse.text(),season,{requireSeason:false,requireJerseyHeader:true})}
      }
    }
    if (!players.length) return {players: [], source, provider: 'Prep Hoops', error: 'No player roster was published on the Prep Hoops team page.'};
    return {players, source:rosterSource, provider: 'Prep Hoops', season: titleCaseSeason(season)};
  } catch {
    return {players: [], source, provider: 'Prep Hoops', error: 'Prep Hoops could not be reached right now.'};
  }
}

export async function fetchOpponentRoster(teamName, season) {
  const normalizedSeason = String(season || '').replace(/\s/g, '').replace('–', '-');
  if (!/^20\d{2}-\d{2}$/.test(normalizedSeason)) return {players: [], source: null, error: 'Set the active season to a year range such as 2026–27.'};
  const displaySeason = titleCaseSeason(normalizedSeason);
  const prepHoops = await fetchPrepHoopsRoster(teamName, displaySeason);
  const gathered = [];
  if (prepHoops.players.length) gathered.push({source: prepHoops.source, provider: 'Prep Hoops', players: prepHoops.players});
  const path = slugByName.get(String(teamName).trim().toLowerCase());
  if (path) {
    const source = `https://www.maxpreps.com/${path}/basketball/${normalizedSeason.slice(2)}/roster/`;
    try {
      const response = await fetch(source, {headers: {'User-Agent': 'Mozilla/5.0 (compatible; StXBasketballStats/1.0; +https://stxavierbkbstats.site)'}, signal: AbortSignal.timeout(6500), redirect: 'follow'});
      if (response.ok) {
        const html = await response.text(), players = parseRoster(html, normalizedSeason);
        const page = parsePublicTeamPage(html, response.url || source, teamName, displaySeason);
        const byName = new Map(players.map(player => [normalize(player.name), player]));
        for (const player of page.players) byName.set(normalize(player.name), {...byName.get(normalize(player.name)), ...player});
        const merged = [...byName.values()];
        if (merged.length) gathered.push({source: response.url || source, provider: 'MaxPreps', players: merged});
      }
    } catch {}
  }
  // Search public indexed pages across the web, not just the two preconfigured roster sites.
  // The parser accepts only pages that identify this school and explicitly mention this season.
  const discovered = await fetchSearchCandidates(teamName, displaySeason);
  for (const result of discovered) gathered.push({...result, provider: 'Public web search'});

  const players = dedupePlayersByName(gathered.flatMap(result => result.players));
  const sources = [...new Set(gathered.map(item => item.source).filter(Boolean))];
  if (!players.length) return {players: [], source: sources[0] || prepHoops.source, sources,
    provider: 'Public web search', season: displaySeason,
    error: `Searched public web results for ${teamName} ${displaySeason} across Prep Hoops, MaxPreps, KHSAA, school pages, and indexed sports sites. No matching roster could be verified; player stat fields display as -.`};
  return {players, source: sources[0], sources, provider: 'Prep Hoops, MaxPreps & public web search', season: displaySeason,
    error: players.some(player => player.seasonStats && Object.keys(player.seasonStats).length > 2) ? '' : 'Roster found. No verified player stats were found in the scanned sources; stat fields display as -.'};
}

export async function fetchOpponentSchedule(teamName, season) {
  const normalizedSeason = String(season || '').replace(/\s/g, '').replace('–', '-');
  const path = slugByName.get(String(teamName || '').trim().toLowerCase());
  if (!/^20\d{2}-\d{2}$/.test(normalizedSeason)) return {games: [], source: null, error: 'Set the active season to a year range such as 2026–27.'};
  if (!path) return {games: [], source: null, error: 'No verified MaxPreps team page is mapped for this school yet.'};
  const source = 'https://www.maxpreps.com/' + path + '/basketball/schedule/';
  const startYear = Number(normalizedSeason.slice(0, 4));
  const headers = {'User-Agent': 'Mozilla/5.0 (compatible; StXBasketballStats/1.0; +https://stxavierbkbstats.site)', Accept: 'text/html'};
  try {
    const response = await fetch(source, {headers, signal: AbortSignal.timeout(9000), redirect: 'follow'});
    if (!response.ok) return {games: [], source: response.url || source, error: 'MaxPreps schedule returned HTTP ' + response.status + '.'};
    const html = await response.text();
    const $ = load(html);
    const games = [];
    const datePattern = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/;
    const scorePattern = /\b([WLT])\s*(\d{1,3})\s*[-–]\s*(\d{1,3})\b/i;
    const timePattern = /\b(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?)\b/i;
    const addRow = (texts, rowLinks = []) => {
      const clean = value => String(value || '').replace(/\s+/g, ' ').replace(/\u00a0/g, ' ').trim();
      const joined = clean(texts.join(' | '));
      const dateMatch = joined.match(datePattern);
      if (!dateMatch) return;
      let opponentCell = texts.find(value => /^(?:vs?\.?|@|at)\s*/i.test(clean(value)));
      let venue = 'Neutral';
      let opponent = '';
      if (opponentCell) {
        opponentCell = clean(opponentCell);
        venue = /^@|^at\b/i.test(opponentCell) ? 'Away' : 'Home';
        opponent = opponentCell.replace(/^(?:vs?\.?|@|at)\s*/i, '').replace(/\*+$/, '').replace(/\s+/g, ' ').trim();
      }
      if (!opponent) {
        const match = joined.match(/(?:^|\|\s*)(vs?\.?|@|at)\s*([^|]+?)(?:\s*\||$)/i);
        if (match) {
          venue = /^@|^at\b/i.test(match[1]) ? 'Away' : 'Home';
          opponent = match[2].replace(/\*+$/, '').trim();
        }
      }
      if (!opponent && rowLinks.length) opponent = clean(rowLinks.find(item => !/box score|preview game|watch|ticket/i.test(item)) || '');
      if (!opponent || /^(date\/time|opponent|team)$/i.test(opponent)) return;
      const month = Number(dateMatch[1]), day = Number(dateMatch[2]);
      const explicitYear = dateMatch[3] ? Number(dateMatch[3].length === 2 ? '20' + dateMatch[3] : dateMatch[3]) : 0;
      const year = explicitYear || (month >= 8 ? startYear : startYear + 1);
      const gameDate = year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const timeMatch = joined.match(timePattern);
      const scoreMatch = joined.match(scorePattern);
      let teamPoints = null, opponentPoints = null;
      if (scoreMatch) { teamPoints = Number(scoreMatch[2]); opponentPoints = Number(scoreMatch[3]); }
      const resultLabel = scoreMatch ? (scoreMatch[1].toUpperCase() + ' ' + teamPoints + '–' + opponentPoints) : '';
      const key = gameDate + '|' + opponent.toLowerCase();
      if (games.some(game => game.key === key)) return;
      games.push({
        id: 'maxpreps-' + gameDate + '-' + opponent.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        key, date: gameDate, time: timeMatch ? timeMatch[1].replace(/\s+/g, '').replace(/\./g, '').toUpperCase() : '',
        opponent, location: venue, status: scoreMatch ? 'Final' : 'Upcoming',
        result: resultLabel, teamPoints, opponentPoints, sourceUrl: source,
      });
    };
    $('table tr').each((_, row) => {
      const cells = $(row).children('th,td').map((__, cell) => $(cell).text().replace(/\s+/g, ' ').trim()).get();
      if (!cells.length) return;
      const links = $(row).find('a').map((__, link) => $(link).text().replace(/\s+/g, ' ').trim()).get();
      addRow(cells, links);
    });
    return {games, source: response.url || source, season: normalizedSeason, error: games.length ? '' : 'MaxPreps loaded, but its schedule rows could not be parsed. Open the source link to view the published schedule.'};
  } catch (error) {
    return {games: [], source, error: error?.name === 'TimeoutError' ? 'MaxPreps schedule scan timed out.' : 'MaxPreps schedule is not reachable right now.'};
  }
}

export function mergePublishedRoster(team, incoming, source, season, provider = 'MaxPreps') {
  const existing = team.players || [];
  incoming = dedupePlayersByName(incoming);
  const keyed = new Map(existing.map(player => [rosterKey(player), player]));
  const jerseyCounts = new Map();
  for (const record of incoming) if (/^\d{1,2}$/.test(String(record.number ?? ''))) {
    const number = Number(record.number); jerseyCounts.set(number, (jerseyCounts.get(number) || 0) + 1);
  }
  const importedNames = new Set(incoming.map(record => duplicateNameKey(record.name)));
  const players = incoming.map((record, index) => {
    const numericNumber = /^\d{1,2}$/.test(String(record.number??'')) ? Number(record.number) : null;
    // A jersey is a useful identity only when unique. Some public rosters reuse jersey numbers.
    const sourceKey = numericNumber !== null && jerseyCounts.get(numericNumber) === 1 ? `number:${numericNumber}` : `name:${normalize(record.name)}`;
    const old = existing.find(player => duplicateNameKey(player.name) === duplicateNameKey(record.name)) || keyed.get(sourceKey);
    return {
      ...old,
      id: old?.id || `mp-${normalize(team.id)}-${sourceKey.replace(/[^a-z0-9]+/g, '-')}`,
      sourceKey,
      number: numericNumber ?? (old?.number==='-'?'-':null),
      name: record.name,
      position: record.position || old?.position || '',
      grade: record.grade || old?.grade || '',
      seasonStats: record.seasonStats ? {...(old?.seasonStats || {}), ...record.seasonStats} : old?.seasonStats,
      statsSourceUrl: record.seasonStats?.sourceUrl || old?.statsSourceUrl || '',
      statsCheckedAt: record.seasonStats ? new Date().toISOString() : old?.statsCheckedAt || '',
      notes: old?.notes || '',
      sourceUrl: old?.sourceUrl || source,
      rosterSource: record.seasonStats && provider !== 'MaxPreps' && provider !== 'Prep Hoops' ? provider : (provider.split(' & ')[0] || provider),
      rosterSeason: season,
      rosterCheckedAt: new Date().toISOString(),
      rosterOrder: index,
    };
  });
  // Preserve manual-only rows, notes, and game stats. Replace only the imported snapshot.
  const importedKeys = new Set(players.map(player => player.sourceKey));
  const seenManualNames = new Set(importedNames);
  const manual = existing.filter(player => {
    const name = duplicateNameKey(player.name);
    if (player.rosterSource || importedKeys.has(rosterKey(player)) || !name || seenManualNames.has(name)) return false;
    seenManualNames.add(name); return true;
  });
  team.players = [...players, ...manual];
  team.rosterSource = provider;
  team.rosterSeason = season;
  team.rosterCheckedAt = new Date().toISOString();
  team.rosterSourceUrl = source;
  return players.length;
}
