import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

// A fresh CLI process per case. Even a bad flag cannot reach a real gateway.
function mockFetch() {
  const replies = JSON.parse(process.env.REPLIES);
  globalThis.fetch = async (url, init) => {
    console.error(init.method, new URL(url).pathname);
    const item = replies.shift();
    if (!item) throw new Error('Unexpected request');
    if (item.drop) throw new Error('Connection dropped');
    if (item.stall) {
      return new Response(new ReadableStream({
        start(controller) {
          const guard = setTimeout(() => controller.error(new Error('No timeout')), 1600);
          init.signal.addEventListener('abort', () => {
            clearTimeout(guard);
            controller.error(init.signal.reason);
          });
        }
      }), { status: 200, headers: { 'request-id': 'req-stalled' } });
    }
    return new Response(typeof item.body === 'string' ? item.body : JSON.stringify(item.body), {
      status: item.status, headers: item.headers
    });
  };
}

function cli(args, replies, code, pathList) {
  const child = spawnSync(process.execPath, [
    '--input-type=module', '-e', '(' + mockFetch.toString() + ')(); await import("./bench.mjs")',
    'bench.mjs', '--json', ...args
  ], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8', timeout: 5000,
    env: { LLM_BASE_URL: 'https://gateway.invalid/v1', LLM_API_KEY: 'offline-fixture',
      REPLIES: JSON.stringify(replies) }
  });
  assert.ifError(child.error);
  assert.deepEqual(child.stderr.match(/^(?:GET|POST) .+$/gm) ?? [], pathList);
  assert.equal(child.status, code, child.stderr);
  if (code === 2) return;
  return JSON.parse(child.stdout);
}

const normal = { status: 200, body: { choices: [{ message: { content: 'ok' } }] } };
const rate = { status: 429, body: { error: { type: 'rate_limit_error' } } };
const models = { status: 200, body: { data: [{ id: 'fixture' }] } };
const sse = (...events) => ({ status: 200, headers: { 'content-type': 'text/event-stream' },
  body: events.map(e => 'data: ' + (typeof e === 'string' ? e : JSON.stringify(e)) + '\n\n').join('') });
function probes(a,b,protocol = 'openai',code = 1,extra = []) {
  const post = 'POST /v1/' + (protocol === 'openai' ? 'chat/completions' : 'messages');
  return cli(['--skip-models','--model','fixture','--protocol',protocol,...extra], [a,b],code,[post,post]);
}

