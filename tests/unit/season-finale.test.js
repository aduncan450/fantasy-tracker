import test from 'node:test';
import assert from 'node:assert/strict';
import {initialLeague} from '../../js/schema.js';
import {championship,seasonFinale,bettingSeasonComplete} from '../../js/season-finale.js';

function league(){
  const d=initialLeague();
  for(const w of d.weeks.filter(w=>w.type==='regular'))w.scores={Duncan:110,Jacob:100,Matt:90,Weston:80};
  const [semi,final]=d.weeks.slice(14,16);
  semi.playoffMatchupOverride=[{player1:'Duncan',player2:'Matt'},{player1:'Jacob',player2:'Weston'}];
  semi.scores={Duncan:120,Jacob:110,Matt:95,Weston:85};
  // The consolation matchup is listed first and has the overall high score.
  final.playoffMatchupOverride=[{player1:'Matt',player2:'Weston'},{player1:'Jacob',player2:'Duncan'}];
  final.scores={Matt:200,Weston:80,Duncan:125,Jacob:130};
  return d;
}
const betWeek=(d,week,statuses,overall='lost',single='lost')=>{
  d.weeks[week-1].bets=[
    {stakeCents:1000,status:overall,legs:d.players.map((player,i)=>({player,pick:'S. Barkley over 1.5 rush yds',status:statuses[i]}))},
    {stakeCents:500,status:single,description:'Bills to Win vs Lions'}
  ];
};
const find=(awards,id)=>awards.find(a=>a.id===id);

test('champion follows semifinal winners, not the first final matchup or overall high scorer',()=>{
  const d=league();
  assert.deepEqual(championship(d),{winner:'Jacob',opponent:'Duncan',score:130,opponentScore:125,margin:5,week:16,finishingOrder:['Jacob','Duncan','Matt','Weston']});
  d.weeks[15].scores={Matt:80,Weston:200,Duncan:125,Jacob:130};
  assert.deepEqual(championship(d).finishingOrder,['Jacob','Duncan','Weston','Matt']);
  d.weeks[15].sleeperScoresSyncedAt='2026-12-28T00:00:00Z';
  d.weeks[15].scoresFinal=false;
  assert.equal(championship(d),null);
  d.weeks[15].scoresFinal=true;
  d.weeks[15].playoffMatchupOverride=d.weeks[14].playoffMatchupOverride;
  assert.equal(championship(d),null);
});

test('fantasy awards use finalized fantasy scores, regular record/average, playoff dues and shared ties',()=>{
  const d=league(),f=seasonFinale(d);
  assert.equal(f.final,false);
  assert.equal(f.fantasyAwards.length,9);
  assert.deepEqual(find(f.fantasyAwards,'champion').winners.map(w=>w.player),['Jacob']);
  assert.deepEqual(find(f.fantasyAwards,'record').winners,[{player:'Duncan',stat:'14–0 record'}]);
  assert.deepEqual(find(f.fantasyAwards,'offense').winners,[{player:'Duncan',stat:'110.00 avg pts'}]);
  assert.deepEqual(find(f.fantasyAwards,'ceiling').winners,[{player:'Matt',stat:'200.00 pts · W16'}]);
  assert.deepEqual(find(f.fantasyAwards,'heater').winners,[{player:'Duncan',stat:'15 straight wins'}]);
  assert.deepEqual(find(f.fantasyAwards,'pot-mvp').winners,[{player:'Weston',stat:'$160.00 in penalties'}]);
  assert.deepEqual(find(f.fantasyAwards,'ten-dollar').winners,[{player:'Weston',stat:'16 $10 weeks'}]);
  assert.deepEqual(find(f.fantasyAwards,'teflon').winners,[{player:'Duncan',stat:'$5.00 in penalties'}]);
  // Unfinalized historical scores suppress the corresponding full-season awards.
  d.weeks[0].scores={};
  assert.equal(seasonFinale(d).fantasyAwards.length,1);
});

test('betting awards wait for both last-week bets, every leg and earlier recorded bets',()=>{
  const d=league();
  betWeek(d,16,['hit','miss','hit','miss']);
  betWeek(d,17,['hit','miss','push','pending'],'lost','placed');
  assert.equal(bettingSeasonComplete(d),false);
  d.weeks[16].bets[1].status='lost';
  assert.equal(bettingSeasonComplete(d),false);
  d.weeks[16].bets[0].legs[3].status='miss';
  d.weeks[15].bets[0].status='placed';
  assert.equal(bettingSeasonComplete(d),false);
  d.weeks[15].bets[0].status='lost';
  assert.equal(bettingSeasonComplete(d),true);
  const f=seasonFinale(d);
  assert.equal(f.final,true);
  assert.equal(f.bettingAwards.length,3);
  assert.deepEqual(find(f.bettingAwards,'sharp').winners,[{player:'Duncan',stat:'100.00% · 2–0'},{player:'Matt',stat:'100.00% · 1–0'}]);
  assert.deepEqual(find(f.bettingAwards,'cold').winners,[{player:'Jacob',stat:'2 straight misses'},{player:'Weston',stat:'2 straight misses'}]);
  assert.deepEqual(find(f.bettingAwards,'liability').winners,[{player:'Jacob',stat:'2 misses'},{player:'Weston',stat:'2 misses'}]);
  d.weeks[16].bets.pop();
  assert.equal(seasonFinale(d).bettingComplete,false);
});

test('pushes break a miss streak and are excluded from hit rate',()=>{
  const d=league();
  betWeek(d,14,['miss','hit','push','hit']);
  betWeek(d,15,['push','hit','push','miss']);
  betWeek(d,16,['miss','hit','push','hit']);
  betWeek(d,17,['miss','hit','push','miss']);
  const f=seasonFinale(d);
  assert.deepEqual(find(f.bettingAwards,'cold').winners,[{player:'Duncan',stat:'2 straight misses'}]);
  assert.deepEqual(find(f.bettingAwards,'sharp').winners,[{player:'Jacob',stat:'100.00% · 4–0'}]);
});
