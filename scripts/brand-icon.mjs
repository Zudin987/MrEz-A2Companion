import fs from 'node:fs';
import path from 'node:path';
import {deflateSync} from 'node:zlib';
const size=512, rows=Buffer.alloc((size*4+1)*size);
function inside(x,y,points){let c=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
const m=[[105,372],[105,149],[160,149],[256,265],[352,149],[407,149],[407,372],[348,372],[348,235],[256,345],[164,235],[164,372]];
const star=[[397,62],[411,94],[445,108],[411,122],[397,154],[383,122],[349,108],[383,94]];
for(let y=0;y<size;y++)for(let x=0;x<size;x++){const at=y*(size*4+1)+1+x*4;const dx=Math.max(0,85-x,x-(size-85)),dy=Math.max(0,85-y,y-(size-85));if(dx*dx+dy*dy>85*85)continue;const fg=inside(x,y,m)||inside(x,y,star);const c=fg?[221,190,126]:[24,28,36];rows.set([...c,255],at)}
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
function chunk(name,bytes){const type=Buffer.from(name),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(bytes.length);crc.writeUInt32BE(crc32(Buffer.concat([type,bytes])));return Buffer.concat([len,type,bytes,crc])}
const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
const out=path.resolve(process.argv[2]||'companion-icon.png');fs.writeFileSync(out,png);console.log('Generated original Companion icon: '+out);
