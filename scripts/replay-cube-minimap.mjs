import fs from 'node:fs';
import vm from 'node:vm';
import {performance} from 'node:perf_hooks';
const N=vm.runInNewContext(fs.readFileSync(new URL('../assistants/shared/navigation.js',import.meta.url),'utf8')+'\nDirectionNavigation',{setTimeout,clearTimeout});
const replay=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(replay.version!==1||!Array.isArray(replay.samples)||replay.samples.length>24)throw Error('Unsupported minimap replay');
const tracker=N.terrainPosition(),camera=N.cameraFrameTracker();
for(const s of replay.samples){
 if(typeof s.frame!=='string'||s.frame.length!==147456||!Number.isFinite(s.at)||!Number.isFinite(s.aspect))throw Error('Invalid frame');
 const rgb=Buffer.from(s.frame,'base64');
 if(rgb.length!==192*192*3)throw Error('Invalid cropped frame');
 const pixels=new Uint32Array(192*192);
 for(let i=0;i<pixels.length;i++)pixels[i]=rgb[i*3]<<16|rgb[i*3+1]<<8|rgb[i*3+2];
 const start=performance.now(),heading=camera.sample(pixels,192,192,s.aspect,s.at,'replay'),estimate=tracker.sample(pixels,s.aspect,s.at,'replay',s.fix);
 console.log(JSON.stringify({at:s.at,recordedHeading:s.heading,heading:heading?.degrees??null,estimate,recordedEstimate:s.estimate,ms:+(performance.now()-start).toFixed(2)}));
}
console.log(tracker.diagnostics());
// No truth labels are manufactured. Compare against independently labeled
// positions or headings before accepting a real-world accuracy claim.
