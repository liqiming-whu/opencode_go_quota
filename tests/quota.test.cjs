const test = require('node:test');
const assert = require('node:assert/strict');
const {CONFIG_PATH, PLUGIN_DIR} = require('../dist/shared/config.js');
const qPath = require.resolve('../dist/shared/quota.js');
function freshQuota() { delete require.cache[qPath]; return require(qPath); }
const fixture = {usage: {
  rolling: {status:'ok', percent:30, resetsAt:'2026-11-21T15:00:00.000Z'},
  weekly: {status:'rate-limited', percent:100, resetsAt:'2026-11-23T00:00:00.000Z'},
  monthly: {status:'ok', percent:50, resetsAt:'2026-12-01T00:00:00.000Z'}
}};
function setup() {
  const files = new Map([[CONFIG_PATH, JSON.stringify({apiKey:'fixture-only',enabled:true,remindEveryNTurns:1,minCheckIntervalMinutes:5})]]);
  const env = {calls:0,status:200,body:structuredClone(fixture),files};
  global.Tools = {Files:{exists: async p=>({exists:files.has(p)}), read: async p=>files.get(p), mkdir:async()=>{}, write:async(p,c)=>files.set(p,c), move:async(a,b)=>{files.set(b,files.get(a));files.delete(a);}}, Net:{http:async r=>{
    assert.equal(r.url,'https://opencode.ai/inference/go/v1/usage'); assert.equal(r.method,'GET'); assert.equal(r.headers.Authorization,'Bearer fixture-only');
    env.calls++; return {statusCode:env.status,content:JSON.stringify(env.body)};
  }}}; return env;
}
test('official fixture, consumed percent, unmodified resets and cold cache with limited window', async()=>{
  const env=setup(); const live=await freshQuota().getQuotaSnapshot(true); assert.equal(live.success,true); assert.equal(live.windows.rolling.percentRemaining,70); assert.equal(live.windows.weekly.status,'rate-limited'); assert.equal(live.windows.rolling.resetTimeIso,fixture.usage.rolling.resetsAt);
  const cold=await freshQuota().getQuotaSnapshot(false); assert.equal(cold.fromCache,true); assert.deepEqual(cold.windows,live.windows); assert.equal(env.calls,1);
  env.body.usage.rolling={status:'ok',percent:0,resetsAt:new Date(Date.now()+5*3600e3).toISOString()}; const empty=await freshQuota().getQuotaSnapshot(true); assert.equal(empty.windows.rolling.resetTimeIso,env.body.usage.rolling.resetsAt);
});
test('reject malformed responses and HTTP errors without destroying the last valid cache',async()=>{
  const env=setup(), q=freshQuota(), path=PLUGIN_DIR+'/quota-cache.json'; await q.getQuotaSnapshot(true); const previous=env.files.get(path);
  for(const bad of [{percent:null},{percent:'30'},{percent:30.5},{percent:-1},{percent:101},{status:'other'},{resetsAt:'invalid'}]){ env.body.usage.rolling={...fixture.usage.rolling,...bad}; assert.equal((await q.getQuotaSnapshot(true)).success,false); }
  delete env.body.usage.monthly; assert.equal((await q.getQuotaSnapshot(true)).success,false); env.status=401; assert.equal((await q.getQuotaSnapshot(true)).statusCode,401); assert.equal(env.files.get(path),previous);
});
test('prompt hook and route registration',async()=>{
  const env=setup(), modules=[], routes=[], hooks=[];
  global.ToolPkg={registerToolboxUiModule:m=>modules.push(m),registerUiRoute:r=>routes.push(r),
    registerNavigationEntry:()=>assert.fail('toolbox modules supply navigation; no sidebar or duplicate entries'),
    registerSystemPromptComposeHook:h=>hooks.push(h)};
  freshQuota(); const main=require('../dist/main.js'); assert.equal(main.registerToolPkg(),true);
  assert.equal(modules.length,1); assert.equal(modules[0].id,'opencode_go_quota');
  assert.equal(modules[0].screen,require('../dist/ui/opencode_go_quota/index.ui.js').default);
  assert.equal(modules[0].title.zh,'OpenCode Go 额度与设置');
  assert.equal(routes.length,1); assert.equal(routes[0].route,require('../dist/ui/quota-window.js').WINDOW_ROUTE);
  assert.notEqual(routes[0].screen,modules[0].screen); assert.equal(hooks.length,1);
  const evt={eventName:'after_compose_system_prompt',eventPayload:{systemPrompt:'base'}}; const res=await main.onSystemPromptCompose(evt); assert.match(res.systemPrompt,/本周: 已用 100%.*已用尽/); assert.ok(!res.systemPrompt.includes('fixture-only')); assert.equal(env.calls,1);
});
function hostUI(answer, initial = {}) {
  const modifier = ops => ({...ops,
    fillMaxSize:()=>modifier(ops), onSizeChanged:cb=>modifier({...ops,resizeHandler:cb}),
    combinedClickable:handlers=>modifier({...ops,...handlers}), offset:(x,y)=>modifier({...ops,x,y})});
  const states=new Map(Object.entries(initial)), calls=[]; const ctx={Modifier:modifier({}),UI:new Proxy({},{get:(_,type)=>(props,children=[])=>({type,props,children})}),useState:(k,v)=>[states.has(k)?states.get(k):v,x=>states.set(k,x)], callTool:async(name,params)=>{calls.push([name,params]);return answer(name,params);}}; return {ctx,calls,states};
}
function nodes(n){return [n,...n.children.flatMap(nodes)];}
function sectionRow(tree,label){return nodes(tree).find(n=>n.type==='Row' && n.children.some(c=>c.props.text===label) && typeof n.props.onClick==='function');}
test('shared settings screen, float load, refresh failure keeps last data; close without exposing settings',async()=>{
  setup();const snap=await freshQuota().getQuotaSnapshot(true);const side=require('../dist/ui/opencode_go_quota/index.ui.js').default, float=require('../dist/ui/quota-float.ui.js').default;const s=hostUI(n=>n.endsWith('get_config')?{success:true,configured:true}:snap); let tree=side(s.ctx); assert.equal(s.calls.length,0);await tree.props.onLoad();tree=side(s.ctx);assert.equal(nodes(tree).filter(n=>n.type==='TextField').length,0); assert.equal(nodes(tree).filter(n=>n.type==='LinearProgressIndicator').length,3); await sectionRow(tree,'提醒设置').props.onClick(); assert.ok(nodes(side(s.ctx)).some(n=>n.type==='TextField'));
  let fail=false,closed=false;
  global.ToolPkg={ui:{floatingWindows:{close:async id=>{assert.equal(id,'quota_float');closed=true;}}}};
  const f=hostUI(()=>fail?{success:false,error:'offline'}:snap);
  tree=float(f.ctx); assert.equal(f.calls.length,0); await tree.props.onLoad(); assert.equal(f.calls[0][1].force_refresh,false);
  tree=float(f.ctx); assert.deepEqual([...new Set(nodes(tree).map(n=>n.type))],['Box','Text']);
  for (const node of nodes(tree)) for (const prop of ['background','backgroundColor','containerColor']) assert.equal(node.props[prop],undefined);
  assert.match(tree.children.at(-1).props.text,/5h 30%.*周 100%!.*月 50%/);
  fail=true; await tree.props.modifier.onClick(); assert.equal(f.calls[1][1].force_refresh,true);
  tree=float(f.ctx); assert.match(tree.children.at(-1).props.text,/周 100%!.*旧/);
  f.states.set('rollingOnly',true); tree=float(f.ctx); assert.equal(tree.children.at(-1).props.text,'5h 30% ·旧');
  await tree.props.modifier.onLongClick(); assert.equal(closed,true);
  const cold=hostUI(()=>({success:false,error:'offline'}), {rollingOnly:true}); await float(cold.ctx).props.onLoad();
  assert.equal(float(cold.ctx).children.at(-1).props.text,'点我重试');
});
test('unsupported host, denied permission, duplicate open and hidden-window reuse',async()=>{
  const {openQuotaWindow,WINDOW_ROUTE}=require('../dist/ui/quota-window.js');global.ToolPkg={};await assert.rejects(openQuotaWindow(),/不支持/); let permitted=false,requests=0,items=[],opened=0,shown=0;const api={capabilities:async()=>({supported:true,permissionGranted:permitted,scope:'system'}),requestPermission:async()=>{requests++;},list:async()=>items,open:async r=>{opened++;assert.equal(r.route,WINDOW_ROUTE);assert.equal(r.options.draggable,true);items=[{id:r.id,visible:true,options:r.options}];},show:async()=>{shown++;}};global.ToolPkg={ui:{floatingWindows:api}};assert.match(await openQuotaWindow(),/请允许/);assert.equal(requests,1);assert.equal(opened,0);permitted=true;await Promise.all([openQuotaWindow(),openQuotaWindow()]);await openQuotaWindow();assert.equal(opened,1);items[0].visible=false;await openQuotaWindow();assert.equal(shown,1);
});


