# Technical atlas assembly only: preserve the approved character drawing.
# Requires Playwright and Chromium, as used for sprite export.
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
b=Path(__file__).resolve().parents[1]
source=b/'assets/homm2/sources/rogue-idle-approved-source.png'
files={'source':source,'atlas':b/'assets/homm2/animations/rogue.png','death':b/'assets/homm2/deaths/rogue.png'}
urls={k:'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode() for k,p in files.items()}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page()
    result=page.evaluate('''async urls=>{
      const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
      const imgs={};for(const [n,url]of Object.entries(urls)){const i=new Image();i.src=url;await i.decode();imgs[n]=i;}
      const s=canvas(imgs.source.width,imgs.source.height),ctx=s.getContext('2d');ctx.drawImage(imgs.source,0,0);
      const pixels=ctx.getImageData(0,0,s.width,s.height);let x0=s.width,y0=s.height,x1=0,y1=0;
      for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++){
        const i=(y*s.width+x)*4;
        if(pixels.data[i+3]>=160){pixels.data[i+3]=255;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1)}
        else pixels.data.fill(0,i,i+4);
      }ctx.putImageData(pixels,0,0);
      const pose=canvas(288,224),pc=pose.getContext('2d');pc.imageSmoothingEnabled=false;
      const h=150,w=Math.round((x1-x0)*h/(y1-y0));pc.drawImage(s,x0,y0,x1-x0,y1-y0,144-Math.floor(w/2),190-h,w,h);
      const atlas=canvas(imgs.atlas.width,imgs.atlas.height),ac=atlas.getContext('2d');ac.drawImage(imgs.atlas,0,0);
      for(const frame of [0,24,31,48]){const x=(frame%8)*288,y=Math.floor(frame/8)*224;ac.clearRect(x,y,288,224);ac.drawImage(pose,x,y)}
      const death=canvas(imgs.death.width,imgs.death.height),dc=death.getContext('2d');dc.drawImage(imgs.death,0,0);dc.clearRect(0,0,288,224);dc.drawImage(pose,0,0);
      const sprite=canvas(144,172);sprite.getContext('2d').drawImage(pose,72,26,144,172,0,0,144,172);
      const preview=canvas(576,344),vc=preview.getContext('2d');vc.fillStyle='#303642';vc.fillRect(0,0,576,344);vc.imageSmoothingEnabled=false;vc.drawImage(sprite,144,0,288,344);
      return {atlas:atlas.toDataURL(),death:death.toDataURL(),sprite:sprite.toDataURL(),pose:pose.toDataURL(),preview:preview.toDataURL()};
    }''',urls);browser.close()
for key,dest in [('atlas',files['atlas']),('death',files['death']),('sprite',b/'assets/map-editor/mobs/rogue.png')]:
    dest.write_bytes(base64.b64decode(result[key].split(',')[1]))
print('Restored approved Rogue side idle and action boundary frames.')
