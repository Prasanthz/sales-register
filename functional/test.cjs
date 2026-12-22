const {chromium}=require('playwright-core')
const url='https://sales-register.onrender.com/'
async function run(){
 const tests=[],errors=new Set(),started=new Date().toISOString()
 let browser,page
 const actions=['Open sales','Next','Previous','Product filter','Date filter','Clear filters']
 async function check(name,fn){
  const begin=Date.now()
  try{await fn();tests.push({name,status:'PASS',ms:Date.now()-begin})}
  catch(e){tests.push({name,status:'FAIL',ms:Date.now()-begin,error:e.safe|| (e.name==='TimeoutError'?'Timed out waiting for the control or matching results':e.name)});throw e}
 }
 function fail(msg){throw Object.assign(Error(msg),{safe:msg})}
 try{
 await check(actions[0],async()=>{
 browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})
 page=await browser.newPage()
 page.setDefaultTimeout(20000)
 page.on('pageerror',e=>errors.add('Uncaught browser exception: '+e.name))
 page.on('response',r=>{const u=new URL(r.url());if(u.origin===url.slice(0,-1)&&u.pathname.startsWith('/api/')&&r.status()>=400)errors.add('API '+u.pathname+' returned HTTP '+r.status())})
 page.on('requestfailed',r=>{if(r.url().startsWith(url+'api/')&&!r.failure()?.errorText.includes('ABORTED'))errors.add('Network failure on '+new URL(r.url()).pathname)})
 const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000})
 if(!response?.ok())fail('Homepage returned HTTP '+response?.status())
 await page.waitForFunction(()=>document.querySelectorAll('tbody tr').length&&document.querySelectorAll('select option').length>1)
 })
 const total=await page.locator('p b').first().textContent()
 const button=name=>page.getByRole('button',{name,exact:true})
 const rows=()=>page.locator('tbody').innerText()
 for(const [name,num] of [['Next',2],['Previous',1]]){
 if(name==='Next'&&await button(name).isDisabled()){tests.push(...actions.slice(1,3).map(name=>({name,status:'SKIP',error:'Only one page available'})));break}
 await check(name,async()=>{
 const before=await rows()
 await button(name).click()
 await page.waitForFunction(([n,b])=>document.body.innerText.includes('Page '+n+' of')&&document.querySelector('tbody tr')&&document.querySelector('tbody').innerText!==b,[num,before])
 })
 }
 let product
 await check(actions[3],async()=>{
 product=await page.locator('select option').evaluateAll(a=>a.find(o=>o.value).value)
 await page.locator('select').selectOption(product)
 await page.waitForFunction(v=>{const a=[...document.querySelectorAll('tbody tr')];return a.length&&a.every(r=>r.cells[2].innerText.trim()===v)},product)
 })
 await check(actions[4],async()=>{
 const d=(await page.locator('tbody tr td:nth-child(4)').first().innerText()).trim()
 await page.getByPlaceholder('dd-mm-yyyy').fill(d.split('-').reverse().join('-'))
 await page.waitForFunction(([v,d])=>{const a=[...document.querySelectorAll('tbody tr')];return a.length&&a.every(r=>r.cells[2].innerText.trim()===v&&r.cells[3].innerText.trim()===d)},[product,d])
 })
 await check(actions[5],async()=>{
 await button('Clear filters').click()
 await page.waitForFunction(n=>!document.querySelector('select').value&&!document.querySelector('input[type=text]').value&&document.querySelector('p b')?.textContent===n&&!!document.querySelector('tbody tr'),total)
 })
 }catch(e){if(!tests.some(t=>t.status==='FAIL'))errors.add('Setup or page state error: '+e.name)}
 finally{await browser?.close().catch(()=>{})}
 for(const name of actions)if(!tests.some(t=>t.name===name))tests.push({name,status:'SKIP',error:'Earlier step failed'})
 return {url,started,passed:!errors.size&&tests.every(t=>t.status==='PASS'),tests,errors:[...errors]}
}
if(require.main===module)run().then(r=>console.log(JSON.stringify(r)))
module.exports=run
