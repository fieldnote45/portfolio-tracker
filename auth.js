(() => {
  if (Demo.active) {
    Demo.enter();
    return;
  }
  const app = window.FieldnoteApp;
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
    passwordField.value = '';
    passwordField.type = 'password';
    const reveal = document.getElementById('reveal');
    reveal.textContent = 'Show';
    reveal.setAttribute('aria-pressed', 'false');
    reveal.setAttribute('aria-label', 'Show password');
    passwordField.autocomplete = signup ? 'new-password' : 'off';
    remember.parentElement.hidden = signup;
    modeLabel.textContent = signup ? 'Create your account' : 'Welcome back';
    document.getElementById('signInTab').classList.toggle('active', !signup);
    document.getElementById('signUpTab').classList.toggle('active', signup);
    submit.textContent = signup ? 'Create account' : 'Sign in';
    modeSwitch.textContent = signup ? 'Back to sign in' : 'Create account';
    setMessage('');
  }
  const welcome=document.getElementById('welcomeSteps');
  const welcomeKey=id=>'fieldnote-welcome-dismissed:'+id;
  function showWelcome(user){
    try { welcome.hidden=localStorage.getItem(welcomeKey(user.id))==='1'; }
    catch { welcome.hidden=false; }
  }
  welcome.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button || !activeUser)return;
    const page=button.dataset.start;
    welcome.hidden=true;
    try { localStorage.setItem(welcomeKey(activeUser.id),'1'); } catch {}
    if(!page){
      document.querySelector('#mainMenu .active')?.focus();
      return;
    }
    const nav=document.querySelector('#mainMenu [data-page="'+page+'"]');
    nav.click();
    if(page==='learn')document.getElementById('learnSearch').focus();
    else {
      const target=document.getElementById(page==='research'?'beginner':'addBtn');
      target.focus();
      target.click();
    }
  });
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
    logoutBtn.hidden = false;
    showWelcome(user);
    gate.classList.add('is-hidden');
    shell.classList.remove('is-hidden');
    window.dispatchEvent(new Event('resize'));
    if (app.refreshQuotes) app.refreshQuotes();
  }
  function clearAccount() {
    welcome.hidden=true;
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
    app.clearAccountData();
    syncingPaused = false;
  }
  window.FieldnoteAuth = {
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
      control.disabled = busy;
    }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!client) return setMessage('Account sign-in is not configured yet.', true);
    if (submit.disabled || activeUser) return;
    const email = emailField.value.trim(), password = passwordField.value;
    const signup = mode === 'signup';
    setBusy(true);
    setMessage(signup ? 'Creating your account…' : 'Signing in…');
    try {
      if (signup) {
        const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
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
      await hydrateAccount(data.user);
    } catch (error) {
      if (activeUser) clearAccount();
      setMessage(error.message || 'Sign-in failed. Please try again.', true);
    } finally { setBusy(false); }
  });
  modeSwitch.addEventListener('click', () => {
    setMode(mode === 'signin' ? 'signup' : 'signin');
    emailField.focus();
  });
  document.getElementById('signInTab').addEventListener('click', () => setMode('signin'));
  document.getElementById('signUpTab').addEventListener('click', () => setMode('signup'));
  logoutBtn.addEventListener('click', async () => {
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
  // Confirmation is handled by Supabase before redirecting here. Drop the implicit grant.
  if (/(?:^#|&)(?:access_token|refresh_token)=/.test(location.hash)) {
    history.replaceState(history.state, '', location.pathname + location.search);
    setMessage('Sign in to continue.');
  }

  if (!projectUrl || !publishableKey || !window.supabase || !window.supabase.createClient) {
    showGate('Sign-in is unavailable. Check your connection and reload the page.');
    submit.disabled = true;
    modeSwitch.disabled = true;
    return;
  }
  client = window.supabase.createClient(projectUrl, publishableKey, {
    auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: true }
  });
  // Only the successful Sign in submit above may load private data.
  client.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT' && activeUser) clearAccount();
  });
})();



