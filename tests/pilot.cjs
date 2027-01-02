// Run with Node + Playwright + Chrome. Network access is limited to fixtures.
const {chromium}=require('playwright');
const path=require('node:path');
const assert=require('node:assert/strict');
const capture=process.argv.includes('--screenshots');
const root='https://pilot.invalid/';
const key='fieldnote-portfolio-v1';
const empty={holdings:[],snapshots:[],researchRecords:[]};
const fixture=`
  window.FIELDNOTE_SUPABASE_URL='https://pilot.invalid';
  window.FIELDNOTE_SUPABASE_PUBLISHABLE_KEY='test';
  window.calls=[];
  window.supabase={createClient(){
    calls.push('client');
    return {
      auth:{
        onAuthStateChange(){},getSession:async()=>({data:{}}),
        signInWithPassword:async()=>({data:{user:{id:"student",email:"private@example.invalid",user_metadata:{display_name:"Test Investor"}},session:{user:{id:"student"}}}}),
        signOut(){}
      },
      from(){return {select(){return this},eq(){return this},
        async maybeSingle(){return this.payload?this.upsert(this.payload):{data:window.saved||{holdings:[],snapshots:[],research_records:[]}}},
        update(row){this.payload=row;return this},is(){return this},insert(row){return this.update(row)},
          upsert:async data=>{calls.push('upsert');window.saved=structuredClone(data);return {data:window.saved}}
      }}
    }
  }};
`;
async function check(browser,width){
  const page=await browser.newPage({viewport:{width,height:width>600?930:844},timezoneId:'Asia/Kolkata'});
  const errors=[],requests=[];
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await page.route('**/*',route=>{
    const url=route.request().url(),file=url.slice(root.length).split('?')[0];
    if(url===root+'supabase-config.js')return route.fulfill({contentType:'application/javascript',body:fixture});
    if(url.startsWith(root)&&/^(index.html|quotes.js|studio.css|studio.js|auth.js|demo.js|habits.js|research-tools.js|notebook.js|valley.svg|fieldnote-mark.webp)$/.test(file))
      return route.fulfill({path:path.join(__dirname,'..',file)});
    if(url.includes('proxy.cors.dev')){requests.push('lookup');return route.fulfill({json:{quotes:[]}})}
    return route.abort();
  });
  const click=s=>page.click(s),fill=(s,v)=>page.fill(s,v);
  const state=()=>page.evaluate(()=>FieldnoteApp.getState());
  const store=()=>page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  const progress=async n=>assert.equal(await page.innerText('#firstSteps small'),n+' of 4');
  async function shot(name,p=page){
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+name+' at '+width);
    if(capture&&[390,1366].includes(width))await p.screenshot({path:path.join(__dirname,'../docs/pilot',name+'-'+width+'.jpg'),quality:88});
  }
  await page.goto(root+'index.html');
  await page.waitForSelector('#tryDemo');
  await shot('welcome');
  await page.evaluate(({key,empty})=>{
    localStorage.setItem(key,JSON.stringify({...empty,researchRecords:[{companyName:'Guest example'}]}));
    localStorage.setItem(key+':student',JSON.stringify({...empty,researchRecords:[{companyName:'Private example'}]}));
    localStorage.setItem(key+':student:draft','{}');
  },{key,empty});
  const original=await store();
  await click('#tryDemo');await page.waitForSelector('#demoBanner');
  assert(await page.isVisible('#homeView'));await click('[data-page=research]');
  assert.equal(await page.isVisible('#welcomeSteps'),false);
  assert.equal((await state()).researchRecords.length,3);
  assert(!JSON.stringify(await state()).includes('example'));
  assert.equal(await page.innerText('#reviewDueCount'),'1');
  assert.equal(await page.locator('#agendaDates section').count(),2);
  assert.equal(await page.locator('#agendaDates section:last-child button').count(),2);
  await progress(2);
  await shot('workspace');
  const search=q=>fill('#researchSearch',q);
  const filter=status=>click('[data-status="'+status+'"]');
  const sortBy=key=>page.selectOption('#researchSort',key);
  const names=()=>page.locator('#researchList strong').allTextContents();
  const before=await state();
  const reed='Reed & Vale',fern='Fernfold Paper',cove='Cove & Loom';
  assert.deepEqual(await names(),[cove,fern,reed]);
  await search('  pAcKaGiNg ');
  await filter('active research');await sortBy('name');
  assert.deepEqual(await names(),[cove,fern,reed]);
  await sortBy('review');assert.deepEqual(await names(),[reed,cove,fern]);
  await search('vale');assert.deepEqual(await names(),[reed]);
  await search('FeRn');assert.deepEqual(await names(),[fern]);
  await search('');await filter('due');
  assert.deepEqual(await names(),[reed]);
  assert.match(await page.innerText('#researchList .overdue'),/Overdue/);
  assert.equal(await page.innerText('#resultCount'),'1 of 3');
  assert.equal(await page.innerText('#researchCount'),'3');
  await page.locator('#listControls').scrollIntoViewIfNeeded();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await search('no such company');assert(await page.isVisible('#noMatches'));
  assert.equal(await page.innerText('#resultCount'),'0 of 3');
  await click('#clearList');assert.equal(await page.inputValue('#researchSearch'),'');
  assert.equal(await page.inputValue('#researchSort'),'recent');
  assert.deepEqual(await names(),[cove,fern,reed]);
  assert.deepEqual(await state(),before);
  await filter('watchlist');assert(await page.isVisible('#noMatches'));
  await page.focus('#dueLink');await page.keyboard.press('Enter');assert(await page.isVisible('#agendaDates'));
  await click('#toggleSteps');assert(await page.isVisible('#toggleSteps'));await click('#toggleSteps');
  await click('#agenda summary');await click('#dueLink');
  await click('[data-review=demo-REED]');
  assert.equal(await page.inputValue('#newer'),'1');
  assert.equal(await page.innerText('.research-item.active strong'),reed);
  if(!await page.isVisible('#reviewForm'))await click('#bookReview');
  await fill('#reviewForm textarea','Keep this unsaved note');
  await search('REED');await sortBy('name');await filter('due');
  assert.equal(await page.innerText('.research-item.active strong'),reed);
  await search('cove');assert(!await page.isVisible('#researchDetail'));
  await click('#clearList');
  assert.equal(await page.inputValue('#reviewForm textarea'),'Keep this unsaved note');
  await click('#peerDetail');await page.selectOption('#peer2','2');
  assert.match(await page.innerText('#peerTable'),/Fernfold Paper/);
  await click('#closePanel');await click('#tab-valuation');await click('#savedModel');
  assert(await page.isEnabled('#attach'));await click('#closePanel');
  await click('#exportResearch');await page.selectOption('#reportForm select','0');
  const [report]=await Promise.all([page.waitForEvent('popup'),click('#reportForm button')]);
  await report.setViewportSize({width:width>600?900:width,height:1120});
  await report.waitForSelector('h1');
  const content=await report.innerText('body');
  assert.match(content,/Version 1/);assert.match(content,/FY2025/);
  assert.doesNotMatch(content,/FY2026|Sales rose 12%|Private example|Guest example|private@example|Fernfold/);
  assert.match(content,/Partially validated/);
  await shot('report',report);
  const pdf=await report.pdf({format:'A4',printBackground:true});
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  await report.close();
  await click('#exportResearch');
  const [latest]=await Promise.all([page.waitForEvent('popup'),click('#reportForm button')]);
  await latest.waitForSelector('h1');
  const details=await latest.innerText('body');
  assert.match(details,/Version 2/);
  assert.match(details,/FY2026/);
  assert.match(details,/Conservative/);
  assert.match(details,/returnable jar/);
  assert.match(details,/Sales rose 12%/);
  await latest.close();
  await click('#tab-overview');await click('#newEvidence');
  await fill('[name=observation]','A competitor opened a second plant near our largest customer.');
  await page.selectOption('[name=category]','Competition');
  await page.selectOption('[name=impact]','Challenges');
  await fill('[name=source]','javascript:alert(1)');await click('#evidenceForm button');
  assert.match(await page.innerText('#evidenceForm [role=alert]'),/HTTP/);
  await fill('[name=source]','https://example.invalid/update');await click('#evidenceForm button');
  assert.match(await page.innerText('#evidencePanel'),/Challenges/);
  await page.evaluate(()=>document.getElementById('evidencePanel').scrollIntoView({block:'center'}));
  await shot('journal');
  const company=async()=> (await state()).researchRecords.find(c=>c.id==='demo-REED');
  const initial=await company();assert.equal(initial.evidence.length,1);
  if(!await page.isVisible('#reviewForm'))await click('#bookReview');
  await page.selectOption('#reviewForm select[name=interval]','30');
  await fill('#reviewForm textarea','A renewal is still pending.');await click('#reviewForm button');
  const reviewed=await company();
  await sortBy('recent');assert.deepEqual(await names(),[reed,cove,fern]);
  await sortBy('name');assert.deepEqual(await names(),[cove,fern,reed]);
  assert.equal(reviewed.versions.length,2);assert.equal(reviewed.reviews.length,2);
  assert.equal(reviewed.nextReviewAt,require('../notebook').nextDate(reviewed.reviews.at(-1).reviewedAt,30));
  assert.equal(await page.innerText('#reviewDueCount'),'0');
  if(!await page.isVisible('#reviewForm'))await click('#bookReview');
  await page.selectOption('#reviewForm select[name=outcome]','Thesis invalidated');
  await fill('#reviewForm textarea','The customer cancelled.');await click('#reviewForm button');
  assert.equal(await page.locator('[data-review=demo-REED]').count(),0);
  await filter('closed');assert.deepEqual(await names(),[reed]);
  assert.match(await page.innerText('#researchList'),/No further review/);
  await filter('due');assert.deepEqual(await names(),[]);
  await filter('all');await sortBy('review');assert.deepEqual(await names(),[cove,fern,reed]);
  await click('#beginner');await fill('#rCompany','Moss Box');
  const next=()=>click('#researchForm [type=submit]');
  await next();await next();await next();
  await fill('[name=risks]','Paper costs');await fill('[name=invalidationConditions]','Lost customer');
  await click('#draft');await click('#cancelResearchBtn');await progress(2);
  await click('#beginner');await next();await fill('#rWhy','Recurring orders');await next();
  await progress(4);
  await click('[data-page=portfolio]');assert.equal(await page.locator('#holdingsBody tr').count(),2);
  assert(!await page.isVisible('#importBtn'));await click('#backupBtn');
  assert(!await page.isVisible('[data-export=json]'));
  if(await page.isVisible('#menuToggle'))await click('#menuToggle');
  await click('#feedback');assert.equal(await page.innerText('.notebook a'),'Login to submit');
  await click('#closePanel');
  assert.deepEqual(await page.evaluate(()=>window.calls),[]);
  assert.deepEqual(requests,[]);assert.equal(await store(),original);
  await page.reload();await page.waitForSelector('#demoBanner');
  assert.equal((await state()).researchRecords.length,3);assert.equal((await company()).evidence,undefined);
  await click('[data-page=research]');await search('packaging');await filter('due');await sortBy('name');
  if(await page.isVisible('#menuToggle'))await click('#menuToggle');await click('#exitDemo');await page.waitForSelector('#authEmail');
  assert.equal(await store(),original);
  await fill('#authEmail','private@example.invalid');await fill('#authPassword','fictional123');await click('#authSubmit');
  await click('[data-page=research]');await progress(0);
  assert.match(await page.innerText('#agendaDates'),/Choose a review date/);
  assert(!await page.isVisible('#listControls'));assert(await page.isVisible('#researchEmpty'));
  assert.equal(await page.inputValue('#researchSearch'),'');
  assert.equal(await page.inputValue('#researchSort'),'recent');
  await click('#newResearchBtn');await fill('#rCompany','Paper Works');
  await fill('#rTicker','PWX');await fill('#rSector','Manufacturing');
  await page.selectOption('#rStatus','Watchlist');
  await fill('#rSourceUrl','https://example.invalid/financials?token=privatevalue#fragment');
  await fill('#dueDate',await page.inputValue('#rResearchDate'));
  await fill('#rWhy','Trial');await next();await progress(2);
  assert.match(await page.innerText('#agendaDates'),/Today/);assert.equal(await page.innerText('#reviewDueCount'),'1');
  assert.match(await page.innerText('#researchList'),/Due today/);
  assert.equal(await page.locator('#researchList .overdue').count(),0);
  await filter('watchlist');await search('pwx');assert.deepEqual(await names(),['Paper Works']);
  await filter('active research');assert.deepEqual(await names(),[]);
  await filter('due');await search('factur');assert.deepEqual(await names(),['Paper Works']);
  await filter('all');await search('');
  await click('#tab-overview');await click('#newEvidence');await fill('[name=observation]','New order');await click('#evidenceForm button');
  await page.waitForFunction(()=>window.saved?.research_records?.[0]?.evidence?.length===1);
  assert.equal(await page.evaluate(()=>saved.research_records.length),1);
  await click('#toggleSteps');await click('[data-page=portfolio]');await click('[data-page=research]');
  assert.match(await page.innerText('#firstSteps'),/Show first steps/);
  await click('#exportResearch');
  const [privateReport]=await Promise.all([page.waitForEvent('popup'),click('#reportForm button')]);
  await privateReport.waitForSelector('h1');
  assert.doesNotMatch(await privateReport.innerText('body'),/private@example|New order|demo-REED|privatevalue|fragment/);
  assert.match(await privateReport.innerText('body'),/example.invalid\/financials/);
  await privateReport.close();
  if(await page.isVisible('#menuToggle'))await click('#menuToggle');
  await click('#feedback');await shot('feedback');await fill('#feedbackForm textarea','Make labels larger.');
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s}}}));
  await click('#feedbackForm [name=copy]');
  assert.equal(await page.evaluate(()=>window.copied),'suggestion — Make labels larger.');
  await click('#closePanel');
  assert.deepEqual(errors,[]);
  console.log(width,'smart list, demo isolation, agenda, progress, journal, reviews, reports and feedback passed');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-crashpad-for-testing','--disable-gpu']});
  try{for(const width of [1366,390,320])await check(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
