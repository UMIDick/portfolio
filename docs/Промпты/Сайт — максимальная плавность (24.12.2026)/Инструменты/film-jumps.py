# скачки яркости между соседними кадрами записи film-trans.mjs (время — из имени кадра): python -X utf8 film-jumps.py <папка шага>…
import glob,os,sys; from PIL import Image; import numpy as np
for D in sys.argv[1:]:
    f=sorted(glob.glob(D+'/*.jpg')); im=[np.asarray(Image.open(x).convert('RGB')).astype(int) for x in f]; t=[int(os.path.basename(x)[:-4]) for x in f]
    print('/'.join(D.split('/')[-2:]),len(f),[(t[i+1],round(float(np.abs(im[i]-im[i+1]).mean()),1)) for i in range(len(f)-1) if np.abs(im[i]-im[i+1]).mean()>4])
