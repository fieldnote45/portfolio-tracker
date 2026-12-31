// node tests/browser.cjs (Playwright + Chrome). Every HTTP request is intercepted.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
async function run(browser,width){
  const page=await browser.newPage({viewport:{width,height:840}});
  page.setDefaultTimeout(3000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
  page.on('dialog',d=>d.accept());
  let fail=true;
  const root='https://test.invalid/';
  await page.route('**/*',async route=>{
    const url=route.request().url();
    if(url===root+'supabase-config.js')return route.fulfill({contentType:'application/javascript',body:`
      window.FIELDNOTE_QUOTES_AUTHORIZED=true;
      window.FIELDNOTE_SUPABASE_URL="https://test.invalid";
      window.FIELDNOTE_SUPABASE_PUBLISHABLE_KEY="dummy";
      const session={user:{id:'old'}};
      window.reads=[];window.logins=0;
      const client={
        auth:{
          getSession:async()=>({data:{session}}),
          onAuthStateChange(fn){window.authEvent=fn;fn('INITIAL_SESSION',session)},
          signOut(){authEvent('SIGNED_OUT',null);return {}},
          async signUp({email}){
            if(email.startsWith('instant'))authEvent('SIGNED_IN',session);
            return {data:{session:email.startsWith('instant')?session:null}}
          },
          async signInWithPassword({email,password}){
            logins++;
            if(password!=='fictional123')return {error:{message:'Invalid login'}};
            const user={id:email.split('@')[0],email};
            authEvent('SIGNED_IN',{user});
            return {data:{user,session:{user}}}
          }
        },
        functions:{invoke:async()=>({error:{message:'Offline'}})},
        from:()=>({select(){return this},eq(k,id){if(!this.payload){reads.push(id);this.id=id}return this},
          async maybeSingle(){if(this.payload)return this.upsert(this.payload);return {data:this.id==='second'?{holdings:[],snapshots:[],research_records:[]}:window.saved||{
          holdings:[{id:'paper',name:'Paper',symbol:'PAPER.NS',qty:100,price:100,cost:90,type:'Stock'}],
          snapshots:[{date:'2020-01-01',value:8000},{date:'2020-01-03',value:10000,flows:[],tracked:true}],research_records:[]}}},
          update(row){this.payload=row;return this},is(){return this},insert(row){return this.update(row)},
          upsert:async payload=>{window.saved=structuredClone(payload);return {data:window.saved}}})
      };
      window.supabase={createClient:(url,key,options)=>{window.settings=options.auth;return client}};
    `});
    const file=url.slice(root.length).split('?')[0];
    if(url.startsWith(root)&&/^(index.html|quotes.js|habits.js|demo.js|studio.css|studio.js|notebook.js|research-tools.js|auth.js|fieldnote-mark.webp|valley.svg)$/.test(file))
      return route.fulfill({path:path.join(__dirname,'..',file)});
    if(url.includes('/finance/chart/')&&!fail)return route.fulfill({json:{chart:{result:[{meta:{symbol:'PAPER.NS',currency:'INR',regularMarketPrice:110,regularMarketTime:Math.floor(Date.now()/1000)}}]}}});
    if(url.includes('proxy.cors.dev'))return route.fulfill({json:{quotes:[]}});
    return route.abort();
  });
  const click=s=>page.click(s), fill=(s,v)=>page.fill(s,String(v)), get=s=>page.innerText(s);
  const state=()=>page.evaluate(()=>structuredClone(FieldnoteApp.getState()));
  const url=root+'index.html',email='tester@example.invalid',remember='#rememberEmail';
  const gate=async(expected='')=>{
    await page.waitForSelector('#authGate');
    assert(!await page.isVisible('.shell'));
    assert.equal(await page.inputValue('#authPassword'),'');
    assert.equal(await page.inputValue('#authEmail'),expected);
    assert.equal(await page.isChecked(remember),!!expected);
  };
  const login=async(address=email,password='fictional123')=>{
    await fill('#authEmail',address);await fill('#authPassword',password);
    await click('#authSubmit');
  };
  await page.goto(url);await gate();
  await page.evaluate(()=>{
    localStorage.setItem('sb-test-auth-token','old-session');
    localStorage.setItem('sb-unrelated-auth-token','unrelated');
    localStorage.setItem('fieldnote-portfolio-v1:old','{"holdings":[],"snapshots":[]}');
    localStorage.setItem('fieldnote-portfolio-v1:old:draft','keep me');
  });
  await page.reload();await gate();
  assert.deepEqual(await page.evaluate(()=>settings),{persistSession:false,detectSessionInUrl:false,autoRefreshToken:true});
  assert.deepEqual(await page.evaluate(()=>({...localStorage})),{
    'sb-unrelated-auth-token':'unrelated','fieldnote-portfolio-v1:old':'{"holdings":[],"snapshots":[]}',
    'fieldnote-portfolio-v1:old:draft':'keep me'
  });
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await fill('#authEmail',email);await fill('#authPassword','fictional123');
  await page.evaluate(()=>authEvent('SIGNED_IN',{user:{id:'old'}}));
  assert.deepEqual(await page.evaluate(()=>[logins,reads]),[0,[]]);
  await click('#authSubmit');await page.waitForSelector('.shell');
  assert.deepEqual(await page.evaluate(()=>reads),['tester']);
  await page.reload();await gate();
  await page.check(remember);await login(email,'badpassword');
  assert.match(await get('#authMessage'),/Invalid login/);
  await page.reload();await gate();
  await page.check(remember);await login();await page.waitForSelector('.shell');
  assert.equal(await page.evaluate(()=>localStorage.getItem('fieldnote-remembered-email-v1')),email);
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),/fictional123|access_token|refresh_token/);
  await page.evaluate(()=>authEvent('TOKEN_REFRESHED',{user:{id:'tester'}}));
  assert.deepEqual(await page.evaluate(()=>reads),['tester']);
  await click('#logoutBtn');await gate(email);
  await login();await page.waitForSelector('.shell');
  await page.goto('about:blank');await page.goto(url);await gate(email);
  assert.deepEqual(await page.evaluate(()=>[logins,reads]),[0,[]]);
  await page.uncheck(remember);await page.reload();await gate();
  await page.evaluate(()=>localStorage.setItem('fieldnote-portfolio-v1',JSON.stringify({
    holdings:[],snapshots:[],researchRecords:[{companyName:'Guest fixture'}]
  })));
  await page.reload();await gate();
  assert.equal((await state()).researchRecords.length,0);
  await page.evaluate(()=>localStorage.removeItem('fieldnote-portfolio-v1'));
  for(const address of ['new@example.invalid','instant@example.invalid']){
    await click('#signUpTab');assert(!await page.isVisible(remember));
    await login(address);
    assert.match(await get('#authMessage'),/confirm your account|Account created/);
    assert.equal(await page.inputValue('#authPassword'),'');
    assert(!await page.isVisible('.shell'));
  }
  assert.deepEqual(await page.evaluate(()=>reads),[]);
  await page.goto(url+'?confirmation=1#access_token=fake&refresh_token=fake&type=signup');await gate();
  assert.equal(page.url(),url+'?confirmation=1');
  assert.deepEqual(await page.evaluate(()=>[logins,reads]),[0,[]]);
  console.log(width,'legacy session, reload, remember email, signup and verification OK');
  await fill('#authEmail','tester@example.invalid');await fill('#authPassword','fictional123');await click('#authSubmit');
  await page.waitForSelector('#holdingsBody tr');
  await page.waitForSelector('.quote-note:has-text("Stale")');
  assert.match(await get('#todayPct'),/3 Jan/);
  await click('#addBtn');await page.selectOption('#type','Cash');await fill('#name','Balance');await fill('#quantity',5000);
  await click('#holdingForm [type=submit]');
  assert.equal(await get('#todayChange'),'₹0.00');
  assert.match(await get('#totalValue'),/15,000/);
  await page.selectOption('#chartMode','value');
  await click('[data-range=all]');assert.match(await get('#chartNote'),/Unadjusted/);
  await click('[data-edit=paper]');await fill('#quantity',110);await page.selectOption('#settle',{index:1});await fill('#execution',100);
  await click('#holdingForm [type=submit]');assert.equal((await state()).holdings[1].qty,4000);
  await click('[data-edit=paper]');await fill('#quantity',100);await page.selectOption('#settle',{index:1});await fill('#execution',100);
  await fill('#cost','');await click('#holdingForm [type=submit]');assert.doesNotMatch(await get('#gainPct'),/%/);
  fail=false;await click('#refreshBtn');await page.waitForSelector('.quote-note:has-text("Yahoo")');
  assert.match(await get('#todayChange'),/1,000/);
  await page.clock.setFixedTime(new Date(Date.now()+16000));
  fail=true;await click('#refreshBtn');await page.waitForSelector('.quote-note:has-text("Stale")');
  assert.equal((await state()).holdings[0].price,110);
  await page.waitForTimeout(650);assert.match(await get('#priceStatus'),/Stale/);
  await click('#holdingsBody tr:last-child [data-remove]');assert.equal((await state()).holdings.length,1);
  assert.match(await get('#todayChange'),/1,000/);
  console.log(width,'auth, holdings, market change, stale quotes OK');
  for(const type of ['csv','json','pdf']){
    await click('#backupBtn');
    const waiting=page.waitForEvent(type==='pdf'?'popup':'download');
    await click('[data-export='+type+']');const result=await waiting;
    if(type==='pdf'){assert.match(await result.innerText('body'),/Paper/);await result.close()}
    else assert.match(fs.readFileSync(await result.path(),'utf8'),/Paper/);
  }
  async function nav(name){
    if(await page.isVisible('#menuToggle'))await click('#menuToggle');
    await click('[data-page='+name+']');
  }
  await nav('research');
  const next=()=>click('#researchForm [type=submit]');
  await click('#beginner');await fill('#rCompany','Pencil Bank');await fill('#rSector','Banks');await fill('[name=products]','Loans');await next();
  await fill('[name=reportingPeriod]','FY2025');await fill('[name=roe]',12);assert(!await page.isVisible('[name=roce]'));await click('#draft');await click('#cancelResearchBtn');
  await click('#beginner');assert.equal(await page.inputValue('[name=roe]'),'12');
  await page.focus('[data-lesson=roe]');await page.keyboard.press('Enter');await page.waitForSelector('dialog[open]');await page.keyboard.press('Escape');
  await next();await fill('[name=pe]',15);await fill('#valuationDate','2025-02-02');await click('#model');
  for (const [k,v] of Object.entries({eps:-5,years:2,price:100,g0:0,g1:10,g2:20,m0:9,m1:10,m2:11}))await fill('#assume-'+k,v);
  assert(await page.isDisabled('#attach'));await fill('#assume-eps',10);assert.match(await get('#projection'),/₹121/);await click('#attach');
  await next();await fill('[name=risks]','Defaults');await next();await fill('#rWhy','First thesis');await next();
  await page.waitForSelector('#newVersionBtn');
  await click('#newVersionBtn');await fill('#rSector','Banks');await fill('[name=reportingPeriod]','FY2026');await fill('[name=roe]',13);await fill('[name=pe]',17);await fill('#valuationDate','2026-02-02');await fill('[name=actualResults]','Profit increased');await next();
  assert.match(await get('#progressBody'),/Profit increased/);
  await page.selectOption('#reviewForm [name=interval]','30');await fill('#reviewForm textarea','Check evidence');await click('#reviewForm button');
  const record=(await state()).researchRecords[0];
  assert.equal(record.versions[0].products,'Loans');assert.equal(record.versions[0].scenarios.eps,10);
  assert.equal(record.nextReviewAt,require('../notebook').nextDate(record.reviews[0].reviewedAt,30));
  await page.selectOption('#reviewForm [name=outcome]','Thesis invalidated');await fill('#reviewForm textarea','Evidence changed');await click('#reviewForm button');
  assert.equal((await state()).researchRecords[0].nextReviewAt,null);
  await click('#newResearchBtn');await fill('#rCompany','Quill Bank');await fill('#rSector','Banks');await fill('[name=reportingPeriod]','FY2026');await fill('[name=pe]',19);await fill('#valuationDate','2026-02-02');await fill('#rWhy','Second thesis');await next();
  await click('#peerDetail');await page.selectOption('#peer2','0');assert.match(await get('#peerTable'),/Incomparable/);
  await page.selectOption('#peer2','1');assert.doesNotMatch(await get('#peerTable'),/Debt-to-equity/);assert.match(await get('#peerTable'),/13/);assert.match(await get('#peerTable'),/17/);
  await page.selectOption('#peer3','1');assert.match(await get('#peerTable'),/distinct/);
  await click('#closePanel');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await click('#savedModel');
  for(const [k,v] of Object.entries({eps:5,years:5,g0:-5,g1:2,g2:8,m0:10,m1:12,m2:14}))await fill('#assume-'+k,v);
  await click('#attach');
  assert.equal((await state()).researchRecords[1].versions.length,2);
  await click('#researchDetail details.journal summary');
  assert.match(await get('#researchDetail details.journal'),/Second thesis/);
  await nav('portfolio');await page.waitForSelector('#holdingsBody tr');
  await page.waitForTimeout(650);
  assert.equal(await page.evaluate(()=>saved.research_records[0].reviews.length),2);
  await click('#logoutBtn');await gate();
  assert.equal((await state()).researchRecords.length,0);
  await page.evaluate(()=>{saved.holdings[0].price=null;});
  await login();
  await page.waitForSelector('#holdingsBody tr');
  assert.equal(await get('#totalValue'),'—');
  await click('#logoutBtn');await gate();
  await login('second@example.invalid');await page.waitForSelector('.shell');
  assert.equal(await get('#accountEmail'),'second@example.invalid');
  assert.deepEqual(await state(),{holdings:[],snapshots:[],researchRecords:[]});
  assert.equal(await page.locator('#holdingsBody tr').count(),0);
  await page.evaluate(()=>authEvent('SIGNED_OUT',null));await gate();
  assert.deepEqual(errors,[]);
  console.log(width,'exports, navigation, wizard, advanced, review, calculator and comparison OK');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-crashpad-for-testing','--disable-gpu']});
  try{for(const width of [1280,375])await run(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
