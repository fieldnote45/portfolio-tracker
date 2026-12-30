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
    modeSwitch.textContent = signup ? 'Already have an account? Sign in' : 'New here? Create an account';
    setMessage('');
  }
  function getStored(key) {
    try { const value = JSON.parse(localStorage.getItem(key)); return value && Array.isArray(value.holdings) && Array.isArray(value.snapshots) ? { ...value, researchRecords: Array.isArray(value.researchRecords) ? value.researchRecords : [] } : null; }
    catch (_) { return null; }
  }
  function researchColumnMissing(error) {
    return Boolean(error && (error.code === '42703' || error.code === 'PGRST204' || /research_records/i.test(error.message || '')));
  }
  async function saveCloudNow() {
    if (!activeUser || !client) return { error: new Error('No active account') };
    const state = app.getState();
    const payload = {
      user_id: activeUser.id,
      holdings: state.holdings,
      snapshots: state.snapshots,
      updated_at: new Date().toISOString()
    };
    if (researchCloudReady) payload.research_records = state.researchRecords || [];
    let result = await client.from('portfolio_data').upsert(payload, { onConflict: 'user_id' });
    if (!researchCloudReady) result.researchUnavailable = true;
    if (researchColumnMissing(result.error) && researchCloudReady) {
      researchCloudReady = false;
      delete payload.research_records;
      result = await client.from('portfolio_data').upsert(payload, { onConflict: 'user_id' });
      result.researchUnavailable = true;
    }
    return result;
  }
  async function hydrateAccount(user) {
    syncingPaused = true;
    activeUser = user;
    showGate('Loading your private portfolio…');
    let { data, error } = await client.from('portfolio_data').select('holdings,snapshots,research_records').eq('user_id', user.id).maybeSingle();
    if (activeUser !== user) return;
    if (researchColumnMissing(error)) {
      researchCloudReady = false;
      ({ data, error } = await client.from('portfolio_data').select('holdings,snapshots').eq('user_id', user.id).maybeSingle());
    }
    if (activeUser !== user) return;
    if (error) throw new Error('Could not load your account data. Please try signing in again.');
    const localAccountData = getStored('fieldnote-portfolio-v1:' + user.id);
    let accountData = data && Array.isArray(data.holdings) && Array.isArray(data.snapshots) ? { holdings: data.holdings, snapshots: data.snapshots, researchRecords: Array.isArray(data.research_records) ? data.research_records : (localAccountData && localAccountData.researchRecords || []) } : localAccountData;
    let migratingGuest = false;
    if (!accountData && localStorage.getItem(guestMigrationKey) !== '1') {
      accountData = getStored('fieldnote-portfolio-v1');
      migratingGuest = Boolean(accountData);
    }
    if (!accountData) accountData = { holdings: [], snapshots: [] };
    app.setDataForUser(user.id, accountData);
    const saved = await saveCloudNow();
    if (activeUser !== user) return;
    if (saved.error) throw new Error('Your portfolio could not sync. Please try signing in again.');
    syncingPaused = false;
    if (migratingGuest) localStorage.setItem(guestMigrationKey, '1');
    accountEmail.textContent = user.email || 'Your account';
    logoutBtn.hidden = false;
    gate.classList.add('is-hidden');
    shell.classList.remove('is-hidden');
    if (app.refreshQuotes) app.refreshQuotes();
  }
  function clearAccount() {
    activeUser = null;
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
    queueSave() {
      if (!activeUser || !client || syncingPaused) return;
      clearTimeout(saveTimer);
      const user = activeUser;
      saveTimer = setTimeout(async () => {
        const result = await saveCloudNow();
        if (activeUser !== user) return;
        const status = document.getElementById('syncStatus');
        if (status) status.textContent = result.error ? 'Could not sync your portfolio. Check your connection.' : result.researchUnavailable ? 'Research is saved on this device. Run the Fieldnote research setup SQL to enable private cloud sync.' : 'Your portfolio and research are saved to your account. Daily values include transfers.';
      }, 500);
    }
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
  modeSwitch.addEventListener('click', () => setMode(mode === 'signin' ? 'signup' : 'signin'));
  document.getElementById('signInTab').addEventListener('click', () => setMode('signin'));
  document.getElementById('signUpTab').addEventListener('click', () => setMode('signup'));
  logoutBtn.addEventListener('click', async () => {
    setBusy(true);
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



