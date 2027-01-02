// Beta regression matrix. Uses intercepted fixtures only. Requires playwright and axe-core.
const {launch,make}=require('./sync.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const failures=[],issues=new Map();
function issue(label,info){if(!issues.has(label))issues.set(label,info)}
async function test(browser,width){
  const x=await make(browser,{width,authorized:false});
  const {page:p,click,nav}=x;
  const time=Date.now(),unexpected=[];
  // All third-party resources are mocked. Use the local fallback font stack.
  await p.route('https://fonts.googleapis.com/**',route=>route.fulfill({contentType:'text/css',body:'/* offline */'}));
  await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',route=>route.fulfill({contentType:'application/javascript',body:'/* client supplied by fixture */'}));
  p.on('console',m=>{if(m.type()==='error')unexpected.push(m.text().slice(0,95))});
  p.on('request',r=>{
    if(['xhr','fetch'].includes(r.resourceType())&&r.url()!=='https://qa.invalid/functions/v1/submit-feedback')unexpected.push(new URL(r.url()).hostname);
  });
  const more=async id=>{if(await p.isVisible('#menuToggle'))await click('#menuToggle');await click(id)};
  const motion=width===360||width===768;
  await p.emulateMedia({reducedMotion:motion?'reduce':'no-preference'});
  const screen=async label=>{
    await p.waitForTimeout(motion?80:650);
    const checks=await p.evaluate(({motion})=>{
      const out=[];
      if(document.documentElement.scrollWidth>innerWidth+1)out.push('page overflow');
      if(motion&&document.getAnimations().length)out.push('motion under reduce');
      const nodes=[...document.querySelectorAll('button,a,input,textarea,select,summary,h1,h2,label')].filter(e=>e.getClientRects().length);
      for(const e of nodes){
        const r=e.getBoundingClientRect(),s=getComputedStyle(e);
        if(s.visibility==='hidden'||e.closest('[aria-hidden=true]'))continue;
        if(e.scrollWidth>e.clientWidth+2&&s.overflowX==='hidden'&&e.innerText&&s.textOverflow!=='ellipsis')out.push('clipped '+(e.id||e.innerText.slice(0,25)));
        if((s.opacity==='0'||s.color==='rgba(0, 0, 0, 0)')&&e.innerText&&!e.disabled)out.push('invisible '+(e.id||e.tagName));
        if(r.width&&r.height&&r.right>innerWidth+2&&!e.closest('.book-tabs,.table-wrap'))out.push('outside '+(e.id||e.tagName));
      }
      const nav=[...document.querySelectorAll('#mainMenu button,#menuToggle,#moreActions button,.brand')].filter(e=>e.getClientRects().length);
      for(const [i,a] of nav.entries())for(const b of nav.slice(i+1)){
        const r=a.getBoundingClientRect(),t=b.getBoundingClientRect();
        if(Math.min(r.right,t.right)>Math.max(r.left,t.left)+2&&Math.min(r.bottom,t.bottom)>Math.max(r.top,t.top)+2)out.push('nav collision '+a.textContent.trim()+' '+b.textContent.trim());
      }
      return out;
    },{motion});
    for(const c of checks)issue(label+' '+c,width);
    await p.screenshot({path:'screens/'+label+'-'+width+'.png'});
    if(!await p.evaluate(()=>!!window.axe))await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    const result=await p.evaluate(async()=>{const a=await axe.run(document,{preload:false,runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},resultTypes:['violations']});
      return a.violations.map(v=>[v.id,v.nodes.map(n=>[n.target.join(' '),n.failureSummary.slice(0,195)])])});
    for(const [rule,nodes] of result)for(const [target,reason] of nodes)issue(rule+' '+target,[width,label,reason]);
  };
  try{
    await x.go();await screen('Login');await click('#signUpTab');await screen('Signup');
    await click('#signInTab');await click('#forgotPassword');await screen('Recovery');await click('#returnLogin');
    const signIn=Date.now();await x.login();console.log('Home ready',width,Date.now()-signIn,'ms');await screen('Home');await more('#openProfile');await screen('Profile');
    await p.keyboard.press('Tab');assert(await p.evaluate(()=>document.activeElement.closest('#profileDialog')!==null));
    await p.keyboard.press('Escape');assert(!await p.isVisible('#profileDialog'));
    await more('#feedback');await screen('Feedback');await click('#closePanel');
    await nav('portfolio');await screen('Holdings');await click('#addBtn');await screen('Add');await click('#cancelBtn');
    await nav('research');await screen('Empty');await click('#beginner');await screen('Beginner');await click('#cancelResearchBtn');
    await click('#newResearchBtn');await screen('Advanced');await click('#cancelResearchBtn');
    await nav('learn');await screen('Learn');await click('#zeroOpen');await screen('Lesson');
    await x.logout();await click('#tryDemo');await p.waitForSelector('#demoBanner');await screen('Demo');
    await nav('portfolio');await screen('Portfolio');await nav('home');await click('#homeReviews button:first-child');
    for(const tab of ['overview','financials','valuation','thesis','history']){
      await click('#tab-'+tab);await p.locator('#researchDetail').evaluate(e=>e.scrollIntoView({block:'start'}));
      await screen(tab);
      if(tab==='thesis'){
        const region=p.locator('#page-thesis .compare-scroll').first();
        await region.focus();
        assert(await region.evaluate(e=>e===document.activeElement));
        assert(await region.evaluate(e=>Array.from(e.querySelectorAll('.provenance')).every(n=>n.scrollHeight<=n.clientHeight+1)));
      }
    }
    assert.deepEqual(x.errors,[]);assert.deepEqual(unexpected,[]);assert.deepEqual(x.reqs,[]);
    console.log('AUDITED',width,'elapsed ms',Date.now()-time);
  } finally{await x.close()}
}
(async()=>{
  fs.mkdirSync('screens',{recursive:true});
  const b=await launch();
  try{for(const width of [320,360,390,768,1440]){
    try{await test(b,width)}catch(e){failures.push(width);console.error('FAILED',width,String(e).slice(0,320),e.stack.split('\n').filter(l=>l.includes('audit.cjs')).slice(-2))}
  }}finally{await b.close()}
  for(const [key,detail] of issues)console.log('FINDING',key,JSON.stringify(detail));
  console.log('MATRIX',issues.size,'findings;',failures.length,'failed widths');
  if(issues.size||failures.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
