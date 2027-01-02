// Research enhancements use the existing form and version records.
function researchTools({form, fields, esc, all, today, openForm, draftKey, getLookup, restoreLookup, persist}) {
  const $ = id => document.getElementById(id);
  const field = key => form.elements.namedItem(key);
  const latest = c => c.versions.at(-1);
  const button = (id, title) => `<button type="button" class="btn" id="${id}">${title}</button>`;
  const notes = [
    ['products','What does the company sell?'], ['businessModel','How does it earn money?'],
    ['customers','Who buys from it?'], ['peerContext','How do peers compare? What might explain the difference?'],
    ['competition','Who competes with it?'], ['whySelected','Why this company?'],
    ['growthExpectations','Expected growth'], ['industryOutlook','Industry outlook'],
    ['competitiveAdvantages','Competitive advantages'], ['risks','Business risks'],
    ['catalysts','What could drive change?'], ['invalidationConditions','What would invalidate the thesis?'],
    ['actualResults','What actually happened? Include evidence from the latest results.']
  ];
  // The library and research info buttons share the same definitions.
  const lessons = {
    model: {
      category:'Business basics',
      title:'Business model',
      meaning:'How a company earns money from its customers.',
      example:'A bakery sells 100 loaves at ₹40 each, earning ₹4,000 in sales.',
      why:'Ask which customers return and what it costs to serve them.',
      mistake:'Treating all ₹4,000 as profit before paying for flour, wages and rent.'
    },
    revenue: {
      category:'Business basics',
      title:'Revenue',
      meaning:'Sales earned from goods or services during a period.',
      formula:'For one product, units sold × net price per unit',
      example:'A mill sells 500 boxes at ₹60 each, earning ₹30,000 in revenue.',
      why:'Check whether higher sales came from more units or higher prices.',
      mistake:'Counting a credit sale as cash collected immediately.'
    },
    growth: {
      category:'Growth',
      title:'Revenue growth',
      meaning:'The percentage change in sales between comparable periods.',
      formula:'(Current revenue − prior revenue) ÷ prior revenue × 100',
      example:'Sales rise from ₹80 lakh to ₹100 lakh in one year. Growth is 25%.',
      why:'Look for acquisitions or price increases before assuming demand grew. The calculation needs a positive starting value.',
      mistake:'Comparing one quarter with a full year.'
    },
    thesis: {
      category:'Research mindset',
      title:'Investment thesis',
      meaning:'A written expectation you can test against evidence.',
      example:'A new distribution route could lift annual sales from ₹50 lakh to ₹60 lakh if orders repeat.',
      why:'Write down the result, the reason and the date you will check repeat orders.',
      mistake:'Recording a price target without explaining what the business needs to achieve.'
    },
    invalidation: {
      category:'Research mindset',
      title:'Thesis invalidation',
      meaning:'Evidence that would make you reconsider your original reasoning.',
      example:'You expect a new machine to cut costs from ₹12 to ₹9 per unit. After two full quarters, costs are still ₹12.',
      why:'Check output and input prices. Decide whether the cost saving is delayed or the assumption was wrong.',
      mistake:'Moving the review date every time the evidence challenges your view.'
    },
    pe: {
      category:'Valuation',
      title:'P/E',
      full:'Price to earnings',
      meaning:'Price paid per rupee of annual earnings',
      formula:'Share price ÷ annual EPS',
      example:'₹200 ÷ ₹10 = 20×',
      why:'Shows the earnings multiple implied by the price. Losses make it unhelpful.',
      sector:'Peak profits can make a cyclical producer appear unusually cheap.',
      mistake:'Assuming a lower P/E means a bargain without asking whether earnings can last.'
    },
    pb: {
      category:'Valuation',
      title:'P/B',
      full:'Price to book',
      meaning:'Price relative to accounting equity',
      formula:'Share price ÷ book value per share',
      example:'₹150 ÷ ₹100 = 1.5×',
      why:'Relates price to the net assets behind each share.',
      sector:'Asset quality matters for banks. Software firms may own valuable assets missing from book value.',
      mistake:'Assuming assets can always be sold for their recorded value.'
    },
    roe: {
      category:'Profitability',
      title:'ROE',
      full:'Return on equity',
      meaning:'Profit earned on shareholder funds',
      formula:'Net income ÷ average equity × 100',
      example:'₹12 cr ÷ ₹100 cr = 12%',
      why:'Look for changes in profitability and leverage.',
      sector:'Banks use more leverage than most manufacturers.',
      mistake:'Crediting management for a rise in ROE without checking if borrowing increased or equity fell.'
    },
    roce: {
      category:'Profitability',
      title:'ROCE',
      full:'Return on capital employed',
      meaning:'Operating return on long-term capital',
      formula:'Earnings before interest and tax (EBIT) ÷ average capital employed × 100',
      example:'₹15 cr ÷ ₹100 cr = 15%',
      why:'Tests how efficiently capital is used. Here capital employed means assets less current liabilities.',
      sector:'Useful for factories. Interest is part of banking operations, so use bank-specific measures there.',
      mistake:'Comparing figures calculated with different definitions of capital employed.'
    },
    debtToEquity: {
      category:'Debt & cash flow',
      title:'Debt/equity',
      full:'Debt to equity',
      meaning:'Borrowings relative to owner funds',
      formula:'Interest-bearing debt ÷ equity',
      example:'₹40 cr ÷ ₹80 cr = 0.5×',
      why:'Highlights reliance on borrowing. Check repayment dates too.',
      sector:'Utilities often finance projects with debt. Bank deposits need separate analysis.',
      mistake:'Reading a negative ratio as low debt when losses have made equity negative.'
    },
    ebitdaMargin: {
      category:'Profitability',
      title:'EBITDA margin',
      meaning:'Revenue left before interest, taxes, depreciation and amortisation',
      formula:'EBITDA ÷ revenue × 100',
      example:'₹8 cr ÷ ₹80 cr = 10%',
      why:'Shows operating costs before capital charges. It does not measure cash generation.',
      sector:'Depreciation can be substantial in airlines and smaller in software.',
      mistake:'Comparing companies without checking whether they rent or own their equipment.'
    },
    eps: {
      category:'Profitability',
      title:'EPS',
      full:'Earnings per share',
      meaning:'Earnings per ordinary share',
      formula:'Profit available to ordinary shareholders ÷ weighted average ordinary shares',
      example:'₹60 lakh ÷ 10 lakh shares = ₹6',
      why:'Track the effect of dilution and changes in profit.',
      sector:'Commodity earnings can swing with prices. Compare equivalent cycles and share bases.',
      mistake:'Treating higher EPS as proof of higher profit when a share buyback reduced the share count.'
    },
    revenueCagr: {
      category:'Growth',
      title:'CAGR',
      full:'Compound annual growth rate',
      meaning:'Smoothed annual growth over several years',
      formula:'((Ending value ÷ starting value) ^ (1 ÷ years) − 1) × 100',
      example:'₹100 cr to ₹133.1 cr in 3 years = 10% a year',
      why:'Helps compare growth over equal spans but hides volatility. Use positive starting and ending values.',
      sector:'A cyclical rebound can look very different from steady subscription growth.',
      mistake:'Counting four year-end figures as four years of growth. There are three intervals.'
    },
    freeCashFlow: {
      category:'Debt & cash flow',
      title:'Free cash flow',
      full:'FCF',
      meaning:'Cash remaining after investing in fixed assets',
      formula:'Operating cash flow − capital spending',
      example:'₹30 cr − ₹12 cr = ₹18 cr',
      why:'Shows how much cash could be available for debt repayment or reinvestment.',
      sector:'Factory expansion can reduce cash flow temporarily. This formula is less useful for lenders.',
      mistake:'Assuming a single year of negative free cash flow means the business is failing. Check what it invested in.'
    }
  };
  function lessonBody(item) {
    const sections = [
      ['Meaning',item.meaning], ['Formula',item.formula], ['Fictional example',item.example],
      ['Why it matters',item.why], ['Sector context',item.sector], ['Common mistake',item.mistake]
    ];
    return sections.filter(([,value])=>value)
      .map(([label,value])=>`<h3>${label}</h3><p>${esc(value)}</p>`).join('');
  }

  function buildLibrary() {
    const search=$('learnSearch'), category=$('learnCategory'), library=$('learnLibrary');
    const normalize=value=>value.toLowerCase().replace(/\s*\/\s*/g,'').replace(/[-\s]+/g,' ').trim();
    const cards=[];
    for(const group of ['Business basics','Profitability','Growth','Debt & cash flow','Valuation','Research mindset']){
      category.add(new Option(group,group));
      const section=document.createElement('section');
      section.innerHTML=`<h2 class="card-title">${esc(group)}</h2>`;
      for(const item of Object.values(lessons).filter(term=>term.category===group)){
        const card=document.createElement('details');
        card.className='card';
        card.innerHTML=`<summary><span>${esc(item.title)}${item.full?' · '+esc(item.full):''}</span></summary>
          <div class="lesson-body">${lessonBody(item)}</div>`;
        section.append(card);
        cards.push({card,group,title:normalize(item.title),index:normalize(Object.values(item).join(' '))});
      }
      library.append(section);
    }
    function filter(){
      const query=normalize(search.value);
      let count=0;
      for(const {card,group,title,index} of cards){
        const found=query.length<3 ? title.startsWith(query) || index.split(' ').includes(query) : index.includes(query);
        card.hidden=!!((category.value && category.value!==group) || (query && !found));
        if(!card.hidden)count++;
      }
      for(const section of library.children)section.hidden=!section.querySelector('details:not([hidden])');
      $('learnCount').textContent=count ? count+(count===1?' term':' terms') : 'No terms found. Try another word or category.';
      $('learnClear').hidden=!!count;
    }
    search.oninput=category.onchange=filter;
    $('learnClear').onclick=()=>{search.value=category.value='';filter();search.focus()};
    $('learnStart').onclick=()=>{
      document.querySelector('[data-page="research"]').click();
      $('beginner').click();
    };
    filter();
  }
  buildLibrary();
  function info(k) {
    return lessons[k] ? `<button type="button" class="learn" data-lesson="${k}" aria-label="Explain ${lessons[k].title}">i</button>` : '';
  }
  const panel = document.createElement('dialog');
  panel.className = 'notebook';
  panel.setAttribute('aria-labelledby','panelTitle');
  document.body.append(panel);
  function show(title, content) {
    panel.innerHTML = `<div class="panel-head"><h2 id="panelTitle">${esc(title)}</h2>${button('closePanel','Close')}</div>${content}`;
    $('closePanel').onclick = () => panel.close();
    panel.showModal();
    panel.scrollTop = 0;
  }
  panel.addEventListener('close',()=>{if(!panel.open)panel.replaceChildren()});
  for (const k of Object.keys(lessons)) field(k)?.labels[0].insertAdjacentHTML('afterend', info(k));
  document.addEventListener('click', e => {
    const lesson = lessons[e.target.closest('[data-lesson]')?.dataset.lesson];
    if (!lesson) return;
    show(lesson.title, lessonBody(lesson));
  });

  // All amounts in the fictional statements are lakh except basic EPS.
  const coffeeReport = {
    revenue:100, profit:20, eps:20, longLoan:22, shortLoan:8, operating:10
  };
  const practiceFigures = {
    revenue:coffeeReport.revenue/100, netProfit:coffeeReport.profit/100,
    eps:coffeeReport.eps, borrowings:(coffeeReport.longLoan+coffeeReport.shortLoan)/100,
    operatingCashFlow:coffeeReport.operating/100
  };
  function annualReport(){
    const r=coffeeReport;
    const statement=(title,subtitle,rows)=>`<section class="ar-sheet"><h3>${title}</h3><p>${subtitle}</p>
      <dl>${rows.map(([label,amount,highlight])=>`<div class="${highlight?'ar-find':''}"><dt>${label}</dt><dd>${amount}</dd></div>`).join('')}</dl></section>`;
    const questions=[
      ['revenue','Revenue','Revenue from operations is sales before costs. Divide the lakh figure by 100.'],
      ['netProfit','Net profit','Use profit after tax for the year. Divide by 100.'],
      ['eps','Basic EPS','Read the rupees per share line directly. Do not divide by 100.'],
      ['borrowings','Borrowings','Add both borrowing rows, then divide by 100. Leave Net debt blank.'],
      ['operatingCashFlow','Operating cash flow','Find net cash from operating activities. Divide by 100.']
    ];
    show('Read Your First Annual Report',`<div class="ar-guide">
      <nav aria-label="Annual report sections"><button type="button" data-jump-ar=".ar-cover">View statements ↓</button><button type="button" data-jump-ar="#arQuiz">Try the quiz ↓</button></nav>
      <p>Find five figures in Rainbell Coffee’s fictional accounts, then try them in Beginner Research.</p>
      <h3>Find the original report</h3>
      <p>On the company’s official website, open <strong>Investors → Annual reports</strong>. Sometimes it’s under Investor Relations → Financials. Download the PDF for the year you want.</p>
      <p>Or search <a href="https://www.nseindia.com/companies-listing/corporate-filings-annual-reports" target="_blank" rel="noopener noreferrer">NSE annual reports</a> by company or symbol. On <a href="https://www.bseindia.com/" target="_blank" rel="noopener noreferrer">BSE</a>, find the company by name or scrip code and look for its annual report in corporate filings. Check the company name and year on the cover.</p>
      <h3>Check the column heading first</h3>
      <p><strong>Year or quarter?</strong> “Year ended 31 March” covers 12 months. “Quarter ended 31 March” covers three. Use the year column for annual figures. A ₹25 lakh quarter alone can’t tell you the year’s sales.</p>
      <p><strong>Group or parent?</strong> Standalone covers the parent alone. Consolidated includes its subsidiaries and removes sales within the group. If the parent sells ₹80 lakh and a subsidiary sells ₹20 lakh, all to outside customers, group sales are ₹100 lakh. Keep the same basis across statements and years.</p>
      <p><strong>Which units?</strong> ₹100 lakh = ₹1 crore. Divide lakh by 100 for Fieldnote’s ₹ Cr fields. For example, ₹35 lakh becomes 0.35. If the report already says ₹ crore, copy the number directly. EPS stays in rupees per share.</p>
      <p>Search the PDF for the labels highlighted below. Use the financial statements and their notes. If you can’t confirm a figure, leave it blank.</p>
      <div class="ar-cover" tabindex="-1"><strong>Rainbell Coffee</strong>Fictional standalone annual report · FY 2025–26<br>₹ lakh except EPS · Green rows mark the figures to find.</div>
      ${statement('1 · Income statement','Statement of profit and loss · Year ended 31 March 2026',[
        ['Revenue from operations',r.revenue,true],['Expenses including tax',80],['Profit for the year after tax',r.profit,true],['Basic EPS (₹ per share)',r.eps,true]])}
      <p>Rainbell sold coffee worth ₹100 lakh. After expenses, ₹20 lakh remained. With one lakh ordinary shares throughout the year, that is ₹20 per share.</p>
      <details><summary>How does EPS work?</summary>${lessonBody(lessons.eps)}</details>
      ${statement('2 · Balance sheet','Assets and how they were funded · As at 31 March 2026',[
        ['Equipment',40],['Money owed by customers',10],['Cash and cash equivalents',10],['Total assets',60],
        ['Equity',30],['Non-current borrowings',r.longLoan,true],['Current borrowings',r.shortLoan,true],['Total equity and liabilities',60]])}
      <p>Add the long-term and short-term loans here. Check the borrowing notes for any current instalments already counted. Borrowings are before subtracting cash. Net debt is a separate measure.</p>
      ${statement('3 · Cash flow statement','Year ended 31 March 2026 · Parentheses mean cash out',[
        ['Cash collected from customers',90],['Operating payments including tax','(80)'],['Net cash from operating activities',r.operating,true],['Equipment purchases','(40)'],['Loans and shares issued',40],['Opening cash',0],['Closing cash',10]])}
      <p>Customers still owe ₹10 lakh. That’s why cash from operations is lower than profit. Use the operating subtotal even if closing cash happens to match it.</p>
      <form id="arQuiz" tabindex="-1" autocomplete="off" novalidate>
        <h3>Try it · Enter the five figures</h3>
        <p>Use Fieldnote units. Type numbers only, without ₹ or commas. In Beginner Research, EPS appears in the Valuation step.</p>
        ${questions.map(([k,label])=>`<label>${label} (${k==='eps'?'₹ per share':'₹ Cr'})<input name="${k}" inputmode="decimal" type="number" step="any" aria-describedby="ar-${k}"><small id="ar-${k}"></small></label>`).join('')}
        <button class="btn primary" type="submit">Check answers</button>
        <button type="button" data-jump-ar=".ar-cover">Review statements ↑</button>
        <p role="status"></p>
        <div id="arTransfer" hidden><a class="btn primary" target="_blank" rel="noopener noreferrer" href="?demo=1#rainbell-report">Use figures in a new demo tab ↗</a>
        <p>Opens a fictional Rainbell form at Financial health. Your current work stays here. Nothing is saved to your account.</p></div>
      </form></div>`);
    for(const link of panel.querySelectorAll('[data-jump-ar]')){
      link.onclick=()=>{
        const target=panel.querySelector(link.dataset.jumpAr);
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start'});
      };
    }
    const quiz=$('arQuiz'), status=quiz.querySelector('[role=status]'), transfer=$('arTransfer');
    quiz.oninput=event=>{
      transfer.hidden=true;
      status.textContent='';
      event.target.removeAttribute('aria-invalid');
      $('ar-'+event.target.name).textContent='';
    };
    quiz.onsubmit=event=>{
      event.preventDefault();
      let first;
      let score=0;
      for(const [k,,hint] of questions){
        const input=quiz.elements[k], ok=input.valueAsNumber===practiceFigures[k];
        input.setAttribute('aria-invalid',String(!ok));
        $('ar-'+k).textContent=ok?'Correct':hint;
        if(ok)score++;else if(!first)first=input;
      }
      transfer.hidden=!!first;
      status.textContent=score+' of 5 correct. '+(first?'Use the hints and try again.':'Ready for Beginner Research.');
      if(first)first.focus();else transfer.querySelector('a').focus();
    };
  }
  $('readReport').onclick=annualReport;

  const steps = [
    ['Business','companyName ticker exchange sector researchDate products businessModel customers'],
    ['Financial health','reportingPeriod sourceUrl revenue revenueGrowth netProfit netProfitGrowth operatingCashFlow freeCashFlow borrowings netDebt debtToEquity roe roce revenueCagr ebitdaMargin'],
    ['Valuation','referencePrice valuationDate eps pe pb peerContext'],
    ['Risks','competition risks catalysts invalidationConditions'],
    ['Conclusion','whySelected growthExpectations actualResults horizon reviewInterval nextReviewDate status']
  ];
  for (const [k,label] of notes) {
    if (field(k)) continue;
    const anchor = ({products:'sector',businessModel:'products',customers:'businessModel',peerContext:'pb',competition:'competitiveAdvantages',actualResults:'invalidationConditions'})[k];
    field(anchor).closest('.field').insertAdjacentHTML('afterend',`<div class="field full"><label for="note-${k}">${label}</label><textarea name="${k}" id="note-${k}"></textarea></div>`);
  }
  field('referencePrice').closest('.field').insertAdjacentHTML('afterend','<div class="field"><label for="valuationDate">Price date for manual valuation ratios</label><input id="valuationDate" name="valuationDate" type="date"></div>');
  field('reviewInterval').closest('.field').insertAdjacentHTML('afterend','<div class="field"><label for="dueDate">Next review date (optional override)</label><input id="dueDate" name="nextReviewDate" type="date"></div>');
  field('peerContext').closest('.field').insertAdjacentHTML('afterend',`<div class="field full" id="scenarioField">${button('model','Valuation scenarios')}<span id="modelNote"></span></div>`);
  form.insertAdjacentHTML('beforebegin','<div id="guide" tabindex="-1" aria-live="polite"></div>');
  const submit = form.querySelector('[type=submit]');
  submit.insertAdjacentHTML('beforebegin',button('draft','Save draft')+button('back','Back'));
  let guided=false, step=0, completed=0, assumptions=null;
  function paint() {
    const [title,keys] = steps[step];
    const lender=Notebook.bank(field('sector').value);
    $('guide').hidden = !guided;
    $('guide').innerHTML = `<strong>Step ${step+1} of 5 · ${title}</strong><span class="guide-count">${completed} of 5 complete</span><progress aria-label="Research steps completed" max="5" value="${completed}"></progress><p>Leave unknown figures blank. Only the company name and your reason are required.</p>`;
    if(guided && (step===1 || step===2)){
      $('guide').insertAdjacentHTML('beforeend',button('reportHelp','Where do I find this number?'));
      $('reportHelp').onclick=annualReport;
    }
    document.querySelector('.jumps').hidden = guided;
    for (const block of form.querySelector('.form').children) {
      const name = block.querySelector('[name]')?.name;
      const visible = block.id==='scenarioField' ? step===2 : block.matches('.r-panel') ? step===0 : keys.split(' ').includes(name);
      block.hidden = guided && (!visible || (lender && ['roce','debtToEquity','borrowings','netDebt','freeCashFlow','ebitdaMargin','operatingCashFlow'].includes(name)));
    }
    $('draft').hidden=!guided;
    $('back').hidden=!guided||!step;
    submit.textContent=guided&&step<4?'Next':'Save research snapshot';
    $('modelNote').textContent=assumptions?'Assumptions attached':'';
    if(guided) {
      $('researchModalTitle').textContent='Beginner Research';
      form.closest('.modal').scrollTop=0;
      $('guide').focus({preventScroll:true});
    }
  }
  function start(beginner, saved) {
    guided=beginner;
    step=saved?.step||0;
    completed=step;
    assumptions=saved?.assumptions||null;
    if(saved){
      for(const [key,value] of Object.entries(saved.values))if(field(key))field(key).value=value;
      restoreLookup(saved.lookup);
    }
    form.noValidate=guided;
    paint();
  }
  function advance() {
    if(!guided)return false;
    for(const el of form.elements){
      if(!el.name || el.closest('[hidden]'))continue;
      if(!el.reportValidity())return true;
    }
    if(step===4)return false;
    step++;completed=Math.max(completed,step);paint();return true;
  }
  $('back').onclick=()=>{step--;paint()};
  let holdingDraft='';
  const demoDrafts=new Map();
  const drafts=Demo.active?{
    setItem:(k,v)=>demoDrafts.set(k,v),getItem:k=>demoDrafts.get(k),removeItem:k=>demoDrafts.delete(k)
  }:{setItem:(k,v)=>localStorage.setItem(k,v),getItem:k=>localStorage.getItem(k),removeItem:k=>localStorage.removeItem(k)};
  const currentDraft=()=>draftKey()+holdingDraft;
  $('draft').onclick=()=>{
    try {
      drafts.setItem(currentDraft(),JSON.stringify({step,values:Object.fromEntries(new FormData(form)),lookup:getLookup(),assumptions}));
      $('guide').querySelector('p').textContent=Demo.active?'Draft saved until exit or reload.': holdingDraft?'Draft saved. Open Research on this holding to resume.':'Draft saved on this device. Choose Beginner Research to resume.';
    } catch { $('guide').querySelector('p').textContent='Draft could not be saved. Check browser storage.' }
  };
  function beginHolding(h,ref){
    holdingDraft=h?':holding:'+h.id+':'+(ref.key||'unknown'):'';
    let saved;
    try{saved=JSON.parse(drafts.getItem(currentDraft()))}catch{}
    openForm(null,true,saved);
    if(!h||saved)return;
    field('companyName').value=h.name;
    field('ticker').value=ref.ticker;
    field('exchange').value=ref.key?ref.exchange:'Other';
    $('rLookupStatus').textContent=ref.key?'Check the company and exchange before continuing.':'Check the ticker and exchange. Research cannot be linked until both match the holding.';
  }
  $('beginner').onclick=()=>beginHolding();
  function coffeeExercise([reason='',risk='',change='']){

    if(!Demo.active)return;
    document.querySelector('[data-page="research"]').click();
    holdingDraft=':coffee';
    openForm(null,true);
    const example={
      companyName:'Rainbell Coffee',exchange:'Other',sector:'Packaged coffee',
      products:'Roasted coffee packs',customers:'Households and offices',
      businessModel:'Sells 1 lakh packs at ₹100 each.',competition:'Other roasters and instant coffee brands',
      revenue:1,netProfit:0.2,operatingCashFlow:0.1,reportingPeriod:'Fictional year 1',
      whySelected:reason,risks:risk,invalidationConditions:change
    };
    for(const [key,value] of Object.entries(example))field(key).value=value;
    $('rLookupStatus').textContent='Fictional practice only. Figures are in ₹ crore. Review each step before saving in demo.';
  }
  if(Demo.active)window.FieldnoteApp.startSampleResearch=()=>coffeeExercise([]);
  // Called once on a fresh demo page. Never import values from the URL.
  if(Demo.active)window.FieldnoteApp.startReportPractice=()=>{
    coffeeExercise([]);
    holdingDraft=':annual-report';
    field('reportingPeriod').value='FY 2025–26 · Standalone (fictional)';
    for(const [k,value] of Object.entries(practiceFigures))field(k).value=value;
    step=1;
    paint();
    $('guide').querySelector('p').textContent='Rainbell Coffee · Fictional annual report. Check the ₹ crore amounts here, then see basic EPS in Valuation. Unknown fields are blank.';
  };
  coffeeCourse(window.FieldnoteApp, lessons, coffeeExercise);
  function finish(data) {
    data.researchMode=guided?'guided':'advanced';
    if(guided)drafts.removeItem(currentDraft());
    if(assumptions)data.scenarios=assumptions;
  }

  const cases=['Conservative','Base','Optimistic'];
  const display=n=>!Number.isFinite(n)?'—':n.toLocaleString('en-IN',{maximumFractionDigits:2});
  function projections(a) {
    return cases.map((name,i)=>Notebook.scenario(a.eps,a['g'+i],a.years,a['m'+i],a.price));
  }
  function scenarioSummary(a) {
    if(!a)return '';
    return `<p>Hypothetical · EPS ₹${display(a.eps)} · starting price ₹${display(a.price)} · ${display(a.years)} years. Excludes dividends.</p>`+
      projections(a).map((p,i)=>p?`<p><b>${cases[i]}</b> · ${display(a['g'+i])}% growth · ${display(a['m'+i])}× P/E → EPS ₹${display(p.projected)} · implied price ₹${display(p.implied)} · ${p.annual==null?'Starting price needed':display(p.annual)+'% annualized change'}</p>`:'').join('');
  }
  function calculator(initial,save,label) {
    const input=(k,title)=>`<div class="field"><label for="assume-${k}">${title}</label><input id="assume-${k}" name="${k}" type="number" step="any" value="${esc(initial[k])}"></div>`;
    show('Valuation scenarios',`<p>Hypothetical assumptions only. These are neither forecasts nor recommendations. Dividends are excluded.</p>
      <form id="assume"><div class="form">${input('eps','Current annual EPS (₹)')}${input('years','Horizon in whole years')}${input('price','Starting price (₹) for annualized change')}</div>
      ${cases.map((name,i)=>`<h3>${name}</h3><div class="form">${input('g'+i,'Annual EPS growth (%)')}${input('m'+i,'Future P/E (×)')}</div>`).join('')}
      <div id="projection" aria-live="polite"></div><button class="btn primary" id="attach">${label}</button></form>`);
    let values;
    function update(){
      values=Object.fromEntries([...new FormData($('assume'))].map(([k,v])=>[k,v===''?null:Number(v)]));
      const valid=projections(values).every(Boolean)&&(values.price===null||values.price>0);
      $('attach').disabled=!valid;
      $('projection').innerHTML=(valid?'':'<p>Use positive annual EPS, whole years, positive multiples and growth above −100% for all three cases. Leave the starting price blank if unknown. P/E cannot model a loss.</p>')+scenarioSummary(values);
    }
    $('assume').oninput=update;
    $('assume').onsubmit=e=>{e.preventDefault();if(!$('attach').disabled){save(values);panel.close()}};
    update();
  }
  $('model').onclick=()=>calculator(assumptions||{eps:field('eps').value,price:field('referencePrice').value},a=>{
    assumptions=a;$('modelNote').textContent='Assumptions attached';
  },'Attach to snapshot');

  function source(v) {
    const meta=v.dataSourceMetadata||{}, q=v.quote;
    const details=[v.assumptionsOnly?'Assumptions updated · underlying figures carried forward':'',v.reportingPeriod||'Period unknown',meta.attribution||meta.provider||(!v.sourceUrl?'Source not recorded':''),
      v.sourceUrl, meta.providerUrl,meta.filingAsOf,meta.dataUpdatedAt?'Updated '+meta.dataUpdatedAt:'Filing freshness unknown',v.valuationDate?'Manual valuation date '+v.valuationDate:'',meta.stale?'Stale filing':'',
      meta.staleFields?.length?'Stale fields · '+meta.staleFields.join(', '):'',
      q?.provider,q?.asOf?'Quote '+new Date(q.asOf).toLocaleString('en-IN'):v.referencePrice!=null?'Quote time unknown':'',
      q?.asOf&&Date.now()-Date.parse(q.asOf)>86400000?'Stale quote':'',
      v.capturedAt?'Saved '+new Date(v.capturedAt).toLocaleString('en-IN'):''];
    return `<p class="provenance">${esc(details.filter(Boolean).join(' · '))}</p>`;
  }
  function origin(v,k){
    const m=v.dataSourceMetadata;
    if(m?.manualFields?.includes(k))return 'Manual';
    if(m?.derived?.includes(k))return 'Calculated';
    return m?.origins?.[k]|| (m?.provider?'Provider snapshot':'Origin unknown');
  }
  function metrics(v,interactive=true) {
    return fields.filter(([k])=>v[k]!=null&&v[k]!=='').map(([k,l])=>
      `<span>${esc(l)} ${interactive?info(k):''}<b>${esc(v[k])}</b><small>${esc(origin(v,k))}${v.dataSourceMetadata?.staleFields?.includes(k)?' · Stale':''}</small></span>`).join('');
  }
  // The notebook reads the saved snapshot. Keep the original metrics renderer
  // for comparisons, historical versions and export.
  const definitions={
    referencePrice:'Share price used for this snapshot.',
    marketCap:'Market value of all outstanding shares.',
    revenue:'Sales earned before deducting expenses.',
    revenueGrowth:'How much sales changed from the comparison period.',
    operatingProfit:'Profit earned from running the business.',
    operatingMargin:'Operating profit for every ₹100 of sales.',
    netProfit:'Earnings left after costs and tax.',
    netProfitGrowth:'How much earnings changed from the comparison period.',
    eps:'Earnings attributable to each ordinary share.',
    roe:'Profit relative to the money shareholders have invested.',
    roce:'Operating return on the capital used by the business.',
    debtToEquity:'Borrowed funds for each rupee of shareholder equity.',
    promoterHolding:'Share of the company held by its promoters.',
    fiiHolding:'Share held by foreign institutional investors.',
    diiHolding:'Share held by domestic institutional investors.',
    pe:'Share price divided by annual earnings per share.',
    pb:'Share price divided by book value per share.',
    evEbitda:'Enterprise value divided by earnings before interest, tax, depreciation and amortisation.',
    weekHigh:'Highest share price in the preceding 52 weeks.',
    weekLow:'Lowest share price in the preceding 52 weeks.',
    dayHigh:'Highest price on the recorded trading day.',
    dayLow:'Lowest price on the recorded trading day.',
    volume:'Number of shares traded in the recorded period.',
    previousClose:'Closing share price from the previous trading session.',
    ebitda:'Earnings before interest, tax, depreciation and amortisation.',
    ebitdaMargin:'EBITDA earned for every ₹100 of sales.',
    netMargin:'Profit left from every ₹100 of sales after costs and tax.',
    revenueCagr:'Annualised rate of sales growth over three years.',
    operatingCashFlow:'Net cash generated or used by ordinary operations.',
    freeCashFlow:'Operating cash flow less capital spending.',
    capex:'Spending on long-term assets such as equipment.',
    netWorth:'Assets left after subtracting liabilities.',
    borrowings:'Total short-term and long-term loans before deducting cash.',
    netDebt:'Debt remaining after subtracting cash and cash equivalents.',
    pledged:'Promoter shares pledged as collateral for borrowing.',
    bookValue:'Shareholders’ equity per ordinary share.',
    targetPrice:'The price assumption saved in this snapshot.'
  };
  const bookGroups=[
    ['Profitability and growth','revenueGrowth netProfit netMargin roe roce eps netProfitGrowth revenue operatingProfit operatingMargin ebitda ebitdaMargin revenueCagr'],
    ['Debt and cash flow','debtToEquity netDebt operatingCashFlow freeCashFlow borrowings netWorth capex'],
    ['Shareholding','promoterHolding pledged fiiHolding diiHolding'],
    ['Valuation multiples','pe pb evEbitda bookValue marketCap referencePrice targetPrice'],
    ['Trading figures','previousClose dayHigh dayLow weekHigh weekLow volume']
  ];
  function miniTrend(versions,k,unit){
    if(!unit||versions.length<2)return '';
    const last=versions.filter(v=>!v.assumptionsOnly).at(-1);
    const series=Notebook.trends(versions,k,unit).series.find(s=>s.points.length>1 && s.points.at(-1).v===last);
    if(!series)return '';
    const rows=series.rows.slice(-12);
    const points=rows.filter(p=>!p.reason);
    if(points.length<2)return '';
    const values=points.map(p=>p.value),lo=Math.min(...values),hi=Math.max(...values);
    const label=series.name+' · '+rows.map(p=>p.period+' '+(p.reason||p.raw+' '+unit)).join(', ');
    let path='',dots='',join=false;
    rows.forEach((p,i)=>{
      if(p.reason){join=false;return}
      const x=5+190*i/(rows.length-1),y=lo===hi?22:37-30*(p.value-lo)/(hi-lo);
      path+=(join?'L':'M')+x+' '+y;
      dots+='<circle cx="'+x+'" cy="'+y+'" r="3"/>';
      join=true;
    });
    return `<figure class="book-mini"><svg viewBox="0 0 200 44" role="img" aria-label="${esc(label)}">
      <title>${esc(label)}</title><path d="${path}" stroke="currentColor" stroke-width="2" fill="none"/>${dots}</svg>
      <figcaption><span>${esc(rows[0].period)}</span><span>${esc(rows.at(-1).period)}</span></figcaption></figure>`;
  }
  function notebookCards(versions,valuation){
    const v=versions.at(-1)||{},m=v.dataSourceMetadata||{};
    function card(k){
      const title=fields.find(([key])=>key===k)[1];
      const unit=title.includes('(%)')?'%':title.includes('₹ Cr')?'₹ Cr':
        ['eps','bookValue'].includes(k)?'₹/share':['pe','pb','evEbitda','debtToEquity'].includes(k)?'×':'';
      const value=v[k],missing=value==null||String(value).trim()==='';
      const stale=m.stale||m.staleFields?.includes(k);
      const display=missing?'Not recorded':esc(value)+(unit==='×'?'×':'');
      return `<article class="book-number${missing?' unrecorded':''}" data-metric="${k}">
        <h4>${esc(title)}${info(k)}</h4>
        <strong>${display}</strong><p>${esc(definitions[k])}</p>
        ${missing?'':miniTrend(versions,k,unit)+'<small>'+esc(origin(v,k))+(stale?' · Stale':'')+'</small>'}
      </article>`;
    }
    return (valuation?bookGroups.slice(3):bookGroups.slice(0,3)).map(([heading,keys])=>{
      const group=keys.split(' '),saved=group.filter(k=>v[k]!=null&&String(v[k]).trim()!=='');
      const missing=group.filter(k=>!saved.includes(k));
      return `<section class="book-group"><h3>${heading}</h3>
        <div class="book-grid">${saved.map(card).join('')}</div>
        ${missing.length?`<details class="book-missing"><summary>Not recorded · ${missing.length} ${missing.length===1?'field':'fields'}</summary>
          <div class="book-grid">${missing.map(card).join('')}</div></details>`:''}</section>`;
    }).join('');
  }
  function notebookNotes(v,keys){
    return keys.map(k=>`<section class="book-note"><h3>${esc(notes.find(([id])=>id===k)[1])}</h3><p>${esc(v[k]||'Not recorded')}</p></section>`).join('');
  }
  function narrative(v){
    return notes.filter(([k])=>v[k]).map(([k,l])=>`<div class="research-section"><h3>${l}</h3><p>${esc(v[k])}</p></div>`).join('');
  }
  function full(v,i) {
    return `<details class="journal"><summary>Version ${i+1}${i===0?' · original':''} · ${esc(v.researchDate)}</summary>
      <h3>${esc(v.companyName)} · ${esc(v.ticker)} ${esc(v.exchange)}</h3>
      <p>${esc(v.sector)} · ${esc(v.status)} · Horizon ${esc(v.horizon||'unknown')} · Review every ${esc(v.reviewInterval||'—')} days ${esc(v.nextReviewDate)}</p>
      ${source(v)}<div class="research-meta">${metrics(v)}</div>${narrative(v)}${scenarioSummary(v.scenarios)}
      <details><summary>All saved fields and source metadata</summary><pre>${esc(JSON.stringify(v,null,2))}</pre></details></details>`;
  }
  function comparison(rows,peer) {
    const same=Notebook.comparable(rows.map(v=>v.reportingPeriod));
    const financial=rows.some(v=>Notebook.bank(v.sector));
    const keys=['revenueGrowth','netProfit','netProfitGrowth','roe',...(financial?['eps']:['netMargin','roce','debtToEquity','netDebt']),'pe','pb'];
    const cell=(s)=>`<td>${s}</td>`;
    const stamp=(v,k)=>origin(v,k)==='Manual'||!v.quote?.asOf?v.valuationDate:v.quote.asOf.slice(0,10);
    const stale=(v,k)=>v.dataSourceMetadata?.staleFields?.some(f=>[k,'reportingPeriod',...(['pe','pb'].includes(k)?['referencePrice','eps','bookValue','netWorth']:[])].includes(f));
    return `<p>${peer&&!same?'Incomparable · reporting periods differ or are missing. Select matching snapshots.':financial?'Financial companies · industrial debt, margins and ROCE omitted. Check capital adequacy and asset quality in the filings.':peer?'Check that currencies and accounting bases match.':'Compare changes in context. Check the length of each reporting period.'}</p>
    <div class="compare-scroll" role="region" aria-label="Snapshot comparison" tabindex="0"><table><thead><tr><th>Measure</th>${rows.map(v=>`<th>${esc(v.companyName)}<br>${esc(v.researchDate)}${source(v)}</th>`).join('')}</tr></thead>
    <tbody>${keys.map(k=>{
      const label=fields.find(([id])=>id===k)[1];
      const unmatched=peer&&(!same||rows.some(v=>stale(v,k))||(['pe','pb'].includes(k)&&!Notebook.comparable(rows.map(v=>stamp(v,k))))||
        (k==='netDebt'&&!Notebook.comparable(rows.map(v=>v.dataSourceMetadata?.balanceSheetAsOf||v.reportingPeriod))));
      return `<tr><th>${label}</th>${rows.map(v=>cell(v[k]==null||v[k]===''?'Missing':unmatched?'Incomparable':esc(v[k])+'<br><small>'+esc(origin(v,k))+(stale(v,k)?' · stale':'')+'</small>')).join('')}</tr>`;
    }).join('')}
    ${peer?'':notes.map(([k,l])=>`<tr><th>${l}</th>${rows.map(v=>cell(esc(v[k]||'—'))).join('')}</tr>`).join('')}</tbody></table></div>
    ${peer?'<p>P/E and P/B need a matching quote date as well as a common reporting period.</p>':''}`;
  }
  function compare(first) {
    const companies=all().filter(c=>c.versions?.length);
    const choices=companies.flatMap((c,j)=>c.versions.map((v,i)=>({v,j,i,c})));
    show('Compare companies',`<p>${companies.length<2?'Save research for at least two companies first. ':''}Choose two or three different companies with the same sector and reporting period.</p>
      ${[1,2,3].map(n=>`<label class="field">Company ${n}${n===3?' (optional)':''}<select id="peer${n}"><option value="">Choose a snapshot</option>${choices.map(({v,c,i},idx)=>`<option value="${idx}" ${n===1&&first===c&&latest(c)===v?'selected':''}>${esc(v.companyName)} · ${esc(v.sector||'No sector')} · ${esc(v.reportingPeriod||'No period')} · v${i+1}</option>`).join('')}</select></label>`).join('')}
      <div id="peerTable" aria-live="polite"></div>`);
    const update=()=>{
      const picked=[1,2,3].map(n=>choices[$('peer'+n).value]).filter(Boolean);
      const rows=picked.map(x=>x.v);
      $('peerTable').innerHTML=rows.length<2?'Choose another company to begin.':
        new Set(picked.map(x=>x.j)).size<rows.length||new Set(rows.map(v=>(v.ticker||v.companyName).trim().toUpperCase().replace(/\.(NS|BO)$/,''))).size<rows.length?'Choose distinct companies.':
        !Notebook.comparable(rows.map(v=>v.sector))?'Incomparable · add matching sectors in your snapshots.':comparison(rows,true);
    };
    panel.querySelectorAll('select').forEach(el=>el.onchange=update);update();
  }
  $('compare').onclick=()=>compare();
  function track(c) {
    const vs=c.versions,v=latest(c);
    $('peerDetail').onclick=()=>compare(c);
    $('savedModel').onclick=()=>calculator(v.scenarios||{eps:v.eps,price:v.referencePrice},a=>{
      const capturedAt=new Date().toISOString();
      vs.push({...v,capturedAt,researchDate:today(),scenarios:a,assumptionsOnly:true});
      c.updatedAt=capturedAt;persist();
    },'Save as new snapshot with existing figures');
    if(vs.length<2)return;
    const update=()=>{
      const newer=vs[$('newer').value];
      $('progressBody').innerHTML=`<h3>Original expectation</h3><p>${esc(vs[0].growthExpectations||vs[0].whySelected||'None recorded')}</p>
      <h3>Actual results</h3><p>${esc(newer.actualResults||'Record what happened in a new snapshot or review below.')}</p>
      ${comparison([vs[0],newer],false)}
      ${(c.reviews||[]).filter(r=>r.versionId===newer.capturedAt).map(r=>`<p><b>${esc(r.outcome)}</b> · ${esc(r.notes)}</p>`).join('')}`;
      $('reviewForm').querySelector('button').textContent='Save review for v'+(Number($('newer').value)+1);
    };
    $('newer').onchange=update;update();
  }
  function progress(vs){
    return `<div class="research-section"><h3>Thesis progress</h3>${vs.length<2?'<p>Save a new snapshot to compare results with your original reasoning.</p>':
      `<label class="field">Compare the original with<select id="newer">${vs.slice(1).map((v,i)=>`<option value="${i+1}" ${i===vs.length-2?'selected':''}>Version ${i+2} · ${esc(v.researchDate)}${v.assumptionsOnly?' · assumptions only':''}</option>`).join('')}</select></label><div id="progressBody"></div>`}</div>`;
  }
  function showTrends(versions){
    const keys=Notebook.trendKeys(versions), metric=$('trendMetric'), range=$('trendRange');
    const label=k=>Notebook.trendMetrics[k].join(' · ');
    for(const k of keys)metric.add(new Option(label(k),k));
    // Start with a usable chart if the first metric is missing.
    let data;
    function choose(){
      data=Notebook.trends(versions,metric.value);
      range.replaceChildren(...data.series.map((s,i)=>new Option(s.name,String(i))));
      range.parentElement.hidden=data.series.length<2;
      draw();
    }
    function draw(){
      const key=metric.value, [name,unit]=Notebook.trendMetrics[key];
      const series=data.series[range.value||0];
      const {rows=[],points=[],change=null}=series||{};
      const number=n=>Number(n.toPrecision(12)).toString();
      const amount=raw=>unit==='₹/share'?'₹'+raw+' per share':raw+(unit==='₹ Cr'?' ':'')+unit;
      const dates=v=>{
        const m=v.dataSourceMetadata||{};
        return [origin(v,key),m.attribution||m.provider,v.sourceUrl||m.providerUrl,
          m.filingAsOf&&'Filing '+m.filingAsOf,m.dataUpdatedAt&&'Updated '+m.dataUpdatedAt,
          m.retrievedAt&&'Retrieved '+m.retrievedAt,
          key==='debtToEquity'&&m.balanceSheetAsOf&&'Balance sheet '+m.balanceSheetAsOf,
          key==='pe'&&v.valuationDate&&'Valuation '+v.valuationDate,
          key==='pe'&&v.quote?.asOf&&'Quote '+v.quote.asOf,
          !m.dataUpdatedAt&&!m.retrievedAt&&!m.filingAsOf&&'Source date unknown'
        ].filter(Boolean).join(' · ');
      };
      const notes=[
        data.series.length===1&&series.name+'.', keys.length<9&&'Financial sector metrics only.',
        key==='pe'&&'P/E uses dated valuations and annual periods only.',
        data.unknown&&data.unknown+(data.unknown===1?' snapshot omitted':' snapshots omitted')+' for missing or unsupported periods.',
        data.repeats&&'Repeated periods use the latest usable value.',
        versions.some(v=>v.assumptionsOnly)&&'Assumptions-only snapshots excluded.'
      ].filter(Boolean).join(' ');
      let html='<p class="provenance">'+esc(notes)+'</p>';
      if(change===null){
        html+='<p>Two comparable periods are needed. Save '+esc(name)+' for different periods such as FY2025 and FY2026, using the same units and reporting basis.</p>'+
          button('trendNew','New snapshot');
      }else{
        const delta=(change>0?'+':'')+(unit==='%'?number(change)+(Math.abs(change)===1?' percentage point':' percentage points'):amount(number(change)));
        html+='<p><strong>'+esc(delta)+'</strong> · '+points[0].period+' to '+points.at(-1).period+'</p>';
        const high=Math.max(0,...points.map(p=>p.value)),low=Math.min(0,...points.map(p=>p.value));
        const scale=high-low||1, zero=100*(-low)/scale;
        const wide=points.some(p=>amount(p.raw).length>7);
        html+='<div class="trend-plot'+(wide?' wide':'')+'" role="group" aria-label="'+esc(label(key))+' by financial period" style="--zero:'+zero+'%">'+rows.map((p,i)=>{
          const value=p.reason?'—':amount(p.raw);
          const y=100*((p.value??0)-low)/scale;
          return `<button type="button" data-point="${i}" aria-label="${esc(p.period+' · '+(p.reason||value))}">
            <span>${esc(value)}</span><span class="trend-axis">${p.reason?'':'<i class="'+(p.value===0?'zero':'')+'" style="bottom:'+Math.min(zero,y)+'%;height:'+Math.abs(zero-y)+'%"></i>'}</span>
            <span>${p.period}</span></button>`;
        }).join('')+'</div><p class="provenance" id="trendReadout" role="status"></p>';
      }
      if(rows.length)html+=`<details class="trend-table"><summary>View figures and sources</summary>
        <div class="compare-scroll" role="region" aria-label="Financial trend figures" tabindex="0">
        <table><caption>${esc(label(key))}</caption><thead><tr><th scope="col">Financial period</th><th scope="col">Value</th><th scope="col">Source and dates</th><th scope="col">Research date</th></tr></thead>
        <tbody>${rows.map(p=>`<tr><th scope="row">${p.period}</th><td>${esc(p.reason||amount(p.raw))}</td><td>${esc(dates(p.v))}</td><td>${esc(p.v.researchDate||'Unknown')}</td></tr>`).join('')}</tbody></table></div></details>`;
      const body=$('trendBody');
      body.innerHTML=html;
      if(change===null){
        $('trendNew').onclick=()=>$('newVersionBtn').click();
        return;
      }
      function read(p){
        $('trendReadout').textContent=p.period+' · '+(p.reason||amount(p.raw))+' · '+dates(p.v)+' · Research date '+(p.v.researchDate||'Unknown');
      }
      for(const b of body.querySelectorAll('[data-point]')){
        b.onmouseenter=b.onfocus=b.onclick=()=>read(rows[b.dataset.point]);
      }
      read(points.at(-1));
    }
    metric.value=keys.find(k=>Notebook.trends(versions,k).series.some(s=>s.points.length>=2))||keys[0];
    metric.onchange=choose;
    range.onchange=draw;
    choose();
  }
  return {notebookCards,notebookNotes,showTrends,beginHolding,show,start,advance,finish,source,metrics,narrative,full,progress,track,scenarioSummary};
}

