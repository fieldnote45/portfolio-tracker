// All requests use the same isolated browser and database fixtures as the sync tests.
const assert=require('node:assert/strict');
const {launch,make,row,stock,cash,empty}=require('./sync.cjs');
const holding=(id,symbol,type='Stock')=>({...stock(),id,symbol,type,name:'North Mill'});
function company(id,exchange,status){
  const v={companyName:'North Mill',exchange,ticker:'MILL',status,whySelected:'Test sales',researchDate:'2025-01-01',reviewInterval:30};
  return {id,status,companyName:v.companyName,nextReviewAt:'2025-01-31',
    versions:[{...v,capturedAt:'2025-01-01'},{...v,capturedAt:'2025-01-02'}],reviews:[]};
}
async function check(browser,width){
  const a=row([holding('n','mill.ns'),holding('b','MILL.BO'),holding('d','FRESH.BO'),holding('e',''),
    cash(),holding('fund','MILL.NS','ETF'),holding('coin','COIN','Crypto')]);
  a.research_records=[company('nse','NSE','Active research'),company('bse','BSE','Closed'),company('unowned','Other','Active research')];
  const x=await make(browser,{width,db:{a,b:empty()}});
  const {page,click,fill,get,state,nav,submit}=x;
  const jump=i=>page.locator('.stock-research').nth(i).click();
  const badge=()=>get('#researchDetail .ownership');
  const count=async(saved,need,late)=>{
    assert.equal(await get('#coverageSummary'),saved);
    assert.equal(await get('#coverageNeeded'),need+(need===1?' needs research':' need research'));
    assert.equal(await get('#coverageLate'),late+' overdue');
  };
  await x.login();await nav('portfolio');await count('2 of 4 stocks researched',2,1);
  assert(await page.isVisible('#coverageNote'));
  assert.deepEqual(await page.locator('.stock-research').allTextContents(),['Review due ↗','Research closed ↗','Not researched ↗','Not researched ↗']);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(width<=390)assert(await page.locator('.holdings .table-wrap').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const initial=(await state()).researchRecords;
  await jump(1);
  assert.equal(await badge(),'Owned');
  assert.equal(await page.getAttribute('#reviewForm','data-case'),'bse');
  await click('[data-case=unowned]');assert.equal(await badge(),'Not owned');
  await click('[data-status=closed]');await nav('portfolio');await jump(0);
  assert.equal(await page.getAttribute('#reviewForm','data-case'),'nse');
  assert.equal(await page.inputValue('#newer'),'1');
  assert.deepEqual((await state()).researchRecords,initial);
  if(!await page.isVisible('#reviewForm'))await click('#bookReview');await fill('#reviewForm textarea','Check next quarter');await click('#reviewForm button');
  await nav('portfolio');await count('2 of 4 stocks researched',2,0);
  assert.match(await page.locator('.stock-research').first().innerText(),/Research saved/);
  await jump(3);assert.equal(await page.inputValue('#rTicker'),'');
  await click('#cancelResearchBtn');
  await click('#beginner');await fill('#rCompany','Separate draft');await click('#draft');await click('#cancelResearchBtn');
  await nav('portfolio');await jump(2);
  assert.equal(await page.inputValue('#rCompany'),'North Mill');
  assert.equal(await page.inputValue('#rTicker'),'FRESH');
  assert.equal(await page.inputValue('#rExchange'),'BSE');
  await fill('[name=products]','Packaging');await click('#draft');await click('#cancelResearchBtn');
  await nav('portfolio');await jump(2);assert.equal(await page.inputValue('[name=products]'),'Packaging');
  for(let i=0;i<4;i++)await submit();
  await fill('#rWhy','Look at export growth');
  assert.equal((await state()).researchRecords.length,3);
  await submit();assert.equal(await badge(),'Owned');
  assert.equal((await state()).researchRecords.length,4);
  await click('#beginner');assert.equal(await page.inputValue('#rCompany'),'Separate draft');await click('#cancelResearchBtn');
  await nav('portfolio');await count('3 of 4 stocks researched',1,0);
  await x.logout();await x.login('b');await nav('portfolio');await count('No stocks held',0,0);
  assert.equal(await page.locator('.stock-research,.ownership').count(),0);
  await x.logout();await x.login();await nav('portfolio');await count('3 of 4 stocks researched',1,0);
  assert.deepEqual(x.errors,[]);await x.close();
  console.log(width,'coverage, navigation, drafts, save, accounts passed');
}
async function demo(browser){
  const x=await make(browser,{demo:true,width:390});
  await x.nav('portfolio');assert.equal(await x.get('#coverageSummary'),'2 of 2 stocks researched');
  assert.equal(await x.get('#coverageLate'),'1 overdue');
  await x.click('.stock-research.late');assert.equal(await x.get('.ownership'),'Owned');
  assert.equal(await x.get('#researchDetail h2'),'Reed & Vale');
  assert.deepEqual(x.events,[]);assert.deepEqual(x.reqs,[]);assert.deepEqual(x.errors,[]);
  assert.equal(await x.page.evaluate(()=>localStorage.length),0);
  await x.close();console.log('demo isolated');
}
(async()=>{const b=await launch();try{await demo(b);for(const width of [1280,390,320])await check(b,width)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
