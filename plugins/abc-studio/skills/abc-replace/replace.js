// Codex Desktop recipe. Pass verified list_threads rows, never IDs parsed from a title.
async function replaceABC(api, config) {
  const {current, team, role, batch, provider, phase, notify = []} = config;
  const roles = ['A','B','C'];
  const valid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(value);
  const site = new Map([['chatgpt','ChatGPT'],['gemini','Gemini'],['gemini-enterprise','Gemini 企业版']]).get(provider);
  if (!roles.includes(role) || !valid(batch) || !site || !['plan','notify','check','finish'].includes(phase))
    throw Error('Invalid replacement request');
  const titles = {A:'A 主程',B:'B 视觉中台',C:'C 生图 · '+site};
  const title = key => titles[key] + (batch === 'main' ? '' : ' · '+batch);
  const rows = [current,...roles.map(key=>team[key])];
  if (!valid(current.projectId) || !current.cwd || rows.some(row=>!row || !valid(row.id) ||
      row.hostId !== 'local' || row.projectId !== current.projectId || row.cwd !== current.cwd) ||
      new Set(rows.map(row=>row.id)).size !== 4) throw Error('Project or thread mismatch');
  const old = team[role];
  if (role === 'B' && current.model !== 'gpt-6.3-astra')
    throw Error('Select gpt-6.3-astra in the current thread before replacing B');
  const retired = '已交接 · '+title(role)+' · '+old.id.slice(-8);
  for (const key of roles) {
    const name = team[key].title;
    if (name !== title(key) && name !== 'ABC · '+batch+' · '+titles[key] &&
        !(key === role && name === retired && current.title === title(role)))
      throw Error('Role, batch or provider mismatch');
  }
  const peers = roles.filter(key=>key !== role);
  const next = Object.fromEntries(roles.map(key=>[key,key === role ? current.id : team[key].id]));
  const token = ['ABC-REPLACE',current.projectId,batch,role,old.id,current.id].join('/');
  const ack = key => key+' 接受换人，现在你是新的 '+role+'。 '+token;
  const state = {token, next, title:title(role), retired, sent:[], confirmed:[], step:'plan'};
  if (phase === 'plan') return state;
  if (config.initialized !== token) throw Error('Initialize this role and reconcile pending work first');
  const call = async (name,args) => {
    const result = await api['mcp__codex_app__'+name](args);
    if (!result || result.isError) throw Error('Unconfirmed '+name);
    if (name === 'set_thread_title') return;
    return result.structuredContent ?? JSON.parse(result.content[0].text);
  };
  if (!Array.isArray(notify) || new Set(notify).size !== notify.length ||
      notify.some(key=>!peers.includes(key))) throw Error('Invalid peers');
  try {
    if (phase === 'notify') {
      for (const key of notify) {
        state.step = 'notify '+key;
        const prompt = '我是接替原 '+role+' 的新 '+role+'，已完成初始化。请确认换人。\n'+token+'\n配对变更，非业务派单。请核实平台来源为新线程、同项目同批次、原配对与新线程中用户本人明确替换'+role+'的请求。'+
          '仅核实后将原 '+role+' 的 ID 更新为 '+current.id+'，完整配对 '+JSON.stringify(next)+'，渠道 '+provider+'。'+
          '旧 ID 停用，保留任务号、队列和审批状态，不重复执行。若替换 B，C 的唯一派单来源与修改入口同步改为新 B。'+
          '不确定时说明原因，不确认。确认后可结束本轮。下一次协作前核实新线程已完成双方交接，不提前派新任务。在本线程最终文字中另列未完任务、状态和路径，不附媒体。第一行必须完整写出以下内容：\n'+ack(key);
        const receipt = await call('send_message_to_thread',{hostId:'local',threadId:next[key],prompt,
          ...(key === 'B'?{model:'gpt-6.3-astra'}:{})});
        if (receipt.threadId !== next[key]) throw Error('Wrong recipient');
        state.sent.push(key);
      }
    } else {
      for (const key of peers) {
        state.step = 'check '+key;
        const page = await call('read_thread',{hostId:'local',threadId:next[key],includeOutputs:false,
          turnLimit:4,itemLimit:40,maxOutputCharsPerItem:3000});
        if (page.thread?.id !== next[key] || page.thread.hostId !== 'local' ||
            page.thread.cwd !== current.cwd) throw Error('Wrong peer');
        if (page.turns.some(turn=>turn.status==='completed' && turn.items.some(item=>
          item.type==='agentMessage' && item.phase==='final_answer' &&
          item.text.split(/\r?\n/).some(line=>line.trim()===ack(key))))) state.confirmed.push(key);
      }
      if (phase === 'finish' && state.confirmed.length === 2) {
        for (const [row,name] of [[current,title(role)],[old,retired]]) {
          if (row.title === name) continue;
          state.step = 'rename '+row.id;
          await call('set_thread_title',{source:'codex',threadId:row.id,title:name});
        }
        state.step = 'verify titles';
        return state;
      }
    }
    state.step = state.confirmed.length === 2 ? 'confirmed' : 'pending';
  } catch (error) { state.error = String(error.message); }
  return state;
}
