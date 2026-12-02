// Match generated floating frames to the approved idle, without changing alpha
// or geometry. Some generated frames have translucent-looking pale RGB baked in.
import fs from 'node:fs';
const bytes=fs.readFileSync(0), width=2048, height=768, length=width*height*4;
if(bytes.length!==length*2)throw new Error('Expected movement and attack RGBA sheets');
const movement=Buffer.from(bytes.subarray(0,length)), idle=bytes.subarray(length);
const tone=(r,g,b)=>Math.round(.2126*r+.7152*g+.0722*b);
const category=(r,g,b)=>r>g*1.5&&r>b*1.5?'belt':r>g+3&&r>b+8&&g>=b*.85?'skin':'cloth';
const key=(r,g,b)=>r*65536+g*256+b;
for(let row=0;row<3;row++){
 const palettes={cloth:[],belt:[],skin:[]},colours=new Set();
 for(let y=row*256;y<(row+1)*256;y++)for(let x=0;x<256;x++){
  const i=(y*width+x)*4;if(idle[i+3]<160)continue;
  const r=idle[i],g=idle[i+1],b=idle[i+2];
  palettes[category(r,g,b)].push([r,g,b]);colours.add(key(r,g,b));
 }
 for(const palette of Object.values(palettes))palette.sort((a,b)=>tone(...a)-tone(...b));
 for(let col=0;col<8;col++){
  const hist={cloth:new Uint32Array(256),belt:new Uint32Array(256),skin:new Uint32Array(256)};
  let alreadyMatched=true;
  for(let y=row*256;y<(row+1)*256;y++)for(let x=col*256;x<(col+1)*256;x++){
   const i=(y*width+x)*4;if(movement[i+3]<160)continue;
   const r=movement[i],g=movement[i+1],b=movement[i+2];
   hist[category(r,g,b)][tone(r,g,b)]++;
   if(!colours.has(key(r,g,b)))alreadyMatched=false;
  }
  if(alreadyMatched)continue; // Rebuilding an already corrected source is exact.
  const tables={};
  for(const [name,bins] of Object.entries(hist)){
   const total=bins.reduce((a,b)=>a+b,0),palette=palettes[name].length?palettes[name]:palettes.cloth;
   let before=0;
   tables[name]=Array.from(bins,count=>{
    const percentile=total?(before+count/2)/total:0;before+=count;
    return palette[Math.min(palette.length-1,Math.floor(percentile*palette.length))];
   });
  }
  for(let y=row*256;y<(row+1)*256;y++)for(let x=col*256;x<(col+1)*256;x++){
   const i=(y*width+x)*4;if(movement[i+3]<160)continue;
   const r=movement[i],g=movement[i+1],b=movement[i+2];
   const colour=tables[category(r,g,b)][tone(r,g,b)];
   movement[i]=colour[0];movement[i+1]=colour[1];movement[i+2]=colour[2];
  }
 }
}
process.stdout.write(movement);
