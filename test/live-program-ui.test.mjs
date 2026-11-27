import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const start=source.indexOf('function liveStatProgram()');
const end=source.indexOf('\nfunction liveEditPlayForm(',start);
const program=source.slice(start,end);
const styles=await readFile(new URL('../public/style.css',import.meta.url),'utf8');

test('live desk gives both teams matching lineup-first play controls without a shot chart',()=>{
  assert.match(program,/live-team-rosters/);
  assert.match(program,/liveTeamEntryPanel\(game,'stx',roster\)/);
  assert.match(program,/liveTeamEntryPanel\(game,'opponent',opponentRoster\)/);
  const a=source.indexOf('function liveTeamEntryPanel('),b=source.indexOf('\nfunction liveStatProgram(',a);
  const helper=source.slice(a,b);
  assert.match(helper,/live-inline-actions/);
  assert.match(helper,/liveActionButtons\(opponent\)/);
  assert.match(helper,/Tap name to deselect/);
  assert.match(source,/function submitLiveAction\(actionKey,location=null\).*liveTeamSelection=actionSide;render\(\)/);
  assert.doesNotMatch(program,/Shot chart|live-court-panel/);
  assert.ok(program.indexOf('live-boxscores-bottom')>program.indexOf('live-play-list'),'Box scores render after play-by-play');
});

test('play-by-play rows expose edit and delete controls and edit form has player, play, period, and clock fields',()=>{
  assert.match(program,/data-live-edit-play=/);
  assert.match(program,/data-live-delete-play=/);
  const a=source.indexOf('function liveEditPlayForm('),b=source.indexOf('\nfunction livePlayerEditorDialog(',a);
  const helper=source.slice(a,b);
  for(const name of ['playerId','actionKey','period','clock'])assert.ok(helper.includes(`name="${name}"`),`Edit form contains ${name}`);
  assert.match(source,/live-undo\(play\.id\)|commitUndoLivePlay\(play\.id,liveGameId\)/);
});

