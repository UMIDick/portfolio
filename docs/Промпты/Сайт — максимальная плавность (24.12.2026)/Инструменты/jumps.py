import glob,json,sys; from PIL import Image, ImageChops; import numpy as np
for D in sys.argv[1:]:
    f=sorted(glob.glob(D+'/*.jpg')); t=json.load(open(D+'/t.json')); im=[np.asarray(Image.open(x).convert('RGB')).astype(int) for x in f]
    d=[float(np.abs(a-b).mean()) for a,b in zip(im,im[1:])]; print(D.split('/')[-1],len(f),'скачки (время, разница):',[(t[i+1],round(d[i],1)) for i in range(len(d)) if d[i]>4])
