"""Crop generated poses and pack at 2x resolution, retaining the original side idle.

No new poses are painted here. Source rows supply all limb, jaw and tongue motion.
"""
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
W,H=384,256
VIEW_X,VIEW_Y=80,42
ANCHOR_X,ANCHOR_Y=152,204

def load(name):
 im=Image.open(ROOT/'assets/homm2/sources'/('giant-toad-'+name)).convert('RGBA')
 # Generated transparent exports have negligible-alpha background RGB fringe.
 # A hard alpha edge matches the game's pixel sprites and removes that empty fringe.
 im.putalpha(im.getchannel('A').point(lambda a:255 if a>=128 else 0))
 return im

def grid(im,columns,rows):
 return [[im.crop((round(x*im.width/columns),round(y*im.height/rows),
                   round((x+1)*im.width/columns),round((y+1)*im.height/rows)))
          for x in range(columns)] for y in range(rows)]

main=grid(load('movement-bite.png'),8,7)
special=grid(load('tongue-jump.png'),8,6)
tongue_body=[cell for row in grid(load('tongue-body.png'),4,6) for cell in row]
original=Image.open(ROOT/'assets/map-editor/mobs/giant-toad.png').convert('RGBA').resize((144,172),Image.Resampling.NEAREST)
original.save(ROOT/'assets/map-editor/mobs/giant-toad-idle-2x.png',optimize=True)
base_box=original.getbbox()
target_width=base_box[2]-base_box[0]
target_height=base_box[3]-base_box[1]
ref_box=main[6][0].getbbox()
scale_x=target_width/(ref_box[2]-ref_box[0])
scale_y=target_height/(ref_box[3]-ref_box[1])
frames=[Image.new('RGBA',(W,H)) for _ in range(104)]

# Use one scale for the main sheet and one per directional supplemental row.
# Retain source y-position within each row so the actual jump arc is preserved.
def pack_row(cells,first,sx,sy,reference=None):
 box=(reference or cells[0]).getbbox()
 origin_x=(box[0]+box[2])/2
 origin_y=box[3]
 for i,cell in enumerate(cells):
  scaled=cell.resize((round(cell.width*sx),round(cell.height*sy)),Image.Resampling.NEAREST)
  frame=frames[first+i]
  frame.alpha_composite(scaled,(round(ANCHOR_X-origin_x*sx),round(ANCHOR_Y-origin_y*sy)))
  assert frame.getbbox(),(first,i)

for row in range(6):pack_row(main[row],row*8,scale_x,scale_y)
# The right and mirrored left standing pose remain exactly the original artwork.
frames[48].alpha_composite(original,(VIEW_X,VIEW_Y))
for direction,col in [('down',1),('up',2)]:
 pack_row([main[6][col]],48+col,scale_x,scale_y)

for row in range(6):
 direction=row%3
 # The body opens its mouth; animations.js supplies the single tongue to the
 # selected target. A tongue baked into these frames would create a second one.
 cells=tongue_body[row*8:row*8+8] if row<3 else special[row]
 target=frames[48+direction].getbbox()
 reference=cells[0].getbbox()
 sx=(target[2]-target[0])/(reference[2]-reference[0])
 sy=(target[3]-target[1])/(reference[3]-reference[1])
 pack_row(cells,56+row*8,sx,sy)

# Approved walk poses use the original standing sprite's palette and pixel grid.
# Merge only walking and its matching front/back idles; other actions stay intact.
walk=Image.open(ROOT/'assets/homm2/sources/giant-toad-walk-original-style.png').convert('RGBA')
assert walk.size==(W*4,H*7)
for source_first,destination_first in [(0,0),(8,16),(16,32),(25,49),(26,50)]:
 for offset in range(8 if source_first<24 else 1):
  i=source_first+offset
  frames[destination_first+offset]=walk.crop((i%4*W,i//4*H,i%4*W+W,i//4*H+H))

atlas=Image.new('RGBA',(W*8,H*13))
for i,frame in enumerate(frames):atlas.alpha_composite(frame,(i%8*W,i//8*H))
atlas.save(ROOT/'assets/homm2/animations/giant-toad-original-walk.png',optimize=True)

assert frames[48].crop((VIEW_X,VIEW_Y,VIEW_X+144,VIEW_Y+172)).tobytes()==original.tobytes()
for row in list(range(6))+list(range(7,13)):
    images=frames[row*8:row*8+8]
    assert len({frame.tobytes() for frame in images})==8, (row, 'duplicate frames')
    for frame in images:
        x0,y0,x1,y1=frame.getbbox()
        assert min(x0,y0)>0 and x1<W and y1<H, (row,frame.getbbox())
for frame in frames[56:80]:
    # Allow a few warm skin highlights, but no protruding salmon/pink tongue
    # (the original tongue frames contained hundreds of these pixels).
    salmon_pixels=sum(1 for r,g,b,a in frame.get_flattened_data()
                      if a and r>140 and b>70 and b>g*.75 and g<r*.8)
    assert salmon_pixels<24, 'baked-in pink tongue'
print('Giant toad: 8-frame walk, bite, tongue and jump, 2x source, original side idle preserved.')
