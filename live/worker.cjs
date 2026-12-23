const {chromium}=require('playwright-core'),fs=require('fs')
const {LIVE_URL,PUBLISH_KEY,RUN,WORKER,SCALE}=process.env
const site='https://sales-register.onrender.com/',count=Math.min(20, +SCALE - 20 * (Number(WORKER || 1) - 1))
const slots=Array.from({length:count},(_,i)=>({id:(WORKER-1)*20+i+1,status:'Waiting',times:{},counts:[0,0,0,0,0,0],cycles:0}))
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const write=(type,value)=>fs.appendFileSync('sessions.log',type+' '+JSON.stringify(value)+'\n')
async function post(path,body){
 const r=await fetch(LIVE_URL+path,{method:'POST',headers:{authorization:'Bearer '+PUBLISH_KEY},body:JSON.stringify({run:RUN,target:+SCALE,started:start,...body}),signal:AbortSignal.timeout(15000),redirect:'error'})
 if(!r.ok)throw Error('Relay HTTP '+r.status+' on '+path)
 return r.json()
}
let browser,start,active=true
async function stream(){
 let errors=0
 while(active){
  const items=slots.map(s=>({id:s.id,status:s.status,img:s.img,counts:s.counts,cycles:s.cycles}))
  try{
   await post('/frames',{items})
   for(const [i,item] of items.entries())if(slots[i].img===item.img)slots[i].img=null
  }catch(e){
   errors++
   if(errors===1||errors%20===0)console.warn('Broadcast failed',e.message)
   await pause(1500)
  }
  await pause(100)
 }
 if(errors)console.log('Missed broadcast batches:',errors)
}
async function main(){
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true})
 try{
  for(const s of slots)s.page=await browser.newPage({viewport:{width:1100,height:720}})
  for(let i=0;i<90&&!start;i++){
   start=(await post('/ready',{worker:WORKER})).start
   if(!start)await pause(3000)
  }
  if(!start||Date.now()>start)throw Error('No common start')
  await pause(start-Date.now())
  const feed=stream()
  await Promise.all(slots.map(user))
  await pause(1200);active=false;await feed
  try{await post('/frames',{items:slots.map(({id,status,counts,cycles})=>({id,status,counts,cycles}))})}catch(e){console.warn('Final dashboard update failed',e.message)}
  if(slots.some(s=>s.status!=='Passed'))process.exitCode=1
 }finally{active=false;await browser.close()}
}
if(process.env.PHASE==='init')post('/init',{target:+SCALE})
else if(process.env.PHASE==='report')post('/report',{html:fs.readFileSync('sales-report.html').toString('base64')})
else main()

async function user(s){
 const p=s.page
 let ready=0
 try{
 p.setDefaultTimeout(30000)
 p.on('response',r=>{if(r.url().startsWith(site+'api/')&&r.status()>=400)console.warn('Browser',s.id,s.status,new URL(r.url()).pathname,r.status())})
 p.on('requestfailed',r=>{if(r.url().startsWith(site+'api/'))console.warn('Browser',s.id,s.status,new URL(r.url()).pathname,r.failure()?.errorText)})
 const pause=()=>p.waitForTimeout(1300+Math.random()*1800)
 async function step(name,action,verify){
   s.status=name
   const t=Date.now()
   await action()
   await verify()
   s.counts[['Opening sales','Next','Previous','Product filter','Date filter','Clear filters'].indexOf(name)]++
   s.times[({ 'Opening sales':'open',Next:'next',Previous:'previous','Product filter':'product','Date filter':'date','Clear filters':'clear'})[name]]=Date.now()-t
   await pause()
 }
 await step('Opening sales',()=>p.goto(site,{waitUntil:'domcontentloaded',timeout:60000}),()=>p.waitForFunction(()=>document.querySelectorAll('tbody tr').length>1&&document.querySelectorAll('select option').length>1))
 await p.addStyleTag({content:'html{scroll-behavior:smooth} [data-live]{outline:4px solid #f97316!important;outline-offset:3px} tbody td:nth-child(-n+2){visibility:hidden!important}'})
 async function mark(loc){
   await loc.evaluate(e=>{document.querySelectorAll('[data-live]').forEach(n=>n.removeAttribute('data-live'));e.dataset.live='1';e.scrollIntoView({block:'center',behavior:'smooth'})})
   await p.waitForTimeout(1300)
 }
 ready=Date.now()
 const cd=await p.context().newCDPSession(p)
 cd.on('Page.screencastFrame',({sessionId,data})=>{
   cd.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
   s.img=data
 })
 await cd.send('Page.startScreencast',{format:'jpeg',quality:55,maxWidth:440,maxHeight:288,everyNthFrame:2})
 do{
 const btn=name=>p.getByRole('button',{name,exact:true})
 const snapshot=()=>p.locator('tbody').innerText()
 const total=await p.locator('p b').first().textContent()
 const products=await p.locator('select option').evaluateAll(a=>a.map(o=>o.value).filter(Boolean))
 for(const [name,num] of [['Next',2],['Previous',1]]){
   const old=await snapshot(),loc=btn(name)
   s.status='Finding '+name;await mark(loc)
   await step(name,()=>loc.click(),()=>p.waitForFunction(([n,before])=>document.body.innerText.includes('Page '+n+' of')&&document.querySelector('tbody tr')&&document.querySelector('tbody').innerText!==before,[num,old]))
 }
 const choice=products[Math.floor(Math.random()*products.length)],select=p.locator('select')
 s.status='Choosing product';await mark(select)
 await step('Product filter',()=>select.selectOption(choice),()=>p.waitForFunction(v=>{const a=[...document.querySelectorAll('tbody tr')];return a.length&&a.every(r=>r.cells[2].innerText.trim()===v)},choice))
 const date=await p.locator('tbody tr td:nth-child(4)').first().innerText()
 const input=p.getByPlaceholder('dd-mm-yyyy');await mark(input)
 await step('Date filter',()=>input.fill(date.trim().split('-').reverse().join('-')),()=>p.waitForFunction(([v,d])=>{const a=[...document.querySelectorAll('tbody tr')];return a.length&&a.every(r=>r.cells[2].innerText.trim()===v&&r.cells[3].innerText.trim()===d)},[choice,date.trim()]))
 const clear=btn('Clear filters');await mark(clear)
 await step('Clear filters',()=>clear.click(),()=>p.waitForFunction(n=>!document.querySelector('select').value&&!document.querySelector('input[type=text]').value&&document.querySelector('p b')?.textContent===n,total))

 s.cycles++
 write('CYCLE',s.times)
 s.times={}
 }while(Date.now()<start+300000)
 s.status='Passed'
 }catch(e){s.status='Failed: '+s.status;console.log(s.id,s.status,e.name)}
 finally{
  write('SESSION',[s.id,ready,Date.now(),s.status==='Passed',s.times])
  await p.close().catch(()=>{})
 }
}
