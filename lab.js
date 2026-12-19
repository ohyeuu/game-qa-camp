(function(root){
const labels={start:"开始 / 重开",step:"前进 1 m",step25:"前进 25 m",coin:"拾取金币",hit:"撞障碍",pause:"暂停 / 恢复",buy:"购买道具"};
const fresh=(balance=0,items=0)=>({mode:"待开始",distance:0,speed:10,hp:3,coins:0,balance,items});
const persisted=(s,build)=>({balance:s.balance,items:build==="c"?0:s.items});
function move(s,action,build,online){
 if(action==="start"){const old=s.speed;Object.assign(s,fresh(s.balance,s.items),{mode:"运行中"});if(build==="a")s.speed=old;return "新一局";}
 if(action==="buy"){
  if(!online)return "购买失败：模拟断线";
  if(s.balance<10||(build==="b"&&s.balance===10))return "购买失败：余额不足";
  s.balance-=10;s.items++;return "购买成功";
 }
 if(action==="pause"){
  if(s.mode==="运行中")s.mode="暂停";
  else if(s.mode==="暂停")s.mode="运行中";
  else return "当前状态不能暂停 / 恢复";
  return s.mode;
 }
 if(s.mode!=="运行中"&&!(s.mode==="暂停"&&build==="a"&&action==="coin"))return "当前状态不允许该操作";
 if(action==="step"||action==="step25"){
  const next=s.distance+(action==="step"?1:25);
  const bucket=d=>Math.floor((build==="a"?Math.max(0,d-1):d)/25);
  s.speed=+(s.speed+(bucket(next)-bucket(s.distance))*.2).toFixed(1);s.distance=next;return "已前进";
 }
 if(action==="coin"){s.coins++;s.balance++;if(build==="c"&&s.coins>=3){s.balance+=2;return "获得 1 币，发放里程奖励";}return "获得 1 币";}
 if(action==="hit"){s.hp--;if(s.hp===0)s.mode="结算";return "生命 -1";}
 return "未知操作";
}
function checks(build){
 const rows=[], t=(title,value,expected)=>rows.push({title,value,expected,ok:value===expected});
 let s=fresh(10); const a=(op,net=true)=>move(s,op,build,net);
 a("start");a("step25");t("25m 精确加速",s.speed,10.2);
 a("pause");a("coin");t("暂停不可拾币",s.coins,0);a("step");t("暂停不可移动",s.distance,25);a("pause");a("step");a("start");t("重开速度归零到初始值",s.speed,10);
 for(let i=0;i<3;i++)a("hit");t("生命归零进入结算",s.mode,"结算");a("step");t("结算不可移动",s.distance,0);
 s=fresh(10);a("buy",false);t("断线不扣款",s.balance,10);a("buy");t("正好 10 币可以购买",s.balance,0);t("购买发放 1 个道具",s.items,1);s=fresh(9);a("buy");t("余额不足不发放",s.items,0);
 return rows;
}
const api={labels,fresh,move,checks,persisted};if(typeof module!=="undefined") module.exports=api;else root.GameLab=api;
})(globalThis);
