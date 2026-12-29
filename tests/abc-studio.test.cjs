'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dir = path.join(__dirname,'../plugins/abc-studio/skills/abc-studio');
const launch = vm.runInNewContext(fs.readFileSync(path.join(dir,'launch.js'),'utf8')+'\nlaunchABC');
const cfg = {projectId:'project-1',provider:'chatgpt',batch:'main',brief:'画一个小院'};
function mock(fail, queued=false) {
  const calls=[];
  const api={};
  for(const name of ['create_thread','send_message_to_thread','open_in_codex']){
    api['mcp__codex_app__'+name]=async args=>{
      calls.push({name,...args});
      if(calls.length===fail)throw Error('timeout');
      const data = name==='create_thread'?{threadId:'thread-'+calls.length,hostId:'local'}:
        name==='open_in_codex'?{status:queued?'queued':'opened'}:{threadId:args.threadId};
      return {content:[{type:'text',text:JSON.stringify(data)}]};
    };
  }
  return {api,calls};
}
test('marketplace launch is explicit and manual',()=>{
  const plugin=require('../plugins/abc-studio/.codex-plugin/plugin.json');
  assert.match(plugin.interface.defaultPrompt[0],/\$abc-studio.*ChatGPT.*Gemini/);
  assert.match(fs.readFileSync(path.join(dir,'agents/openai.yaml'),'utf8'),/allow_implicit_invocation: false/);
  assert.ok(!plugin.hooks);
});
for(const provider of ['chatgpt','gemini','gemini-enterprise']){
  test(provider+' pairs real returned IDs, opens only C and scopes cleanup',async()=>{
    const {api,calls}=mock(-1,true);
    const result=await launch(api,{...cfg,provider});
    assert.equal(result.step,'paired');
    assert.equal(result.opened,'queued');
    assert.equal(calls.length,6);
    const [b,a,c,open,toA,toB]=calls;
    assert.equal(a.title,'A 主程');
    assert.equal(b.title,'B 视觉中台');
    assert.equal(c.title,'C 生图 · '+({chatgpt:'ChatGPT',gemini:'Gemini','gemini-enterprise':'Gemini 企业版'})[provider]);
    for(const create of [b,a,c]){
      assert.equal(create.target.projectId,cfg.projectId);
      assert.equal(create.target.environment.type,'local');
    }
    assert.equal(b.model,'gpt-6.3-astra');
    assert.equal(toB.model,b.model);
    assert.equal(toB.threadId,result.team.B);
    assert.equal(toA.threadId,result.team.A);
    assert.equal(open.threadId,result.team.C);
    assert.equal(open.target.url,{'chatgpt':'https://chatgpt.com/','gemini':'https://gemini.google.com/app','gemini-enterprise':'https://enterprise.gemini.google.com/'}[provider]);
    assert.ok(c.prompt.includes('codex://threads/'+result.team.B));
    assert.match(c.prompt,/只执行由平台实际转交.*来源 threadId/);
    assert.match(c.prompt,/用户直接发来.*不处理、不代转/);
    assert.match(c.prompt,/停止、取消/);
    if(provider==='chatgpt') {
      assert.match(c.prompt,/每次返工都新开/);
      assert.match(c.prompt,/只归档本次/);
    } else {
      assert.match(b.prompt,/返工不更换关联组/);
      assert.match(c.prompt,/返工沿用同一网页对话，无关联需求才新开/);
      assert.match(c.prompt,/记录丢失.*先报 B/);
      assert.match(c.prompt,/只有 B 确认该组完成才关闭/);
      assert.match(c.prompt,/企业版以其实际功能和组织策略为准/);
      assert.doesNotMatch(c.prompt,/每次返工都新开|每张优先新开/);
    }
    assert.match(c.prompt,/下载失败保留会话/);
    assert.ok(!c.prompt.includes(cfg.brief));
    assert.ok(!toA.prompt.includes(cfg.brief));
    assert.ok(toB.prompt.endsWith(cfg.brief));
    assert.ok(toB.prompt.includes('threadId='+result.team.A));
    for(const link of [toA,toB]) for(const id of Object.values(result.team))assert.ok(link.prompt.includes(id));
  });
}
test('custom batch suffixes and legacy titles resume only within their original batch',async()=>{
  const first=mock();
  const result=await launch(first.api,{...cfg,batch:'team2'});
  assert.equal(first.calls[0].title,'B 视觉中台 · team2');
  const resume={opened:true,linked:result.linked};
  for(const [i,role] of ['B','A','C'].entries()){
    const {title,model}=first.calls[i];
    resume[role]={id:result.team[role],model,hostId:'local',projectId:cfg.projectId,
      title:role==='A'?title:'ABC · team2 · '+title.replace(/ · team2$/,'')};
  }
  const again=mock();
  assert.equal((await launch(again.api,{...cfg,batch:'team2',resume})).step,'paired');
  assert.match((await launch(again.api,{...cfg,resume})).error,/Mismatched/);
  assert.equal(again.calls.length,0);
});
test('embedded media is rejected before any thread is created; local paths are delivered',async()=>{
  const {api,calls}=mock();
  for(const brief of ['data:image/png;base64,AA==','![frame](D:/game/frame.png)','<img src="frame.png">']){
    await assert.rejects(launch(api,{...cfg,brief}),/text-only/);
  }
  assert.equal(calls.length,0);
  const brief='检查 E01 D:/game/frame.png';
  await launch(api,{...cfg,brief});
  assert.ok(calls.at(-1).prompt.endsWith(brief));
});
test('invalid channel makes zero calls',async()=>{
  const {api,calls}=mock();
  await assert.rejects(launch(api,{...cfg,provider:'auto'}));
  assert.equal(calls.length,0);
});
test('a creation response from another project stops pairing before any handoff',async()=>{
  const {api,calls}=mock();
  const create=api.mcp__codex_app__create_thread;
  api.mcp__codex_app__create_thread=async args=>{
    const result=await create(args);
    if(calls.length===3) return {structuredContent:{threadId:'foreign-c',projectId:'other'}};
    return result;
  };
  const result=await launch(api,cfg);
  assert.equal(result.step,'create C');
  assert.ok(result.error);
  assert.equal(result.team.C,undefined);
  assert.deepEqual(calls.map(c=>c.name),Array(3).fill('create_thread'));
});
test('partial failure keeps IDs, resumes only missing roles',async()=>{
  const first=mock(3);
  const result=await launch(first.api,cfg);
  assert.equal(result.step,'create C');
  assert.equal(first.calls.length,3);
  const prior=(n)=>({title:first.calls[n].title,model:first.calls[n].model,hostId:'local',projectId:cfg.projectId,id:'old-'+n});
  const second=mock();
  const next=await launch(second.api,{...cfg,resume:{B:prior(0),A:prior(1)}});
  assert.equal(next.step,'paired');
  assert.equal(second.calls.filter(c=>c.name==='create_thread').length,1);
  assert.match(second.calls[0].prompt,/threads\/old-0/);
});
test('open failure does not recreate C or discard pairing',async()=>{
  const {api,calls}=mock(4);
  const result=await launch(api,cfg);
  assert.equal(result.opened,'check C');
  assert.equal(result.step,'paired');
  assert.equal(calls.length,6);
  assert.ok(calls[5].prompt.endsWith(cfg.brief));
});
test('failed A pairing withholds the project brief from B',async()=>{
  const {api,calls}=mock(5);
  const result=await launch(api,cfg);
  assert.equal(result.step,'link A');
  assert.ok(result.error);
  assert.ok(calls.every(c=>!c.prompt?.includes(cfg.brief)));
});
test('reject cross-project resume and orphaned C',async()=>{
  const {api,calls}=mock();
  const result=await launch(api,{...cfg,resume:{B:{projectId:'different',id:'x'}}});
  assert.match(result.error,/Mismatched/);
  await assert.rejects(launch(api,{...cfg,resume:{C:{id:'y'}}}));
  assert.equal(calls.length,0);
});
test('a verified complete team resumes without any new tabs, messages or threads',async()=>{
  const first=mock();
  const done=await launch(first.api,cfg);
  const resume={opened:true,linked:done.linked};
  for(const [i,role] of ['B','A','C'].entries()){
    resume[role]={id:done.team[role],title:first.calls[i].title,model:first.calls[i].model,
      projectId:cfg.projectId,hostId:'local'};
  }
  const again=mock();
  const result=await launch(again.api,{...cfg,resume});
  assert.equal(result.step,'paired');
  assert.equal(again.calls.length,0);
  const switched=await launch(again.api,{...cfg,resume,provider:'gemini'});
  assert.match(switched.error,/Mismatched/);
  assert.equal(again.calls.length,0);
  const migration=mock();
  const updated=await launch(migration.api,{...cfg,resume:{...resume,updateRoles:['A','B']}});
  assert.equal(updated.step,'paired');
  assert.deepEqual(migration.calls.map(c=>c.threadId),[done.team.A,done.team.B]);
  assert.ok(migration.calls.every(c=>!c.prompt.includes(cfg.brief)));
  assert.equal(migration.calls[1].model,'gpt-6.3-astra');
  // Updates must carry the complete current review rules even if creation was on an older version.
  for(const [index,creation] of [[0,first.calls[1]],[1,first.calls[0]]]){
    const policy=creation.prompt.slice(creation.prompt.indexOf('长期对话只收文字'));
    assert.ok(policy.includes('fork_turns="none"'));
    assert.ok(migration.calls[index].prompt.includes(policy));
    assert.ok(!first.calls[2].prompt.includes(policy));
  }
});
