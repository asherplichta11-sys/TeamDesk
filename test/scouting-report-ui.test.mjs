import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');

function functionSource(name, nextName) {
  const start = source.indexOf(`function ${name}(`);
  const end = source.indexOf(`function ${nextName}(`, start);
  assert.ok(start >= 0 && end > start, `Find ${name} in the application`);
  return source.slice(start, end);
}

function headingFixture(parts) {
  const nodes = parts.map(textContent => ({textContent}));
  return {
    nodes,
    get textContent() { return nodes.map(node => node.textContent).join(''); },
  };
}

test('heading title casing preserves inline text nodes and basketball abbreviations', () => {
  const header = headingFixture(['st. x basketball and ', 'khsaa stats', ' for the season']);
  const root = {querySelectorAll(selector) {
    assert.equal(selector, 'h1,h2,h3,h4,h5,h6');
    return [header];
  }};
  const context = vm.createContext({
    root,
    NodeFilter: {SHOW_TEXT: 4},
    document: {createTreeWalker(element) {
      let index = 0;
      return {nextNode: () => element.nodes[index++]};
    }},
  });
  vm.runInContext(functionSource('titleCaseHeadings', 'render') + '\ntitleCaseHeadings(root);', context);
  assert.equal(header.textContent, 'St. X Basketball and KHSAA Stats for the Season');
  assert.equal(header.nodes[1].textContent, 'KHSAA Stats');
});

test('heading title casing handles first and last small words and hyphenated terms', () => {
  const header = headingFixture(['the season-high report for']);
  const context = vm.createContext({
    root: {querySelectorAll: () => [header]},
    NodeFilter: {SHOW_TEXT: 4},
    document: {createTreeWalker(element) {
      let index = 0;
      return {nextNode: () => element.nodes[index++]};
    }},
  });
  vm.runInContext(functionSource('titleCaseHeadings', 'render') + '\ntitleCaseHeadings(root);', context);
  assert.equal(header.textContent, 'The Season-High Report For');
});

function teamState() {
  return {
    opponentTeams: [{id: 'opp-old-school', name: 'Old School', notes: 'Old brief', players: [{id: 'p1', name: 'Player One'}], scoutingReports: {
      g1: {metadata: {opponent: 'Old School'}, rows: [{playerId: 'p1', comments: 'Watch the drive'}]},
      manual: {metadata: {opponent: 'Custom tournament heading'}, rows: []},
    }}],
    games: [
      {id: 'g1', opponent: 'Old School', opponentTeamId: 'opp-old-school', date: '2026-12-01'},
      {id: 'g2', opponent: 'OLD SCHOOL', date: '2026-12-02'},
      {id: 'g3', opponent: 'Other School', date: '2026-12-03'},
    ],
  };
}

async function submitTeamEdit(data, fields) {
  const registration = source.split('\n').find(line => line.startsWith("document.getElementById('report-team-edit-form')?.addEventListener"));
  assert.ok(registration, 'Scouting report team edit form is wired');
  let handler;
  const saved = [];
  const messages = [];
  const draft = {metadata: {opponent: 'Old School'}};
  const context = vm.createContext({
    data,
    scoutingReportTeamId: 'opp-old-school',
    scoutingReportDraft: draft,
    structuredClone,
    FormData: class extends Map { constructor() { super(Object.entries(fields)); } },
    document: {getElementById(id) {
      assert.equal(id, 'report-team-edit-form');
      return {addEventListener(event, callback) { assert.equal(event, 'submit'); handler = callback; }};
    }},
    save: async next => { saved.push(structuredClone(next)); return true; },
    toast: message => messages.push(message),
  });
  vm.runInContext(registration, context);
  await handler({preventDefault() {}, currentTarget: {}});
  return {saved, messages, draft};
}

test('scouting report team edits persist the renamed team, linked schedule and report metadata', async () => {
  const original = teamState();
  const {saved, draft} = await submitTeamEdit(original, {name: ' New School ', notes: ' Updated brief '});
  assert.equal(saved.length, 1);
  const next = saved[0];
  assert.equal(next.opponentTeams[0].id, 'opp-old-school');
  assert.equal(next.opponentTeams[0].name, 'New School');
  assert.equal(next.opponentTeams[0].notes, 'Updated brief');
  assert.equal(next.games[0].opponent, 'New School');
  assert.equal(next.games[1].opponent, 'New School');
  assert.equal(next.games[2].opponent, 'Other School');
  assert.equal(next.opponentTeams[0].scoutingReports.g1.metadata.opponent, 'New School');
  assert.equal(next.opponentTeams[0].scoutingReports.manual.metadata.opponent, 'Custom tournament heading');
  assert.equal(next.opponentTeams[0].scoutingReports.g1.rows[0].comments, 'Watch the drive');
  assert.equal(draft.metadata.opponent, 'New School');
  assert.equal(original.opponentTeams[0].name, 'Old School');
});

test('scouting team rename rejects a duplicate name without saving', async () => {
  const data = teamState();
  data.opponentTeams.push({id: 'opp-existing', name: 'Existing Team', players: []});
  const {saved, messages} = await submitTeamEdit(data, {name: ' existing team ', notes: ''});
  assert.equal(saved.length, 0);
  assert.match(messages[0], /already exists/);
});

test('renamed linked opponent keeps its identity when notebooks are rebuilt', () => {
  const data = teamState();
  data.opponentTeams[0].name = 'New School';
  data.games = [{id: 'g1', opponent: 'New School', opponentTeamId: 'opp-old-school'}];
  const context = vm.createContext({data, structuredClone, isTournamentPlaceholder: () => false});
  const slugStart = source.indexOf('const teamSlug=');
  const slugEnd = source.indexOf('\n', slugStart);
  vm.runInContext(source.slice(slugStart, slugEnd) + '\n' + functionSource('opponentTeams', 'opponentTeamForGame') + '\nopponentTeams();', context);
  assert.equal(data.opponentTeams.length, 1);
  assert.equal(data.opponentTeams[0].id, 'opp-old-school');
});

test('page heading casing leaves mixed-case names intact and formats roster acronyms', () => {
  const header = headingFixture(['McDonald · PG · SR']);
  const context = vm.createContext({
    root: {querySelectorAll: () => [header]},
    NodeFilter: {SHOW_TEXT: 4},
    document: {createTreeWalker(element) {
      let index = 0;
      return {nextNode: () => element.nodes[index++]};
    }},
  });
  vm.runInContext(functionSource('titleCaseHeadings', 'render') + '\ntitleCaseHeadings(root);', context);
  assert.equal(header.textContent, 'McDonald · PG · SR');
});
