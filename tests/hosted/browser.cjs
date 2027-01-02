'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {createHash,randomBytes,randomUUID}=require('node:crypto');
const check=ok=>{if(!ok)throw Error('check failed')};
const phase=phase=>process.send({phase});
const mask=mask=>{if(typeof mask==='string'&&mask)process.send({mask})};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const {STAGING_SUPABASE_URL:base,STAGING_SUPABASE_PUBLISHABLE_KEY:key,
  STAGING_APP_URL:app,STAGING_AUTH_REDIRECT_URL:redirect,
  STAGING_USER_A_EMAIL:a,STAGING_USER_A_PASSWORD:pa,STAGING_USER_B_EMAIL:b,STAGING_USER_B_PASSWORD:pb,
  MAILTRAP_ACCOUNT_ID:account,MAILTRAP_INBOX_ID:inbox,MAILTRAP_API_TOKEN:mail}=process.env;
for(const k of Object.keys(process.env))if(/^(STAGING_|MAILTRAP_)/.test(k))delete process.env[k];
let browser,server,unexpected=false;
const marker='Fixture-'+randomUUID().slice(0,12);
function validate(){
  check(createHash('sha256').update(base).digest('hex')==='406bebe4985fe8c9224b6994d35eb796995657ca2194216a36b8542819ee1284');
  check(/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(base)&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(key));
  check(app==='http://localhost:3000'&&redirect===app+'/');
  check([a,b].every(v=>/^[a-z0-9._+-]+@fieldnote\.example$/.test(v))&&a!==b&&pa!==pb);
  check(/^\d+$/.test(account)&&/^\d+$/.test(inbox));
}
function site(){
  const files=new Map();
  for(const name of ['index.html','auth.js','studio.css','habits.js','demo.js','research-tools.js','notebook.js','quotes.js','studio.js','valley.svg']){
    let src=fs.readFileSync(path.join(__dirname,'../..',name),'utf8');
    if(name==='auth.js'){
      const pattern=/redirectTo:'https:\/\/fieldnote45\.github\.io\/portfolio-tracker\/'/g;
      check(src.match(pattern)?.length===1);
      src=src.replace(pattern,'redirectTo:'+JSON.stringify(redirect));
    }
    if(name==='index.html'){
      const sdk='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      check(src.split(sdk).length===2);
      src=src.replace(sdk,'/sdk.js').replace(/@import\s+url\(['"]https:\/\/fonts\.googleapis\.com[^'"]*?['"]\);/g,'');
    }
    check(!src.includes('fieldnote45.github.io')&&!/https:\/\/[\w-]+\.supabase\.co/.test(src));
    files.set('/'+name,src);
  }
  files.set('/sdk.js',fs.readFileSync(path.resolve(path.dirname(require.resolve('@supabase/supabase-js')),'../umd/supabase.js')));
  files.set('/supabase-config.js','Object.assign(window,'+JSON.stringify({
    FIELDNOTE_SUPABASE_URL:base,FIELDNOTE_SUPABASE_PUBLISHABLE_KEY:key,FIELDNOTE_QUOTES_AUTHORIZED:false
  })+');');
  server=http.createServer((req,res)=>{
    const f=req.url.split('?')[0],name=f==='/'?'/index.html':f;
    if(req.headers.host!=='localhost:3000'||req.method!=='GET'||!files.has(name))return res.writeHead(404).end();
    const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
    res.writeHead(200,{'Content-Type':mime[name.split('.').pop()]+';charset=utf-8',
      'Referrer-Policy':'no-referrer','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src "+base+"; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});
    res.end(files.get(name));
  });
  return new Promise((ok,no)=>server.once('error',no).listen(3000,'127.0.0.1',ok));
}
async function mailbox(route){
  const r=await fetch('https://mailtrap.io/api/'+route,{headers:{Authorization:'Bearer '+mail},
    redirect:'error',signal:AbortSignal.timeout(12000)});
  check(r.ok);return r;
}
async function messages(){
  const r=await mailbox('accounts/'+account+'/inboxes/'+inbox+'/messages?search='+encodeURIComponent(b));
  const list=await r.json();check(Array.isArray(list));return list;
}
async function recoveryLink(before,start){
  for(let i=0;i<18;i++){
    await sleep(5000);
    for(const m of await messages()){
      if(before.has(String(m.id))||!/^\d+$/.test(m.id)||m.to_email?.toLowerCase()!==b||
        !/reset|recover/i.test(m.subject)||!(Date.parse(m.created_at??m.sent_at)>=start-5000))continue;
      const body=await (await mailbox('sandboxes/'+inbox+'/messages/'+m.id+'/body.htmlsource')).text();
      for(const match of body.matchAll(/href\s*=\s*["']([^"']+)["']/gi)){
        const link=match[1].replaceAll('&amp;','&');
        if(!link.startsWith(base+'/auth/v1/verify?'))continue;
        const u=new URL(link),q=u.searchParams;
        check(u.origin===base&&!u.hash&&!u.username&&!u.password&&q.get('type')==='recovery'&&
          q.get('token')&&q.get('redirect_to')===redirect&&[...q].length===3);
        mask(link);mask(q.get('token'));return link;
      }
    }
  }
  throw Error('no message');
}
async function fresh(){
  const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:false});
  await ctx.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===app||(u.origin===base&&(
        /^\/auth\/v1\/(token|user|logout|recover)$/.test(u.pathname)||
        u.pathname==='/rest/v1/portfolio_data'||u.pathname==='/functions/v1/submit-feedback'))){
      return r.continue();
    }
    unexpected=true;return r.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(25000);
  p.on('pageerror',()=>{unexpected=true});
  await p.goto(redirect);await p.waitForSelector('#authSubmit:enabled');
  check(await p.evaluate(()=>FieldnoteApp.quotesEnabled===false));
  return p;
}
const response=(p,url,method)=>p.waitForResponse(r=>r.url().split('?')[0]===base+url&&r.request().method()===method);
const synced=p=>p.waitForFunction(()=>document.querySelector('#syncStatus').textContent.startsWith('Synced'));
async function login(p,email,password){
  await p.fill('#authEmail',email);await p.fill('#authPassword',password);
  const [r]=await Promise.all([response(p,'/auth/v1/token','POST'),p.click('#authSubmit')]);
  check(r.ok());const data=await r.json();
  mask(data.access_token);mask(data.refresh_token);
  check(data.user.email===email&&data.user.is_anonymous===false&&data.refresh_token&&data.access_token);
  await p.waitForSelector('.shell:not(.is-hidden)');await synced(p);
  return data;
}
async function logout(p){
  if(await p.isVisible('#menuToggle'))await p.click('#menuToggle');
  await p.click('#openProfile');
  const [r]=await Promise.all([response(p,'/auth/v1/logout','POST'),p.click('#logoutBtn')]);
  check(r.ok());await p.waitForSelector('#authSubmit:enabled');
  check(!await p.isVisible('.shell'));await p.reload();await p.waitForSelector('#authSubmit:enabled');
  check(!await p.isVisible('.shell'));
}
async function api(route,method,body,access){
  return fetch(base+'/auth/v1/'+route,{method,redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{apikey:key,'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},
    body:JSON.stringify(body)});
}

const holding=p=>p.evaluate(name=>FieldnoteApp.getState().holdings.find(h=>h.name===name),marker);
async function confirmWrite(p,action){
  const [r]=await Promise.all([response(p,'/rest/v1/portfolio_data','PATCH'),action()]);
  check(r.ok());await synced(p);
}
async function feedback(p){
  if(await p.isVisible('#menuToggle'))await p.click('#menuToggle');
  await p.click('#feedback');
  await p.fill('#feedbackForm [name=message]','Fictional feedback check '+randomUUID());
  const [r]=await Promise.all([response(p,'/functions/v1/submit-feedback','POST'),p.click('#feedbackForm [type=submit]')]);
  check(/^Bearer \S+$/.test((await r.request().headerValue('authorization'))||''));
  check(r.status()===201&&(await r.json()).saved===true);
  await p.waitForFunction(()=>document.querySelector('#feedbackForm [role=status]')?.textContent.includes('received your feedback'));
  await p.keyboard.press('Escape');
}
async function portfolio(){
  phase(3);
  const p=await fresh(),first=await login(p,a,pa);
  phase(4);await feedback(p);
  phase(5);
  await p.click('[data-page=portfolio]');await p.click('#addBtn');
  await p.selectOption('#type','Cash');await p.fill('#name',marker);await p.fill('#quantity','131');
  await confirmWrite(p,()=>p.click('#holdingForm [type=submit]'));
  check((await holding(p)).qty===131);
  phase(6);
  const second=await fresh(),session=await login(second,a,pa);
  check(first.user.id===session.user.id&&(await holding(second)).qty===131);
  await second.click('[data-page=portfolio]');
  const id=(await holding(second)).id;
  check(/^[a-f0-9-]{36}$/i.test(id));
  phase(7);
  await second.context().setOffline(true);
  await second.waitForFunction(()=>!navigator.onLine);
  await second.click('[data-edit="'+id+'"]');
  await second.fill('#quantity','243');
  await second.click('#holdingForm [type=submit]');
  await second.waitForFunction(name=>document.querySelector('#syncStatus').textContent.includes('Saved locally')&&
    Object.keys(localStorage).some(k=>k.includes(':pending:')&&JSON.parse(localStorage[k]).state.holdings.some(h=>h.name===name&&h.qty===243)),marker);
  const read=await fetch(base+'/rest/v1/portfolio_data?select=holdings&user_id=eq.'+encodeURIComponent(first.user.id),
    {headers:{apikey:key,Authorization:'Bearer '+first.access_token},redirect:'error',signal:AbortSignal.timeout(10000)});
  check(read.ok()&&(await read.json())[0].holdings.find(h=>h.name===marker).qty===131);
  phase(8);
  await confirmWrite(second,()=>second.context().setOffline(false));
  check(await second.evaluate(()=>!Object.keys(localStorage).some(k=>k.includes(':pending:'))));
  phase(9);
  await p.reload();await p.waitForSelector('#authSubmit:enabled');
  const latest=await login(p,a,pa);
  check(latest.user.id===first.user.id);
  check((await holding(p)).qty===243);
  phase(10);
  await p.click('[data-page=portfolio]');
  p.once('dialog',d=>d.type()==='confirm'&&d.message().includes(marker)?d.accept():d.dismiss());
  await confirmWrite(p,()=>p.click('[data-remove="'+id+'"]'));
  check(!await holding(p));
  phase(11);
  await logout(p);
  const denied=await api('/token?grant_type=refresh_token','POST',{refresh_token:latest.refresh_token});
  check([400,401,403].includes(denied.status));
  const detail=await denied.json();
  check(!detail.access_token&&/refresh.token|session.not.found|session.*revoked/i.test([detail.error_code,detail.msg,detail.message].join(' ')));
  await second.context().close();await p.context().close();
  return first.user.id;
}
async function recovery(aId){
  phase(12);
  const p=await fresh(),user=await login(p,b,pb);
  check(user.user.id!==aId&&!await holding(p));
  await logout(p);
  const before=new Set((await messages()).map(m=>String(m.id)));
  phase(13);
  await p.click('#forgotPassword');await p.fill('#resetEmail',b);
  const start=Date.now();
  const [request]=await Promise.all([response(p,'/auth/v1/recover','POST'),p.click('#requestReset [type=submit]')]);
  check(request.ok()&&new URL(request.url()).searchParams.get('redirect_to')===redirect);
  phase(14);
  const link=await recoveryLink(before,start);
  // Never follow an email or provider redirect to an unverified destination.
  const verify=await fetch(link,{redirect:'manual',signal:AbortSignal.timeout(15000)});
  check([302,303,307].includes(verify.status));
  const callback=verify.headers.get('location');mask(callback);
  check(callback?.startsWith(redirect+'#'));
  const fragment=new URLSearchParams(new URL(callback).hash.slice(1));
  check(fragment.get('type')==='recovery'&&fragment.get('access_token')&&fragment.get('refresh_token'));
  mask(fragment.get('access_token'));mask(fragment.get('refresh_token'));
  phase(15);
  const reset=await p.context().newPage();
  await reset.goto(callback);
  await reset.waitForSelector('#newPassword:enabled');
  check(reset.url()===redirect&&(await reset.textContent('#resetIdentity'))===b&&!await reset.isVisible('.shell'));
  const temp=randomBytes(24).toString('base64url')+'-Aa8!';mask(temp);
  let changed=false,access;
  try{
    phase(16);
    await reset.fill('#newPassword',temp);await reset.fill('#confirmPassword',temp);
    const [update]=await Promise.all([response(reset,'/auth/v1/user','PUT'),reset.click('#changePassword [type=submit]')]);
    check(update.ok());changed=true;
    await reset.waitForSelector('#authSubmit:enabled');
    check(!await reset.isVisible('.shell')&&(await reset.textContent('#authMessage')).includes('Password updated'));
    phase(17);
    const freshSession=await login(reset,b,temp);
    check(freshSession.user.id===user.user.id);access=freshSession.access_token;
  }finally{
    if(changed){
      phase(18);
      if(!access){
        const r=await api('/token?grant_type=password','POST',{email:b,password:temp});
        check(r.ok());const s=await r.json();check(s.user.id===user.user.id);
        mask(s.access_token);mask(s.refresh_token);access=s.access_token;
      }
      const restored=await api('/user','PUT',{password:pb},access);
      check(restored.ok()&&(await restored.json()).id===user.user.id);
    }
  }
  phase(19);
  const again=await fresh();check((await login(again,b,pb)).user.id===user.user.id);
  await logout(again);
}
// Use each confirmed CI user's own session, never an admin API or database role.
async function prepareProfiles(){
  const sessions=[];
  try{
    // Validate both identities before making either write.
    for(const [email,password,name] of [[a,pa,'Avery Quinn'],[b,pb,'Jordan Park']]){
      const r=await api('/token?grant_type=password','POST',{email,password});
      check(r.ok);
      const data=await r.json();
      mask(data.access_token);mask(data.refresh_token);
      check(data.access_token);
      const user=data.user;
      sessions.push({token:data.access_token,user,name});
      check(user?.id&&user.email===email&&user.email_confirmed_at&&user.is_anonymous===false);
      const current=user.user_metadata?.display_name;
      check(current==null||typeof current==='string');
    }
    check(sessions[0].user.id!==sessions[1].user.id);
    for(const {token,user,name} of sessions){
      const current=user.user_metadata?.display_name;
      if(!current?.trim()){
        const updated=await api('/user','PUT',{data:{display_name:name}},token);
        check(updated.ok&&(await updated.json()).id===user.id);
      }
      const read=await api('/user','GET',undefined,token);
      check(read.ok);
      const saved=await read.json();
      check(saved.id===user.id&&saved.email===user.email&&saved.is_anonymous===false);
      check(saved.user_metadata?.display_name===(current?.trim()?current:name));
    }
  }finally{
    const results=await Promise.allSettled(sessions.map(({token})=>
      api('/logout?scope=local','POST',undefined,token)));
    check(results.every(r=>r.status==='fulfilled'&&r.value.ok));
  }
}

async function main(){
  try{
    phase(0);validate();
    phase(1);await messages();
    phase(21);await prepareProfiles();
    phase(2);await site();
    browser=await require('playwright').chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync','--disable-component-update']});
    const id=await portfolio();
    await recovery(id);
    check(!unexpected);phase(20);
  }finally{
    if(browser)await browser.close();
    if(server)server.close();
  }
}
main().catch(()=>{process.exitCode=1});
