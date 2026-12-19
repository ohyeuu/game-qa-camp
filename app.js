const $=id=>document.getElementById(id), prefix="qa-camp-v1/";
const pad=n=>String(n).padStart(2,"0");let day=1;
const temporaryStorage = new Map();
function read(k,f){if(temporaryStorage.has(k))return temporaryStorage.get(k);try{return JSON.parse(localStorage.getItem(prefix+k))??f;}catch{return f;}}
function save(k,v){try{localStorage.setItem(prefix+k,JSON.stringify(v));temporaryStorage.delete(k);return true;}catch{temporaryStorage.set(k,v);return false;}}
const build=$("build"), online=$("online");let state, logs=read("runlog",[]);
const versions={stable:"稳定版",a:"待测版 A",b:"候选版 B",c:"验收候选 C"};
const briefs={stable:"构建 1.0 · 对照组：以这版确认正常的跑酷、暂停和经济行为。",a:"构建 1.1-A · 调整计步与状态切换。改动说明不保证正确，先冒烟。",b:"构建 1.1-B · 声称修正 A 的距离边界、暂停和重开；商店亦有改动，需邻近回归。",c:"构建 1.2-C · 新增单局拾币奖励。本局第 3 枚额外发 2 总币，每局仅一次；其余拾币仅 +1。已购买道具刷新后仍应保留。"};
function paint(){
 $("stats").innerHTML=[["状态",state.mode],["距离",state.distance+" m"],["速度",state.speed.toFixed(1)],["生命",state.hp],["本局币",state.coins],["账户余额",state.balance],["已购道具",state.items]].map(([label,val])=>"<div><small>"+label+"</small><strong>"+val+"</strong></div>").join("");
 $("runner").style.setProperty("--step",Math.min(80,state.distance));
 $("log").textContent=logs.length?logs.slice(-14).join("\n"):"操作后会在这里显示证据日志。";
}
function loadLab(){const data=read("lab-"+build.value,{});state=GameLab.fresh(data.balance??0,data.items??0);$("checks").hidden=true;$("buildBrief").textContent=briefs[build.value];$("balance").value="";$("runChecks").disabled=build.value==="c";paint();}
function record(action,result,before=null){
 const stamp=new Date().toLocaleTimeString("zh-CN",{hour12:false});
 logs.push(stamp+" | "+versions[build.value]+" | "+action+" | "+result+" | "+state.mode+" "+state.distance+"m 速"+state.speed+" HP"+state.hp+" 局币"+state.coins+" 余额"+state.balance+" 道具"+state.items+" "+(online.checked?"在线":"断线"));
 logs=logs.slice(-250);save("runlog",logs);$("labmsg").textContent=result;paint();document.dispatchEvent(new CustomEvent("qa:lab",{detail:{action,result,version:build.value,state:{...state},before,online:online.checked}}));
}
function persist(){return save("lab-"+build.value,GameLab.persisted(state,build.value));}
$("actions").addEventListener("click",e=>{const action=e.target.closest("[data-do]")?.dataset.do;if(!action)return;const before={...state};const result=GameLab.move(state,action,build.value,online.checked);persist();record(GameLab.labels[action],result,before);});
const jumpBox=document.createElement("div");
jumpBox.className="data-controls";
jumpBox.innerHTML='<label>前进到指定距离（m） <input id="targetDistance" type="number" min="1" max="999" placeholder="如 24"></label><button type="button" id="moveTo">逐米执行</button>';
$("actions").after(jumpBox);
$("moveTo").onclick=()=>{
 const target=$("targetDistance").valueAsNumber;
 if(state.mode!=="运行中"||!Number.isInteger(target)||target<=state.distance||target>999){$("labmsg").textContent="请先进入运行状态，再填大于当前距离且不超过 999 的整数。";return;}
 const before={...state};
 for(let meters=target-before.distance;meters>0;meters--)GameLab.move(state,"step",build.value,online.checked);
 persist();record("前进到指定距离","逐米前进 "+(target-before.distance)+" m",before);
};
build.onchange=()=>{save("version",build.value);loadLab();record("版本切换","当前版本 "+versions[build.value]);};
function selectBuild(key){if(build.value!==key){build.value=key;build.onchange();}}
online.onchange=()=>record("网络状态切换",online.checked?"模拟联网":"模拟断线");
$("setBalance").onclick=()=>{const n=$("balance").valueAsNumber;if(!Number.isInteger(n)||n<0||n>999){$("labmsg").textContent="请输入 0 到 999 的整数。";return;}state.balance=n;$("balance").value="";persist();record("设置测试余额","余额设为 "+n);};
$("clearLab").onclick=()=>{state=GameLab.fresh();persist();logs=[];$("checks").hidden=true;record("清空训练数据","仅重置当前版本；不影响课程进度");};
$("runChecks").onclick=()=>{const rows=GameLab.checks(build.value),passed=rows.filter(x=>x.ok).length;const target=$("checks");target.hidden=false;target.textContent=versions[build.value]+"：通过 "+passed+" / "+rows.length+"\n"+rows.map(r=>(r.ok?"通过":"失败")+" | "+r.title+" | 预期："+r.expected+"；实际："+r.value).join("\n");};
$("copyLog").onclick=()=>download("训练场操作日志.txt",logs.join("\n")||"暂无记录。");
const remembered=read("version","stable");if(versions[remembered])build.value=remembered;loadLab();
function download(name,data){const url=URL.createObjectURL(new Blob(["\uFEFF",data],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const templates=[
 ["测试计划","定义版本、范围、优先级与退出标准。","项目／版本：\n目标：\n环境与数据：\n范围／不测范围：\n模块与风险（影响、概率、优先级）：\n冒烟与回归安排：\n进入／退出标准：\n证据存放位置："],
 ["测试用例表","可用 Excel 打开，含一行完整示例。","ID,需求ID,模块,优先级,前置条件,步骤,预期,实际,状态,版本,证据\nRUN-01,RUN-02,加速,P1,开局距离为0,前进25m,速度为10.2,,,稳定版,","csv"],
 ["缺陷报告","包含最短复现路径与证据。","标题：[模块] 条件下出现的结果\n发现版本／环境：\n前置条件：\n最短步骤：\n预期：\n实际：\n复现次数／尝试次数：\n严重度／优先级与理由：\n证据：\n绕行方式："],
 ["探索记录","一轮探索的范围、假设和疑点。","测试任务：\n版本／环境：\n限定时间：\n试过的组合：\n观察：\n证据：\n已确认缺陷：\n待确认问题／未覆盖："],
 ["测试总结","复测、回归、剩余风险和发布建议。","项目／候选版本：\n范围／环境：\n计划用例数：\n通过／失败／阻塞／未执行：\n关键缺陷及证据：\n复测与回归：\n未测范围及风险：\n发布建议与理由：\n下一步："],
 ["上岗验收记录","把自评和客观结果分开记录。","候选构建／环境：\n客观评分 /60：\n范围与证据 /10：\n缺陷复现 /10：\n分诊与回归 /10：\n发布交接 /10：\n关键题是否通过：\n6 条冒烟、2 张独立工单、1 份交接：\n是否限时完成：\n需要找人复核的证据及补练项："]
];
templates.forEach(([name,desc,data,ext])=>{const box=document.createElement("div");box.className="panel";box.innerHTML="<h3>"+name+"</h3><p>"+desc+"</p><button>下载 "+(ext==="csv"?"CSV":"TXT")+"</button>";box.querySelector("button").onclick=()=>download(name+"."+(ext||"txt"),data);$("templates").append(box);});
