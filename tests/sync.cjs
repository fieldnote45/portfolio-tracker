const assert=require('node:assert/strict');
function verify(name,r){
  
  assert.deepEqual(r.errors||[],[]);
  switch(name){
    case 'immediateSignout':assert.equal(r.after,12000);break;
    case 'quickReload':assert.equal(r.after,1);break;
    case 'offline':assert.equal(r.after,13000);break;
    case 'slowWrite':assert.equal(r.cloud,12000);break;
    case 'twoTabs':assert.equal(r.after,1);assert.equal(r.local,1);assert.match(r.msg,/paused|newer/i);break;
    case 'corruptedBackup':assert.equal(r.cache[0].qty,10000);assert.equal(r.cloud[0].qty,10000);break;
    case 'oldBackup':assert.equal(r.after,1);assert.equal(r.dialogs.length,1);break;
  }
}
const {chromium}=require('playwright'),path=require('node:path');
const launch=()=>chromium.launch({channel:'chrome',args:['--disable-crashpad-for-testing','--disable-gpu']});
const fixture=enabled=>{window.FIELDNOTE_QUOTES_AUTHORIZED=enabled;window.FIELDNOTE_SUPABASE_URL='https://qa.invalid';
  window.FIELDNOTE_SUPABASE_PUBLISHABLE_KEY='fiction';
  window.supabase={createClient(){return {auth:{
    onAuthStateChange(fn){window.listener=fn;fn('INITIAL_SESSION',null)},
    async getSession(){return {data:{session:window.mockSession}}},
    async signInWithPassword({email}){const user={id:email.split('@')[0],email,user_metadata:{display_name:'Test Investor'}};window.mockSession={user,access_token:'fictional-session'};window.listener('SIGNED_IN',{user});return {data:{user,session:{user}}}},
    async signOut(){window.mockSession=null;window.listener('SIGNED_OUT',null);return {}}
  },from(){return {select(){return this},eq(k,v){this[k]=v;return this},is(k,v){return this.eq(k,v)},update(row){this.payload=row;return this},insert(row){this.newRow=true;return this.update(row)},async maybeSingle(){
    if(!this.payload)return {data:await readFixture(this.user_id)};
    return writeFixture({user_id:this.user_id,...this.payload},this.newRow?false:this.updated_at)
  }}},
  functions:{invoke:async()=>window.facts?{data:window.facts}:{error:{message:'No data'}}}
  }}};
};
const empty=()=>({holdings:[],research_records:[],snapshots:[]});
const cash=(qty=10000)=>({type:'Cash',qty,price:1,cost:1,id:'cash',name:'Cash drawer',symbol:''});
const stock=()=>({id:'paper',name:'Paper',symbol:'PAPER.NS',qty:100,price:100,cost:90,type:'Stock'});
const row=(holdings=[cash()])=>({...empty(),holdings,snapshots:[{date:new Date(Date.now()-4*86400000).toISOString().slice(0,10),tracked:true,flows:[],value:10000}]});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const clone=x=>structuredClone(x);
const root='https://qa.invalid/';
async function make(browser,opts={}){
  const {width=1280,db={a:row(),b:empty()},ctx=await browser.newContext({viewport:{width,height:860},timezoneId:'Asia/Kolkata',serviceWorkers:'block'})}=opts;
  const page=await ctx.newPage();const events=[],errors=[],dialogs=[],reqs=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',async d=>{dialogs.push(d.message());if(opts.cancel)await d.dismiss();else await d.accept()});
  page.setDefaultTimeout(3200);
  await page.exposeFunction('readFixture',id=>{events.push(['read',id]);return clone(db[id]??null)});
  await page.exposeFunction('writeFixture',async (r,expected)=>{
    const id=r.user_id;events.push(['write',id,r.holdings?.[0]?.qty,r.research_records?.length]);if(opts.delay)await pause(opts.delay(r));if(opts.localOnly&&'research_records' in r)return {error:{code:'42703',message:'research_records missing'}};
    if(opts.fail)return {error:{message:'Offline'}};
    if(expected===false?db[id]:(db[id]?.updated_at??null)!==expected)return {data:null};
    db[id]=clone(r);return {data:{updated_at:r.updated_at}};
  });
  await page.route('**/*',async route=>{
    const url=route.request().url(),file=url.slice(root.length).split('?')[0];
    if(url===root+'supabase-config.js')return route.fulfill({contentType:'application/javascript',body:'('+fixture.toString()+')('+(opts.authorized!==false)+');'});
    if(url.startsWith(root)&&/^(index.html|quotes.js|habits.js|demo.js|studio.css|studio.js|notebook.js|research-tools.js|auth.js|fieldnote-mark.webp|valley.svg)$/.test(file))return route.fulfill({path:path.join(__dirname,'..',file)});
    if(url.includes('finance.yahoo')||url.includes('proxy.cors.dev')){reqs.push(url);if(opts.market)return opts.market(route);return route.fulfill({json:{quotes:[]}})}
    return route.abort();
  });
  const click=s=>page.click(s),fill=(s,t)=>page.fill(s,String(t)),get=s=>page.innerText(s),select=(s,v)=>page.selectOption(s,v);
  const login=async(id='a')=>{await fill('#authEmail',id+'@example.invalid');await fill('#authPassword','fake1234567');await click('#authSubmit');await page.waitForSelector('.shell')};
  const logout=async()=>{if(await page.isVisible('#menuToggle'))await click('#menuToggle');await click('#openProfile');await click('#logoutBtn');await page.waitForSelector('#authGate')};
  const nav=async name=>{await click('[data-page='+name+']')};
  const change=async qty=>{if(!await page.isVisible('#portfolioView'))await nav('portfolio');await click('[data-edit=cash]');await fill('#quantity',qty);await click('#holdingForm [type=submit]')};
  const state=()=>page.evaluate(()=>FieldnoteApp.getState());
  const loc=(id='a')=>page.evaluate(id=>JSON.parse(localStorage.getItem('fieldnote-portfolio-v1:'+id)),id);
  const submit=()=>click('#researchForm [type=submit]');
  const research=async (name,status='Active research')=>{await click('#newResearchBtn');await fill('#rCompany',name);await select('#rStatus',status);await fill('#rWhy','Study sales');await submit()};
  const go=()=>page.goto(root+'index.html'+(opts.demo?'?demo=1':''));
  await go();
  return {page,events,errors,dialogs,reqs,db,ctx,click,fill,get,select,login,logout,nav,change,state,loc,submit,research,go,close:()=>ctx.close()};
}
const suite=async tests=>{const browser=await launch();try{for(const [name,fn] of Object.entries(tests)){try{const result=await fn(browser);console.log(name,JSON.stringify(result));verify(name,result||{})}catch(e){process.exitCode=1;console.error(name,String(e).slice(0,380),e.stack.split('\n').filter(l=>l.includes('.cjs')).slice(-2))}}}finally{await browser.close()}};
const qty=r=>r?.holdings?.[0]?.qty;
module.exports={launch,make,row,stock,cash,empty};
const upload=(x,content)=>x.page.setInputFiles('#fileInput',{name:'fiction.json',mimeType:'application/json',
  buffer:Buffer.from(typeof content==='string'?content:JSON.stringify(content))});
