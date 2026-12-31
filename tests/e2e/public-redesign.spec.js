import {test,expect} from '@playwright/test';
import {initialLeague} from '../../js/schema.js';
import {SUPABASE_URL} from '../../js/config.js';

const clone=x=>JSON.parse(JSON.stringify(x));
test.beforeEach(async({page})=>{
  await page.route('https://api.sleeper.app/**',route=>route.abort());
  await page.route('https://site.api.espn.com/**',route=>route.abort());
  await page.route('https://a.espncdn.com/**',route=>route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="54" height="54"/>'}));
});
async function mockProduction(page,data){
  await page.route(`${SUPABASE_URL}/rest/v1/leagues**`,async route=>{
    if(route.request().method()==='GET')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{data:clone(data)}])});
    return route.fulfill({status:200,contentType:'application/json',body:'[]'});
  });
}
async function freezeWeek2(page){
  await page.addInitScript(()=>{
    const RealDate=Date,fixed=new RealDate('2026-09-21T12:00:00-05:00');
    class FixedDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed.getTime()]))}static now(){return fixed.getTime()}}
    Date=FixedDate;
  });
}

test('public dashboard keeps the branded layout compact and status-localized',async({page})=>{
  const production=initialLeague();
  await mockProduction(page,production);
  await freezeWeek2(page);
  await page.goto('/');

  await expect(page.locator('.brand-title')).toHaveText(/BUFF HUSKY FANTASY TRACKER/);
  await expect(page.locator('#season-context')).toHaveText(/2026–2027 SEASON \| WEEK 2/);
  await expect(page.locator('[data-summary="week"]')).toContainText('Week');
  await expect(page.locator('[data-summary="pot"]')).toContainText('Pot');
  await expect(page.locator('.matchup-feature .section-status')).toHaveText('UPCOMING');
  await expect(page.locator('.matchup-feature .current-dues')).toHaveCount(0);
  await expect(page.locator('.bets-card .section-status')).toHaveCount(0);
  await expect(page.locator('.brand-art')).toHaveCount(0);
  await expect(page.getByText(/scores refresh from sleeper/i)).toHaveCount(0);

  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('completed current matchup shows compact dues only after final scores',async({page})=>{
  const production=initialLeague();
  const week2=production.weeks.find(w=>w.week===2);
  week2.scores={Duncan:120,Matt:110,Jacob:100,Weston:130};
  await mockProduction(page,production);
  await freezeWeek2(page);
  await page.goto('/');

  const current=page.locator('.matchup-feature');
  await expect(current.locator('.section-status')).toHaveText('FINAL');
  await expect(current.locator('.current-dues .pill')).toHaveCount(2);
});

test('public parlay legs use compact one-line wording without mobile overflow',async({page})=>{
  const production=initialLeague();
  const week2=production.weeks.find(w=>w.week===2);
  week2.bets=[{stakeCents:1000,type:'parlay',description:'$10 parlay',status:'lost',payoutCents:0,legs:[
    {player:'Duncan',pick:'K. Walker III Over 78.5 Rushing Yards',status:'hit'},
    {player:'Jacob',pick:'S. Barkley over 94.5 Rushing Yards',status:'miss'},
    {player:'Matt',pick:'D. Montgomery Over .5 Anytime TD',status:'miss'},
    {player:'Weston',pick:'J. Gibbs Over .5 Anytime TD',status:'hit'}
  ]}];
  await mockProduction(page,production);
  await freezeWeek2(page);
  await page.goto('/');

  const picks=page.locator('.bets-card .parlay-leg > span');
  await expect(picks).toHaveCount(4);
  await expect(picks.nth(0)).toHaveText('K. Walker III over 78.5 rush yds');
  await expect(picks.nth(1)).toHaveText('S. Barkley over 94.5 rush yds');
  await expect(picks.nth(2)).toHaveText('D. Montgomery over 0.5 anytime TD');
  const oneLine=await picks.evaluateAll(nodes=>nodes.every(node=>getComputedStyle(node).whiteSpace==='nowrap'));
  expect(oneLine).toBe(true);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('completed matchup styling keeps winner and loser cues distinct with compact right-aligned dues',async({page})=>{
  const production=initialLeague();
  const week1=production.weeks.find(w=>w.week===1);
  week1.scores={Duncan:120,Matt:110,Jacob:100,Weston:130};
  await mockProduction(page,production);
  await freezeWeek2(page);
  await page.goto('/');

  await expect(page.locator('.results-card .matchup-history-load-more')).toHaveCount(0);
  const result=page.locator('.result-week').filter({hasText:'Week 1'});
  await expect(result.locator('.winner')).toHaveCount(2);
  await expect(result.locator('.winner-trophy')).toHaveCount(2);
  await expect(result.locator('.score-ten')).toHaveCount(1);
  await expect(result.locator('.score-five')).toHaveCount(1);
  await expect(result.locator('.section-status')).toHaveText('FINAL');
  await expect(result.locator('.compact-dues .pill')).toHaveCount(2);
  await expect(result).not.toContainText('lowest score this week');
  await expect(result).not.toContainText('lost the other matchup');
  const alignment=await result.locator('.compact-dues').evaluate(el=>getComputedStyle(el).justifyContent);
  expect(['flex-end','flow-end']).toContain(alignment);
});

test('public $5 card shows split team names with official ESPN team logo assets',async({page})=>{
  const production=initialLeague();
  const week2=production.weeks.find(w=>w.week===2);
  week2.bets=[{stakeCents:500,status:'won',payoutCents:600,description:'Bills to Win vs Lions'}];
  await mockProduction(page,production);
  await freezeWeek2(page);
  await page.goto('/');

  const card=page.locator('.single-bet-card');
  await expect(card.locator('.single-bet-footer > span').first()).toHaveText('Bills vs Lions');
  await expect(card.locator('.single-team-pick .single-team-location')).toHaveText('Buffalo');
  await expect(card.locator('.single-team-pick .single-team-name')).toHaveText('Bills');
  await expect(card.locator('.single-team-opponent .single-team-location')).toHaveText('Detroit');
  await expect(card.locator('.single-team-opponent .single-team-name')).toHaveText('Lions');
  await expect(card.locator('.single-venue')).toBeVisible();
  await expect(card.locator('.bet-title-copy small')).toHaveText('Moneyline');
  const logos=card.locator('.single-team-logo');
  await expect(logos).toHaveCount(2);
  await expect(logos.nth(0)).toHaveAttribute('src','https://a.espncdn.com/i/teamlogos/nfl/500/buf.png');
  await expect(logos.nth(1)).toHaveAttribute('src','https://a.espncdn.com/i/teamlogos/nfl/500/det.png');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

for(const status of ['placed','won','lost','push','void']){
  test(`public team selection stays slate with ${status} text treatment`,async({page})=>{
    const production=initialLeague();
    production.weeks.find(w=>w.week===2).bets=[{stakeCents:500,status,payoutCents:0,description:'Buffalo Bills -3.5 @ Detroit Lions ATS'}];
    await mockProduction(page,production);
    await freezeWeek2(page);
    await page.goto('/');
    const card=page.locator('.single-bet-card');
    await expect(card).toHaveAttribute('data-bet-result',status);
    const pick=card.locator('.single-team-selection');
    await expect(pick).toHaveAttribute('aria-label','Selected team: Buffalo Bills');
    await expect(pick).toHaveCSS('background-color','rgb(37, 50, 67)');
    await expect(pick).toHaveCSS('border-top-color','rgb(83, 98, 120)');
    const color=await card.evaluate((el,status)=>status==='won'?getComputedStyle(document.body).getPropertyValue('--public-green').trim():status==='lost'?'#e59a9f':getComputedStyle(document.documentElement).getPropertyValue('--text').trim(),status);
    const expected=await page.evaluate(color=>{const el=document.createElement('span');el.style.color=color;document.body.append(el);const value=getComputedStyle(el).color;el.remove();return value;},color);
    await expect(pick.locator('.single-team-name')).toHaveCSS('color',expected);
    if(['won','lost'].includes(status))await expect(pick.locator('.single-team-location')).toHaveCSS('color',expected);
    else await expect(pick.locator('.single-team-location')).toHaveCSS('color','rgb(154, 168, 187)');
    await expect(card.locator('.single-team-opponent .single-team-name')).toHaveCSS('color','rgb(154, 168, 187)');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    expect(await pick.locator('.single-team-name').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  });
}

test('public total highlights the total selection without picking a team',async({page})=>{
  const production=initialLeague();
  production.weeks.find(w=>w.week===2).bets=[{stakeCents:500,status:'lost',payoutCents:0,description:'Buffalo Bills @ Detroit Lions over 54.5 total'}];
  await mockProduction(page,production);
  await freezeWeek2(page);
  await page.goto('/');
  const card=page.locator('.single-bet-card');
  await expect(card).toHaveAttribute('data-matchup-layout','1');
  await expect(card.locator('.single-team-pick')).toHaveCount(0);
  await expect(card.locator('.single-total-pick')).toHaveText('TOTAL: Over 54.5');
  await expect(card.locator('.single-total-pick')).toHaveCSS('color','rgb(229, 154, 159)');
  await expect(card.locator('.single-team-name').first()).toHaveCSS('color','rgb(154, 168, 187)');
});

async function freezeFinale(page,date){
  await page.addInitScript(date=>{
    const RealDate=Date,fixed=new RealDate(date);
    class FixedDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed.getTime()]))}static now(){return fixed.getTime()}}
    Date=FixedDate;
  },date);
}
function finaleLeague(settled=false){
  const d=initialLeague();
  for(const w of d.weeks.filter(w=>w.type==='regular'))w.scores={Duncan:110,Jacob:100,Matt:90,Weston:80};
  d.weeks[14].playoffMatchupOverride=[{player1:'Duncan',player2:'Matt'},{player1:'Jacob',player2:'Weston'}];
  d.weeks[14].scores={Duncan:120,Jacob:110,Matt:95,Weston:85};
  d.weeks[15].playoffMatchupOverride=[{player1:'Matt',player2:'Weston'},{player1:'Jacob',player2:'Duncan'}];
  d.weeks[15].scores={Matt:80,Weston:200,Duncan:125,Jacob:130};
  d.weeks[16].bets=[{stakeCents:1000,status:settled?'lost':'placed',legs:d.players.map((player,i)=>({player,pick:'S. Barkley over 1.5 rush yds',status:settled?(i===0?'hit':'miss'):'pending'}))},{stakeCents:500,status:settled?'lost':'placed',description:'Bills to Win vs Lions'}];
  return d;
}
test('Week 17 celebrates champion and fantasy awards without prematurely awarding betting results',async({page})=>{
  await mockProduction(page,finaleLeague());
  await freezeFinale(page,'2026-12-31T12:00:00-06:00');
  await page.goto('/');
  await expect(page.locator('#season-context')).toContainText('WEEK 17');
  await expect(page.locator('.champion-banner h2')).toHaveText('Jacob');
  await expect(page.locator('.champion-banner .eyebrow')).toHaveText('League champion');
  await expect(page.locator('.champion-main')).toHaveCSS('text-align','center');
  await expect(page.locator('.champion-banner .champion-result,.champion-banner .champion-details')).toHaveCount(0);
  await expect(page.locator('.champion-player')).toHaveCount(1);
  await expect(page.locator('.champion-player h2')).toContainText('Jacob');
  const headings=page.locator('.payout-row > span');
  await expect(headings).toHaveText(['Jacob 30%','Duncan, Weston, Matt 20% each','Playoff betting fund 10%']);
  await expect(page.locator('.champion-player-label')).toBeVisible();
  await expect(page.locator('.champion-player h2')).toHaveCSS('justify-content','space-between');
  const championLayout=await page.locator('.champion-player').evaluate(el=>{
    const heading=el.querySelector('h2'),tag=el.querySelector('.champion-player-label');
    const cardRect=el.getBoundingClientRect(),headingRect=heading.getBoundingClientRect(),tagRect=tag.getBoundingClientRect();
    const owesRect=el.querySelector('.owes-line')?.getBoundingClientRect();
    return {tagFits:tagRect.right<=cardRect.right&&tagRect.top>=headingRect.top&&tagRect.bottom<=headingRect.bottom+1,owesClear:!owesRect||owesRect.top>=headingRect.bottom};
  });
  expect(championLayout).toEqual({tagFits:true,owesClear:true});
  await expect(page.locator('[data-award="champion"]')).toHaveCSS('grid-column-start','1');
  await expect(page.locator('[data-award="champion"]')).toHaveCSS('grid-column-end','-1');
  await expect(page.locator('.matchup-feature')).toHaveCount(0);
  await expect(page.locator('.season-awards [data-award]')).toHaveCount(9);
  await expect(page.locator('[data-betting-awards-pending]')).toBeVisible();
  await expect(page.locator('[data-award="sharp"]')).toHaveCount(0);
  const order=await page.locator('#app').evaluate(el=>Array.from(el.children).map(n=>n.className));
  expect(order[1]).toContain('champion-banner');
  expect(order[2]).toContain('bets-card');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});
test('settled season stays as final recap after the calendar moves beyond Week 17',async({page})=>{
  await mockProduction(page,finaleLeague(true));
  await freezeFinale(page,'2027-03-01T12:00:00-06:00');
  await page.goto('/');
  await expect(page.locator('#season-context')).toHaveText('2026–2027 SEASON | FINAL');
  await expect(page.locator('.bets-card .section-status')).toHaveText('FINAL');
  await expect(page.locator('[data-award="sharp"]')).toContainText('Duncan');
  await expect(page.locator('[data-award="liability"] .award-winner')).toHaveCount(3);
  await expect(page.locator('[data-betting-awards-pending]')).toHaveCount(0);
  await expect(page.locator('.season-awards [data-award]')).toHaveCount(12);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test('recent matchups expands all older finalized weeks without including current, future or live scores',async({page})=>{
  const production=initialLeague();
  for(const w of production.weeks.slice(0,7))w.scores={Duncan:120,Matt:110,Jacob:100,Weston:130};
  production.weeks[2].scores={};
  production.weeks[3].sleeperScoresSyncedAt='2026-10-04T22:00:00Z';
  production.weeks[3].scoresFinal=false;
  await mockProduction(page,production);
  await freezeFinale(page,'2026-10-19T12:00:00-05:00');
  await page.goto('/');
  await expect(page.locator('#season-context')).toContainText('WEEK 6');
  const history=page.locator('.results-card');
  const headings=history.locator('.result-week-heading h3');
  await expect(headings).toHaveText(['Week 5','Week 2']);
  const more=history.getByRole('button',{name:'Load more history'});
  await expect(more).toBeVisible();
  await more.click();
  await expect(headings).toHaveText(['Week 5','Week 2','Week 1']);
  await expect(more).toHaveCount(0);
  await expect(history.locator('.result-week .section-status')).toHaveText(['FINAL','FINAL','FINAL']);
  await expect(history.locator('.compact-dues .pill')).toHaveCount(6);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test('season finale expands recent matchups to all sixteen fantasy weeks',async({page})=>{
  await mockProduction(page,finaleLeague(true));
  await freezeFinale(page,'2027-03-01T12:00:00-06:00');
  await page.goto('/');
  await expect(page.locator('#season-context')).toContainText('FINAL');
  const history=page.locator('.results-card');
  const headings=history.locator('.result-week-heading h3');
  await expect(headings).toHaveText(['Week 16','Week 15']);
  await history.getByRole('button',{name:'Load more history'}).click();
  await expect(headings).toHaveText(Array.from({length:16},(_,i)=>'Week '+(16-i)));
  await expect(history.getByRole('button',{name:'Load more history'})).toHaveCount(0);
  await expect(history.locator('.compact-dues .pill')).toHaveCount(32);
});
