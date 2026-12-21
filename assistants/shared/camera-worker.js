/* Hidden Cube only. The worker receives cropped screen samples, never network data. */
importScripts("navigation.js");
self.onmessage=({data})=>{
 const {id,kind,colors,aspect}=data;
 try{
  const result=kind==="locate"?DirectionNavigation.locateMinimap(colors,aspect):
   DirectionNavigation.hybridConeHeading(colors,192,192,aspect);
  self.postMessage({id,result});
 }catch{self.postMessage({id,result:null});}
};
