import json,sys,html,math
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
    lines.append(f'{key:14} {n:7} {values[(n-1)//2]:10} {values[math.ceil(.95*n)-1]:9}')
report='\n'.join(lines)
print('~~~\n'+report+'\n~~~')
Path('sales-report.html').write_text('<!doctype html><title>Sales browser report</title><style>body{background:#edf3f7;color:#12344a}pre{margin:5%;padding:3%;background:white;font:16px/2 monospace;white-space:pre-wrap}</style><pre>'+html.escape(report)+'</pre>')
if not verified: sys.exit(1)
