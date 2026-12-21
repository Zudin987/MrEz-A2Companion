/* Hidden Cube only. The worker receives cropped screen samples, never network data. */
importScripts("navigation.js");
const tracker=DirectionNavigation.cameraFrameTracker();
self.onmessage=({data})=>{
 const {id,kind,colors,aspect,at,key}=data;
 try{
  if(kind==="locate")tracker.reset();
  const result=kind==="locate"?DirectionNavigation.locateMinimap(colors,aspect):
   tracker.sample(colors,192,192,aspect,at,key);
  self.postMessage({id,result});
 }catch{self.postMessage({id,result:null});}
};
