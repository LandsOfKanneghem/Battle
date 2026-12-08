"""Pack Specter idles/gaze and derive matching motion from Shadow's atlas.
All transforms use one fixed scale/anchor per direction. Shadow art is not edited.
"""
from pathlib import Path
from PIL import Image,ImageChops
ROOT=Path(__file__).resolve().parents[1];ART=ROOT/'assets/homm2';SRC=ART/'sources/specter'
W,H=320,256
shadow=Image.open(ART/'animations/shadow-waist-red-070-8.png').convert('RGBA')
out=Image.new('RGBA',(W*4,H*16))
def frame(im,index):return im.crop((index%4*W,index//4*H,index%4*W+W,index//4*H+H))
def blackbox(im):
 mask=Image.new('L',im.size)
 mask.putdata([255 if a>=100 and max(r,g,b)<20 and max(r,g,b)-min(r,g,b)<6 else 0 for r,g,b,a in im.get_flattened_data()])
 return mask,mask.getbbox()
def red(im):
 return Image.frombytes('RGBA',im.size,bytes(v for r,g,b,a in im.get_flattened_data() for v in
  ((b,r,round(g*.35),a) if b>r*1.3 and b>g*1.15 else (r,g,b,a))))
light=Image.open(SRC/'eye-glow.png').convert('RGBA').resize((11,11),Image.Resampling.NEAREST)
def eyes(im,points):
 layer=Image.new('RGBA',im.size)
 for x,y in points:layer.alpha_composite(light,(x-5,y-5))
 emission=Image.new('RGB',im.size);emission.paste(layer.convert('RGB'),(0,0),layer.getchannel('A'))
 result=ImageChops.screen(im.convert('RGB'),emission).convert('RGBA')
 result.putalpha(ImageChops.lighter(im.getchannel('A'),layer.getchannel('A')))
 return result
for index in range(40):
 im=frame(shadow,index);colored=red(im)
 if index<16 or index in (24,25,28,29,30,31,32,33,34,35):
  side=index<8 or index==24 or 28<=index<=31
  mask,_=blackbox(im)
  points=[(x,y) for y in range(65,150) for x in range(163,191) if mask.getpixel((x,y))]
  top=min(y for x,y in points)
  row=[x for x in range(145,212) if mask.getpixel((x,top+14))]
  cx=(min(row)+max(row))//2
  positions=[(max(row)-2,top+14)] if side else [(cx-5,top+14),(cx+5,top+14)]
  colored=eyes(colored,positions)
 out.alpha_composite(colored,(index%4*W,index//4*H))
for direction,idle in [('side',24),('front',25),('back',26)]:
 original=Image.open(SRC/f'idle-{direction}.png').convert('RGBA')
 om,ob=blackbox(original);tm,tb=blackbox(frame(shadow,idle))
 scale=(tb[3]-tb[1])/(ob[3]-ob[1])
 def waist(mask,box):
  b=mask.crop((0,box[3]-4,mask.width,box[3])).getbbox();return (b[0]+b[2])/2
 dx=round(waist(tm,tb)-waist(om,ob)*scale);dy=round(tb[3]-ob[3]*scale)
 def pack(source):
  size=(round(source.width*scale),round(source.height*scale))
  result=Image.new('RGBA',(W,H));result.alpha_composite(source.resize(size,Image.Resampling.NEAREST),(dx,dy));return result
 # Gaze frames share the padded724x725 idle canvas and a single transform.
 padded=Image.new('RGBA',(724,725));padded.alpha_composite(original)
 resting=pack(padded)
 out.paste(resting,(idle%4*W,idle//4*H))
 if direction!='back':
  gaze=Image.open(SRC/f'gaze-{direction}.png').convert('RGBA')
  for i in range(12):
   source=gaze.crop((i%4*724,i//4*725,(i%4+1)*724,(i//4+1)*725))
   current=pack(source);idx=(40 if direction=='side' else 52)+i
   out.paste(current,(idx%4*W,idx//4*H))
   if i in (0,11):assert current.tobytes()==resting.tobytes()
 print(direction,'scale',scale,'origin',dx,dy)
out.save(ART/'animations/specter.png',optimize=True)
frame(out,24).crop((60,42,260,214)).save(ROOT/'assets/map-editor/mobs/specter.png',optimize=True)
front=frame(out,25)
# Standard dark navy portrait backdrop; retain approved translucent silhouette.
portrait=Image.new('RGBA',(128,128))
for y in range(128):
 color=(round(8*(1-y/127)),round(26*(1-y/127))+3,round(56*(1-y/127))+12,255)
 portrait.paste(color,(0,y,128,y+1))
art=front.crop((107,92,266,214)).resize((124,95),Image.Resampling.NEAREST)
portrait.alpha_composite(art,(2,24));portrait.convert('RGB').save(ART/'portraits/portrait-specter.png',optimize=True)
icon=Image.new('RGBA',(64,64),'black');head=front.crop((153,103,204,143)).resize((64,50),Image.Resampling.NEAREST);icon.alpha_composite(head,(0,7));icon.save(ART/'spells/spell-terrifying-gaze.png',optimize=True)
print('Packed Specter motion, approved idles, 12-frame gaze, portrait and icon.')
