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
      const end=document.querySelector(getComputedStyle(document.querySelector('#menuToggle')).display==='none'?'#moreActions':'#menuToggle').getBoundingClientRect();
      const overflow=document.documentElement.scrollWidth-innerWidth;
      const collision=nav.right>end.left && nav.top<end.bottom && nav.bottom>end.top;
      const cropped=[...document.querySelectorAll('#mainMenu button,#learnView summary')].some(b=>b.scrollWidth>b.clientWidth+1);
      return overflow||collision||cropped ? {overflow,collision,cropped}:null;
    });
    if(problem)bad.push({width,...problem});
  }
  console.log('layout issues',bad);
  if(await page.isVisible('#menuToggle'))await click('#menuToggle');await click('#feedback');await click('#closePanel');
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
async function course(browser,demo){
  const x=await make(browser,{width:320,demo,authorized:false,db:{a:{holdings:[],snapshots:[],research_records:[]},b:null}});
  const {page,get,click,nav}=x;
  page.setDefaultTimeout(4500);
  if(demo){await nav('learn');await page.focus('#zeroOpen');await page.keyboard.press('Enter')}
  else{await x.login();await click('[data-start=learn]')}
  const before=await x.state();
  const layout=async()=>{
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    assert.equal(await page.locator('#zeroLesson fieldset:has([data-answer]) legend').count(),1);
    if(await page.isVisible('[data-pick="0"]'))assert.equal(await page.locator('#zeroLesson fieldset:has(input) legend').count(),3);
    assert.equal(await page.locator('.zero-flow li').count(),3);
  };
  const answer=n=>click('[data-answer="'+n+'"]');
  const next=()=>click('#zeroGo button');
  assert.ok(await page.isVisible('#zeroHeading:focus'));
  await answer(1);
  assert.match(await get('#zeroFeedback'),/Try again/);
  assert.equal(await get('#zeroCount'),'0 of 5 complete');
  assert(!await page.isVisible('#zeroGo'));
  await page.focus('[data-answer="0"]');await page.keyboard.press('Space');
  await next();
  await click('#zeroOpen');await click('#zeroOpen');
  assert.match(await get('#zeroHeading'),/Price vs value/);
  await click('#zeroPrev');await next();
  if(!demo){
    await x.logout();await x.login('b');await nav('learn');
    assert.equal(await get('#zeroCount'),'0 of 5 complete');
    await x.logout();await x.login();await nav('learn');
    assert.equal(await get('#zeroCount'),'1 of 5 complete');
    await click('#zeroOpen');
  }
  for(const [index,correct] of [[2,1],[3,0],[4,1]]){
    assert.ok((await get('#zeroHeading')).startsWith(index+'.'));
    await layout();await answer(correct);await next();
  }
  await layout();
  await answer(0);assert.match(await get('#zeroFeedback'),/Choose a reason/);
  for(const [i,value] of ['2','1','2'].entries())await page.check('[data-pick="'+i+'"][value="'+value+'"]');
  if(!demo){
    await page.reload();await x.login();await nav('learn');await click('#zeroOpen');
    assert.equal(await page.inputValue('[data-pick="0"]:checked'),'2');
  }
  await answer(0);
  assert.equal(await get('#zeroCount'),'5 of 5 complete');
  assert.match(await get('#zeroPreview'),/office.*cheaper.*Office/);
  await layout();
  assert.deepEqual(await x.state(),before);
  if(demo)await next();
  else{
    const link=page.locator('#zeroGo a');
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
    const href=await link.getAttribute('href');
    assert.equal(href,'?demo=1#coffee-212');
    await page.goto(new URL(href,page.url()).href);
  }
  assert.ok(await page.isVisible('#demoBanner'));
  assert.ok(await page.isVisible('#guide'));
  assert.equal(await page.inputValue('#rCompany'),'Rainbell Coffee');
  assert.match(await page.inputValue('#rWhy'),/office/);
  assert.match(await page.inputValue('#rRisks'),/cheaper/);
  assert.match(await page.inputValue('#rInvalidation'),/Office/);
  assert.equal(await page.inputValue('#rRevenue'),'1');
  assert.equal(await page.inputValue('#rNetProfit'),'0.2');
  await click('#cancelResearchBtn');
  if(demo){
    assert.deepEqual(await x.state(),before);
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    assert.deepEqual(x.events,[]);
  }else{
    await x.go();await x.login();await nav('learn');
    assert.deepEqual(await x.state(),before);
    assert.equal(await get('#zeroCount'),'5 of 5 complete');
  }
  await nav('learn');await click('#zeroReset');
  assert.equal(await get('#zeroCount'),'0 of 5 complete');
  assert.match(await get('#zeroHeading'),/Owning a share/);
  assert.deepEqual(x.reqs,[]);assert.deepEqual(x.errors,[]);
  await x.close();console.log(demo?'demo':'account','coffee lessons passed');
}
(async()=>{const browser=await launch();try{for(const demo of [true,false]){await course(browser,demo);await check(browser,demo)}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
