import sys
from PIL import Image
out=sys.argv[1]; w=int(sys.argv[2]); files=sys.argv[3:]
ims=[Image.open(f).convert('RGBA').resize((w,w),Image.LANCZOS) for f in files]
M=Image.new('RGBA',(w*len(ims)+10*(len(ims)-1),w),(255,255,255,255))
for i,im in enumerate(ims): M.alpha_composite(im,(i*(w+10),0))
M.convert('RGB').save(out); print(out)
