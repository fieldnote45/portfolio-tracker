// Use the company record as the source of truth for both the agenda and due count.
function researchHabits({esc, today, fmtDate, app, tools, select, persist}) {
  const $ = id => document.getElementById(id);
  const text = s => typeof s === 'string' && s.trim().length > 0;
  const latest = c => c.versions?.at(-1);
  const name = c => latest(c)?.companyName || c.companyName || 'Unnamed company';
  const reviewDate = Notebook.reviewDate;
  let owned=new Set();
  function coverage(){
    const {holdings,researchRecords}=app.getState();
    const summary=Notebook.coverage(holdings,researchRecords,today(),Demo.active);
    const {total,saved,overdue,missing}=summary;
    owned=summary.owned;
    $('coverageSummary').textContent=total?saved+' of '+total+(total===1?' stock researched':' stocks researched'):'No stocks held';
    $('coverageNeeded').textContent=(total-saved)+(total-saved===1?' needs research':' need research');
    $('coverageLate').textContent=overdue+' overdue';
    $('coverageLate').classList.toggle('late',overdue>0);
    $('coverageNote').hidden=!missing;
    const body=$('holdingsBody');
    for(const {index,ref,record,label,due} of summary.rows){
      const h=holdings[index], cell=body.rows[index]?.cells[0];
      if(!cell)continue;
      const button=cell.querySelector('.stock-research')||document.createElement('button');
      button.type='button';
      button.className='stock-research'+(due?' late':'');
      button.textContent=label+' ↗';
      button.setAttribute('aria-label','Research for '+h.name+' · '+label);
      button.onclick=()=>{
        document.querySelector('[data-page="research"]').click();
        if(record)select(record.id);
        else tools.beginHolding(h,ref);
      };
      if(!button.isConnected)cell.append(button);
    }
  }
  function ownership(c){
    const key=Notebook.researchKey(c);
    if(!key)return '';
    const held=owned.has(key);
    return '<span class="ownership'+(held?' held':'')+'">'+(held?'Owned':'Not owned')+'</span>';
  }
  const byName = (a,b) => name(a).localeCompare(name(b),'en',{sensitivity:'base'});
  // ISO dates sort chronologically. Keep unscheduled and closed records last.
  function byReview(a,b) {
    const left=reviewDate(a),right=reviewDate(b);
    if(!left||!right)return Number(!left)-Number(!right)||byName(a,b);
    return left.localeCompare(right)||byName(a,b);
  }
  const labels = ['Choose a company','Complete guided research','Record risks and invalidation conditions','Schedule a review'];
  let demoDismissed = false;
  function checklist(rows, scheduled) {
    const versions = rows.flatMap(c => c.versions || []);
    const done = [
      rows.some(c=>text(c.companyName)||text(latest(c)?.companyName)),
      versions.some(v=>v.researchMode==='guided'&&!v.assumptionsOnly),
      versions.some(v=>text(v.risks)&&text(v.invalidationConditions)),
      scheduled.length>0
    ];
    const key = app.draftKey()+':checklist';
    let dismissed = demoDismissed;
    if(!Demo.active)try { dismissed = localStorage.getItem(key)==='hidden'; } catch {}
    const box = $('firstSteps');
    function show() {
      box.classList.toggle('compact',dismissed);
      box.innerHTML = dismissed ? '<button type="button" class="mini" id="toggleSteps">Show first steps</button>' :
        `<div class="habit-head"><h2>First steps <small>${done.filter(Boolean).length} of 4</small></h2>
         <button type="button" class="mini" id="toggleSteps">Dismiss</button></div>
         <ul>${labels.map((label,i)=>`<li class="${done[i]?'done':''}"><span aria-hidden="true">${done[i]?'✓':i+1}</span><span class="visually-hidden">${done[i]?'Complete':'To do'}</span>${label}</li>`).join('')}</ul>
         <p>Save a snapshot to update your progress. Use Beginner Research for the guided steps.</p>`;
      $('toggleSteps').onclick = ()=>{
        dismissed=!dismissed;
        if(Demo.active)demoDismissed=dismissed;
        else try { localStorage.setItem(key,dismissed?'hidden':'shown'); } catch {}
        show();
        $('toggleSteps').focus();
      };
    }
    show();
  }

  $('dueLink').onclick=()=>{
    $('agenda').open=true;
    $('agenda').querySelector('summary').focus();
    $('agenda').scrollIntoView({block:'start'});
  };
  function overview(rows) {
    coverage();
    const now=today();
    const scheduled=rows.filter(reviewDate).sort(byReview);
    checklist(rows,scheduled);
    const due=scheduled.filter(c=>c.nextReviewAt<=now);
    $('reviewDueCount').textContent=due.length;
    $('agendaCount').textContent=scheduled.length?due.length+' due · '+(scheduled.length-due.length)+' upcoming':'No reviews scheduled';
    const byDate=new Map();
    for(const c of scheduled){
      if(!byDate.has(c.nextReviewAt))byDate.set(c.nextReviewAt,[]);
      byDate.get(c.nextReviewAt).push(c);
    }
    $('agendaDates').innerHTML=[...byDate].map(([date,group])=>
      `<section><h3><span class="${date<now?'late':''}">${date<now?'Overdue':date===now?'Today':'Upcoming'}</span> ${fmtDate(date)}</h3>
      ${group.map(c=>`<button type="button" data-review="${esc(c.id)}">${esc(name(c))}<span aria-hidden="true"> ↗</span></button>`).join('')}</section>`
    ).join('')||'<p>Choose a review date or interval when you save an active thesis.</p>';
    for(const b of $('agendaDates').querySelectorAll('button'))b.onclick=()=>select(b.dataset.review);
  }

  function journal(c){
    const entries=[...(c.evidence||[])].reverse().sort((a,b)=>b.date.localeCompare(a.date));
    return `<section class="research-section" id="evidencePanel">
      <div class="habit-head"><h3 tabindex="-1" id="journalTitle">Evidence journal</h3>
        <button type="button" class="btn" id="newEvidence">Add evidence</button></div>
      ${entries.length?entries.map(entry=>{
        const link=safeUrl(entry.source);
        return `<article class="evidence-item"><small>${fmtDate(entry.date)} · ${esc(entry.category)} · <strong>${esc(entry.impact)}</strong></small>
          <p>${esc(entry.observation)}</p>${link?`<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">View source ↗</a>`:''}</article>`;
      }).join(''):'<p>No evidence yet. Add a fact that supports or challenges your reasoning.</p>'}
    </section>`;
  }
  function safeUrl(raw) {
    try {
      const u = new URL(raw);
      if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href;
    }catch{}
    return '';
  }
  function addEvidence(c){
    tools.show('Add evidence',`<form id="evidenceForm" class="pilot-form">
      <p>${esc(name(c))} · Record one observation and how it affects your thesis.</p>
      <label>Date<input type="date" name="date" value="${today()}" max="${today()}" required></label>
      <label>Category<select name="category"><option>Earnings</option><option>Industry</option><option>Competition</option><option>Other</option></select></label>
      <label>Observation<textarea required maxlength="600" rows="4" name="observation"></textarea></label>
      <label>Source URL (optional)<input type="url" placeholder="https://" name="source" maxlength="1500"></label>
      <label>Effect on thesis<select name="impact"><option>Neutral</option><option>Supports</option><option>Challenges</option></select></label>
      <p role="alert"></p><button type="submit" class="btn primary">Save evidence</button></form>`);
    $('evidenceForm').onsubmit=e=>{
      e.preventDefault();
      const form=e.currentTarget, entry=Object.fromEntries(new FormData(form));
      const error=form.querySelector('[role=alert]');
      entry.observation=entry.observation.trim();
      if(!entry.observation){error.textContent='Write an observation first.';return}
      if(entry.source&&!safeUrl(entry.source)){error.textContent='Use an HTTP or HTTPS link without login details.';return}
      if(!app.getState().researchRecords.includes(c))return;
      c.evidence=[...(c.evidence||[]),entry];
      c.updatedAt=new Date().toISOString();
      form.closest('dialog').close();
      persist();
      $('journalTitle').focus();
    };
  }

  // Render only report fields into a separate printable document. Never copy the shell.
  const printCSS = `
    @page{size:A4;margin:16mm}
    body{max-width:800px;margin:28px auto;padding:0 20px;color:#153f32;font:15px/1.48 Arial,sans-serif;overflow-wrap:anywhere}
    header{break-inside:avoid;border-top:4px solid #106345;border-bottom:1px solid #bed3c9;padding:12px 0}
    h1,h2{font:normal 32px Georgia,serif;margin:6px 0;break-after:avoid}
    h2{font-size:21px;margin-top:20px}h3{font-size:14px;break-after:avoid;margin:10px 0 2px}
    p{white-space:pre-wrap;margin:4px 0 10px}
    .grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
    .grid span{border:1px solid #cfdfd6;padding:7px;break-inside:avoid;font-size:13px}
    .grid b{display:block;font-size:16px}small,.provenance{color:#49655a;font-size:12px}
    button{margin-bottom:14px;border:0;background:#116044;color:white;border-radius:8px;padding:12px;cursor:pointer}
    @media screen and (max-width:560px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media print{body{margin:0;padding:0;font-size:11pt}button{display:none}h2{font-size:16pt}}
  `;
  // Source links may contain sign-in parameters. Keep a citation without that information.
  function citation(raw){
    if(!safeUrl(raw))return '';
    const url=new URL(raw);
    return url.origin+url.pathname;
  }
  function report(c,index){
    const v=c.versions[index],original=c.versions[0],review=c.reviews?.at(-1);
    const section=(label,body)=>`<h2>${esc(label)}</h2>${body||'<p>Not recorded.</p>'}`;
    const lines=(pairs)=>pairs.filter(([,value])=>text(value)).map(([title,value])=>`<h3>${title}</h3><p>${esc(value)}</p>`).join('');
    const figures=tools.metrics(v,false);
    const meta=v.dataSourceMetadata||{};
    const sources=tools.source({...v,sourceUrl:citation(v.sourceUrl),
      dataSourceMetadata:{...meta,providerUrl:citation(meta.providerUrl)}});
    const supplemental=[meta.capitalUrl,meta.ratiosUrl].map(citation).filter(Boolean).map(url=>
      `<p class="provenance">${esc(url)}</p>`).join('');
    return `<header><strong>fieldnote</strong> / Company research ${Demo.active?' · Fictional demo':''}
      <h1>${esc(v.companyName||c.companyName)}</h1>
      <div class="version">Version ${index+1} · ${fmtDate(v.researchDate)} · ${esc([v.ticker,v.sector].filter(Boolean).join(' · '))}</div></header>
      ${section('Business overview',lines([['Products',v.products],['Revenue model',v.businessModel],['Customers',v.customers],['Competitive advantages',v.competitiveAdvantages],['Industry outlook',v.industryOutlook]]))}
      ${section('Financial metrics',sources+supplemental+(figures?`<div class="grid">${figures}</div>`:'<p>No figures recorded.</p>'))}
      ${section('Valuation assumptions',tools.scenarioSummary(v.scenarios)+lines([['Peer context',v.peerContext]]))}
      ${section('Original thesis · '+fmtDate(original.researchDate),lines([['Reason',original.whySelected],['Expected growth',original.growthExpectations]]))}
      ${index?section('Selected snapshot',lines([['Reason',v.whySelected],['Expected growth',v.growthExpectations],['Actual results',v.actualResults]])):''}
      ${section('Risks and assumptions',lines([['Competition',v.competition],['Risks',v.risks],['Invalidation conditions',v.invalidationConditions],['Catalysts',v.catalysts],['Horizon',v.horizon]]))}
      ${section('Latest company review',review?`<p>${fmtDate(review.reviewedAt)} · ${esc(review.outcome)}</p><p>${esc(review.notes)}</p>`:'<p>No reviews recorded.</p>')}`;
  }
  function chooseReport(c){
    tools.show('Export research',`<form id="reportForm" class="pilot-form">
      <label>Research snapshot<select name="version">${c.versions.map((v,i)=>`<option value="${i}" ${v===latest(c)?'selected':''}>Version ${i+1} · ${fmtDate(v.researchDate)} · ${esc(v.reportingPeriod||'Period unknown')}</option>`).join('')}</select></label>
      <p>Includes the original thesis and latest company review, even if you select an older version. Check notes and source links for private information before sharing.</p>
      <p role="alert"></p><button class="btn primary">Open print preview</button></form>`);
    $('reportForm').onsubmit=e=>{
      e.preventDefault();
      const i=Number(e.currentTarget.elements.version.value);
      const win=window.open('','_blank');
      if(!win){e.currentTarget.querySelector('[role=alert]').textContent='Allow pop-ups for Fieldnote and try again.';return}
      win.opener=null;
      win.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>${esc(c.versions[i].companyName)} · Fieldnote v${i+1}</title><style>${printCSS}</style></head>
        <body><button type="button">Print / Save as PDF</button>${report(c,i)}</body></html>`);
      win.document.close();
      win.document.querySelector('button').onclick=()=>win.print();
      e.currentTarget.closest('dialog').close();
    };
  }
  function bind(c){
    $('newEvidence').onclick=()=>addEvidence(c);
    $('exportResearch').onclick=()=>chooseReport(c);
  }

  $('feedback').onclick=()=>{
    if (Demo.active) {
      tools.show('Feedback', `<div class="pilot-form">
        <p>Sign in to send feedback to the Fieldnote45 team. Signing in exits the demo.</p>
        <a class="btn primary" href="?feedback=1">Login to submit</a>
      </div>`);
      return;
    }
    tools.show('Feedback',`<form class="pilot-form" id="feedbackForm" autocomplete="off">
      <p>Submit to the Fieldnote45 team. We save only the category, message and submission time for 90 days. We don’t attach your email or account ID.</p>
      <label>Category<select name="kind"><option value="suggestion">Suggestion</option><option value="bug">Bug</option><option value="confusing feature">Confusing feature</option></select></label>
      <label>Message<textarea name="message" required maxlength="500" rows="5" aria-describedby="privacy" spellcheck="false"></textarea></label>
      <small id="privacy">500 characters maximum. Leave out emails, account IDs, portfolio details, passwords, API keys and other sensitive information.</small>
      <div><button type="submit" class="btn primary">Submit Feedback</button>
      <button type="button" class="btn" name="copy">Copy</button></div>
      <p role="status"></p>
      <label hidden>Copy this text manually<textarea readonly rows="4"></textarea></label></form>`);
    const form=$('feedbackForm'),status=form.querySelector('[role=status]'),fallback=form.querySelector('[readonly]');
    const {kind,message,copy}=form.elements,submit=form.querySelector('[type=submit]');
    form.oninput=()=>{status.textContent='';fallback.parentElement.hidden=true};
    copy.onclick=async()=>{
      if(!message.value.trim()){status.textContent='Write a message first.';return}
      const draft=kind.value+' — '+message.value.trim();
      try{
        await navigator.clipboard.writeText(draft);
        status.textContent='Copied to clipboard. Nothing was sent.';
      }catch{
        status.textContent='Select and copy the text below.';
        fallback.parentElement.hidden=false;fallback.value=draft;fallback.select();
      }
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      if(submit.disabled)return;
      const draft=message.value.trim();
      if(!draft || [...message.value].length>500){
        status.textContent='Enter a message of 1 to 500 characters.';return;
      }
      fallback.parentElement.hidden=true;
      submit.disabled=kind.disabled=message.disabled=copy.disabled=true;
      status.textContent='Submitting…';
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),12000);
      try{
        const response=await window.FieldnoteAuth.submitFeedback(kind.value,draft,controller.signal);
        if(response.status===201 && (await response.json()).saved===true){
          message.value='';
          status.textContent='Thank you! The Fieldnote45 team received your feedback.';
        }else if(response.status===401){
          status.textContent='Your session expired. Copy your draft and sign in again.';
        }else if(response.status===409){
          status.textContent='This feedback was received recently. No new copy was saved.';
        }else if(response.status===429){
          status.textContent='Too many submissions. Try again later or copy your message.';
        }else throw new Error();
      }catch{
        status.textContent='We couldn’t confirm receipt. Try again or copy your message.';
      }finally{
        clearTimeout(timer);
        submit.disabled=kind.disabled=message.disabled=copy.disabled=false;
      }
    };
  };
  return {coverage,ownership,overview,journal,bind,name,reviewDate,byName,byReview};
}
