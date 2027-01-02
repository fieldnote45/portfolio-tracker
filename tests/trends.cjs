const assert=require('node:assert/strict');
const {launch,make,row,empty}=require('./sync.cjs');
function company(id,sector){
  const v=(reportingPeriod,roe,eps,extra={})=>({
    companyName:id,sector,reportingPeriod,roe,eps,status:'Active research',
    researchDate:'2026-11-09',capturedAt:'2026-11-09T12:00:00Z',whySelected:'Test',
    dataSourceMetadata:{provider:'Example report',dataUpdatedAt:'2026-04-01'},...extra
  });
  return {id,companyName:id,status:'Active research',reviews:[],versions:[
    v('FY2026',4,0),v('FY2023',-6,-2),v('FY2024',7,2),v('FY2024',9,3),
    v('FY2025','',4),v('Q2 FY2026',12,2),v('FY2027',99,99,{assumptionsOnly:true})
  ]};
}
async function account(b,width){
  const a=row();
  a.research_records=[company('Mill','Paper'),company('River','Banking')];
  const x=await make(b,{width,db:{a,b:empty()}});
  const {page,nav,login,logout,get,click,select,state}=x;
  await login();await nav('research');const before=await state();
  await click('.research-item[data-case=Mill]');await click('#tab-financials');
  assert.equal(await page.locator('#trendMetric option').count(),9);
  assert.equal(await get('#page-history h3'),'Research timeline');
  await select('#trendMetric','roe');
  assert.match(await get('#trendBody'),/\+10 percentage points/);
  assert.equal(await page.locator('.trend-plot button').count(),4);
  await page.locator('[data-point="0"]').hover();
  assert.match(await get('#trendReadout'),/FY2023 · -6%.*Example report.*2026-04-01.*Research date 2026-11-09/);
  await click('[data-point="1"]');assert.match(await get('#trendReadout'),/FY2024 · 9%/);
  await click('.trend-table summary');
  assert.equal(await page.locator('.trend-table tbody tr').count(),4);
  assert.match(await get('.trend-table tbody'),/Missing/);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await select('#trendRange','1');assert.ok(await page.isVisible('#trendNew'));
  await select('#trendMetric','eps');assert.match(await get('#trendBody'),/\+₹2 per share/);
  await select('#trendMetric','freeCashFlow');await click('#trendNew');
  assert.equal(await page.inputValue('#rCompany'),'Mill');await click('#cancelResearchBtn');
  await click('.research-item[data-case=River]');await click('#tab-financials');assert.equal(await page.locator('#trendMetric option').count(),4);
  assert.deepEqual(before,await state());
  await logout();await login('b');await nav('research');
  assert.equal(await page.locator('#financialTrends').count(),0);
  assert.deepEqual(x.errors,[]);await x.close();console.log(width,'trends passed');
}
async function demo(b){
  const x=await make(b,{demo:true,width:390});
  await x.nav('research');await x.page.locator('.research-item').filter({hasText:'Reed & Vale'}).click();await x.click('#tab-financials');
  assert.match(await x.get('#trendBody'),/\+6 percentage points/);
  await x.select('#trendMetric','pe');assert.match(await x.get('#trendBody'),/\+3×/);
  await x.page.locator('.research-item').filter({hasText:'Cove & Loom'}).click();await x.click('#tab-financials');
  assert.ok(await x.page.isVisible('#trendNew'));
  assert.deepEqual(x.events,[]);assert.deepEqual(x.reqs,[]);assert.deepEqual(x.errors,[]);
  assert.equal(await x.page.evaluate(()=>localStorage.length),0);
  await x.close();console.log('demo isolated');
}
(async()=>{const b=await launch();try{await demo(b);for(const width of [1280,390,320])await account(b,width)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
