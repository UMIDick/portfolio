import numpy as np, glob
from PIL import Image
from scipy.optimize import minimize
c=np.concatenate([np.asarray(Image.open(f).convert('RGB')).reshape(-1,3)[::97].astype(float) for f in sorted(glob.glob('C:/Claude/tmp/pf-smooth/s4/glow-*.png'))])
print('точек',len(c),'мин',c.min(0),'макс',c.max(0),'среднее',c.mean(0).round(1))
s=1.65; M=np.array([[.213+.787*s,.715-.715*s,.072-.072*s],[.213-.213*s,.715+.285*s,.072-.072*s],[.213-.213*s,.715-.715*s,.072+.928*s]])
S=np.clip(np.round(c@M.T),0,255)
print('сейчас разница без подложки: макс',np.abs(S-c).max(0),'среднее',np.abs(S-c).mean(0).round(1))
def run(name,al,white=255.):
    T=(1-al)*S+al*white
    best=None
    for a in np.arange(al,0.40,0.005):
        o=((T-(1-a)*c).mean(0)/a) if a>0 else np.zeros(3)
        o=np.clip(o,0,255); e=(1-a)*c+a*o-T
        k=(np.abs(e).max(),np.abs(e).mean(),a,o)
        if best is None or k[0]<best[0]: best=k
    print(name,'макс %.1f среднее %.2f  rgba(%s, %.3f)'%(best[0],best[1],', '.join(str(int(round(x))) for x in best[3]),best[2]))
run('стекло 0.055',.055); run('под градиент (без белого)',0.0001); run('наведение 0.085',.085)
