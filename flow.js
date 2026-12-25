(() => {
"use strict";
const get = id => document.getElementById(id);
let cloudSyncBusy = false;
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const icons = {
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  map:'<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2Z M9 3v15m6-12v15"/>',
  book:'<path d="M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1z M12 6v14"/>',
  game:'<path d="M8 7h8q3 0 4 4l1.2 5.2c.6 3-2.4 4.6-4.4 2.3L15 16H9l-1.8 2.5c-2 2.3-5 .7-4.4-2.3L4 11q1-4 4-4Z M6.5 11.5h5m-2.5-2.4v4.9"/><circle cx="16.3" cy="11" r=".8"/><circle cx="18" cy="13.2" r=".7"/>',
  clipboard:'<path d="M8 5H5v16h14V5h-3"/><rect x="8" y="3" width="8" height="4" rx="1"/><path d="M8 12h8m-8 4h6"/>',
  tool:'<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M8 8V5h8v3M3 13h18m-11 0v2h4v-2"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  bug:'<rect x="7" y="7" width="10" height="13" rx="5"/><path d="m8 3 2 4m6-4-2 4m-7 4-4-2m4 6H3m4 2-3 3m13-9 4-2m-4 6h4m-4 2 3 3m-8-9v7"/>',
  gauge:'<path d="M3 18a9 9 0 1 1 18 0zM12 14l4-5"/><circle cx="12" cy="15" r="1.4"/>',
  flag:'<path d="M5 21V3m0 1q4-3 8 0t7 0v10q-4 3-8 0t-7 0"/>',
  code:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-14-2 18"/>',
  check:'<path d="m4 12 5 5L20 6"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  folder:'<path d="M3 7V5h7l2 3h9v12H3V7Z"/>',
  play:'<path d="m7 4 12 8-12 8z" fill="currentColor" stroke="none"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  chart:'<path d="M4 20V4m0 16h17M8 16v-4m5 4V6m5 10V9"/>',
  pen:'<path d="m4 15 11-11 5 5L9 20l-6 1zM12 7l5 5"/>',
  cube:'<path d="m12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5m-9 5v10"/>',
  review:'<path d="M9 5H4v15h16v-5M10 12l3 3 8-10"/>'
};
function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.book}</svg>`;
}
document.querySelectorAll("[data-icon]").forEach(el => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
const phases = [
  {name:"测试基础与设计",start:1,end:7,icon:"layers",color:"teal",out:"风险表、验收条件与核心用例包"},
  {name:"缺陷闭环与界面输入",start:8,end:11,icon:"bug",color:"purple",out:"可复现工单、分诊探索、关联回归与界面输入巡检"},
  {name:"专项测试与 Python 自动化",start:12,end:16,icon:"game",color:"orange",out:"经济弱网、性能中断、多语言日志、专项报告与 pytest/接口自动化"},
  {name:"发布准入与 Unity 关卡实战",start:17,end:19,icon:"code",color:"blue",out:"看板分母、热更止损、Unity 关卡接包、战斗 WAD 与项目讲述"},
  {name:"AI 时代测试进阶与独立验收",start:20,end:30,icon:"flag",color:"rose",out:"AI 提效防幻觉、脚本红线、AI NPC 评测、防越狱、Bot 回归与候选 C 验收"}
];
const stages = [
  {id:"brief",name:"工作简报",icon:"clipboard",verb:"接收任务"},
  {id:"method",name:"方法与示范",icon:"book",verb:"学习方法"},
  {id:"practice",name:"独立实操",icon:"game",verb:"执行测试"},
  {id:"review",name:"反馈与复盘",icon:"review",verb:"检查交付"}
];
const views = {home:"学习工作台",route:"课程路线",handbook:"理论与面试库",archive:"学习档案",tools:"工具箱",lab:"测试训练场",triage:"缺陷分诊练兵",asserts:"自动化断言台",python:"Python 自动化",desk:"工单台",kit:"交付模板",device:"Unity 实战",exam:"独立验收",coach:"测试表达练习",skills:"岗位能力地图"};
const toolViews = new Set(["lab","triage","asserts","python","desk","kit","device","exam","coach","skills"]);
const rawCompleted = read("completed",[]);
const completed = new Set((Array.isArray(rawCompleted)?rawCompleted:[]).filter(n => Number.isInteger(n) && n>=1 && n<=30));
const phaseFor = n => phases.find(x=>n>=x.start && n<=x.end);
const lessonData = n => WORKSHOPS[n-1];
const notesKey = n => "studio-day-"+n;
const savedDay = n => read(notesKey(n),{});
(function syncDay1FromHtml(){
  if(location.protocol!=="http:"||!/(?:^|[?&])sync_day1=1(?:&|$)/.test(location.search)||read("day1-html-sync-v1",false)||completed.size>0)return;
  if(Number(read("lastDay",1))>1||read("day1-trace-v1",[]).length||read("day1-review-v1",null))return;
  const s1=savedDay(1);
  const empty=!s1?.certified&&!s1?.checked&&!(s1?.answers||[]).some(v=>v!==undefined&&v!=="")&&!s1?.evidence?.trim()&&!s1?.reflection?.trim()&&!s1?.followup?.trim()&&!s1?.extension?.trim()&&!(s1?.rows||[]).some(r=>String(r?.[0]||"").trim()||String(r?.[1]||"").trim());
  if(!empty)return;
  save("day1-trace-v1",[
    {mode:"运行中",hp:3,coins:0,balance:0,distance:0},
    {mode:"运行中",hp:3,coins:1,balance:1,distance:0},
    {mode:"结算",hp:0,coins:1,balance:1,distance:0},
    {mode:"运行中",hp:3,coins:0,balance:1,distance:0}
  ]);
  save("day1-review-v1",{submitted:true,values:{openBalance:"0",openCoins:"0",openHp:"3",pickupBalance:"1",pickupCoins:"1",settleHp:"0",settleMode:"结算",restartBalance:"1",restartCoins:"0",restartHp:"3",restartDistance:"0"}});
  save(notesKey(1),{
    stage:"review",checked:true,tries:1,answers:["16","0",0],
    rows:[
      ["点击开始按钮，玩家无法操作，状态未进入运行中","最高优先级，玩家无法开始体验游戏流程"],
      ["点击暂停按钮，无法进入暂停页面，游戏持续进行","第二优先级，玩家无法操控游戏节奏，导致游戏体验感下降"],
      ["重开之后，无法结算单局成果，游戏流程无法闭环，没办法开始下一次循环","第二优先级，玩家无法体验到完整游戏流程"],
      ["重开之后，第二次开始游戏后玩家余额未变动","第三优先级，玩家无法获得正反馈但不影响游戏流程"],
      ["点击商店按钮，玩家无法进入商店","第三优先级，玩家无法获得增强道具，无法获得正反馈"]
    ],
    evidence:"已从本地 HTML 版同步第 1 天稳定版基线记录：开局→拾币→三次撞击结算→重开 11 项读数与规格相符，完成开局/暂停/结算/账户留存/商店 5 项风险排序。",
    quality:true,
    reflection:"已完成第 1 天稳定版基线实测与 5 项核心流程风险排序，理解了操作动作、可观测结果与影响优先级之间的对应关系。",
    followup:"后续测试重开或跨局留存时，先设置非零起始余额（如 10 币），以区分正常清零与误清空余额。",
    certified:true,finished:"2026-12-08T18:38:00.000Z"
  });
  completed.add(1);save("completed",[...completed]);save("lastDay",2);save("day1-html-sync-v1",true);
})();
const sheetRows = n => lessonData(n).sheet[3].split("|");
const screenLink = (n,stage) => "#day-"+n+(stage?"/"+stage:"");
const phaseNumber = p => "一二三四五"[phases.indexOf(p)];
let currentView = "", stage = "brief";
day = Number(read("lastDay",1));
if(!Number.isInteger(day)||day<1||day>30) day=1;
let session = savedDay(day);
function persist(k,v) {
  const ok = save(k,v);
  if(!ok)get("storeStatus").textContent="存储不可用，请导出";
  return ok;
}
function commit(reassess=true) {
  if(reassess && session.certified) {
    session.certified=false;
    completed.delete(day);persist("completed",[...completed]);
  }
  if(reassess) session.updatedAt=new Date().toISOString();
  persist(notesKey(day),session);
}
function patchSession(updater,reassess=true){
  const latest=savedDay(day);
  updater(latest);
  session=latest;
  commit(reassess);
}
window.addEventListener("storage",e=>{
  if(e.key===prefix+"completed"){
    completed.clear();
    const list=read("completed",[]);
    (Array.isArray(list)?list:[]).filter(n=>Number.isInteger(n)&&n>=1&&n<=30).forEach(n=>completed.add(n));
  }else if(e.key===prefix+notesKey(day)){
    session=savedDay(day);
    window.syncCurrentDayInputsFromStorage?.();
  }
});
window.appendDayEvidence=(targetDay,text)=>{
  const latest=savedDay(targetDay);
  latest.evidence=(latest.evidence?latest.evidence+"\n":"")+text;
  if(targetDay===day){
    session=latest;
    commit();
  }else{
    if(latest.certified){latest.certified=false;completed.delete(targetDay);persist("completed",[...completed]);}
    persist(notesKey(targetDay),latest);
  }
};
function dataScore(n,s) {
  const answers=s.answers || [], w=lessonData(n);
  return [...w.checks.map((q,i)=> numeric(answers[i])===Number(q[1])),answers[2]===0];
}
function numeric(value) {
  const raw=String(value??"").normalize("NFKC").trim();
  return /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)?Number(raw):NaN;
}
function scored(n,s) { return s.checked ? dataScore(n,s).filter(Boolean).length : 0; }
function sheetQuality(n,s) {
  const w=lessonData(n), rows=s.rows||[];
  const schema=window.QAWorksheets?.getSheetSchema?.(n);
  if(schema&&window.QAQuality?.validateStructuredWorksheet){
    const normalized=QAWorksheets.normalizeStructuredRows(n,rows);
    const guide=window.QAHandbook?.getWorksheetGuide?.(n);
    const extraForbidden=(guide?.samples||[]).flatMap(([,a,b])=>[a,b]).filter(Boolean);
    return QAQuality.validateStructuredWorksheet(n,schema,normalized,extraForbidden);
  }
  if(window.QAQuality)return QAQuality.validateWorksheet({day:n,title:w.sheet[0],colA:w.sheet[1],colB:w.sheet[2],rowLabels:sheetRows(n),rows});
  const labels=sheetRows(n);
  const rowFeedback=labels.map((label,index)=>{const ok=[0,1].every(j=>String(rows?.[index]?.[j]??"").trim());return {index,label,ok,issues:ok?[]:["请补全两列内容"]};});
  const passedCount=rowFeedback.filter(r=>r.ok).length;
  return {ok:passedCount===labels.length,passedCount,totalCount:labels.length,rowFeedback,summary:"已填写 "+passedCount+" / "+labels.length+" 行"};
}
function nextDay() {return !completed.has(day)?day:WORKSHOPS.findIndex((_,i)=>!completed.has(i+1))+1||30;}
function dayTimes(n) {
  const mins=Number(SHIFTS[n-1][2]);
  if(n>=8){
    if(n===30)return [10,20,75,20];
    const work=Math.min(90,Math.max(75,Math.round(mins*0.85)));
    return [10,35,work,15];
  }
  const work=Math.max(75,mins);
  return [10,45,work,20];
}
const duration=n=>dayTimes(n).reduce((a,b)=>a+b,0);
function stageLink(n,id,label,css="link") {return `<a class="${css}" href="${screenLink(n,id)}">${esc(label)}</a>`;}
function chip(name,color){return `<span class="icon-tile ${color}">${icon(name)}</span>`;}
function titleLine(title,desc){return `<div class="page-title"><h1>${esc(title)}</h1><p>${esc(desc)}</p></div>`;}
function sectionHead(title,more=""){return `<div class="block-head"><h2>${esc(title)}</h2>${more}</div>`;}
function rowPlan(n,compact) {
  return stages.map((x,i)=>`<a class="agenda-row" href="${screenLink(n,x.id)}"><span class="agenda-point">${icon(x.icon)}</span><span><strong>${x.name}</strong>${compact?"":`<small>${["明确版本、目标和交付物","读方法、看示范、完成案例检核","按工作单执行并留存证据","核对作品，写下本日所得"][i]}</small>`}</span><em>${dayTimes(n)[i]} 分钟</em></a>`).join("");
}
function home(){
  const n=nextDay(), w=lessonData(n), p=phaseFor(n), states=WORKSHOPS.map((_,i)=>savedDay(i+1));
  const exams=states.filter((s,i)=>s.checked&&scored(i+1,s)===3).length;
  const sheets=states.filter((s,i)=>i===29?read("qa-exam-v2",{})?.result?.pass:sheetQuality(i+1,s).ok).length;
  get("home").innerHTML=titleLine("学习工作台","在模拟项目组里，练习游戏测试实习生每天要做的工作。")+
  `<div class="feature"><div class="feature-copy"><div class="feature-meta"><span class="lesson-pill">当前课程</span><span>DAY ${pad(n)} / 30</span></div><h2>${esc(w.title)}</h2><p>${esc(GUIDED[n-1][0])}</p><div class="feature-facts"><span>${icon("clock")}约 ${duration(n)} 分钟</span><span>${icon("layers")}${p.name}</span></div><a class="hero-btn" href="${screenLink(n)}">${icon("play")}${states[n-1].stage?"继续":"开始"}第 ${n} 天训练</a></div><div class="island"><img src="runner-island.webp" alt="由山脚的溪流、木桥和山顶检查点组成的跑酷测试关卡"></div></div>
  <div class="metrics">
  ${metric("chart","teal","课程进度",completed.size,"/ 30 天",completed.size,30,"#route")}
  ${metric("target","purple","案例检核",exams,"/ 30 组",exams,30,"#archive")}
  ${metric("folder","orange","完整工作单",sheets,"/ 30 份",sheets,30,"#archive")}</div>
  <div class="dashboard-grid"><section class="surface">${sectionHead("课程路线",'<a class="text-link" href="#route">全部课程</a>')}
  <div class="phase-list">${phases.map(x=>`<a href="${screenLink(x.start)}" class="phase-row">${chip(x.icon,x.color)}<span><small>DAY ${pad(x.start)} – ${pad(x.end)}</small><strong>${x.name}</strong></span><em>${[...completed].filter(i=>phaseFor(i)===x).length} / ${x.end-x.start+1} 天</em></a>`).join("")}</div></section>
  <section class="surface">${sectionHead("本日工作单",`<span class="tiny-tag">DAY ${pad(n)}</span>`)}<div class="agenda">${rowPlan(n,true)}</div><div class="deliverable"><span>${icon("folder")} 今日交付</span><strong>${esc(w.deliverable)}</strong></div></section></div>`;
}
function metric(name,color,label,count,unit,value,max,href) {
  return `<a class="metric" href="${href}"><div>${chip(name,color)}<span>${label}</span></div><strong>${pad(count)}<small>${unit}</small></strong><progress aria-label="${label}" max="${max}" value="${value}"></progress></a>`;
}
function roadmap(){
  get("routeCount").textContent=completed.size+" / 30 天完成";
  get("roadmap").innerHTML=phases.map(p=>`<section class="surface path-group"><div class="phase-heading">${chip(p.icon,p.color)}<div><small>阶段${phaseNumber(p)} · DAY ${pad(p.start)}–${pad(p.end)}</small><h3>${p.name}</h3></div></div><p>${p.out}</p><div class="path-list">${WORKSHOPS.slice(p.start-1,p.end).map((w,i)=>{
    const n=p.start+i,s=savedDay(n),plan=window.QAHandbook?QAHandbook.getDayAssignments(n):null;
    const tags=[];
    if(plan?.triageIds?.length)tags.push("分诊");
    if(plan?.pythonLessonIds?.length)tags.push("Python");
    if(plan?.interviewDrillIds?.length)tags.push("面试题");
    if(plan?.aiAuditIds?.length||plan?.aiNpcIds?.length||plan?.aiSecIds?.length)tags.push("AI演练");
    if(plan?.sandboxTabs?.some(t=>t!=="runner"&&!t.startsWith("ai_")))tags.push("专项沙盒");
    const tagText=tags.length?` <small class="muted">[${tags.join("·")}]</small>`:"";
    return `<a href="${screenLink(n)}"><small>${pad(n)}</small><b>${esc(w.title)}${tagText}</b><em>${completed.has(n)?"已完成":s.stage||read("steps-v3-"+n,[]).some(x=>x.note)?"学习中":"待学习"}</em></a>`;
  }).join("")}</div></section>`).join("");
}
function badge(text,color="") {return `<span class="tiny-tag ${color}">${esc(text)}</span>`;}
function pane(title,body,extra=""){return `<section class="surface lesson-pane ${extra}"><h2>${title}</h2>${body}</section>`;}
function practiceButton(n) {
  const isUnity=n===18||n===19;
  const isAiDay=n>=20&&n<=29;
  const tabMap={13:"perf",14:"l10n",16:"network",20:"ai_prompt",21:"ai_prompt",22:"ai_prompt",23:"ai_prompt",24:"ai_prompt",25:"ai_npc",26:"ai_npc",27:"ai_npc",28:"ai_npc",29:"ai_prompt"};
  const tab=tabMap[n]||"runner";
  const extras=[];
  if(n===12)extras.push('<a class="secondary" href="#lab" data-lab-tab="network" data-build="b">弱网与订单幂等靶场</a>');
  if(n===14){extras.push('<a class="secondary" href="#lab" data-lab-tab="logcat">ADB / Logcat 排障</a>');extras.push('<a class="secondary" href="#python">Python 日志解析课</a>');}
  if(n===16){extras.push('<a class="secondary" href="#asserts">打开自动化断言台</a>');extras.push('<a class="secondary" href="#python">Python 自动化实训</a>');}
  if(n===18){extras.push('<a class="secondary" href="#lab" data-lab-tab="combat">进入战斗与数值靶场</a>');extras.push('<a class="secondary" href="#python">Python Airtest/Poco 课</a>');}
  const deskBtn=n>=3&&!isAiDay?`<a class="secondary" href="#desk" data-build="${SHIFTS[n-1][1]}">${n<=7?"打开工单台（记用例）":n<=11?"打开工单台（提缺陷/日报）":"打开工单台（用例/工单/日报）"}</a>`:"";
  const primaryLabel=n===30?"进入独立验收":isUnity?"查看 Unity 实战":n===12?"打开跑酷商店 B（先完 6 项采样）":isAiDay?"打开离线 AI 实战沙盒":tab==="runner"?"打开当天测试包":"进入对应专项靶场";
  return `<div class="buttons"><a class="primary" href="${n===30?"#exam":isUnity?"#device":"#lab"}" ${!isUnity&&n!==30?'data-build="'+SHIFTS[n-1][1]+'" data-lab-tab="'+tab+'"':""}>${icon("game")}${primaryLabel}</a>${isUnity?`<a href="#lab" data-build="${SHIFTS[n-1][1]}" data-lab-tab="runner">网页替代测试包</a>`:""}${extras.join("")}${deskBtn}</div>`;
}
function paragraph(text){return `<p>${esc(text)}</p>`;}
function pipelineBar(n){
  const p=window.QAWorksheets?.getDayPipeline?.(n);
  if(!p)return "";
  const activeIdx=p.stages.findIndex(st=>st.id===p.stageId);
  const stepsHtml=p.stages.map((st,idx)=>{
    const cls=st.id===p.stageId?"is-primary":st.id===p.secondaryStageId?"is-secondary":idx<activeIdx?"is-done":"";
    return `<li class="pipeline-step ${cls}"><small>${esc(st.num)}</small><span>${esc(st.name)}</span></li>`;
  }).join("");
  const locText=p.secondary?`主环节「${p.primary.num} ${p.primary.name}」＋ 联动「${p.secondary.num} ${p.secondary.name}」`:`当前环节「${p.primary.num} ${p.primary.name}」`;
  return `<section class="surface lesson-pane pipeline-card" aria-label="真实游戏研发测试流程定位">
    <div class="desk-head"><h2>你在游戏测试全流程的哪一站？</h2><span class="tag">${esc(locText)}</span></div>
    <ol class="pipeline-steps">${stepsHtml}</ol>
    <div class="pipeline-meta">
      <div><strong>公司里这一步叫什么活：</strong><span>${esc(p.roleAction)}</span></div>
      <div><strong>正式工作用什么软件：</strong><span>${esc(p.studioTools)}</span></div>
      <div><strong>写完交给谁、用来拍什么板：</strong><span>交给 ${esc(p.audience)} — ${esc(p.decision)}</span></div>
    </div>
  </section>`;
}
function brief(n){
  const w=lessonData(n);
  const dt=window.QAHandbook?QAHandbook.getDayTheory(n):null;
  const overview=dt?.theme?pane("今天只学这一件事",`<div class="briefing"><span>主线定位 · DAY ${pad(n)}</span><p><strong>今日主题：</strong>${esc(dt.theme)}</p><p><strong>为什么排在今天：</strong>${esc(dt.whyNow)}</p><p><strong>今天要练透：</strong>${esc(dt.focusNote)}</p></div>`):"";
  return pipelineBar(n)+overview+pane("今天接到的任务",`<div class="briefing"><span>${icon("clipboard")} 项目组简报</span><p>${esc(SHIFTS[n-1][0])}</p></div><h3>你负责什么</h3>${paragraph(GUIDED[n-1][0])}<h3>交接时要有的材料</h3>${paragraph(w.deliverable+"。"+SHIFTS[n-1][4])}`)+
    (n===1?pane("第一天进组，谁和你配合？",'<dl class="roles"><dt>策划</dt><dd>定义玩法和验收规则。遇到没写明的行为，给出具体场景请策划确认。</dd><dt>测试实习生</dt><dd>从规则推出预期，选数据跑构建，记录实际。把复现路径和影响交给开发，把风险和未测范围交给组长。</dd><dt>开发与组长</dt><dd>开发定位与修改，测试拿修复包复测。组长依据证据协调优先级，项目负责人决定是否放行。</dd></dl>'):"")+
    pane(n>=8?"本日安排（建议预留 120–150 分钟 · 先动手实测再填表复盘）":"本日安排（建议预留 2.5–3 小时，含慢读消化与实操）",`<div class="agenda">${rowPlan(n,false)}</div><p class="muted">不用赶时间，先在「方法与示范」把大白话词典看懂，再动手做；随时可点左侧「课程路线」自由跳天。</p>`)+
    `<div class="stage-footer">${stageLink(n,"method","进入方法与示范","primary")}</div>`;
}
function foundationModule(n){
  const f=FOUNDATIONS[FOUNDATION_BY_DAY[n-1]];
  const material=paragraph(f.text)+`<dl class="foundation">${f.terms.map(([name,meaning])=>`<dt>${esc(name)}</dt><dd>${esc(meaning)}</dd>`).join("")}</dl><div class="example">${paragraph(f.worked)}</div>`;
  return `<details class="surface lesson-pane fold"><summary>延伸概念速查 · ${esc(f.title)}（选读）</summary>${material}</details>`;
}
function liveScores(n,s) {
  const cfg=LIVE_LABS[n];
  if(!cfg)return [];
  return cfg.names.map(k=>{
    const row=s.samples?.[k];
    return Boolean(row&&row.judgment===(row.actual===row.expected?"pass":"fail"));
  });
}
function labReadings(n){
  const cfg=LIVE_LABS[n];if(!cfg)return "";
  return pane("实测判读",`<p>${esc(cfg.help)} 系统会带回读数。逐项判断这次游戏行为是否符合规格。</p><div class="live-list">${cfg.names.map((k,i)=>{
    const r=session.samples?.[k];
    if(!r)return `<div class="live-row"><strong>${esc(k)}</strong><span class="muted">等待在测试包执行</span></div>`;
    return `<div class="live-row"><div><strong>${esc(k)}</strong><small>${esc(versions[r.version])} · ${esc(r.time)}</small></div><div><span>${esc(r.field)} · 规则期望 <b>${esc(r.expected)}</b>，实读 <b>${esc(r.actual)}</b></span><label class="field">我的判断<select data-judgment="${i}"><option value="">请选择</option><option value="pass" ${r.judgment==="pass"?"selected":""}>符合规格</option><option value="fail" ${r.judgment==="fail"?"selected":""}>不符合规格</option></select></label><p id="live-note-${i}" class="muted" role="status"></p></div></div>`;
  }).join("")}</div>`);
}
function mountReadings(n) {
  const cfg=LIVE_LABS[n];
  document.querySelectorAll("[data-judgment]").forEach(el=>{
    const i=Number(el.dataset.judgment),r=session.samples[cfg.names[i]];
    function explain(){const correct=liveScores(n,session)[i];
      get("live-note-"+i).textContent=!r.judgment?"":(correct?"判断正确。":"再比较一次。")+"这项的规则值为 "+r.expected+"，实读为 "+r.actual+"，两者"+(r.actual===r.expected?"相符。":"存在差异。请在证据里保留失败表现。");
    }
    el.onchange=()=>{patchSession(s=>{s.samples=s.samples||{};if(s.samples[cfg.names[i]])s.samples[cfg.names[i]].judgment=el.value;});r.judgment=el.value;explain();};explain();
  });
}
function labGuide(n) {
  if(!LIVE_LABS[n])return;
  get("liveHelper")?.remove();
  const box=document.createElement("div");box.id="liveHelper";box.className="info-line";box.setAttribute("role","status");
  const cfg=LIVE_LABS[n],count=Object.keys(session.samples||{}).length;
  box.textContent="第 "+n+" 天 · 已采集 "+count+" / "+cfg.names.length+" 项。"+cfg.help;
  get("lab").querySelector(".lab-grid").before(box);
}
document.addEventListener("qa:lab",e=>{
  if(currentView!=="lab"||!LIVE_LABS[day])return;
  const latest=savedDay(day),samples=latest.samples||{},data=observedClaim(day,e.detail,samples);
  if(!data)return;
  patchSession(s=>{s.samples={...(s.samples||{}),[data.key]:data};});labGuide(day);
});


