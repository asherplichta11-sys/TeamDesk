import {load} from 'cheerio';

const clean = value => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const totals = {
  gp: 'games', games: 'games', gamesplayed: 'games',
  pts: 'points', totalpoints: 'points',
  reb: 'rebounds', totreb: 'rebounds', totalrebounds: 'rebounds',
  ast: 'assists', totalassists: 'assists', stl: 'steals', totalsteals: 'steals',
  blk: 'blocks', totalblocks: 'blocks',
  fgm: 'fgm', fga: 'fga', '3pm': 'tpm', '3pa': 'tpa',
  '3fgm': 'tpm', '3fga': 'tpa', ftm: 'ftm', fta: 'fta',
};
const nameKey = name => clean(name.includes(',') ? name.split(',').reverse().join(' ') : name);

export function parseTotals(html, source, season) {
  const $ = load(html);
  const heading = $('h1').first().text() + ' ' + $('title').text();
  const [start, end] = season.split('–');
  const seasonPattern = new RegExp(start + '\\s*[-–]\\s*(?:20)?' + end + '\\b');
  if (!seasonPattern.test(heading)) return null;

  const rows = new Map();
  $('table').each((_, table) => {
    const entries = $(table).find('tr').toArray();
    const values = row => $(row).children('td,th').map((_, cell) => $(cell).text().trim()).get();
    const headerIndex = entries.findIndex(row => values(row).some(v => ['name','player','athlete'].includes(clean(v))));
    if (headerIndex < 0) return;
    const headers = values(entries[headerIndex]).map(clean);
    const playerIndex = headers.findIndex(v => ['name','player','athlete'].includes(v));
    const schoolIndex = headers.indexOf('school');
    if (source === 'KHSAA' && schoolIndex < 0) return;

    // Leaderboards with generic Made/Attempted labels are ambiguous.
    // Import explicit totals only, never round per-game averages into totals.
    const columns = headers.map(header => totals[header]);
    if (!columns.some(field => field && field !== 'games')) return;
    for (const row of entries.slice(headerIndex + 1)) {
      const cells = values(row);
      if (source === 'KHSAA' && !['stxavier','saintxavier','stxavierlouisville'].includes(clean(cells[schoolIndex] || ''))) continue;
      const name = nameKey((cells[playerIndex] || '').replace(/^#?\d+\s+/, ''));
      if (!name) continue;
      const stats = rows.get(name) || {};
      for (const [index, field] of columns.entries()) {
        const value = cells[index]?.replace(/,/g, '');
        if (field && /^\d+$/.test(value || '') && Number.isSafeInteger(Number(value))) stats[field] = Number(value);
      }
      rows.set(name, stats);
    }
  });
  return rows;
}

export async function scanSources(season) {
  const match = /^(20\d{2})[–-](\d{2})$/.exec(season);
  if (!match || Number(match[1]) + 1 !== Number('20' + match[2])) throw Error('Enter a season such as 2026–27 before refreshing.');
  const [, start, end] = match;
  const normalizedSeason = start + '–' + end;
  const sources = [
    ['KHSAA', `https://khsaa.org/${start}-20${end}-boys-basketball-stat-leaders/`],
    ['MaxPreps', `https://www.maxpreps.com/ky/louisville/st-xavier-tigers/basketball/${start.slice(2)}-${end}/stats/`],
  ];
  return Promise.all(sources.map(async ([source, url]) => {
    try {
      const response = await fetch(url, {signal: AbortSignal.timeout(9000), redirect: 'error'});
      if (response.status === 404) return {source, message: 'No stats page published for this season.'};
      if (!response.ok) return {source, message: `Source returned HTTP ${response.status}.`};
      const rows = parseTotals(await response.text(), source, normalizedSeason);
      if (!rows) return {source, message: 'Could not verify the season on the source page.'};
      return {source, rows};
    } catch {
      return {source, message: 'Source was unreachable or took too long to respond.'};
    }
  }));
}

export function applySourceStats(data, scans) {
  let updated = 0;
  const reports = [];
  for (const {source, rows, message} of scans) {
    if (!rows) {
      reports.push({source, message});
      continue;
    }
    let matched = 0;
    for (const player of data.players) {
      const stats = rows.get(nameKey(player.name));
      if (!stats || !Object.keys(stats).length) continue;
      matched++;
      for (const [field, value] of Object.entries(stats)) {
        const previous = player.importedStats?.[field];
        const canUpdate = player[field] == null ||
          (previous?.source === source && player[field] === previous.value);
        if (!canUpdate || player[field] === value) continue;
        player[field] = value;
        player.importedStats ??= {};
        player.importedStats[field] = {source, value};
        updated++;
      }
    }
    reports.push({source, message: matched ? `Matched ${matched} roster player(s).` : 'No matching player totals published.'});
  }
  return {updated, reports};
}