test('models-only checks scope via one GET and sends no prompt', () => {
  for (const protocol of ['openai','anthropic']) {
    const report = cli(['--models-only','--model','fixture','--protocol',protocol],[models],0,['GET /v1/models']);
    assert.equal(report.modelInKeyScope, true);
    assert.deepEqual(report.iterations, []);
    assert.equal(report.modelsOnly, true);
  }
});
test('missing model, empty catalog and errors never trigger paid probes in models-only mode', () => {
  for (const reply of [models, {status:200,body:{data:[]}}, {status:401,body:{}},rate]) {
    const r = cli(['--models-only','--model','missing'], [reply],1,['GET /v1/models']);
    assert.deepEqual(r.iterations, []);
    assert.notEqual(r.modelInKeyScope, true);
  }
  cli(['--models-only','--skip-models','--model','fixture'],[],2,[]);
  cli(['--model','--models-only'],[],2,[]);
});
test('two 429s: provider spend cap overrides timing, explicit wait is only a candidate', () => {
  const cap = {status:429,body:{error:{type:'rate_limit_error',
    details:{error_code:'enforced_spend_limit_reached'}},request_id:'req-cap'}};
  const r = probes(cap, {...rate,headers:{'Retry-After':'2'}},'anthropic');
  const {nonStreaming:a,streaming:b} = r.iterations[0];
  assert.equal(a.diagnosis.category,'spend_limit_reached');
  assert.equal(a.requestId,'req-cap');
  assert.equal(a.diagnosis.retryCandidate,false);
  assert.equal(b.retryAfter.seconds,2);
  assert.equal(b.diagnosis.retryCandidate,true);
  assert.equal(b.diagnosis.preTtftFailoverSafe,false);
  assert.equal(r.summary.retryCandidates,1);
  assert.equal(r.summary.preTtftFailoverCandidates,0);
});
test('missing or invalid Retry-After never proves a spend cap or that replay is safe', () => {
  const r = probes(rate, {...rate,headers:{'Retry-After':'later'}});
  for (const a of [r.iterations[0].nonStreaming,r.iterations[0].streaming]) {
    assert.equal(a.diagnosis.category,'429_rate_limit');
    assert.equal(a.diagnosis.retryCandidate,false);
    assert.equal(a.diagnosis.preTtftFailoverSafe,false);
  }
});
test('quota, x-should-retry=false, and a 503 with a rate-limit body override a retry hint', () => {
  const wait = {'Retry-After':'2'};
  for (const a of [
    {status:429,headers:wait,body:{error:{code:'insufficient_quota'}}},
    {status:429,headers:wait,body:{error:{details:{error_code:'enforced_spend_limit_reached'}}}},
    {status:529,headers:{...wait,'x-should-retry':'false'},body:{}},
    {status:503,headers:wait,body:rate.body},
    {status:402,body:{error:{code:402}}}
  ]) {
    const x = probes(a, a);
    assert.equal(x.summary.retryCandidates,0);
    assert.equal(x.summary.preTtftFailoverCandidates,0);
  }
});
test('an ambiguous 504 or dropped connection must be reconciled', () => {
  const r = probes({status:504,body:{}},{drop:true});
  for(const a of [r.iterations[0].nonStreaming,r.iterations[0].streaming]) {
    assert.equal(a.diagnosis.preTtftFailoverSafe,false);
    assert.equal(a.diagnosis.retryCandidate,false);
    assert.match(a.diagnosis.guidance,/usage/i);
  }
});
test('partial tool calls prevent replay even before any text', () => {
  for(const [proto,evt] of [
    ['openai',{choices:[{delta:{tool_calls:[{index:0,id:'t'}]}}]}],
    ['anthropic',{type:'content_block_start',content_block:{type:'tool_use',id:'t'}}]
  ]) {
    const r = probes(normal,sse(evt,{type:'error',error:{type:'overloaded_error'}}),proto);
    const a = r.iterations[0].streaming;
    assert.equal(a.streamStatus,'interrupted_after_tool_call');
    assert.equal(a.ttftMs,null);
    assert.equal(a.diagnosis.retryCandidate,false);
    assert.equal(a.diagnosis.preTtftFailoverSafe,false);
  }
});
test('empty, truncated or error streams cannot count as successful completions', () => {
  const text={choices:[{delta:{content:'partial'}}]};
  for (const b of [sse(),sse('[DONE]'),sse(text),sse(text,{choices:[{finish_reason:'stop'}]}),sse(text,{error:{type:'rate_limit_error'}}),sse('bad-json','[DONE]')]) {
    const a = probes(normal,b).iterations[0].streaming;
    assert.equal(a.ok,false);
    assert.equal(a.streamComplete,false);
    assert.notEqual(a.diagnosis.category,'ok');
    assert.equal(a.diagnosis.retryCandidate,false);
  }
});
test('complete OpenAI and Anthropic streams remain successful', () => {
  const ok = probes(normal,sse({choices:[{delta:{content:'ok'}}]},'[DONE]'),'openai',0);
  assert.equal(ok.iterations[0].streaming.streamComplete,true);
  const msg={status:200,body:{content:[{type:'text',text:'ok'}]}};
  const claude=probes(msg,sse({type:'content_block_delta',delta:{text:'ok'}},{type:'message_stop'}),'anthropic',0);
  assert.equal(claude.iterations[0].streaming.preview,'ok');
});
test('HTTP 200 with an error object or malformed body is not a successful reply', () => {
  for (const a of [{status:200,body:rate.body},{status:200,body:'not-json'}]) {
    const r=probes(a,sse('[DONE]'));
    assert.equal(r.iterations[0].nonStreaming.ok,false);
    assert.equal(r.iterations[0].nonStreaming.diagnosis.retryCandidate,false);
  }
});
test('deadline still applies after headers and retains the gateway request ID', () => {
  const r=probes(normal,{stall:true},'openai',1,['--timeout','1000']);
  const a=r.iterations[0].streaming;
  assert.equal(a.requestId,'req-stalled');
  assert.equal(a.diagnosis.category,'timeout');
  assert.equal(a.diagnosis.retryCandidate,false);
});

test('offline mode needs no account and never sends a request or echoes error text', () => {
  for (const [payload,category,eligible] of [
    [{status:429,error:{details:{error_code:'enforced_spend_limit_reached'}}},'spend_limit_reached',false],
    [{status:429,headers:{'Retry-After':'2'}},'429_rate_limit',true],
    [{status:429,headers:{'Retry-After':'2','x-should-retry':'false'}},'429_rate_limit',false],
    [{status:429},'429_rate_limit',false],
    [{status:529,headers:{'retry-after':3}},'529_overloaded',true],
    [{status:429,headers:{'Retry-After':2},toolOutputSeen:true},'stream_interrupted',false],
    [{status:504},'http_504_upstream',false],
  ]) {
    const child = spawnSync(process.execPath, [
      '--input-type=module','-e','globalThis.fetch=()=>process.exit(99); await import("./bench.mjs")',
      'bench.mjs','--diagnose',
    ], {cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:5000,env:{},
      input:JSON.stringify({...payload,message:'not-for-logs'})});
    assert.equal(child.status,0,child.stderr);
    assert.equal(child.stdout.includes('not-for-logs'),false);
    const d=JSON.parse(child.stdout).diagnosis;
    assert.equal(d.category,category);
    assert.equal(d.retryCandidate,eligible);
  }
});
test('invalid offline input or a mix of offline and live flags fails closed', () => {
  for(const args of [[],['--model','mock'],['--models-only']]) {
    const child = spawnSync(process.execPath, ['bench.mjs','--diagnose',...args],
      {cwd:new URL('../',import.meta.url),input:'not-for-logs',env:{},encoding:'utf8',timeout:5000});
    assert.equal(child.status,2);
    assert.equal(child.stderr.includes('not-for-logs'),false);
    assert.equal(child.stdout,'');
  }
});