// The course saves only small choice indices. All example text comes from this file.
function coffeeCourse(app, lessons, practice) {
  const $ = id => document.getElementById(id);
  const panel = $('zeroLesson'), toggle = $('zeroOpen');
  const prompts = [
    ['My reason', 'Repeat orders could increase sales.', 'More office customers could increase sales.'],
    ['My risk', 'A cheaper rival could take customers.', 'Higher bean costs could reduce profit.'],
    ['I would reconsider if', 'Repeat orders fall for two quarters.', 'Office customers decline for two quarters.']
  ];
  const steps = [
    {
      title:'Owning a share',
      text:'A share is a small piece of ownership in a company. People also call shares stocks. Imagine Rainbell Coffee has issued 1,00,000 equal shares. Owning some gives you a stake in the whole business, not a particular machine or bag of beans.',
      visual:['1,00,000 shares in total','You hold 1,000 shares','1,000 ÷ 1,00,000 = 1%'],
      note:'NSE (National Stock Exchange) and BSE (Bombay Stock Exchange) are Indian markets where people trade listed shares. The same company can be listed on both. Picture 100 equal slices of Rainbell. Your 1,000 shares fill one slice.',
      ask:'If you hold 1,000 of these shares, what do you own?',
      answers:['1% of Rainbell Coffee','1% of each day’s cash sales'], correct:0,
      why:'You own 1 in every 100 shares. The company uses its sales money to pay expenses and run the business.'
    },
    {
      title:'Price vs value',
      text:'The price tag is for one share. Multiply it by the number of shares to see what the market values all the shares at. Imagine Rainbell splits each share into ten smaller ones. The business stays the same. A lakh is 1,00,000 and a crore is 100 lakh.',
      visual:['Before · 1 lakh × ₹1,000','After · 10 lakh × ₹100','Both total ₹10 crore'],
      note:'A dividend is money a company may pay shareholders. It is never guaranteed. If you pay ₹100, receive a ₹2 dividend and sell for ₹80, you still lose ₹18 before fees and taxes.',
      ask:'Did the ₹100 price make the whole business cheaper?',
      answers:['Yes, the price tag fell','No, there are ten times as many shares'], correct:1,
      why:'The same ownership now takes ten shares instead of one. To judge value, look at what the business can earn and what might go wrong.'
    },
    {
      title:'Understand the business',
      text:'Business model · ' + lessons.model.meaning + ' Rainbell roasts beans and sells coffee packs to households and offices. Think about why an office might reorder each month or switch to a rival.',
      visual:['Roast and pack beans','Sell 1 lakh packs at ₹100 each','Annual revenue · ₹1 crore'],
      note:'Revenue · ' + lessons.revenue.meaning + ' Other roasters and instant coffee brands compete for the same customers. A discount may attract buyers but leave less money per pack.',
      ask:'Which evidence would help you check whether customers keep coming back?',
      answers:['The number of repeat orders','The colour of the new packaging'], correct:0,
      why:'Repeat orders show that customers bought again. Compare similar months and check whether a discount explains the change.'
    },
    {
      title:'Read the numbers',
      text:'In one fictional year, Rainbell earns ₹100 lakh in revenue and has ₹80 lakh in expenses including tax. The ₹20 lakh left is profit. But offices still owe ₹10 lakh. Assume all expenses were paid in cash and there were no other operating cash movements.',
      visual:['Profit · ₹100L − ₹80L = ₹20L','Operating cash flow · ₹90L − ₹80L = ₹10L','Debt still owed · ₹30L'],
      note:'L means lakh. Cash flow tracks money moving in and out. Debt is borrowed money still to be repaid, such as a loan for a roaster. Ask when repayments fall due and when customers will pay.',
      ask:'Why was operating cash flow lower than profit?',
      answers:['The entire loan had to be repaid that year','Customers still owed ₹10 lakh'], correct:1,
      why:'The sale counts towards profit when earned. The cash arrives later. The loan balance alone does not tell you this year’s repayments.'
    },
    {
      title:'Build your first thesis',
      text:'Thesis · ' + lessons.thesis.meaning + ' Pick one reason, one risk and one result that would change your mind. Try to match the evidence to your reason.',
      visual:['Repeat sales grow','A rival cuts prices','Check repeat orders'],
      note:'Imagine reviewing the next two quarterly reports. A quarter is three months. Before choosing, say what a disappointing result would look like for Rainbell.',
      ask:'Which review plan actually tests your idea?',
      answers:['Check customer numbers, repeat orders and costs','Only check whether the share price rose'], correct:0,
      why:'Customer records test the sales story directly. The share price can move for reasons unrelated to sales. Set a review date and compare the results with what you wrote.'
    }
  ];

  let key, state;
  const fresh = () => ({i:0, done:0, picks:[0,0,0]});
  const valid = v => Number.isInteger(v?.done) && v.done>=0 && v.done<=5 &&
    Number.isInteger(v.i) && v.i>=0 && v.i<=Math.min(v.done,4) &&
    Array.isArray(v.picks) && v.picks.length===3 && v.picks.every(n=>[0,1,2].includes(n)) &&
    (v.done<5 || v.picks.every(Boolean));
  function save(){
    if(!key)return;
    try { localStorage.setItem(key,JSON.stringify(state)); }
    catch { $('zeroStorage').textContent='Progress is available only while this page stays open.'; }
  }
  app.lessonProgress=()=>({done:state.done,total:steps.length,next:steps[state.done]?.title});
  const road=$('lessonRoad');
  const stages=steps.map((lesson,index)=>{
    const li=document.createElement('li');
    li.innerHTML='<button type="button"><span class="stage-index">'+(index+1)+'</span><strong></strong><small></small></button>';
    li.querySelector('strong').textContent=lesson.title;
    li.firstChild.onclick=()=>{if(index<=state.done){state.i=index;show()}};
    road.append(li);
    return li;
  });
  function header(){
    stages.forEach((li,index)=>{
      const status=index<state.done?'Completed':index===state.done?'Current':'Upcoming';
      li.dataset.stage=status;
      li.firstChild.disabled=index>state.done;
      li.querySelector('small').textContent=status;
      if(index===state.done)li.firstChild.setAttribute('aria-current','step');
      else li.firstChild.removeAttribute('aria-current');
    });
    $('zeroBar').value=state.done;
    $('zeroCount').textContent=state.done+' of 5 complete';
    $('zeroReset').hidden=panel.hidden && !state.done;
    toggle.textContent=!panel.hidden?'Close lessons':state.done===5?'Review lessons':state.done?'Continue Learning':'Start From Zero';
    toggle.setAttribute('aria-expanded',String(!panel.hidden));
  }
  function close(){
    panel.hidden=true;
    panel.replaceChildren();
    header();
  }
  function launch(picks){
    if(Demo.active)practice(picks.map((n,i)=>prompts[i][n]));
  }
  function show(){
    panel.hidden=false;
    header();
    const {i,done,picks}=state, step=steps[i], last=i===4;
    panel.innerHTML=`
      <h3 id="zeroHeading" tabindex="-1">${i+1}. ${step.title}</h3>
      <p>${step.text}</p>
      <ol class="zero-flow">${step.visual.map(v=>`<li>${v}</li>`).join('')}</ol>
      <p>${step.note}</p>
      ${last?prompts.map(([label,...choices],j)=>`<fieldset><legend>${label}</legend>
        ${choices.map((choice,k)=>`<label class="zero-choice">
          <input type="radio" name="coffee${j}" data-pick="${j}" value="${k+1}" ${picks[j]===k+1?'checked':''}>
          ${choice}</label>`).join('')}</fieldset>`).join(''):''}
      <fieldset><legend>${step.ask}</legend>
      ${step.answers.map((a,j)=>`<button type="button" class="btn" data-answer="${j}">${a}</button>`).join('')}
      </fieldset>
      <p id="zeroFeedback" role="status"></p>
      ${last?'<p id="zeroPreview" hidden></p>':''}
      <div class="actions">
       ${i?'<button type="button" class="btn" id="zeroPrev">Previous lesson</button>':''}
       <span id="zeroGo" hidden></span>
      </div>`;
    const go=$('zeroGo'), feedback=$('zeroFeedback');
    function action(){
      go.hidden=true;
      if(last && !picks.every(Boolean))return;
      if(last){
        $('zeroPreview').textContent='My thesis · '+picks.map((n,j)=>prompts[j][n]).join(' ');
        $('zeroPreview').hidden=false;
      }
      if(last && !Demo.active){
        // Only the three fixed menu indices travel to the isolated demo tab.
        go.innerHTML=`<a class="btn primary" target="_blank" rel="noopener noreferrer" href="?demo=1#coffee-${picks.join('')}">Practise with Rainbell Coffee in demo ↗</a>`;
      }else{
        go.innerHTML=`<button type="button" class="btn primary">${last?'Practise with Rainbell Coffee':'Next lesson'}</button>`;
        go.firstChild.onclick=()=>{if(last)return launch(picks);state.i++;save();show()};
      }
      go.hidden=false;
    }
    if(i)$('zeroPrev').onclick=()=>{state.i--;save();show()};
    for(const option of panel.querySelectorAll('[data-pick]')){
      option.onchange=()=>{
        picks[option.dataset.pick]=Number(option.value);
        save();
        if(state.done===5)action();else feedback.textContent='';
      };
    }
    if(done>i){feedback.textContent=step.why;action()}
    for(const btn of panel.querySelectorAll('[data-answer]')){
      btn.onclick=()=>{
        if(last && !picks.every(Boolean)){
          feedback.textContent='Choose a reason, risk and result before answering.';
          panel.querySelector('[data-pick="'+picks.indexOf(0)+'"]').focus();
          return;
        }
        const correct=Number(btn.dataset.answer)===step.correct;
        feedback.textContent=(correct?'That’s right. ':'Try again. ')+step.why;
        if(correct){
          const previous=state.done;
          state.done=Math.max(state.done,i+1);
          const bar=$('zeroBar');
          bar.classList.toggle('just-completed',state.done>previous);
          save();header();action();
          if(state.done>previous&&!document.documentElement.hasAttribute('data-still')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
            stages[i].querySelector('.stage-index').animate([
              {scale:1},{scale:1.15,boxShadow:'0 0 0 10px #a2f4cf55'},{scale:1}
            ],{duration:420,easing:'ease-out'});
          }
        }
      };
    }
    $('zeroHeading').focus();
  }
  app.zeroAccount=id=>{
    $('zeroBar').classList.remove('just-completed');
    key=!Demo.active && id?'fieldnote-zero-v1:'+id:null;
    state=fresh();
    $('zeroStorage').textContent=Demo.active?'Demo progress clears on reload or exit.':'';
    if(key)try{
      const stored=JSON.parse(localStorage.getItem(key));
      if(valid(stored))state=stored;
    }catch{}
    close();
    const match=Demo.active && /^#coffee-([12]{3})$/.exec(location.hash);
    if(match){
      history.replaceState(null,'',location.pathname+'?demo=1');
      launch([...match[1]].map(Number));
    }
  };
  app.openLessons=()=>{state.i=Math.min(state.done,steps.length-1);show()};
  toggle.onclick=()=>panel.hidden?app.openLessons():close();
  $('zeroReset').onclick=()=>{
    if(!confirm('Reset all five lessons and your practice choices?'))return;
    $('zeroBar').classList.remove('just-completed');
    state=fresh();save();show();
  };
}
