(async () => {
  // Strip auth material before loading third-party scripts, even for rejected links.
  function readCallback() {
    const hash = new URLSearchParams(location.hash.slice(1));
    const query = new URLSearchParams(location.search);
    const keys = ['access_token','refresh_token','expires_at','expires_in','token_type','type',
      'error','error_code','error_description','code','token_hash','token','provider_token','provider_refresh_token'];
    const unsafeQuery = keys.some(key => query.has(key));
    if (!unsafeQuery && !keys.some(key => hash.has(key))) return null;
    keys.forEach(key => query.delete(key));
    history.replaceState(null, '', location.pathname + (query.size ? '?' + query : ''));
    if (unsafeQuery || hash.has('error') || hash.has('error_code') || hash.has('error_description') ||
        keys.some(key => hash.getAll(key).length > 1)) return { invalid: true };
    if (hash.get('type') !== 'recovery') return { invalid: hash.get('type') !== 'signup' };
    const access_token = hash.get('access_token'), refresh_token = hash.get('refresh_token');
    if (!access_token || !refresh_token || hash.has('code') || hash.has('token_hash') ||
        (hash.has('expires_at') && !(Number(hash.get('expires_at')) > Date.now()/1000))) return { invalid: true };
    return { access_token, refresh_token };
  }
  let callback = readCallback();
  await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once:true}));
  const welcome=document.getElementById('welcomeSteps');
  const app=window.FieldnoteApp;
  const welcomeKey=id=>'fieldnote-welcome-dismissed:'+id;
  function showWelcome(key,skip=false){
    welcome.hidden=skip;
    if(skip)return;
    try { welcome.hidden=localStorage.getItem(key)==='1'; } catch {}
    welcome.onclick=event=>{
      const button=event.target.closest('button');
      if(!button || welcome.hidden)return;
      const page=button.dataset.start;
      welcome.hidden=true;
      try { localStorage.setItem(key,'1'); } catch {}
      if(!page)return;
      document.querySelector('#mainMenu [data-page="'+page+'"]').click();
      if(page==='learn')app.openLessons();
      if(page==='research'){
        if(Demo.active)app.startSampleResearch();
        else document.getElementById('beginner').click();
      }
      if(page==='portfolio')document.getElementById('addBtn').focus();
    };
  }
  // Display metadata only. Portfolio access always uses the authenticated user ID.
  const byId=id=>document.getElementById(id);
  const profile=byId('profileDialog'), nameInput=byId('profileName'), saveName=byId('profileSave');
  const signupName=byId('authName');
  let pendingUser=null;
  const demoUser={email:'maya@example.invalid'};
  const cleanName=value=>{
    if(typeof value!=='string')return '';
    const name=value.trim();
    return name.length<=80 && /[\p{L}\p{N}]/u.test(name) && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name) ? name : '';
  };
  const invalidName='Enter a name of up to 80 characters with at least one letter or number.';
  function initials(name){
    const words=name.split(/\s+/u);
    const first=word=>word.match(/[\p{L}\p{N}]\p{M}*/u)?.[0]||'';
    return (first(words[0])+(words.length>1?first(words.at(-1)):'')).toUpperCase()||'✦';
  }
  const root=document.documentElement;
  let prefKey=null, surface='aurora', still=false;
  const motion=byId('spaceMotion'), prefsNote=byId('spacePrefs');
  const themes=profile.querySelectorAll('[data-surface]');
  function paintPreferences(){
    root.toggleAttribute('data-still',still);
    root.toggleAttribute('data-pearl',surface==='pearl');
    motion.checked=still;
    for(const button of themes)button.setAttribute('aria-pressed',String(button.dataset.surface===surface));
    if(still)for(const animation of document.getAnimations())animation.cancel();
  }
  function loadPreferences(user){
    prefKey=user?'fieldnote-space-v1:'+user.id:null;
    let saved;
    try{if(prefKey)saved=JSON.parse(localStorage.getItem(prefKey))}catch{}
    surface=saved?.surface==='pearl'?'pearl':'aurora';
    still=saved?.still===true;
    paintPreferences();
    prefsNote.textContent=Demo.active?'Demo preferences reset on reload.':'Applies on this device. System motion settings are respected.';
  }
  function rememberPreferences(){
    paintPreferences();
    if(!prefKey)return;
    try{
      localStorage.setItem(prefKey,JSON.stringify({surface,still}));
      prefsNote.textContent='Saved on this device. System motion settings are respected.';
    }catch{prefsNote.textContent='Applied for this visit. Device storage is unavailable.'}
  }
  for(const button of themes)button.onclick=()=>{surface=button.dataset.surface;rememberPreferences()};
  motion.onchange=()=>{still=motion.checked;rememberPreferences()};
  for(const button of profile.querySelectorAll('[data-report]')){
    button.onclick=()=>{
      if(!profile.open||pendingUser||saveName.disabled||(!Demo.active&&!activeUser))return;
      const action=document.querySelector('#exportMenu [data-export="'+button.dataset.report+'"]');
      if(!action.hidden&&!action.disabled)action.click();
    };
  }
  byId('spaceFeedback').onclick=()=>{
    if(!profile.open||pendingUser||saveName.disabled)return;
    closeProfile();
    byId('feedback').click();
  };
  function displayName(name){
    app.displayName=name;
    for(const id of ['menuInitials','mobileInitials'])byId(id).textContent=name?initials(name):'';
    if(!name)byId('homeTitle').textContent='Welcome to Fieldnote';
  }
  function closeProfile(){
    if(profile.open)profile.close();
    byId('spaceAbout').open=false;
    byId('spaceResetStatus').textContent='';
    byId('authGate').classList.remove('setting-name');
    nameInput.value='';
    byId('profileError').textContent='';
    for(const id of ['profileDisplay','profileAvatar','profileEmail'])byId(id).textContent='';
    profileBusy(false);
  }
  function profileBusy(busy){
    for(const id of ['spaceFeedback','logoutBtn'])byId(id).disabled=busy;
    saveName.disabled=nameInput.disabled=byId('profileCancel').disabled=busy;
    saveName.textContent=busy?'Saving…':pendingUser?'Continue to Home':'Save changes';
  }
  function openProfile(user){
    const name=app.displayName||'';
    byId('profileTitle').textContent=pendingUser?'What should we call you?':'Personal space';
    byId('profileHint').textContent=Demo.active?'Fictional demo profile. Edits disappear on reload.':
      pendingUser?'Add your name to continue to your workspace.':'This is the name you’ll see on Home.';
    byId('profileDisplay').textContent=name||'Signed in as';
    byId('profileEmail').textContent=user.email||'';
    byId('profileAvatar').textContent=initials(name);
    nameInput.value=name;
    profile.classList.toggle('setup',!!pendingUser);
    byId('profileCancel').textContent=pendingUser?'Sign out':'×';
    byId('profileCancel').setAttribute('aria-label',pendingUser?'Sign out':'Close profile');
    byId('spaceReset').hidden=Demo.active;
    if(Demo.active){
      byId('spaceResetHint').textContent='Password changes are unavailable in demo mode.';
      byId('spaceDataHint').textContent='Export the fictional portfolio as a report.';
      profile.querySelector('[data-report=json]').hidden=true;
    }
    profileBusy(false);
    profile.showModal();
    profile.scrollTop=0;
    (pendingUser?nameInput:byId('profileCancel')).focus({preventScroll:true});
  }
  byId('openProfile').onclick=()=>{
    if(Demo.active)openProfile(demoUser);
    else if(activeUser)openProfile(activeUser);
  };
  profile.oncancel=e=>{
    if(pendingUser||saveName.disabled)e.preventDefault();
    else closeProfile();
  };
  byId('profileCancel').onclick=async()=>{
    if(!pendingUser)return closeProfile();
    clearAccount();
    setBusy(true);
    try{
      const {error}=await client.auth.signOut({scope:'local'});
      if(error)location.reload();
    }catch{location.reload()}
    finally{setBusy(false)}
  };
  byId('profileForm').onsubmit=async event=>{
    event.preventDefault();
    if(saveName.disabled)return;
    const name=cleanName(nameInput.value);
    const errorBox=byId('profileError');
    if(!name){errorBox.textContent=invalidName;nameInput.focus();return}
    const setup=!!pendingUser;
    const owner=Demo.active?demoUser:pendingUser||activeUser;
    if(!owner)return;
    errorBox.textContent='';
    profileBusy(true);
    if(!Demo.active){
      try{
        const {data,error}=await client.auth.updateUser({data:{display_name:name}});
        if(owner!==(pendingUser||activeUser))return;
        if(error||data?.user?.id!==owner.id||cleanName(data.user.user_metadata?.display_name)!==name)
          throw new Error('Profile not confirmed');
      }catch{
        if(owner!==(pendingUser||activeUser))return;
        profileBusy(false);
        errorBox.textContent='Could not save your name. Check your connection and try again.';
        nameInput.focus();
        return;
      }
    }
    pendingUser=null;
    closeProfile();
    displayName(name);
    if(!setup){app.renderHome();app.toast(Demo.active?'Demo name updated for this visit.':'Display name saved.');return}
    setBusy(true);
    try{await enterWorkspace(owner)}
    catch{if(activeUser===owner){clearAccount();setMessage('Could not load your account. Sign in again.',true)}}
    finally{setBusy(false)}
  };
  if (Demo.active) {
    loadPreferences(null);
    displayName('Maya Rao');
    const exercise=/^#coffee-[12]{3}$/.test(location.hash);
    const report=location.hash==='#rainbell-report';
    Demo.enter();
    app.zeroAccount(null);
    showWelcome("fieldnote-demo-welcome-dismissed",exercise||report);
    if(report){
      history.replaceState(null,'',location.pathname+'?demo=1');
      app.startReportPractice();
    }
    return;
  }
  const gate = document.getElementById('authGate');
  const shell = document.querySelector('.shell');
  const form = document.getElementById('authForm');
  const emailField = document.getElementById('authEmail');
  const passwordField = document.getElementById('authPassword');
  const remember = document.getElementById('rememberEmail');
  const message = document.getElementById('authMessage');
  const submit = document.getElementById('authSubmit');
  const modeLabel = document.getElementById('authModeLabel');
  const modeSwitch = document.getElementById('authModeSwitch');
  const accountEmail = document.getElementById('accountEmail');
  const logoutBtn = document.getElementById('logoutBtn');
  let client = null, activeUser = null, mode = 'signin', syncingPaused = false, saveTimer = 0, researchCloudReady = true;
  const projectUrl = window.FIELDNOTE_SUPABASE_URL || '';
  const publishableKey = window.FIELDNOTE_SUPABASE_PUBLISHABLE_KEY || '';
  const guestMigrationKey = 'fieldnote-guest-migrated-v1';

  const emailKey = 'fieldnote-remembered-email-v1';
  function rememberEmail(email) {
    try {
      if (email) localStorage.setItem(emailKey, email);
      else localStorage.removeItem(emailKey);
    } catch (_) { /* Sign-in still works without a remembered email. */ }
  }
  function resetLogin() {
    setMode('signin');
    let email = '';
    try { email = localStorage.getItem(emailKey) || ''; } catch (_) {}
    emailField.value = email;
    remember.checked = Boolean(email);
  }
  remember.addEventListener('change', () => {
    if (!remember.checked) rememberEmail('');
  });
  function setMessage(text, isError = false) {
    message.textContent = text || '';
    message.classList.toggle('error', isError);
  }
  function showGate(text = '') {
    shell.classList.add('is-hidden');
    gate.classList.remove('is-hidden');
    if (text) setMessage(text, !text.startsWith('Loading'));
  }
  function setMode(next) {
    mode = next;
    const signup = mode === 'signup';
    byId('registrationName').hidden=!signup;
    signupName.required=signup;
    signupName.disabled=!signup;
    if(!signup)signupName.value='';
    passwordField.value = '';
    passwordField.type = 'password';
    const reveal = document.getElementById('reveal');
    reveal.textContent = 'Show';
    reveal.setAttribute('aria-pressed', 'false');
    reveal.setAttribute('aria-label', 'Show password');
    passwordField.autocomplete = signup ? 'new-password' : 'off';
    document.querySelector('.login-options').hidden = signup;
    modeLabel.textContent = signup ? 'Create your account' : 'Welcome back';
    document.getElementById('signInTab').classList.toggle('active', !signup);
    document.getElementById('signUpTab').classList.toggle('active', signup);
    submit.textContent = signup ? 'Create account' : 'Sign in';
    modeSwitch.textContent = signup ? 'Back to sign in' : 'Create account';
    setMessage('');
  }
  function getStored(key) {
    try { const value = JSON.parse(localStorage.getItem(key)); return value && Array.isArray(value.holdings) && Array.isArray(value.snapshots) ? { ...value, researchRecords: Array.isArray(value.researchRecords) ? value.researchRecords : [] } : null; }
    catch (_) { return null; }
  }
  function researchColumnMissing(error) {
    return Boolean(error && (error.code === '42703' || error.code === 'PGRST204' || /research_records/i.test(error.message || '')));
  }
  // One durable outbox per editing session. Never share a mutable pending
  // record between tabs or store any authentication material in it.
  let sync;
  const status = document.getElementById('syncStatus');
  const recovery = document.getElementById('syncRecovery');
  // Postgres may return a UTC offset instead of Z. Do not round distinct microseconds together.
  const revision = stamp => String(stamp).replace(/\+00:00$/, 'Z').replace(/(\.\d*?)0+Z$/, '$1Z').replace('.Z','Z');
  function pending(prefix) {
    return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(key=>({
      key, ...JSON.parse(localStorage.getItem(key))
    })).sort((a,b)=>b.time-a.time);
  }
  // The dashboard and live announcement always describe the same account and write.
  function report(s,label,detail='') {
    if(sync!==s)return;
    document.getElementById('backupStatus').textContent=label;
    document.getElementById('backupDetail').textContent=detail;
    status.textContent=[label,detail].filter(Boolean).join(' · ');
  }
  function settled(s) {
    if(s.conflict || recovery.childElementCount){
      report(s,'Conflict','A newer copy exists. Review the unsynced local copy before restoring.');
    }else if(!navigator.onLine){
      report(s,'Offline/failed','Offline. Reconnect to sync changes.');
    }else if(!researchCloudReady || s.localResearch){
      report(s,'Saved locally','Research is on this device only. The portfolio is synced.');
    }else{
      report(s,'Synced','Portfolio and research match the last confirmed account copy.');
    }
  }
  function saving(s) {
    if(s.conflict)report(s,'Conflict','Sync paused. Download your edits and reopen to see the cloud copy.');
    else if(!navigator.onLine)failed(s);
    else report(s,'Saving',s.durable?'Waiting for account confirmation.':'Device storage unavailable. Keep this page open.');
  }
  function failed(s) {
    report(s,'Offline/failed',s.durable?'Sync failed. Saved locally. Reconnect or sign in again to retry.':'Could not save. Keep this page open and export a backup.');
  }
  function showRecovery(s) {
    recovery.replaceChildren();
    for (const item of pending(s.prefix)) {
      if (item.key===s.key && !s.conflict) continue;
      if (!recovery.childElementCount) recovery.append('Unsynced changes on this device. Review before restoring. ');
      const btn=document.createElement('button');
      btn.className='btn';
      btn.textContent='Download local copy · '+new Date(item.time).toLocaleString();
      btn.onclick=()=>{
        if (sync!==s) return;
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([JSON.stringify(item.state)],{type:'application/json'}));
        link.download='fieldnote-recovery-'+item.time+'.json';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),1000);
      };
      recovery.append(btn);
    }
  }
  function persistPending(s) {
    try {
      localStorage.setItem(s.key,JSON.stringify({state:s.state,base:s.base,sent:s.sent,time:Date.now()}));
      s.durable=true;
    } catch {
      s.durable=false;
    }
  }
  function enqueue(state) {
    const s=sync;
    if (!s || syncingPaused) return;
    s.state=structuredClone(state);
    persistPending(s);
    saving(s);
    if (s.conflict) { showRecovery(s); return; }
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>flush(s),350);
  }
  async function write(s,state) {
    const payload={holdings:state.holdings,snapshots:state.snapshots,updated_at:s.sent};
    if (researchCloudReady) payload.research_records=state.researchRecords;
    const table=client.from('portfolio_data');
    // Compare and update in one statement under the existing user RLS policy.
    let query;
    if (s.base===null) query=table.insert({...payload,user_id:s.id});
    else {
      query=table.update(payload).eq('user_id',s.id);
      query=s.base===''?query.is('updated_at',null):query.eq('updated_at',s.base);
    }
    return query.select('updated_at').maybeSingle();
  }
  function flush(s) {
    if (!s || sync!==s || s.conflict || !s.state) return;
    if (s.running) return s.running;
    s.running=drain(s).finally(()=>{s.running=null});
    return s.running;
  }
  async function drain(s) {
    try {
      while(sync===s && s.state) {
        const state=s.state;
        // Distinguish simultaneous writers on different devices within a millisecond.
        const micros=String(crypto.getRandomValues(new Uint16Array(1))[0]%1000).padStart(3,'0');
        s.sent=new Date(Math.max(Date.now(),(Date.parse(s.base)||0)+1)).toISOString().replace('Z',micros+'Z');
        persistPending(s);
        saving(s);
        let result=await write(s,state);
        if(sync!==s)return;
        if(researchCloudReady && researchColumnMissing(result.error)){
          researchCloudReady=false;
          result=await write(s,state);
          if(sync!==s)return;
        }
        if(result.error && result.error.code!=='23505')throw result.error;
        if(!result.data?.updated_at){
          s.conflict=true;
          saving(s);
          showRecovery(s);
          return;
        }
        s.base=result.data.updated_at;
        s.localResearch=!researchCloudReady;
        s.sent=null;
        if(s.state!==state){persistPending(s);continue}
        localStorage.setItem(s.cache,JSON.stringify(state));
        localStorage.removeItem(s.key);
        s.state=null;
        settled(s);
      }
    }catch{
      if(!s.conflict)failed(s);
    }
  }
  window.addEventListener('offline',()=>{
    if(sync?.state&&!sync.conflict)failed(sync);
    else if(sync&&!sync.conflict&&!recovery.childElementCount)report(sync,'Offline/failed','Offline. Reconnect to sync changes.');
  });
  window.addEventListener('online',()=>{
    if(sync?.state)flush(sync);
    else if(sync)settled(sync);
  });
  window.addEventListener('beforeunload',e=>{
    if(sync?.state && !sync.durable){e.preventDefault();e.returnValue=true}
  });
  async function enterWorkspace(user){
    await hydrateAccount(user);
      if (activeUser===user && new URLSearchParams(location.search).get('feedback') === '1') {
        history.replaceState(null, '', location.pathname);
        document.getElementById('feedback').click();
      }
  }
  async function hydrateAccount(user) {
    syncingPaused = true;
    activeUser = user;
    showGate('Loading your private portfolio…');
    let { data, error } = await client.from('portfolio_data').select('holdings,snapshots,research_records,updated_at').eq('user_id', user.id).maybeSingle();
    if (activeUser !== user) return;
    researchCloudReady = !researchColumnMissing(error);
    if (!researchCloudReady) {
      ({ data, error } = await client.from('portfolio_data').select('holdings,snapshots,updated_at').eq('user_id', user.id).maybeSingle());
    }
    if (activeUser !== user) return;
    if (error) throw new Error('Could not load your account data. Please try signing in again.');
    const cache='fieldnote-portfolio-v1:'+user.id, prefix=cache+':pending:';
    const base=data ? data.updated_at||'' : null;
    const outbox=pending(prefix);
    const resume=outbox.find(p=>p.base===base || (p.sent && revision(p.sent)===revision(base)));
    const localAccountData = getStored('fieldnote-portfolio-v1:' + user.id);
    let accountData = data && Array.isArray(data.holdings) && Array.isArray(data.snapshots) ? { holdings: data.holdings, snapshots: data.snapshots, researchRecords: Array.isArray(data.research_records) ? data.research_records : (localAccountData && localAccountData.researchRecords || []) } : localAccountData;
    const original=JSON.stringify(accountData);
    if(resume)accountData=resume.state;
    let migratingGuest = false;
    if (!accountData && localStorage.getItem(guestMigrationKey) !== '1') {
      accountData = getStored('fieldnote-portfolio-v1');
      migratingGuest = Boolean(accountData);
    }
    if (!accountData) accountData = { holdings: [], snapshots: [] };
    const s=sync={id:user.id,cache,prefix,base,key:prefix+crypto.randomUUID()};
    app.setDataForUser(user.id, accountData);
    syncingPaused = false;
    report(s,'');
    const state=app.getState();
    s.localResearch=!Array.isArray(data?.research_records) && state.researchRecords.length>0;
    if(resume || !data || JSON.stringify(state)!==original){
      enqueue(state);
      if(resume && s.durable){
        // Do not remove an edit made in another tab while loading.
        const current=JSON.parse(localStorage.getItem(resume.key));
        if(current?.time===resume.time) localStorage.removeItem(resume.key);
      }
    }else localStorage.setItem(cache,original);
    if(s.state) await flush(s);
    if(sync!==s)return;
    showRecovery(s);
    if(!s.state)settled(s);
    if (migratingGuest && (!s.state || s.durable)) localStorage.setItem(guestMigrationKey, '1');
    accountEmail.textContent = user.email || 'Your account';
    loadPreferences(user);
    logoutBtn.hidden = false;
    app.zeroAccount(user.id);
    showWelcome(welcomeKey(user.id), Boolean(state.holdings.length || state.researchRecords.length || resume || migratingGuest ||
      new URLSearchParams(location.search).get('feedback')==='1'));
    gate.classList.add('is-hidden');
    shell.classList.remove('is-hidden');
    window.dispatchEvent(new Event('resize'));
    if (app.refreshQuotes) app.refreshQuotes();
  }
  function clearAccount() {
    pendingUser=null;
    closeProfile();
    displayName('');
    loadPreferences(null);
    signupName.value='';
    welcome.hidden=true;
    welcome.onclick=null;
    activeUser = null;
    report(sync,'');
    sync=null;
    recovery.replaceChildren();
    syncingPaused = true;
    clearTimeout(saveTimer);
    accountEmail.textContent = '';
    logoutBtn.hidden = true;
    showGate();
    resetLogin();
    app.zeroAccount(null);
    app.clearAccountData();
    syncingPaused = false;
  }
  window.FieldnoteAuth = {
    async submitFeedback(category, message, signal) {
      if (!client || !activeUser) return new Response(null, {status:401});
      const {data, error} = await client.auth.getSession();
      const session = data?.session;
      if (error || !activeUser || !session?.access_token || session.user?.id !== activeUser.id || session.user.is_anonymous)
        return new Response(null, {status:401});
      return fetch(projectUrl + '/functions/v1/submit-feedback', {
        method:'POST', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', signal,
        headers:{'Content-Type':'application/json', Authorization:'Bearer ' + session.access_token},
        body:JSON.stringify({category,message})
      });
    },
    async researchFundamentals(ticker, refresh = false) {
      if (!activeUser || !client) throw new Error('Sign in to load company fundamentals.');
      const cacheKey = 'fieldnote-fundamentals-v6:' + ticker.toUpperCase();
      try {
        const cached = JSON.parse(localStorage.getItem(cacheKey));
        if (!refresh && cached && cached.expiresAt > Date.now() && cached.data) return cached.data;
      } catch (_) {}
      const { data, error } = await client.functions.invoke('research-fundamentals', { body: { ticker } });
      if (error) {
        let detail = error.message || 'Could not load company fundamentals.';
        try {
          const body = error.context && typeof error.context.json === 'function' ? await error.context.json() : null;
          if (body && body.error) detail = body.error;
        } catch (_) {}
        throw new Error(detail);
      }
      if (!data || !data.fields) throw new Error('The fundamentals service returned no company data.');
      if (!data.stale) try { localStorage.setItem(cacheKey, JSON.stringify({ expiresAt: Date.now() + 12 * 60 * 60 * 1000, data })); } catch (_) {}
      return data;
    },
    queueSave: enqueue
  };

  function setBusy(busy) {
    for (const control of [...form.elements, modeSwitch, document.getElementById('signInTab'), document.getElementById('signUpTab')]) {
      control.disabled = busy || (control===signupName && mode!=='signup');
    }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!client) return setMessage('Account sign-in is not configured yet.', true);
    if (submit.disabled || pendingUser || activeUser || document.getElementById('loginPanel').hidden) return;
    const email = emailField.value.trim(), password = passwordField.value;
    const signup = mode === 'signup';
    const name=cleanName(signupName.value);
    if(signup&&!name){setMessage(invalidName,true);signupName.focus();return}
    setBusy(true);
    setMessage(signup ? 'Creating your account…' : 'Signing in…');
    try {
      if (signup) {
        const { data, error } = await client.auth.signUp({ email, password, options: { data:{display_name:name}, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        // Some projects issue a session immediately on registration.
        if (data.session) await client.auth.signOut({ scope: 'local' });
        setMode('signin');
        setMessage(data.session ? 'Account created. Sign in to continue.' : 'Check your email to confirm your account, then sign in here.');
        return;
      }
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (!data?.user?.id || data.session?.user?.id !== data.user.id) throw new Error('Sign-in failed. Please try again.');
      rememberEmail(remember.checked ? email : '');
      passwordField.value = '';
      const savedName=cleanName(data.user.user_metadata?.display_name);
      if(!savedName){
        pendingUser=data.user;
        gate.classList.add('setting-name');
        setMessage('');
        openProfile(pendingUser);
        return;
      }
      displayName(savedName);
      await enterWorkspace(data.user);
    } catch (error) {
      if (activeUser) clearAccount();
      setMessage(error.message || 'Sign-in failed. Please try again.', true);
    } finally { setBusy(false); }
  });
  modeSwitch.addEventListener('click', () => {
    setMode(mode === 'signin' ? 'signup' : 'signin');
    (mode==='signup'?signupName:emailField).focus();
  });
  document.getElementById('signInTab').addEventListener('click', () => setMode('signin'));
  document.getElementById('signUpTab').addEventListener('click', () => setMode('signup'));
  logoutBtn.addEventListener('click', async () => {
    closeProfile();
    setBusy(true);
    showGate('Saving changes…');
    clearTimeout(saveTimer);
    await Promise.race([flush(sync),new Promise(resolve=>setTimeout(resolve,3000))]);
    clearAccount();
    try {
      const result = await client.auth.signOut();
      if (result?.error) throw result.error;
    } catch (_) {
      // Discard the in-memory client even if the server is unreachable.
      location.reload();
    } finally { setBusy(false); }
  });

  resetLogin();
  showGate();
  // A cached history entry can otherwise resume a previously unlocked page.
  window.addEventListener('pagehide', () => shell.classList.add('is-hidden'));
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

  // Remove only this project's old Supabase session keys. Keep account caches and drafts.
  if (projectUrl) {
    const key = 'sb-' + new URL(projectUrl).hostname.split('.')[0] + '-auth-token';
    try {
      for (const suffix of ['', '-user', '-code-verifier']) localStorage.removeItem(key + suffix);
    } catch (_) {}
  }
  if (!projectUrl || !publishableKey || !window.supabase || !window.supabase.createClient) {
    showGate('Sign-in is unavailable. Check your connection and reload the page.');
    submit.disabled = true;
    modeSwitch.disabled = true;
    document.getElementById('forgotPassword').disabled = true;
    return;
  }
  client = window.supabase.createClient(projectUrl, publishableKey, {
    auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: true }
  });
  // Only the successful Sign in submit above may load private data.
  client.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT' && (activeUser||pendingUser)) clearAccount();
  });
  const loginPanel = document.getElementById('loginPanel');
  const passwordPanel = document.getElementById('passwordPanel');
  const requestForm = document.getElementById('requestReset');
  const changeForm = document.getElementById('changePassword');
  const back = document.getElementById('returnLogin');
  const resetEmail = document.getElementById('resetEmail');
  const identity = document.getElementById('resetIdentity');
  const nextPassword = document.getElementById('newPassword');
  const confirmation = document.getElementById('confirmPassword');
  const invalidLink = 'This link is invalid or has expired. Use Forgot password? to request a new link.';
  const sent = 'If this address is registered and eligible for email, check your inbox and spam folder. Wait at least a minute before trying again.';
  let resetAuth, resetId, deadline, expiryTimer, retryAt = 0;

  function recoveryScreen(step) {
    loginPanel.hidden = true;
    passwordField.value = '';
    passwordPanel.hidden = false;
    requestForm.hidden = step !== 'request';
    changeForm.hidden = step !== 'change';
    modeLabel.textContent = step === 'change' ? 'Set a new password' : 'Reset password';
    setMessage('');
  }
  function lockReset(busy) {
    for (const control of passwordPanel.querySelectorAll('input,button')) control.disabled = busy;
  }
  async function endRecovery(text = '', error = false) {
    clearTimeout(expiryTimer);
    const auth = resetAuth;
    resetAuth = resetId = null;
    changeForm.reset();
    requestForm.reset();
    identity.textContent = '';
    // This client has no persistence, auto-refresh, or listeners on the portfolio.
    if (auth) {
      lockReset(true);
      try { await auth.signOut({ scope: 'local' }); } catch { /* Discard the isolated client. */ }
    }
    lockReset(false);
    passwordPanel.hidden = true;
    loginPanel.hidden = false;
    resetLogin();
    setMessage(text, error);
    emailField.focus();
  }
  back.onclick = () => endRecovery();
  document.getElementById('forgotPassword').onclick = () => {
    recoveryScreen('request');
    resetEmail.value = emailField.value;
    resetEmail.focus();
  };
  async function requestLink(address){
    if(Date.now()<retryAt)return 'Please wait a minute before requesting another link.';
    retryAt=Date.now()+60000;
    const {error}=await client.auth.resetPasswordForEmail(address,{
      redirectTo:'https://fieldnote45.github.io/portfolio-tracker/'
    });
    if(error&&!error.status)throw error;
    return sent;
  }
  const resetFailure='Could not confirm delivery. Check your connection and try again in a minute.';
  requestForm.onsubmit = async event => {
    event.preventDefault();
    if(back.disabled||requestForm.hidden)return;
    lockReset(true);
    setMessage('Requesting a reset link…');
    try{setMessage(await requestLink(resetEmail.value.trim()))}
    catch{setMessage(resetFailure,true)}
    finally{lockReset(false)}
  };
  byId('spaceReset').onclick=async()=>{
    const owner=activeUser, status=byId('spaceResetStatus'), button=byId('spaceReset');
    if(!owner?.email||!profile.open||pendingUser||button.disabled||saveName.disabled)return;
    button.disabled=true;
    status.textContent='Requesting a reset link…';
    try{
      const message=await requestLink(owner.email);
      if(activeUser===owner&&profile.open)status.textContent=message;
    }catch{
      if(activeUser===owner&&profile.open)status.textContent=resetFailure;
    }finally{button.disabled=false}
  };

  async function verifyLink(tokens) {
    recoveryScreen('check');
    lockReset(true);
    setMessage('Checking your reset link…');
    try {
      resetAuth = window.supabase.createClient(projectUrl, publishableKey, {
        auth: { storageKey: 'fieldnote-recovery', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      }).auth;
      // Validate remotely first. setSession alone can refresh an expired access token.
      const verified = await resetAuth.getUser(tokens.access_token);
      const user = verified.data?.user;
      if (verified.error || !user?.id || !user.email) return endRecovery(invalidLink, true);
      const { data, error } = await resetAuth.setSession(tokens);
      const session = data?.session;
      deadline = Math.min(Date.now() + 15 * 60000, session?.expires_at * 1000 - 90000);
      if (error || session?.user?.id !== user.id || session.access_token !== tokens.access_token ||
          !(deadline > Date.now())) return endRecovery(invalidLink, true);
      resetId = user.id;
      identity.textContent = user.email;
      recoveryScreen('change');
      lockReset(false);
      nextPassword.focus();
      expiryTimer = setTimeout(() => endRecovery(invalidLink, true), deadline - Date.now());
    } catch { await endRecovery('Unable to check this link. Check your connection and request a new link.', true); }
  }
  changeForm.onsubmit = async event => {
    event.preventDefault();
    if (!resetId || back.disabled || changeForm.hidden) return;
    if (Date.now() >= deadline) return endRecovery(invalidLink, true);
    if (nextPassword.value !== confirmation.value) {
      setMessage('The passwords do not match. Please enter them again.', true);
      return confirmation.focus();
    }
    clearTimeout(expiryTimer);
    lockReset(true);
    setMessage('Updating your password…');
    try {
      const { data, error } = await resetAuth.updateUser({password: nextPassword.value});
      if (['weak_password','same_password'].includes(error?.code) && Date.now() < deadline) {
        changeForm.reset();
        lockReset(false);
        nextPassword.focus();
        expiryTimer = setTimeout(() => endRecovery(invalidLink, true), deadline - Date.now());
        return setMessage('Choose a stronger password that you have not used here before.', true);
      }
      if (error?.status === 429) return endRecovery('Too many attempts. Wait before requesting another link.', true);
      if (error || data?.user?.id !== resetId) return endRecovery(invalidLink, true);
      await endRecovery('Password updated. Sign in with your new password.');
    } catch { await endRecovery('Could not confirm the update. Try signing in or request another link.', true); }
  };
  window.addEventListener('pagehide', () => {
    clearTimeout(expiryTimer);
    changeForm.reset();
    requestForm.reset();
    identity.textContent = '';
  });
  if (callback) {
    if (callback.access_token) void verifyLink(callback);
    else setMessage(callback.invalid ? invalidLink : 'Sign in to continue.', callback.invalid);
    callback = null;
  }
})();
