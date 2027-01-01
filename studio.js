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
  function alignMarker(){
    const active=menu.querySelector('.active');
    if(!active?.offsetWidth)return;
    const width=Math.min(50,active.offsetWidth-16);
    marker.style.width=width+'px';
    marker.style.transform='translateX('+(active.getBoundingClientRect().left-menu.getBoundingClientRect().left+(active.offsetWidth-width)/2)+'px)';
  }
  new ResizeObserver(alignMarker).observe(menu);
  new MutationObserver(alignMarker).observe(menu,{subtree:true,attributes:true,attributeFilter:['class']});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const arrive=(node,duration=200)=>{
    if(!node||reduced.matches||!node.getClientRects().length)return;
    node.animate([{opacity:0.45,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
      {duration,easing:'ease-out'});
  };
  new MutationObserver(()=>arrive($('authForm'))).observe($('authModeLabel'),{childList:true});
  new MutationObserver(()=>arrive($('researchForm').querySelector('.form'))).observe($('guide'),{childList:true});
  new MutationObserver(()=>arrive($('researchDetail'))).observe($('researchDetail'),{childList:true});
  const shownOnce=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting)continue;
      shownOnce.unobserve(target);
      if(reduced.matches)continue;
      // Fade in the final canvas and SVG without changing any values or geometry.
      target.animate([{opacity:0},{opacity:1}],{duration:380,easing:'ease-out'});
    }
  });
  shownOnce.observe($('chart'));
  shownOnce.observe($('donut'));
  const gate=$('authGate');
  if(!Demo.active&&!reduced.matches)gate.classList.add('first-visit');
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
      else if(opener?.isConnected)opener.focus({preventScroll:true});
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
