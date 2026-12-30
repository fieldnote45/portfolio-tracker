const assert=require('node:assert/strict');
const {launch,make}=require('./sync.cjs');

async function check(browser,demo){
  const x=await make(browser,{width:1280,demo});
  const {page,click,nav,get,fill,select}=x;
  if(!demo)await x.login();
  const before=await x.state();
  await nav('learn');
  const cards=page.locator('#learnLibrary details:visible');
  assert.equal(await cards.count(),14);
  assert.equal(await page.locator('#learnLibrary section').count(),6);
  assert.equal(await page.locator('[aria-current=page]').first().getAttribute('data-page'),'learn');
  for(const card of await cards.all()){
    const body=await card.textContent();
    for(const label of ['Meaning','Fictional example','₹','Why it matters','Common mistake'])assert.ok(body.includes(label));
  }
  await click('#firstGuide summary');
  assert.equal(await page.locator('#firstGuide li').count(),6);
  await fill('#learnSearch','  pe  ');
  assert.equal(await cards.count(),1);
  const summary=cards.locator('summary');
  await summary.focus();await page.keyboard.press('Enter');
  const body=await get('#learnLibrary details[open] .lesson-body');
  assert.match(body,/₹200 ÷ ₹10/);
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#learnLibrary details[open]').count(),0);
  await fill('#learnSearch','return on equity');
  assert.match(await cards.first().innerText(),/ROE/);
  await select('#learnCategory','Valuation');assert.equal(await cards.count(),0);
  await click('#learnClear');assert.equal(await cards.count(),14);
  await fill('#learnSearch','cAsH fLoW');await select('#learnCategory','Debt & cash flow');
  assert.equal(await page.locator('#learnLibrary section:visible').count(),1);
  assert.match(await get('#learnLibrary'),/Free cash flow/);
  await fill('#learnSearch','zzzz');await click('#learnClear');
  await page.locator('#learnLibrary details').evaluateAll(nodes=>nodes.forEach(node=>node.open=true));
  const bad=[];
  for(const width of [1440,1161,1081,960,901,820,721,720,601,480,390,320]){
    await page.setViewportSize({width,height:850});
    const problem=await page.evaluate(()=>{
      const nav=document.querySelector('#mainMenu').getBoundingClientRect();
      const end=document.querySelector('.topright').getBoundingClientRect();
      const overflow=document.documentElement.scrollWidth-innerWidth;
      const collision=nav.right>end.left && nav.top<end.bottom && nav.bottom>end.top;
      const cropped=[...document.querySelectorAll('#mainMenu button,#learnView summary')].some(b=>b.scrollWidth>b.clientWidth+1);
      return overflow||collision||cropped ? {overflow,collision,cropped}:null;
    });
    if(problem)bad.push({width,...problem});
  }
  console.log('layout issues',bad);
  await click('#feedback');await click('#closePanel');
  await nav('portfolio');assert.ok(await page.isVisible('#portfolioView'));
  await nav('research');assert.ok(await page.isVisible('#researchView'));
  await nav('learn');await click('#learnStart');
  assert.ok(await page.isVisible('#guide'));assert.ok(await page.isVisible('#researchView'));
  await click('#cancelResearchBtn');
  await click('#newResearchBtn');await click('#researchForm [data-lesson=pe]');
  assert.equal((await page.locator('.notebook p').allTextContents()).every(line=>body.includes(line)),true);
  await click('#closePanel');await click('#cancelResearchBtn');
  assert.deepEqual(await x.state(),before);
  if(demo){
    assert.deepEqual(x.events,[]);assert.deepEqual(x.reqs,[]);
    assert.equal(await page.evaluate(()=>localStorage.length),0);
  }
  else {
    await nav('learn');await fill('#learnSearch','debt-to-equity');
    assert.equal(await cards.count(),1);
    await x.logout();await x.login('b');await nav('learn');
    assert.equal(await page.inputValue('#learnSearch'),'');
    assert.equal(await page.locator('#learnView details[open]').count(),0);
    assert.equal(await cards.count(),14);
  }
  assert.deepEqual(x.errors,[]);assert.deepEqual(bad,[]);
  await x.close();console.log(demo?'demo':'account','Learn passed');
}
(async()=>{const browser=await launch();try{for(const demo of [true,false])await check(browser,demo)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
