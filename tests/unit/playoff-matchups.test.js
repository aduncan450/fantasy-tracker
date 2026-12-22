import test from 'node:test';
import assert from 'node:assert/strict';
import {initialLeague,validateLeague} from '../../js/schema.js';
import {playoffMatchupSlots} from '../../js/playoff-matchups.js';
import {importSleeperWeek} from '../../js/sleeper.js';
import {weekResult,duesRows} from '../../js/calculations.js';

test('playoff overrides allow TBD sides and reject duplicate or invalid players',()=>{
  const league=initialLeague(),week=league.weeks[14];
  assert.equal(validateLeague(league),true);
  assert.deepEqual(playoffMatchupSlots(week),[{player1:'',player2:''},{player1:'',player2:''}]);
  week.playoffMatchupOverride=[{player1:'Duncan',player2:''},{player1:'',player2:'Matt'}];
  assert.equal(validateLeague(league),true);
  week.playoffMatchupOverride[1].player1='Duncan';
  assert.throws(()=>validateLeague(league),/only once/);
  week.playoffMatchupOverride[1].player1='Unknown';
  assert.throws(()=>validateLeague(league),/league player/);
  league.weeks[16].playoffMatchupOverride=week.playoffMatchupOverride;
  delete week.playoffMatchupOverride;
  assert.throws(()=>validateLeague(league),/playoff Week 15 or 16/);
});

test('Sleeper imports confirmed playoff pairs and scores while manual slots take precedence',()=>{
  const league=initialLeague(),week=league.weeks[14];
  league.sleeper={rosterMap:{1:'Duncan',2:'Jacob',3:'Matt',4:'Weston'}};
  const rows=[1,1,null,null].map((matchup_id,index)=>({matchup_id,roster_id:index+1,points:[80,100,90,110][index]}));
  importSleeperWeek(league,week,rows);
  assert.deepEqual(playoffMatchupSlots(week),[{player1:'Duncan',player2:'Jacob'},{player1:'',player2:''}]);
  assert.equal(weekResult(week).complete,false);
  week.playoffMatchupOverride=[{player1:'Duncan',player2:'Weston'},{player1:'Matt',player2:'Jacob'}];
  importSleeperWeek(league,week,rows.map(row=>({...row,matchup_id:null})));
  assert.deepEqual(playoffMatchupSlots(week),week.playoffMatchupOverride);
  assert.deepEqual(weekResult(week).matchups.map(result=>result.winner),['Weston','Jacob']);
  assert.deepEqual(weekResult(week).dues.map(d=>[d.player,d.amountCents]),[['Duncan',1000],['Matt',500]]);
  assert.equal(duesRows(league).length,2);
  delete week.playoffMatchupOverride;
  assert.equal(playoffMatchupSlots(week)[0].player2,'Jacob');
});