test('5h preference survives reload without touching Key, reminder settings, or the network', async()=>{
  const env=setup(),original=env.files.get(CONFIG_PATH);
  const tools=require('../dist/packages/opencode_go_quota.js'); let reply;
  global.complete=r=>{reply=r;};
  await tools.get_config({}); assert.equal(reply.settings.floating_rolling_only,false);
  await tools.set_float_mode({rolling_only:true}); assert.equal(reply.success,true);
  assert.deepEqual(JSON.parse(env.files.get(PLUGIN_DIR+'/float-view.json')),{rollingOnly:true});
  await tools.get_config({}); assert.equal(reply.settings.floating_rolling_only,true);
  await tools.set_float_mode({rolling_only:'bogus'}); assert.equal(reply.success,false);
  await tools.set_float_mode({rolling_only:'false'}); assert.equal(reply.floating_rolling_only,false);
  assert.equal(env.files.get(CONFIG_PATH),original); assert.equal(env.calls,0);
});

test('live all -> 5h -> all: pixels change, old JS state is NOT patched, but rendered digits remain complete',async()=>{
  const {syncOpenFloat,openQuotaWindow}=require('../dist/ui/quota-window.js');
  const float=require('../dist/ui/quota-float.ui.js').default;
  const env=setup(); env.body.usage.rolling.percent=68; const snap=await freshQuota().getQuotaSnapshot(true);
  let session, item, opens=0, changes=0, density=2.75;
  const measure=()=>{
    const cb=float(session.ctx).props.modifier.resizeHandler;
    if(cb) cb({width:Math.round(item.options.width*density),height:Math.round(item.options.height*density)});
  };
  const label=()=>float(session.ctx).children.at(-1).props.text;
  global.ToolPkg={ui:{floatingWindows:{list:async()=>item?[item]:[], capabilities:async()=>({supported:true,permissionGranted:true}),
    update:async(id,size)=>{assert.equal(id,item.id);Object.assign(item.options,size);changes++;measure();},
    open:async r=>{opens++;item={id:r.id,visible:true,options:{...r.options,x:20,y:24}};
      session=hostUI(()=>snap,r.state); await float(session.ctx).props.onLoad();measure();}}}};
  await syncOpenFloat(true);assert.equal(opens,0);
  await openQuotaWindow(false); assert.match(label(),/5h 68%.*周 100%!.*月 50%/);
  await syncOpenFloat(true); assert.equal(item.options.width,88);assert.equal(label(),'5h 68%');
  await syncOpenFloat(false); assert.equal(item.options.width,216);assert.match(label(),/5h 68%.*周 100%!.*月 50%/);
  for(density of [1,1.5,3.5]){await syncOpenFloat(true);assert.equal(label(),'5h 68%');await syncOpenFloat(false);assert.match(label(),/月 50%/);}
  await openQuotaWindow(true);assert.equal(label(),'5h 68%');assert.equal(opens,1);assert.ok(changes>0);
  assert.deepEqual([item.options.x,item.options.y],[20,24]);assert.equal(session.calls.length,1);
});
test('shared screen permission copy and mode toggle stay independent of the 3-window panel', async()=>{
  const side=require('../dist/ui/opencode_go_quota/index.ui.js').default;
  global.ToolPkg={ui:{floatingWindows:{list:async()=>[]}}};
  const s=hostUI((name,params)=>name.endsWith('get_config') ? {success:true,configured:false,settings:{floating_rolling_only:true}} : {success:true,floating_rolling_only:params.rolling_only});
  await side(s.ctx).props.onLoad();let tree=side(s.ctx);assert.ok(nodes(tree).some(n=>n.props.text?.includes('需要有查询用量权限')));
  let toggle=nodes(tree).find(n=>n.type==='Switch');assert.equal(toggle.props.checked,true); await toggle.props.onCheckedChange(false);
  tree=side(s.ctx); toggle=nodes(tree).find(n=>n.type==='Switch'); assert.equal(toggle.props.checked,false);
  assert.equal(nodes(tree).filter(n=>n.type==='LinearProgressIndicator').length,3);
  assert.equal(s.calls.at(-1)[0],'opencode_go_quota_tools:set_float_mode');
});


