"""Pack approved Black Wolf running, bite and death without recoloring.

Each action/direction uses one scale. Registered RGBA running sources keep
the approved stride: one origin per cycle, with no per-frame paw locking.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from black_wolf_matte import clear_matte

ROOT=Path(__file__).resolve().parents[1]
ART=ROOT/'assets/homm2'
SOURCES=ART/'sources/black-wolf-motion'
W,H,GROUND=288,224,190
BODY_HEIGHTS=(76,100,100)
NAMES=('right','down','up')

def translate(image,dx):
    box=image.getbbox()
    assert 0<=box[0]+dx and box[2]+dx<=W
    output=Image.new('RGBA',(W,H));output.paste(image,(dx,0));return output

def centre_body(image):
    # Upper body/head only: raised/asymmetric paws must not shift the torso.
    p=np.array(image.getchannel('A'))>0
    box=image.getbbox();y1=round(box[1]+(box[3]-box[1])*.55)
    _,xs=np.where(p[box[1]:y1])
    return float(np.median(xs))

atlas=Image.new('RGBA',(W*8,H*7))
death_atlas=Image.new('RGBA',(W*8,H*3))
closed_eyes=clear_matte(Image.open(SOURCES/'closed-eyes.png'))
if closed_eyes.size!=(256,64):raise ValueError('Expected four 64px eye patches')
for direction,name in enumerate(NAMES):
    source=Image.open(SOURCES/f'{name}.png').convert('RGB')
    if source.width%8 or source.height%3:raise ValueError('Expected an 8x3 source grid')
    cw,ch=source.width//8,source.height//3
    raw=[[clear_matte(source.crop((c*cw,r*ch,(c+1)*cw,(r+1)*ch)),direction) for c in range(8)] for r in range(3)]
    # Already extracted and registered: preserve alpha, including dark fur.
    run=Image.open(SOURCES/f'run-{name}.png').convert('RGBA')
    raw[0]=[run.crop(((c%4)*512,(c//4)*512,(c%4+1)*512,(c//4+1)*512)) for c in range(8)]
    if direction==0:
        # Close the eyes in the four settling/prone poses. Only RGB inside
        # the small eye regions changes; silhouette, alpha and fur elsewhere
        # remain exact. Earlier living/rearing poses keep their open eyes.
        for j,(cx,cy) in enumerate(((202,155),(208,191),(208,193),(208,193))):
            patch=np.array(closed_eyes.crop((j*64+24,26,j*64+41,38)))
            box=(cx-8,cy-6,cx+9,cy+6)
            original=np.array(raw[2][4+j].crop(box))
            valid=(original[:,:,3]>0)&(patch[:,:,3]>0)
            original[valid,:3]=patch[valid,:3]
            raw[2][4+j].paste(Image.fromarray(original),box[:2])
    ready_box=raw[1][0].getbbox()
    scale=BODY_HEIGHTS[direction]/(ready_box[3]-ready_box[1])
    size=(round(cw*scale),round(ch*scale))
    rows=[]
    for action,row in enumerate(raw):
        baseline=row[0].getbbox()[3]
        frames=[]
        if action==0:
            # Match the existing body height without fitting each phase.
            heights=[p.getbbox()[3]-p.getbbox()[1] for p in row]
            run_scale=BODY_HEIGHTS[direction]/float(np.median(heights))
            run_size=(round(512*run_scale),round(512*run_scale))
            centres=[(p.getbbox()[0]+p.getbbox()[2])/2 for p in row]
            centre=float(np.median(centres)) if direction==0 else 256
            bottom=float(np.median([p.getbbox()[3] for p in row]))
            run_origin=(round(W/2-centre*run_size[0]/512),
                        GROUND-round(bottom*run_size[1]/512))
        for pose in row:
            pose=pose.resize(run_size if action==0 else size,Image.Resampling.NEAREST)
            frame=Image.new('RGBA',(W,H))
            if action==0:
                frame.alpha_composite(pose,run_origin)
            else:
                frame.alpha_composite(pose,((W-size[0])//2,GROUND-round(baseline*scale)))
            if direction>0 and action!=0:frame=translate(frame,round(W/2-centre_body(frame)))
            bounds=frame.getbbox()
            if not (0<bounds[0]<bounds[2]<W and 0<bounds[1]<bounds[3]<H):
                raise ValueError(f'Clipped Black Wolf pose: {name} {bounds}')
            frames.append(frame)
        rows.append(frames)
    walking,hitting,falling=rows
    ready=hitting[0].copy();hitting[-1]=ready.copy();falling[0]=ready.copy()
    for c in range(8):
        atlas.paste(walking[c],(c*W,direction*H))
        atlas.paste(hitting[c],(c*W,(direction+3)*H))
        death_atlas.paste(falling[c],(c*W,direction*H))
    atlas.paste(ready,(direction*W,6*H))
    corpse_name=f'black-wolf-clean-{name}'
    falling[-1].save(ART/f'corpses/{corpse_name}.png',optimize=True)
    if direction==0:
        # Centre the complete 140px-wide resting wolf within the 144px palette
        # thumbnail; the animation itself keeps the approved 72/26 viewport.
        ready.crop((75,26,219,198)).save(ROOT/'assets/map-editor/mobs/black-wolf-clean.png',optimize=True)
atlas.save(ART/'animations/black-wolf-run-v5.png',optimize=True)
death_atlas.save(ART/'deaths/black-wolf-clean.png',optimize=True)
print('Packed Black Wolf: approved eight-frame run in three views, original bite and closed-eye death.')
