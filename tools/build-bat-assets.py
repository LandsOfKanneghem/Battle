"""Pack vampire and ordinary-bat flock artwork into the existing animation format.
Run from anywhere: python tools/build-bat-assets.py
Source grid: 6 columns x 9 rows (flight, bite, death; right/front/back).
"""
from pathlib import Path
from PIL import Image
from portrait_art import portrait_image
from state_art import state_image
import json
root = Path(__file__).resolve().parents[1]
w, h = 144, 172

def read_frames(path):
    source = Image.open(root/path).convert('RGBA')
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
    return frames

def flock_frames(frames):
    # Instance the same artwork at 1/4 linear size; never fit each pose to its bbox.
    # Fixed viewports preserve body anchors as the wings flap. Offsets keep the
    # approved compact triangle; phase offsets make flight look like three bats.
    small=[[f.resize((36,43),Image.Resampling.NEAREST) for f in strip] for strip in frames]
    positions=[(54,58),(30,99),(78,99)]
    result=[]
    for row,strip in enumerate(small):
        output=[]
        for col in range(6):
            frame=Image.new('RGBA',(w,h))
            for i,(x,y) in enumerate(positions):
                index=(col+i*2)%6 if row<3 else col
                if row>=6:
                    # Three small bodies fall to their own ground positions.
                    end_y=(142 if i==0 else 164)-strip[-1].getbbox()[3]
                    y=round(y+(end_y-y)*col/5)
                frame.alpha_composite(strip[index],(x,y))
            output.append(frame)
        result.append(output)
    return result

def save(image,path):
    file=root/path;file.parent.mkdir(parents=True,exist_ok=True);image.save(file)

def pack(kind,frames):
    atlas=Image.new('RGBA',(w*6,h*6))
    for row in range(6):
        for col,frame in enumerate(frames[row]):atlas.paste(frame,(col*w,row*h))
    save(atlas,f'assets/homm2/animations/{kind}.png')
    save(frames[0][0],f'assets/map-editor/mobs/{kind}.png')
    portrait=Image.open(root/f'assets/homm2/sources/{kind}-portrait.png').convert('RGB').resize((128,128),Image.Resampling.NEAREST)
    save(portrait_image(f'portrait-{kind}',portrait),f'assets/homm2/portraits/portrait-{kind}.png')
    # Match the existing death renderer's logical 144x172 body inside a padded 288x224 frame.
    death=Image.new('RGBA',(288*8,224*3))
    for row,direction in enumerate(['right','down','up']):
        strip=frames[row+6]
        fall=164-strip[-1].getbbox()[3]
        for i,source_frame in enumerate([0,1,2,3,4,5,5,5]):
            frame=Image.new('RGBA',(288,224));dy=round(fall*source_frame/5)
            frame.paste(strip[source_frame],(72,26+dy))
            death.paste(frame,(i*288,row*224))
            if i==7:save(frame,f'assets/homm2/corpses/{kind}-{direction}.png')
    save(death,f'assets/homm2/deaths/{kind}.png')
    # One shared clipping box prevents mid-flap clipping and size changes.
    boxes=[f.getbbox() for strip in frames[:6] for f in strip]
    box=(min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes))
    print(json.dumps({'type':kind,'padding':dict(left=box[0],top=box[1],right=w-box[2],bottom=h-box[3]),'frames':36,'deathFrames':24}))

pack('bat-vampire',read_frames('assets/homm2/sources/bat-vampire-sheet.png'))
pack('bat-flock',flock_frames(read_frames('assets/homm2/sources/bat-flock-sheet.png')))
# Flight uses its own angel-wing icon rather than a miniature bat pose.
pose=Image.open(root/'assets/homm2/sources/state-flight-wings.png').convert('RGBA')
alpha=pose.getchannel('A').point(lambda a:255 if a>=128 else 0)
pose.putalpha(alpha)
pose=pose.crop(alpha.getbbox())
pose.thumbnail((60,60),Image.Resampling.NEAREST)
icon=Image.new('RGBA',(64,64))
icon.paste(pose,((64-pose.width)//2,(64-pose.height)//2),pose.getchannel('A'))
save(state_image('state-flight',icon),'assets/homm2/states/state-flight.png')
