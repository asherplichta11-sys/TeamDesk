import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const server = await readFile(new URL('../server.mjs', import.meta.url), 'utf8');
const state = () => ({
  opponentTeams: [],
  deletedScoutingTeamIds: ['opp-deleted'],
  games: [
    {id: 'g1', opponentTeamId: 'opp-deleted', opponent: 'Deleted', points: 55},
    {id: 'g2', opponent: 'New School'},
  ],
});

test('a deleted notebook stays deleted when scheduled teams are reconstructed', () => {
  const start = server.indexOf('function ensureOpponentTeams(');
  const end = server.indexOf('let refreshRunning', start);
  const content = state();
  const result = vm.runInNewContext(server.slice(start, end) + '\nensureOpponentTeams(content)', {content, structuredClone});
  assert.deepEqual(result.opponentTeams.map(team => team.name), ['New School']);
  assert.equal(result.games[0].points, 55);
  assert.equal(result.games[0].opponentTeamId, 'opp-deleted');
});

test('browser reconstruction also respects deleted notebooks', () => {
  const start = app.indexOf('function opponentTeams(');
  const end = app.indexOf('function practiceHomeTeam(', start);
  const data = state();
  const result = vm.runInNewContext(app.slice(start, end) + '\nopponentTeams()', {
    data, structuredClone, isTournamentPlaceholder: () => false,
    teamSlug: name => name.toLowerCase().replace(/ /g, '-'),
  });
  assert.deepEqual(result.map(team => team.name), ['New School']);
});

test('delete confirms, calls the server, reloads content, and clears the report draft', async () => {
  const start = app.indexOf("document.querySelectorAll('[data-delete-scouting-notebook]')");
  const end = app.indexOf("document.getElementById('scouting-team-select')", start);
  const button = {dataset: {deleteScoutingNotebook: 'opp-deleted'}, disabled: false};
  const calls = [];
  let handler;
  const context = vm.createContext({
    document: {querySelectorAll: () => [Object.assign(button, {addEventListener: (_, callback) => { handler = callback; }})]},
    data: {opponentTeams: [{id: 'opp-deleted', name: 'Deleted'}]},
    confirm: message => message.includes('permanently removes'),
    api: async (...args) => { calls.push(args); return {opponentTeams: []}; },
    scoutingTeamId: 'opp-deleted', scoutingReportTeamId: 'opp-deleted',
    scoutingReportDraft: {rows: []}, reportGameId: 'g1', adminTab: 'report',
    selectedOpponentRosterIds: new Set(['p1']), opponentRosterMultiSelect: true,
    render() {}, toast() {},
  });
  vm.runInContext(app.slice(start, end), context);
  await handler();
  assert.equal(calls[0][0], '/api/scouting-notebook');
  assert.equal(calls[0][1], 'DELETE');
  assert.equal(calls[0][2].id, 'opp-deleted');
  assert.equal(calls[1][0], '/api/data');
  assert.equal(context.scoutingReportDraft, null);
  assert.equal(context.adminTab, 'opponent');
  assert.equal(context.selectedOpponentRosterIds.size, 0);
});

test('delete endpoint enforces coach access and persists removal without deleting games', async () => {
  const start = server.indexOf("if(url.pathname==='/api/scouting-notebook'");
  const end = server.indexOf("if(url.pathname==='/api/opponent-roster/refresh'", start);
  const route = server.slice(start, end);
  const content = state();
  content.opponentTeams = [{id: 'opp-deleted', name: 'Deleted', notes: 'Private brief', scoutingReports: {g1: {rows: []}}}];
  let saved, response, user = null;
  const context = vm.createContext({
    req: {method: 'DELETE'}, res: {}, url: {pathname: '/api/scouting-notebook'},
    sessionUser: async () => user, body: async () => ({id: 'opp-deleted'}),
    readContent: async () => structuredClone(content),
    saveContent: async value => { saved = value; },
    json: (_, status, payload) => { response = {status, payload}; },
  });
  const run = () => vm.runInContext('(async () => {' + route + '})()', context);
  await run();
  assert.equal(response.status, 403);
  assert.equal(saved, undefined);
  user = {isCoach: true};
  await run();
  assert.equal(response.status, 200);
  assert.equal(saved.opponentTeams.length, 0);
  assert.ok(saved.deletedScoutingTeamIds.includes('opp-deleted'));
  assert.deepEqual(saved.games, content.games);
});
