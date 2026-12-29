// Drives the phone app in a real Chrome like a person would, then checks the wall shows the same data.
// Run with: npm run test:browser. Uses live weather and trains, so it needs the internet.
import {spawn} from 'node:child_process';import fs from 'node:fs';
const dir=process.env.SC,PORT=process.env.PORT||4173,p=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=9393','--user-data-dir='+dir+'/ce-'+Date.now(),'about:blank'],{stdio:'ignore'});
const S=ms=>new Promise(r=>setTimeout(r,ms));let l;for(let i=0;i<50&&!l;i++){await S(150);try{l=await (await fetch('http://127.0.0.1:9393/json')).json()}catch{}}
const ws=new WebSocket(l.find(x=>x.type=='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const w={},errs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method=='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method=='Runtime.consoleAPICalled'&&m.params.type=='error')errs.push(m.params.args.map(a=>a.value||a.description).join(' ').slice(0,300));w[m.id]?.(m.result)};
const c=(method,params={})=>new Promise(r=>{w[++id]=r;ws.send(JSON.stringify({id,method,params}))}),J=async e=>{const r=await c('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||'eval failed: '+e);return r.result.value};
let fails=0;const T=(n,a,b)=>{const ok=JSON.stringify(a)===JSON.stringify(b);if(!ok)fails++;console.log(ok?'ok  ':'FAIL',n,ok?'':JSON.stringify(a)+' wanted '+JSON.stringify(b))};
const shot=async n=>fs.writeFileSync(dir+'/'+n,Buffer.from((await c('Page.captureScreenshot')).data,'base64'));
await c('Runtime.enable');await c('Page.enable');
const size=(W,H)=>c('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile:W<600});
const go=async u=>{await c('Page.navigate',{url:`http://127.0.0.1:${PORT}${u}`});await S(700)};
const F=`(t,sel='button,a')=>[...document.querySelectorAll(sel)].filter(e=>e.offsetParent!==null||e.getClientRects().length).find(e=>e.textContent.trim()===t||e.getAttribute('aria-label')===t)`;
const click=async(t,sel)=>{const ok=await J(`(()=>{const e=(${F})(${JSON.stringify(t)}${sel?','+JSON.stringify(sel):''});if(!e)return false;e.click();return true})()`);if(!ok)throw new Error('no control: '+t);await S(260)};
const type=async(label,text)=>{const ok=await J(`(()=>{const e=[...document.querySelectorAll('input')].find(i=>i.getAttribute('aria-label')===${JSON.stringify(label)}||i.placeholder===${JSON.stringify(label)}||i.closest('label')?.firstChild?.textContent.trim()===${JSON.stringify(label)});if(!e)return false;e.focus();e.select();return true})()`);if(!ok)throw new Error('no field: '+label);await c('Input.insertText',{text});await S(120)};
const enter=async()=>{for(const type of ['keyDown','keyUp'])await c('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type=='keyDown'?'\r':undefined});await S(260)};
const until=async(f,ms=30000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await S(300)}return false};
const text=()=>J(`document.body.innerText`),has=async t=>(await text()).includes(t);
const wide=()=>J(`document.documentElement.scrollWidth<=innerWidth`);
try{
await size(390,844);await go('/');T('asks who you are',await has('Who is using this phone?'),true);await click('Jaye');T('home opens',await has('Nothing due today'),true);
// to-dos
await go('/#/todos/jaye');await type('New to-do','Clean the bathroom');await click('Today');await enter();await type('New to-do','Fix shelf');await click('No date');await enter();
T('two to-dos, dated one first',await J(`[...document.querySelectorAll('main li')].map(l=>l.innerText.replace(/\\n+/g,' | '))`),['Clean the bathroom | Today','Fix shelf']);
await go('/#/todos/shopping');for(const i of ['Oat milk','Eggs','Rice']){await type('Add an item',i);await enter()}
await go('/#/todos');T('counts',await J(`[...document.querySelectorAll('a')].map(a=>a.innerText.replace(/\\s+/g,' ')).filter(t=>/^\\d|\\d ›$/.test(t))`),['1 Today','3 Shopping','Meldee 0 ›','Jaye 2 ›','Both 0 ›','Shopping 3 ›']);await shot('e-lists.png');
await go('/#/todos/jaye');await click('Tick off Fix shelf');T('tick shows Undo',await has('Undo'),true);await click('Undo');T('undo unticks',await J(`!!(${F})('Tick off Fix shelf')`),true);
await click('Fix shelf');await click('Meldee');await click('Save');T('moved to Meldee',await J(`document.querySelectorAll('main li').length`),1);await shot('e-todos.png');T('to-dos fit the phone',await wide(),true);
// money
await go('/#/money');T('starts settled',await has('You are all settled up'),true);
await click('+ Add expense');await type('What for','Groceries');await type('Cost in pounds','38.40');T('previews the share',await has('Meldee owes you £19.20'),true);await shot('e-add.png');await click('Save');
T('balance after one',await has('Meldee owes you\n£19.20')||await has('£19.20'),true);
await click('+ Add expense');await type('What for','Dinner at Dishoom');await type('Cost in pounds','52');await click('Meldee');await click('Save');
await click('+ Add expense');await type('What for','Trainers');await type('Cost in pounds','62.00');await click('Amounts');await type('Meldee’s share in pounds','42');await click('Save');
T('balance is 19.20 - 26 + 42',await J(`document.querySelector('p b.block')?.textContent`),'£35.20');T('three rows',await J(`document.querySelectorAll('main li').length`),3);await shot('e-money.png');
await click('+ Add expense');await type('What for','Bad');await type('Cost in pounds','12.345');T('refuses a bad amount',await J(`(${F})('Save').disabled`),true);await c('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await S(300);
await click('Settle up');T('settle prefilled',await J(`[...document.querySelectorAll('input')].find(i=>i.closest('label')?.firstChild?.textContent.trim()==='Amount in pounds').value`),'35.20');await click('Record payment');
T('settled',await has('You are all settled up'),true);T('money fits the phone',await wide(),true);
// a long history, put in saved data and taken out again
const kept=await J(`localStorage['hub-data-v1']`);await J(`(()=>{const d=JSON.parse(localStorage['hub-data-v1']);d.money=Array.from({length:8},(_,i)=>({kind:'payment',id:'old'+i,date:'2020-0'+(i+1)+'-01',createdAt:1,from:'jaye',pence:100}));localStorage['hub-data-v1']=JSON.stringify(d);location.reload()})()`);await S(900);
const months=()=>J(`document.querySelectorAll('main section h2').length`);T('six months at first',await months(),6);await click('Show older');T('then the rest',[await months(),await has('Show older')],[8,false]);
await J(`localStorage['hub-data-v1']=${JSON.stringify(kept)};location.reload()`);await S(900);
// calendar
const h=new Date().getHours(),hh=String(Math.min(h+1,22)).padStart(2,'0');
await go('/#/calendar');await click('Add a plan');await type('Plan','Ramen night');await click('Both');await click('Save');
T('plan on the day',await J(`!!(${F})('Ramen night09:00')||[...document.querySelectorAll('button')].some(b=>b.innerText.startsWith('Ramen night'))`),true);
await click('Add a plan');T('new plan has a time',await J(`document.querySelector('[role=switch]').getAttribute('aria-checked')`),'false');await type('Plan','Recycling');await J(`document.querySelector('[role=switch]').click()`);await S(150);await click('Save');T('all-day row',await has('All day'),true);await shot('e-cal.png');T('calendar fits the phone',await wide(),true);
// settings
await go('/#/more');await click('✕','button[aria-label="Remove this time"]').catch(async()=>{await click('Remove this time')});T('one wall time left',await J(`JSON.parse(localStorage['hub-data-v1']).settings.wallTimes.length`),1);await click('Usual times');T('usual times back',await J(`JSON.parse(localStorage['hub-data-v1']).settings.wallTimes`),[{from:450,to:540},{from:1050,to:1140}]);await shot('e-more.png');
await click('+ Add a time');await click('+ Add a time');T('the same time twice shows both',await J(`document.querySelectorAll('input[aria-label=From]').length`),4);await click('Usual times');T('no leftover time on screen',await J(`document.querySelectorAll('input[aria-label=From]').length`),2);
await go('/');T('home shows due to-do',await has('Clean the bathroom'),true);T('home has live weather',await until(async()=>/°/.test(await text())&&!(await has('Weather unavailable'))),true);T('home has live trains',await until(async()=>await has('East Acton')&&!(await has('Live train times paused'))),true);await shot('e-home.png');
T('home keeps them when you come back',await J(`(async()=>{const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const asked=()=>performance.getEntriesByType('resource').filter(e=>!e.name.startsWith(location.origin)).length;const before=asked();location.hash='#/more';await frame();const left=!document.querySelector('[aria-label=Weather]');location.hash='#/';await frame();const t=document.body.innerText;return [left,/°/.test(t),t.includes('unavailable'),asked()-before]})()`),[true,true,false,0]);
// the wall, in the same browser
await size(1080,1920);await go('/wall?on=always&rotate=0');await until(async()=>{const t=await text();return /\d°/.test(t)&&t.includes('East Acton · Central')});const wt=await text();
T('wall shows the to-do',wt.includes('Clean the bathroom'),true);T('wall shows Meldee’s to-do',wt.includes('Fix shelf'),true);T('wall counts shopping',wt.includes('Shopping\n3 items')||wt.includes('3 items'),true);
T('wall shows the plan',wt.includes('Ramen night')&&wt.includes('Recycling'),true);T('wall never shows money',/£|Groceries|Dishoom/.test(wt),false);
T('wall has live weather',/\d°/.test(wt)&&!wt.includes('Weather unavailable'),true);T('wall has live trains',wt.includes('East Acton · Central')&&!wt.includes('Live train times paused'),true);
T('nothing spills on the wall',await J(`[...document.querySelectorAll('.calendar,.todos,.weather,.trains')].filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map(e=>e.className)`),[]);await shot('e-wall.png');
// a change made elsewhere reaches an open wall without reloading
await J(`(()=>{const d=JSON.parse(localStorage['hub-data-v1']);d.todos.push({id:'x1',list:'both',title:'Water the plants',createdAt:Date.now()});const f=document.createElement('iframe');f.src='/';document.body.append(f);return new Promise(r=>f.onload=()=>{f.contentWindow.localStorage.setItem('hub-data-v1',JSON.stringify(d));r(1)})})()`);await S(600);T('wall updates by itself',await has('Water the plants'),true);
}catch(e){fails++;console.log('STOPPED:',e.message);await shot('e-fail.png')}
console.log('errors',errs,'fails',fails);p.kill();process.exit(fails?1:0)
