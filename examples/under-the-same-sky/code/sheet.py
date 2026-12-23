import cv2,sys,numpy as np
o=[]
for f in sys.argv[3:]:
    i=cv2.imread(f,-1).astype(float)/65535; k=i[...,3:]; j=np.clip((i[...,:3]*k+.16*(1-k))*255,0,255).astype(np.uint8); w=int(sys.argv[2]); o.append(cv2.resize(j,(w,w*16//9),interpolation=3))
n=4 if len(o)>3 else 3; o+= [o[0]*0]*((-len(o))%n)
cv2.imwrite(sys.argv[1],np.vstack([np.hstack(o[k:k+n]) for k in range(0,len(o),n)]))
