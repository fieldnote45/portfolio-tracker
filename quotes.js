// One request budget for ticker search, holdings and research in this page.
function quoteClient(enabled, {request=fetch, now=()=>Date.now(), timeout=12000}={}) {
  const {listing}=typeof module==='undefined'?Notebook:require('./notebook');
  const pending=new Map(), recent=new Map(), starts=[];
  let blockedUntil=0;
  const paused='Live lookup is off. Enter a price manually.';
  function waitMessage(until){
    return 'Request limit reached. Retry in '+Math.ceil((until-now())/1000)+' s.';
  }
  async function get(path){
    if(!enabled)throw Error(paused);
    if(globalThis.navigator?.onLine===false)throw Error('Offline. Reconnect and retry.');
    const time=now();
    while(starts.length && time-starts[0]>=60000)starts.shift();
    if(time<blockedUntil)throw Object.assign(Error(waitMessage(blockedUntil)),{deferred:true});
    if(starts.length>=12)throw Object.assign(Error(waitMessage(starts[0]+60000)),{deferred:true});
    starts.push(time);
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),timeout);
    try{
      const response=await request('https://proxy.cors.dev/https://query1.finance.yahoo.com/'+path,
        {credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
      if(response.status===429){
        const retry=response.headers.get('Retry-After');
        const delay=Number(retry)*1000||Date.parse(retry)-now()||60000;
        blockedUntil=now()+Math.max(60000,delay);
        throw Error(waitMessage(blockedUntil));
      }
      if(response.status === 404)throw Error('Ticker not found. Check the exchange.');
      if(!response.ok)throw Error('Quote service returned HTTP '+response.status+'.');
      if(response.headers.get('X-Cors-Error'))throw Error('The quote proxy rejected the request.');
      const data=await response.json();
      if(!data || typeof data!=='object')throw Error('Invalid response from quote service.');
      return data;
    }catch(err){
      if(ctrl.signal.aborted)throw Error('Request timed out. Retry or enter the price.');
      if(err instanceof SyntaxError)throw Error('Invalid response from quote service.');
      if(err instanceof TypeError)throw Error('Connection failed or blocked by the browser (CORS).');
      throw err;
    }finally{clearTimeout(timer)}
  }
  function tickerFor(h){
    const ref=listing(h.symbol,h.exchange,'NSE');
    if(!ref.key||!['NSE','BSE'].includes(ref.exchange)||ref.ticker.length>24)return '';
    return ref.ticker+(ref.exchange==='BSE'?'.BO':'.NS');
  }
  async function read(ticker){
    const data=await get('v8/finance/chart/'+encodeURIComponent(ticker)+'?range=1d&interval=1d');
    const chart=data.chart, m=chart?.result?.[0]?.meta;
    if(chart?.error?.code==='Not Found')throw Error('Ticker not found. Check the exchange.');
    if(chart?.error||!m)throw Error('No usable quote returned. Check the ticker.');
    if(m.symbol!==ticker)throw Error('Returned ticker does not match.');
    if(m.currency!=='INR')throw Error('No INR quote returned.');
    if(!Number.isFinite(m.regularMarketPrice)||m.regularMarketPrice<=0)throw Error('Invalid price returned.');
    if(!Number.isSafeInteger(m.regularMarketTime)||m.regularMarketTime<=0||m.regularMarketTime*1000>now()+300000)
      throw Error('Quote time missing or invalid.');
    return m;
  }
  function quote(ticker){
    if(!enabled)return Promise.reject(Error(paused));
    if(!ticker||ticker!==tickerFor({symbol:ticker}))return Promise.reject(Error('Check the NSE or BSE ticker.'));
    if(pending.has(ticker))return pending.get(ticker);
    for(const [symbol,item] of recent)if(now()-item.time>=15000)recent.delete(symbol);
    if(recent.has(ticker))return Promise.resolve(recent.get(ticker).meta);
    const task=read(ticker).then(meta=> {
      recent.set(ticker,{time:now(),meta});
      return meta;
    }).finally(()=>pending.delete(ticker));
    pending.set(ticker,task);
    return task;
  }
  return {enabled,paused,tickerFor,quote,search:query=>get('v1/finance/search?q='+encodeURIComponent(query)+'&quotesCount=10&newsCount=0')};
}
if(typeof module!=='undefined')module.exports=quoteClient;
