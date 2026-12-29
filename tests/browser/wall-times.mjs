// Checks the wall's on/off times, waking by touch, turning to fit the screen, and its health log.
// The clock is faked, so weather shows as unavailable here. That is expected.
import {spawn} from 'node:child_process';import fs from 'node:fs';
const dir=process.env.SC,p=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=9392','--user-data-dir='+dir+'/cw-'+Date.now(),'about:blank'],{stdio:'ignore'});
const S=ms=>new Promise(r=>setTimeout(r,ms));let l;for(let i=0;i<50&&!l;i++){await S(150);try{l=await (await fetch('http://127.0.0.1:9392/json')).json()}catch{}}
const ws=new WebSocket(l.find(x=>x.type=='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const w={},errs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method=='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.exception?.description);if(m.method=='Runtime.consoleAPICalled'&&m.params.type=='error')errs.push(m.params.args.map(a=>a.value).join(' '));w[m.id]?.(m.result)};
const c=(method,params={})=>new Promise(r=>{w[++id]=r;ws.send(JSON.stringify({id,method,params}))}),J=async e=>(await c('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true})).result.value;
let fails=0;const T=(n,a,b)=>{const ok=JSON.stringify(a)===JSON.stringify(b);if(!ok)fails++;console.log(ok?'ok  ':'FAIL',n,ok?'':JSON.stringify(a)+' wanted '+JSON.stringify(b))};
const shot=async n=>fs.writeFileSync(dir+'/'+n,Buffer.from((await c('Page.captureScreenshot')).data,'base64'));
await c('Runtime.enable');await c('Page.enable');let sid;
const open=async(url,W,H,h,m)=>{if(sid)await c('Page.removeScriptToEvaluateOnNewDocument',{identifier:sid});const src=`{const R=Date,o=new R(2027,0,14,${h},${m}).getTime()-R.now();globalThis.__o=o;globalThis.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+globalThis.__o)}static now(){return R.now()+globalThis.__o}}}`;sid=(await c('Page.addScriptToEvaluateOnNewDocument',{source:src})).identifier;await c('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile:false});await c('Page.navigate',{url:'http://127.0.0.1:'+(process.env.PORT||4173)+url});await S(1300)};
const shown=()=>J(`!!document.querySelector('.wall')`),tap=()=>J(`document.querySelector('#root button').click()`);
try{
await open('/wall',1920,1080,10,20);T('off at 10:20',await shown(),false);await shot('t-off.png');await tap();await S(200);T('touch wakes it',await shown(),true);await J('__o+=9*6e4');await S(1300);T('still on after 9 min',await shown(),true);await J('__o+=2*6e4');await S(1300);T('off again after 11 min',await shown(),false);
await J('__o+=(17*60+30-631)*6e4');await S(1300);T('on by itself at 17:30',await shown(),true);
T('fills a turned full HD screen',await J(`(()=>{const r=document.querySelector('.wall').getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)})()`),[0,0,1920,1080]);
await tap();await S(200);T('panel',await J(`document.querySelector('h2')&&[...document.querySelectorAll('h2')].some(e=>e.textContent=='Wall test')`),true);
const log=await J(`JSON.parse(localStorage['wall-test-log']).map(e=>e.what)`);T('log has wake, on, off, pause',['Woken by touch','Wall on','Wall off'].every(x=>log.includes(x))&&log.some(x=>x.startsWith('Paused for')),true);await shot('t-panel.png');
await J(`[...document.querySelectorAll('button')].find(b=>b.textContent=='Turn').click()`);await S(200);T('turn is remembered',await J(`localStorage['wall-rotation']`),'270');
await open('/wall?on=always&rotate=90',1920,1080,10,20);await S(6000);await shot('t-wall-l.png');
T('nothing spills',await J(`[...document.querySelectorAll('.calendar,.todos,.weather,.trains')].filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map(e=>e.className)`),[]);
const m0=await J('performance.memory.usedJSHeapSize');const f=await J(`new Promise(r=>{let n=0,s=performance.now();const g=t=>{n++;t-s<3000?requestAnimationFrame(g):r(Math.round(n/3))};requestAnimationFrame(g)})`);console.log('     frames a second',f,'memory MB',Math.round(m0/1e6));
await open('/wall?on=always&rotate=0',1080,1920,10,20);await S(5000);await shot('t-wall-p.png');await open('/',390,844,10,20);T('phone page',await J(`document.querySelector('h1').textContent`),'Who is using this phone?');
await open('/wall?on=always&rotate=0',1080,1920,3,0);T('fine at 3am',await shown(),true);
}catch(e){fails++;console.log('STOPPED:',e.message)}
console.log('errors',errs,'fails',fails);p.kill();process.exit(fails||errs.length?1:0)
