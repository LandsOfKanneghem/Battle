"""Pack the approved Zombie with a stable walking torso and planted attacks.
Connected components recover each pose without cutting across uneven source cells.
"""
from pathlib import Path
from statistics import median
from PIL import Image
from skeleton_anchors import support_anchor
ROOT=Path(__file__).resolve().parents[1];ART=ROOT/'assets/homm2'
source=Image.open(ART/'sources/zombie/approved-atlas.png').convert('RGBA')
W,H,SCALE,GROUND=288,224,1.2,190
atlas=Image.new('RGBA',(W*8,H*7));deaths=Image.new('RGBA',(W*8,H*3))
rows=[]
for row in range(9):
    image=source.crop((0,round(row*source.height/9),source.width,round((row+1)*source.height/9)))
    pixels=image.load();remaining={(x,y) for y in range(image.height) for x in range(image.width) if pixels[x,y][3]>=64}
    groups=[]
    while remaining:
        work=[remaining.pop()];group=[]
        while work:
            x,y=work.pop();group.append((x,y))
            for dx in [-1,0,1]:
                for dy in [-1,0,1]:
                    point=(x+dx,y+dy)
                    if point in remaining:remaining.remove(point);work.append(point)
        if len(group)>250:groups.append(group)
    assert len(groups)==8,(row,len(groups))
    groups.sort(key=lambda group:min(x for x,y in group))
    poses=[]
    for group in groups:
        clean=Image.new('RGBA',image.size)
        for point in group:clean.putpixel(point,pixels[point])
        box=clean.getbbox();pose=clean.crop(box)
        pose=pose.resize((round(pose.width*SCALE),round(pose.height*SCALE)),Image.Resampling.NEAREST)
        packed=Image.new('RGBA',(W,H));packed.paste(pose,((W-pose.width)//2,GROUND-pose.height))
        if 3<=row<6:
            # Lock the support foot; do not recenter on the reaching arms.
            x,y=support_anchor(packed,'up' if row%3==2 else 'down')
            registered=Image.new('RGBA',(W,H));registered.paste(packed,(144-x,GROUND-y));packed=registered
        poses.append(packed)
    rows.append(poses)

def torso_x(frame):
    # Track the teal tunic, excluding the moving feet and pale hands/head.
    # A support foot cannot anchor a walk: its position changes with the step.
    return median(x for y in range(frame.height) for x in range(frame.width)
                  if (p:=frame.getpixel((x,y)))[3]>=100 and p[1]>35
                  and p[1]>p[0]*1.12 and p[2]>p[0]*1.12)

for direction in range(3):
    target=torso_x(rows[direction+3][0])
    for i,frame in enumerate(rows[direction]):
        dx=round(target-torso_x(frame))
        bounds=frame.getbbox()
        assert 0<=bounds[0]+dx and bounds[2]+dx<=W
        registered=Image.new('RGBA',(W,H));registered.paste(frame,(dx,0))
        rows[direction][i]=registered

# Walking and attack share one registration per facing. The old attack anchor
# was a single foot, which put the front/rear torso beside the tile centre.
# Leave side art, the already-centred fall/corpses and portrait unchanged.
portrait_pose=rows[4][0]
for direction in (1,2):
    dx=round(W/2-torso_x(rows[direction+3][0]))
    for row in (direction,direction+3):
        for i,frame in enumerate(rows[row]):
            bounds=frame.getbbox()
            assert 0<=bounds[0]+dx and bounds[2]+dx<=W
            centered=Image.new('RGBA',(W,H));centered.paste(frame,(dx,0))
            rows[row][i]=centered

for direction,name in enumerate(('right','down','up')):
    standing=rows[direction+3][0]
    atlas.paste(standing,(direction*W,6*H))
    for i in range(8):
        atlas.paste(rows[direction][i],(i*W,direction*H))
        atlas.paste(rows[direction+3][i],(i*W,(direction+3)*H))
        deaths.paste(rows[direction+6][i],(i*W,direction*H))
    rows[direction+6][-1].save(ART/f'corpses/zombie-{name}.png',optimize=True)
    if direction==0:standing.crop((72,26,216,198)).save(ROOT/'assets/map-editor/mobs/zombie.png',optimize=True)
atlas.save(ART/'animations/zombie-centered.png',optimize=True);deaths.save(ART/'deaths/zombie.png',optimize=True)
portrait=Image.new('RGB',(144,144))
for y in range(144):portrait.paste((round(6*(1-y/143)),round(28*(1-y/143))+4,round(60*(1-y/143))+16),(0,y,144,y+1))
face=portrait_pose.crop((91,38,197,141)).resize((144,140),Image.Resampling.NEAREST)
portrait.paste(face,(0,4),face.getchannel('A'));portrait.save(ART/'portraits/portrait-zombie.png',optimize=True)
print('Packed Zombie: 3 directions, 8 walk/attack/death frames, corpses, idle and portrait.')
