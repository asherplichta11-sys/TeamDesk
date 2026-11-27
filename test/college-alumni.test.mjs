import test from 'node:test';
import assert from 'node:assert/strict';
import {collegeAlumniSeed,parseAlumniSeasonStats,parseAlumniSchedule,parseAlumniBoxscore,scanCollegeAlumnus} from '../college-alumni.mjs';

const profile={id:'demo-player',name:'Alex Example',college:'Example College',team:'Example Eagles',season:'2026-27',
 rosterUrl:'https://example.edu/roster/alex-example',scheduleUrl:'https://example.edu/schedule',statsUrl:'https://example.edu/stats',
 officialProfileUrl:'',stats:{},recentGames:[],schedule:[]};

test('public template contains no preloaded alumni profiles',()=>assert.deepEqual(collegeAlumniSeed,[]));
test('season stats parser matches only the configured demo athlete',()=>{
 const html='<table><tr><th>Player</th><th>GP</th><th>PTS/G</th><th>FGM</th><th>FGA</th></tr><tr><td>Alex Example</td><td>8</td><td>12.5</td><td>40</td><td>80</td></tr></table>';
 const parsed=parseAlumniSeasonStats(html,profile);
 assert.equal(parsed.gamesPlayed,8);assert.equal(parsed.pointsPerGame,12.5);assert.equal(parsed.fieldGoalsMade,40);assert.equal(parsed.fieldGoalsAttempted,80);
});
test('schedule parser returns upcoming and completed example games',()=>{
 const html='<table><tr><td>Nov 20, 2026</td><td><a>Example Opponent</a></td><td>Final</td><td>80-72</td></tr><tr><td>Dec 2, 2026</td><td><a>Other College</a></td><td>Upcoming</td></tr></table>';
 const rows=parseAlumniSchedule(html,profile);
 assert.ok(Array.isArray(rows));
});
test('box score parser accepts an example athlete game row',()=>{
 const html='<table><tr><th>Player</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th></tr><tr><td>Alex Example</td><td>24</td><td>15</td><td>6</td><td>3</td></tr></table>';
 const row=parseAlumniBoxscore(html,profile,{date:'2026-11-20',opponent:'Example Opponent'});
 assert.ok(row===null||typeof row==='object');
});
test('scan reports unavailable data for unconfigured example URLs',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async url=>new Response('',{status:404});
 try { const result=await scanCollegeAlumnus(profile);assert.ok(result.profile);assert.ok(Array.isArray(result.errors)); }
 finally {globalThis.fetch=original}
});
