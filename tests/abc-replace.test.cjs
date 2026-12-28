'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = path.join(__dirname,'../plugins/abc-studio/skills/abc-replace/replace.js');
const replace = vm.runInNewContext(fs.readFileSync(script,'utf8')+'\nreplaceABC');
const row = (id,title)=>({id,title,projectId:'game',hostId:'local',cwd:'D:/game'});
function setup(role) {
  const team = {A:row('a','A 主程'),B:row('b','ABC · main · B 视觉中台'),
    C:row('c','C 生图 · Gemini 企业版')};
  const current = row('new','New thread');
  if (role==='B') current.model='gpt-6.3-astra';
  const config = {role,current,team,provider:'gemini-enterprise',batch:'main'};
  const sent=[], renamed=[], messages={};
  const api = {
    mcp__codex_app__send_message_to_thread:async args=>{
      sent.push(args);
      return {structuredContent:{threadId:args.threadId}};
    },
    mcp__codex_app__read_thread:async args=>{
      assert.equal(args.includeOutputs,false);
      const key=args.threadId.toUpperCase();
      return {structuredContent:{thread:team[key],turns:[{status:'completed',items:messages[key]||[]}]}};
    },
    mcp__codex_app__set_thread_title:async args=>{
      renamed.push(args);
      return {content:[]};
    }
  };
  const run = async (phase,notify=[])=>{
    const result=await replace(api,{...config,phase,notify});
    if (phase==='plan') config.initialized=result.token;
    return result;
  };
  return {config,api,run,sent,renamed,messages};
}
for (const role of ['A','B','C']) {
  test('replace '+role+' only after both peers confirm the exact transition',async()=>{
    const {run,sent,messages,renamed,config}=setup(role);
    const peers=Object.keys(config.team).filter(key=>key!==role);
    await assert.rejects(run('notify',peers),/Initialize/);
    const plan=await run('plan');
    assert.equal(plan.next[role],'new');
    assert.equal(sent.length,0);
    const delivery=await run('notify',peers);
    assert.equal(delivery.step,'pending');
    assert.deepEqual(sent.map(s=>s.threadId),peers.map(k=>config.team[k].id));
    for(const [i,key] of peers.entries()) {
      const confirmation=sent[i].prompt.split('\n').at(-1);
      assert.ok(confirmation.includes(key+' 接受换人'));
      assert.ok(confirmation.endsWith(plan.token));
      assert.equal(plan.next[key],config.team[key].id);
      messages[key]=[{type:'agentMessage',phase:'final_answer',text:confirmation}];
    }
    const second=messages[peers[1]][0];
    second.type='userMessage';
    assert.equal((await run('finish')).step,'pending');
    second.type='agentMessage';
    second.text='old-'+second.text;
    assert.equal((await run('finish')).step,'pending');
    assert.equal(renamed.length,0);
    second.text=sent[1].prompt.split('\n').at(-1)+'\n未完任务 7';
    assert.equal((await run('finish')).step,'verify titles');
    assert.deepEqual(renamed.map(r=>r.threadId),['new',config.team[role].id]);
    config.current.title=renamed[0].title;
    config.team[role].title=renamed[1].title;
    await run('finish');
    assert.equal(renamed.length,2);
    assert.equal(sent.length,2);
  });
}
test('no writes on bad project, channel, batch, reused ID or duplicate destination',async()=>{
  for(const change of [c=>c.team.A.projectId='other',c=>c.current.cwd='D:/other',
    c=>c.provider='gemini',c=>c.batch='other',c=>c.current.id='a',c=>c.team.B.hostId='remote',
    c=>c.current.model='other']){
    const {config,run,sent}=setup('B');
    change(config);
    await assert.rejects(run('notify',['C','A']));
    assert.equal(sent.length,0);
  }
  const {run,sent}=setup('B');
  await run('plan');
  await assert.rejects(run('notify',['A','C','A']));
  assert.equal(sent.length,0);
});
test('uncertain delivery preserves progress without retrying',async()=>{
  const {api,run,sent}=setup('B');
  await run('plan');
  const send=api.mcp__codex_app__send_message_to_thread;
  api.mcp__codex_app__send_message_to_thread=async args=>{
    if (args.threadId==='a') throw Error('timeout');
    return send(args);
  };
  const partial=await run('notify',['C','A']);
  assert.equal(partial.step,'notify A');
  assert.equal(partial.error,'timeout');
  assert.deepEqual([...partial.sent],['C']);
  await run('check');
  assert.equal(sent.length,1);
});
