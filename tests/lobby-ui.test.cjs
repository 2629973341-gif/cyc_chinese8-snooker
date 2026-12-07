const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const R=require('../study/reference');
const Cpp=require('../study/cpp');
const Acm=require('../study/acm');
const browser=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].find(p=>fs.existsSync(p));
const pause=ms=>new Promise(r=>setTimeout(r,ms));
test('登录大厅：素材、显隐、注册登录、错误反馈及响应式',{skip:process.env.LOBBY_BROWSER_TEST!=='1'||!browser||typeof WebSocket==='undefined',timeout:40000},async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'study-ui-')),profile=path.join(temp,'chrome'),root=path.join(__dirname,'..'),port=24000+crypto.randomInt(1000),token=crypto.randomBytes(32).toString('hex');let runnerReady=true,posts=0;
 const worker=http.createServer(async(req,res)=>{res.setHeader('content-type','application/json');if(req.headers.authorization!=='Bearer '+token){res.writeHead(401);res.end('{}');return;}if(req.url==='/health'){res.end(JSON.stringify({ready:runnerReady,message:'测试环境关闭'}));return;}let raw='';for await(const c of req)raw+=c;const p=JSON.parse(raw);posts++;res.end(JSON.stringify({status:'OK',runs:p.inputs.map(input=>({status:'OK',stdout:JSON.stringify(R.solve(1,JSON.parse(input.trim())))+'\n',stderr:'',timeMs:12}))}));});
 await new Promise(r=>worker.listen(0,'127.0.0.1',r));
 const app=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DB_FILE:path.join(temp,'db.json'),STUDY_RUNNER_TOKEN:token,STUDY_RUNNER_URL:`http://127.0.0.1:${worker.address().port}`},stdio:['ignore','pipe','pipe']});
 const appExit=new Promise(r=>app.once('exit',r));let browserChild,socket,browserExit;
 t.after(async()=>{socket?.close();browserChild?.kill();if(browserExit)await Promise.race([browserExit,pause(2000)]);app.kill();await appExit;worker.closeAllConnections();await new Promise(r=>worker.close(r));try{fs.rmSync(temp,{recursive:true,force:true,maxRetries:2,retryDelay:100});}catch{}});
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('app startup timeout')),5000);app.stdout.on('data',b=>{if(String(b).includes('running')){clearTimeout(timer);resolve();}});app.once('exit',()=>reject(Error('app exited')));});
 browserChild=spawn(browser,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});browserExit=new Promise(r=>browserChild.once('exit',r));
 const endpoint=await new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('browser startup timeout '+out.slice(-500))),10000);browserChild.stderr.on('data',b=>{out+=b;const m=out.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m){clearTimeout(timer);resolve(m[1]);}});});
 socket=new WebSocket(endpoint);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 let seq=0;const pending=new Map(),errors=[];
 socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);};
 function call(method,params={},sessionId){return new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>reject(Error('CDP '+method)),6000);pending.set(id,{resolve:x=>{clearTimeout(timer);resolve(x);},reject:e=>{clearTimeout(timer);reject(e);}});socket.send(JSON.stringify({id,method,params,sessionId}));});}
 const target=await call('Target.createTarget',{url:'about:blank'}),session=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
 const command=(method,params)=>call(method,params,session),evaluate=async expression=>{const r=await command('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 async function until(expression){for(let i=0;i<120;i++){if(await evaluate(expression))return;await pause(40);}throw Error('timeout '+expression);}
 await command('Runtime.enable');await command('Page.enable');await command('Emulation.setDeviceMetricsOverride',{width:1536,height:960,deviceScaleFactor:1,mobile:false});

 await command('Page.navigate',{url:`http://127.0.0.1:${port}/lobby.html`});await until('document.querySelector("#togglePassword")!==null && typeof authMode!=="undefined"');
 for(const asset of ['/lobby-theme.css','/lobby-appearance.js','/symbolAndOthers/BIAOZHI.png','/symbolAndOthers/041e2c63-f63d-4d0a-adb8-a6b9febe70da.png']){const res=await fetch(`http://127.0.0.1:${port}`+asset);assert.equal(res.status,200);if(asset.endsWith('.png'))assert.equal(res.headers.get('content-type'),'image/png');}
 await until('document.querySelector(".site-brand img").naturalWidth>0');
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".site-header")).height'),'64px');
 assert.ok(await evaluate('document.querySelector(".auth-card").getBoundingClientRect().width<=480'));
 await evaluate('document.querySelector("#password").value="123456";document.querySelector("#togglePassword").click()');
 assert.equal(await evaluate('document.querySelector("#password").type'),'text');
 await evaluate('document.querySelector("#togglePassword").click()');assert.equal(await evaluate('document.querySelector("#password").type'),'password');
 await evaluate('document.querySelector("[data-auth=register]").click()');assert.equal(await evaluate('authMode'),'register');
 assert.equal(await evaluate('document.querySelector("#password").autocomplete'),'new-password');
 await evaluate('document.querySelector("#username").value="lobbytest";document.querySelector("#authForm").requestSubmit()');
 await until('!document.querySelector("#app").classList.contains("hidden")');
 assert.equal(await evaluate('document.querySelector("#meName").textContent'),'lobbytest');
 await until('typeof hubTab!=="undefined" && document.querySelectorAll("[data-game]").length===7');
 await evaluate('document.querySelector("[data-game=GO]").click()');assert.equal(await evaluate('document.querySelector("#createMode").value'),'GO');
 await evaluate('document.querySelector("[data-game=MAHJONG]").click()');assert.equal(await evaluate('document.querySelector("#createMode").value'),'MAHJONG');
 await evaluate('document.querySelector("[data-section=profile]").click()');await until('hubProfile!==null');assert.equal(await evaluate('document.querySelectorAll(".profile-game").length'),7);
 await evaluate('document.querySelector("#nickname").value="蓝色玩家";document.querySelector("#nicknameForm").requestSubmit()');await until('document.querySelector("#profileName").textContent==="蓝色玩家"');
 assert.equal(await evaluate('hubProfile.username'),'lobbytest');
 await evaluate('document.querySelector("[data-section=study]").click()');assert.ok(await evaluate('!document.querySelector(".hub-study").hidden'));
 await evaluate('document.querySelector("[data-section=games]").click();document.querySelector(".friend-toggle").click()');assert.ok(await evaluate('!document.querySelector("#friendDrawer").hidden'));await evaluate('document.querySelector("#closeFriends").click()');
 if(process.env.LOBBY_SCREENSHOTS==='1'){await pause(250);const shot=await command('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(root,'.tmp-hub-games.png'),Buffer.from(shot.data,'base64'));}
 await until('document.querySelector(".bgm-dock")!==null');
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".bgm-dock")).color'),'rgb(30, 41, 59)');
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".hub-nav>button")).fontSize'),'22px');
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".game-library button")).fontSize'),'18px');
 assert.ok(await evaluate('document.querySelector(".hub-layout").contains(document.querySelector(".game-library"))'));
 assert.ok(await evaluate('document.body.classList.contains("hub-active")'));
 assert.equal(await evaluate('getComputedStyle(document.querySelector("#gameLaunch")).backgroundColor'),'rgba(0, 0, 0, 0)');
 await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'));
 await evaluate('document.querySelector("#logout").click()');await until('document.querySelector("#auth") && !document.querySelector("#auth").classList.contains("hidden") && typeof authMode!=="undefined"');
 await evaluate('document.querySelector("#username").value="lobbytest";document.querySelector("#password").value="wrongpass";document.querySelector("#authForm").requestSubmit()');await until('document.querySelector("#authError").textContent.length>0');
 await evaluate('document.querySelector("#password").value="123456";document.querySelector("#authForm").requestSubmit()');await until('!document.querySelector("#app").classList.contains("hidden")');
 await evaluate('document.querySelector("#logout").click()');await until('document.querySelector("#authForm") && typeof authMode!=="undefined" && !document.querySelector("#auth").classList.contains("hidden")');
 assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'));
 if(process.env.LOBBY_SCREENSHOTS==='1'){await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await pause(300);const shot=await command('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(root,'.tmp-lobby-auth.png'),Buffer.from(shot.data,'base64'));}
 assert.deepEqual(errors,[]);
});

