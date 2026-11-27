import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const css=await readFile(new URL('../public/style.css',import.meta.url),'utf8');
const chunk=(name,next)=>source.slice(source.indexOf('function '+name+'('),source.indexOf('function '+next+'('));

test('each score owns its fouls, turnovers and possession indicator without an overlay',()=>{
  const game={
    points:24,opponentPoints:18,livePossession:'opponent',
    liveTeamFouls:{1:{stx:7,opponent:8},2:{stx:2,opponent:3}},
    playerStats:{p1:{turnovers:2},p2:{turnovers:1}},
    opponentPlayerStats:{p3:{turnovers:4}},
    livePlays:[{team:'opponent',delta:{turnovers:1}},{team:'opponent',playerId:'p3',delta:{turnovers:1}}],
  };
  const context=vm.createContext({game,n:String,esc:String,liveTeamName:(_,side)=>side==='stx'?'St. X':'Visitors'});
  const [home,away]=vm.runInContext(chunk('liveScoreboardTeam','toggleLiveClock')+"\n[liveScoreboardTeam(game,'stx',2),liveScoreboardTeam(game,'opponent',2)]",context);
  assert.match(home,/Fouls <b>2<\/b>/);
  assert.match(home,/Turnovers <b>3<\/b>/);
  assert.match(away,/Fouls <b>3<\/b>/);
  assert.match(away,/Turnovers <b>5<\/b>/);
  assert.match(home,/aria-pressed="false"/);
  assert.match(away,/has-possession/);
  assert.match(away,/aria-pressed="true"/);
  assert.match(away,/aria-label="Set possession arrow to Visitors"/);
  assert.doesNotMatch(source,/class="live-game-status"/);
  assert.doesNotMatch(css,/\.live-game-status/);
});

test('clock responds before network saves and serializes rapid start/pause taps',async()=>{
  let now=100000,releaseFirst;
  const renders=[],syncs=[],saved=[];
  const context=vm.createContext({
    data:{games:[{id:'g1',liveClockSeconds:480,liveClockStartedAt:null}]},liveGameId:'g1',
    liveClockPending:new Map(),livePossessionPending:new Map(),liveSaveQueue:Promise.resolve(),structuredClone,
    document:{getElementById:()=>null,querySelectorAll:()=>[]},
    Date:{now:()=>now},
    liveRemaining:game=>game.liveClockStartedAt?game.liveClockSeconds-Math.floor((now-game.liveClockStartedAt)/1000):game.liveClockSeconds,
    render:()=>{renders.push(true)},ensureLiveClockTicker(){},
    syncLiveGameControls:()=>{syncs.push(true)},
  });
  context.save=async next=>{
    saved.push(next);
    if(saved.length===1)await new Promise(resolve=>{releaseFirst=resolve});
    context.data=next;return true;
  };
  vm.runInContext(chunk('currentLiveGame','livePeriodSeconds')+chunk('toggleLiveClock','ensureLiveClockTicker'),context);
  const first=vm.runInContext('toggleLiveClock()',context);
  assert.equal(renders.length,0,'clock changes in place without rerendering the desk');
  assert.equal(syncs.length,1,'clock controls update immediately on tap');
  assert.equal(vm.runInContext('currentLiveGame().liveClockStartedAt',context),100000);
  await Promise.resolve();await Promise.resolve();
  now+=2000;
  const second=vm.runInContext('toggleLiveClock()',context);
  assert.equal(vm.runInContext('currentLiveGame().liveClockStartedAt',context),null);
  assert.equal(vm.runInContext('currentLiveGame().liveClockSeconds',context),478);
  releaseFirst();
  await first;await second;
  assert.equal(saved.length,2);
  assert.equal(context.data.games[0].liveClockSeconds,478);
  assert.equal(context.data.games[0].liveClockStartedAt,null);
  assert.equal(context.liveClockPending.size,0);
});
