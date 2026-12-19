// Apply fixed assistant behaviors to the generated bundle, after legacy migrations.
// Keep DOM IDs for internal handlers, but hide and disable managed controls.
// Do not touch private modules, Combat Pulse or player data.
import fs from 'node:fs';
import path from 'node:path';

export function smartDefaults(bundle) {
 const edit=(id,file,transform)=>{
  const target=path.join(bundle,id,file);
  const input=fs.readFileSync(target,'utf8');
  fs.writeFileSync(target,transform(input));
 };
 const once=(s,a,b)=>{
  if(s.split(a).length!==2)throw Error('Smart defaults anchor missing or ambiguous: '+a.slice(0,120));
  return s.replace(a,()=>b);
 };
 const managedLabels=(s,ids)=>{
  for(const id of ids){
   const matches=[...s.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)].filter(m=>m[0].includes('id="'+id+'"'));
   if(matches.length!==1)throw Error('Missing managed setting label: '+id);
   const old=matches[0][0];
   const hidden=old.replace('<label','<label hidden style="display:none!important" data-managed-setting="'+id+'"').replace('id="'+id+'"','id="'+id+'" disabled');
   s=once(s,old,hidden);
  }
  return s;
 };
 edit('objective-tracker','plugin.js',s=>{
  s=once(s,'const short = num(src.short, 5, 30, 10);','const short = 10;');
  s=once(s,'types: Array.isArray(src.types) ? types.filter(type => src.types.includes(type) || type === "dungeon" && src.localScopeVersion !== 1) : types,','types: [...types],');
  s=once(s,'acquire: "own", autoBoss: bool(src.autoBoss, true),','acquire: "own", autoBoss: true,');
  s=once(s,'limit: Math.max(num(src.limit, 1, 8, 4), num(src.visible, 1, 4, 2)), visible: num(src.visible, 1, 4, 2),','limit: 4, visible: 4,');
  return once(s,'short, medium: num(src.medium, short, 60, 30),','short, medium: 30,');
 });
 edit('objective-tracker','index.html',s=>{
  s=managedLabels(s,['autoBoss','type-corridor','type-abyss','type-dungeon','visible']);
  return once(s,'Prediction uses internal timing defaults or previously saved values. HP is local to your game client.','Automatically tracks supported nearby objectives. HP is local to your game client; an unobserved objective is never presented as live.');
 });
 edit('hidden-cube-radar','panel.js',s=>{
  // Older opt-outs used to overwrite the fixed defaults during initialization.
  s=once(s,'Object.assign(preferences,{enabled:true,radar:true});','Object.assign(preferences,{enabled:true,radar:true,compact:false});');
  s=once(s,'if (!editedPreferences.has("enabled")) preferences.enabled = saved?.enabled !== false; $("radar-enabled").checked=preferences.enabled;','$("radar-enabled").checked=true;');
  s=once(s,'for (const option of ["sound", "radar", "compact"]) {\n      if (!editedPreferences.has(option) && typeof saved?.[option] === "boolean") preferences[option] = saved[option];','for (const option of ["sound", "radar", "compact"]) {\n      if (option==="sound" && !editedPreferences.has(option) && typeof saved?.[option] === "boolean") preferences[option] = saved[option];');
  s=once(s,'for (const option of ["sound", "radar", "compact"]) {\n    $(option).addEventListener','for (const option of ["sound"]) {\n    $(option).addEventListener');
  return s;
 });
 edit('hidden-cube-radar','index.html',s=>managedLabels(s,['compact']));
 edit('black-cloud-cards','panel.js',s=>{
  s=once(s,"const auto = byId('auto');","const auto = byId('auto');auto.checked=true;");
  s=once(s,'const next = value === "all" ? "all" : "needed";','const next = "needed"; // fixed smart filter');
  s=once(s,'allowAbyss=value!==false;abyssControl.checked=allowAbyss;','allowAbyss=true;abyssControl.checked=true;');
  s=once(s,"selector.value = value === 'all' ? 'all' : 'needed';","selector.value = 'needed';");
  s=once(s,"auto.checked = enabled !== false;","auto.checked = true;");
  // Ignore synthetic/legacy checkbox changes; actual visibility remains game-context driven.
  s=once(s,'void saveAutoOpen(auto.checked);','auto.checked=true;void saveAutoOpen(true);');
  s=once(s,'const value = event.target.value;\n  marketOverlay.setBadgeFilter?.(value);','const value = "needed";event.target.value=value;\n  marketOverlay.setBadgeFilter?.(value);');
  return s;
 });
 edit('black-cloud-cards','index.html',s=>{
  s=managedLabels(s,['auto','allow-abyss','badge-filter']);
  return once(s,'<h2>Badges & collection</h2>','<h2>Shop status</h2><p>Smart badges and verified collection filtering are automatic.</p>');
 });
 // Keep global voice mute and content exceptions. The mechanic library is an
 // explicit advanced override screen; default verified callouts remain enabled.
 edit('boss-telegraph','index.html',s=>once(s,'>Mechanics</button>','>Mechanic overrides</button>'));
}