function dayTheoryPane(n){
  if(!window.QAHandbook)return "";
  const {module:m,focusNote,whyNow}=QAHandbook.getDayTheory(n);
  if(!m)return "";
  const checks=read("theory-checks-v1",{});
  const passed=checks[m.id]===true||(n===1&&m.id==="qa_basics_intro"&&checks.game_lifecycle===true);
  const glossaryBlock=m.glossary?.length?`<h3>先看懂今天会用到的名词（零基础大白话词典）</h3><dl class="foundation">${m.glossary.map(([t,exp])=>`<dt>${esc(t)}</dt><dd>${esc(exp)}</dd>`).join("")}</dl>`:"";
  const cmdBlock=m.commands?.length?`<h3>真机 / 本机工具命令速查</h3><ul>${m.commands.map(c=>`<li><code>${esc(c.cmd)}</code> — ${esc(c.desc)}</li>`).join("")}</ul>`:"";
  return pane(`本日零基础理论课 · ${esc(m.title)}`,
    `<div class="briefing"><span>${esc(m.category)} · 今天怎么用</span><p>${esc(focusNote)}</p>${whyNow?`<p class="muted">${esc(whyNow)}</p>`:""}</div>`+
    paragraph(m.summary)+
    glossaryBlock+
    `<h3>必须掌握的核心要点</h3><ul>${m.keyPoints.map(k=>`<li>${esc(k)}</li>`).join("")}</ul>`+
    `<details class="fold"><summary>展开游戏实例与自查清单（共 ${m.examples.length} 个实例）</summary>`+
    `<h3>游戏项目实例</h3><ul>${m.examples.map(ex=>`<li>${esc(ex)}</li>`).join("")}</ul>`+
    cmdBlock+
    `<h3>执行前自查</h3><ul>${m.checklist.map(c=>`<li>${esc(c)}</li>`).join("")}</ul></details>`+
    `<form id="theoryQuickForm" data-module-id="${esc(m.id)}"><fieldset><legend>当堂理论快测（通过后跨天复用） ${passed?"· 已通过":""}</legend><p>${esc(m.quickCheck.prompt)}</p>`+
    m.quickCheck.options.map((opt,i)=>`<label class="option"><input type="radio" name="tq" value="${i}" ${passed&&i===m.quickCheck.answerIndex?"checked":""}> ${esc(opt)}</label>`).join("")+
    `</fieldset><button class="secondary">核对理论快测</button><p id="theoryQuickFeedback" class="muted" role="status">${passed?"已通过本专题理论快测："+esc(m.quickCheck.explanation):""}</p></form>`+
    `<p class="muted"><a href="#handbook">进入「理论与面试库」随时查阅全部 ${QAHandbook.THEORY_MODULES.length} 篇大白话专题（含软件全景与 AI 时代专题）与 ${QAHandbook.INTERVIEW_DRILLS.length} 道面试题</a></p>`
  );
}
function method(n){
  const w=lessonData(n),[term,why,,question,answer]=THEORY[n-1];
  const detail=n===1?`<details class="fold"><summary>展开一份完整的基线示例</summary><pre>${esc(BASELINE_EXAMPLE)}</pre></details>`:"";
  return pane(esc(term),paragraph(why)+"<h3>在项目里怎么用</h3>"+paragraph(w.method))+dayTheoryPane(n)+'<div id="embeddedMethod"></div>'+foundationModule(n)+
    pane("带教示范",`<div class="example">${paragraph(w.example.replace(/^带教演示｜/,""))}</div>${detail}<details class="fold"><summary>${esc(question)}</summary>${paragraph(answer)}</details>`)+
    (n===16?pane("运行一条真实断言",'<p>在独立的稳定版样本上前进 25 m，输入预期速度并比较。试着故意改错一次。</p><label class="field">预期速度<input type="number" id="assertExpected" step="0.1" value="10.2"></label><button id="assertRun">运行断言</button><p id="assertResult" role="status"></p>'):"")+
    pane("独立案例检核",`<p class="muted">用下面这份独立样本作答。每次提交会逐项解释判断依据。</p><div class="case-source">${esc(w.scenario)}</div><form id="drill" novalidate><div class="field-grid">${w.checks.map((q,i)=>`<label class="field">${esc(q[0])}<input name="q${i}" inputmode="decimal" value="${esc(session.answers?.[i]??"")}" placeholder="填写数值"></label>`).join("")}</div><fieldset><legend>${esc(w.choice[0])}</legend>${[0,1,2].map(i=>(i+n)%3).map(i=>`<label class="option"><input type="radio" name="decision" value="${i}" ${session.answers?.[2]===i?"checked":""}>${esc(w.choice[i+1])}</label>`).join("")}</fieldset><button class="primary">核对这组答案</button></form><div id="drillFeedback" aria-live="polite"></div>`)+
    `<div class="stage-footer">${stageLink(n,"practice","进入独立实操","primary")}</div>`;
}
function showDrill() {
  const target=get("drillFeedback");
  if(!target)return;
  if(!session.checked){target.replaceChildren();return;}
  const w=lessonData(day),scores=dataScore(day,session);
  target.innerHTML=`<div class="feedback-box"><h3>本次答对 ${scores.filter(Boolean).length} / 3 项</h3>${scores.map((ok,i)=>{
    const empty=session.answers?.[i]==null||session.answers[i]==="";
    const label=i<2?w.checks[i][0]:w.choice[0];
    const reason=i<2?w.checks[i][2]:w.choice[4];
    const correct=i<2?w.checks[i][1]:w.choice[1];
    return `<div class="feedback-row"><b class="${ok?"positive":"attention"}">${ok?"正确":empty?"未答":"需修正"}</b><span><strong>${esc(label)}</strong>${esc(reason)}${!empty&&!ok?" 参考结果："+esc(correct):""}</span></div>`;
  }).join("")}</div>`;
}
function mountMethod(){
  const form=get("drill");
  function readAnswers(){const f=new FormData(form);return [f.get("q0"),f.get("q1"),f.has("decision")?Number(f.get("decision")):null];}
  form.oninput=()=>{const ans=readAnswers();patchSession(s=>{s.answers=ans;s.checked=false;});showDrill();};
  form.onsubmit=e=>{e.preventDefault();const ans=readAnswers();patchSession(s=>{s.answers=ans;s.checked=true;s.tries=(s.tries||0)+1;const wrong=Array.isArray(s.missed)?[...s.missed]:[];dataScore(day,s).forEach((ok,i)=>{if(!ok&&!wrong.includes(i))wrong.push(i);});s.missed=wrong;});showDrill();};
  if(get("assertRun"))get("assertRun").onclick=()=>{
    const state=GameLab.fresh();GameLab.move(state,"start","stable",true);GameLab.move(state,"step25","stable",true);
    const val=get("assertExpected").valueAsNumber;
    get("assertResult").textContent=Number.isFinite(val)?(state.speed===val?"通过":"断言失败")+" · 预期 "+val+"，实际 "+state.speed:"请填写预期速度。";
  };
  const tqForm=get("theoryQuickForm");
  if(tqForm&&window.QAHandbook){
    tqForm.onsubmit=e=>{
      e.preventDefault();
      const chosen=new FormData(tqForm).get("tq");
      const fb=get("theoryQuickFeedback");
      if(chosen===null){fb.textContent="请先选择一个选项。";return;}
      const modId=tqForm.dataset.moduleId;
      const mod=QAHandbook.THEORY_MODULES.find(x=>x.id===modId);
      const ok=Number(chosen)===mod.quickCheck.answerIndex;
      if(ok){
        const latest=read("theory-checks-v1",{});
        latest[modId]=true;
        persist("theory-checks-v1",latest);
      }
      fb.className=ok?"positive":"attention";
      fb.textContent=(ok?"回答正确，已点亮本专题理论快测：":"再对照要点想一下：")+mod.quickCheck.explanation;
    };
  }
  showDrill();
  window.mountDayEmbeddedContent?.(day,"method");
}


