import statistics,json,sys,html,math
from pathlib import Path
target=int(sys.argv[1])
events=[]
times={}
total=passed=workers=cycles=0
expected=5 if target==100 else 1
for path in Path('reports').glob('runner-*/sessions.log'):
    seen=False
    for line in path.read_text(errors='replace').splitlines():
        if 'CYCLE {' in line:
            cycles+=1
            for key,value in json.JSONDecoder().raw_decode(line.split('CYCLE ',1)[1])[0].items():
                times.setdefault(key,[]).append(value)
        if 'SESSION [' not in line: continue
        vu,start,end,ok,steps=json.JSONDecoder().raw_decode(line.split('SESSION ',1)[1])[0]
        seen=True
        total+=1
        passed+=int(ok)
        if start and end>start: events.extend([(start,1),(end,-1)])
        for key,value in steps.items(): times.setdefault(key,[]).append(value)
    workers+=int(seen)
active=peak=duration=last=0
for t,delta in sorted(events):
    if active>=target: duration+=t-last
    active+=delta
    peak=max(peak,active)
    last=t
verified=workers==expected and passed==total==target and duration>0
lines=['Sales Register | Browser test',f'Target {target}    Peak observed {peak}    Seconds at target {duration/1000:.3f}',
       f'Workers reporting {workers}/{expected}    Sessions passed {passed}/{total}    Failed {total-passed}',
       f'Completed browsing cycles {cycles}    Missing sessions {target-total}',
       'Target reached and all sessions passed' if verified else 'Target or session checks incomplete',
       'Estimated overlap from first visible rows until session ends, including pauses.',
       'Based on runner clocks and logged journeys. Interrupted or missing records are excluded.',
       'Successful step timings in milliseconds','Action         Samples     Median       p95']
for key,values in times.items():
    values.sort()
    n=len(values)
    lines.append(f'{key:14} {n:7} {statistics.median(values):10} {values[math.ceil(.95*n)-1]:9}')
report='\n'.join(lines)
print('~~~\n'+report+'\n~~~')
min_time=min(events)[0] if events else 0
series=[]
level=0
for t,delta in sorted(events):
    level+=delta
    series.append([round((t-min_time)/1000,3),level])
data=dict(target=target,peak=peak,seconds=duration/1000,passed=passed,total=total,
          workers=workers,expected=expected,cycles=cycles,verified=verified,series=series,
          rows=[[k,len(v),statistics.median(v),v[math.ceil(.95*len(v))-1]] for k,v in times.items()])
def render(data):
    return r"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sales Register | Browser performance</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1150px;padding:4%;background:#f1f5f8;color:#152e43;font:15px/1.5 system-ui;font-variant-numeric:tabular-nums}
