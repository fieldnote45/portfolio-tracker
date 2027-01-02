'use strict';
// Only fixed labels reach CI logs. Discard browser logs, error objects and HTTP bodies.
const {fork}=require('node:child_process');
const {join}=require('node:path');
const phases=['configuration','sandbox access','browser launch','account A','feedback receipt',
  'online save','second browser','offline edits','reconnection','cross-context read',
  'holding removal','logout and revocation','account B','recovery request','recovery email',
  'recovery form','password replacement','new login','password restoration','restored login','complete','staging profile setup'];
let current=0;
const mask=v=>{
  if(typeof v!=='string'||!v.length)return;
  for(const s of new Set([v,encodeURIComponent(v)]))
    process.stdout.write('::add-mask::'+s.replaceAll('%','%25').replaceAll('\r','%0D').replaceAll('\n','%0A')+'\n');
};
const names='STAGING_SUPABASE_URL STAGING_SUPABASE_PUBLISHABLE_KEY STAGING_USER_A_EMAIL STAGING_USER_A_PASSWORD STAGING_USER_B_EMAIL STAGING_USER_B_PASSWORD MAILTRAP_API_TOKEN MAILTRAP_ACCOUNT_ID MAILTRAP_INBOX_ID STAGING_APP_URL STAGING_AUTH_REDIRECT_URL'.split(' ');
const env={};
for(const key of names){
  const v=process.env[key];
  if(!v||/[\r\n\0]/.test(v)){console.error('Missing or invalid '+key);process.exit(1)}
  mask(v);env[key]=v;
}
for(const key of ['PATH','HOME','TMPDIR','NODE_PATH','LANG'])if(process.env[key])env[key]=process.env[key];
const worker=fork(join(__dirname,'browser.cjs'),[],{
  env,execArgv:[],stdio:['ignore','ignore','ignore','ipc']
});
worker.on('message',m=>{
  if(typeof m?.mask==='string'){mask(m.mask);return}
  if(Number.isInteger(m?.phase)&&phases[m.phase]){
    current=m.phase;console.log('Checking '+phases[current]);
  }
});
worker.on('error',()=>{process.exitCode=1});
worker.on('exit',code=>{
  if(code!==0||phases[current]!=='complete'){
    console.error('Stopped during '+phases[current]+'. Details suppressed for privacy.');
    if(current>=16&&current<=19)console.error('Verify the disposable recovery account before reusing its password.');
    process.exitCode=1;
  }else console.log('PASS hosted staging browser checks');
});
