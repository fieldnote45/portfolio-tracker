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
  // Units follow the existing snapshot form. Never convert an explicit conflicting unit.
  const trendMetrics = {
    revenueGrowth:['Revenue growth','%'], netMargin:['Net profit margin','%'],
    roe:['ROE','%'], roce:['ROCE','%'], eps:['EPS','₹/share'],
    debtToEquity:['Debt/equity','×'], operatingCashFlow:['Operating cash flow','₹ Cr'],
    freeCashFlow:['Free cash flow','₹ Cr'], pe:['P/E','×']
  };
  function trendKeys(versions){
    const financial=bank(versions.filter(v=>!v.assumptionsOnly && v.sector).at(-1)?.sector);
    return Object.keys(trendMetrics).filter(k=>!financial||['revenueGrowth','roe','eps','pe'].includes(k));
  }
  function financialPeriod(value){
    const raw=String(value||'').toUpperCase().replace(/\s+/g,'');
    // Only a known frequency and year basis can be compared. FY2024-25 ends in FY2025.
    const match=/^(Q[1-4])?(FY|CY)(\d{4})(?:[-/](\d{2}|\d{4}))?(Q[1-4])?$/.exec(raw);
    if(!match || (match[1] && match[5]))return null;
    const [,first,basis,start,end,last]=match;
    const year=Number(start)+(end?1:0), quarter=first||last;
    if(end && (basis!=='FY' || !String(year).endsWith(end)))return null;
    return {label:(quarter?quarter+' ':'')+basis+year,order:year*4+Number(quarter?.[1]||0),
      group:basis+(quarter?' · quarterly':' · annual'),quarter};
  }
  function compatibleUnit(v,key,unit){
    const m=v.dataSourceMetadata||{};
    if(unit.startsWith('₹') && [v.currency,m.currency,v.reportingCurrency,m.reportingCurrency]
      .some(code=>code && !/^(INR|₹)$/i.test(String(code).trim())))return false;
    const allowed={'%':['%','percent','percentage'],'×':['x','×','ratio','times'],
      '₹/share':['₹','inr','₹/share','inr/share','₹pershare','inrpershare'],
      '₹ Cr':['₹cr','inrcr','cr','crore','crores','₹crore','inrcrore']};
    for(const source of [v,m]){
      const units=source.units;
      const hints=[source[key+'Unit'],source.metricUnits?.[key],units?.[key]];
      if(unit==='₹ Cr')hints.push(source.amountUnit);
      const generic=source.unit|| (typeof units==='string'?units:null);
      if(generic && !/^(INR|₹)$/i.test(generic))hints.push(generic);
      if(hints.some(h=>h!=null && String(h).trim() && !allowed[unit].includes(String(h).toLowerCase().replace(/\s+/g,''))))return false;
    }
    return true;
  }
  function trends(versions,key){
    const groups=new Map(), unit=trendMetrics[key][1];
    let unknown=0, repeats=0;
    for(const v of versions){
      if(v.assumptionsOnly)continue;
      const m=v.dataSourceMetadata||{}, period=financialPeriod(v.reportingPeriod);
      if(!period || (key==='pe' && period.quarter)){unknown++;continue}
      const basis=String(v.accountingBasis||m.accountingBasis||'').trim().toLowerCase();
      const group=period.group+(basis?' · '+basis:'');
      if(!groups.has(group))groups.set(group,new Map());
      const byPeriod=groups.get(group), prev=byPeriod.get(period.order);
      const raw=v[key], priceDate=m.manualFields?.includes('pe')?v.valuationDate:v.quote?.asOf||v.valuationDate;
      const staleKeys=['reportingPeriod',key,...(key==='pe'?['eps','referencePrice']:[])];
      let reason='';
      if(raw == null || String(raw).trim()==='')reason='Missing';
      else if(!['number','string'].includes(typeof raw)||!Number.isFinite(Number(raw)))reason='Invalid number';
      else if(m.stale || staleKeys.some(k=>m.staleFields?.includes(k)||/^Stale/i.test(m.origins?.[k]||'')))reason='Stale source';
      else if(!compatibleUnit(v,key,unit))reason='Different unit or currency';
      else if(key==='pe' && (!(Number(raw)>0) || (v.eps!=null && String(v.eps).trim() && !(Number(v.eps)>0)) ||
        !priceDate || !Number.isFinite(Date.parse(priceDate))))reason='Needs positive earnings and a dated valuation';
      const point={period:period.label,v,raw,reason,value:reason?null:Number(raw)};
      if(prev){
        repeats++;
        if((!prev.reason && reason) || (!!prev.reason===!!reason && Date.parse(prev.v.capturedAt)>Date.parse(v.capturedAt)))continue;
      }
      byPeriod.set(period.order,point);
    }
    const series=Array.from(groups,([name,map])=>{
      const rows=Array.from(map).sort(([a],[b])=>a-b).map(([,p])=>p);
      const points=rows.filter(p=>!p.reason);
      return {name,rows,points,change:points.length<2?null:points.at(-1).value-points[0].value};
    }).sort((a,b)=>b.points.length-a.points.length);
    return {series,unknown,repeats};
  }
  function csvCell(value){
    if(typeof value==='number' && Number.isFinite(value))return String(value);
    const text=String(value??'');
    // Spreadsheet importers may skip spaces, control characters and invisible formatting.
    const prefix=/^[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]/u.test(text)?"'":'';
    return '"'+prefix+text.replace(/"/g,'""')+'"';
  }
  return {csvCell,trends,trendKeys,trendMetrics,listing,coverage,researchKey,reviewDate,closed, nextDate, transaction, change, performance, scenario, comparable, bank};
})();
if (typeof module !== 'undefined') module.exports = Notebook;
