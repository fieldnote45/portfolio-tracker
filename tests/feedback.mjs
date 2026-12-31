import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {feedbackHandler} from '../supabase/functions/submit-feedback/handler.mjs';

const env={FEEDBACK_ENABLED:'true',FEEDBACK_ORIGIN:'https://example.test',
  SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'server-only-test'};
const handler=send=>feedbackHandler(k=>env[k],send);
const request=data=>new Request('https://db.test/functions/v1/submit-feedback',{
  method:'POST',headers:{origin:env.FEEDBACK_ORIGIN,'content-type':'application/json'},
  body:JSON.stringify(data)
});
for(const demo of [true,false])test(demo?'demo':'signed in',async()=>{
  const nodes={dueLink:{},feedback:{}},status={},fallback={parentElement:{},select(){}},submit={};
  const kind={value:'confusing feature'},message={value:' a draft '},copy={};
  const form=nodes.feedbackForm={elements:{kind,message,copy},
    querySelector:s=>s==='[readonly]'?fallback:s==='[role=status]'?status:submit};
  const calls=[],writes=[];
  let answer='limited';
  const endpoint=handler(async(url,opts)=>{
    writes.push([url,JSON.parse(opts.body)]);
    if(answer==='offline')throw Error();
    return Response.json(answer);
  });
  const context=vm.createContext({Notebook:{},Demo:{active:demo},document:{getElementById:id=>nodes[id]},
    window:{FIELDNOTE_SUPABASE_URL:env.SUPABASE_URL},navigator:{},AbortController,setTimeout,clearTimeout,
    app:demo?{}:{user:{id:'private'},holdings:['private']},
    fetch:(url,opts)=>{
      calls.push([url,opts]);
      return endpoint(new Request(url,{...opts,headers:{...opts.headers,origin:env.FEEDBACK_ORIGIN}}));
    }});
  vm.runInContext(readFileSync(new URL('../habits.js',import.meta.url),'utf8'),context);
  context.researchHabits({app:context.app,tools:{show(){}}});
  nodes.feedback.onclick();
  const send=()=>form.onsubmit({preventDefault(){}});
  await Promise.all([send(),send()]);
  assert.equal(calls.length,1);
  assert.match(status.textContent,/Too many/);
  for(answer of ['offline','unexpected','duplicate']){
    await send();
    assert.equal(message.value,' a draft ');
    assert.equal(submit.disabled,false);
    assert.match(status.textContent,answer==='duplicate'?/No new copy/:/confirm receipt/);
  }
  await copy.onclick();
  assert.equal(fallback.value,'confusing feature — a draft');
  answer='saved';
  await send();
  assert.equal(message.value,'');
  assert.match(status.textContent,/team received/);
  assert.equal(writes.length,5);
  for(const [url,o] of calls){
    assert.equal(url,env.SUPABASE_URL+'/functions/v1/submit-feedback');
    assert.equal(o.credentials,'omit');
    assert.deepEqual(Object.keys(o.headers),['Content-Type']);
    assert.deepEqual(JSON.parse(o.body),{category:kind.value,message:'a draft'});
  }
  for(const [url,body] of writes){
    assert.equal(url,env.SUPABASE_URL+'/rest/v1/rpc/receive_feedback');
    assert.deepEqual(body,{p_category:kind.value,p_message:'a draft'});
  }
});
test('validation, disabled endpoint and burst limit',async()=>{
  let count=0;
  const endpoint=handler(async()=>{count++;return Response.json('saved')});
  const valid={category:'bug',message:'x'.repeat(500)};
  for(const bad of [{...valid,email:'x'},{...valid,category:'unknown'},...[' ','x'.repeat(501),12,null].map(message=>({...valid,message}))]){
    assert.equal((await endpoint(request(bad))).status,400);
  }
  assert.equal(count,0);
  assert.equal((await feedbackHandler(k=>k==='FEEDBACK_ENABLED'?undefined:env[k])(request(valid))).status,503);
  assert.equal((await endpoint(new Request('https://example.test'))).status,403);
  assert.equal((await endpoint(request(valid))).status,201);
  for(let i=0;i<60;i++)await endpoint(request(valid));
  assert.equal((await endpoint(request(valid))).status,429);
  assert.equal(count,54);
});
