"""Pack approved purple Vampire, side bite, original bat flight and grey ash.

Only pale pink is matte: a hue-only key would delete purple cape highlights.
Sources use uniform scaling per direction and fixed support-foot registration.
The 5th/6th side phases apply the approved local face correction at runtime size.
"""
from pathlib import Path
from statistics import median
from PIL import Image,ImageOps
import numpy as np
from scipy import ndimage
from scipy.ndimage import distance_transform_edt
from portrait_art import portrait_image
from skeleton_anchors import support_anchor

ROOT=Path(__file__).resolve().parents[1]
ART=ROOT/'assets/homm2'
SOURCES=ART/'sources/vampire'
W,H,GROUND=288,224,190
# Existing human heights and ash footprint; independent of weapon/hand reach.
BODY_HEIGHTS=(153,150,149)
ASH_BOX=(98,159,190,195)

def key_pink(image):
    p = np.array(image.convert('RGB')).astype('int16')
    r,g,b = p[:,:,0],p[:,:,1],p[:,:,2]
    # Pale pink matte only. Purple cape highlights can also have R>B>G,
    # so a hue-only key would cut holes in the approved purple fabric.
    background = (r>=145)&(g>=100)&(b>=125)&(r-g>=8)&(r-b>=3)&(b-g>=4)
    pixels = np.dstack((p.astype('uint8'),np.where(background,0,255).astype('uint8')))
    pixels[background,:3] = 0
    return Image.fromarray(pixels)

def clean_cell(cell):
    cell = key_pink(cell)
    mask = np.array(cell.getchannel('A'))>0
    labels,count = ndimage.label(mask,np.ones((3,3)))
    sizes = np.bincount(labels.ravel())
    ids = [i for i in range(1,count+1) if sizes[i]>=32]
    y,x = np.where(np.isin(labels,ids))
    box = (int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1))
    # Components locate a cell's content; keep every non-pink pixel inside,
    # including separated fingers/garment strips, not just its largest blob.
    return cell.crop(box)

def cells(name,columns,rows):
    image = Image.open(SOURCES/f'{name}.png').convert('RGB')
    return [[clean_cell(image.crop((round(x*image.width/columns),round(y*image.height/rows),
                                    round((x+1)*image.width/columns),round((y+1)*image.height/rows))))
             for x in range(columns)] for y in range(rows)]

def support(frame,direction):
    return support_anchor(frame, 'up' if direction==2 else 'down')

def move(frame,dx,dy):
    box=frame.getbbox()
    assert 0<=box[0]+dx and box[2]+dx<=W and 0<=box[1]+dy and box[3]+dy<=H
    result=Image.new('RGBA',(W,H));result.paste(frame,(dx,dy));return result

def pack(pose,scale):
    pose=pose.resize((round(pose.width*scale),round(pose.height*scale)),Image.Resampling.NEAREST)
    feet=pose.getchannel('A').crop((0,pose.height-12,pose.width,pose.height)).getbbox()
    frame=Image.new('RGBA',(W,H))
    frame.paste(pose,(round(W/2-(feet[0]+feet[2])/2),GROUND-pose.height))
    return frame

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

atlas=Image.new('RGBA',(W*8,H*17))
deaths=Image.new('RGBA',(W*8,H*3))
bat=Image.open(ART/'animations/bat-vampire.png').convert('RGBA')
def put(image,index):atlas.paste(image,(index%8*W,index//8*H))

pile_source=clean_cell(Image.open(SOURCES/'ash.png'))
pile=Image.new('RGBA',(W,H))
pile.paste(pile_source.resize((ASH_BOX[2]-ASH_BOX[0],ASH_BOX[3]-ASH_BOX[1]),Image.Resampling.NEAREST),ASH_BOX[:2])
ready=cells('idle',3,1)[0]
attacks=cells('attack',8,3)
# Two equal close-up patches. Replace the old jaw/background as well as skin,
# avoiding a second jaw outline; all pixels outside the face stay unchanged.
bite_heads=key_pink(Image.open(SOURCES/'side-bite-heads.png')).resize((172,63),Image.Resampling.NEAREST)
for direction in range(3):
    height=BODY_HEIGHTS[direction]
    standing=pack(ready[direction],height/ready[direction].height)
    target=support(standing,direction)
    scale=height/median((attacks[direction][0].height,attacks[direction][-1].height))
    hitting=[]
    for raw in attacks[direction]:
        hit=pack(raw,scale);x,y=support(hit,direction)
        hitting.append(move(hit,target[0]-x,target[1]-y))
    hitting[0]=standing.copy();hitting[-1]=standing.copy()
    if direction==0:
        for column,index in enumerate((4,5)):
            face=bite_heads.crop((column*86+42,16,column*86+74,57))
            hitting[index].paste(face,(174,61))
    put(standing,72+direction)
    for i,hit in enumerate(hitting):put(hit,24+direction*8+i)
    # The 18 bat flight poses are copied without recoloring or scaling.
    flight=[]
    for i in range(6):
        x,y=i*144,direction*172
        animal=Image.new('RGBA',(W,H))
        animal.paste(bat.crop((x,y,x+144,y+172)),(72,26))
        flight.append(animal);put(animal,direction*8+i)
    for i,image in enumerate(silhouette_transition(standing,flight[0])):
        put(image,80+direction*18+i)
    for i in range(8):deaths.paste(ash(standing,i,pile),(i*W,direction*H))
    if direction==0:
        standing.crop((72,26,216,198)).save(ROOT/'assets/map-editor/mobs/vampire-purple.png',optimize=True)
atlas.save(ART/'animations/vampire-purple.png',optimize=True)
deaths.save(ART/'deaths/vampire-purple.png',optimize=True)
pile.save(ART/'corpses/vampire-purple-ash.png',optimize=True)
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
print('Packed purple Vampire: fixed-foot two-handed bite, original bat flight, silhouette transformation and contrast ash.')