header{background:#102c41;color:white;padding:28px;border-radius:18px;border-left:6px solid #2dd4bf}h1{margin:6px 0;font-size:clamp(24px,4vw,36px)}h2{font-size:19px;margin:0 0 6px}
small{font-weight:650;letter-spacing:2px;color:#8fe3d6}button{float:right;background:white;color:#15334b;border:none;border-radius:8px;padding:10px;cursor:pointer}
section,article{background:white;border:1px solid #dbe5eb;padding:22px;border-radius:15px;margin:16px 0}
main{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:16px 0}article{margin:0;padding:18px}strong{display:block;font-size:clamp(23px,3vw,32px)}p,footer,article{color:#526a7d}strong{color:#12334a}p{margin:4px 0 16px}
.line{display:grid;grid-template-columns:145px 1fr 100px 100px;gap:12px;align-items:center;padding:11px 0;border-top:1px solid #e6ecf1}
.line span{text-align:right}.bars{background:repeating-linear-gradient(to right,#eff4f8 0 1px,transparent 1px 25%)}i{display:block;height:10px;border-radius:3px;background:#087f77;margin:3px 0}i+i{background:#596ac6}
b{color:#087f77}em{font-style:normal;color:#5262bc;font-weight:700}svg{width:100%;display:block}summary{cursor:pointer}pre{overflow:auto}
@media(max-width:720px){main{grid-template-columns:1fr 1fr}.line{grid-template-columns:1fr 1fr 1fr;gap:4px;font-size:12px}.bars{grid-row:2;grid-column:1/-1}section,article{padding:12px}button{float:none;display:block;margin-bottom:12px}}
@media print{button,details{display:none}body{padding:0}section{break-inside:avoid}*{print-color-adjust:exact}}
</style>
<header><button onclick="print()">Print / Save PDF</button><small>SALES REGISTER &nbsp; / &nbsp; K6 BROWSER TEST</small><h1 id="title"></h1><div id="status"></div></header>
<main id="cards"></main>
<section><h2>How long did each action take?</h2><p>Successful actions in milliseconds. The 95th percentile (p95) shows the time within which 95% of samples finished.</p>
<label><input id="zoom" type="checkbox"> Focus on actions after opening</label><div id="chart"></div></section>
<section id="extra"></section>
<footer id="notes"></footer>
<script>
const d=DATA_HERE, el=id=>document.getElementById(id), fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:3});
const labels={open:'Open page',next:'Next page',previous:'Previous',product:'Product filter',date:'Date filter',clear:'Clear filters'};
el('title').textContent=d.target+'-user performance report';
el('status').textContent=(d.verified?'Target reached · All sessions passed':'Review required · Incomplete or failed test')+'  |  '+d.workers+' of '+d.expected+' runners reporting';
el('cards').innerHTML=[['Peak sessions',d.peak,'Target '+d.target],['Time at target',fmt(d.seconds)+' s','Estimated overlap'],['Sessions passed',d.passed+'/'+d.target,(d.total-d.passed)+' failed · '+Math.max(0,d.target-d.total)+' missing'],['Browsing cycles',fmt(d.cycles),fmt(d.rows.reduce((a,r)=>a+r[1],0))+' successful steps']].map(([a,b,c])=>'<article>'+a+'<strong>'+b+'</strong>'+c+'</article>').join('');
function bars(id,rows,a,b){
 const max=Math.max(1,...rows.flatMap(r=>r.slice(2)));
 el(id).innerHTML='<div class="line"><div>Action</div><div class="bars"></div><span><b>'+a+'</b></span><span><em>'+b+'</em></span></div>'+rows.map(([k,n,x,y])=>'<div class="line"><div>'+labels[k]+(n?'<br>'+fmt(n)+' samples':'')+'</div><div class="bars"><i style="width:'+100*x/max+'%"></i><i style="width:'+100*y/max+'%"></i></div><span>'+fmt(x)+'</span><span>'+fmt(y)+'</span></div>').join('');
}
el('zoom').onchange=()=>bars('chart',d.rows.filter(r=>!el('zoom').checked||r[0]!=='open'),'Median','p95');el('zoom').onchange();
if(d.prior){
 el('extra').innerHTML='<h2>Median timings across two 100-user runs</h2><p>Opening time fell from 6.254 to 3.693 seconds. Completed cycles rose from 1,797 to 1,913.</p><div id="comparison"></div>';
 bars('comparison',d.rows.map(([k,n,x])=>[k,0,x,d.prior[k]]),'Latest','Earlier');
}else if(d.series.length){
 const end=Math.max(1,d.series.at(-1)[0]), top=Math.max(d.target,d.peak);
 const path='M45 200 '+d.series.map(([t,v])=>'H'+(45+825*t/end)+' V'+(200-175*v/top)).join(' ');
 el('extra').innerHTML='<h2>Concurrent sessions over time</h2><p>Elapsed seconds since the first sales rows appeared.</p><svg viewBox="0 0 910 240"><path fill="#d9f4ef" stroke="#09766e" stroke-width="2" d="'+path+'"/><path stroke="#5666ba" stroke-dasharray="5 5" d="M45 '+(200-175*d.target/top)+'h825"/><text x="4" y="30">'+top+'</text>'+[0,1,2,3,4].map(i=>'<text text-anchor="middle" x="'+(45+825*i/4)+'" y="225">'+Math.round(end*i/4)+'s</text>').join('')+'</svg>';
}else el('extra').textContent='No timed browser sessions recorded.';
el('notes').textContent=(d.prior?'Source: two supplied k6 summaries. Raw timestamps were unavailable for this comparison. ':'')+'Overlap includes reading pauses from first visible rows until session end. Missing logs are excluded. Session overlap does not measure simultaneous HTTP requests.';
</script></html>""".replace('DATA_HERE',json.dumps(data).replace('<','\\u003c'))
Path('sales-report.html').write_text(render(data),encoding='utf-8')
if not verified: sys.exit(1)
