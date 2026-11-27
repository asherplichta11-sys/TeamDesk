import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const start = source.indexOf('function mergeOfflineGame(');
const end = source.indexOf('\nfunction toast(', start);
assert.ok(start >= 0 && end > start, 'Find offline merge helper');
const mergeSource = source.slice(start, end);
const syncStart = source.indexOf('async function syncOfflineLiveGame()');
const syncEnd = source.indexOf('\nasync function refreshStatsDeskData', syncStart);
assert.ok(syncStart >= 0 && syncEnd > syncStart, 'Find offline game sync function');
const syncSource = source.slice(syncStart, syncEnd);
assert.ok(source.includes("window.addEventListener('online',()=>{updateConnectivityBadge();syncOfflineLiveGame();"),'Reconnect listener always attempts pending live-game sync');


const merge = (remote, pending) => {
  const context = vm.createContext({structuredClone, statKeys: ['games','points','fgm','fga'], remote, pending});
  return vm.runInContext(`${mergeSource}\nmergeOfflineGame(remote,pending)`, context, {timeout: 1000});
};

function baseData() {
  return {
    players: [{id:'p1',name:'Player One',games:0,points:0,fgm:0}],
    deflections: [],
    games: [{id:'g1',points:0,opponentPoints:0,livePlays:[],playerStats:{},opponentPlayerStats:{},liveLineScore:{},liveTeamFouls:{},liveLineup:[]}],
  };
}

test('offline game changes merge into current remote data without replacing unrelated games', () => {
  const base = baseData();
  const local = structuredClone(base);
  const play = {id:'offline-1',team:'stx',playerId:'p1',period:1,scoreDelta:2,delta:{points:2,fgm:1},label:'2PT made'};
  local.players[0].games = 1; local.players[0].points = 2; local.players[0].fgm = 1;
  Object.assign(local.games[0], {points:2,playerStats:{p1:{points:2,fgm:1}},livePlays:[play],liveLineScore:{1:{stx:2,opponent:0}}});
  const remote = baseData();
  remote.players[0].games=1;remote.players[0].points=3;remote.players[0].fgm=1;
  remote.games[0].points=3;remote.games[0].livePlays=[{id:'remote-1',team:'stx',playerId:'p1',scoreDelta:3,delta:{points:3,fgm:1}}];
  remote.games[0].playerStats={p1:{points:3,fgm:1}};remote.games[0].liveLineScore={1:{stx:3,opponent:0}};
  remote.games.push({id:'g2',opponent:'Other School',points:40,livePlays:[]});
  const merged=merge(remote,{base,data:local,gameId:'g1'});
  assert.equal(merged.games[0].points,5);
  assert.deepEqual(merged.games[0].livePlays.map(play=>play.id).sort(),['offline-1','remote-1']);
  assert.equal(merged.games[0].playerStats.p1.points,5);
  assert.equal(merged.players[0].points,5);
  assert.equal(merged.players[0].games,1);
  assert.equal(merged.games[1].points,40);
});

test('offline undo removes the undone event while retaining later remote plays', () => {
  const base=baseData(),first={id:'first',team:'stx',playerId:'p1',period:1,scoreDelta:2,delta:{points:2,fgm:1}};
  base.players[0].games=1;base.players[0].points=2;base.players[0].fgm=1;
  Object.assign(base.games[0],{points:2,playerStats:{p1:{points:2,fgm:1}},livePlays:[first],liveLineScore:{1:{stx:2,opponent:0}}});
  const local=structuredClone(base);local.players[0].games=0;local.players[0].points=0;local.players[0].fgm=0;
  Object.assign(local.games[0],{points:0,playerStats:{},livePlays:[],liveLineScore:{1:{stx:0,opponent:0}}});
  const remote=structuredClone(base),later={id:'later',team:'stx',playerId:'p1',period:1,scoreDelta:3,delta:{points:3,fgm:1}};
  remote.players[0].points=5;remote.players[0].fgm=2;remote.games[0].points=5;remote.games[0].playerStats.p1={points:5,fgm:2};remote.games[0].livePlays.push(later);remote.games[0].liveLineScore[1].stx=5;
  const merged=merge(remote,{base,data:local,gameId:'g1'});
  assert.deepEqual(merged.games[0].livePlays.map(play=>play.id),['later']);
  assert.equal(merged.games[0].points,3);
  assert.equal(merged.games[0].playerStats.p1.points,3);
  assert.equal(merged.players[0].points,3);
});

test('reconnection syncs the first offline entry without closing the live game', async () => {
  const base = baseData();
  const local = structuredClone(base);
  const play = {id:'offline-first',team:'stx',playerId:'p1',period:1,scoreDelta:2,delta:{points:2,fgm:1},label:'2PT made'};
  local.players[0].games=1;local.players[0].points=2;local.players[0].fgm=1;
  Object.assign(local.games[0],{points:2,playerStats:{p1:{points:2,fgm:1}},livePlays:[play],liveLineScore:{1:{stx:2,opponent:0}}});
  const pending={base,data:local,gameId:'g1',savedAt:1};
  let remote=baseData(),removed=false,writes=0,rendered=0;
  const context=vm.createContext({
    structuredClone,
    statKeys:['games','points','fgm','fga'],
    navigator:{onLine:true},
    offlineSyncing:false,
    offlineSyncPending:true,
    offlinePendingKey:'pending-live-game',
    data:structuredClone(local),
    currentLiveGame:()=>({id:'g1'}),
    offlineRead:async key=>key==='pending-live-game'?pending:null,
    offlineRemove:async()=>{removed=true},
    updateConnectivityBadge:()=>{},
    toast:()=>{},
    render:()=>{rendered++},
    api:async(_path,method='GET',body)=>{
      if(method==='PUT'){remote=structuredClone(body);writes++;return {data:remote}}
      return structuredClone(remote);
    },
  });
  await vm.runInContext(`${mergeSource}\n${syncSource}\nsyncOfflineLiveGame()`,context,{timeout:1000});
  assert.equal(writes,1);
  assert.equal(removed,true);
  assert.equal(rendered,1);
  assert.deepEqual(JSON.parse(JSON.stringify(context.data.games[0].livePlays.map(item=>item.id))),['offline-first']);
  assert.equal(context.data.games[0].points,2);
});
