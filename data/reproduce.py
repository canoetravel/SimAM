"""Python 3, standard library only. Regenerate CSV beside this script."""
from math import exp,sin,cos
from pathlib import Path
import csv
def gate(x,l):
    m=sum(x)/len(x)
    d=[(a-m)**2 for a in x]
    v=sum(d)/(len(x)-1)
    return [1/(1+exp(-.5-z/(4*(v+l)))) for z in d]
def field(n):
    return [.4+.17*sin(i*1.7)+.12*cos(i*.43)+(1.2 if i in sorted(range(81),key=lambda j:(j//9-4)**2+(j%9-4)**2)[:n] else 0) for i in range(81)]
if __name__=='__main__':
    with Path(__file__).with_name('results.csv').open('w',newline='') as f:
        w=csv.writer(f);w.writerow(['pixels','lambda','target_mean','background_mean','gap'])
        for n in [1,5,13,29,49,69]:
            x=field(n)
            for l in [.001,.01,.1,1]:
                a=gate(x,l)
                fg=sum(v for v,z in zip(a,x) if z>1)/n
                bg=sum(v for v,z in zip(a,x) if z<1)/(81-n)
                w.writerow([n,l,fg,bg,fg-bg])