let trace=read("day1-trace-v1",[]);
function baselineVerified(){
  const rec=read("day1-review-v1",{}),result=BaselineReview.grade(rec.values||{},trace);
  return Boolean(rec.submitted&&result.verified&&result.matches===BaselineReview.fields.length);
}
document.addEventListener("qa:lab",e=>{
  if(day!==1||currentView!=="lab")return;
  const {action,result,state,version}=e.detail;
  if(version!=="stable" && action!=="版本切换")return;
  if(action==="版本切换"&&trace.length===4)return;
  const next=BaselineReview.advance(trace,action,result,state);
  if(next===trace)return;
  trace=next;persist("day1-trace-v1",trace);
  const old=read("day1-review-v1",{});old.submitted=false;persist("day1-review-v1",old);
  if(session.certified)commit();
  showTrace();
});
function showTrace(){
  const box=get("traceHelper");
  if(box)box.textContent="稳定版基线取证 · 已捕获 "+trace.length+"/4 个节点。按顺序开局、拾 1 枚币、连撞 3 次进入结算、重开，随后返回工作单核对读数。";
}
function baselineForm(){
  const old=read("day1-review-v1",{}),val=old.values||{};
  return pane("核对本次稳定版基线",`<p>参照你刚才的操作日志填写。起始余额可以为 0。四个节点取齐后，系统会把每个输入与这次运行的实际值分别比较。</p><p class="info-line">已捕获 ${trace.length} / 4 个节点</p><form id="baselineForm" novalidate><div class="field-grid">${BaselineReview.fields.map(([id,label])=>`<label class="field">${esc(label)}${id==="settleMode"?`<select name="${id}"><option value="">选择状态</option>${["待开始","运行中","暂停","结算"].map(m=>`<option ${m===val[id]?"selected":""}>${m}</option>`).join("")}</select>`:`<input type="number" min="0" step="1" name="${id}" value="${esc(val[id]??"")}">`}</label>`).join("")}</div><button>核对实测读数</button></form><div id="baselineFeedback" aria-live="polite"></div>`);
}
function baselineFeedback(){
  const r=read("day1-review-v1",{}),box=get("baselineFeedback");
  if(!r.submitted){box.textContent="";return;}
  const g=BaselineReview.grade(r.values,trace);
  if(!g.verified){box.textContent="还缺完整的模拟器记录。到当天测试包按顺序运行四个节点，再回来核对。";return;}
  box.innerHTML=`<div class="feedback-box"><h3>记录与实测相符 ${g.matches} / ${g.rows.length} 项</h3>${g.rows.map(row=>`<div class="feedback-row"><b class="${row.matches?"positive":"attention"}">${row.matches?"相符":"需修正"}</b><span>${esc(row.label)} · 填写 ${esc(row.entered||"空白")}，实测 ${esc(row.actual)}，规则期望 ${esc(row.expected)}${row.buildMatches?"":" · 行为偏离需求"}</span></div>`).join("")}</div>`;
}
function instructions(n){
  if(n===3)return [
    ["先设计八条用例","在核心用例表的第一栏写前置条件、操作和可观察的预期。尚未执行的结果填“未执行”。"],
    ["按文字执行三条","打开当天稳定版测试包，任选三条照着操作，把真实读数、通过或失败和日志位置填进第二栏。"],
    ["交给下一位复跑","回到其中一条，从规定的起点重新执行。找出要靠记忆才能完成的步骤，把缺失条件补进表格。"]
  ];
  if(n===1)return [
    ["接包和准备数据","打开当天测试包，选稳定版，记下系统和浏览器。先读训练场需求，确认账户当前余额；要换起点可输入余额再点应用。"],
    ["跑一条完整路径","点开始，拾取一次，连续撞障碍三次直到结算，再点重开。对照日志把四个节点的实际读数填入基线核对区。"],
    ["提交五项风险","在下方风险表中逐项写失败表现、玩家影响和优先级理由。需要范例时打开表达练习。"]
  ];
  return GUIDED[n-1][1].map(([name,ops,observe])=>[name,ops+" "+observe]);
}
function renderRowRefBox(sec,row){
  if(!row?.reference)return "";
  const items=sec.columns.map(col=>{
    const raw=row.reference.cells?.[col.key]??"";
    const disp=col.type==="select"?(col.options.find(([k])=>k===raw)?.[1]||raw):raw;
    return `<li><strong>${esc(col.label)}：</strong>${esc(disp)}</li>`;
  }).join("");
  return `<details class="fold studio-ref-box" open><summary>本行带教参考答案与白话思路（已解锁 · 看懂后请用自己的实测数据改写，直接照抄会被拦截）</summary><div class="example"><p><strong>手把手怎么测：</strong>${esc(row.reference.explain||"")}</p><ul>${items}</ul></div></details>`;
}
function worksheet(n){
  const w=lessonData(n),[name,colA,colB]=w.sheet;
  const guide=n>=2&&n<=29?window.QAHandbook?.getWorksheetGuide?.(n):null;
  const schema=window.QAWorksheets?.getSheetSchema?.(n);
  const isAntiCopy=n>=8&&n<=29;
  const targetBox=guide
    ? `<div class="briefing"><span>本表填写依据（不用切回前页）</span><p><strong>今天要测/评审的对象：</strong>${esc(guide.target)}</p>${schema?"":`<p><strong>两列分别怎么填：</strong>${esc(guide.howToFill)}</p>`}</div>`
    : "";
  const deepBox=guide?.deepPractice?.length
    ? `<div class="quality"><strong>本日深度动手清单（先做完下面 ${guide.deepPractice.length} 步实测，再填表）</strong><ol>${guide.deepPractice.map(step=>`<li>${esc(step)}</li>`).join("")}</ol></div>`
    : "";

  if(schema){
    const normRows=QAWorksheets.normalizeStructuredRows(n,session.rows);
    const hadLegacy=Array.isArray(session.rows)&&session.rows.some(r=>Array.isArray(r)&&(String(r[0]||"").trim()||String(r[1]||"").trim()));
    const migrateNote=hadLegacy?`<p class="info-line">已为您自动保留旧表里填过的草稿并搬进对应列（如 S/P 等级已自动预选）。请按下方逐列质检提示补齐完整理由与操作步骤。</p>`:"";
    const sectionsHtml=schema.sections.map(sec=>{
      const materialBox=sec.caseMaterial?.title&&Array.isArray(sec.caseMaterial.items)&&sec.caseMaterial.items.length
        ? `<div class="briefing case-material"><span>${esc(sec.caseMaterial.title)}</span><ul>${sec.caseMaterial.items.map(item=>`<li>${esc(item)}</li>`).join("")}</ul></div>`
        : "";
      const sampleBox=sec.sample?`<details class="fold"><summary>不确定写法格式？点我看本表【异题示范】（不同游戏场景，禁止直接粘贴照抄）</summary><div class="example"><p><strong>【${esc(sec.sample.rowLabel)}】各列合格写法参考：</strong></p><ul>${sec.columns.map(col=>{
        const rawVal=sec.sample.cells?.[col.key]||"";
        const displayVal=col.type==="select"?(col.options.find(([k])=>k===rawVal)?.[1]||rawVal):rawVal;
        return `<li><strong>${esc(col.label)}：</strong>${esc(displayVal)}</li>`;
      }).join("")}</ul><p class="muted">注意：系统已开启防洗稿照抄、跨行查重与主题校验；不会写时，可先用自己的话试写至少 15 个有效字，点每行下方的「提交本行草稿并解锁参考答案」看手把手思路。</p></div></details>`:"";
      const rowsHtml=sec.rows.map(row=>{
        const vals=normRows[row.index]||{};
        const unlocked=Boolean(session.unlockedRows?.[row.index]);
        const fieldsHtml=sec.columns.map(col=>{
          const curVal=vals[col.key]??"";
          const isSelect=col.type==="select";
          const ctrl=isSelect
            ? `<select data-srow="${row.index}" data-skey="${esc(col.key)}" aria-label="${esc(row.label+" · "+col.label)}"><option value="">请选择${esc(col.label)}</option>${col.options.map(([k,lbl])=>`<option value="${esc(k)}" ${curVal===k?"selected":""}>${esc(lbl)}</option>`).join("")}</select>`
            : `<textarea data-srow="${row.index}" data-skey="${esc(col.key)}" aria-label="${esc(row.label+" · "+col.label)}" placeholder="${esc(col.placeholder||"")}" maxlength="5000" rows="3">${esc(curVal)}</textarea>`;
          return `<label class="studio-field ${isSelect?"is-select":"is-text"}"><span>${esc(col.label)}</span>${ctrl}<small class="col-err" id="col-err-${row.index}-${esc(col.key)}"></small></label>`;
        }).join("");
        const refFoot=row.reference?`<div class="studio-row-foot">
          <button type="button" class="secondary unlock-ref-btn" data-unlock-row="${row.index}" ${unlocked?"disabled":""}>${unlocked?"本行带教参考答案已解锁":"不会写？提交本行草稿解锁参考答案"}</button>
          <small class="unlock-msg ${unlocked?"positive":"muted"}" id="unlock-msg-${row.index}" role="status">${unlocked?"已解锁本行参考答案，请结合自己的实测数据完善上方内容。":"先用自己的话试写满 15 个有效字（不限对错，不能照抄示范），点左侧按钮即可解锁。"}</small>
        </div><div id="ref-host-${row.index}">${unlocked?renderRowRefBox(sec,row):""}</div>`:"";
        return `<div class="studio-row-card" data-srow-card="${row.index}">
          <div class="studio-row-head"><strong>${esc(row.label)}</strong><span class="sheet-row-status" id="sheet-status-${row.index}"></span></div>
          <p class="row-err" id="row-err-${row.index}" role="status"></p>
          <div class="studio-fields ${sec.columns.length%2===1?"cols-odd":""}">${fieldsHtml}</div>
          ${refFoot}
        </div>`;
      }).join("");
      return `<div class="studio-sheet-section">
        <div class="desk-head"><h3>${esc(sec.title)}</h3><span class="tag">${esc(sec.toolTag)}</span></div>
        <p class="muted">${esc(sec.subtitle)}</p>
        ${materialBox}
        ${sampleBox}
        ${rowsHtml}
      </div>`;
    }).join("");
    return pane(esc(name)+"（真实岗位多列表单）",`<p class="muted">${esc(w.quality)}</p>${targetBox}${deepBox}${migrateNote}<p class="info-line" id="sheetCount"></p>${sectionsHtml}`);
  }

  if(n>=9&&n<=29&&!schema){
    return pane(esc(name)+"（保护只读模式）",`<div class="feedback-box"><h3 class="attention">多列表单模块（qa-worksheets.js）未能加载</h3><p>为防止覆盖或清空您已填写的多列草稿，当前表单已自动锁定为只读保护状态。请按 <code>Ctrl+F5</code> 刷新页面，或确认 <code>dist/qa-worksheets.js</code> 文件完整后再编辑。</p></div>`);
  }

  const sampleHtml=guide?.samples?.length
    ? guide.samples.map(([rowName,a,b])=>`<p><strong>【${esc(rowName)}】${isAntiCopy?"异题格式示范（不同游戏场景，只学结构勿照抄）":"这一行合格写法"}：</strong><br>· <b>${esc(colA)}：</b>${esc(a)}<br>· <b>${esc(colB)}：</b>${esc(b)}</p>`).join("")
    : `<p>${esc(n===1?"例如「开局」一行：第 1 列写「点击开始按钮后停在菜单，状态未进入运行中」；第 2 列写「P0 最高优先级：玩家根本进不了关卡，后续功能也全被挡住」。":"参考带教示范思路：" + w.example.replace(/^带教演示｜/,""))}</p>`;
  const foldTitle=isAntiCopy
    ? `不确定写法格式？点我看 ${guide?.samples?.length||1} 组【异题示范】（不同场景，仅学结构勿照抄）`
    : guide?.samples?.length>1
      ? `不确定怎么填？点我看 ${guide.samples.length} 行标准两列示范`
      : "不确定怎么填？点我看 1 行合格写法示例";
  const footerNote=isAntiCopy
    ? "下面每个输入框里的都是「提问式引导」，不会直接给答案。请结合你刚才的实际操作和读数填写（拒绝“正常/待补/暂时未知结果”等敷衍词）。"
    : "请按每一行框里的灰色提示，用自己的话写清具体条件和可观察结果（拒绝“正常/待补/暂时未知结果”等敷衍词）。";
  return pane(esc(name),`<p class="muted">${esc(w.quality)}</p>${targetBox}${deepBox}<details class="fold"><summary>${foldTitle}</summary><div class="example">${sampleHtml}<p class="muted">${footerNote}</p></div></details><p class="info-line" id="sheetCount"></p><div class="sheet-table"><div class="sheet-labels"><span>检查项</span><span>${esc(colA)}</span><span>${esc(colB)}</span></div>${sheetRows(n).map((label,i)=>{const hint=guide?.rowHints?.[i]||["",""];return `<div class="sheet-line"><strong>${esc(label)}<span class="sheet-row-status" id="sheet-status-${i}"></span></strong>${[colA,colB].map((col,j)=>`<label><span>${esc(col)}</span><textarea data-row="${i}" data-col="${j}" aria-label="${esc(label+" · "+col)}" placeholder="${esc(hint[j]||"")}" maxlength="5000" rows="2">${esc(session.rows?.[i]?.[j]||"")}</textarea></label>`).join("")}</div>`;}).join("")}</div>`);
}
function fieldArea(key,title,value,hint=""){return `<label class="field wide">${esc(title)}<textarea id="${key}" rows="3" maxlength="8000" placeholder="${esc(hint)}">${esc(value||"")}</textarea></label>`;}
function legacyNotes(n) {
  const rows=read("steps-v3-"+n,[]),note=read("note"+n,"");
  const s=savedDay(n);
  const backup=Array.isArray(s.legacyRowsBackup)?s.legacyRowsBackup.filter(r=>Array.isArray(r)&&(String(r[0]||"").trim()||String(r[1]||"").trim())):[];
  if(!rows.some(r=>r.note)&&!note&&!backup.length)return "";
  const backupHtml=backup.length?`<h3>迁移前的旧版工作单草稿（已自动完整保留）</h3><ul>${s.legacyRowsBackup.map((r,i)=>Array.isArray(r)&&(String(r[0]||"").trim()||String(r[1]||"").trim())?`<li><strong>第 ${i+1} 行：</strong>${esc(r[0]||"")} ｜ ${esc(r[1]||"")}</li>`:"").join("")}</ul>`:"";
  return `<details class="surface fold legacy"><summary>查看旧版逐步记录、迁移备份与补充笔记</summary>${backupHtml}${rows.map((r,i)=>r.note?`<h3>${esc(GUIDED[n-1][1][i][0])}</h3><pre>${esc(r.note)}</pre>`:"").join("")}${note?`<pre>${esc(note)}</pre>`:""}</details>`;
}
function practice(n){
  const w=lessonData(n);
  return pipelineBar(n)+pane("工作步骤",`<ol class="task-list">${instructions(n).map(([a,b])=>`<li><strong>${esc(a)}</strong><p>${esc(b)}</p></li>`).join("")}</ol>${practiceButton(n)}${n===1?'<p><a href="#coach">看示范：如何描述玩家影响与优先级</a></p>':""}`)+
    (n===1?baselineForm():"")+labReadings(n)+
    (n===30?pane("独立验收记录",paragraph(read("qa-exam-v2",{})?.result?.pass?"已达到候选 C 验收基准。":"在验收台完成限时任务，这里会读取你的客观题、关键项和交付结果。")):worksheet(n))+
    '<div id="embeddedPractice"></div>'+
    pane("本次交付证据",`<p>写下构建、环境和核心结论，附可定位的日志、工单号或文件位置。仅设计的项目写明验证计划。</p>${fieldArea("evidence","证据与结论",session.evidence,"例如：构建与环境 / 用例编号或日志 / 实际观察 / 判断")}<div class="buttons"><button id="citeLog">引用最近一条操作日志</button><button id="citeDesk">引用本日工单记录</button></div><p class="muted" role="status" id="citeStatus"></p>`)+
    legacyNotes(n)+
    (()=>{
      const dt=window.QAHandbook?QAHandbook.getDayTheory(n):null;
      const hintBox=dt?.transferHint?`<details class="fold" open><summary>大白话解释：这道题在问什么？怎么试？</summary><div class="example"><p>${esc(dt.transferHint)}</p></div></details>`:"";
      return pane("迁移练习（选做 · 不影响本日过关）",paragraph(w.transfer)+hintBox+fieldArea("extension","换一个条件后的结果（选做，留空也可完成本日训练）",session.extension));
    })()+
    `<div class="stage-footer">${stageLink(n,"review","查看反馈与复盘","primary")}</div>`;
}
function bindField(id,key){
  const field=get(id);if(field)field.oninput=()=>{patchSession(s=>{s[key]=field.value;});};
}
function mountPractice(n) {
  mountReadings(n);
  function count(){
    const sq=sheetQuality(n,session);
    const hasSchema=Boolean(window.QAWorksheets?.getSheetSchema?.(n));
    if(get("sheetCount"))get("sheetCount").textContent=sq.summary+(hasSchema?" · 逐列严格检核（防只写等级、防跨行复制、防跑题、防洗稿照抄）":" · 需写出具体状态/数值/操作与结果，拒绝占位词");
    sq.rowFeedback.forEach(r=>{
      const el=get("sheet-status-"+r.index);
      if(el){
        el.className="sheet-row-status "+(r.ok?"positive":"attention");
        el.textContent=r.ok?"已达标":hasSchema?("待完善（"+r.issues.length+" 处问题）"):(" · "+(r.issues[0]||"待完善"));
      }
      if(hasSchema){
        const re=get("row-err-"+r.index);
        if(re)re.textContent=r.rowIssue||"";
        const card=get("lesson").querySelector(`[data-srow-card="${r.index}"]`);
        if(card){
          card.querySelectorAll(".col-err").forEach(ce=>{ce.textContent="";});
          Object.entries(r.colIssues||{}).forEach(([k,msg])=>{
            const ce=get("col-err-"+r.index+"-"+k);
            if(ce)ce.textContent=msg;
          });
        }
      }
    });
  }
  get("lesson").querySelectorAll("[data-row]").forEach(el=>el.oninput=()=>{
    const i=Number(el.dataset.row),j=Number(el.dataset.col);
    patchSession(s=>{
      const existing=Array.isArray(s.rows)?s.rows[i]:null;
      if(existing&&!Array.isArray(existing)&&typeof existing==="object")return;
      s.rows=Array.isArray(s.rows)?s.rows.map(r=>Array.isArray(r)?[...r]:(r&&typeof r==="object"?{...r}:["",""])):[];
      s.rows[i]??=["",""];
      s.rows[i][j]=el.value;
      s.quality=false;
    });
    count();
  });
  const onStructEdit=el=>{
    const i=Number(el.dataset.srow),k=el.dataset.skey;
    patchSession(s=>{
      const hasLegacyArrays=Array.isArray(s.rows)&&s.rows.some(r=>Array.isArray(r)&&(String(r[0]||"").trim()||String(r[1]||"").trim()));
      if(hasLegacyArrays&&!s.legacyRowsBackup){
        s.legacyRowsBackup=s.rows.map(r=>Array.isArray(r)?[...r]:r);
      }
      const norm=QAWorksheets.normalizeStructuredRows(n,s.rows);
      norm[i]=norm[i]||{};
      norm[i][k]=el.value;
      s.rows=norm;
      s.quality=false;
    });
    count();
  };
  get("lesson").querySelectorAll("[data-srow]").forEach(el=>{
    el.oninput=()=>onStructEdit(el);
    el.onchange=()=>onStructEdit(el);
  });
  get("lesson").querySelectorAll("[data-unlock-row]").forEach(btn=>{
    btn.onclick=()=>{
      const idx=Number(btn.dataset.unlockRow);
      const schema=window.QAWorksheets?.getSheetSchema?.(n);
      if(!schema)return;
      const flat=QAWorksheets.getSchemaFlatRows(n).find(x=>x.row.index===idx);
      if(!flat)return;
      const norm=QAWorksheets.normalizeStructuredRows(n,session.rows);
      const guide=window.QAHandbook?.getWorksheetGuide?.(n);
      const forbidden=[
        ...(guide?.samples||[]).flatMap(([,a,b])=>[a,b]),
        ...schema.sections.flatMap(sec=>sec.columns.filter(c=>c.type==="text").map(c=>sec.sample?.cells?.[c.key]))
      ].filter(v=>typeof v==="string"&&v.trim());
      const check=window.QAQuality?.canUnlockRowReference
        ? QAQuality.canUnlockRowReference(flat.section,norm[idx]||{},forbidden)
        : {ok:false,reason:"参考答案解锁模块尚未加载，请刷新页面。"};
      const msgEl=get("unlock-msg-"+idx);
      if(!check.ok){
        if(msgEl){msgEl.className="unlock-msg attention";msgEl.textContent=check.reason;}
        return;
      }
      patchSession(s=>{s.unlockedRows={...(s.unlockedRows||{}),[idx]:true};},false);
      btn.disabled=true;
      btn.textContent="本行带教参考答案已解锁";
      if(msgEl){msgEl.className="unlock-msg positive";msgEl.textContent=check.reason;}
      const refHost=get("ref-host-"+idx);
      if(refHost)refHost.innerHTML=renderRowRefBox(flat.section,flat.row);
    };
  });
  let evidenceDirty=false;
  const evEl=get("evidence");
  if(evEl){
    evEl.oninput=()=>{evidenceDirty=true;patchSession(s=>{s.evidence=evEl.value;});};
  }
  count();bindField("extension","extension");
  window.syncCurrentDayInputsFromStorage=()=>{
    if(currentView!=="dayView"||day!==n||stage!=="practice")return;
    const latest=savedDay(n);
    session=latest;
    const schema=window.QAWorksheets?.getSheetSchema?.(n);
    if(schema){
      const norm=QAWorksheets.normalizeStructuredRows(n,latest.rows);
      get("lesson").querySelectorAll("[data-srow]").forEach(el=>{
        if(document.activeElement===el)return;
        const i=Number(el.dataset.srow),k=el.dataset.skey;
        const nextVal=norm[i]?.[k]??"";
        if(el.value!==nextVal)el.value=nextVal;
      });
    }else{
      get("lesson").querySelectorAll("[data-row]").forEach(el=>{
        if(document.activeElement===el)return;
        const i=Number(el.dataset.row),j=Number(el.dataset.col);
        const nextVal=Array.isArray(latest.rows?.[i])?(latest.rows[i][j]??""):"";
        if(el.value!==nextVal)el.value=nextVal;
      });
    }
    const ev=get("evidence");
    if(ev&&document.activeElement!==ev){ev.value=latest.evidence||"";evidenceDirty=false;}
    const ext=get("extension");
    if(ext&&document.activeElement!==ext)ext.value=latest.extension||"";
    count();
  };
  function appendEvidence(value,message){
    if(value){
      const field=get("evidence");
      const latestEv=savedDay(n).evidence||"";
      const base=evidenceDirty?field.value:latestEv;
      field.value=(base?base+"\n":"")+value;
      evidenceDirty=false;
      patchSession(s=>{s.evidence=field.value;});
    }
    get("citeStatus").textContent=message;
  }
  get("citeLog").onclick=()=>{
    const log=read("runlog",[]).at(-1);
    appendEvidence(log,log?"已引用。请补充这条读数能支持的结论。":"还没有操作日志，先执行一次测试。");
  };
  get("citeDesk").onclick=()=>{
    const d=read("desk-v2",{}),rows=Object.values(d).flat().filter(x=>x.shift===n);
    appendEvidence(rows.map(x=>x.id+" · "+x.title).join("\n"),rows.length?"已引用本日记录。":"工单台还没有这个班次的记录。");
  };
  const form=get("baselineForm");
  if(form){
    const record=submitted=>{persist("day1-review-v1",{values:Object.fromEntries(new FormData(form)),submitted});commit();baselineFeedback();};
    form.oninput=()=>record(false);
    form.onsubmit=e=>{e.preventDefault();record(true);};
    baselineFeedback();
  }
  window.mountDayEmbeddedContent?.(n,"practice");
}
function criteria(n,s){
  const w=lessonData(n),g=dataScore(n,s),sq=sheetQuality(n,s);
  const unanswered=w.checks.map(q=>q[0]).concat(w.choice[0]).filter((_,i)=>!s.checked||!g[i]);
  const badRows=sq.rowFeedback.filter(r=>!r.ok);
  const sheetTip=badRows.length?"待修改行："+badRows.slice(0,3).map(r=>r.label+"（"+(r.issues[0]||"待补")+"）").join("；")+(badRows.length>3?" 等 "+badRows.length+" 项":""):"所有行已通过质量检核。请再对照下方作品标准复核。";
  const rawDrills=read("interview-drills-v1",{});
  const interviewDrills=Object.fromEntries(Object.entries(rawDrills).map(([id,rec])=>{
    if(!rec||typeof rec!=="object")return [id,rec];
    const copied=Boolean(rec.answer&&window.QAHandbook?.gradeInterviewDrill?.(id,rec.answer,{rejectCopy:true})?.copied);
    return [id,copied?{...rec,ok:false}:rec];
  }));
  const gates=window.QAHandbook?QAHandbook.getDayPracticeGate(n,{
    theoryChecks:read("theory-checks-v1",{}),
    triageProgress:read("triage-v1",{}),
    interviewDrills,
    logcatProgress:read("logcat-progress-v1",{}),
    pyChallenges:read("py-challenges-v1",{}),
    pyAuditPassed:read("py-audit-passed-v1",false)===true,
    assertLast:read("assert-last-v1",null),
    deskData:read("desk-v2",{cases:[],bugs:[],handoff:[]}),
    sandboxDone:read("sandbox-done-v1",{}),
    aiAudit:read("ai-audit-v1",{}),
    aiNpc:read("ai-npc-v1",{}),
    aiSec:read("ai-sec-v1",{})
  }):[];
  const checks=[
    ["案例检核",s.checked&&scored(n,s)===3,"method",unanswered.length?"回看并重答："+unanswered.join("、"):"三个判断都已答对。"],
    ...gates.map(gate=>[gate.label,gate.ok,gate.link,gate.help,gate.labTab||""]),
    ...(n===1?[["基线实测",baselineVerified(),"practice",baselineVerified()?"11 项读数与本次稳定版记录相符。":"先跑完四个节点，再将 11 项读数与日志核对。"]]:[]),
    ...(LIVE_LABS[n]?[["实测判读",liveScores(n,s).every(Boolean),"practice","已正确判读 "+liveScores(n,s).filter(Boolean).length+" / "+LIVE_LABS[n].names.length+" 项。"+LIVE_LABS[n].help]]:[]),
    n===30?["独立验收",Boolean(read("qa-exam-v2",{})?.result?.pass),"exam","在候选 C 验收台核对限时、关键题、总分和交接件。"]:
      [w.sheet[0],sq.ok,"practice",sheetTip],
    ["交付证据",Boolean(s.evidence?.trim()),"practice",s.evidence?.trim()?"已附记录，核对同事是否能依据它找到原始材料。":"补上构建、证据位置和实际判断。"],
    ["作品自评",Boolean(s.quality),"review",w.quality],
    ["今日所得",Boolean(s.reflection?.trim()&&s.followup?.trim()),"review","用自己的例子写下学会的方法，以及下次想再验证的事。"]
  ];
  return checks;
}
function recap(n,s) {
  const w=lessonData(n);
  return `<div class="recap"><div class="recap-head">${chip("check","teal")}<div><small>第 ${n} 天 · 完成记录</small><h2>${esc(w.title)}</h2></div></div><dl><dt>我学会了</dt><dd>${esc(s.reflection)}</dd><dt>留下的交付物</dt><dd>${esc(w.deliverable)}</dd><dt>证据与结论</dt><dd>${esc(s.evidence)}</dd><dt>下次要验证</dt><dd>${esc(s.followup)}</dd></dl><p class="muted">案例检核 ${scored(n,s)} / 3 项正确 · 共提交 ${s.tries||0} 次</p></div>`;
}
function review(n){
  const w=lessonData(n);
  return `<div id="resultHeader"></div>`+
    pane("交付检查",'<div id="criteria"></div>')+
    pane("给自己的带教记录",`<p class="muted">工作表的完整度与案例题由系统核对。开放题的论据和表达由你对照标准复核。</p><div class="quality"><strong>本日作品标准</strong>${paragraph(w.quality)}<label class="option"><input type="checkbox" id="quality" ${session.quality?"checked":""}>我已逐项对照标准，能指出支撑结论的证据</label></div>${fieldArea("reflection","今天我学会了什么？",session.reflection,"写一个你现在能独立完成的动作，举出今天的数据或案例。")}${fieldArea("followup","下一次我会怎样验证？",session.followup,w.transfer)}<div class="buttons"><button id="complete" class="primary">完成本日训练</button><button id="exportDay">导出本日学习记录</button></div><p id="completionStatus" class="muted" role="status"></p>`)+
    `<div class="stage-footer"><a href="#archive">查看学习档案</a>${n<30?stageLink(n+1,"brief","进入第 "+(n+1)+" 天","secondary"):""}</div>`;
}
function mountReview(n) {
  function update(){
    const list=criteria(n,session);
    get("criteria").innerHTML=list.map(([label,ok,to,help,labTab])=>{
      const href=to.startsWith("#")?to:to==="exam"?"#exam":screenLink(n,to);
      return `<div class="criterion"><span class="${ok?"positive":"attention"}">${ok?"已达成":"待完成"}</span><div><strong>${esc(label)}</strong><p>${esc(help)}</p></div>${ok||to==="review"?"":`<a href="${href}"${labTab?` data-lab-tab="${esc(labTab)}"`:""}>去补练</a>`}</div>`;
    }).join("");
    const done=Boolean(session.certified),legacy=completed.has(n)&&!done;
    get("resultHeader").innerHTML=done?recap(n,session):legacy?'<p class="info-line">已保留旧版完成标记。补齐本版检核与作品后，可生成新的完成记录。</p>':"";
    get("complete").disabled=done||list.some(row=>!row[1]);get("complete").textContent=done?"本日训练已完成":"完成本日训练";
    get("completionStatus").textContent=done?"学习档案已更新。":list.filter(x=>x[1]).length+" / "+list.length+" 项已达成";
  }
  ["reflection","followup"].forEach(id=>get(id).oninput=()=>{patchSession(s=>{s[id]=get(id).value;});update();});
  get("quality").onchange=()=>{patchSession(s=>{s.quality=get("quality").checked;});update();};
  window.syncCurrentDayInputsFromStorage=()=>{
    if(currentView!=="dayView"||day!==n||stage!=="review")return;
    const latest=savedDay(n);session=latest;
    ["reflection","followup"].forEach(id=>{const el=get(id);if(el&&document.activeElement!==el)el.value=latest[id]||"";});
    const q=get("quality");if(q&&document.activeElement!==q)q.checked=Boolean(latest.quality);
    update();
  };
  get("complete").onclick=()=>{
    session=savedDay(n);
    if(criteria(n,session).some(row=>!row[1]))return;
    patchSession(s=>{s.certified=true;s.finished=new Date().toISOString();},false);
    completed.add(n);persist("completed",[...completed]);update();get("resultHeader").scrollIntoView({block:"start"});
  };
  get("exportDay").onclick=()=>download("QA-CAMP-第"+pad(n)+"天.md",exportText(n,session));
  update();
}
function exportText(n,s){
  const w=lessonData(n),[title,a,b]=w.sheet;
  let out=`# 第 ${n} 天 · ${w.title}\n\n今日交付：${w.deliverable}\n案例检核：${scored(n,s)}/3，提交 ${s.tries||0} 次\n`;
  out+=w.checks.map((q,i)=>q[0]+"："+(s.answers?.[i]??"未答")).join("\n")+"\n工作判断："+(Number.isInteger(s.answers?.[2])?w.choice[s.answers[2]+1]:"未答")+"\n";
  const schema=window.QAWorksheets?.getSheetSchema?.(n);
  if(n!==30&&schema){
    const norm=QAWorksheets.normalizeStructuredRows(n,s.rows);
    out+="\n## "+title+"\n"+schema.sections.map(sec=>"\n### "+sec.title+"\n"+sec.rows.map(row=>{
      const vals=norm[row.index]||{};
      return "\n#### "+row.label+"\n"+sec.columns.map(col=>{
        const raw=vals[col.key]||"";
        const disp=col.type==="select"?(col.options.find(([k])=>k===raw)?.[1]||"未选"):(raw||"待填");
        return col.label+"："+disp;
      }).join("\n");
    }).join("\n")).join("\n");
  }else if(n!==30)out+="\n## "+title+"\n"+sheetRows(n).map((name,i)=>`\n### ${name}\n${a}：${s.rows?.[i]?.[0]||"待填"}\n${b}：${s.rows?.[i]?.[1]||"待填"}`).join("\n");
  if(LIVE_LABS[n])out+="\n\n## 实测判读\n"+LIVE_LABS[n].names.map(k=>{const r=s.samples?.[k];return k+"："+(r?versions[r.version]+" / 预期 "+r.expected+" / 实读 "+r.actual+" / 我的判断 "+({pass:"符合规格",fail:"不符合规格"}[r.judgment]||"未填"):"待执行");}).join("\n");
  if(n===1){const rec=read("day1-review-v1",{});out+="\n\n## 实测基线\n"+BaselineReview.fields.map(([id,name])=>name+"："+(rec.values?.[id]??"待填")).join("\n");}
  out+="\n\n## 证据与结论\n"+(s.evidence||"待填")+"\n\n## 今日所得\n"+(s.reflection||"待填")+"\n\n## 下次验证\n"+(s.followup||"待填");
  if(s.extension)out+="\n\n## 迁移练习\n"+s.extension;
  const flatLen=schema?QAWorksheets.getSchemaFlatRows(n).length:0;
  const legacySrc=Array.isArray(s.legacyRowsBackup)&&s.legacyRowsBackup.length
    ? s.legacyRowsBackup
    : (schema&&Array.isArray(s.rows)&&s.rows.length>flatLen?s.rows:[]);
  if(legacySrc.length){
    const legacyLines=legacySrc.map((r,i)=>Array.isArray(r)&&(String(r[0]||"").trim()||String(r[1]||"").trim())?`第 ${i+1} 行：${r[0]||""} ｜ ${r[1]||""}`:"").filter(Boolean);
    if(legacyLines.length)out+="\n\n## 迁移前旧版工作单备份\n"+legacyLines.join("\n");
  }
  return out;
}
window.exportStudioNotes=()=>WORKSHOPS.map((_,i)=>[i+1,savedDay(i+1)]).filter(([,s])=>s.tries||s.rows?.length||s.evidence||s.reflection||s.followup||s.extension).map(([n,s])=>exportText(n,s)).join("\n\n---\n\n");
function archive(){
  const records=WORKSHOPS.map((w,i)=>({n:i+1,w,s:savedDay(i+1)})).filter(({n,s})=>completed.has(n)||s.stage||read("steps-v3-"+n,[]).some(x=>x.note)||read("note"+n,""));
  const triageProg=read("triage-v1",{});
  const triagePass=window.QAQuality?QAQuality.TRIAGE_BANK.filter(c=>triageProg[c.id]?.score===100).length:0;
  const triageTotal=window.QAQuality?QAQuality.TRIAGE_BANK.length:10;
  const deskData=read("desk-v2",{cases:[],bugs:[],handoff:[]});
  const examAtt=read("qa-exam-v2",null), examBlind=Boolean(examAtt&&!examAtt.result);
  const rawAssert=read("assert-last-v1",null), assertLast=(examBlind&&rawAssert?.build==="c")?null:rawAssert;
  const portfolioCard=`<section class="surface lesson-pane">
    <div class="block-head"><h2>实习作品集与能力盘点</h2><span class="tag">严格按实测统计</span></div>
    <p class="muted">工单台已登记：用例 ${deskData.cases.length} 条 · 缺陷单 ${deskData.bugs.length} 张 · 交接 ${deskData.handoff.length} 份 ｜ 分诊练兵：${triagePass} / ${triageTotal} 通过${assertLast?` ｜ 最近断言（${esc(versions[assertLast.build]||assertLast.build)}）：${assertLast.passed}/${assertLast.total} 通过`:""}</p>
    <div class="buttons">
      <button type="button" class="primary" id="downloadPortfolioBtn">一键导出实习作品集 (.md)</button>
      <button type="button" id="previewPortfolioBtn">预览作品集摘要</button>
      <a class="secondary" href="#triage">继续分诊练兵</a>
      <a class="secondary" href="#asserts">运行断言台</a>
    </div>
    <pre id="portfolioPreview" class="portfolio-preview" hidden></pre>
  </section>`;
  const cloudCfg=window.QACloudSync?QACloudSync.loadConfig():{token:"",gistId:"",lastSyncedAt:"",lastRemoteUpdatedAt:"",deviceLabel:""};
  const defaultDev=/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent||"")?"手机浏览器":"电脑浏览器";
  const fmtSyncTime=iso=>{if(!iso)return "尚未同步";const d=new Date(iso);return Number.isNaN(d.getTime())?iso:d.toLocaleString("zh-CN",{hour12:false});};
  const cloudSyncCard=window.QACloudSync?`<section class="surface lesson-pane cloud-sync-card">
    <div class="block-head"><h2>跨设备一键云同步（手机 ↔ 电脑）</h2><span class="tag" id="cloudSyncTag">${cloudCfg.token?"已配置密钥 · 可随时同步":"首次需填 1 次密钥"}</span></div>
    <p class="muted">通过您自己 GitHub 账号下的<strong>私密空间（Secret Gist，不会出现在公开主页或搜索结果中，但拿到直链的人可查看，请勿外泄直链与密钥）</strong>同步进度。手机和电脑粘贴同一个密钥后，会自动认出同一个云存档，不用手动抄编号；密钥只存在本机浏览器里，绝不上传云端、绝不打进备份文件。</p>
    <details class="fold"><summary>首次使用？30 秒申请最小权限密钥（点这里看 3 步指引）</summary>
      <div class="example">
        <ol>
          <li>点击直达链接打开 GitHub 密钥页（已帮您自动填好名称并<strong>只勾选最小权限 gist</strong>）：<br><a href="https://github.com/settings/tokens/new?scopes=gist&description=QA-CAMP-Cloud-Sync" target="_blank" rel="noopener">前往 GitHub 一键生成仅含 gist 权限的私人密钥</a></li>
          <li>有效期（Expiration）建议选 90 days 或 No expiration，拉到页面最底部点绿色按钮 <strong>Generate token</strong>。</li>
          <li>复制生成的 <code>ghp_...</code> 密钥，分别粘贴到电脑和手机的下方输入框点「保存密钥」（记一份在自己备忘录里方便给手机贴一次）。以后练完点「一键上传」，另一台设备点「一键拉取」即可无缝衔接！</li>
        </ol>
      </div>
    </details>
    <div class="field-grid">
      <label class="field">当前设备名称（便于识别谁刚同步过）
        <input id="cloudDeviceInput" value="${esc(cloudCfg.deviceLabel||defaultDev)}" maxlength="40" placeholder="如：我的手机 / 家里电脑">
      </label>
      <label class="field">GitHub 私人密钥（只勾选 gist 权限）
        <div class="cloud-token-row">
          <input id="cloudTokenInput" type="password" autocomplete="off" spellcheck="false" value="${esc(cloudCfg.token||"")}" placeholder="粘贴 ghp_ 或 github_pat_ 开头的密钥">
          <button type="button" id="cloudToggleToken" class="secondary">显示</button>
        </div>
      </label>
    </div>
    <div class="buttons">
      <button type="button" id="cloudSaveCfgBtn">保存密钥</button>
      <button type="button" class="primary" id="cloudPushBtn">一键上传进度到云端</button>
      <button type="button" class="secondary" id="cloudPullBtn">一键从云端拉取并合并</button>
      ${cloudCfg.token?`<button type="button" id="cloudClearCfgBtn">清除本机密钥</button>`:""}
    </div>
    <p class="muted" id="cloudMetaLine">上次同步：${esc(fmtSyncTime(cloudCfg.lastSyncedAt))}${cloudCfg.gistId?" ｜ 已绑定私密云存档（ID 尾号 …"+esc(cloudCfg.gistId.slice(-6))+"）":""}</p>
    <p id="cloudSyncStatus" class="muted" role="status"></p>
  </section>`:"";
  const backupCard=`<section class="surface lesson-pane">
    <div class="block-head"><h2>离线文件备份与导入（兜底方案）</h2><span class="tag">HTML 本地版 ↔ localhost ↔ 公网版互通</span></div>
    <p class="muted">不联网或想本地留一份存档时，可点「导出进度备份」保存 <code>.json</code> 文件，再到另一台设备点「导入进度备份」安全合并（导入不会删除备份外已有的新工单或新进度，且导出文件绝不含云同步密钥）。</p>
    <div class="buttons">
      <button type="button" class="primary" id="exportBackupBtn">导出全部学习进度 (.json)</button>
      <button type="button" id="importBackupBtn">导入进度备份 (.json)</button>
      <input type="file" id="importBackupFile" accept=".json,application/json" hidden>
    </div>
    <p id="backupStatus" class="muted" role="status"></p>
  </section>`;
  const content=records.length?records.map(({n,w,s})=>{
    const topics=w.checks.map(x=>x[0]).concat(w.choice[0]);
    return `<article class="surface archive-entry"><div class="block-head"><div><small>DAY ${pad(n)}</small><h2>${esc(w.title)}</h2></div>${badge(s.certified?"已完成":completed.has(n)?"旧版已完成":"学习中")}</div><p>${esc(w.deliverable)} · 案例检核 ${scored(n,s)} / 3</p>${s.reflection?`<p><b>我的收获</b>　${esc(s.reflection)}</p>`:""}${s.followup?`<p><b>下次验证</b>　${esc(s.followup)}</p>`:""}${s.missed?.length?`<p><b>曾经答错或漏答</b>　${s.missed.map(i=>esc(topics[i])).join("、")}</p>`:""}<div class="buttons">${stageLink(n,"review","看反馈与记录","secondary")}${stageLink(n,"method","复练案例")}</div></article>`;
  }).join(""):pane("你的第一份记录从第 1 天开始",'<p>提交案例答案、实测证据和复盘后，可以在这里回看自己的作品和错题。</p><a class="primary" href="#day-1">开始第 1 天训练</a>');
  get("archive").innerHTML=titleLine("学习档案","回看你完成的测试工作、答错的案例，以及为下一班留下的验证计划。")+cloudSyncCard+backupCard+portfolioCard+content;
  if(window.QACloudSync){
    const tokenInput=get("cloudTokenInput"),devInput=get("cloudDeviceInput"),st=get("cloudSyncStatus"),meta=get("cloudMetaLine"),tag=get("cloudSyncTag");
    const pushBtn=get("cloudPushBtn"),pullBtn=get("cloudPullBtn"),saveBtn=get("cloudSaveCfgBtn"),clearBtn=get("cloudClearCfgBtn");
    const setBusy=busy=>{cloudSyncBusy=busy;[pushBtn,pullBtn,saveBtn,clearBtn].forEach(b=>{if(b)b.disabled=busy;});};
    if(cloudSyncBusy)setBusy(true);
    get("cloudToggleToken").onclick=()=>{
      const show=tokenInput.type==="password";
      tokenInput.type=show?"text":"password";
      get("cloudToggleToken").textContent=show?"隐藏":"显示";
    };
    const saveCloudInputs=()=>{
      const token=tokenInput.value.trim(),deviceLabel=devInput.value.trim()||defaultDev;
      const saved=QACloudSync.saveConfig({token,deviceLabel});
      if(!saved){st.className="attention";st.textContent="浏览器存储受限，无法保存密钥配置。";return null;}
      tag.textContent=saved.token?"已配置密钥 · 可随时同步":"首次需填 1 次密钥";
      return saved;
    };
    saveBtn.onclick=()=>{
      if(cloudSyncBusy)return;
      const saved=saveCloudInputs();
      if(!saved)return;
      st.className=saved.token?"positive":"attention";
      st.textContent=saved.token?"密钥已保存在本机浏览器（不上传云端），现在可以点「一键上传」或「一键拉取」。":"密钥已清空，请输入有效的 GitHub 私人密钥。";
      if(saved.token&&!clearBtn)archive();
    };
    if(clearBtn){
      clearBtn.onclick=()=>{
        if(cloudSyncBusy)return;
        if(!window.confirm("确认清除本机保存的 GitHub 同步密钥吗？（不会删除您的本地学习记录和云端存档）"))return;
        if(!QACloudSync.clearConfig()){
          st.className="attention";
          st.textContent="浏览器存储受限，清除本机密钥失败，请检查隐私模式或站点权限后重试。";
          return;
        }
        archive();
      };
    }
    pushBtn.onclick=async()=>{
      if(cloudSyncBusy)return;
      const cfg=saveCloudInputs();
      if(!cfg)return;
      if(!cfg.token){st.className="attention";st.textContent="请先粘贴并保存你的 GitHub 私人密钥（仅需勾选 gist 权限）。";return;}
      let reloading=false;
      setBusy(true);st.className="muted";st.textContent="正在连接 GitHub 私密空间并检查云端版本...";
      try{
        let res=await QACloudSync.pushProgress({prefix,tempMap:temporaryStorage,token:cfg.token,deviceLabel:cfg.deviceLabel});
        if(!res.ok&&res.code==="REMOTE_NEWER"){
          const force=window.confirm(res.message+"\n\n点击「确定」用当前设备强制覆盖云端；\n点击「取消」放弃覆盖（推荐先点「一键从云端拉取并合并」再上传）。");
          if(!force){st.className="attention";st.textContent="已取消覆盖上传。建议先点「一键从云端拉取并合并」，确认无误后再上传。";return;}
          st.textContent="正在强制上传本机最新进度到云端...";
          res=await QACloudSync.pushProgress({prefix,tempMap:temporaryStorage,token:cfg.token,deviceLabel:cfg.deviceLabel,force:true});
        }
        st.className=res.ok?"positive":"attention";
        st.textContent=res.message;
        if(res.ok){
          const latest=QACloudSync.loadConfig();
          meta.textContent="上次同步："+fmtSyncTime(latest.lastSyncedAt)+(latest.gistId?" ｜ 已绑定私密云存档（ID 尾号 …"+latest.gistId.slice(-6)+"）":"");
          if(res.mergedConcurrent&&temporaryStorage.size===0){
            reloading=true;
            setTimeout(()=>location.reload(),450);
          }
        }
      }finally{if(!reloading)setBusy(false);}
    };
    pullBtn.onclick=async()=>{
      if(cloudSyncBusy)return;
      const cfg=saveCloudInputs();
      if(!cfg)return;
      if(!cfg.token){st.className="attention";st.textContent="请先粘贴并保存你的 GitHub 私人密钥（仅需勾选 gist 权限）。";return;}
      let reloading=false;
      setBusy(true);st.className="muted";st.textContent="正在从 GitHub 私密空间查找并拉取最新进度...";
      try{
        const res=await QACloudSync.pullProgress({prefix,tempMap:temporaryStorage,token:cfg.token});
        st.className=res.ok?"positive":"attention";
        st.textContent=res.message;
        if(res.ok){
          const latest=QACloudSync.loadConfig();
          meta.textContent="上次同步："+fmtSyncTime(latest.lastSyncedAt)+(latest.gistId?" ｜ 已绑定私密云存档（ID 尾号 …"+latest.gistId.slice(-6)+"）":"");
          if(temporaryStorage.size>0){
            st.className="attention";
            st.textContent=res.message+"（提示：本机存储受限，仍有未落盘临时草稿，为避免丢失本次不自动刷新，请先导出 .json 备份。）";
          }else{
            reloading=true;
            setTimeout(()=>location.reload(),450);
          }
        }
      }finally{if(!reloading)setBusy(false);}
    };
  }
  get("exportBackupBtn").onclick=()=>{
    const keys={};
    try{
      for(let i=0;i<localStorage.length;i++){
        const full=localStorage.key(i);
        if(full&&full.startsWith(prefix))keys[full.slice(prefix.length)]=localStorage.getItem(full);
      }
    }catch{}
    temporaryStorage.forEach((v,k)=>{keys[k]=JSON.stringify(v);});
    const count=Object.keys(keys).length;
    if(!count){get("backupStatus").textContent="当前页面里还没有任何可导出的学习记录。请切到有第 1 天记录的那一页（如双击打开的 index.html）再点导出。";return;}
    const payload=JSON.stringify({format:"qa-camp-backup-v1",exportedAt:new Date().toISOString(),origin:location.origin||location.protocol,keys},null,2);
    const url=URL.createObjectURL(new Blob([payload],{type:"application/json;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="QA-CAMP-学习进度备份.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    get("backupStatus").textContent="已导出 "+count+" 项学习记录（QA-CAMP-学习进度备份.json）。现在打开 http://localhost:8000/#archive 点「导入进度备份」选择该文件即可。";
  };
  get("importBackupBtn").onclick=()=>get("importBackupFile").click();
  get("importBackupFile").onchange=e=>{
    const file=e.target.files?.[0];e.target.value="";if(!file)return;
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const raw=String(reader.result||"").replace(/^\uFEFF/,"");
        const parsed=JSON.parse(raw);
        if(!parsed||parsed.format!=="qa-camp-backup-v1"||!parsed.keys||typeof parsed.keys!=="object")throw new Error("文件格式不是本训练营的进度备份");
        const entries=Object.entries(parsed.keys).filter(([k])=>typeof k==="string"&&k.trim().length>0);
        if(!entries.length)throw new Error("备份文件里没有学习记录");
        const existing=[];
        for(let i=0;i<localStorage.length;i++){const full=localStorage.key(i);if(full&&full.startsWith(prefix))existing.push(full);}
        if(existing.length){
          const ok=window.confirm("当前浏览器已有 "+existing.length+" 项学习记录。本次将合并导入备份中的 "+entries.length+" 项记录（仅更新备份内包含的项目，不会删除备份外已有的新进度与工单）。确认继续吗？");
          if(!ok){get("backupStatus").textContent="已取消导入，当前浏览器的学习记录未被改动。";return;}
        }
        const normalizedKeys={};
        entries.forEach(([k,v])=>{
          const cleanKey=k.startsWith(prefix)?k.slice(prefix.length):k;
          if(!cleanKey||/token|secret|auth|cloud-auth/i.test(cleanKey))return;
          normalizedKeys[cleanKey]=typeof v==="string"?v:JSON.stringify(v);
        });
        if(!Object.keys(normalizedKeys).length)throw new Error("备份文件里没有可导入的学习记录");
        if(window.QACloudSync){
          QACloudSync.mergeLocalKeys(normalizedKeys,prefix,localStorage,temporaryStorage);
        }else{
          const snapshot=new Map(existing.map(full=>[full,localStorage.getItem(full)]));
          const written=[];
          try{
            Object.entries(normalizedKeys).forEach(([cleanKey,nextRaw])=>{
              const full=prefix+cleanKey;
              localStorage.setItem(full,nextRaw);
              written.push(full);
            });
          }catch(writeErr){
            let rollbackFailed=false;
            written.forEach(full=>{if(!snapshot.has(full)){try{localStorage.removeItem(full);}catch{rollbackFailed=true;}}});
            written.forEach(full=>{if(snapshot.has(full)){try{localStorage.setItem(full,snapshot.get(full));}catch{rollbackFailed=true;}}});
            throw new Error(rollbackFailed?"导入失败且部分原记录未能自动恢复，请重新导入完整备份文件":(writeErr?.message||"浏览器存储空间不足或写入受限，已自动回滚保留原有记录"));
          }
        }
        if(temporaryStorage.size>0){
          get("backupStatus").textContent="已合并导入 "+Object.keys(normalizedKeys).length+" 项记录，但本机仍有未落盘临时草稿，为避免丢失本次不自动刷新。";
        }else{
          get("backupStatus").textContent="已安全合并导入 "+Object.keys(normalizedKeys).length+" 项学习记录（未删除备份外已有记录），正在刷新页面...";
          setTimeout(()=>location.reload(),300);
        }
      }catch(err){
        get("backupStatus").textContent="导入失败："+(err?.message||"请确认选择的是 QA-CAMP-学习进度备份.json");
      }
    };
    reader.readAsText(file,"utf-8");
  };
  get("downloadPortfolioBtn").onclick=()=>{const md=window.buildCampPortfolio?.()||"";download("个人游戏测试实习作品集.md",md);};
  get("previewPortfolioBtn").onclick=()=>{const pre=get("portfolioPreview");if(!pre.hidden){pre.hidden=true;return;}pre.textContent=window.buildCampPortfolio?.()||"";pre.hidden=false;};
}
function lesson(n,phase) {
  const w=lessonData(n),p=phaseFor(n),body={brief,method,practice,review}[phase](n);
  get("lesson").innerHTML=`<div class="lesson-heading"><div class="lesson-meta"><a href="#route">课程路线</a><span>/</span><span>阶段${phaseNumber(p)} · ${p.name}</span></div><span class="day-badge">DAY ${pad(n)} / 30</span><h1>${esc(w.title)}</h1><div class="mini-meta"><span>${icon("clock")}计划 ${duration(n)} 分钟</span><span>${icon("folder")}${esc(w.deliverable)}</span></div></div>
  <nav class="stage-tabs" aria-label="当天学习环节">${stages.map((x,i)=>`<a href="${screenLink(n,x.id)}" ${x.id===phase?'aria-current="step"':""}><span>${pad(i+1)}</span>${x.name}</a>`).join("")}</nav><div class="lesson-body">${body}</div>`;
  if(phase==="method")mountMethod();
  if(phase==="practice")mountPractice(n);
  if(phase==="review")mountReview(n);
}
const mobileNav=matchMedia("(max-width:760px)");
const sidebar=document.querySelector(".sidebar");
function closeMenu(){document.body.classList.remove("nav-open");get("menuToggle").setAttribute("aria-expanded","false");get("navShade").hidden=true;sidebar.inert=mobileNav.matches;}
get("menuToggle").onclick=()=>{const open=document.body.classList.toggle("nav-open");get("menuToggle").setAttribute("aria-expanded",String(open));get("navShade").hidden=!open;sidebar.inert=!open;if(open)sidebar.querySelector("[aria-current],a").focus();};
mobileNav.addEventListener("change",closeMenu);
document.querySelector(".skip").onclick=e=>{e.preventDefault();get("mainContent").focus();};
get("navShade").onclick=closeMenu;
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.body.classList.contains("nav-open")){closeMenu();get("menuToggle").focus();}});
document.addEventListener("click",e=>{const a=e.target.closest("a");if(!a)return;if(a.dataset.build){selectBuild(a.dataset.build);window.syncSandboxBuild?.(a.dataset.build);}if(a.dataset.labTab) window.openLabTab?.(a.dataset.labTab);if(a.closest(".sidebar"))closeMenu();});
function go(){
  const hash=location.hash.slice(1), m=hash.match(/^day-(\d+)(?:\/(brief|method|practice|review))?$/);
  const isDay=m&&Number(m[1])>=1&&Number(m[1])<=30;
  currentView=isDay?"dayView":Object.hasOwn(views,hash)?hash:"home";
  document.querySelectorAll("[data-view]").forEach(el=>el.hidden=el.id!==currentView);
  if(isDay){
    day=Number(m[1]);session=savedDay(day);stage=m[2]||session.stage||"brief";
    if(!stages.some(x=>x.id===stage))stage="brief";
    session.stage=stage;commit(false);persist("lastDay",day);lesson(day,stage);
  }else if(currentView==="home")home();
  else if(currentView==="route")roadmap();
  else if(currentView==="handbook")window.refreshHandbookView?.();
  else if(currentView==="archive")archive();
  else if(currentView==="desk")window.refreshQADesk();
  else if(currentView==="triage")window.refreshTriageView?.();
  else if(currentView==="asserts")window.refreshAssertView?.();
  else if(currentView==="python")window.refreshPythonView?.();
  get("traceHelper")?.remove();get("liveHelper")?.remove();
  if(currentView==="lab"){labGuide(day);window.refreshLabContext?.();}
  if(currentView==="lab"&&day===1){
    const info=document.createElement("p");info.id="traceHelper";info.className="info-line";
    get("lab").querySelector(".lab-grid").before(info);showTrace();
  }
  const navKey=isDay?"route":toolViews.has(currentView)&&!["lab","desk","triage","asserts","python"].includes(currentView)?"tools":currentView;
  document.querySelectorAll(".sidebar nav a").forEach(a=>{if(a.hash==="#"+navKey)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
  get("subbar").hidden=!toolViews.has(currentView);
  get("toolName").textContent=views[currentView]||"";
  get("backToDay").href=screenLink(day,savedDay(day).stage||"brief");
  get("backToDay").textContent="返回第 "+day+" 天课程";
  get("pageName").textContent=isDay?"第 "+day+" 天 · "+stages.find(x=>x.id===stage).name:views[currentView];
  document.title=get("pageName").textContent+" · QA CAMP";
  closeMenu();window.scrollTo(0,0);
}
window.addEventListener("hashchange",go);
go();
})();

