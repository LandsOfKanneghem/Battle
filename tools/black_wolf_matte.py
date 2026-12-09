"""Extract dark wolf artwork from pink matte, including generated pale fringe.

Pink colour alone misses the near-white pixels outside the fur. Exterior pale
pixels are background; enclosed pale specks are decontaminated to nearby fur,
preserving solid silhouettes. Real mouth/teeth highlights stay untouched.
"""
import numpy as np
from PIL import Image
from scipy import ndimage


def clear_matte(image, direction=None):
    rgb=np.array(image.convert('RGB')).astype('int16')
    r,g,b=rgb[:,:,0],rgb[:,:,1],rgb[:,:,2]
    pink=(r>=145)&(g>=100)&(b>=125)&(r-g>=8)&(r-b>=3)&(b-g>=4)
    # Black/navy fur never has all three channels this bright. Include
    # very pale pink even when its channel differences miss the pink key.
    pale=rgb.min(axis=2)>=155
    # Saturated red gums, not the dark pink antialiasing outside the fur.
    mouth=(r>95)&(r>g*3)&(r>b*2)
    if direction==2:mouth[:]=False  # no visible mouth/teeth from behind
    teeth=ndimage.binary_dilation(mouth,iterations=4)&~pink
    candidate=(pink|pale)&~teeth
    seed=np.zeros(candidate.shape,dtype=bool)
    seed[0]=candidate[0];seed[-1]=candidate[-1]
    seed[:,0]=candidate[:,0];seed[:,-1]=candidate[:,-1]
    exterior=ndimage.binary_propagation(seed,mask=candidate,structure=np.ones((3,3)))
    alpha=~(pink|exterior)
    # Closed mouths on the prone corpses have no red cue. Preserve their
    # enclosed muzzle highlights too; exterior halo is already removed.
    ys,xs=np.where(alpha&~pale)
    if len(xs) and direction in (0,1) and not mouth.any():
        x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
        yy,xx=np.indices(alpha.shape)
        if direction==0:
            muzzle=(xx>=x0+(x1-x0)*.82)&(yy>=y0+(y1-y0)*.55)
        else:
            muzzle=(abs(xx-(x0+x1)/2)<(x1-x0)*.18)&(yy>=y0+(y1-y0)*.6)
        teeth|=muzzle&alpha
    contaminated=pale&alpha&~teeth
    fur=alpha&~pale&(rgb.max(axis=2)<155)&(rgb.max(axis=2)-rgb.min(axis=2)<85)
    if contaminated.any() and fur.any():
        indices=ndimage.distance_transform_edt(~fur,return_distances=False,return_indices=True)
        nearby=rgb[tuple(indices)]
        rgb[contaminated]=nearby[contaminated]
    result=np.dstack((rgb.astype('uint8'),(alpha*255).astype('uint8')))
    result[~alpha,:3]=0
    return Image.fromarray(result)
