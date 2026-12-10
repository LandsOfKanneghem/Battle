"""Derive ordinary Wolf assets from the approved Black Wolf geometry.
A single fur palette transfer is shared by every action and direction.
Alpha, frame placement, eyes, mouth and teeth are copied unchanged.
"""
from pathlib import Path
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
ART=ROOT/'assets/homm2'

def fur(rgb):
 r,g,b=rgb[:,0],rgb[:,1],rgb[:,2]
 return (abs(r-g)<35)&(abs(g-b)<40)&(rgb.max(axis=1)-rgb.min(axis=1)<65)
def light(rgb):return rgb@np.array([.2126,.7152,.0722])
old=np.array(Image.open(ROOT/'assets/map-editor/mobs/wolf.png').convert('RGBA')).reshape(-1,4)
old=old[(old[:,3]>127)&fur(old[:,:3].astype(float)),:3].astype(float)
palette=np.unique(old,axis=0)
guide=np.array(Image.open(ART/'sources/wolf-motion/palette-guide.png').convert('RGB')).reshape(-1,3).astype(float)
guide=guide[fur(guide)]
# Snap generated colour guidance to the ordinary wolf's existing fur palette.
colours,weights=np.unique(guide,axis=0,return_counts=True)
target_indices=[]
for start in range(0,len(colours),1024):
 batch=colours[start:start+1024]
 target_indices.extend(np.argmin(((batch[:,None,:]-palette[None,:,:])**2).sum(axis=2),axis=1))
counts=np.bincount(np.array(target_indices),weights=weights,minlength=len(palette))
order=np.argsort(light(palette));palette=palette[order];counts=counts[order]
cdf=np.cumsum(counts);cdf=cdf/cdf[-1]
source=Image.open(ART/'animations/black-wolf-run-v5.png').convert('RGBA')
pixels=np.array(source).reshape(-1,4).astype(float)
rgb=pixels[:,:3]
eligible=(pixels[:,3]>0)&fur(rgb)&(rgb.min(axis=1)<155)
lum=light(rgb[eligible]);hist=np.bincount(np.rint(lum).astype(int),minlength=256)
source_cdf=np.cumsum(hist)/hist.sum()
lut=np.zeros((256,3),dtype='uint8')
for level in range(256):
 q=source_cdf[level]
 for channel in range(3):lut[level,channel]=round(np.interp(q,cdf,palette[:,channel]))
# Keep the near-black outline dark instead of lifting it to silver.
for level in range(20):lut[level]=np.minimum(lut[level],level+5)

def recolour(image):
 a=np.array(image.convert('RGBA'));rgb=a[:,:,:3].reshape(-1,3).astype(float)
 selected=fur(rgb)&(rgb.min(axis=1)<155)&(a[:,:,3].reshape(-1)>0)
 values=np.rint(light(rgb)).astype(int).clip(0,255)
 flat=a[:,:,:3].reshape(-1,3);flat[selected]=lut[values[selected]]
 a[a[:,:,3]==0,:3]=0
 return Image.fromarray(a)
recolour(source).save(ART/'animations/wolf-run-clean.png',optimize=True)
recolour(Image.open(ART/'deaths/black-wolf-clean.png')).save(ART/'deaths/wolf-clean.png',optimize=True)
for name in ('right','down','up'):
 recolour(Image.open(ART/f'corpses/black-wolf-clean-{name}.png')).save(ART/f'corpses/wolf-clean-{name}.png',optimize=True)
recolour(Image.open(ROOT/'assets/map-editor/mobs/black-wolf-clean.png')).save(ROOT/'assets/map-editor/mobs/wolf-clean.png',optimize=True)
print('Packed ordinary Wolf: identical approved motion, ordinary grey/cream palette.')
