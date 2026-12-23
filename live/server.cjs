const http=require('http'), fs=require('fs')
const {PUBLISH_KEY,VIEW_PASSWORD,PORT=4000}=process.env
if(!PUBLISH_KEY||!VIEW_PASSWORD||PUBLISH_KEY===VIEW_PASSWORD||Math.min(PUBLISH_KEY.length,VIEW_PASSWORD.length)<20)throw Error('Set distinct long passwords')
const basic='Basic '+Buffer.from('viewer:'+VIEW_PASSWORD).toString('base64')
let run='',target=0,start=0,ready=new Set(),frames={},updated=0,report=null,viewers=new Set()
let usage={}
function summary(){
 const actions=[0,0,0,0,0,0]
 let active=0,cycles=0,failed=0
 for(const u of Object.values(usage)){
   actions.forEach((_,i)=>actions[i]+=u.counts[i])
   cycles+=u.cycles
   if(u.status.startsWith('Failed'))failed++
   else if(!report&&u.counts[0]&&u.status!=='Passed'&&Date.now()-u.at<10000)active++
 }
 return {actions,active,cycles,failed}
}
function publish(data){
 if(!data.items)data.summary=summary()
 const message='data: '+JSON.stringify(data)+'\n\n'
 for(const v of viewers)if(v.writableLength<3000000)v.write(message)
}
setInterval(()=>{
 if(updated&&Date.now()-updated>45000){frames={};updated=0;publish({reset:true,target,run})}
 publish({run,target,start,ready:ready.size,live:!!updated})
},3000)
http.createServer(async(req,res)=>{
 const url=req.url
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 const fail=n=>{res.statusCode=n;res.end()}
 if(req.method==='POST'){
  if(req.headers.authorization!=='Bearer '+PUBLISH_KEY)return fail(403)
  try{
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>4000000)return fail(413)}
   const x=JSON.parse(body)
   if(!run && ['/ready','/frames','/report'].includes(url)){
    if(!/^\d+-\d+$/.test(x.run)||!Number.isInteger(x.target)||x.target<1||x.target>100)return fail(400)
    if(url==='/frames'&&(!Number.isSafeInteger(x.started)||x.started<=0||!Array.isArray(x.items)))return fail(400)
    run=x.run;target=x.target
    console.log('Restored empty monitor for',run,url)
    publish({reset:true,run,target})
   }
   if(url==='/init'){
    if(!/^\d+-\d+$/.test(x.run)||!Number.isInteger(x.target)||x.target<1||x.target>100)return fail(400)
    usage={};run=x.run;target=x.target;ready.clear();frames={};updated=start=0;report=null;publish({reset:true,run,target})
   }else if(!run||x.run!==run){res.statusCode=409;return res.end('different run')}
   else if(url==='/ready'){
    ready.add(x.worker)
    if(!start&&ready.size===Math.ceil(target/20))start=Date.now()+12000
   }else if(url==='/frames'){
    if(report)return fail(409)
    if(!start&&Number.isSafeInteger(x.started)&&x.started>0)start=x.started
    if(!start)return fail(409)
    updated=Date.now()
    for(const item of x.items){
     if(Array.isArray(item.counts)&&item.counts.length===6&&item.counts.every(Number.isSafeInteger)&&Number.isSafeInteger(item.cycles))
       usage[item.id]={counts:item.counts,cycles:item.cycles,status:String(item.status),at:Date.now()}
     const last=frames[item.id]
     frames[item.id]={...item,img:item.img||last?.img}
    }
    publish({items:x.items,run,target,live:true})
   }else if(url==='/report'){
    report=Buffer.from(x.html,'base64');frames={};updated=0;publish({reset:true,run,target,done:true})
   }else return fail(404)
   res.end(JSON.stringify({start}))
  }catch{fail(400)}
  return
 }
 if(req.headers.authorization!==basic){res.setHeader('WWW-Authenticate','Basic realm="Sales monitor"');return fail(401)}
 if(url==='/events'){
  res.writeHead(200,{'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
  viewers.add(res);req.on('close',()=>viewers.delete(res))
  res.write('data: '+JSON.stringify({reset:true,run,target,start,summary:summary(),items:Object.values(frames),done:!!report,live:!!updated})+'\n\n');return
 }
 if(url==='/report'&&report){res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Security-Policy',"sandbox allow-scripts allow-modals; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'");return res.end(report)}
 if(url!=='/')return fail(404)
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(fs.readFileSync(__dirname+'/index.html'))
}).listen(PORT)
