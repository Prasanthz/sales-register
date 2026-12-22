const http=require('http'),run=require('./test.cjs')
const key=process.env.TEST_KEY
if(!key||key.length<24)throw Error('Set TEST_KEY to a random secret of at least 24 characters')
let busy=false
http.createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json')
 res.setHeader('Cache-Control','no-store')
 function reply(code,obj){res.statusCode=code;res.end(JSON.stringify(obj))}
 if(req.method==='GET'&&req.url==='/')return reply(200,{ready:true})
 if(req.url!=='/test'||req.method!=='POST'||req.headers.authorization!=='Bearer '+key)return reply(403,{error:'Access denied'})
 if(busy)return reply(409,{error:'Test already running'})
 busy=true
 try{const result=await run();reply(result.passed?200:422,result)}
 catch{reply(500,{error:'Browser service failed'})}
 finally{busy=false}
}).listen(process.env.PORT||10000,process.env.HOST_BIND||'0.0.0.0')
