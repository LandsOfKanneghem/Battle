"""Pack generated bat frames without redrawing or independently rescaling poses.
Run from anywhere: python tools/build-bat-assets.py
Source grid: 6 columns x 9 rows (flight, bite, death; right/front/back).
"""
from pathlib import Path
from PIL import Image
import json
root = Path(__file__).resolve().parents[1]
source = Image.open(root/'assets/homm2/sources/bat-sheet.png').convert('RGBA')
w, h = 144, 172
frames=[]
for row in range(9):
    strip=[]
    for col in range(6):
        box=(round(col*source.width/6),round(row*source.height/9),round((col+1)*source.width/6),round((row+1)*source.height/9))
        cell=source.crop(box).resize((w,w),Image.Resampling.NEAREST)
        # Export solid game pixels, discarding the generator's nearly invisible matte.
        alpha=cell.getchannel('A').point(lambda a:255 if a>=128 else 0)
        cell.putalpha(alpha)
        frame=Image.new('RGBA',(w,h));frame.paste(cell,(0,14),alpha)
        strip.append(frame)
    frames.append(strip)

def save(image,path):
    file=root/path;file.parent.mkdir(parents=True,exist_ok=True);image.save(file)

atlas=Image.new('RGBA',(w*6,h*6))
for row in range(6):
    for col,frame in enumerate(frames[row]):atlas.paste(frame,(col*w,row*h))
save(atlas,'assets/homm2/animations/bat.png')
save(frames[0][0],'assets/map-editor/mobs/bat.png')
portrait=Image.open(root/'assets/homm2/sources/bat-portrait.png').convert('RGB').resize((128,128),Image.Resampling.NEAREST)
save(portrait,'assets/homm2/portraits/portrait-bat.png')
# Flight uses its own angel-wing icon rather than a miniature bat pose.
pose=Image.open(root/'assets/homm2/sources/state-flight-wings.png').convert('RGBA')
alpha=pose.getchannel('A').point(lambda a:255 if a>=128 else 0)
pose.putalpha(alpha)
pose=pose.crop(alpha.getbbox())
pose.thumbnail((60,60),Image.Resampling.NEAREST)
icon=Image.new('RGBA',(64,64))
icon.paste(pose,((64-pose.width)//2,(64-pose.height)//2),pose.getchannel('A'))
save(icon,'assets/homm2/states/state-flight.png')
# Match the existing death renderer's logical 144x172 body inside a padded 288x224 frame.
death=Image.new('RGBA',(288*8,224*3))
for row,direction in enumerate(['right','down','up']):
    strip=frames[row+6]
    fall=164-strip[-1].getbbox()[3]
    for i,source_frame in enumerate([0,1,2,3,4,5,5,5]):
        frame=Image.new('RGBA',(288,224));dy=round(fall*source_frame/5)
        frame.paste(strip[source_frame],(72,26+dy))
        death.paste(frame,(i*288,row*224))
        if i==7:save(frame,f'assets/homm2/corpses/bat-{direction}.png')
save(death,'assets/homm2/deaths/bat.png')
# All live frames share one clipping box; the wings must never be clipped mid-flap.
boxes=[f.getbbox() for strip in frames[:6] for f in strip]
box=(min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes))
print(json.dumps({'padding':dict(left=box[0],top=box[1],right=w-box[2],bottom=h-box[3]),'frames':36,'deathFrames':24}))
