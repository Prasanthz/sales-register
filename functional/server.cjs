const http=require('http'),run=require('./test.cjs')
const key=process.env.TEST_KEY
if(!key||key.length<24)throw Error('Set TEST_KEY to a random secret of at least 24 characters')
let nextLaunch=0
const monitor='https://sales-live-monitor.onrender.com/'
const launcher=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Start Sales Cloud</title>
<style>body{background:#091822;color:#f0f7ff;font:17px/1.6 system-ui;margin:10vh auto;max-width:540px;padding:24px}main{padding:30px;background:#122c3f;border-radius:18px}small,a{color:#72e2cd}input,button{box-sizing:border-box;width:100%;padding:14px;border:0;border-radius:8px;font:inherit;margin:8px 0}button{font-weight:bold;background:#72e2cd;cursor:pointer}button:disabled{opacity:.6}p{color:#c6d9e7}</style>
<main><small>SALES REGISTER / LIVE TESTING</small><h1>Start Sales Cloud</h1>
<p>Choose how many browsers to run at the same time. GitHub Actions will open the Sales Register and check pagination and filters.</p>
<form><label>Concurrent browser users (1–100)<input id="scale" type="number" min="1" max="100" step="1" value="5" required></label><label>Testing service key<input type="password" autocomplete="current-password" required minlength="24"></label><button>Start test and open monitor</button></form>
<p role="status"></p><a href="${monitor}">Watch an existing run</a></main>
<script>
const button=document.querySelector('button'),statusText=document.querySelector('[role=status]')
document.querySelector('form').onsubmit=async e=>{
 e.preventDefault();button.disabled=true;statusText.textContent='Contacting n8n…'
 try{
 const r=await fetch('/launch',{method:'POST',headers:{Authorization:'Bearer '+document.querySelector('input[type=password]').value,'Content-Type':'application/json'},body:JSON.stringify({scale:document.querySelector('#scale').value})})
 const data=await r.json()
 if(r.ok){statusText.textContent='Request accepted. Opening monitor…';location.assign('${monitor}');return}
 statusText.textContent=data.error
 }catch{statusText.textContent='Connection lost. Check GitHub Actions before retrying.'}
 button.disabled=false
}
</script>`
async function launch(reply,scale){
 const {N8N_WEBHOOK_URL:url,N8N_WEBHOOK_KEY:secret}=process.env
 if(!url||!secret||secret.length<24||!url.startsWith('https://testing1204.app.n8n.cloud/webhook/'))return reply(503,{error:'Configure the n8n production webhook URL and webhook key on Render.'})
 if(Date.now()<nextLaunch)return reply(429,{error:'A launch was requested recently. Check GitHub Actions before retrying.'})
 nextLaunch=Date.now()+60000
 try{
  const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),headers:{'X-Sales-Key':secret,'Content-Type':'application/json'},body:JSON.stringify({scale})})
  if(!r.ok)return reply(502,{error:'n8n returned HTTP '+r.status+'. Check the published workflow and credentials.'})
  reply(200,{accepted:true,scale})
 }catch{reply(502,{error:'No confirmation from n8n. Check GitHub Actions before retrying.'})}
}

let busy=false
http.createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json')
 res.setHeader('Cache-Control','no-store')
 function reply(code,obj){res.statusCode=code;res.end(JSON.stringify(obj))}
 if(req.method==='GET'&&req.url==='/health')return reply(200,{ready:true})
 if(req.method==='GET'&&req.url==='/'){
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Content-Type','text/html; charset=utf-8')
  return res.end(launcher)
 }
 if(req.method==='POST'&&req.url==='/launch'){
  if(req.headers.authorization!=='Bearer '+key)return reply(403,{error:'Incorrect testing service key.'})
  let scale
  try{
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>128)return reply(413,{error:'Request too large'})}
   scale=JSON.parse(body).scale
  }catch{return reply(400,{error:'Invalid request'})}
  if(typeof scale!=='string'||!/^([1-9][0-9]?|100)$/.test(scale))return reply(400,{error:'Enter a whole number from 1 to 100.'})
  return launch(reply,scale)
 }
 if(req.url!=='/test'||req.method!=='POST'||req.headers.authorization!=='Bearer '+key)return reply(403,{error:'Access denied'})
 if(busy)return reply(409,{error:'Test already running'})
 busy=true
 try{const result=await run();reply(result.passed?200:422,result)}
 catch{reply(500,{error:'Browser service failed'})}
 finally{busy=false}
}).listen(process.env.PORT||10000,process.env.HOST_BIND||'0.0.0.0')
