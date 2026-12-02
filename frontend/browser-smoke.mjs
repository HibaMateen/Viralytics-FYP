import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve, extname } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'

const root=resolve('frontend/dist')
const api=[]
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://local').pathname
  if(path.startsWith('/api/')||path.startsWith('/auth/')) {api.push(path);res.writeHead(500).end();return}
  const mime={'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'}
  const file=extname(path)?join(root,path):join(root,'index.html')
  try{res.writeHead(200,{'Content-Type':mime[extname(path)]||'text/html'}).end(await readFile(file))}
  catch{res.end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port
const profile=await mkdtemp(join(tmpdir(),'viralytics-chrome-'))
const chrome=spawn(process.env.VIRALYTICS_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',[
  '--headless','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank',
],{windowsHide:true})
let output=''
chrome.stderr.on('data',x=>output+=x)
let ws
const errors=[]
try {
  const until=async fn=>{
    for(let i=0;i<120;i++){const value=await fn();if(value)return value;await delay(100)}
    throw Error('Timed out at '+(ws ? await evaluate('location.pathname') : 'startup')+': '+output.slice(-350))
  }
  const port=await until(async()=>{try{return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{return null}})
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
  ws=new WebSocket(tabs.find(x=>x.type==='page').webSocketDebuggerUrl)
  await Promise.race([once(ws,'open'),delay(5000,null,{ref:false}).then(()=>{throw Error('DevTools connection timed out')})])
  let id=0
  const pending=new Map()
  ws.onmessage=e=>{
    const msg=JSON.parse(e.data)
    if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text)
    if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error') errors.push(msg.params.args.map(x=>x.value).join(' '))
    if(msg.id&&pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id)}
  }
  const call=(method,params={})=>new Promise((ok,fail)=>{
    const key=++id
    const timer=setTimeout(()=>fail(Error('DevTools timed out: '+method)),8000)
    pending.set(key,msg=>{clearTimeout(timer);if(msg.error)fail(Error(msg.error.message));else ok(msg.result)})
    ws.send(JSON.stringify({id:key,method,params}))
  })
  const evaluate=async expression=>{
    const out=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
    if(out.exceptionDetails) throw Error(out.exceptionDetails.exception?.description||out.exceptionDetails.text)
    return out.result.value
  }
  const open=async(path,title)=>{
    await call('Page.navigate',{url:url+path})
    await until(()=>evaluate('document.querySelector("h1")?.textContent === '+JSON.stringify(title)))
  }
  const click=t=>evaluate('[...document.querySelectorAll("button")].find(x=>x.textContent.trim()==='+JSON.stringify(t)+').click()')
  const input=(label,value)=>evaluate(`(()=>{const e=[...document.querySelectorAll('label')].find(e=>e.firstElementChild?.textContent===${JSON.stringify(label)}).querySelector('input,textarea,select');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`)
  const has=str=>evaluate('document.body.innerText.toLowerCase().includes('+JSON.stringify(str.toLowerCase())+')')
  console.log('Headless Chrome connected')
  await call('Page.enable')
  await call('Runtime.enable')
  await call('Page.bringToFront')
  await call('Emulation.setFocusEmulationEnabled',{enabled:true})
  await call('Browser.grantPermissions',{origin:url,permissions:['clipboardReadWrite','clipboardSanitizedWrite']})
  const destinations={'/':'Creator dashboard','/posts':'Posts','/posts/demo-0-0':'Post detail','/engagement':'Engagement & formats','/sentiment':'Sentiment analysis','/best-time':'Best time to post','/topics':'Topic clustering','/niche':'Niche analysis','/recommendations':'Recommendations','/captions':'Caption generator','/ideas':'Hashtags and ideas','/assistant':'Analytics assistant','/planner':'Weekly content planner','/upload':'Upload and schedule','/weekly':'Weekly summary','/alerts':'Performance alerts','/reports':'Reports and media kit','/settings':'Settings'}
  for(const [path,title] of Object.entries(destinations)){await open(path,title);assert.ok(await has('Demo Mode'));console.log(path)}
  await open('/',destinations['/'])
  await click('Sync Now')
  await until(()=>has('Demo dataset refreshed.'))
  await input('From (PKT)','2099-01-01')
  await until(()=>has('Insufficient data'))
  await click('All dates')
  await until(()=>has('Top-performing posts')&&evaluate('document.querySelectorAll(".post-card").length === 3'))
  await open('/posts',destinations['/posts'])
  await input('Search captions','Lahore chai')
  await until(()=>evaluate('document.querySelectorAll(".post-card").length > 0 && document.querySelectorAll(".post-card").length < 48'))
  await input('View','Table')
  await until(()=>evaluate('!!document.querySelector("table")'))
  await open('/topics',destinations['/topics'])
  await input('Topic','Food')
  await until(()=>has('Try a'))
  await open('/niche',destinations['/niche'])
  await input('Niche','Technology')
  await until(()=>has('Synthetic demonstration benchmark'))
  await open('/recommendations',destinations['/recommendations'])
  await until(()=>has('View supporting analytics'))
  await open('/weekly',destinations['/weekly'])
  const original=await evaluate('document.querySelector(".week-nav b").textContent')
  await click('Previous week')
  assert.notEqual(await evaluate('document.querySelector(".week-nav b").textContent'),original)
  await open('/alerts',destinations['/alerts'])
  await click('Mark as read')
  await until(()=>evaluate('[...document.querySelectorAll("button")].some(e=>e.textContent==="Mark as read"&&e.disabled)'))
  await click('Dismiss')
  await open('/ideas',destinations['/ideas'])
  await input('Topic','Street food');await input('Language','Urdu');await click('Generate')
  await until(()=>evaluate('document.querySelector("textarea[dir=rtl]")?.value.includes(String.fromCharCode(0x622))'))
  await open('/engagement',destinations['/engagement']);await click('Classify engagement');await until(()=>has('creator median'))
  await open('/sentiment',destinations['/sentiment']);await input('Roman Urdu or English comment','zabardast');await click('Analyze text');await until(()=>has('Matched zabardast'))
  await open('/captions',destinations['/captions']);await input('Topic','Lahore chai');await click('Generate');await until(()=>has('Variation 3'));console.log('Caption generation passed')
  const copyButton=await evaluate(`(()=>{const e=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Copy');e.scrollIntoView();const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...copyButton})
  await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...copyButton})
  await until(()=>has('Copied to clipboard.'))
  console.log('Clipboard passed')
  await click('Save');await click('Send to planner')
  await open('/captions',destinations['/captions']);await until(()=>has('Lahore chai'))
  await open('/planner',destinations['/planner']);await until(()=>has('Lahore chai'));await click('Edit');await input('Caption','Edited chai draft');await click('Save draft');await until(()=>has('Edited chai draft'));await click('Delete');assert.equal(await has('Edited chai draft'),false)
  await open('/upload',destinations['/upload'])
  await input('Caption','Schedule this Reel')
  await input('Publish at (PKT)','2099-01-01T18:00')
  await click('Schedule demo post');await until(()=>has('Demo schedule saved.'))
  assert.ok(await has('Scheduled'))
  await open('/assistant',destinations['/assistant']);await click('Which content format should I use?');await until(()=>has('leads with'))
  await open('/reports',destinations['/reports'])
  const intercepted=await evaluate(`(()=>{window.downloads=[];const create=URL.createObjectURL;URL.createObjectURL=b=>{downloads.push(b);return create(b)};HTMLAnchorElement.prototype.click=function(){};return true})()`)
  assert.ok(intercepted)
  await click('Download PDF');await click('Export CSV')
  await evaluate('window.print=()=>{window.printCalled=true}')
  await click('Print report'); assert.ok(await evaluate('window.printCalled'))
  assert.deepEqual(await evaluate('Promise.all(downloads.map(b=>b.text())).then(xs=>[xs[0].startsWith("%PDF"),xs.every(x=>x.includes("DEMONSTRATION DATA"))])'),[true,true])
  await call('Emulation.setDeviceMetricsOverride',{width:375,height:800,deviceScaleFactor:1,mobile:true})
  await open('/best-time',destinations['/best-time']);await click('Menu');assert.ok(await evaluate('document.documentElement.scrollWidth <= 375'))
  await open('/settings',destinations['/settings'])
  await click('Reset Demo');await click('Confirm demo reset');await until(()=>has('Demo workspace reset.'))
  assert.deepEqual(api,[])
  assert.deepEqual(errors,[])
  console.log('Browser smoke passed: 18 routes, analytics inputs, clipboard, persistence, planner CRUD, assistant, export payloads and mobile navigation; zero backend requests or browser errors.')
} finally {
  ws?.close()
  chrome.kill()
  server.close()
  await delay(750)
  const folder=resolve(profile)
  assert.ok(folder.startsWith(resolve(tmpdir())+'\\viralytics-chrome-') || folder.startsWith(resolve(tmpdir())+'/viralytics-chrome-'))
  await rm(folder,{force:true,recursive:true,maxRetries:3}).catch(()=>{})
}
