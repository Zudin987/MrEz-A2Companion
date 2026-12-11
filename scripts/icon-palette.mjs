// Read the uploaded PNGs at packaging time. No image processing in the game overlay.
import fs from 'node:fs';
import {inflateSync} from 'node:zlib';
const paeth=(a,b,c)=>{const p=a+b-c,aa=Math.abs(p-a),bb=Math.abs(p-b),cc=Math.abs(p-c);return aa<=bb&&aa<=cc?a:bb<=cc?b:c;};
export function iconColor(file){
 const b=fs.readFileSync(file);if(b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Not PNG');
 let w,h,depth,type,interlace,palette,alpha;const chunks=[];
 for(let i=8;i+12<=b.length;){const n=b.readUInt32BE(i),tag=b.toString('ascii',i+4,i+8),x=b.subarray(i+8,i+8+n);if(tag==='IHDR'){w=x.readUInt32BE(0);h=x.readUInt32BE(4);depth=x[8];type=x[9];interlace=x[12];}if(tag==='PLTE')palette=x;if(tag==='tRNS')alpha=x;if(tag==='IDAT')chunks.push(x);i+=12+n;}
 const channels={0:1,2:3,3:1,4:2,6:4}[type];if(!channels||!w||!h||w*h>1048576||interlace||!(depth===8||type===3&&[1,2,4].includes(depth)))throw Error('Unsupported icon PNG encoding');
 const stride=Math.ceil(w*channels*depth/8),step=Math.max(1,Math.ceil(channels*depth/8)),raw=inflateSync(Buffer.concat(chunks),{maxOutputLength:(stride+1)*h}),bins=Array.from({length:36},()=>[0,0,0,0]);let prev=Buffer.alloc(stride);
 for(let y=0;y<h;y++){const at=y*(stride+1),f=raw[at],row=Buffer.alloc(stride);for(let i=0;i<stride;i++){const a=i>=step?row[i-step]:0,c=i>=step?prev[i-step]:0,u=prev[i];row[i]=(raw[at+i+1]+([0,a,u,Math.floor((a+u)/2),paeth(a,u,c)][f]??0))&255;}
 for(let x=0;x<w;x++){let r,g,bl,al=255;const j=x*channels;if(type===3){const bit=x*depth,k=(row[bit>>3]>>(8-depth-(bit&7)))&((1<<depth)-1);if(!palette||k*3+2>=palette.length)continue;r=palette[k*3];g=palette[k*3+1];bl=palette[k*3+2];al=alpha?.[k]??255;}else if(type===2||type===6){r=row[j];g=row[j+1];bl=row[j+2];if(type===6)al=row[j+3];}else{r=g=bl=row[j];if(type===4)al=row[j+1];}
 const max=Math.max(r,g,bl),min=Math.min(r,g,bl),delta=max-min;if(al<96||max<70||delta<25)continue;let hue=max===r?(g-bl)/delta:max===g?2+(bl-r)/delta:4+(r-g)/delta;hue=(hue+6)%6;const k=Math.floor(hue*6)%36,weight=(al/255)*(delta/255)**2*(max/255);const q=bins[k];q[0]+=weight;q[1]+=r*weight;q[2]+=g*weight;q[3]+=bl*weight;
 }prev=row;}
 let best=0;const score=i=>bins[(i+35)%36][0]+bins[i][0]+bins[(i+1)%36][0];for(let i=1;i<36;i++)if(score(i)>score(best))best=i;const sum=[0,0,0,0];for(const i of [(best+35)%36,best,(best+1)%36])for(let j=0;j<4;j++)sum[j]+=bins[i][j];if(!sum[0])throw Error('No coloured pixels');let rgb=sum.slice(1).map(v=>v/sum[0]);const lift=Math.max(1,155/Math.max(...rgb));rgb=rgb.map(x=>Math.min(255,Math.round(x*lift)));return '#'+rgb.map(x=>x.toString(16).padStart(2,'0')).join('');
}
