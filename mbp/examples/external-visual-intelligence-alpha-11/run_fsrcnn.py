import cv2,time,sys
from pathlib import Path
inp=sys.argv[1]; out=sys.argv[2]; model=sys.argv[3]
sr=cv2.dnn_superres.DnnSuperResImpl_create(); sr.readModel(model); sr.setModel('fsrcnn',4)
im=cv2.imread(inp); t=time.time(); res=sr.upsample(im); print('time',round(time.time()-t,1),'shape',res.shape); cv2.imwrite(out,res)
