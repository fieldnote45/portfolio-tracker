// Pure calculations shared by the portfolio and research screens.
const Notebook = (() => {
  const closed = status => /^(closed|(?:thesis )?invalidated)$/i.test(status || '');
  function nextDate(day, days, status) {
    if (closed(status)) return null;
    const date = new Date(day + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + (Number(days) || 90));
    return date.toISOString().slice(0, 10);
  }

  // Quantity changes are valued at the transfer price. Repricing existing units
  // is market movement. A trade settles against tracked cash and is internal.
  function transaction(before, after, cash, execution) {
    const asset = after || before;
    const units = (after?.qty ?? 0) - (before?.qty ?? 0);
    if (!units && !cash) return null;
    if (cash && (!units || asset.type === 'Cash' || cash.type !== 'Cash' ||
        cash.price !== 1 || !(execution > 0) || !Number.isFinite(execution * units))) {
      throw Error('Change the security quantity and enter a positive trade price. Settle with a cash holding priced at ₹1.');
    }
    const amount = units * (cash ? execution : asset.price);
    if (cash && amount > cash.qty + 1e-8) throw Error('Insufficient cash. Record the contribution in your cash holding first.');
    return {
      name: asset.name, id: asset.id, units,
      kind: cash ? (units > 0 ? 'Purchase' : 'Sale') : (units > 0 ? 'Contribution' : 'Withdrawal'),
      price: cash ? execution : asset.price, external: cash ? 0 : amount,
      cashId: cash?.id, settlement: cash ? -amount : 0
    };
  }
  function change(previous, current) {
    if (!previous?.tracked || !current?.tracked || !Number.isFinite(previous.value) ||
        !Number.isFinite(current.value) || !Array.isArray(current.flows)) return null;
    const flow = current.flows.reduce((sum, event) => sum + event.external, 0);
    const move = current.value - previous.value - flow;
    return Math.abs(move) < 1e-8 ? 0 : move;
  }
  function performance(rows) {
    if (rows.some(row => !row.tracked || !Number.isFinite(row.value) || !Array.isArray(row.flows))) return null;
    let pnl = 0;
    return rows.map((row, i) => {
      if (i) pnl += change(rows[i - 1], row);
      return {date: row.date, value: pnl};
    });
  }
  function scenario(eps, growth, years, multiple, price) {
    if (![eps, growth, years, multiple].every(Number.isFinite) ||
        eps <= 0 || growth <= -100 || !Number.isInteger(years) || years < 1 || multiple <= 0) return null;
    const projected = eps * (1 + growth / 100) ** years;
    const implied = projected * multiple;
    const annual = price > 0 ? 100 * ((implied / price) ** (1 / years) - 1) : null;
    if (!Number.isFinite(implied) || implied <= 0 || (annual !== null && !Number.isFinite(annual))) return null;
    return {projected, implied, annual};
  }
  const normalize = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  function comparable(values) {
    return Boolean(normalize(values[0])) && values.every(x => normalize(x) === normalize(values[0]));
  }
  const bank = sector => /\bbanks?\b|banking|lender|nbfc|financial services|insurance/i.test(sector);
  // Unsuffixed holdings follow the same NSE convention as price refresh.
  function listing(symbol, exchange, fallback='') {
    const raw=String(symbol??'').trim().toUpperCase();
    const match=/^(?:(NSE|BSE):)?([A-Z0-9&_-]+)(?:\.(NS|BO))?$/.exec(raw);
    const explicit=String(exchange||'').trim().toUpperCase();
    const suffix=match?.[3]==='NS'?'NSE':match?.[3]==='BO'?'BSE':'';
    const markets=new Set([explicit,match?.[1],suffix].filter(Boolean));
    const market=markets.values().next().value||fallback;
    const valid=match && markets.size<=1 && ['NSE','BSE','OTHER'].includes(market);
    return {ticker:match?.[2]||raw,exchange:market==='OTHER'?'Other':market,
      key:valid?market+':'+match[2]:null};
  }
  const reviewDate=c=>!closed(c.status)&&/^\d{4}-\d{2}-\d{2}$/.test(c.nextReviewAt||'')?c.nextReviewAt:'';
  function researchKey(c){
    const v=c.versions?.at(-1);
    return v?listing(v.ticker??c.ticker,v.exchange||c.exchange).key:null;
  }
  function coverage(holdings,records,today,demo=false){
    const matches=new Map(), owned=new Set(), rows=[];
    let missing=0, saved=0, overdue=0;
    for(const c of records){
      const key=researchKey(c);
      if(!key)continue;
      const date=reviewDate(c), due=!!date && date<=today;
      const rank=closed(c.status)?0:due?2:1;
      const updated=c.updatedAt||c.versions.at(-1).capturedAt||'';
      const prior=matches.get(key);
      // Prefer due work, then open research, then closed records.
      if(prior && (prior.rank>rank || (prior.rank===rank &&
        (due && prior.date!==date ? prior.date<date : prior.updated>=updated))))continue;
      matches.set(key,{c,rank,updated,date,due});
    }
    holdings.forEach((h,index)=>{
      if(h.type!=='Stock'||!(h.qty>0))return;
      const ref=listing(h.symbol,h.exchange,demo?'OTHER':'NSE');
      const match=matches.get(ref.key);
      if(!ref.key)missing++;
      else if(!owned.has(ref.key)){
        owned.add(ref.key);
        if(match)saved++;
        if(match?.date && match.date<today)overdue++;
      }
      const label=!match?'Not researched':match.due?'Review due':match.rank===0?'Research closed':'Research saved';
      rows.push({index,ref,record:match?.c,label,due:match?.due});
    });
    return {rows,owned,total:owned.size+missing,saved,overdue,missing};
  }
  return {listing,coverage,researchKey,reviewDate,closed, nextDate, transaction, change, performance, scenario, comparable, bank};
})();
if (typeof module !== 'undefined') module.exports = Notebook;