test('All players only adds to either lineup and on-court names select plays',()=>{
  const a=source.indexOf('function liveTeamEntryPanel('),b=source.indexOf('\nfunction liveStatProgram(',a);
  const helper=source.slice(a,b);
  assert.match(helper,/data-add-live-lineup=/);
  assert.match(helper,/already-on-court/);
  assert.match(helper,/data-live-player=/);
  assert.doesNotMatch(helper,/data-live-edit-player=/);
  assert.match(source,/function changeLiveLineup\(side,playerId/);
  assert.match(source,/opponentLiveLineup/);
});

test('play editing restricts replacement actions to the original team',()=>{
  const a=source.indexOf('function liveEditPlayForm('),b=source.indexOf('\nfunction livePlayerEditorDialog(',a);
  const helper=source.slice(a,b);
  const context=vm.createContext({
    liveActions:{twoMade:{label:'2PT made'},opponentTwo:{label:'Opponent 2PT made'}},
    liveRosterForGame:()=>[],
    livePeriodName:period=>`Q${period}`,
    esc:value=>String(value??''),
    rosterJerseyDisplay:value=>value==null||String(value).trim()===''||String(value).trim()==='-'?'00':String(value),
  });
  const stx=vm.runInContext(`${helper}\nliveEditPlayForm({livePeriod:1},{id:'a',team:'stx',actionKey:'twoMade',period:1,playerId:'stx1',clock:'4:10'})`,context);
  const opp=vm.runInContext(`${helper}\nliveEditPlayForm({livePeriod:1},{id:'b',team:'opponent',actionKey:'opponentTwo',period:1,playerId:'opp1',clock:'3:20'})`,context);
  assert.match(stx,/2PT made/);assert.doesNotMatch(stx,/Opponent 2PT made/);
  assert.match(opp,/Opponent 2PT made/);assert.doesNotMatch(opp,/>2PT made</);
});

test('play search matches player names, stat types, and clock plus period timestamps',()=>{
  const a=source.indexOf('function livePlaySearchMatches('),b=source.indexOf('\nfunction liveFilteredPlays(',a),helper=source.slice(a,b);
  const game={roster:[{id:'p1',name:'Alex Example',number:3}],opponentRoster:[]};
  const play={team:'stx',playerId:'p1',playerName:'Alex Example',playerNumber:3,label:'Personal foul',period:1,clock:'1:30'};
  const context=vm.createContext({liveRosterForGame:(value,side)=>side==='opponent'?value.opponentRoster:value.roster,liveTeamName:(_game,side)=>side==='opponent'?'Opponent':'St. X',livePeriodName:period=>'Q'+period,liveActions:{},game,play});
  for(const term of ['Alex Example','personal foul','1:30 Q1'])assert.equal(vm.runInContext(helper+'\nlivePlaySearchMatches(play,game,'+JSON.stringify(term)+')',context),true,term);
  assert.equal(vm.runInContext(helper+'\nlivePlaySearchMatches(play,game,"steal")',context),false);
});

test('live stat entry only accepts players in that team on-court lineup',()=>{
  const a=source.indexOf('function livePlayerEligibleForStat('),b=source.indexOf('\nfunction livePlaySearchMatches(',a),helper=source.slice(a,b);
  const game={liveLineup:['p1'],opponentLiveLineup:['o1'],roster:[{id:'p1'},{id:'p2'}],opponentRoster:[{id:'o1'}]};
  const context=vm.createContext({liveRosterForGame:(value,side)=>side==='opponent'?value.opponentRoster:value.roster,game});
  assert.equal(vm.runInContext(helper+'\nlivePlayerEligibleForStat(game,"stx","p1")',context),true);
  assert.equal(vm.runInContext(helper+'\nlivePlayerEligibleForStat(game,"stx","p2")',context),false);
  assert.equal(vm.runInContext(helper+'\nlivePlayerEligibleForStat(game,"opponent","o1")',context),true);
  assert.equal(vm.runInContext(helper+'\nlivePlayerEligibleForStat(game,"opponent","p1")',context),false);
});

test('play list searches long games in memory but renders only the first 100 matches',()=>{
  assert.match(program,/live-play-search-input/);
  assert.match(program,/placeholder="Player, stat, or 1:30 Q1"/);
  const a=source.indexOf('function livePlayListHtml('),b=source.indexOf('\nfunction updateLivePlayList(',a),helper=source.slice(a,b);
  const context=vm.createContext({liveRosterForGame:()=>[],liveTeamName:()=> 'St. X',livePeriodName:period=>'Q'+period,liveActions:{},esc:value=>String(value??''),rosterJerseyDisplay:value=>String(value??'00'),livePlayVisibleCount:100,livePlaySearch:''});
  const plays=Array.from({length:305},(_,index)=>({id:String(index),team:'stx',playerName:'Player',playerNumber:1,clock:'1:00',period:1,label:'Rebound'}));
  const markup=vm.runInContext(helper+'\nlivePlayListHtml({},plays)',Object.assign(context,{livePlayVisibleCount:100,livePlaySearch:'',plays}));
  assert.equal((markup.match(/class="live-play-row"/g)||[]).length,100);
  assert.match(markup,/Show 100 older plays/);
});

test('Play-by-Play and box score headings use sticky styling',()=>{
  assert.equal((program.match(/live-sticky-heading/g)||[]).length,3);
  assert.match(styles,/\.live-sticky-heading\s*\{[^}]*position:sticky/s);
});

test('deleting a play still requires confirmation',()=>{
  assert.ok(source.includes('!confirm(')&&source.includes('from the play-by-play? Its player stats and score will be corrected.'));
});

test('opponent play buttons mirror St. X controls in order, labels, shortcuts, and badges',()=>{
  const a=source.indexOf('function liveActionButtons('),b=source.indexOf('\nfunction toggleLiveClock(',a),helper=source.slice(a,b);
  const keys=['twoMade','twoMiss','threeMade','threeMiss','ftMade','ftMiss','offRebound','defRebound','assist','steal','turnover','block','foul','tp'];
  const mapped=['opponentTwo','opponentMissTwo','opponentThree','opponentMissThree','opponentOne','opponentMissFt','opponentOffRebound','opponentDefRebound','opponentAssist','opponentSteal','opponentTurnover','opponentBlock','opponentFoul','opponentTp'];
  const labels=['2PT made','2PT missed','3PT made','3PT missed','Free throw made','Free throw missed','Offensive rebound','Defensive rebound','Assist','Steal','Turnover','Block','Personal foul','TP'];
  const actions={};for(let i=0;i<keys.length;i++)actions[keys[i]]={label:labels[i]};for(let i=0;i<mapped.length;i++)actions[mapped[i]]={label:'Opponent '+labels[i],team:'opponent'};
  const context=vm.createContext({liveActions:actions,getLiveBinding:key=>key,esc:value=>String(value??'')});
  const result=vm.runInContext(helper+'\n[liveActionButtons(false),liveActionButtons(true)]',context);
  const buttons=html=>[...html.matchAll(/data-live-action="([^"]+)" aria-label="([^"]+)"><span>([^<]+)<\/span><b>([^<]+)<\/b><kbd>([^<]+)<\/kbd>/g)].map(match=>match.slice(1));
  const home=buttons(result[0]),opponent=buttons(result[1]);
  assert.equal(home.length,14);assert.equal(opponent.length,14);
  assert.deepEqual(opponent.map(row=>row[0]),mapped);
  for(let i=0;i<14;i++)assert.deepEqual(opponent[i].slice(1),home[i].slice(1),`opponent control ${i} mirrors the home control`);
});
