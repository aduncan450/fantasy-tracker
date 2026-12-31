import {weekResult,playerStats,money} from './calculations.js?v=20261222-playoff-dues1';

const ordered=weeks=>[...weeks].sort((a,b)=>Number(a.week)-Number(b.week));
const settledBet=b=>['won','lost','push','void'].includes(b?.status);
const settledLeg=l=>['hit','miss','push'].includes(l?.status);
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
const points=n=>Number(n).toFixed(2);

// The two semifinal winners must meet in the final; neither matchup order nor
// overall weekly high score identifies the championship.
export function championship(data){
  const playoffs=ordered(data.weeks.filter(w=>w.type==='playoff'));
  if(playoffs.length!==2)return null;
  const [semi,final]=playoffs,first=weekResult(semi),last=weekResult(final);
  if(!first.complete||!last.complete)return null;
  const finalists=new Set(first.matchups.map(m=>m.winner));
  const title=last.matchups.find(m=>finalists.has(m.player1)&&finalists.has(m.player2));
  const consolation=last.matchups.find(m=>!finalists.has(m.player1)&&!finalists.has(m.player2));
  if(!title||!consolation)return null;
  const score=Number(final.scores[title.winner]),opponentScore=Number(final.scores[title.loser]);
  return {winner:title.winner,opponent:title.loser,score,opponentScore,margin:round(score-opponentScore),week:final.week,finishingOrder:[title.winner,title.loser,consolation.winner,consolation.loser]};
}

// A placed/auto-result wager, a missing final-week entry, or an unresolved
// recorded parlay leg cannot turn the season into a final betting recap.
export function bettingSeasonComplete(data){
  const final=data.weeks.find(w=>w.type==='betting');
  if(!final)return false;
  const parlay=(final.bets||[]).find(b=>Number(b.stakeCents)===1000);
  const single=(final.bets||[]).find(b=>Number(b.stakeCents)===500);
  if(!settledBet(parlay)||!settledBet(single)||!data.players.every(p=>parlay.legs?.some(l=>l.player===p&&settledLeg(l))))return false;
  return data.weeks.every(w=>(w.bets||[]).every(b=>settledBet(b)&&(Number(b.stakeCents)!==1000||data.players.every(p=>b.legs?.some(l=>l.player===p&&settledLeg(l))))));
}

function award(id,title,emoji,rows,{min=false,format=String,eligible=()=>true}={}){
  const candidates=rows.filter(r=>Number.isFinite(r.value)&&eligible(r));
  if(!candidates.length)return null;
  const best=(min?Math.min:Math.max)(...candidates.map(r=>r.value));
  const winners=candidates.filter(r=>r.value===best);
  return {id,title,emoji,winners:winners.map(r=>({player:r.player,stat:format(r)}))};
}
const streak=(statuses,target)=>{let best=0,run=0;for(const s of statuses){run=s===target?run+1:0;best=Math.max(best,run);}return best;};
const plural=(n,word)=>n+' '+word+(n===1?'':word.endsWith('ss')?'es':'s');

export function seasonFinale(data){
  const fantasy=ordered(data.weeks.filter(w=>w.type!=='betting')).map(w=>({w,result:weekResult(w)}));
  const complete=fantasy.length>0&&fantasy.every(x=>x.result.complete);
  const regular=fantasy.filter(x=>x.w.type==='regular');
  const regularComplete=regular.length>0&&regular.every(x=>x.result.complete);
  const champion=championship(data);
  const bettingComplete=bettingSeasonComplete(data);
  const rows=data.players.map(player=>{
    const scores=fantasy.filter(x=>x.result.complete).map(x=>({week:x.w.week,score:Number(x.w.scores[player])}));
    const regScores=regular.filter(x=>x.result.complete).map(x=>Number(x.w.scores[player]));
    const avg=regScores.length?regScores.reduce((a,b)=>a+b,0)/regScores.length:NaN;
    const mean=scores.length?scores.reduce((a,b)=>a+b.score,0)/scores.length:NaN;
    const deviation=scores.length?Math.sqrt(scores.reduce((a,b)=>a+(b.score-mean)**2,0)/scores.length):NaN;
    const wins=regular.filter(x=>x.result.matchups.some(m=>m.winner===player)).length;
    const peak=scores.length?Math.max(...scores.map(x=>x.score)):NaN;
    const matchStreak=streak(fantasy.map(x=>x.result.matchups.some(m=>m.winner===player)?'win':'other'),'win');
    return {player,wins,avg:round(avg),deviation:round(deviation),peak,peakWeeks:scores.filter(x=>x.score===peak).map(x=>x.week),matchStreak};
  });
  const dues=playerStats(data);
  const values=(list,key)=>list.map(r=>({...r,value:r[key]}));
  const awards=[];
  if(champion)awards.push({id:'champion',title:'League Champion',emoji:'🏆',winners:[{player:champion.winner,stat:points(champion.score)+'–'+points(champion.opponentScore)}]});
  if(regularComplete)awards.push(
    award('record','Regular Season King','👑',values(rows,'wins'),{format:r=>r.wins+'–'+(regular.length-r.wins)+' record'}),
    award('offense','Offensive Juggernaut','🔥',values(rows,'avg'),{format:r=>points(r.value)+' avg pts'})
  );
  if(complete)awards.push(
    award('ceiling','Ceiling Breaker','💥',values(rows,'peak'),{format:r=>points(r.value)+' pts · W'+r.peakWeeks.join(', W')}),
    award('consistent','Mr. Consistent','📈',values(rows,'deviation'),{min:true,format:r=>points(r.value)+' pt std. dev.'}),
    award('heater','Heater','⚡',values(rows,'matchStreak'),{format:r=>plural(r.value,'straight win')}),
    award('pot-mvp','Pot MVP','💰',values(dues,'chargedCents'),{format:r=>money(r.value)+' in penalties'}),
    award('ten-dollar','Ten Dollar Merchant','💸',values(dues,'tenWeeks'),{format:r=>plural(r.value,'$10 week')}),
    award('teflon','Teflon Award','🛡️',values(dues,'chargedCents'),{min:true,format:r=>money(r.value)+' in penalties'})
  );
  const bettingAwards=[];
  if(bettingComplete){
    const bets=data.players.map(player=>{
      const legs=ordered(data.weeks).flatMap(w=>(w.bets||[]).flatMap(b=>(b.legs||[]).filter(l=>l.player===player).map(l=>l.status)));
      const hits=legs.filter(s=>s==='hit').length,misses=legs.filter(s=>s==='miss').length,decided=hits+misses;
      return {player,hits,misses,decided,rate:decided?hits/decided:NaN,cold:streak(legs,'miss')};
    });
    bettingAwards.push(
      award('sharp','The Sharpshooter','🎯',values(bets,'rate'),{format:r=>points(r.value*100)+'% · '+r.hits+'–'+r.misses}),
      award('liability','The Liability','🧱',values(bets,'misses'),{format:r=>plural(r.value,'miss'),eligible:r=>r.decided>0}),
      award('cold','Ice Cold','🥶',values(bets,'cold'),{format:r=>plural(r.value,'straight miss'),eligible:r=>r.decided>0})
    );
  }
  return {champion,fantasyComplete:complete,bettingComplete,final:complete&&Boolean(champion)&&bettingComplete,fantasyAwards:awards.filter(Boolean),bettingAwards:bettingAwards.filter(Boolean)};
}
