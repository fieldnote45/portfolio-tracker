// Run with Chrome and Playwright. All quote and account traffic uses fictional fixtures.
const assert=require('node:assert/strict');
const {launch,make,row,stock,cash}=require('./sync.cjs');
const now=Math.floor(Date.now()/1000);
const h=(id,symbol,props={})=>({...stock(),name:id,id,symbol,quoteTime:now-90000,...props});
const fixture=(symbol,extra={})=>({chart:{result:[{meta:{symbol,currency:'INR',regularMarketTime:now-10,regularMarketPrice:120,...extra}}]}});
async function check(browser,width){
  const db={a:row([h('One','RELIANCE.NS'),h('Two','nse:reliance'),h('Three','BSE:RELIANCE'),
    h('Unknown','NONE.NS',{price:null,quoteTime:null}),h('Invalid','X.BAD'),cash(),
    h('Fresh','FAST.NS',{quoteTime:now}),h('Manual','MAN.NS',{priceSource:'Manual'})])};
  let outage=true;
  const x=await make(browser,{width,db,market:async route=>{
    const symbol=route.request().url().split('/chart/')[1].split('?')[0];
    if(symbol==='RELIANCE.NS'&&outage)return route.abort();
    if(symbol==='NONE.NS')return route.fulfill({status:404,json:{}});
    return route.fulfill({json:fixture(symbol)});
  }});
  const {page,click,fill,state,get,reqs}=x;
  const cell=i=>page.locator('#holdingsBody tr').nth(i).locator('td').nth(3);
  const ready=()=>page.waitForSelector('#refreshBtn:enabled');
  await x.login();await x.nav('portfolio');await ready();
  assert.equal(reqs.length,3);
  assert.match(await cell(0).innerText(),/Stale/);
  assert.match(await cell(0).innerText(),/Connection failed/);
  assert.match(await cell(2).innerText(),/Yahoo Finance/);
  assert.match(await cell(3).innerText(),/Unavailable/);
  assert.match(await cell(3).innerText(),/not found/);
  assert.match(await cell(4).innerText(),/exchange/);
  assert.equal((await state()).holdings[0].quoteTime,now-90000);
  assert.equal((await state()).holdings[0].price,100);
  assert.equal((await state()).holdings[3].price,null);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  outage=false;
  await cell(0).getByText('Retry').click();await ready();
  assert.equal((await state()).holdings[0].price,120);
  assert.equal((await state()).holdings[0].quoteTime,now-10);
  assert.equal(reqs.length,4);
  await cell(3).getByText('Set price').click();
  assert(await page.locator('#price').evaluate(el=>el===document.activeElement));
  await fill('#price',0);await click('#holdingForm [type=submit]');
  assert.equal((await state()).holdings[3].price,null);
  await fill('#price',87.25);await click('#holdingForm [type=submit]');
  assert.match(await cell(3).innerText(),/Manual/);
  assert.equal((await state()).holdings[3].price,87.25);
  assert.deepEqual(x.errors,[]);await x.close();console.log(width,'quotes, retries, manual price and layout passed');
}
async function manualOnly(browser){
  const x=await make(browser,{authorized:false,db:{a:row([h('Manual only','FICT.NS')])}});
  await x.login();await x.nav('portfolio');
  assert.equal(await x.page.isVisible('#refreshBtn'),false);
  assert.match(await x.get('#priceStatus'),/off/);
  await x.click('.quote-actions button');await x.fill('#price',99);await x.click('#holdingForm [type=submit]');
  assert.equal((await x.state()).holdings[0].priceSource,'Manual');
  const stamp=(await x.state()).holdings[0].quoteTime;
  await x.logout();await x.login();await x.nav('portfolio');
  const saved=(await x.state()).holdings[0];
  assert.deepEqual([saved.price,saved.quoteTime,saved.priceSource],[99,stamp,'Manual']);
  await x.click('#addBtn');await x.fill('#name','Paper Mill');await x.page.waitForTimeout(500);
  await x.click('#cancelBtn');await x.nav('research');await x.click('#beginner');
  await x.fill('#rCompany','Paper Mill');await x.page.waitForTimeout(550);
  assert.match(await x.get('#rLookupStatus'),/manual/);
  assert.deepEqual(x.reqs,[]);assert.deepEqual(x.errors,[]);
  await x.close();console.log('manual only mode passed');
}
async function delayed(browser){
  let release;
  const block=new Promise(resolve=>{release=resolve});
  const x=await make(browser,{db:{a:row([h('First','SLOW.NS')])},market:async r=>{
    await block;return r.fulfill({json:fixture('SLOW.NS')});
  }});
  await x.login();await x.nav('portfolio');await x.page.waitForSelector('.quote-message:has-text("Fetching")');
  await x.click('[data-edit=First]');await x.fill('#price',153);
  await x.click('#holdingForm [type=submit]');release();
  await x.page.waitForSelector('#refreshBtn:enabled');
  assert.equal((await x.state()).holdings[0].price,153);
  assert.deepEqual(x.errors,[]);await x.close();console.log('manual edit survives delayed quote');
}
async function bad(browser){
  const cases=[
    {regularMarketPrice:0},{regularMarketPrice:-3},{regularMarketPrice:'111'},
    {regularMarketTime:null},{regularMarketTime:now+3600},{regularMarketTime:now-100000},
    {currency:'USD'},{symbol:'OTHER.NS'}
  ];
  const holdings=cases.map((_,i)=>h('Fake'+i,'F'+i+'.NS'));
  holdings.push(h('Text','TEXT.NS'));
  const x=await make(browser,{db:{a:row(holdings)},market:r=>{
    const symbol=r.request().url().split('/chart/')[1].split('?')[0];
    if(symbol==='TEXT.NS')return r.fulfill({body:'<html>Unavailable</html>'});
    return r.fulfill({json:fixture(symbol,cases[Number(symbol[1])])});
  }});
  await x.login();await x.nav('portfolio');await x.page.waitForSelector('#refreshBtn:enabled');
  for(const item of (await x.state()).holdings){
    assert.equal(item.price,100);assert.equal(item.quoteTime,now-90000);assert.equal(item.stale,true);
  }
  assert.equal(await x.page.locator('.quote-message').count(),9);
  assert.deepEqual(x.errors,[]);await x.close();console.log('invalid, mismatched and older responses rejected');
}
(async()=>{const b=await launch();try{
  for(const width of [1280,390,320])await check(b,width);
  await delayed(b);await bad(b);await manualOnly(b);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
