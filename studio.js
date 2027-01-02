(() => {
  const $ = id => document.getElementById(id);
  $('logoutBtn').addEventListener('click',()=>{
    $('authPassword').value='';
    if($('authPassword').type==='text')$('reveal').click();
  });
  const watch = (node,options,fn) => {
    new MutationObserver(fn).observe(node,options);
    fn();
  };
  const paths = {
    home:'M3 10l9-7 9 7v10H3z M9 20v-7h6v7',
    feedback:'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-9l-6 4v-4H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z M7 9h10M7 13h6',
    portfolio:'M3 7h18v13H3z M8 7V4h8v3 M3 12q9 4 18 0 M12 12v4',
    research:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1V20',
    learn:'M2 9l10-5 10 5-10 5z M6 11v6q6 5 12 0v-6 M22 9v7',
    refresh:'M20 10a8 8 0 1 0-1 7 M20 4v6h-6',
    export:'M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5',
    change:'M2 17l7-7 5 4 8-9m-6 0h6v6',
    time:'M4 6h16v15H4z M4 11h16 M8 3v5m8-5v5'
  };
  const icon = name => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[name]+'"/></svg>';
  document.querySelectorAll('[data-page]').forEach(btn=>{
    btn.insertAdjacentHTML('afterbegin',icon(btn.dataset.page));
    watch(btn,{attributes:true,attributeFilter:['class']},()=>btn.setAttribute('aria-current',btn.classList.contains('active')?'page':'false'));
    btn.addEventListener('click',()=>window.dispatchEvent(new Event('resize')));
  });
  ['portfolio','change','change','time'].forEach((name,i)=>document.querySelectorAll('.metric-label')[i].insertAdjacentHTML('afterbegin',icon(name)));
  $('backupBtn').innerHTML=icon('export')+'Export';
  watch($('refreshBtn'),{childList:true},()=>{
    if(!$('refreshBtn').disabled&&!$('refreshBtn').querySelector('svg'))$('refreshBtn').innerHTML=icon('refresh')+'Refresh prices';
  });
  $('reveal').onclick=()=>{
    const input=$('authPassword'),visible=input.type==='password';
    input.type=visible?'text':'password';
    $('reveal').textContent=visible?'Hide':'Show';
    $('reveal').setAttribute('aria-pressed',String(visible));
  };
  for(const button of document.querySelectorAll('.auth-tabs button,[data-range],.research-item')){
    watch(button,{attributes:true,attributeFilter:['class']},()=>button.setAttribute('aria-pressed',String(button.classList.contains('active'))));
  }
  watch($('researchList'),{childList:true},()=>document.querySelectorAll('.research-item').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.classList.contains('active')))));
  const headers=Array.from(document.querySelectorAll('.holdings th'),th=>th.textContent);
  watch($('holdingsBody'),{childList:true},()=>{
    for(const row of $('holdingsBody').rows)for(const cell of row.cells)cell.dataset.title=headers[cell.cellIndex];
  });
  for(const button of document.querySelectorAll('[data-open]'))button.onclick=()=>$(button.dataset.open).click();
  for(const button of document.querySelectorAll('[data-jump]'))button.onclick=()=>{
    const input=$(button.dataset.jump);
    input.focus({preventScroll:true});
    input.closest('.field').scrollIntoView({block:'center'});
  };
  // Presentation only. Use the existing active class, auth panels and dialog state.
  $('feedback').insertAdjacentHTML('afterbegin',icon('feedback'));
  const menu=$('mainMenu');
  const marker=document.createElement('span');
  marker.className='nav-marker';
  marker.setAttribute('aria-hidden','true');
  menu.append(marker);
  const mobile=matchMedia('(max-width: 800px)');
  const more=$('menuToggle'), actions=$('moreActions');
  const setMore=open=>{
    more.setAttribute('aria-expanded',String(open));
    actions.classList.toggle('expanded',open);
  };
  more.onclick=()=>setMore(more.getAttribute('aria-expanded')!=='true');
  for(const type of ['click','focusin']) document.addEventListener(type,e=>{
    if(!more.contains(e.target)&&!actions.contains(e.target))setMore(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&more.getAttribute('aria-expanded')==='true'){
      setMore(false);more.focus();
    }
  });
  actions.addEventListener('click',e=>{
    if(!e.target.closest('a,button'))return;
    if(mobile.matches && e.target.closest('#feedback,#openProfile'))more.focus();
    setMore(false);
  },true);
  mobile.addEventListener('change',()=>{setMore(false);alignMarker()});
  function alignMarker(){
    const active=menu.querySelector('.active');
    if(!active?.offsetWidth)return;
    const rect=active.getBoundingClientRect(),box=menu.getBoundingClientRect();
    marker.style.width=rect.width+'px';
    marker.style.transform='translateX('+(rect.left-box.left)+'px)';
  }
  const app=window.FieldnoteApp;
  let showReviews=false;
  function chooseOrbit(reviews){
    showReviews=reviews;
    const {done,total}=app.lessonProgress();
    const records=app.getState().researchRecords;
    const reviewed=records.filter(record=>record.reviews?.length).length;
    const value=reviews?(records.length?reviewed/records.length:null):done/total;
    $('studyPercent').textContent=value===null?'—':Math.round(100*value)+'%';
    $('studyRing').querySelector('.orbit-unit').textContent=reviews?'Reviewed':'Learn';
    $('studyRing').classList.toggle('show-reviews',reviews);
    $('studyRing').setAttribute('aria-label',(reviews?'Reviews':'Lessons')+' '+(value===null?'not started':$('studyPercent').textContent)+'. Show '+(reviews?'lessons':'reviews'));
    $('pickLearn').setAttribute('aria-pressed',String(!reviews));
    $('pickReviews').setAttribute('aria-pressed',String(reviews));
    $('homeLesson').hidden=reviews;
    $('orbitNote').hidden=!reviews;
    $('homeLearn').firstChild.textContent=reviews?'View research ':'View roadmap ';
    $('homeLearn').onclick=()=>go(reviews?'research':'learn');
  }
  $('studyRing').onclick=()=>chooseOrbit(!showReviews);
  $('pickLearn').onclick=()=>chooseOrbit(false);
  $('pickReviews').onclick=()=>chooseOrbit(true);
  watch($('authMessage'),{childList:true},()=>{
    $('authMessage').classList.toggle('studio-loading',$('authMessage').textContent.startsWith('Loading your private portfolio'));
  });
  const go=page=>menu.querySelector('[data-page="'+page+'"]').click();
  const review=id=>{go('research');app.openReview(id)};
  const learn=()=>{go('learn');app.openLessons()};
  const begin=()=>{go('research');$('beginner').click()};
  $('homeLearn').onclick=()=>go('learn');
  $('homeResearch').onclick=()=>go('research');
  $('homePortfolio').onclick=()=>go('portfolio');
  for(const [target,name] of [['journey-money','portfolio'],['journey-study','learn'],['journey-agenda','time']]){
    document.querySelector('.'+target+' h2').insertAdjacentHTML('afterbegin',icon(name));
  }
  function updateSummary(){
    const count=app.getState().holdings.length;
    $('homeValue').textContent=count?$('totalValue').textContent:'No holdings yet';
    $('homeHoldings').textContent=count?$('holdCount').textContent:'Add a holding to see its value here.';
    $('homeChange').textContent=count&&$('gainValue').textContent!=='—'?
      $('gainValue').textContent+' · '+$('gainPct').textContent:'';
    $('homeChange').className=$('gainValue').classList.contains('negative')?'negative':'positive';
    $('homePrices').textContent=$('priceStatus').textContent || (Demo.active?'Fictional prices':app.quotesEnabled?'Check price times in Holdings.':'Prices are entered manually.');
  }
  app.renderHome=()=>{
    const {done,total,next}=app.lessonProgress();
    const {holdings,researchRecords}=app.getState();
    const agenda=app.reviewAgenda();
    const due=agenda.find(item=>item.due);
    const fresh=!done&&!holdings.length&&!researchRecords.length;
    const name=app.displayName;
    const hour=new Date().getHours();
    const greeting=hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';
    $('homeTitle').textContent=name?greeting+', ':'Welcome to Fieldnote';
    if(name){
      const display=document.createElement('span');
      display.textContent=name+(/[.!?。]$/u.test(name)?'':'.');display.dir='auto';
      $('homeTitle').append(display);
    }
    const reviewed=researchRecords.filter(c=>c.reviews?.length).length;
    const companies=researchRecords.length;
    $('lessonArc').setAttribute('stroke-dashoffset',100-100*done/total);
    $('reviewArc').setAttribute('stroke-dashoffset',companies?100-100*reviewed/companies:100);
    $('reviewCount').textContent=reviewed+' of '+companies+' companies reviewed';
    $('orbitNote').textContent=companies?'Based on saved thesis reviews.':'Save a company to start tracking reviews.';
    const percent=Math.round(100*done/total);
    $('studyRing').style.setProperty('--completion',percent+'%');
    chooseOrbit(showReviews);
    $('homeCount').textContent=done+' of '+total+' lessons';
    $('homeLesson').textContent=next?'Next · '+next:'Start From Zero complete';
    const unfinished=researchRecords.find(c=>{
      const v=c.versions?.at(-1);
      return v&&!Notebook.closed(c.status)&&(!v.risks?.trim()||!v.invalidationConditions?.trim()||!v.whySelected?.trim());
    });
    const suggest=(label,title,hint,action,fn)=>{
      $('nextLabel').textContent=label;
      $('nextTitle').textContent=title;
      $('nextHint').textContent=hint;
      $('nextAction').textContent=action+'  →';
      $('nextAction').onclick=fn;
    };
    if(!done && (Demo.active||fresh||!due)){
      suggest('Your next step','Start From Zero','What do you own when you buy a share? Find out with Rainbell Coffee in a 3-minute lesson.','Start lesson 1',learn);
    }else if(done>0&&done<total){
      suggest('Lesson '+(done+1)+' of '+total,next,'Pick up where you left off with Rainbell Coffee.','Continue Learning',learn);
    }else if(due){
      suggest('Review due · '+due.date,due.name,'Compare your original reasoning with what has changed.','Review company',()=>review(due.id));
    }else{
      if(unfinished){
        suggest('Your next step',unfinished.companyName||'Complete your notes','Add a reason, a risk and what would change your mind in a new snapshot.','Continue research',()=>{
          review(unfinished.id);$('newVersionBtn')?.click();
        });
      }else suggest('Course complete','Put your lessons to work','Practise with the fictional Rainbell Coffee annual report.','Read the report',()=>{
        go('learn');$('firstGuide').open=true;$('readReport').click();
      });
    }
    updateSummary();
    const list=$('homeReviews');
    list.replaceChildren();
    for(const item of agenda.slice(0,3)){
      const row=document.createElement('button');
      row.type='button';
      row.innerHTML='<strong></strong><span></span><time></time>';
      row.querySelector('strong').textContent=item.name;
      row.querySelector('span').textContent=item.label;
      row.querySelector('time').textContent=item.date;
      row.classList.toggle('review-due',item.due);
      row.onclick=()=>review(item.id);
      list.append(row);
    }
    if(!agenda.length){
      const empty=document.createElement('p');
      empty.textContent=researchRecords.length?'No scheduled reviews. Set a date in Research.':'Save your first research snapshot to schedule a review.';
      list.append(empty);
      if(!researchRecords.length){
        const button=document.createElement('button');
        button.type='button';button.className='btn';button.textContent='Beginner Research';button.onclick=begin;
        list.append(button);
      }
    }
  };
  // Follow the shell's visibility. Dedicated lesson links already open
  // their own demo research exercise and must keep that destination.
  const exerciseLink=Demo.active && /^#(?:coffee-[12]{3}|rainbell-report)$/.test(location.hash);
  const shell=document.querySelector('.shell'), choices=$('welcomeSteps');
  watch(choices,{attributes:true,attributeFilter:['hidden']},()=>{
    $('showChoices').hidden=!choices.hidden;
  });
  $('showChoices').onclick=()=>{
    choices.hidden=false;
    choices.querySelector('button[data-start]').focus();
  };
  // The existing welcome handler owns first visits and dismissal preferences.
  // Accounts with saved work skip that handler but can reopen the cards here.
  choices.addEventListener('click',event=>{
    if(choices.onclick)return;
    const button=event.target.closest('button');
    if(!button)return;
    choices.hidden=true;
    const dest=button.dataset.start;
    if(!dest)return;
    go(dest);
    if(dest==='learn')app.openLessons();
    if(dest==='research')Demo.active?app.startSampleResearch():$('beginner').click();
    if(dest==='portfolio')$('addBtn').focus();
  });
  watch(shell,{attributes:true,attributeFilter:['class']},()=>{
    setMore(false);
    if(!shell.classList.contains('is-hidden')){
      if(!exerciseLink)go('home');
      return;
    }
    showReviews=false;
    $('homeReviews').replaceChildren();
    for(const id of ['reviewCount','orbitNote'])$(id).textContent='';
    for(const id of ['lessonArc','reviewArc'])$(id).setAttribute('stroke-dashoffset','100');
    $('nextAction').onclick=null;
    for(const id of ['homeValue','homeChange','homeHoldings','homePrices','nextTitle','nextLabel','nextHint','homeCount','homeLesson','studyPercent'])$(id).textContent='';
    $('studyRing').style.setProperty('--completion','0%');
  });
  const summaryObserver=new MutationObserver(()=>{if(!shell.classList.contains('is-hidden'))updateSummary()});
  for(const id of ['totalValue','gainPct','priceStatus'])summaryObserver.observe($(id),{childList:true,subtree:true,characterData:true});
  new ResizeObserver(alignMarker).observe(menu);
  new MutationObserver(alignMarker).observe(menu,{subtree:true,attributes:true,attributeFilter:['class']});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const motionOff=()=>reduced.matches || document.documentElement.hasAttribute('data-still');
  const arrive=(node,duration=200)=>{
    if(!node||motionOff()||!node.getClientRects().length)return;
    node.animate([{opacity:0.45,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
      {duration,easing:'ease-out'});
  };
  new MutationObserver(()=>arrive($('authForm'))).observe($('authModeLabel'),{childList:true});
  new MutationObserver(()=>arrive($('researchForm').querySelector('.form'))).observe($('guide'),{childList:true});
  new MutationObserver(()=>arrive($('researchDetail'))).observe($('researchDetail'),{childList:true});
  const visibleCharts=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting)continue;

      if(motionOff())continue;
      // Fade in the final canvas and SVG without changing any values or geometry.
      target.animate([{opacity:0},{opacity:1}],{duration:380,easing:'ease-out'});
    }
  });
  for(const id of ['totalValue','gainValue','todayChange']){
    const value=$(id);
    let previous=value.textContent;
    new MutationObserver(()=>{
      const current=value.textContent;
      if(current!==previous && !motionOff() && value.getClientRects().length){
        value.animate([{opacity:.48,translate:'0 3px'},{opacity:1,translate:'0 0'}],{duration:220,easing:'ease-out'});
      }
      previous=current;
    }).observe(value,{childList:true,characterData:true,subtree:true});
  }
  visibleCharts.observe($('chart'));
  visibleCharts.observe($('donut'));
  const gate=$('authGate');
  if(!Demo.active&&!motionOff())gate.classList.add('first-visit');
  gate.addEventListener('animationend',event=>{
    if(event.animationName==='benefit-in' && event.target.matches('.benefits li:last-child'))
      gate.classList.remove('first-visit');
  });
  new MutationObserver(()=>{
    if(gate.classList.contains('is-hidden') && gate.classList.contains('first-visit'))gate.classList.remove('first-visit');
  }).observe(gate,{attributes:true,attributeFilter:['class']});
  let opener;
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(b&&!b.closest('.modal-back'))opener=b;
  },true);
  for(const [id,cancelId] of [['modal','cancelBtn'],['researchModal','cancelResearchBtn']]){
    const overlay=$(id),dialog=overlay.firstElementChild;
    const close=document.createElement('button');
    close.className='dismiss';close.type='button';close.textContent='×';
    close.setAttribute('aria-label','Close dialog');close.onclick=()=>$(cancelId).click();dialog.prepend(close);
    let opened=false;
    watch(overlay,{attributes:true,attributeFilter:['class']},()=>{
      const shown=overlay.classList.contains('show');
      if(shown===opened)return;
      opened=shown;
      document.querySelector('.shell').inert=shown;
      if(shown)dialog.scrollTop=0;
      else if(opener?.isConnected && opener.getClientRects().length)opener.focus({preventScroll:true});
      else $(id==='modal'?'addBtn':'newResearchBtn').focus({preventScroll:true});
    });
    overlay.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        const suggestions=dialog.querySelector('.suggestions:not([hidden])');
        if(suggestions){suggestions.hidden=true;return}
        $(cancelId).click();
      }
      if(e.key!=='Tab')return;
      const items=Array.from(dialog.querySelectorAll('button,input,textarea,select,a[href]')).filter(el=>!el.disabled&&el.getClientRects().length);
      const first=items[0],last=items.at(-1);
      if(e.shiftKey&&(document.activeElement===first||!items.includes(document.activeElement))){e.preventDefault();last.focus()}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
    },true);
  }
  document.addEventListener('keydown',e=>{
    const menu=e.target.closest('.export-dropdown,.suggestions');
    if(!menu)return;
    if(e.key==='Escape'&&menu.classList.contains('export-dropdown'))$('backupBtn').focus();
    if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    const buttons=Array.from(menu.querySelectorAll('button:not(#backupBtn)')).filter(b=>b.offsetWidth);
    if(!buttons.length)return;
    e.preventDefault();
    const i=buttons.indexOf(e.target);
    buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();
  });
})();
