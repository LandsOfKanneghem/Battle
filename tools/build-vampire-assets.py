"""Pack Vampire attacks, existing bat flight, transformations and fine ash death."""
from pathlib import Path
from statistics import median
from PIL import Image,ImageOps
import numpy as np
from scipy.ndimage import distance_transform_edt
from portrait_art import portrait_image
ROOT=Path(__file__).resolve().parents[1];ART=ROOT/'assets/homm2'
W,H,GROUND=288,224,190
source=Image.open(ART/'sources/vampire/attack-reference.png').convert('RGBA')
bat=Image.open(ART/'animations/bat-vampire.png').convert('RGBA')
atlas=Image.new('RGBA',(W*8,H*17));deaths=Image.new('RGBA',(W*8,H*3))

def put(im,index):atlas.paste(im,(index%8*W,index//8*H))
def hash_pixel(x,y):
    n=((x+1)*0x45d9f3b)^((y+1)*0x27d4eb2d)
    n=((n^(n>>16))*0x45d9f3b)&0xffffffff
    return (n^(n>>16))&65535

def silhouette_transition(human,animal):
    def darken(image,brightness):
        result=image.convert('RGB').point(lambda value:round(value*brightness)).convert('RGBA')
        result.putalpha(image.getchannel('A'));return result
    human_mask=np.array(human.getchannel('A'))>=64
    bat_mask=np.array(animal.getchannel('A'))>=64
    human_distance=distance_transform_edt(human_mask)-distance_transform_edt(~human_mask)
    bat_distance=distance_transform_edt(bat_mask)-distance_transform_edt(~bat_mask)
    result=[human.copy(),darken(human,.65),darken(human,.25),darken(human,0),darken(human,0)]
    # Interpolate solid contours, rather than mixing coloured pixels or fading
    # between two complete images. Every intermediate shape is entirely black.
    for amount in [.12,.25,.38,.50,.62,.75,.88,1]:
        mask=(human_distance*(1-amount)+bat_distance*amount)>0
        shape=Image.new('RGBA',(W,H));shape.putalpha(Image.fromarray((mask*255).astype('uint8')));result.append(shape)
    result.append(darken(animal,0))
    result.extend(darken(animal,brightness) for brightness in [.25,.5,.75,1])
    assert len(result)==18
    return result

def ash_pile():
    # A low mound of fine grey grains at the original ground anchor.
    out=Image.new('RGBA',(W,H))
    for x in range(96,193):
        distance=abs(x-144)/46
        height=round(16*max(0,1-distance**1.5))
        top=GROUND+4-height+(hash_pixel(x,7)%3-1)
        for y in range(top,GROUND+5):
            rank=hash_pixel(x,y)/65535
            if distance>1 or (y==top and rank<.25):continue
            shade=round(62+65*(GROUND+5-y)/max(height,1)+rank*34)
            out.putpixel((x,y),(shade,shade,shade,255))
    # Double only the height, keeping the original width and ground anchor.
    # pixel-art edge and alpha; darken RGB only, not the transparency.
    box=out.getbbox()
    pile=out.crop(box).resize((box[2]-box[0],(box[3]-box[1])*2),Image.Resampling.NEAREST)
    alpha=pile.getchannel('A')
    pile=pile.convert('RGB').point(lambda value:round(value*.8)).convert('RGBA')
    pile.putalpha(alpha)
    settled=Image.new('RGBA',(W,H))
    settled.paste(pile,((W-pile.width)//2,GROUND+5-pile.height))
    return settled

def ash(standing,step,pile):
    grey=ImageOps.grayscale(standing).convert('RGBA');grey.putalpha(standing.getchannel('A'))
    if step==0:return grey
    out=Image.new('RGBA',(W,H))
    if step==7:return pile.copy()
    box=standing.getbbox();progress=[0,.10,.27,.47,.68,.86,.98,1][step]
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            p=grey.getpixel((x,y))
            if not p[3]:continue
            rank=hash_pixel(x,y)/65535
            release=.55*(1-(y-box[1])/(box[3]-box[1]))+.45*rank
            if release>progress:out.putpixel((x,y),p);continue
            elapsed=progress-release
            xx=x+round((rank-.5)*(10+18*elapsed));yy=y+round(10+elapsed*180)
            if yy<GROUND+5 and 0<=xx<W:
                out.putpixel((xx,yy),(p[0],p[1],p[2],round(p[3]*(1-elapsed))))
    # Settled grains accumulate under the falling dust without a final pop.
    deposit=Image.new('RGBA',(W,H))
    for y in range(H):
        for x in range(W):
            p=pile.getpixel((x,y))
            if p[3] and hash_pixel(x+719,y)/65535<progress**2:
                deposit.putpixel((x,y),p)
    deposit.alpha_composite(out)
    return deposit

idles=[]
pile=ash_pile()
for direction in range(3):
    row=source.crop((0,round(direction*source.height/6),source.width,round((direction+1)*source.height/6)))
    pix=row.load();remaining={(x,y) for y in range(row.height) for x in range(row.width) if pix[x,y][3]>=64};groups=[]
    while remaining:
        todo=[remaining.pop()];group=[]
        while todo:
            x,y=todo.pop();group.append((x,y))
            for dx in [-1,0,1]:
                for dy in [-1,0,1]:
                    point=(x+dx,y+dy)
                    if point in remaining:remaining.remove(point);todo.append(point)
        if len(group)>500:groups.append(group)
    groups.sort(key=lambda g:min(x for x,y in g));assert len(groups)==8,(direction,len(groups))
    frames=[]
    for group in groups:
        clean=Image.new('RGBA',row.size)
        for point in group:clean.putpixel(point,pix[point])
        pose=clean.crop(clean.getbbox());pose=pose.resize((round(pose.width*.9),round(pose.height*.9)),Image.Resampling.NEAREST)
        feet=[x for y in range(pose.height-12,pose.height) for x in range(pose.width) if pose.getpixel((x,y))[3]>=100]
        anchor=(min(feet)+max(feet))/2
        frame=Image.new('RGBA',(W,H));frame.paste(pose,(round(W/2-anchor),GROUND-pose.height));frames.append(frame)
    # Return to the exact ready pose, rather than a second slightly different drawing.
    frames[-1]=frames[0].copy();standing=frames[0];idles.append(standing)
    put(standing,72+direction)
    for i,frame in enumerate(frames):put(frame,24+direction*8+i)
    flight=[]
    for i in range(6):
        idx=direction*6+i;x=idx%6*144;y=idx//6*172
        frame=Image.new('RGBA',(W,H));frame.paste(bat.crop((x,y,x+144,y+172)),(72,26));flight.append(frame);put(frame,direction*8+i)
    for i in range(8):
        deaths.paste(ash(standing,i,pile),(i*W,direction*H))
    for i,frame in enumerate(silhouette_transition(standing,flight[0])):
        put(frame,80+direction*18+i)
    if direction==0:standing.crop((72,26,216,198)).save(ROOT/'assets/map-editor/mobs/vampire.png',optimize=True)
atlas.save(ART/'animations/vampire-silhouette.png',optimize=True);deaths.save(ART/'deaths/vampire-ash-tall.png',optimize=True)
pile.save(ART/'corpses/vampire-ash-tall.png',optimize=True)
portrait_image('portrait-vampire').save(ART/'portraits/portrait-vampire.png',optimize=True)
# Reuse the giant bat's portrait, replacing only its blue backdrop with black.
icon=Image.open(ART/'portraits/portrait-bat-vampire.png').convert('RGB')
blue={(x,y) for y in range(icon.height) for x in range(icon.width)
      if (p:=icon.getpixel((x,y)))[2]>p[0]*1.35 and p[2]>p[1]*1.2}
pending=[p for p in blue if p[0] in (0,icon.width-1) or p[1] in (0,icon.height-1)]
background=set()
while pending:
    x,y=pending.pop()
    if (x,y) in background:continue
    background.add((x,y))
    for point in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)]:
        if point in blue and point not in background:pending.append(point)
for point in background:icon.putpixel(point,(0,0,0))
icon.resize((64,64),Image.Resampling.NEAREST).save(ART/'states/state-polymorph-bat.png',optimize=True)
print('Packed Vampire: two-handed bite, original bat flight, pixel transformation and grey ash death.')
