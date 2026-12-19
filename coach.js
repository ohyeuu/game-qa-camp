"use strict";
const COACH_QUIZ=[
 ["1. 写事实，不猜原因","你按了一次「开始」，屏幕仍停在菜单。没有开发日志。","点「开始」后仍在菜单，没有进入关卡。","肯定是加载代码写错了。","第 1 句写的是实际看到的现象。第 2 句把还没验证的原因说成了事实。"],
 ["2. 写影响，不夸大","同一个问题只在你的一台 Windows 电脑上复现，试了 3 次都发生。","所有玩家都进不了游戏。","在这台 Windows 电脑上，3 次都没能进入关卡；其他设备未测。","第 2 句既说清玩家做不了什么，也说清结论适用的范围。只测一台，不能说所有玩家都受影响。"],
 ["3. 说清为什么先测","只够先查一个问题：A 是重开后余额变 0（目前没找到恢复办法）；B 是商店错一个字，购买正常。","先确认 A：它可能让玩家丢掉已获得的币，目前没找到恢复办法。","先确认 B：错字一眼能看出来。","优先查 A 是因为损失更大，且暂未找到绕开或恢复的方法。是否先修仍需结合复现范围和团队安排。"]
];
const COACH_FIELDS=[
 ["fact","1. 怎么触发，实际发生了什么？","保持具体。例如「点恢复后，按跳跃键三次，角色都没跳」。"],
 ["impact","2. 影响谁，玩家做不了什么？","只写你知道的范围；没测其他设备，就不要写「所有玩家」。"],
 ["workaround","3. 有别的办法继续吗？","可以写「重开可恢复，但会失去本局进度」或「还没验证能不能恢复」。"],
 ["reason","4. 你建议先确认哪项，为什么？","说具体代价，例如「这会让玩家丢掉本局进度，比结算页错字更值得先查」。"]
];
function setupCoach(){
 const view=document.getElementById("coach"); if(!view)return;
 const answers=read("coach-choice-v1",{});
 const expected=[0,1,0];
 const qHost=view.querySelector("#coachQuestions"), dHost=view.querySelector("#coachDraft");
 COACH_QUIZ.forEach(([title,scenario,...opts],i)=>{
  const group=document.createElement("fieldset"),name="coach-q"+i;
  group.innerHTML='<legend></legend><p></p><div class="coach-options"></div><p class="coach-response" role="status"></p>';
  group.querySelector("legend").textContent=title;group.querySelector("p").textContent=scenario;
  const status=group.querySelector('[role="status"]');
  const show=choice=>{status.textContent=(choice===expected[i]?"选对了。":"再对照一下。")+opts[2];};
  opts.slice(0,2).forEach((op,j)=>{
   const label=document.createElement("label"), input=document.createElement("input");
   input.type="radio";input.name=name;input.value=String(j);
   label.append(input,document.createTextNode(op));group.querySelector(".coach-options").append(label);
   if(answers[i]===j){input.checked=true;show(j);}
   input.onchange=()=>{answers[i]=j;save("coach-choice-v1",answers);show(j);};
  });
  qHost.append(group);
 });
 const draft=read("coach-draft-v1",{});
 COACH_FIELDS.forEach(([id,label,placeholder])=>{
  const l=document.createElement("label"),t=document.createElement("textarea");
  l.textContent=label;l.htmlFor="coach-"+id;t.id=l.htmlFor;t.placeholder=placeholder;t.maxLength=600;t.value=draft[id]??"";
  t.oninput=()=>{draft[id]=t.value;save("coach-draft-v1",draft);view.querySelector("#coachDraftFeedback").textContent="";};
  dHost.append(l,t);
 });
 view.querySelector("#coachCheck").onclick=()=>{
  const missing=COACH_FIELDS.filter(([id])=>!draft[id]?.trim()).map(([,label])=>label);
  view.querySelector("#coachDraftFeedback").textContent=missing.length?"还缺："+missing.join("、"):"四项都填了。再自查：只写已知范围了吗？把可恢复误写成无法恢复了吗？为什么比错字更优先？网站只检查漏项，不判断你的理由质量。可展开参考写法。";
 };
}
setupCoach();
