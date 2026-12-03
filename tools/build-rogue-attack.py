# Pack generated attack frames around a fixed rear-foot anchor.
# Only attack rows are replaced; approved idle, walking and death remain intact.
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
import json
import argparse
parser=argparse.ArgumentParser()
parser.add_argument('--review-dir',type=Path)
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
source=root/'assets/homm2/sources/rogue-attack-planted-source.png'
atlas=root/'assets/homm2/animations/rogue.png'
urls={k:'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode() for k,p in [('source',source),('other',root/'assets/homm2/sources/rogue-attack-planted-front-back-source.png'),('atlas',atlas)]}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page()
    result=page.evaluate('''async urls=>{
      const W=288,H=224;
      const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
      const imgs={};for(const [n,url]of Object.entries(urls)){const i=new Image();i.src=url;await i.decode();imgs[n]=i;}
      const sources={};
      for(const name of ['source','other']){
        const source=canvas(imgs[name].width,imgs[name].height),ctx=source.getContext('2d');ctx.drawImage(imgs[name],0,0);
        const pixels=ctx.getImageData(0,0,source.width,source.height);
        for(let i=0;i<pixels.data.length;i+=4){if(pixels.data[i+3]>=160)pixels.data[i+3]=255;else pixels.data.fill(0,i,i+4)}
        ctx.putImageData(pixels,0,0);sources[name]=source;
      }
      const bounds=c=>{
        const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let x=c.width,y=c.height,r=0,b=0;
        for(let yy=0;yy<c.height;yy++)for(let xx=0;xx<c.width;xx++)if(a[(yy*c.width+xx)*4+3]){x=Math.min(x,xx);y=Math.min(y,yy);r=Math.max(r,xx+1);b=Math.max(b,yy+1)}
        return {x,y,width:r-x,height:b-y};
      };
      const foot=c=>{
        const b=bounds(c),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        const mask=new Uint8Array(c.width*c.height),seen=new Uint8Array(mask.length),parts=[];
        // Connected leather-boot regions reject isolated coloured edge pixels on the cloak.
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
          if(queue.length>=8)parts.push({x:x0,y:y1,mid:(x0+x1)/2,area:queue.length});
        }
        if(!parts.length)throw new Error('Rear boot anchor missing');
        const left=parts.filter(p=>p.mid<b.x+b.width*.5);
        const candidates=left.length?left:parts;
        candidates.sort((a,b)=>b.area-a.area);
        return {x:candidates[0].x,y:candidates[0].y};
      };
      const atlas=canvas(imgs.atlas.width,imgs.atlas.height),ac=atlas.getContext('2d');ac.drawImage(imgs.atlas,0,0);
      const frames=[],anchors=[];
      for(let row=0;row<3;row++){
        const idle=canvas(W,H);idle.getContext('2d').drawImage(imgs.atlas,row*W,6*H,W,H,0,0,W,H);
        const target=foot(idle), cells=[],source=row===0?sources.source:sources.other;
        for(let col=0;col<8;col++){
          const x=Math.round(col*source.width/8),y=Math.round(row*source.height/3);
          const w=Math.round((col+1)*source.width/8)-x,h=Math.round((row+1)*source.height/3)-y;
          const cell=canvas(w,h);cell.getContext('2d').drawImage(source,x,y,w,h,0,0,w,h);cells.push(cell);
        }
        const scale=bounds(idle).height/bounds(cells[0]).height;
        for(let col=0;col<8;col++){
          const frame=canvas(W,H),fc=frame.getContext('2d');fc.imageSmoothingEnabled=false;
          if(col===0||col===7)fc.drawImage(idle,0,0);
          else{
            const anchor=foot(cells[col]);
            // Fixed scale and rear heel, never centre each moving silhouette.
            const x=Math.round(target.x-anchor.x*scale),y=Math.round(target.y-anchor.y*scale);
            fc.drawImage(cells[col],x,y,Math.round(cells[col].width*scale),Math.round(cells[col].height*scale));
          }
          const actual=foot(frame);
          if(actual.x!==target.x||actual.y!==target.y){
            const aligned=canvas(W,H);aligned.getContext('2d').drawImage(frame,target.x-actual.x,target.y-actual.y);
            fc.clearRect(0,0,W,H);fc.drawImage(aligned,0,0);
          }
          ac.clearRect(col*W,(row+3)*H,W,H);ac.drawImage(frame,col*W,(row+3)*H);
          frames.push(frame);anchors.push({row,col,...foot(frame)});
        }
      }
      const reviews=[];
      for(let col=0;col<8;col++){
        const c=canvas(W*3,H),context=c.getContext('2d');context.fillStyle='#303642';context.fillRect(0,0,c.width,c.height);
        for(let row=0;row<3;row++)context.drawImage(frames[row*8+col],row*W,0);
        reviews.push(c.toDataURL());
      }
      return {atlas:atlas.toDataURL(),reviews,anchors};
    }''',urls);browser.close()
atlas.write_bytes(base64.b64decode(result['atlas'].split(',')[1]))
if args.review_dir:
    args.review_dir.mkdir(parents=True,exist_ok=True)
    for i,data in enumerate(result['reviews']):(args.review_dir/f'{i:02}.png').write_bytes(base64.b64decode(data.split(',')[1]))
    (args.review_dir/'anchors.json').write_text(json.dumps(result['anchors'],indent=2))
print('Packed attack rows with a fixed rear boot anchor, preserving all other frames.')
