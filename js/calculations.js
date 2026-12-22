import {playoffMatchupSlots} from './playoff-matchups.js?v=20261216-playoffs1';
export const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format((c||0)/100);
export function weekResult(week){
  const pending={complete:false,dues:[],matchups:[]};
  if(week.type==='betting')return pending;
  const playoff=week.type==='playoff';
  const matchups=playoff?playoffMatchupSlots(week):week.matchups||[];
  const scores=week.scores||{};
  const players=matchups.flatMap(({player1,player2})=>[player1,player2]);
  if(players.length!==4||players.some(player=>!player)||new Set(players).size!==4||
      !players.every(player=>Object.prototype.hasOwnProperty.call(scores,player))){
    return playoff?pending:{...pending,invalid:true,reason:'Week matchups must contain four different scored players.'};
  }
  const values=players.map(player=>scores[player]);
  if(values.some(value=>value===''||value==null||!Number.isFinite(Number(value)))||values.every(value=>Number(value)===0))return pending;
  if(week.sleeperScoresSyncedAt&&week.scoresFinal!==true)return {...pending,live:true,reason:'Sleeper scores are still live.'};
  const ranked=[...players].sort((a,b)=>Number(scores[a])-Number(scores[b]));
  if(Number(scores[ranked[0]])===Number(scores[ranked[1]]))return {...pending,tie:true,reason:'Lowest-score tie requires commissioner resolution.'};
  const low=ranked[0],results=[];
  for(const pair of matchups){
    const {player1,player2}=pair,a=Number(scores[player1]),b=Number(scores[player2]);
    if(a===b)return {...pending,tie:true,reason:'Matchup tie requires commissioner resolution.'};
    results.push({...pair,winner:a>b?player1:player2,loser:a>b?player2:player1});
  }
  const otherLoser=results.find(result=>result.loser!==low)?.loser;
  if(!otherLoser)return {...pending,invalid:true,reason:'Could not derive the $5 weekly charge.'};
  return {complete:true,matchups:results,dues:[
    {player:low,amountCents:1000,reason:'lowest score this week'},
    {player:otherLoser,amountCents:500,reason:'lost the other matchup'}
  ]};
}
export function duesRows(data){const rows=[];for(const w of data.weeks){if(w.type==='betting')continue;const r=weekResult(w);if(!r.complete)continue;for(const d of r.dues){const key=`${d.player}:${d.amountCents}`;rows.push({week:w.week,...d,paid:Boolean(w.payments?.[key])});}}return rows;}
export function parlayStats(data){return data.players.map(player=>{const legs=data.weeks.flatMap(w=>(w.bets||[]).flatMap(b=>(b.legs||[]).filter(l=>l.player===player&&['hit','miss'].includes(l.status))));const hits=legs.filter(l=>l.status==='hit').length,total=legs.length;return {player,hits,total,pct:total?Math.round(hits/total*100):null};});}
export function playerStats(data){const rows=duesRows(data),gambling=Object.fromEntries(parlayStats(data).map(x=>[x.player,x]));return data.players.map(player=>{const mine=rows.filter(x=>x.player===player);const ten=mine.filter(x=>x.amountCents===1000).length,five=mine.filter(x=>x.amountCents===500).length;const chargedCents=mine.reduce((s,x)=>s+x.amountCents,0),paidCents=mine.filter(x=>x.paid).reduce((s,x)=>s+x.amountCents,0);return {player,tenWeeks:ten,fiveWeeks:five,chargedCents,paidCents,owesCents:chargedCents-paidCents,parlay:gambling[player]};});}
export function duesSummary(data){const stats=playerStats(data);const collectedCents=stats.reduce((s,x)=>s+x.paidCents,0),unpaidCents=stats.reduce((s,x)=>s+x.owesCents,0);return {collectedCents,unpaidCents,chargedCents:collectedCents+unpaidCents};}
export function ledger(data){const rows=[];for(const w of data.weeks){const r=weekResult(w);if(r.complete)for(const d of r.dues){const key=`${d.player}:${d.amountCents}`;if(w.payments?.[key])rows.push({week:w.week,kind:'dues-payment',amountCents:d.amountCents,label:`${d.player} paid — ${d.reason}`});}for(const b of w.bets||[]){const label=b.legs?.length?'$10 parlay':b.description;if(label)rows.push({week:w.week,kind:'stake',amountCents:-Math.abs(b.stakeCents||0),label});if(Number(b.payoutCents)>0)rows.push({week:w.week,kind:'payout',amountCents:Number(b.payoutCents),label:`${label} payout`});}}for(const a of data.adjustments||[]){if(a.kind==='season-bet-placer-adjustment')continue;rows.push({week:a.week??null,season:Boolean(a.season),kind:a.kind||'adjustment',amountCents:Number(a.amountCents)||0,label:a.reason||'Adjustment'});}return rows;}
export function pot(data){return Number(data.season.startingPotCents||0)+ledger(data).reduce((s,r)=>s+r.amountCents,0);}
export function currentWeek(data){const fantasy=data.weeks.filter(w=>w.type!=='betting');return fantasy.find(w=>!weekResult(w).complete)?.week||data.weeks.find(w=>w.type==='betting')?.week||data.season.playoffStartWeek;}
