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
  await (process.argv.includes('--annual-report')?page.context():page).route('**/*',async route=>{
    const url=route.request().url();
    if(url===root+'supabase-config.js')return route.fulfill({contentType:'application/javascript',body:`
      window.FIELDNOTE_QUOTES_AUTHORIZED=true;
      window.FIELDNOTE_SUPABASE_URL="https://test.invalid";
      window.FIELDNOTE_SUPABASE_PUBLISHABLE_KEY="dummy";
      const session={user:{id:'old'}};
      window.reads=[];window.logins=0;
      const profiles=new Map();
      const client={
        auth:{
          getSession:async()=>({data:{session}}),
          onAuthStateChange(fn){window.authEvent=fn;fn('INITIAL_SESSION',session)},
          signOut(){authEvent('SIGNED_OUT',null);return {}},
          async signUp({email,options}){
            profiles.set(email,options.data);
            window.registration=options.data;
            if(email.startsWith('instant'))authEvent('SIGNED_IN',session);
            return {data:{session:email.startsWith('instant')?session:null}}
          },
          async resetPasswordForEmail(email,options){
            window.mailCalls=(window.mailCalls||0)+1;
            window.resetRecipient=email;
            window.destination=options.redirectTo;
            if(email.startsWith('offline'))throw Error('network');
            if(email.startsWith('unknown'))return {error:{status:400,message:'Unknown address'}};
            if(email.startsWith('limit'))return {error:{status:429,message:'Rate limited'}};
            return {error:null}
          },
          async updateUser({data}){
            if(window.failProfile)return {error:{message:'Offline'}};
            profiles.set(session.user.email,data);
            session.user.user_metadata=data;
            authEvent('USER_UPDATED',session);
            return {data:{user:session.user}};
          },
          async signInWithPassword({email,password}){
            logins++;
            if(password!=='fictional123')return {error:{message:'Invalid login'}};
            const user={id:email.split('@')[0],email,user_metadata:profiles.get(email)||
              (email.startsWith('legacy')?{}:{display_name:'Alex Lee'})};
            session.user=user;
            authEvent('SIGNED_IN',{user});
            return {data:{user,session:{user}}}
          }
        },
        functions:{invoke:async()=>({error:{message:'Offline'}})},
        from:()=>({select(){return this},eq(k,id){if(!this.payload){reads.push(id);this.id=id}return this},
          async maybeSingle(){if(this.payload)return this.upsert(this.payload);return {data:['learn','research'].includes(this.id)?null:['portfolio','second'].includes(this.id)?{holdings:[],snapshots:[],research_records:[]}:window.saved||{
          holdings:[{id:'paper',name:'Paper',symbol:'PAPER.NS',qty:100,price:100,cost:90,type:'Stock'}],
          snapshots:[{date:'2020-01-01',value:8000},{date:'2020-01-03',value:10000,flows:[],tracked:true}],research_records:[]}}},
          update(row){this.payload=row;return this},is(){return this},insert(row){return this.update(row)},
          upsert:async payload=>{window.saved=structuredClone(payload);return {data:window.saved}}})
      };
      window.supabase={createClient:(url,key,options)=>{
        if(!options.auth.storageKey){window.settings=options.auth;return client}
        window.resetOptions=options.auth;
        const user={id:'reset',email:'reset@example.invalid'};
        return {auth:{
          async getUser(token){
            return token==='fiction-access'?{data:{user}}:{error:{status:401}}
          },
          async setSession(tokens){
            if(tokens.refresh_token!=='fiction-refresh')return {error:{status:401}};
            authEvent('PASSWORD_RECOVERY',{user});
            authEvent('SIGNED_IN',{user});
            return {data:{session:{...tokens,user,expires_at:Math.floor(Date.now()/1000)+3600}}}
          },
          async updateUser({password}){
            window.updates=(window.updates||0)+1;
            if(password==='weak-pass')return {error:{code:'weak_password'}};
            if(password==='expired-pass')return {error:{status:401}};
            if(password==='offline-pass')throw Error('offline');
            if(password!=='fiction-new-password')throw Error('unexpected input');
            return {data:{user}}
          },
          async signOut({scope}){window.resetSignOut=scope;return {}}
        }}
      }};
    `});
    const file=url.slice(root.length).split('?')[0];
    if(url.startsWith(root)&&/^(index.html|quotes.js|habits.js|demo.js|studio.css|studio.js|notebook.js|research-tools.js|auth.js|fieldnote-mark.webp|valley.svg)$/.test(file))
      return route.fulfill({path:path.join(__dirname,'..',file)});
    if(url.includes('/finance/chart/')&&!fail)return route.fulfill({json:{chart:{result:[{meta:{symbol:'PAPER.NS',currency:'INR',regularMarketPrice:110,regularMarketTime:Math.floor(Date.now()/1000)}}]}}});
    if(url.includes('proxy.cors.dev'))return route.fulfill({json:{quotes:[]}});
    return route.abort();
  });
  const click=async s=>{
    if(s==='#logoutBtn'&&!await page.isVisible('#profileDialog'))await click('#openProfile');
    if((s==='#openProfile'||s==='#feedback') && width<=800 && !await page.isVisible(s))await page.click('#menuToggle');
    await page.click(s);
  }, fill=(s,v)=>page.fill(s,String(v)), get=s=>page.innerText(s);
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
  if(process.argv.includes('--space')){
    await page.setViewportSize({width,height:width===1440?960:844});
    const snap=async name=>{
      await page.waitForTimeout(650);
      await page.screenshot({path:'screens/'+name+'-'+width+'.png'});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 &&
        [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)),name+' overflow');
    };
    const open=async()=>{await click('#openProfile');await page.waitForSelector('#profileDialog[open]')};
    await page.goto(url);await login();await page.waitForSelector('#homeView');
    const checkGreeting=async name=>{
      // Whitespace between the salutation and the name may change with layout.
      const title=page.locator('#homeTitle');
      const visible=(await title.innerText()).trim().replace(/\s+/gu,' ');
      const prefix=visible.match(/^Good (morning|afternoon|evening), /);
      assert(prefix,visible);
      const expected=name.endsWith('.')?name:name+'.';
      assert.equal(visible,prefix[0]+expected);
      assert.equal(await title.locator('span').textContent(),expected);
      // Text alone cannot detect a period stranded on its own visual line.
      const geometry=await title.evaluate(el=>{
        const node=el.querySelector('span').firstChild;
        const top=index=>{
          const range=document.createRange();
          range.setStart(node,index);range.setEnd(node,index+1);
          return range.getBoundingClientRect().top;
        };
        return {gap:Math.abs(top(node.length-1)-top(node.length-2)),
          overflow:el.scrollWidth-el.clientWidth};
      });
      assert(geometry.gap<1,'Orphan punctuation at '+width+'px for '+name);
      assert(geometry.overflow<=1,'Greeting overflow at '+width+'px for '+name);
    };
    await checkGreeting('Alex Lee');
    assert.equal(await get(width===1440?'#menuInitials':'#mobileInitials'),'AL');
    assert(!await page.isVisible('#logoutBtn'));
    await snap('Home');await open();await snap('Profile');
    assert.equal(await get('#profileEmail'),email);
    assert.equal(await page.locator('#profileEmail').getAttribute('contenteditable'),null);
    await click('#spaceAbout summary');assert.match(await get('#spaceAbout'),/v4.7/);
    await page.locator('#profileDialog').evaluate(d=>d.scrollTop=d.scrollHeight);
    await snap('Tools');
    await click('#spaceAbout summary');
    await click('#spaceReset');await page.waitForSelector('#spaceResetStatus:not(:empty)');
    assert.match(await get('#spaceResetStatus'),/inbox/);
    assert.equal(await page.evaluate(()=>resetRecipient),email);
    await click('#spaceReset');assert.equal(await page.evaluate(()=>mailCalls),1);
    assert.match(await get('#spaceResetStatus'),/wait a minute/);
    for(const type of ['csv','json','pdf']){
      const [result]=await Promise.all([page.waitForEvent(type==='pdf'?'popup':'download'),click('[data-report='+type+']')]);
      if(type==='pdf'){assert.match(await result.innerText('body'),/Paper/);await result.close()}
      else assert.match(fs.readFileSync(await result.path(),'utf8'),/Paper/);
    }
    await click('[data-surface=pearl]');await click('#spaceMotion');
    assert(await page.evaluate(()=>document.documentElement.matches('[data-still][data-pearl]')));
    for(const [name,label] of [
      ['Alexandra Meera Chandrasekaran Ramanathan','Long'],
      ['A'.repeat(80),'Unbroken'],
      ['Alex Lee Jr.',null]
    ]){
      await fill('#profileName',name);await click('#profileSave');
      await page.waitForSelector('#profileDialog',{state:'hidden'});
      await checkGreeting(name);
      if(label){await page.evaluate(()=>window.scrollTo(0,0));await snap(label)}
      await open();
    }
    await fill('#profileName','Maya Rao');await click('#profileSave');
    await page.waitForSelector('#toast.show');assert.match(await get('#toast'),/saved/);
    await checkGreeting('Maya Rao');
    assert.equal(await get(width===1440?'#menuInitials':'#mobileInitials'),'MR');
    await open();await click('#spaceFeedback');await page.waitForSelector('#feedbackForm');await click('#closePanel');
    await click('#logoutBtn');await gate();assert(!await page.evaluate(()=>document.documentElement.matches('[data-still],[data-pearl]')));
    await login('second@example.invalid');await page.waitForSelector('#homeView');await open();
    assert.equal(await get('#profileEmail'),'second@example.invalid');
    await checkGreeting('Alex Lee');
    assert(!await page.isChecked('#spaceMotion'));assert.equal(await page.getAttribute('[data-surface=aurora]','aria-pressed'),'true');
    await click('#logoutBtn');await gate();await login();await page.waitForSelector('#homeView');await open();
    assert(await page.isChecked('#spaceMotion'));assert.equal(await page.getAttribute('[data-surface=pearl]','aria-pressed'),'true');
    assert.equal(await page.inputValue('#profileName'),'Maya Rao');
    await click('[data-surface=aurora]');await click('#spaceMotion');await click('#profileCancel');
    await click('#logoutBtn');await gate();await login('legacy@example.invalid');await page.waitForSelector('#profileDialog[open]');
    assert(!await page.isVisible('#spaceTools'));await snap('Setup');await click('#profileCancel');await gate();
    await page.goto(url+'?demo=1');await page.waitForSelector('#homeView');await open();
    assert(!await page.isVisible('#spaceReset'));assert(!await page.isVisible('[data-report=json]'));assert(!await page.isVisible('#logoutBtn'));
    await click('#spaceMotion');await click('#spaceFeedback');assert.match(await get('.notebook'),/Login to submit/);
    await page.reload();await page.waitForSelector('#homeView');await open();assert(!await page.isChecked('#spaceMotion'));
    assert.deepEqual(errors,[]);console.log(width,'Personal Space actions and isolated preferences OK');await page.close();return;
  }
  if(process.argv.includes('--gateway')){
    await page.setViewportSize({width,height:width===1440?960:844});
    const snap=async label=>{
      await page.waitForTimeout(1150);
      await page.screenshot({path:'screens/'+label+'-'+width+'.png'});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflow '+width);
    };
    await page.goto(url);await gate();await snap('Login');
    assert(await page.locator('#tryDemo').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
    await click('#signUpTab');await snap('Register');
    assert(await page.isVisible('#authName'));
    await click('#signInTab');await click('#forgotPassword');await snap('Recovery');
    await page.goto(url+'?case=example#type=recovery&access_token=fiction-access&refresh_token=fiction-refresh');
    await page.waitForSelector('#newPassword');await snap('Reset');
    assert.deepEqual(errors,[]);await page.close();return;
  }
  if(process.argv.includes('--studio')){
    await page.setViewportSize({width,height:width===1440?960:844});
    await page.goto(url+'?demo=1');await page.waitForSelector('#homeView');
    const snap=async label=>{
      await page.waitForTimeout(800);
      await page.screenshot({path:'screens/'+label+'-'+width+'.png'});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflow at '+width);
    };
    await snap('Home');
    await click('#studyRing');assert.equal(await get('#studyPercent'),'33%');
    await click('#pickLearn');assert.equal(await get('#studyPercent'),'0%');
    await click('#pickReviews');assert.equal(await page.getAttribute('#pickReviews','aria-pressed'),'true');
    await click('#pickLearn');
    await click('[data-page=portfolio]');await snap('Portfolio');
    await click('#holdingsBody tr:first-child summary');await page.locator('.holdings').evaluate(el=>el.scrollIntoView({block:'start'}));await snap('Positions');
    await click('[data-page=learn]');await snap('Learn');
    await click('[data-page=home]');await click('#homeReviews button:first-child');
    await click('#tab-financials');
    await page.locator('#researchDetail').evaluate(el=>el.scrollIntoView({block:'start'}));
    await snap('Research');assert.deepEqual(errors,[]);
    await page.close();return;
  }
  if(process.argv.includes('--profiles')){
    const open=async()=>{
      if(width<=800)await click('#menuToggle');
      await click('#openProfile');
      await page.waitForSelector('#profileDialog[open]');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    };
    const save=async value=>{await fill('#profileName',value);await click('#profileSave')};
    await page.goto(url);await gate();
    await click('#signUpTab');
    assert(await page.locator('#authName').evaluate(el=>el.required && !el.disabled));
    await fill('#authName','   ');await login('new@example.invalid');
    assert.equal(await page.evaluate(()=>window.registration),undefined);
    assert.match(await get('#authMessage'),/Enter a name/);
    await fill('#authName','   Dhanush Kumar   ');await click('#authSubmit');
    assert.deepEqual(await page.evaluate(()=>registration),{display_name:'Dhanush Kumar'});
    await login('new@example.invalid');await page.waitForSelector('#homeView');
    assert.match(await get('#homeTitle'),/Dhanush Kumar/);
    await open();
    assert.equal(await get('#profileEmail'),'new@example.invalid');
    assert.equal(await get('#profileAvatar'),'DK');
    await save('  ');assert.match(await get('#profileError'),/Enter a name/);
    await save('  Mira <b>R</b>  ');
    assert.match(await get('#homeTitle'),/Mira <b>R<\/b>/);
    assert.equal(await page.locator('#homeTitle b').count(),0);
    await click('#logoutBtn');await gate();
    assert.equal(await page.inputValue('#profileName'),'');
    assert.equal(await get('#profileEmail'),'');
    await login('new@example.invalid');await page.waitForSelector('#homeView');
    assert.match(await get('#homeTitle'),/Mira/);
    await click('#logoutBtn');await gate();
    const previous=await page.evaluate(()=>reads.length);
    await login('legacy@example.invalid');await page.waitForSelector('#profileDialog[open]');
    await page.keyboard.press('Escape');
    assert(await page.isVisible('#profileDialog'));assert(!await page.isVisible('.shell'));
    assert.equal(await page.inputValue('#profileName'),'');
    assert.equal(await get('#profileEmail'),'legacy@example.invalid');
    await page.evaluate(()=>window.failProfile=true);
    await save('Anu');assert.match(await get('#profileError'),/try again/);
    assert.equal(await page.inputValue('#profileName'),'Anu');
    assert.equal(await page.evaluate(()=>reads.length),previous);
    await page.evaluate(()=>window.failProfile=false);
    await click('#profileSave');await page.waitForSelector('#homeView');
    assert.match(await get('#homeTitle'),/Anu/);
    await click('#logoutBtn');await gate();
    await login('legacy@example.invalid');await page.waitForSelector('#homeView');
    assert.match(await get('#homeTitle'),/Anu/);
    await click('#logoutBtn');await gate();
    await login('legacy2@example.invalid');await click('#profileCancel');await gate();
    assert(!await page.isVisible('.shell'));
    await page.goto(url+'?demo=1');await page.waitForSelector('#homeView');
    assert.match(await get('#homeTitle'),/Maya Rao/);
    await open();await save('Demo visitor');
    assert.match(await get('#homeTitle'),/Demo visitor/);
    await page.reload();await page.waitForSelector('#homeView');
    assert.match(await get('#homeTitle'),/Maya Rao/);
    assert.deepEqual(errors,[]);
    console.log(width,'registration, setup, isolation, persistence, editing and demo OK');
    await page.close();return;
  }
  if(process.argv.includes('--book')){
    await page.goto(url+'?demo=1');await page.waitForSelector('#homeView');
    await click('#homeReviews button:first-child');
    assert.match(await get('#researchDetail'),/Reed & Vale/);
    await click('#tab-overview');await page.keyboard.press('ArrowRight');
    assert.equal(await page.getAttribute('#tab-financials','aria-selected'),'true');
    assert.equal(await page.locator('[data-metric=roe] .book-mini circle').count(),2);
    assert.match(await get('[data-metric=roe] strong'),/^18$/);
    assert.equal(await page.locator('.unrecorded strong').first().textContent(),'Not recorded');
    if(width<800){
      await page.evaluate(()=>document.querySelector('.book-sources').scrollIntoView({block:'end'}));
      assert(Math.abs((await page.locator('.book-controls').boundingBox()).y)<2);
      await click('#bookReview');
      assert((await page.locator('#reviewForm select').first().boundingBox()).y>=100);
      await click('#bookReview');
      await page.evaluate(()=>document.querySelector('.book-sources').scrollIntoView({block:'end'}));
    }
    await click('#tab-valuation');assert(await page.isVisible('[data-metric=pe]'));
    if(width<800)assert((await page.locator('#page-valuation').boundingBox()).y>=100);
    await click('#bookReview');await fill('#reviewForm textarea','Draft');
    await click('#tab-thesis');assert.equal(await page.inputValue('#reviewForm textarea'),'Draft');
    await click('#bookReview');await click('#tab-history');
    await click('.book-line [data-kind=Review] summary');
    assert.equal(await page.locator('.book-line > li').count(),3);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);
    await click('#exportResearch');await page.waitForSelector('dialog[open]');await page.keyboard.press('Escape');
    await page.emulateMedia({reducedMotion:'reduce'});
    await click('#deleteResearchBtn');
    assert.equal(await page.locator('#researchList [data-case]').count(),2);
    await click('#researchList [data-case]:first-child');await click('#tab-financials');
    assert.equal(await page.locator('.book-mini').count(),0);
    assert.deepEqual(errors,[]);
    console.log(width,'notebook tabs, ratios, review draft and history OK');await page.close();return;
  }
  if(process.argv.includes('--journey')){
    const nav=name=>click('[data-page="'+name+'"]');
    const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.goto(url+'?demo=1');await page.waitForSelector('#homeView');await fit();
    assert.equal(await get('#nextTitle'),'Start From Zero');
    assert.equal(await get('#reviewCount'),'1 of 3 companies reviewed');
    assert.equal(await page.getAttribute('#lessonArc','stroke-dashoffset'),'100');
    await nav('portfolio');await fit();
    const totalBefore=await get('#totalValue');
    await click('#legend button:first-child');
    assert.equal(await page.getAttribute('#legend button:first-child','aria-pressed'),'true');
    assert.equal(await page.locator('#donut .arc:not(.muted-slice)').count(),1);
    await click('#holdingsBody tr:first-child summary');await fit();
    assert(await page.isVisible('.position-note[open] div'));
    assert.equal(await get('#totalValue'),totalBefore);
    await nav('home');
    assert.equal(await get('#homeValue'),await get('#totalValue'));
    assert.equal(await page.locator('#homeReviews button').count(),3);
    if(width<=800){
      await click('#menuToggle');
      assert(await page.isVisible('#exitDemo'));
      await page.keyboard.press('Escape');
      assert(!await page.isVisible('#exitDemo'));
      assert.equal(await page.evaluate(()=>document.activeElement.id),'menuToggle');
    }
    await click('#homeReviews button:first-child');
    assert.match(await get('#researchDetail'),/Reed & Vale/);
    assert(!await page.isVisible('#welcomeSteps'));
    await nav('home');await click('#nextAction');
    assert.match(await get('#zeroHeading'),/Owning a share/);
    await click('[data-answer="1"]');await nav('home');
    assert.equal(await get('#studyPercent'),'0%');
    await click('#nextAction');await click('[data-answer="0"]');await nav('home');
    assert.equal(await get('#studyPercent'),'20%');
    assert.equal(await page.getAttribute('#lessonArc','stroke-dashoffset'),'80');
    await click('#nextAction');assert.match(await get('#zeroHeading'),/Price vs value/);
    await nav('learn');await fit();
    assert.equal(await page.locator('#lessonRoad [data-stage=Completed]').count(),1);
    assert.equal(await page.locator('#lessonRoad [data-stage=Current]').count(),1);
    assert.equal(await page.locator('#lessonRoad button:disabled').count(),3);
    await nav('portfolio');await fit();assert(!await page.isVisible('#welcomeSteps'));
    assert.deepEqual(await page.evaluate(()=>reads),[]);
    await page.goto(url);await login('second@example.invalid');
    await page.waitForSelector('#homeView');
    assert.equal(await get('#homeValue'),'No holdings yet');
    assert.equal(await get('#studyPercent'),'0%');
    assert.doesNotMatch(await get('#homeReviews'),/Reed/);
    await click('#logoutBtn');
    await page.evaluate(()=>localStorage.setItem('fieldnote-zero-v1:tester',JSON.stringify({done:5,i:4,picks:[1,1,1]})));
    await login();await page.waitForSelector('#homeView');
    assert.equal(await get('#studyPercent'),'100%');
    await click('#nextAction');assert(await page.isVisible('#arQuiz'));await click('#closePanel');
    assert.equal(await page.locator('#lessonRoad [data-stage=Completed]').count(),5);
    await click('#logoutBtn');await login('second@example.invalid');await page.waitForSelector('#homeView');
    assert.equal(await get('#studyPercent'),'0%');
    assert.deepEqual(errors,[]);
    console.log(width,'Home, review routing, lesson resume, completion and account isolation OK');
    await page.close();return;
  }
  if(process.argv.includes('--workspace')){
    await page.emulateMedia({reducedMotion:'reduce'});
    const stable=async()=>{
      assert.equal(await page.evaluate(()=>document.getAnimations().length),0);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    };
    await page.goto(url);
    await stable();
    assert(await page.locator('#tryDemo').evaluate(el=>el.getBoundingClientRect().bottom<innerHeight));
    await click('#signUpTab');await stable();
    await click('#signInTab');await click('#forgotPassword');await stable();
    await page.goto(url+'?demo=1');await stable();
    await click('[data-start=portfolio]');await stable();
    assert.match(await get('#gainValue'),/^\+₹1,050\.00/);
    assert.match(await get('#gainPct'),/Gain/);
    assert.match(await get('#todayPct'),/Gain/);
    assert.equal(await page.getAttribute('[data-page=portfolio]','aria-current'),'page');
    if(width===360)assert.equal(await page.locator('#mainMenu').evaluate(n=>getComputedStyle(n).position),'fixed');
    await click('#backupBtn');await stable();
    await page.keyboard.press('Escape');assert(!await page.isVisible('#exportMenu'));
    await click('#addBtn');
    await page.focus('#modal .dismiss');await page.keyboard.press('Shift+Tab');
    assert(await page.evaluate(()=>document.activeElement.closest('#modal')!==null));
    await page.keyboard.press('Escape');assert(!await page.isVisible('#modal'));
    await click('[data-page=research]');await click('#beginner');
    const completed=async()=>page.locator('#guide progress').evaluate(n=>n.value);
    assert.equal(await completed(),0);
    await fill('#rCompany','Example Coffee');
    await click('#researchForm [type=submit]');await stable();
    assert.equal(await completed(),1);
    await click('#back');
    assert.equal(await page.inputValue('#rCompany'),'Example Coffee');
    await click('#cancelResearchBtn');
    await click('[data-page=learn]');await click('#zeroOpen');
    await click('[data-answer="1"]');assert.equal(await page.getAttribute('#zeroBar','value'),'0');
    await click('[data-answer="0"]');assert.equal(await page.getAttribute('#zeroBar','value'),'1');
    await stable();
    await click('#feedback');assert.match(await get('.notebook'),/Login to submit/);
    await click('#closePanel');await stable();
    await page.goto(url);await login();await page.waitForSelector('.shell');
    await click('#feedback');assert(await page.isVisible('#feedbackForm'));
    await click('#closePanel');await click('#logoutBtn');await gate();
    assert.deepEqual(errors,[]);
    console.log(width,'reduced motion, demo, guided progress, keyboard and feedback OK');
    await page.close();return;
  }
  if(process.argv.includes('--annual-report')){
    const nav=async dest=>{
      
      await click('#mainMenu [data-page="'+dest+'"]');
    };
    for(const demo of [true,false]){
      await page.goto(url+(demo?'?demo=1':'#rainbell-report'));
      if(!demo)await login();
      await page.waitForSelector('.shell');
      assert(!await page.isVisible('#researchModal'));
      await nav('learn');
      await click('#firstGuide summary');
      await click('#readReport');
      assert.equal(await page.locator('.ar-sheet').count(),3);
      assert.equal(await page.locator('.ar-find').count(),6);
      assert(await page.locator('.notebook').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await click('[data-jump-ar="#arQuiz"]');
      assert(await page.locator('#arQuiz').evaluate(el=>el.getBoundingClientRect().top<innerHeight));
      await click('#arQuiz [data-jump-ar]');
      assert(await page.locator('.ar-cover').evaluate(el=>el.getBoundingClientRect().top<innerHeight));
      await click('#closePanel');
      await nav('research');
      await click('#beginner');
      await fill('#rCompany','Untouched example');
      await click('#researchForm [type=submit]');
      await fill('#rRevenue',731);
      const before=await state();
      await click('#reportHelp');
      const check='#arQuiz button[type=submit]';
      await click(check);
      assert(!await page.isVisible('#arTransfer a'));
      const figures={revenue:1,netProfit:0.2,eps:20,borrowings:0.3,operatingCashFlow:0.1};
      for(const [k,v] of Object.entries(figures))await fill('#arQuiz [name="'+k+'"]',v);
      await fill('#arQuiz [name=eps]',0.2);
      await click(check);
      assert.match(await get('#arQuiz [role=status]'),/4 of 5/);
      assert(!await page.isVisible('#arTransfer a'));
      await fill('#arQuiz [name=eps]',20);
      await click(check);
      await fill('#arQuiz [name=borrowings]',0.22);
      assert(!await page.isVisible('#arTransfer a'));
      await fill('#arQuiz [name=borrowings]',0.3);
      await click(check);
      const pending=page.context().waitForEvent('page',{timeout:6000});
      await click('#arTransfer a');
      const practice=await pending;
      await practice.waitForSelector('#researchModal.show',{timeout:6000});
      assert.equal(await practice.inputValue('#rCompany'),'Rainbell Coffee');
      assert(!await practice.isVisible('#welcomeSteps'));
      assert.deepEqual(await practice.evaluate(()=>reads),[]);
      assert.equal(await practice.evaluate(()=>typeof FieldnoteAuth),'undefined');
      for(const [k,v] of Object.entries(figures))
        assert.equal(await practice.inputValue('#researchForm [name="'+k+'"]'),String(v));
      for(const k of ['netDebt','referencePrice','pe','revenueGrowth'])
        assert.equal(await practice.inputValue('#researchForm [name="'+k+'"]'),'');
      await practice.click('#researchForm [type=submit]');
      assert(await practice.isVisible('#researchForm [name=eps]'));
      await practice.close();
      await click('#closePanel');
      assert.equal(await page.inputValue('#rRevenue'),'731');
      assert.equal(await page.inputValue('#rCompany'),'Untouched example');
      assert.deepEqual(await state(),before);
      console.log(width,demo?'demo':'account','report, quiz, transfer and isolation OK');
    }
    assert.deepEqual(errors,[]);
    await page.close();return;
  }
  if(process.argv.includes('--starting-points')){
    async function lessons(){
      for(const [i,n] of [0,1,0,1,0].entries()){
        if(i===4)for(let j=0;j<3;j++)await click('[data-pick="'+j+'"][value="1"]');
        await click('[data-answer="'+n+'"]');
        if(i<4)await click('#zeroGo button');
      }
      assert.match(await get('#zeroGo'),/Rainbell Coffee/);
    }
    for(const demo of [true,false])for(const dest of ['learn','research','portfolio']){
      await page.goto(url+(demo?'?demo=1':''));
      await page.evaluate(()=>localStorage.clear());
      await page.reload();
      const address=dest+'@example.invalid';
      if(!demo)await login(address);
      await page.waitForSelector('#welcomeSteps');
      assert.equal(await page.locator('.start-choice').count(),3);
      assert(await page.evaluate(()=>[...document.querySelectorAll('.start-choice')].every(b=>{
        const box=b.getBoundingClientRect();
        return box.left>=0 && box.right<=innerWidth && box.height>=44 && b.scrollWidth<=b.clientWidth+1;
      })));
      await click('[data-start="'+dest+'"]');
      assert(!await page.isVisible('#welcomeSteps'));
      if(dest==='learn'){
        await lessons();
        if(demo)await click('#zeroGo button');
        else {
          const href=await page.getAttribute('#zeroGo a','href');
          assert.equal(href,'?demo=1#coffee-111');
          assert.equal((await state()).researchRecords.length,0);
          await page.goto(url+href);
          assert(!await page.isVisible('#welcomeSteps'));
        }
      }
      if(dest==='portfolio'){
        assert(await page.isVisible('#portfolioView'));
        assert.equal((await state()).holdings.length,demo?2:0);
      }else{
        await page.waitForSelector('#researchModal.show');
        assert.equal(await page.inputValue('#rCompany'),demo||dest==='learn'?'Rainbell Coffee':'');
        if(dest==='learn')assert(await page.inputValue('[name=whySelected]'));
      }
      if(demo){
        assert.deepEqual(await page.evaluate(()=>reads),[]);
        assert.equal(await page.evaluate(()=>typeof FieldnoteAuth),'undefined');
      }
      await page.goto(url+(demo?'?demo=1':''));
      if(!demo)await login(address);
      await page.waitForSelector('.shell');
      assert(!await page.isVisible('#welcomeSteps'));
      console.log(width,demo?'demo':'account',dest,'and return OK');
    }
    assert.deepEqual(errors,[]);
    await page.close();return;
  }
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
    await fill('#authName','  Alex Lee  ');await login(address);
    assert.deepEqual(await page.evaluate(()=>registration),{display_name:'Alex Lee'});
    assert.match(await get('#authMessage'),/confirm your account|Account created/);
    assert.equal(await page.inputValue('#authPassword'),'');
    assert(!await page.isVisible('.shell'));
  }
  assert.deepEqual(await page.evaluate(()=>reads),[]);
  await page.goto(url+'?confirmation=1#access_token=fake&refresh_token=fake&type=signup');await gate();
  assert.equal(page.url(),url+'?confirmation=1');
  assert.deepEqual(await page.evaluate(()=>[logins,reads]),[0,[]]);
  const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  let receipt;
  for(const name of ['known','unknown','limit','offline']){
    await page.reload();
    await fill('#authPassword','test-password');
    await click('#forgotPassword');
    await fits();
    assert.equal(await page.inputValue('#authPassword'),'');
    await fill('#resetEmail',name+'@example.invalid');
    await click('#requestReset button');
    assert.equal(await page.evaluate(()=>destination),'https://fieldnote45.github.io/portfolio-tracker/');
    const message=await get('#authMessage');
    if(name==='offline')assert.match(message,/connection/);
    else {
      assert.match(message,/If this address/);
      receipt??=message;
      assert.equal(message,receipt);
    }
    await click('#requestReset button');
    assert.equal(await page.evaluate(()=>mailCalls),1);
    await click('#returnLogin');
    await gate();
  }
  const valid='#type=recovery&access_token=fiction-access&refresh_token=fiction-refresh';
  const openLink=async hash=>{
    await page.goto(url+'?case='+ ++sequence+hash);
    assert(!page.url().includes('#'));
    assert(!await page.isVisible('.shell'));
    assert.deepEqual(await page.evaluate(()=>[logins,reads]),[0,[]]);
  };
  let sequence=0;
  for(const link of ['#error=access_denied&error_code=otp_expired','#type=recovery',
      valid+'&type=signup',valid+'&expires_at=1',valid.replace('fiction-access','bad'),
      valid.replace('fiction-refresh','wrong'),valid.replace('recovery','invite'),
      '&code=invalid', '&access_token=fiction-access']){
    await openLink(link);
    await gate();
    assert.match(await get('#authMessage'),/invalid or has expired/);
    assert(!/access_token|code=/.test(page.url()));
    assert(!await page.isVisible('#newPassword'));
  }
  await page.evaluate(()=>localStorage.setItem('fieldnote-remembered-email-v1','prior@example.invalid'));
  await openLink(valid);
  await page.waitForSelector('#newPassword');
  await fits();
  assert.match(await get('#resetIdentity'),/reset@example.invalid/);
  assert.deepEqual(await page.evaluate(()=>resetOptions),{storageKey:'fieldnote-recovery',
    persistSession:false,autoRefreshToken:false,detectSessionInUrl:false});
  await fill('#newPassword','fiction-new-password');
  await page.reload();
  await gate('prior@example.invalid');
  assert.equal(await page.inputValue('#newPassword'),'');
  assert.equal(await page.evaluate(()=>window.resetOptions),undefined);
  await openLink(valid);
  await click('#returnLogin');
  await gate('prior@example.invalid');
  assert.equal(await page.evaluate(()=>resetSignOut),'local');
  const update=async (password,confirm=password)=>{
    await fill('#newPassword',password);
    await fill('#confirmPassword',confirm);
    await click('#changePassword button');
  };
  for(const password of ['expired-pass','offline-pass']){
    await openLink(valid);
    await update(password);
    await gate('prior@example.invalid');
    assert.match(await get('#authMessage'),/expired|Could not confirm/);
  }
  await openLink(valid);
  await update('fiction-new-password','not-a-match');
  assert.match(await get('#authMessage'),/do not match/);
  assert.equal(await page.evaluate(()=>window.updates),undefined);
  await update('weak-pass');
  assert.match(await get('#authMessage'),/stronger/);
  await update('fiction-new-password');
  await gate('prior@example.invalid');
  assert.match(await get('#authMessage'),/Password updated/);
  assert.equal(await page.inputValue('#newPassword'),'');
  assert.deepEqual(await page.evaluate(()=>[logins,reads,resetSignOut,updates]),[0,[],'local',2]);
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),/fiction-|reset@example/);
  await page.uncheck(remember);
  await login('second@example.invalid');
  await page.waitForSelector('.shell');
  assert.deepEqual(await page.evaluate(()=>reads),['second']);
  await click('#logoutBtn');await gate();
  await page.goto(url);
  console.log(width,'recovery, errors, isolation and explicit sign-in OK');
  console.log(width,'legacy session, reload, remember email, signup and verification OK');
  await fill('#authEmail','tester@example.invalid');await fill('#authPassword','fictional123');await click('#authSubmit');
  await page.waitForSelector('.shell');await click('[data-page=portfolio]');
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
  await click('#tab-thesis');
  assert.match(await get('#progressBody'),/Profit increased/);
  await click('#bookReview');
  await page.selectOption('#reviewForm [name=interval]','30');await fill('#reviewForm textarea','Check evidence');await click('#reviewForm button');
  const record=(await state()).researchRecords[0];
  assert.equal(record.versions[0].products,'Loans');assert.equal(record.versions[0].scenarios.eps,10);
  assert.equal(record.nextReviewAt,require('../notebook').nextDate(record.reviews[0].reviewedAt,30));
  await click('#bookReview');
  await page.selectOption('#reviewForm [name=outcome]','Thesis invalidated');await fill('#reviewForm textarea','Evidence changed');await click('#reviewForm button');
  assert.equal((await state()).researchRecords[0].nextReviewAt,null);
  await click('#newResearchBtn');await fill('#rCompany','Quill Bank');await fill('#rSector','Banks');await fill('[name=reportingPeriod]','FY2026');await fill('[name=pe]',19);await fill('#valuationDate','2026-02-02');await fill('#rWhy','Second thesis');await next();
  await click('#peerDetail');await page.selectOption('#peer2','0');assert.match(await get('#peerTable'),/Incomparable/);
  await page.selectOption('#peer2','1');assert.doesNotMatch(await get('#peerTable'),/Debt-to-equity/);assert.match(await get('#peerTable'),/13/);assert.match(await get('#peerTable'),/17/);
  await page.selectOption('#peer3','1');assert.match(await get('#peerTable'),/distinct/);
  await click('#closePanel');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await click('#tab-valuation');await click('#savedModel');
  for(const [k,v] of Object.entries({eps:5,years:5,g0:-5,g1:2,g2:8,m0:10,m1:12,m2:14}))await fill('#assume-'+k,v);
  await click('#attach');
  assert.equal((await state()).researchRecords[1].versions.length,2);
  await click('#tab-history');await click('#researchDetail details.journal summary');
  assert.match(await get('#researchDetail details.journal'),/Second thesis/);
  await nav('portfolio');await page.waitForSelector('#holdingsBody tr');
  await page.waitForTimeout(650);
  assert.equal(await page.evaluate(()=>saved.research_records[0].reviews.length),2);
  await click('#logoutBtn');await gate();
  assert.equal((await state()).researchRecords.length,0);
  await page.evaluate(()=>{saved.holdings[0].price=null;});
  await login();
  await page.waitForSelector('.shell');await click('[data-page=portfolio]');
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
  try{for(const width of process.argv.includes('--space')||process.argv.includes('--gateway')?[1440,768,360,390,320]:(process.argv.includes('--studio')||process.argv.includes('--profiles')||process.argv.includes('--book')||process.argv.includes('--journey'))?[1440,360,390]:process.argv.includes('--workspace')?[1366,360,390]:((process.argv.includes('--starting-points')||process.argv.includes('--annual-report'))?[1280,375,320]:[1280,375,360]))await run(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
