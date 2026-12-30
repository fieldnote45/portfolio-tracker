const test=require('node:test');
const assert=require('node:assert/strict');
const {change,performance,transaction,nextDate,scenario,comparable,bank}=require('../notebook');
const opening={value:10000,tracked:true,flows:[]};
const contribution=transaction(null,{name:'Example',qty:50,price:100});
test('external contributions are not investment gains',()=>{
  const end={value:15000,tracked:true,flows:[contribution]};
  assert.equal(change(opening,end),0);
  assert.deepEqual(performance([opening,end]).map(p=>p.value),[0,0]);
});
test('partial withdrawals exclude only removed units at transfer price',()=>{
  const withdrawal=transaction({qty:100,price:100},{qty:60,price:110});
  assert.equal(withdrawal.external,-4400);
  assert.equal(change(opening,{value:6600,tracked:true,flows:[withdrawal]}),1000);
});
test('trade cash is internal and insufficient funds reject before mutation',()=>{
  const cash={id:'cash',type:'Cash',price:1,qty:500};
  const security={qty:10,price:60};
  assert.throws(()=>transaction(null,security,cash,60));
  const buy=transaction(null,security,cash,50);
  assert.equal(buy.external,0);
  assert.equal(buy.settlement,-500);
  const sell=transaction(security,{qty:0,price:60},cash,60);
  assert.equal(sell.settlement,600);
  assert.equal(change(opening,{value:10100,tracked:true,flows:[buy,sell]}),100);
});
test('unknown historical flows remain unknown',()=>{
  assert.equal(change({value:7000},opening),null);
  assert.equal(performance([{value:10},opening]),null);
});
test('review intervals cross leap days and years, closed cases have no date',()=>{
  assert.equal(nextDate('2024-02-01',30),'2024-03-02');
  assert.equal(nextDate('2025-12-20',30),'2026-01-19');
  for(const status of ['Closed','Invalidated','Thesis invalidated'])assert.equal(nextDate('2025-01-01',90,status),null);
});
test('compound EPS and annualized price change, optional reference price',()=>{
  const p=scenario(10,10,2,10,100);
  assert.equal(p.projected.toFixed(2),'12.10');
  assert.equal(p.implied.toFixed(2),'121.00');
  assert.equal(p.annual.toFixed(2),'10.00');
  assert.equal(scenario(10,-10,2,10,null).annual,null);
  for(const args of [[0,1,2,10],[-2,1,2,10],[2,-100,2,10],[2,1,0,10],[2,null,2,10],[2,1,2,0]])assert.equal(scenario(...args),null);
});
test('same periods and sectors only',()=>{
  assert(comparable(['FY2025',' fy2025 ']));
  assert(!comparable(['FY2025','Q1 FY2025']));
  assert(!comparable(['','']));
  assert(bank('Banks - Regional'));assert(!bank('Manufacturing'));
});

const {coverage,listing}=require('../notebook');
const position=(symbol,extra={})=>({type:'Stock',qty:1,symbol,...extra});
const study=(ticker,exchange,status,nextReviewAt,updatedAt)=>({
  versions:[{ticker:'OLD',exchange:'BSE'},{ticker,exchange}],status,nextReviewAt,updatedAt
});
test('exchange-specific keys, malformed or missing symbols and latest snapshots',()=>{
  assert.equal(listing('  nse:M&m.ns ').key,'NSE:M&M');
  assert.equal(listing('BSE:abc.NS').key,null);
  assert.equal(listing('ABC.BO','NSE').key,null);
  assert.equal(listing('','BSE').key,null);
  const records=[study('abc','nse','Watchlist','2026-01-04'),study('abc','BSE','Closed','2025-12-31')];
  const r=coverage([position('abc'),position('ABC.NS'),position('abc.bo'),position('OLD.BO'),
    position(''),position(null),position('abc',{type:'ETF'}),position('C',{type:'Cash'}),position('D',{qty:0})],
    records,'2026-01-04');
  assert.deepEqual([r.total,r.saved,r.overdue,r.missing],[5,2,0,2]);
  assert.deepEqual(r.rows.map(x=>x.label),['Review due','Review due','Research closed','Not researched','Not researched','Not researched']);
});
test('duplicate research prioritizes earliest outstanding review and counts each listing once',()=>{
  const records=[study('ABC','NSE','Active research','2026-01-02'),study('ABC','NSE','Watchlist','2026-01-01'),
    study('ABC','NSE','Closed','2025-12-20'),study('ABC','NSE','Active research','2027-01-01')];
  const r=coverage([position('ABC.NS'),position('abc')],records,'2026-01-04');
  assert.equal(r.rows[0].record,records[1]);
  assert.deepEqual([r.total,r.saved,r.overdue],[1,1,1]);
  const active=study('ABC','NSE','Active research',null,'2026-03-04');
  assert.equal(coverage([position('ABC')],[...records.slice(2),active],'2026-01-04').rows[0].record,active);
});
