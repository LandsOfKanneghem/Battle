"""Pack approved blue/ochre Zombie art with stable torso/support-foot anchors.
Black is preview matte. Keep previous 144/146/146-pixel standing heights.
"""
from pathlib import Path
from statistics import median
import numpy as np
from scipy import ndimage
from PIL import Image
from skeleton_anchors import support_anchor
from portrait_art import portrait_image
ROOT=Path(__file__).resolve().parents[1]; ART=ROOT/'assets/homm2'
W,H,GROUND=288,224,190

def poses(name):
    source=Image.open(ART/f'sources/zombie/{name}.png').convert('RGB'); result=[]
    for row in range(3):
        rgb=np.array(source.crop((0,round(row*source.height/3),source.width,round((row+1)*source.height/3))))
        black=rgb.max(axis=2)<=18
        edge=black.copy();edge[1:-1,1:-1]=False
        background=ndimage.binary_propagation(edge,mask=black)
        labels,count=ndimage.label(~background,np.ones((3,3)));sizes=np.bincount(labels.ravel())
        # Retain ALL substantial pieces, plus tiny details next to those pieces.
        # Ignore isolated source-matte speckles, never an entire detached limb.
        substantial=(sizes>=16);substantial[0]=False
        nearby=ndimage.binary_dilation(substantial[labels],iterations=3)
        accepted=substantial.copy();accepted[np.unique(labels[nearby])]=True;accepted[0]=False
        foreground=accepted[labels]
        ids=sorted(range(1,count+1),key=lambda i:sizes[i],reverse=True)[:8]
        assert len(ids)==8 and all(sizes[i]>500 for i in ids)
        ids.sort(key=lambda i:np.where(labels==i)[1].min()); frames=[]
        # A pose can contain several disconnected opaque regions (a trouser
        # leg, boot or hand separated by the black preview matte). Main blobs
        # locate the eight poses; they are NOT the complete character masks.
        boxes=[]
        for i in ids:
            y,x=np.where(labels==i)
            boxes.append((int(x.min()),int(x.max())+1))
        edges=[0]+[round((a[1]+b[0])/2) for a,b in zip(boxes,boxes[1:])]+[rgb.shape[1]]
        for start,end in zip(edges,edges[1:]):
            alpha=foreground.copy()
            alpha[:,:start]=False;alpha[:,end:]=False
            pixels=np.dstack((rgb,np.where(alpha,255,0).astype('uint8')));pixels[~alpha,:3]=0
            image=Image.fromarray(pixels);frames.append(image.crop(image.getbbox()))
        # Never silently discard a separated limb again. This equality covers
        # every direction/frame of walk, attack, death and the corpse poses.
        assert sum(np.count_nonzero(np.array(f)[:,:,3]) for f in frames)==np.count_nonzero(foreground)
        result.append(frames)
    return result

def pack(pose,scale):
    pose=pose.resize((round(pose.width*scale),round(pose.height*scale)),Image.Resampling.NEAREST)
    frame=Image.new('RGBA',(W,H));frame.paste(pose,((W-pose.width)//2,GROUND-pose.height));return frame

def torso_x(frame):
    # Fabric only: exclude pale flesh, ochre trousers and brown boots.
    return median(x for y in range(H) for x in range(W)
        if (p:=frame.getpixel((x,y)))[3]>=100 and p[1]>35 and p[1]>p[0]*1.12 and p[2]>p[0]*1.12)

def translate(frame,dx,dy=0):
    box=frame.getbbox()
    assert 0<=box[0]+dx and box[2]+dx<=W and 0<=box[1]+dy and box[3]+dy<=H
    output=Image.new('RGBA',(W,H));output.paste(frame,(dx,dy));return output

walk,attack,death=(poses(name) for name in ('movement','attack','death'))
atlas=Image.new('RGBA',(8*W,7*H));deaths=Image.new('RGBA',(8*W,3*H))
for direction,name in enumerate(('right','down','up')):
    scale=(144,146,146)[direction]/attack[direction][0].height
    walking=[pack(p,scale) for p in walk[direction]]
    hitting=[pack(p,scale) for p in attack[direction]]
    # Pin a real support foot during all attack directions, including side.
    foot_direction='up' if direction==2 else 'down'
    target_x,target_y=support_anchor(hitting[0],foot_direction)
    for i,frame in enumerate(hitting):
        x,y=support_anchor(frame,foot_direction)
        hitting[i]=translate(frame,target_x-x,target_y-y)
    target=torso_x(hitting[0])
    walking=[translate(f,round(target-torso_x(f))) for f in walking]
    dx=round(W/2-target) if direction else 0
    walking=[translate(f,dx) for f in walking];hitting=[translate(f,dx) for f in hitting]
    standing=hitting[0];hitting[-1]=standing.copy()
    falling=[pack(p,scale) for p in death[direction]];falling[0]=standing.copy()
    for i in range(8):
        atlas.paste(walking[i],(i*W,direction*H));atlas.paste(hitting[i],(i*W,(direction+3)*H))
        deaths.paste(falling[i],(i*W,direction*H))
    atlas.paste(standing,(direction*W,6*H))
    falling[-1].save(ART/f'corpses/zombie-{name}-colors-solid.png',optimize=True)
    if direction==0:standing.crop((72,26,216,198)).save(ROOT/'assets/map-editor/mobs/zombie-colors-solid.png',optimize=True)
atlas.save(ART/'animations/zombie-colors-solid.png',optimize=True);deaths.save(ART/'deaths/zombie-colors-solid.png',optimize=True)
portrait_image('portrait-zombie').save(ART/'portraits/portrait-zombie.png',optimize=True)
print('Packed Zombie new palette: original logical size, 8 frames/action, stable anchors, transparent background.')
