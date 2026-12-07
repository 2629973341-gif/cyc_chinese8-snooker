"use strict";
const crypto=require('node:crypto');
function createCommunity({db,save,modes,stats,roomMembers,settled,streams,event,now=()=>Date.now()}){
 let last=now(),active=new Map(),lastSave=last,dirty=false;
 function tick(){const time=now(),elapsed=Math.max(0,Math.min(30000,time-last));let changed=false;
  for(const [uid,mode]of active){const user=db.users.find(u=>u.id===uid);if(user){user.playtime||={};user.playtime[mode]=(user.playtime[mode]||0)+elapsed;changed=true;}}
  active=new Map();for(const room of db.rooms){if(room.status!=='STARTED'||settled(room).done)continue;for(const uid of roomMembers(room))if(streams.get(uid)?.size)active.set(uid,room.mode);}
  last=time;if(changed)dirty=true;if(dirty&&time-lastSave>=60000){save();lastSave=time;dirty=false;}return changed;
 }
 const timer=setInterval(tick,10000);timer.unref();
 const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
 function profile(user){tick();const own=stats(user);const games=modes.map(mode=>{
   const ranking=db.users.map(u=>({id:u.id,username:u.username,...stats(u)[mode]})).sort((a,b)=>b.wins-a.wins||a.losses-b.losses||(b.wins/(b.wins+b.losses)||0)-(a.wins/(a.wins+a.losses)||0)||a.username.localeCompare(b.username,'zh-CN'));
   return{mode,...own[mode],milliseconds:Math.floor(user.playtime?.[mode]||0),rank:own[mode].wins+own[mode].losses+own[mode].draws?ranking.findIndex(p=>p.id===user.id)+1:null};
  });return{username:user.username,nickname:user.nickname||user.username,createdAt:user.createdAt,games,totalMilliseconds:games.reduce((a,g)=>a+g.milliseconds,0),note:'时长从本功能上线后开始记录，仅累计保持在线且未结束的对局；等待房间和离线时间不计入。'};
 }
 const recent=new Map();
 async function handle(req,url,user,body){
  if(url.pathname==='/api/community/profile'){
   if(req.method==='PATCH'){const data=await body(req),name=typeof data.nickname==='string'?data.nickname.trim():'';if(!name||[...name].length>24||/[\x00-\x1f]/.test(name))fail('昵称应为1至24个可见字符');user.nickname=name;save();event(user.id,{type:'PROFILE_UPDATED'});}
   else if(req.method!=='GET')fail('不支持的请求方式',405);
   return profile(user);
  }
  const match=url.pathname.match(/^\/api\/community\/messages\/([^/]+)$/);if(!match)fail('接口不存在',404);
  const friend=db.users.find(u=>u.id===match[1]);if(!friend||!user.friends.includes(friend.id))fail('仅支持与好友私信',403);
  db.messages||=[];
  if(req.method==='GET'){
   const messages=db.messages.filter(m=>m.from===user.id&&m.to===friend.id||m.from===friend.id&&m.to===user.id).slice(-100);return{friend:{id:friend.id,nickname:friend.nickname||friend.username},messages};
  }
  if(req.method!=='POST')fail('不支持的请求方式',405);
  const data=await body(req),text=typeof data.text==='string'?data.text.trim():'';
  if(!text||[...text].length>1000)fail('消息应为1至1000字');
  const time=now(),times=(recent.get(user.id)||[]).filter(t=>t>time-60000);if(times.length>=30)fail('发送过于频繁，请稍后重试',429);
  const message={id:crypto.randomUUID(),from:user.id,to:friend.id,text,createdAt:new Date(time).toISOString()};
  times.push(time);recent.set(user.id,times);db.messages.push(message);
  save();event(friend.id,{type:'DIRECT_MESSAGE',message});event(user.id,{type:'DIRECT_MESSAGE',message});return{message};
 }
 return{tick,profile,handle,close:()=>clearInterval(timer)};
}
module.exports={createCommunity};
