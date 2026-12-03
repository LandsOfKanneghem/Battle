# Technical atlas assembly: approved art, whole silhouettes and fixed support foot.
# Retains movement/death except for their matching first idle frame.
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
import json
import argparse
parser = argparse.ArgumentParser()
parser.add_argument('--review-dir', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
paths = {
    'side': root/'assets/homm2/sources/rogue-idle-approved-source.png',
    'stances': root/'assets/homm2/sources/rogue-staggered-idle-source.png',
    'attacks': root/'assets/homm2/sources/rogue-attack-planted-source.png',
    'atlas': root/'assets/homm2/animations/rogue.png',
    'death': root/'assets/homm2/deaths/rogue.png',
}
urls = {k: 'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode() for k,p in paths.items()}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    result = page.evaluate('''async urls=>{
      const W=288,H=224;
      const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
      const encode=c=>c.toDataURL();
      const images={};
      for(const [name,url] of Object.entries(urls)){
        const image=new Image();image.src=url;await image.decode();
        const c=canvas(image.width,image.height),ctx=c.getContext('2d');ctx.drawImage(image,0,0);
        if(['side','stances','attacks'].includes(name)){
          const pixels=ctx.getImageData(0,0,c.width,c.height);
          for(let i=0;i<pixels.data.length;i+=4){if(pixels.data[i+3]>=160)pixels.data[i+3]=255;else pixels.data.fill(0,i,i+4)}
          ctx.putImageData(pixels,0,0);
        }
        images[name]=c;
      }
      const bounds=c=>{
        const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let x=c.width,y=c.height,r=0,b=0;
        for(let yy=0;yy<c.height;yy++)for(let xx=0;xx<c.width;xx++)if(a[(yy*c.width+xx)*4+3]){x=Math.min(x,xx);y=Math.min(y,yy);r=Math.max(r,xx+1);b=Math.max(b,yy+1)}
        return {x,y,width:r-x,height:b-y};
      };
      // A blade can cross a nominal cell boundary. Keep each complete connected
      // character, rather than clipping cells or importing a neighbour's blade.
      const silhouettes=(sheet,columns,rows)=>{
        const w=sheet.width,h=sheet.height,rgba=sheet.getContext('2d').getImageData(0,0,w,h).data;
        const seen=new Uint8Array(w*h),cells=Array(columns*rows),queue=new Int32Array(w*h);
        for(let seed=0;seed<w*h;seed++){
          if(seen[seed]||!rgba[seed*4+3])continue;
          let count=1,x0=w,y0=h,x1=0,y1=0;queue[0]=seed;seen[seed]=1;
          for(let index=0;index<count;index++){
            const p=queue[index],x=p%w,y=Math.floor(p/w);
            x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);
            for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
              const xx=x+dx,yy=y+dy,n=yy*w+xx;
              if(xx<0||yy<0||xx>=w||yy>=h||seen[n]||!rgba[n*4+3])continue;
              seen[n]=1;queue[count++]=n;
            }
          }
          if(count<1000)continue;
          const col=Math.floor((x0+x1)/2/(w/columns)),row=Math.floor((y0+y1)/2/(h/rows)),key=row*columns+col;
          if(cells[key])throw new Error('Two silhouettes in the same source cell');
          const c=canvas(x1-x0,y1-y0),ctx=c.getContext('2d'),out=ctx.createImageData(c.width,c.height);
          for(let i=0;i<count;i++){
            const p=queue[i],x=p%w-x0,y=Math.floor(p/w)-y0;
            out.data.set(rgba.subarray(p*4,p*4+4),(y*c.width+x)*4);
          }
          ctx.putImageData(out,0,0);cells[key]=c;
        }
        if(cells.filter(Boolean).length!==columns*rows)throw new Error('Missing source silhouettes');
        return cells;
      };
      const foot=(c,row)=>{
        const b=bounds(c),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        const mask=new Uint8Array(c.width*c.height),seen=new Uint8Array(mask.length),parts=[];
        for(let y=Math.floor(b.y+b.height*.76);y<b.y+b.height;y++)for(let x=b.x;x<b.x+b.width;x++){
          const i=(y*c.width+x)*4;
          if(a[i+3]&&a[i]>30&&a[i]-a[i+1]>10&&a[i+1]-a[i+2]>5)mask[y*c.width+x]=1;
        }
        for(let seed=0;seed<mask.length;seed++){
          if(!mask[seed]||seen[seed])continue;
          const queue=[seed];seen[seed]=1;let x0=c.width,x1=0,y1=0;
          for(let index=0;index<queue.length;index++){
            const p=queue[index],x=p%c.width,y=Math.floor(p/c.width);
            x0=Math.min(x0,x);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);
            for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
              const xx=x+dx,yy=y+dy,n=yy*c.width+xx;
              if(xx<0||yy<0||xx>=c.width||yy>=c.height||!mask[n]||seen[n])continue;
              seen[n]=1;queue.push(n);
            }
          }
          if(queue.length>=8)parts.push({x:row===2?x1:x0,y:y1,mid:(x0+x1)/2,area:queue.length});
        }
        const selected=parts.filter(p=>row===2?p.mid>b.x+b.width*.5:p.mid<b.x+b.width*.5);
        const candidates=selected.length?selected:parts;
        if(!candidates.length)throw new Error('Support boot anchor missing');
        candidates.sort((a,b)=>b.area-a.area);
        return {x:candidates[0].x,y:candidates[0].y};
      };
      const fit=c=>{
        const b=bounds(c),pose=canvas(W,H),ctx=pose.getContext('2d');ctx.imageSmoothingEnabled=false;
        const h=150,w=Math.round(b.width*h/b.height);
        ctx.drawImage(c,b.x,b.y,b.width,b.height,144-Math.floor(w/2),190-h,w,h);return pose;
      };
      const stanceCells=silhouettes(images.stances,2,1),attackCells=silhouettes(images.attacks,8,3);
      const idle=[fit(images.side),fit(stanceCells[0]),fit(stanceCells[1])];
      const atlas=images.atlas,ac=atlas.getContext('2d'),death=images.death,dc=death.getContext('2d');
      const frames=[],anchors=[];
      for(let row=0;row<3;row++){
        const target=foot(idle[row],row),scale=bounds(idle[row]).height/bounds(attackCells[row*8]).height;
        for(let col=0;col<8;col++){
          const frame=canvas(W,H),fc=frame.getContext('2d');fc.imageSmoothingEnabled=false;
          if(col===0||col===7)fc.drawImage(idle[row],0,0);
          else{
            const cell=attackCells[row*8+col],anchor=foot(cell,row);
            fc.drawImage(cell,Math.round(target.x-anchor.x*scale),Math.round(target.y-anchor.y*scale),Math.round(cell.width*scale),Math.round(cell.height*scale));
            const actual=foot(frame,row);
            if(actual.x!==target.x||actual.y!==target.y){
              const aligned=canvas(W,H);aligned.getContext('2d').drawImage(frame,target.x-actual.x,target.y-actual.y);
              fc.clearRect(0,0,W,H);fc.drawImage(aligned,0,0);
            }
          }
          ac.clearRect(col*W,(row+3)*H,W,H);ac.drawImage(frame,col*W,(row+3)*H);
          frames.push(frame);anchors.push({row,col,...foot(frame,row)});
        }
        // Static idle and starts of movement/death use the exact same stance.
        ac.clearRect(row*W,6*H,W,H);ac.drawImage(idle[row],row*W,6*H);
        ac.clearRect(0,row*H,W,H);ac.drawImage(idle[row],0,row*H);
        dc.clearRect(0,row*H,W,H);dc.drawImage(idle[row],0,row*H);
      }
      const sprite=canvas(144,172);sprite.getContext('2d').drawImage(idle[0],72,26,144,172,0,0,144,172);
      const reviews=[];
      for(let col=0;col<8;col++){
        const c=canvas(W*3,H),context=c.getContext('2d');context.fillStyle='#303642';context.fillRect(0,0,c.width,c.height);
        for(let row=0;row<3;row++)context.drawImage(frames[row*8+col],row*W,0);
        reviews.push(encode(c));
      }
      const still=canvas(W*3,H),sc=still.getContext('2d');sc.fillStyle='#303642';sc.fillRect(0,0,still.width,still.height);
      for(let row=0;row<3;row++)sc.drawImage(idle[row],row*W,0);
      return {atlas:encode(atlas),death:encode(death),sprite:encode(sprite),reviews,still:encode(still),anchors};
    }''', urls)
    browser.close()
for key,path in [('atlas',paths['atlas']),('death',paths['death']),('sprite',root/'assets/map-editor/mobs/rogue.png')]:
    path.write_bytes(base64.b64decode(result[key].split(',')[1]))
if args.review_dir:
    args.review_dir.mkdir(parents=True,exist_ok=True)
    for i,data in enumerate(result['reviews']):
        (args.review_dir/f'{i:02}.png').write_bytes(base64.b64decode(data.split(',')[1]))
    (args.review_dir/'idle.png').write_bytes(base64.b64decode(result['still'].split(',')[1]))
    (args.review_dir/'anchors.json').write_text(json.dumps(result['anchors'],indent=2))
print('Packed approved staggered idles and alternating attacks; retained existing movement and death.')
