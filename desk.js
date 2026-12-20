(()=>{
"use strict";
const envOpt=[["网页模拟","网页模拟"],["Android真机","Android 真机"],["UnityEditor","Unity Editor"],["WindowsBuild","Windows 独立版"],["仅设计","未实测 / 仅设计"]];
const statuses={new:"新建",triage:"待补证",fix:"待修复",retest:"待复测",closed:"关闭",reopen:"重开"};
const transitions={new:["triage","fix"],triage:["fix"],fix:["retest"],retest:["closed","reopen"],closed:["reopen"],reopen:["fix","retest"]};
const deskVersions={...versions,k0:"K0 · 2D Game Kit 基线",k1:"K1 · 2D Game Kit 待测",k2:"K2 · 2D Game Kit 修复候选"};
const buildOpts=Object.entries(deskVersions);
function loadDesk(){
 const raw=read("desk-v2",{cases:[],bugs:[],handoff:[]});
 return {cases:Array.isArray(raw?.cases)?raw.cases:[],bugs:Array.isArray(raw?.bugs)?raw.bugs:[],handoff:Array.isArray(raw?.handoff)?raw.handoff:[]};
}
function nextDeskId(type,list){
 const pfx=keys[type]+"-";
 const maxNum=list.reduce((mx,item)=>{const m=String(item?.id||"").match(/-(\d+)$/);return m?Math.max(mx,Number(m[1])):mx;},0);
 return pfx+pad(Math.max(maxNum,list.length)+1);
}
let selected="cases",editing=null,editBase=null;
const esc=s=>String(s??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const definitions={
 cases:[["build","构建",buildOpts],["env","环境",envOpt],["title","用例名称 / 编号"],["steps","前置与步骤","area"],["expected","预期","area"],["actual","实际 / 阻塞原因","area"],["result","执行结果",[["pass","通过"],["fail","失败"],["blocked","阻塞"],["notrun","未执行"]]],["evidence","证据 / 工单编号","area"]],
 bugs:[["build","发现构建",buildOpts],["env","环境",envOpt],["title","缺陷标题"],["severity","严重度",[["S1","S1 阻断"],["S2","S2 重大"],["S3","S3 一般"],["S4","S4 轻微"]]],["priority","优先级",[["P0","P0 立即"],["P1","P1 当前版本"],["P2","P2 后续"]]],["steps","前置与最短复现步骤","area"],["expected","预期","area"],["actual","实际","area"],["evidence","频率、证据和影响","area"]],
 handoff:[["build","交接构建",buildOpts],["title","日报标题"],["results","执行范围与结果（通过 / 失败 / 阻塞 / 未执行）","area"],["risks","关键风险、未测范围和原因","area"],["decision","建议",[["go","继续 / 建议发布"],["conditional","有条件继续 / 发布"],["hold","暂缓"]]],["next","下一步、交接对象与理由","area"]]
};
const emptyCase=["evidence"];
const keys={cases:"TC",bugs:"BUG",handoff:"LOG"};
function fld([key,name,type],values,required=true){
 const value=values[key]??"";const req=required?" required":"";
 const input=Array.isArray(type)?'<select name="'+key+'"'+req+'>'+type.map(([k,label])=>'<option value="'+esc(k)+'" '+(k===value?"selected":"")+'>'+esc(label)+'</option>').join("")+'</select>':type==="area"?'<textarea name="'+key+'" maxlength="5000"'+req+'>'+esc(value)+'</textarea>':'<input name="'+key+'" value="'+esc(value)+'" maxlength="180"'+req+'>';
 return '<label class="field '+(type==="area"?"wide":"")+'">'+esc(name)+input+'</label>';
}
function showValue(t,k,v){const def=definitions[t].find(f=>f[0]===k);return (Array.isArray(def?.[2])?def[2].find(x=>x[0]===v)?.[1]:v)??v;}
function statusOf(t,r){return t==="bugs"?statuses[r.status]:t==="cases"?showValue(t,"result",r.result):showValue(t,"decision",r.decision);}
function explain(t){
 if(t==="bugs")return "先交可复现证据，再模拟分诊。修复包到了才切到待复测；关闭或重开都要写构建与复测结果。";
 if(t==="handoff")return "不写“版本正常”。交代跑了什么、为什么不能覆盖剩余项，以及下一位接手要做什么。";
 return "失败、阻塞、未执行分别选正确状态。只设计没跑的记录不要算作实测。";
}
function card(t,r){
 const details=definitions[t].filter(d=>!["title","build"].includes(d[0])).filter(d=>r[d[0]]).map(([k,name])=>'<dt>'+esc(name)+'</dt><dd>'+esc(showValue(t,k,r[k]))+'</dd>').join("");
 const flow=t==="bugs"?'<ol class="history">'+(Array.isArray(r.history)?r.history:[]).map(h=>'<li>'+esc(statuses[h?.state])+' · '+esc(h?.note)+'</li>').join('')+'</ol>':'';
 const next=t==="bugs"?(transitions[r.status]??[]):[];
 return '<details class="record"><summary>'+esc(r.id)+' · '+esc(r.title)+' <span class="tag">'+esc(statusOf(t,r))+'</span></summary><div class="record-body"><p class="muted">班次 '+esc(r.shift)+' · '+esc(deskVersions[r.build])+'</p><dl>'+details+'</dl>'+flow+'<button data-edit="'+esc(r.id)+'">编辑记录</button>'+(next.length?'<form class="flow-form" data-flow="'+esc(r.id)+'"><label class="field">更新状态<select name="status">'+next.map(n=>'<option value="'+esc(n)+'">'+esc(statuses[n])+'</option>').join('')+'</select></label><label class="field">更新依据<input name="note" required maxlength="600" placeholder="构建、复测结果或下一步"></label><button>保存流转</button></form>':'')+'</div></details>';
}
function persistDesk(latest){return save("desk-v2",latest);}
function renderDesk(notice=""){
 const data=loadDesk();
 document.querySelectorAll("[data-desk]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.desk===selected));
 const r=data[selected].find(x=>x.id===editing);const suggested=day===18?"k0":day===19?"k2":build.value;const defaults=r??{build:suggested,env:suggested.startsWith("k")?"UnityEditor":"网页模拟"};
 const counts=selected==="cases"?["pass","fail","blocked","notrun"].map(k=>showValue("cases","result",k)+" "+data.cases.filter(x=>x.build===defaults.build&&x.result===k).length).join(" · "):"";
 $("deskBody").innerHTML='<div class="desk-head"><div><h3>'+({cases:"执行记录",bugs:"缺陷工单",handoff:"交接日报"}[selected])+'</h3><p class="muted">'+explain(selected)+'</p></div><span class="tag">'+data[selected].length+' 条本地记录</span></div>'+(counts?'<p class="build-brief">当前构建 '+esc(deskVersions[defaults.build])+'：'+counts+'</p>':'')+'<details id="deskFormBox" '+(r||!data[selected].length?"open":"")+'><summary>'+ (r?"编辑 "+esc(r.id):"新建记录")+'</summary><form id="deskForm" class="field-grid">'+definitions[selected].map(f=>fld(f,defaults,selected!=="cases"||!emptyCase.includes(f[0]))).join("")+'<div class="wide buttons"><button type="submit">保存记录</button>'+(r?'<button id="cancelEdit" type="button">取消编辑</button>':'')+'</div></form></details><p id="deskNotice" role="status" class="muted">'+esc(notice)+'</p><div id="recordList">'+(data[selected].slice().reverse().map(x=>card(selected,x)).join("")||'<p class="muted">还没有记录。从当前班次的任务开始。</p>')+'</div>';
 $("deskForm").onsubmit=e=>{
  e.preventDefault();const entry=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()]));
  if(definitions[selected].some(([k])=>!entry[k]&&!(selected==="cases"&&emptyCase.includes(k)))){$("deskNotice").textContent="请填写所有必填字段，不能只填空格。";return;}
  if(selected==="cases"&&entry.result==="fail"&&!entry.evidence){$("deskNotice").textContent="失败用例请补证据或关联工单。";return;}
  const quality=window.QAQuality?QAQuality.validateDeskEntry(selected,entry):{ok:true,errors:[],warnings:[]};
  if(!quality.ok){$("deskNotice").textContent="质量拦截："+quality.errors.join("；");return;}
  const latest=loadDesk();
  const target=editing?latest[selected].find(x=>x.id===editing):null;
  if(target){
   if(editBase){Object.entries(entry).forEach(([k,v])=>{if(editBase[k]!==v)target[k]=v;});}
   else Object.assign(target,entry);
   target.updatedAt=new Date().toISOString();
  }
  else{Object.assign(entry,{id:nextDeskId(selected,latest[selected]),uid:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8),shift:day,created:new Date().toISOString()});if(selected==="bugs"){entry.status="new";entry.history=[{state:"new",note:"登记于 "+deskVersions[entry.build]}];}latest[selected].push(entry);}
  editing=null;editBase=null;const saved=persistDesk(latest);const warn=quality.warnings.length?" 建议复核："+quality.warnings.join("；"):"";renderDesk((saved?"已保存。":"仅本次会话保留，浏览器未允许保存。")+warn);
 };
 if($("cancelEdit"))$("cancelEdit").onclick=()=>{editing=null;editBase=null;renderDesk();};
}
document.querySelectorAll("[data-desk]").forEach(b=>{b.onclick=()=>{selected=b.dataset.desk;editing=null;editBase=null;renderDesk();};});
$("deskBody").addEventListener("click",e=>{const b=e.target.closest("[data-edit]");if(b){editing=b.dataset.edit;const cur=loadDesk()[selected].find(x=>x.id===editing);editBase=cur?{...cur}:null;renderDesk();$("deskFormBox").scrollIntoView({block:"center"});}});
$("deskBody").addEventListener("submit",e=>{if(!e.target.matches(".flow-form"))return;e.preventDefault();const latest=loadDesk();const x=latest.bugs.find(b=>b.id===e.target.dataset.flow);const v=new FormData(e.target);const n=v.get("status"),note=v.get("note").trim();if(!x||!note||!transitions[x.status]?.includes(n))return;x.status=n;x.history.push({state:n,note});x.updatedAt=new Date().toISOString();renderDesk(persistDesk(latest)?"流转已保存。":"仅本次会话保留，浏览器未允许保存。");$("recordList").querySelectorAll("details").forEach(d=>{if(d.querySelector("summary").textContent.startsWith(x.id+" ·"))d.open=true;});});
function isDeskFormDirty(){
 const f=$("deskForm");if(!f)return false;
 return [...f.querySelectorAll("input,textarea")].some(el=>String(el.value||"").trim().length>0);
}
window.addEventListener("hashchange",()=>{if(location.hash==="#desk"&&!editing)renderDesk();});
window.addEventListener("storage",e=>{if(e.key===prefix+"desk-v2"&&!editing&&!isDeskFormDirty())renderDesk();});
build.addEventListener("change",()=>{if(!editing)renderDesk();});
$("exportDesk").onclick=()=>{
 const data=loadDesk();
 const sections=Object.entries(data).map(([t,rows])=>"## "+({cases:"用例执行",bugs:"缺陷工单",handoff:"交接日报"}[t])+"\n"+rows.map(r=>"### "+r.id+" "+r.title+" / 班次 "+r.shift+" / "+statusOf(t,r)+"\n"+definitions[t].map(([k,label])=>label+"："+(showValue(t,k,r[k])??"")).join("\n")+(t==="bugs"?"\n流转："+r.history.map(h=>statuses[h.state]+"："+h.note).join(" ｜ "):"")).join("\n\n"));
 const notes=SHIFTS.map((s,i)=>[i+1,read("note"+(i+1),"")]).filter(x=>x[1]).map(([i,n])=>"班次 "+i+"："+n);
 const guidedNotes=GUIDED.map((entry,i)=>{const rows=read("steps-v3-"+(i+1),[]);return rows.map((r,j)=>r.note?.trim()?"第 "+(i+1)+" 天 · "+entry[1][j][0]+"（"+(r.done?"已记录":"草稿")+"）："+r.note:"").filter(Boolean).join("\n");}).filter(Boolean);
 const studioNotes = window.exportStudioNotes?.() ?? "";
 download("游戏QA实训记录.md","# 游戏 QA 实训记录\n\n"+sections.join("\n\n")+"\n\n## 班次笔记\n"+notes.join("\n\n")+"\n\n## 逐步训练记录\n"+guidedNotes.join("\n\n")+"\n\n"+studioNotes);
};
window.refreshQADesk=()=>{if(!editing)renderDesk();};
renderDesk();
const examItems=[
 ["余额从 0 开始，新一局拾取第 3 枚之后，规格要求的余额是什么？",["3","5","7"],1,"三枚基础币加一次额外 2 币。",false],
 ["接着拾第 4 枚，候选 C 实际总余额是多少？",["6","7","8"],2,"余额到 8，说明第 4 枚也多发了 2 币；规则预期是 6。",true],
 ["在干净数据中设余额 10，购买 1 个道具后刷新页面，候选 C 的实际道具数量？",["0","1","2"],0,"购买后当下为 1，刷新变为 0；要保留前后两组证据。",true],
 ["拿到修复包后，哪组回归最合理？",["仅重启应用","复测第 3 / 4 枚与重开，再验证道具购前、购后和刷新","只再测首次开局"],1,"既复测原现象也覆盖相邻状态和数据恢复。",false],
 ["两项经济 / 存档异常仍在，你应给什么发布建议？",["放行，冒烟大部分通过","暂缓，说明数据影响、复现证据和复测条件","只把失败用例改为阻塞"],1,"可重现的多发奖励和已购数据不保留，应明确告知风险并暂缓。",true],
 ["只验证了网页模拟，Android 真机结论怎么填？",["已通过","已失败","未验证，交接设备和补测方案"],2,"网页通过或失败都不能当作真机结果。",false]
];
const review=[
 ["范围与证据","至少 6 条候选 C 冒烟记录，有构建、环境、执行状态；实际与未测严格分开。","scope"],
 ["缺陷复现","两单均有最短复现、明确数值对比、频率和可追踪的证据；没有把假设写成根因。","report"],
 ["分诊与回归","给两单严重度、优先级和理由，用候选包说明需复测什么，且不提前关闭。","triage"],
 ["发布交接","报告能核对通过/失败/阻塞/未测，列出风险、暂缓理由和下一位要做什么。","handoff"]
];
let attempt=read("qa-exam-v2",null), ticker=0;
function persistExam(){return save("qa-exam-v2",attempt);}
function timer(){const t=$("examClock");if(!t||!attempt)return;const seconds=Math.max(0,Math.ceil((attempt.started+75*60000-Date.now())/1000));t.textContent=seconds?pad(Math.floor(seconds/60))+":"+pad(seconds%60):"已到时 · 仍可交卷复盘";}
function renderExam(){
 if(!attempt)return;
 $("examBody").hidden=false;$("startExam").hidden=true;
 const done=Boolean(attempt.result), d=attempt.draft??{};
 $("examBody").innerHTML='<div class="build-brief"><strong>构建 1.2-C · 模拟发布变更票</strong><p>'+esc(briefs.c)+' 已购道具正确恢复和奖励不重复发放是本次发布门槛。</p><div class="buttons"><button id="examBuild">接包 · 候选 C</button><a href="#desk">前往工单台</a><span id="examClock" class="tag"></span></div></div><form id="examForm"><h3>客观结果 · 60 分</h3>'+examItems.map(([q,options],i)=>'<fieldset '+(done?"disabled":"")+'><legend>'+esc(q)+'</legend>'+options.map((o,j)=>'<label class="exam-option"><input type="radio" name="q'+i+'" value="'+j+'" '+(String(d["q"+i]??"")===String(j)?"checked":"")+' required> '+esc(o)+'</label>').join("")+'</fieldset>').join("")+'<h3>人工自评 · 40 分</h3><p class="muted">先打开工单台逐项对证据。每项完全做到给 10 分，部分完成给 5 分，没做给 0 分。</p><div class="field-grid">'+review.map(([title,desc,key])=>'<div class="wide rubric-line"><p><strong>'+esc(title)+'</strong>：'+esc(desc)+'</p>'+fld([key,title+"自评分",[["0","0 分"],["5","5 分"],["10","10 分"]]],d)+'</div>').join("")+'</div>'+(done?"":'<p><button class="primary">交卷并查看复盘</button></p>')+'</form><div id="examResult" aria-live="polite"></div>';
 $("examBuild").onclick=()=>{selectBuild("c");window.openLabTab?.("runner");location.hash="lab";};
 const form=$("examForm");form.addEventListener("change",()=>{if(!done){attempt.draft=Object.fromEntries(new FormData(form));persistExam();}});if(done)form.querySelectorAll("select").forEach(s=>s.disabled=true);
 form.onsubmit=e=>{e.preventDefault();if(done)return;const answers=Object.fromEntries(new FormData(form));const feedback=examItems.map((x,i)=>Number(answers["q"+i])===x[2]);
 const objective=feedback.filter(Boolean).length*10,self=review.reduce((n,x)=>n+Number(answers[x[2]]||0),0);
 const latestDesk=loadDesk();
 const proof={cases:latestDesk.cases.filter(x=>x.build==="c"&&["pass","fail"].includes(x.result)&&x.env!=="仅设计").length,bugs:latestDesk.bugs.filter(x=>x.build==="c"&&x.env!=="仅设计").length,handoff:latestDesk.handoff.filter(x=>x.build==="c").length};
 const timely=Date.now()<=attempt.started+75*60000, gates=examItems.every((x,i)=>!x[4]||feedback[i]);
 attempt.draft=answers;attempt.result={feedback,objective,self,proof,timely,gates,pass:objective+self>=80&&gates&&timely&&proof.cases>=6&&proof.bugs>=2&&proof.handoff>=1};persistExam();renderExam();$("examResult").scrollIntoView({block:"start"});};
 if(done){
  const r=attempt.result;
  $("examResult").innerHTML='<div class="pass"><strong>'+(r.pass?"达到站内训练基准":"尚未达到站内训练基准")+'</strong><p>客观 '+r.objective+'/60 · 自评 '+r.self+'/40 · 总分 '+(r.objective+r.self)+'/100</p><p>关键题 '+(r.gates?"通过":"需补练")+'；限时 '+(r.timely?"通过":"超时")+'；候选 C：冒烟 '+r.proof.cases+'/6，工单 '+r.proof.bugs+'/2，交接 '+r.proof.handoff+'/1。</p><ol>'+examItems.map((x,i)=>'<li>'+(r.feedback[i]?"正确：":"补练：")+esc(x[3])+'</li>').join("")+'</ol><button id="tryAgain">开始复练</button></div>';
  $("tryAgain").onclick=()=>{attempt={started:Date.now(),draft:{}};persistExam();renderExam();};
 }
 clearInterval(ticker);timer();if(!done)ticker=setInterval(timer,1000);
}
$("startExam").onclick=()=>{if(attempt)return;attempt={started:Date.now(),draft:{}};persistExam();renderExam();};
renderExam();
})();
