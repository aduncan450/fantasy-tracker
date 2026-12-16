// An absent override follows Sleeper. Blank sides in an override are intentional TBDs.
export function playoffMatchupSlots(week){
  const pairs=week.playoffMatchupOverride??week.matchups;
  return [0,1].map(index=>pairs[index]??{player1:'',player2:''});
}

export function validatePlayoffMatchupOverride(week,players){
  const pairs=week.playoffMatchupOverride;
  if(pairs===undefined)return;
  if(week.type!=='playoff'||![15,16].includes(Number(week.week))||!Array.isArray(pairs)||pairs.length!==2){
    throw new Error('Manual matchup slots require playoff Week 15 or 16.');
  }
  const assigned=new Set();
  for(const pair of pairs){
    for(const player of [pair?.player1,pair?.player2]){
      if(player==='')continue;
      if(!players.includes(player))throw new Error('Choose a league player or TBD for each playoff slot.');
      if(assigned.has(player))throw new Error('Each player can appear only once per playoff week.');
      assigned.add(player);
    }
  }
}
