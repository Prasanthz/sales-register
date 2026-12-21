import json,sys,html,math
from pathlib import Path
target=int(sys.argv[1])
events=[]
times={}
total=passed=workers=0
for path in Path('reports').glob('runner-*/sessions.log'):
    seen=False
    for line in path.read_text(errors='replace').splitlines():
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
if not total: sys.exit('No session records. Check runner logs.')
lines=['Sales Register | Browser test',f'Target {target}    Peak observed {peak}    Seconds at target {duration/1000:.3f}',
       f'Workers reporting {workers}/{target//5}    Journeys passed {passed}/{total}    Failed {total-passed}',
       'Estimated overlap from first visible rows until journey ends, including pauses.',
       'Based on runner clocks and logged journeys. Interrupted or missing records are excluded.',
       'Successful step timings in milliseconds','Action         Samples     Median       p95']
for key,values in times.items():
    values.sort()
    n=len(values)
    lines.append(f'{key:14} {n:7} {values[(n-1)//2]:10} {values[math.ceil(.95*n)-1]:9}')
report='\n'.join(lines)
print('~~~\n'+report+'\n~~~')
Path('sales-report.html').write_text('<!doctype html><title>Sales browser report</title><style>body{background:#edf3f7;color:#12344a}pre{margin:5%;padding:3%;background:white;font:16px/2 monospace;white-space:pre-wrap}</style><pre>'+html.escape(report)+'</pre>')
