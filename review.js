(function(root){
"use strict";
const fields=[
 ["openBalance","开局 · 账户余额",0,"balance"],
 ["openCoins","开局 · 本局币",0,"coins"],
 ["openHp","开局 · 生命",0,"hp"],
 ["pickupBalance","拾币后 · 账户余额",1,"balance"],
 ["pickupCoins","拾币后 · 本局币",1,"coins"],
 ["settleHp","第三次撞击后 · 生命",2,"hp"],
 ["settleMode","第三次撞击后 · 状态",2,"mode"],
 ["restartBalance","重开 · 账户余额",3,"balance"],
 ["restartCoins","重开 · 本局币",3,"coins"],
 ["restartHp","重开 · 生命",3,"hp"],
 ["restartDistance","重开 · 距离（米）",3,"distance"]
];
function grade(values,trace){
 const verified=Array.isArray(trace)&&trace.length===4&&fields.every(([, ,i,k])=>trace[i]?.[k]!==undefined);
 if(!verified)return {verified:false,rows:[],matches:0};
 const start=trace[0].balance;
 const spec={openBalance:start,openCoins:0,openHp:3,pickupBalance:start+1,pickupCoins:1,settleHp:0,settleMode:"结算",restartBalance:start+1,restartCoins:0,restartHp:3,restartDistance:0};
 const rows=fields.map(([id,label,i,k])=>{
  const entered=String(values[id]??"").trim(),actual=trace[i][k],expected=spec[id];
  const matches=(k==="mode"?entered===actual:/^\d+$/.test(entered)&&Number(entered)===actual);
  return {id,label,entered,actual,expected,matches,buildMatches:actual===expected};
 });
 return {verified:true,rows,matches:rows.filter(r=>r.matches).length};
}
function advance(previous, action, result, state){
 const stateFields={mode:state.mode,hp:state.hp,coins:state.coins,balance:state.balance,distance:state.distance};
 const first=["开始 / 重开","新一局"], pickup=["拾取金币","获得 1 币"];
 if(action===first[0]&&result===first[1])return previous.length===3?[...previous,stateFields]:[stateFields];
 if(action==="清空训练数据"||action==="设置测试余额"||action==="设置余额"||action==="购买道具"||action==="版本切换")return [];
 if(previous.length===4)return previous;
 if(previous.length===1&&action===pickup[0]&&result===pickup[1])return [...previous,stateFields];
 if(previous.length===2&&action===pickup[0]&&result===pickup[1])return [];
 if(previous.length===2&&action==="撞障碍"&&state.mode==="结算"&&result==="生命 -1")return [...previous,stateFields];
 return previous;
}
const api={fields,grade,advance};if(typeof module!=="undefined")module.exports=api;else root.BaselineReview=api;
})(globalThis);

