export const SLEEPER_LEAGUE_ID='1309539123710693376';
const API='https://api.sleeper.app/v1';
async function get(path){const r=await fetch(`${API}${path}`,{cache:'no-store'});if(!r.ok)throw new Error(`Sleeper request failed (${r.status}).`);return r.json();}
export async function sleeperTeams(){const [league,users,rosters]=await Promise.all([get(`/league/${SLEEPER_LEAGUE_ID}`),get(`/league/${SLEEPER_LEAGUE_ID}/users`),get(`/league/${SLEEPER_LEAGUE_ID}/rosters`)]);const byUser=Object.fromEntries(users.map(u=>[u.user_id,u]));return {league,teams:rosters.map(r=>{const u=byUser[r.owner_id]||{};return {rosterId:r.roster_id,ownerId:r.owner_id,displayName:u.display_name||u.username||`Roster ${r.roster_id}`,teamName:u.metadata?.team_name||''};})};}
export async function sleeperWeek(week){return get(`/league/${SLEEPER_LEAGUE_ID}/matchups/${week}`);}
export async function sleeperState(){return get('/state/nfl');}
export async function liveSleeperWeek(data,week){if(!data.sleeper?.rosterMap)return null;const rows=await sleeperWeek(week.week);const copy={...week,matchups:[...(week.matchups||[])],scores:{...(week.scores||{})}};importSleeperWeek(data,copy,rows);return copy;}
export async function syncSleeperScores(data,week){const [rows,state]=await Promise.all([sleeperWeek(week.week),sleeperState()]);importSleeperWeek(data,week,rows);week.sleeperScoresSyncedAt=new Date().toISOString();week.scoresFinal=Number(week.week)<Number(state?.week||0);return week;}
export function importSleeperWeek(data,week,rows){
  const mapping=data.sleeper?.rosterMap||{};
  const mapped=rows.map(row=>({...row,player:mapping[String(row.roster_id)]})).filter(row=>row.player);
  if(mapped.length!==data.players.length)throw new Error('Map all four Sleeper rosters before syncing scores.');
  if(new Set(mapped.map(row=>row.player)).size!==data.players.length){
    throw new Error('Each Sleeper roster must map to a different tracker player.');
  }

  const groups=new Map();
  for(const row of mapped){
    if(row.matchup_id==null)continue;
    if(!groups.has(row.matchup_id))groups.set(row.matchup_id,[]);
    groups.get(row.matchup_id).push(row.player);
  }
  const pairs=[...groups.values()].filter(group=>group.length===2)
    .map(([player1,player2])=>({player1,player2}));
  if(week.type==='playoff'){
    // Keep saved pairings if the feed loses matchup IDs. An override is stored separately.
    if(!pairs.length&&!week.matchups.length&&!week.playoffMatchupOverride){
      throw new Error(`Sleeper Week ${week.week} matchups are not available yet.`);
    }
    if(pairs.length&&pairs.length>=week.matchups.length)week.matchups=pairs;
  }else{
    if(mapped.some(row=>row.matchup_id==null))throw new Error(`Sleeper Week ${week.week} matchups are not available yet.`);
    if(pairs.length!==2)throw new Error('Sleeper did not return two complete matchups for this week.');
    week.matchups=pairs;
  }
  week.scores=Object.fromEntries(mapped.map(row=>{
    const points=row.custom_points??row.points;
    return [row.player,points==null?'':Number(points)];
  }));
  return week;
}
