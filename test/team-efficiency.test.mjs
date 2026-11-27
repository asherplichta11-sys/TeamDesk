import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const serverSource=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
const start=source.indexOf('function teamEfficiencyRate(');
const end=source.indexOf('\nfunction teamEfficiencySessions(',start);
const helpers=source.slice(start,end);
const creationStart=source.indexOf('function teamEfficiencySessions(){');
const creationEnd=source.indexOf('\nfunction teamEfficiencyTracker(',creationStart);
const creationHelpers=source.slice(creationStart,creationEnd);
const context={uid:()=> 'efficiency-test',data:{teamEfficiencySessions:[]}};
const {teamEfficiencyRate,teamEfficiencyMetrics,createTeamEfficiencySession}=vm.runInNewContext(`${helpers}\n${creationHelpers};({teamEfficiencyRate,teamEfficiencyMetrics,createTeamEfficiencySession})`,context);
const validateStart=serverSource.indexOf('function validate(data){');
const validateEnd=serverSource.indexOf('\nfunction validateGameDeflections',validateStart);
const validateCode=serverSource.slice(validateStart,validateEnd);
const validate=vm.runInNewContext(`${validateCode};validate`);
const base={site:{title:'Stats'},players:[],games:[],deflections:[],history:[],sources:[]};

 test('OER and DER use the selected teams’ points and possessions',()=>{
  const session={teams:[
    {name:'A',points:80,possessions:50},
    {name:'B',points:75,possessions:60},
    {name:'C',points:35,possessions:20},
  ]};
  assert.equal(teamEfficiencyMetrics(session,0).oer,1.6);
  assert.equal(teamEfficiencyMetrics(session,0).der,1.375);
  assert.equal(teamEfficiencyMetrics(session,0).opponentPoints,110);
  assert.equal(teamEfficiencyMetrics(session,0).opponentPossessions,80);
 });

test('sessions can be created with exactly one, two, or three teams',()=>{
  for(const count of [1,2,3]){
    const session=createTeamEfficiencySession('2026-11-20','Practice',count);
    assert.equal(session.teams.length,count);
    assert.equal(session.teams[0].name,'Team 1');
    validate({...base,teamEfficiencySessions:[session]});
  }
  assert.throws(()=>createTeamEfficiencySession('2026-11-20','Practice',0),/1, 2, or 3/);
  assert.throws(()=>createTeamEfficiencySession('2026-11-20','Practice',4),/1, 2, or 3/);
});

test('DER is unavailable when a session has one team',()=>{
  const metrics=teamEfficiencyMetrics({teams:[{name:'A',points:20,possessions:10}]},0);
  assert.equal(metrics.oer,2);
  assert.equal(metrics.der,null);
  assert.equal(metrics.hasOpponents,false);
});

test('server rejects empty or more-than-three-team efficiency sessions',()=>{
  const session=count=>({id:'session',date:'2026-11-20',teams:Array.from({length:count},(_,index)=>({id:`team-${index+1}`,name:`Team ${index+1}`,points:0,possessions:0}))});
  for(const count of [1,2,3])assert.doesNotThrow(()=>validate({...base,teamEfficiencySessions:[session(count)]}));
  for(const count of [0,4])assert.throws(()=>validate({...base,teamEfficiencySessions:[session(count)]}),/1 to 3 teams/);
});

test('tracker exposes team count selector, score and possession controls without rosters',()=>{
  assert.match(source,/name="teamCount"/);
  assert.match(source,/<option value="1">1 team<\/option><option value="2" selected>2 teams<\/option><option value="3">3 teams<\/option>/);
  assert.match(source,/data-efficiency-points=/);
  assert.match(source,/data-efficiency-possession=/);
  assert.match(source,/Unavailable · add another team/);
  assert.match(source,/No rosters needed/);
  assert.match(source,/class=\"meet-tigers-roster\" role=\"region\"[^>]*tabindex=\"0\"/);
  assert.match(source,/team-efficiency.*editStats/);
});
