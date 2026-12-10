import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]);
const read=(id,f)=>fs.readFileSync(path.join(root,id,f),'utf8');
const write=(id,f,s)=>fs.writeFileSync(path.join(root,id,f),s);
const manifest=id=>JSON.parse(read(id,'manifest.json'));
const saveManifest=(id,m)=>write(id,'manifest.json',JSON.stringify(m,null,2)+'\n');
function extract(s,begin,end){const a=s.indexOf(begin),b=s.indexOf(end,a);if(a<0||b<a)throw Error('Missing module: '+begin);return s.slice(a,b)}
function singleModule(code,tag,prefix=''){
 return code+'\n'+
 'const real=window.a2;\n'+
 'const root=document.getElementById("host-'+tag+'").attachShadow({mode:"open"});root.append(document.getElementById("'+tag+'-panel").content.cloneNode(true));\n'+
 'const scoped={getElementById:id=>root.getElementById(id),querySelector:s=>root.querySelector(s),querySelectorAll:s=>root.querySelectorAll(s),body:root.querySelector(".module-body"),createElement:(...a)=>document.createElement(...a),createDocumentFragment:()=>document.createDocumentFragment(),createTextNode:s=>document.createTextNode(s),addEventListener:(...a)=>document.addEventListener(...a)};\n'+
 'const api={...real,storage:{get:k=>real.storage.get("'+prefix+'"+k),set:(k,v)=>real.storage.set("'+prefix+'"+k,v)}};\n'+
 tag+'_panel(scoped,api);\n';
}
const invitations='heal-alert',shop='black-cloud-cards',cube='hidden-cube-radar';
let s=extract(read(invitations,'panel.js'),'function smart_panel(document, a2) {','// One real SDK connection;');
write(invitations,'panel.js',singleModule(s,'smart','smart-'));
let m=manifest(invitations);
m.name='Invitation Notifications';m.description='Incoming party invitations and matchmaking previews. No party health monitoring.';
m.permissions=m.permissions.filter(p=>p!=='decoder:party-hp');
m.decoders=m.decoders.filter(d=>d.name!=='party-hp');
m.version='1.7.0';saveManifest(invitations,m);
fs.rmSync(path.join(root,invitations,'heal-style.css'),{force:true});
fs.cpSync(path.join(root,shop),path.join(root,cube),{recursive:true,errorOnExist:true,force:false});
const utility=read(shop,'panel.js');
write(shop,'panel.js',singleModule(extract(utility,'function shop_panel(document, a2) {','function cube_panel(document, a2) {'),'shop'));
write(cube,'panel.js',singleModule(extract(utility,'function cube_panel(document, a2) {','// One real SDK connection;'),'cube','cube-'));
const radarNames=new Set(['shop-map-loaded','cube-spawn','cube-remove','map-position','teleport-position','own-cast-position','own-buff-position','own-buff-position-b']);
m=manifest(shop);
const cubeManifest={...m,id:cube,name:'Hidden Cube',description:'Independent cube radar and key inventory checks.',version:'0.4.0',decoders:m.decoders.filter(d=>radarNames.has(d.name)),permissions:m.permissions.filter(p=>p==='storage'||p==='widgets'||p==='events:character'||p==='events:inventory'||p.startsWith('decoder:')&&radarNames.has(p.slice(8))),hotkeys:[]};
saveManifest(cube,cubeManifest);
m.name='Black Cloud Shop';m.description='Shop stock recommendations and collection tracking.';m.version='0.4.0';
m.decoders=m.decoders.filter(d=>d.name==='shop-map-loaded'||!radarNames.has(d.name));
m.permissions=m.permissions.filter(p=>p!=='events:inventory'&&(!p.startsWith('decoder:')||p==='decoder:shop-map-loaded'||!radarNames.has(p.slice(8))));
saveManifest(shop,m);
const widgets=read(shop,'widget.js');
const adapter=extract(widgets,"const root = document.getElementById('widget-root')","if(tag===");
write(shop,'widget.js',extract(widgets,'function shop_widget(document, a2) {','function cube_widget(document, a2) {')+'\nconst tag="shop";\n'+adapter+'\nshop_widget(scoped,bridged);\n');
write(cube,'widget.js',extract(widgets,'function cube_widget(document, a2) {','const tag = window.a2.widget.name')+'\nconst tag="cube";\n'+adapter+'\ncube_widget(scoped,bridged);\n');
// User-facing status messages only. Keep underlying SDK identifiers intact.
for(const id of [shop,cube]){
 let panel=read(id,'panel.js');
 panel=panel.replaceAll('with A2Tools running','while Companion is running')
 .replaceAll('A2Tools has not detected AION 2','Companion has not detected AION 2')
 .replaceAll('with A2Tools 2.1.7 or later running','while Companion is running')
 .replaceAll('The Aion2Tools plugin host could not start.','The cube radar could not start. Check Diagnostics.');
 write(id,'panel.js',panel);
}
console.log('Split invitations, shop and radar runtime and decoder permissions.');
