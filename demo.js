// The demo is its own page lifetime. No session, guest key or persistent drafts.
const Demo = (() => {
  const active = new URLSearchParams(location.search).get('demo') === '1';
  const day = offset => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 10);
  };
  const samples = [
    ['Reed & Vale', 'REED', 144, 12, 8, 18, 0.35, 'Refillable glass jars', 'Food brands'],
    ['Fernfold Paper', 'FERN', 112, 9, 7, 15, 0.21, 'Recycled cartons', 'Online retailers'],
    ['Cove & Loom', 'COVE', 165, 10, 11, 17, 0.42, 'Reusable fabric wraps', 'Gift shops']
  ];
  function seed(){
    const researchRecords = samples.map(([companyName,ticker,price,growth,eps,roe,debt,products,customers],i)=>{
      const due = [-3,5,5][i];
      const researchDate = day(due - 30);
      const capturedAt = researchDate + 'T10:00:00Z';
      const latest = {
        companyName,ticker,exchange:'Other',sector:'Packaging',researchDate,capturedAt,
        status:'Active research',reviewInterval:'30',horizon:'1–3 years',products,customers,
        businessModel:'Repeat orders for packaging sold by the case.',
        reportingPeriod:'FY2026',valuationDate:day(-35),referencePrice:price,eps,
        revenueGrowth:growth,netProfit:[48,35,44][i],netProfitGrowth:i?growth-2:20,
        netMargin:[12,10,11][i],roe,roce:roe+2,debtToEquity:debt,netDebt:[21,14,25][i],
        pe:price/eps,pb:[3,2.4,2.6][i],
        dataSourceMetadata:{provider:'Fictional annual report',dataUpdatedAt:day(-35),derived:['pe']},
        whySelected:'I want to see whether repeat orders can cover the cost of expansion.',
        growthExpectations:'Sales could grow 10% if the largest customers renew.',
        risks:'Two customers account for half of sales.',
        catalysts:'A new distribution contract could increase order volumes.',
        scenarios:{eps,price,years:3,g0:2,g1:7,g2:12,m0:12,m1:15,m2:18}
      };
      const versions=[latest],reviews=[];
      if(!i){
        latest.actualResults='Sales rose 12%. One major contract is still up for renewal.';
        const original={...latest,researchDate:day(-123),capturedAt:day(-123)+'T10:00:00Z',
          reportingPeriod:'FY2025',valuationDate:day(-123),referencePrice:105,eps:7,pe:15,
          revenueGrowth:6,netProfit:40,netProfitGrowth:5,roe:15,actualResults:'',scenarios:null,
          dataSourceMetadata:{provider:'Fictional annual report',dataUpdatedAt:day(-123)},
          whySelected:'Can a returnable jar bring customers back each quarter?'};
        versions.unshift(original);
        reviews.push({reviewedAt:researchDate,interval:30,versionId:capturedAt,
          outcome:'Partially validated',notes:'Growth exceeded my estimate. Check the next renewal.'});
      }
      return {id:'demo-'+ticker,companyName,ticker,createdAt:versions[0].capturedAt,updatedAt:capturedAt,
        status:latest.status,nextReviewAt:Notebook.nextDate(researchDate,30,latest.status),versions,reviews};
    });
    const holdings=samples.slice(0,2).map(([name,symbol,price],i)=>({
      name,symbol,price,qty:50,cost:[120,115][i],type:'Stock',id:'sample-'+i,priceSource:'Fictional'
    }));
    const snapshots=[12250,12300,12200,12550,12600,12550,12700].map((value,i)=>({
      date:day(i-7),value,tracked:true,flows:[]
    }));
    return {holdings,snapshots,researchRecords};
  }
  function enter(){
    const $ = id => document.getElementById(id);
    $('authGate').classList.add('is-hidden');
    document.querySelector('.shell').classList.remove('is-hidden');
    $('demoBanner').hidden=false;
    $('exitDemo').hidden=false;
    document.querySelector('.backup').hidden=true;
    document.querySelector('[data-export=json]').hidden=true;
    ['refreshBtn','rFetch','rRetry'].forEach(id=>$(id).hidden=true);
    $('priceStatus').textContent='Fictional prices. Live market data is off in the demo.';
    $('lookupStatus').textContent='Use a fictional company and enter a price.';
    document.querySelector('#researchView .footnote').textContent='Demo changes disappear when you exit or reload.';
    document.querySelector('[data-page=research]').click();
    // Back/forward cache must not restore a departed demo's unsaved records.
    window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
  }
  return {active,seed,enter};
})();
