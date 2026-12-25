# Сводит несколько парных замеров (ab.mjs) вместе: python pool.py <телефон|ноутбук> <папка> [<папка> …] — середина по всем прогонам, самый тихий прогон, долгих кадров в среднем
import json,glob,sys,statistics as st,collections
def pool(dirs,prof,skip_first=False):
    r=collections.OrderedDict()
    for d in dirs:
        for f in sorted(glob.glob(f'{d}/{prof} *.json')):
            p=f.replace('\\','/').split('/')[-1][:-5].split(' ')
            who,vis=p[1],p[2]
            j=json.load(open(f,encoding='utf8'))
            steps=j if isinstance(j,list) else j.get('steps') or j.get('results')
            for s in steps:
                n=s.get('step') or s.get('name'); w=(s.get('worst') or [0]); w=w[0] if isinstance(w,list) and w else (w or 0)
                r.setdefault(n,{}).setdefault((vis,who),[]).append((w,s.get('over50' if prof=='телефон' else 'over33',0)))
    return r
if __name__=='__main__':
    prof=sys.argv[1]; r=pool(sys.argv[2:],prof)
    for n,v in r.items():
        o=[]
        for vis in('первый','повторный'):
            a=[x[0] for x in v.get((vis,'до'),[])]; b=[x[0] for x in v.get((vis,'после'),[])]
            if a and b: o.append(f'{vis}: {st.median(a):.0f} -> {st.median(b):.0f}  (мин {min(a):.0f}/{min(b):.0f}, n={len(a)}/{len(b)}, долгих {sum(x[1] for x in v[(vis,"до")])/len(a):.1f}->{sum(x[1] for x in v[(vis,"после")])/len(b):.1f})')
        print(n.ljust(36),' | '.join(o))