const copies=async x=>clone({ui:await x.state(),cache:await x.loc(),db:x.db});
if(require.main===module)suite({
  async welcome(b){
    const x=await make(b,{width:390,db:{a:empty(),b:empty(),c:empty(),d:empty()}});
    const {page,login,logout,click}=x;
    assert.match(await page.textContent('#authGate .intro p'),/Learn to invest.*Understand businesses.*Build your own conviction/s);
    assert.ok(await page.isVisible('#tryDemo'));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await click('#authModeSwitch');
    assert.ok(await page.isVisible('#authName:focus'));
    await click('#authModeSwitch');
    await login();
    assert.ok(await page.isVisible('#welcomeSteps'));
    await page.focus('#dismissWelcome');
    await page.keyboard.press('Enter');
    await logout();
    await login();
    assert.equal(await page.isVisible('#welcomeSteps'),false);
    for(const [id,action,target,cancel] of [
      ['b','research','#guide','#cancelResearchBtn'],
      ['c','portfolio','#holdingForm','#cancelBtn'],
      ['d','learn','#zeroHeading:focus']
    ]){
      await logout();
      await login(id);
      assert.ok(await page.isVisible('#welcomeSteps'));
      await click('[data-start='+action+']');
      if(action==='portfolio'){
        assert(await page.isVisible('#portfolioView'));
        assert(await page.isVisible('#addBtn:focus'));
        await click('#addBtn');
      }
      assert.ok(await page.isVisible(target),target);
      if(cancel)await click(cancel);
      assert.equal(await page.isVisible('#welcomeSteps'),false);
      const state=await x.state();
      assert.deepEqual(state.researchRecords,[]);
      assert.deepEqual(state.holdings,[]);
    }
    await x.close();
    return {errors:x.errors};
  },
  async spreadsheet(b){
    const sample={...stock(),name:' \t=1,"A"\r\nB',symbol:'  +XYZ',type:'@Fund',price:80,cost:90,qty:2};
    const x=await make(b,{db:{a:row([sample])}});
    await x.login();await x.nav('portfolio');await x.click('#backupBtn');
    const [file]=await Promise.all([x.page.waitForEvent('download'),x.click('[data-export=csv]')]);
    const csv=require('node:fs').readFileSync(await file.path(),'utf8');
    assert(csv.includes("\"' \t=1,\"\"A\"\"\r\nB\",\"'  +XYZ\",\"'@Fund\",2,90,80,160,-20\r\n"));
    assert.equal((await x.state()).holdings[0].name,sample.name);
    await x.close();return {errors:x.errors}
  },
  async banner(b){
    const opts={localOnly:true,width:320},x=await make(b,opts);
    await x.login();await x.nav('research');await x.research('Paper Moon');await x.nav('portfolio');
    const banner=async label=>{
      await x.page.waitForSelector('#backupStatus:has-text("'+label+'")');
      assert.equal(await x.get('#backupStatus'),label);
      assert((await x.get('#syncStatus')).startsWith(label));
      assert(await x.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    };
    await banner('Saved locally');assert.equal((await x.loc()).researchRecords.length,1);
    assert.equal(x.db.a.research_records,undefined);
    await x.logout();opts.localOnly=false;await x.login('b');await x.nav('portfolio');await banner('Synced');
    await x.ctx.setOffline(true);await banner('Offline/failed');
    await x.ctx.setOffline(false);await banner('Synced');
    await x.logout();assert.equal(await x.page.textContent('#backupStatus'),'');
    await x.close();return {errors:x.errors}
  },
  async switchDuringRestore(b){
    const x=await make(b);await x.login();
    await x.page.evaluate(()=>{
      const original=File.prototype.text;
      File.prototype.text=async function(){
        const text=await original.call(this);
        return new Promise(resolve=>{window.finishRead=()=>resolve(text)});
      };
    });
    await upload(x,{holdings:[cash(123)],snapshots:[]});
    await x.page.waitForFunction(()=>!!window.finishRead);
    await x.logout();await x.login('b');const before=await copies(x);
    await x.page.evaluate(()=>window.finishRead());await pause(500);
    assert.deepEqual(await copies(x),before);assert.deepEqual(x.dialogs,[]);
    await x.close();return {errors:x.errors}
  },
  async immediateSignout(b){
    const x=await make(b);await x.login();await x.change(12000);const shown=await x.get('#totalValue');await x.logout();const cached=qty(await x.loc());await x.login();return {shown,cached,after:qty(await x.state()),events:x.events,errors:x.errors};
  },
  async quickReload(b){
    const x=await make(b);await x.login();await x.nav('research');await x.research('Mock ABC');const cached=(await x.loc()).researchRecords.length;await x.page.reload();await x.login();
    return {cached,after:(await x.state()).researchRecords.length,events:x.events,errors:x.errors}
  },
  async offline(b){
    let opts={};const x=await make(b,opts);await x.login();opts.fail=true;await x.change(13000);await pause(730);const before=await x.get('#syncStatus');const cache=qty(await x.loc());await x.logout();opts.fail=false;await x.login();return {before,cache,after:qty(await x.state()),cacheAfter:qty(await x.loc()),errors:x.errors};
  },
  async slowWrite(b){
    const x=await make(b,{delay:r=>qty(r)===11000?1800:0});await x.login();await x.change(11000);await pause(600);assert.equal(await x.get('#backupStatus'),'Saving');await x.change(12000);await pause(2100);return {ui:qty(await x.state()),cloud:qty(x.db.a),msg:await x.get('#syncStatus'),events:x.events};
  },
  async twoTabs(b){
    let db={a:row()};const x=await make(b,{db}),y=await make(b,{db,ctx:x.ctx});await x.login();await y.login();
    await x.nav('research');await x.research('Fiction Co');await pause(720);const first=db.a.research_records.length;await y.change(12500);await x.page.waitForTimeout(720);
    await y.page.waitForSelector('#syncRecovery button');
    const [file]=await Promise.all([y.page.waitForEvent('download'),y.click('#syncRecovery button')]);
    const recovered=JSON.parse(require('node:fs').readFileSync(await file.path(),'utf8'));
    assert.equal(qty(recovered),12500);
    const msg=await y.get('#syncStatus');assert.equal(await y.get('#backupStatus'),'Conflict');
    await y.logout();await y.login('b');
    assert.equal(await y.page.locator('#syncRecovery button').count(),0);
    await y.logout();await y.login();
    assert.equal((await y.state()).researchRecords.length,1);
    assert.equal(await y.page.locator('#syncRecovery button').count(),1);
    return {first,after:db.a.research_records.length,local:(await x.loc()).researchRecords.length,msg,events:y.events}
  },
  async corruptedBackup(b){
    const x=await make(b);await x.login();await x.nav('research');await x.research('Original');
    await x.nav('portfolio');await x.page.waitForSelector('#backupStatus:has-text("Synced")');
    const before=await copies(x), valid={holdings:[cash(800)],snapshots:[]};
    for(const file of ['{"holdings":','null',{...valid,holdings:[null]},{...valid,holdings:[cash(),cash()]},
      {...valid,snapshots:[{date:'2025-02-30',value:500}]},{...valid,version:999},
      {...valid,researchRecords:[{id:'a',companyName:'Test',versions:[{companyName:'Test',sector:{}}]}]}]){
      await upload(x,file);
      await x.page.waitForFunction(()=>!document.querySelector('#fileInput').files.length);
      assert.deepEqual(await copies(x),before);
    }
    assert.deepEqual(x.dialogs,[]);
    return {toast:await x.get('#toast'),cache:(await x.loc()).holdings,cloud:x.db.a.holdings,errors:x.errors};
  },
  async oldBackup(b){
    let x=await make(b);await x.login();await x.nav('research');await x.research('Fable Paper');await pause(720);let before=x.db.a.research_records.length;await x.nav('portfolio');
    await x.page.setInputFiles('#fileInput',{name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({holdings:[cash(9000)],snapshots:[]}))});await pause(790);assert.equal(qty(x.db.a),9000);return {before,after:x.db.a.research_records.length,dialogs:x.dialogs,toast:await x.get('#toast'),errors:x.errors};
  },
  async signupFirstSave(b){
    const x=await make(b,{db:{}});await x.login();await x.nav('research');await x.research('First entry');await x.logout();
    assert.equal(x.db.a.research_records.length,1);
    return {errors:x.errors}
  },
  async reconnect(b){
    const opts={};const x=await make(b,opts);await x.login();opts.fail=true;
    await x.change(14500);await x.page.waitForSelector('#syncStatus:has-text("Sync failed")');
    assert.equal(await x.get('#backupStatus'),'Offline/failed');
    opts.fail=false;await x.page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await x.page.waitForSelector('#syncStatus:has-text("Synced")');assert.equal(await x.get('#backupStatus'),'Synced');
    assert.equal(qty(x.db.a),14500);
    return {errors:x.errors}
  },
  async cancelBackup(b){
    const x=await make(b,{cancel:true});await x.login();const before=await copies(x);
    await x.page.setInputFiles('#fileInput',{name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(row([cash(555)])))});
    await pause(550);assert.equal(x.dialogs.length,1);assert.deepEqual(await copies(x),before);
    assert.equal(qty(await x.state()),10000);assert.equal(qty(x.db.a),10000);
    return {errors:x.errors}
  },
  async roundTrip(b){
    const x=await make(b);await x.login();await x.nav('research');await x.research('North Paper');
    await x.click('#bookReview');await x.fill('#reviewForm textarea','Mock comment');await x.click('#reviewForm button');await x.nav('portfolio');
    await x.click('#backupBtn');const [f]=await Promise.all([x.page.waitForEvent('download'),x.click('[data-export=json]')]);
    await x.change(18000);await x.page.setInputFiles('#fileInput',await f.path());await pause(650);
    assert.equal(qty(x.db.a),10000);assert.equal(x.db.a.research_records[0].reviews[0].notes,'Mock comment');
    assert.equal(x.dialogs.length,1);return {errors:x.errors}
  },
  async feedbackDelivery(b){
    const x=await make(b,{authorized:false});
    let result=503,requests=[];
    await x.page.route('https://qa.invalid/functions/v1/submit-feedback',async route=>{
      requests.push(route.request().postDataJSON());
      assert.equal(route.request().headers().authorization,'Bearer fictional-session');
      await pause(160);
      await route.fulfill({status:result,json:{saved:result===201}});
    });
    await x.login();await x.click('#feedback');
    const field='#feedbackForm [name=message]',button='#feedbackForm [type=submit]',status='#feedbackForm [role=status]';
    await x.fill(field,'  ');await x.click(button);assert.equal(requests.length,0);
    await x.fill(field,'  Fictional message  ');
    for(const [code,pattern] of [[503,/confirm/],[429,/Too many/],[409,/recently/],[401,/expired/],[201,/received your feedback/]]){
      result=code;
      const count=requests.length;
      await x.click(button);assert(await x.page.isDisabled(button));
      await x.page.evaluate(()=>document.querySelector('#feedbackForm').requestSubmit());
      await x.page.waitForSelector(button+':enabled');
      assert.match(await x.get(status),pattern);
      assert.equal(requests.length,count+1);
      assert.deepEqual(requests.at(-1),{category:'suggestion',message:'Fictional message'});
      assert.equal(await x.page.inputValue(field),code===201?'':'  Fictional message  ');
    }
    await x.close();return {errors:x.errors};
  },
  async chart(b){
    for(const holdings of [[cash()],[],[stock()]]){
      const x=await make(b,{db:{a:row(holdings)}});await x.login();await x.nav('portfolio');await pause(310);
      assert(await x.page.locator('#chart').evaluate(c=>c.width>0&&c.height>0));assert.deepEqual(x.errors,[]);console.log('chart',holdings[0]?.type,await x.page.locator('#chart').evaluate(c=>[c.width,c.height,c.getBoundingClientRect().width,c.getBoundingClientRect().height]),x.errors);await x.close()
    }
  }
});