test('shared module saves reminder changes and a new entry session reads them', async()=>{
  setup(); const tools=require('../dist/packages/opencode_go_quota.js');
  let registered; global.ToolPkg={registerToolboxUiModule:m=>{registered=m;},registerUiRoute(){},registerSystemPromptComposeHook(){}};
  require('../dist/main.js').registerToolPkg(); const screen=registered.screen;
  const answer=async(name,params)=>{let reply;global.complete=v=>{reply=v;};await tools[name.split(':').pop()](params);return reply;};
  const toolbox=hostUI(answer);await screen(toolbox.ctx).props.onLoad();let tree=screen(toolbox.ctx);
  assert.ok(nodes(tree).some(n=>n.props.text==='刷新额度'));assert.ok(nodes(tree).some(n=>n.props.text==='打开悬浮窗'));
  await sectionRow(tree,'提醒设置').props.onClick();tree=screen(toolbox.ctx);
  nodes(tree).find(n=>n.props.label==='已用额度提醒阈值（%）').props.onValueChange('86');
  await nodes(screen(toolbox.ctx)).find(n=>n.props.text==='保存注入与提醒规则').props.onClick();
  assert.ok(toolbox.calls.some(([name,p])=>name.endsWith(':save_settings')&&p.usage_threshold_percent===86));
  const details=hostUI(answer);await screen(details.ctx).props.onLoad();tree=screen(details.ctx);
  await sectionRow(tree,'提醒设置').props.onClick(); tree=screen(details.ctx);
  assert.equal(nodes(tree).find(n=>n.props.label==='已用额度提醒阈值（%）').props.value,'86');
  await sectionRow(tree,'API Key · 已配置').props.onClick();tree=screen(details.ctx);
  assert.ok(nodes(tree).some(n=>n.type==='TextField'&&n.props.isPassword));
  assert.ok(nodes(tree).some(n=>n.props.text?.includes('需要有查询用量权限')));
});
