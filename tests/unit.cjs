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
