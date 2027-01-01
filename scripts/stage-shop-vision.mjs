import fs from 'node:fs';
import path from 'node:path';

// Season 2 Global (2026-12-16): Brawler's Fist/Gauntlet skin vouchers use
// their own appended item IDs, not the original eight-weapon shop IDs.
// Item IDs checked against https://dbaion2.ru/en/items/<itemId>/; the
// collection IDs follow the existing design's weapon slots 01–08 (+09
// for Fist). Keep the voucher ID distinct from its Closet collection ID.
export function stageBrawlerSkinCatalog(source){
 const anchor='const marketCatalog = {';
 if(source.split(anchor).length!==2)throw Error('Black Cloud market catalog anchor missing or repeated');
 const rows=`  535711131: {"kind":"skin","grade":0,"id":10001109,"name":"Nameless Master (Skin: Fist)"},
  535711132: {"kind":"skin","grade":1,"id":10002109,"name":"Battlefield Debris (Skin: Fist)"},
  535711133: {"kind":"skin","grade":0,"id":10006109,"name":"Abandoned Legacy (Skin: Fist)"},
  535711134: {"kind":"skin","grade":0,"id":10007109,"name":"Golden Legacy (Skin: Fist)"},
  535711135: {"kind":"skin","grade":1,"id":10008109,"name":"Blue Dawn (Skin: Fist)"},
  535711137: {"kind":"skin","grade":1,"id":10010109,"name":"Master's Legacy (Skin: Fist)"},
  535711138: {"kind":"skin","grade":2,"id":10011109,"name":"Legacy of the Forest (Skin: Fist)"},
  535711139: {"kind":"skin","grade":1,"id":10012109,"name":"Glacier's Judgment (Skin: Fist)"},
  535711140: {"kind":"skin","grade":2,"id":10013109,"name":"Heart of Royalty (Skin: Fist)"},
  535711141: {"kind":"skin","grade":1,"id":10014109,"name":"Black Moonlight (Skin: Fist)"},
  535711142: {"kind":"skin","grade":2,"id":10015109,"name":"Shadow Whisper (Skin: Fist)"},
  535711143: {"kind":"skin","grade":1,"id":10016109,"name":"Midnight Veil (Skin: Fist)"},
  535711144: {"kind":"skin","grade":2,"id":10017109,"name":"Eternal Crest (Skin: Fist)"},
  535711145: {"kind":"skin","grade":2,"id":10018109,"name":"Starless Night (Skin: Fist)"},
  535711146: {"kind":"skin","grade":1,"id":10019109,"name":"Ancient Remnant (Skin: Fist)"},
  535711148: {"kind":"skin","grade":2,"id":10022109,"name":"Dark Whisper (Skin: Fist)"},
  535711149: {"kind":"skin","grade":1,"id":10024109,"name":"Divine Light (Skin: Fist)"},
  535711150: {"kind":"skin","grade":2,"id":10025109,"name":"Dragonscale (Skin: Fist)"},
  535711151: {"kind":"skin","grade":2,"id":10026109,"name":"Frozen Time (Skin: Fist)"},
  535711155: {"kind":"skin","grade":2,"id":10033109,"name":"Endsong (Skin: Fist)"},
  535711159: {"kind":"skin","grade":2,"id":10039109,"name":"Endless Veil (Skin: Fist)"},
  535711162: {"kind":"skin","grade":1,"id":10043109,"name":"Heritage Arbiter (Skin: Fist)"},
  535711163: {"kind":"skin","grade":2,"id":10047109,"name":"Verdant Melody (Skin: Fist)"},
  535711164: {"kind":"skin","grade":2,"id":10048109,"name":"Crimson Eclipse (Skin: Fist)"},
  535711165: {"kind":"skin","grade":2,"id":10049109,"name":"Abyssal Fragment (Skin: Fist)"},
  535711166: {"kind":"skin","grade":0,"id":10051109,"name":"Forbidden Ritual (Skin: Fist)"},
  535711167: {"kind":"skin","grade":0,"id":10052109,"name":"Judicator of Truth (Skin: Fist)"},
  535711169: {"kind":"skin","grade":1,"id":10055109,"name":"Shaman's Prayer (Skin: Fist)"},
  535711172: {"kind":"skin","grade":2,"id":10059109,"name":"Royal Crest (Skin: Fist)"},
  535711173: {"kind":"skin","grade":2,"id":10060109,"name":"Dusk Ritual (Skin: Fist)"},
  535711174: {"kind":"skin","grade":2,"id":10064109,"name":"Strange Rift (Skin: Fist)"},
  535711176: {"kind":"skin","grade":1,"id":10066109,"name":"Veiled Blessing (Skin: Fist)"},
  535711177: {"kind":"skin","grade":2,"id":10067109,"name":"Sleeping Token (Skin: Fist)"},
  535711180: {"kind":"skin","grade":2,"id":10079109,"name":"Fate Daeva (Skin: Fist)"},
  535711181: {"kind":"skin","grade":2,"id":10081109,"name":"Ring of Light (Skin: Fist)"},
  535711182: {"kind":"skin","grade":2,"id":10084109,"name":"Vitalis Root (Skin: Fist)"},
  535711184: {"kind":"skin","grade":2,"id":10097109,"name":"Wind Feather (Skin: Fist)"},`;
 // Keep the pinned original archive immutable and reject conflicting data.
 for(const row of rows.split('\n')){
  const id=row.trim().split(':')[0];
  if(source.split('\n').some(line=>line.trimStart().startsWith(id+':')))throw Error('Brawler catalog ID already exists: '+id);
 }
 return source.replace(anchor,anchor+'\n'+rows);
}

export function stageShopVision(bundle){
 const dir=path.join(bundle,'black-cloud-cards');
 const html=path.join(dir,'index.html'),panel=path.join(dir,'panel.js');
 for(const name of ['shop-vision.js','shop-visibility.js','shop-grid.js']){
  fs.copyFileSync(new URL('../assistants/black-cloud-cards/'+name,import.meta.url),path.join(dir,name));
 }
 function replace(text,needle,next){
  if(text.split(needle).length!==2)throw Error('Black Cloud integration anchor is missing or repeated: '+needle.slice(0,100));
  return text.replace(needle,next);
 }
 let page=fs.readFileSync(html,'utf8');
 page=replace(page,'<section class="surface"><div class="section-head"><h2>Current shop stock</h2></div><ol class="cards" id="cards" aria-label="Black Cloud Merchant stock"></ol><p class="empty" id="empty">Open Black Cloud Merchant and switch to Special, Pets or Skins.</p></section>','<details class="surface" id="shop-diagnostics" hidden><summary>Shop detection diagnostics</summary><ol class="cards" id="cards" aria-label="Black Cloud Merchant stock"></ol><p class="empty" id="empty">Open Black Cloud Merchant and switch to Special, Pets or Skins.</p></details>');
 page=replace(page,'<script src="panel.js"></script>','<script src="shop-vision.js"></script><script src="shop-visibility.js"></script><script src="shop-grid.js"></script><script src="panel.js"></script>');
 const controls='<div class="shop-calibration"><h3>2. Automatic shop detection</h3><strong id="shop-progress"></strong><p>Open the Black Cloud Special tab. The refresh timer confirms shop visibility automatically. Badges hide during purchase confirmation and on other screens. The timer confirms visibility; decorative card anchors refine alignment automatically. Manual alignment remains available as a fallback.</p><p id="shop-vision-status" class="status-line" role="status"></p><p id="shop-live-status" class="status-line" role="status"></p></div>';
 page=replace(page,'<details><summary>Advanced badge visibility</summary>','<details id="shop-fallback" hidden><summary>Legacy timeout (not used)</summary>');
 page=replace(page,'<h2>Overlay setup</h2><p>Align badges to your shop layout and run a preview.</p>','<h2>Badge setup</h2><h3>1. Automatic alignment</h3><p>Open Black Cloud normally. Manual alignment is an optional fallback.</p>');
 const preview='<button type="button" id="preview">Test badge layout</button>';
 page=replace(page,preview,'');
 page=replace(page,'<details><summary>Live badge controls</summary>',controls+'<h3>3. Check the result</h3><p>Open Black Cloud: badges should appear. Click an item: badges should disappear. No purchase needed.</p><p id="shop-verify-grid" role="status">Grid: not yet verified</p><p id="shop-verify-purchase" role="status">Purchase: not yet verified</p><div class="toolbar">'+preview+'</div><details><summary>Live badge controls</summary>');
 fs.writeFileSync(html,page);
 let source=stageBrawlerSkinCatalog(fs.readFileSync(panel,'utf8'));
 // Theostone login snapshots can precede the first character event. Unlike
 // the skin cache, keep these session-local and never claim ownership from stale data.
 page=replace(page,'<p id="closet-status" class="status-line">Skin collection: waiting to sync</p>','<p id="closet-status" class="status-line">Skin collection: waiting to sync</p><p id="stone-status" class="status-line">Theostone collection: waiting to sync</p>');
 fs.writeFileSync(html,page);
 source=replace(source,'let pendingCloset = null;','let pendingCloset = null;\nlet pendingStoneSnapshot = null;');
 source=replace(source,'  const closet = skinsByCharacter.get(closetOwner);',`  const closet = skinsByCharacter.get(closetOwner);
  const stoneCollection = stonesByCharacter.get(closetOwner);
  byId('stone-status').textContent = stoneCollection
    ? 'Theostone collection: '+stoneCollection.size+' owned types · Synced'
    : pendingStoneSnapshot && Date.now()-pendingStoneSnapshot.at<=15000
      ? 'Theostone collection: waiting for character identity'
      : 'Theostone collection: waiting for a verified snapshot (relog if needed)';`);
 source=replace(source,'  character = identity(player);',`  character = identity(player);
  if(pendingStoneSnapshot){
    const snapshot=pendingStoneSnapshot;pendingStoneSnapshot=null;
    if(Date.now()-snapshot.at<=15000&&!stonesByCharacter.has(next))rememberCollection(stonesByCharacter,next,snapshot.ids);
  }`);
 source=replace(source,'    stonesByCharacter.clear();','    stonesByCharacter.clear();\n    pendingStoneSnapshot = null;');
 source=replace(source,`a2.on('decoded:theostones-owned', (data, meta) => {
  const owner = characterKey(meta?.character || character);
  if (gameRunning === false || !owner || !Array.isArray(data?.stones)) return;
  const stones = new Set();
  for (let i = 0; i < Math.min(data.stones.length, COLLECTION_SCAN_LIMIT) && stones.size < closetIdLimit; i++) {
    const row = data.stones[i];
    if (validId(row?.stone) && validCount(row?.count) && row.count > 0) stones.add(row.stone);
  }
  rememberCollection(stonesByCharacter, owner, stones);
  updateCards(true);
});`,`a2.on('decoded:theostones-owned', (data, meta) => {
  if(gameRunning===false)return;
  const stones=window.CompanionShopGrid.stoneSnapshot(data,Math.min(COLLECTION_SCAN_LIMIT,closetIdLimit));
  if(!stones)return;
  const owner=characterKey(meta?.character)||characterKey(character);
  if(!owner){
    pendingStoneSnapshot={ids:stones,at:Date.now()};
  }else{
    pendingStoneSnapshot=null;
    rememberCollection(stonesByCharacter,owner,stones);
  }
  refreshClosetView();
});`);

 source=replace(source,'  const mappingFor = (view)',`  let visibilityEpoch=0;
  const closing=new Map();
  const vision = window.createShopVisibility({
    get: id => document.getElementById(id),
    sample: anchors => a2.sampleBlackCloudShop(anchors),
    eligible: () => !suspended && gameRunning !== false,
    change: rect => {
      if(!mode||!vision.allowed()){
        visibilityEpoch++;
        clearTimeout(retryTimer);retryTimer=null;syncFailures=0;
        // Native closes do not wait for the serialized rendering queue.
        void closeOther(new Set()).catch(()=>requestSync());
      }
      if(rect&&!window.CompanionShopVision.sameRect(rect,gameWindow)){
        gameWindow=rect;
        measureDisplay=true;
        draw();
      }else if(!rect){
        trackGameWindow();
        updateHideTimer();
      }
      requestSync();
    },
    expired: () => setMode(null),
    closeBadges: () => { if(mode)setMode(null); },
  });

  const mappingFor = (view)`);
 source=replace(source,'    if (!mode) {\n      gameWindow = null;','    if (!mode || mode === "live" && vision.enabled()) {\n      gameWindow = null;');
 source=replace(source,'    if (suspended) return closeOther(new Set());','    if (suspended || !vision.allowed()) return closeOther(new Set());');
 source=replace(source,'      if (mode !== active) return;\n      const card =','      if (mode !== active || !vision.allowed()) return requestSync();\n      const card =');
 source=replace(source,'    if (suspended) return;\n    const previous = opened.get(name);','    if (suspended || !vision.allowed()) return;\n    const previous = opened.get(name);');
 source=replace(source,'    if (suspended) return;\n    if (resized) {','    if (suspended || !vision.allowed()) return;\n    if (resized) {');
 source=replace(source,'    if (suspended) return;\n    if (position && (resized || moved))','    if (suspended || !vision.allowed()) return;\n    if (position && (resized || moved))');
 source=replace(source,"    if (mode !== 'live') return;\n    timedStock","    if (mode !== 'live' || vision.enabled()) return;\n    timedStock");
 source=replace(source,'    trackGameWindow();\n    requestSync();\n    draw();','    trackGameWindow();\n    vision.watch(mode === "live");\n    requestSync();\n    draw();');
 source=replace(source,"    mode = 'align';\n    shopRecognized","    mode = 'align';\n    vision.watch(false);\n    shopRecognized");
 source=replace(source,'      pendingMenuStock = null;\n      if (mode === "live" || mode === "edit")','      pendingMenuStock = null;\n      if (mode === "live" && vision.invalidate()) return;\n      if (mode === "live" || mode === "edit")');
 source=replace(source,"      pendingMenuStock = null;\n      if (mode === 'live' || mode === 'edit') {","      pendingMenuStock = null;\n      if (mode === 'live' && vision.invalidate()) return;\n      if (mode === 'live' || mode === 'edit') {");
 source=replace(source,'      a2.storage.get(\'card-alignment\').catch(() => null), a2.storage.get(\'slot-mappings\').catch(() => null),','      a2.storage.get(\'card-alignment\').catch(() => null), a2.storage.get(\'slot-mappings\').catch(() => null), vision.load(),');
 // Calibrated visual mode is started by fresh shop stock, not generic menu-open events.
 source=replace(source,"    if (menuOpen === false) {\n      if (fresh && view?.cards.length) {","    if (menuOpen === false && !vision.enabled()) {\n      if (fresh && view?.cards.length) {");
 source=replace(source,"    if (pending && Date.now() <= pending.until && view?.key === pending.key) onStock(view, true);","    if (!vision.enabled() && pending && Date.now() <= pending.until && view?.key === pending.key) onStock(view, true);");
 // Calibrated auto-matching/slot editing is also visually gated; manual align/preview remain independent.
 source=replace(source,'vision.watch(mode === "live");','vision.watch(mode === "live" || mode === "edit");');
 source=replace(source,"      if (mode === \"live\" && vision.invalidate()) return;","      if ((mode === \"live\" || mode === \"edit\") && vision.invalidate()) return;");
 source=replace(source,"      if (mode === 'live' && vision.invalidate()) return;","      if ((mode === 'live' || mode === 'edit') && vision.invalidate()) return;");

 // Persist the one shop-specific Abyss opt-out. Existing radar behavior is untouched.
 source=replace(source,"const inAbyss = () => ABYSS_MAPS.has(shopMap);",`let allowAbyss=true;
const abyssControl=byId('allow-abyss');abyssControl.checked=true;
const inAbyss=()=>!allowAbyss&&ABYSS_MAPS.has(shopMap);
const saveAllowAbyss=window.MrEzLatestWriter(value=>a2.storage.set('allow-abyss',value),error=>{if(error){widgetError='Could not save shop settings.';if(panelVisible)draw();}});
function applyAllowAbyss(value){
  allowAbyss=value!==false;abyssControl.checked=allowAbyss;
  if(inAbyss()){
    board=pendingStock=viewCache=null;lastCards=null;viewDirty=true;
    if(redrawTimer!==null){clearTimeout(redrawTimer);redrawTimer=null;}
  }
  marketOverlay.setSuspended(inAbyss());
  draw();
}
abyssControl.addEventListener('change',()=>{
  editedShop.add('allow-abyss');applyAllowAbyss(abyssControl.checked);
  void saveAllowAbyss(allowAbyss);
});`);
 source=replace(source,"const enteringAbyss = ABYSS_MAPS.has(data.map);","const enteringAbyss = !allowAbyss && ABYSS_MAPS.has(data.map);");
 source=replace(source,"a2.storage.get('auto-open').then((enabled) => {", "a2.storage.get('allow-abyss').then(value=>{if(!editedShop.has('allow-abyss'))applyAllowAbyss(value);}).catch(()=>{}), a2.storage.get('auto-open').then((enabled) => {");
 // Priority native close, with one pending close per name. Reopening waits
 // for a close already in flight; an obsolete open closes itself.
 const oldClose=`  async function closeOther(keep) {
    let failure = null;
    for (const name of opened.keys()) {
      if (keep.has(name)) continue;
      try {
        await a2.widgets.close(name);
        opened.delete(name);
        sent.delete(name);
        screenReports.delete(name);
      } catch (error) { failure ||= error; }
    }
    if (failure) throw failure;
  }`;
 source=replace(source,oldClose,`  function closeOne(name) {
    if(closing.has(name))return closing.get(name);
    const task=Promise.resolve().then(()=>a2.widgets.close(name)).then(()=>{
      opened.delete(name);sent.delete(name);screenReports.delete(name);
    }).finally(()=>closing.delete(name));
    closing.set(name,task);return task;
  }
  async function closeOther(keep) {
    const results=await Promise.allSettled([...opened.keys()].filter(name=>!keep.has(name)).map(closeOne));
    const failed=results.find(result=>result.status==="rejected");
    if(failed)throw failed.reason;
  }`);
 const showStart=source.indexOf('  async function show(name, frame, content) {');
 const showEnd=source.indexOf('  function closeOne(name)',showStart);
 if(showStart<0||showEnd<0)throw Error('Missing shop show boundary');
 let show=source.slice(showStart,showEnd);
 show=replace(show,'    if (suspended || !vision.allowed()) return;\n    const previous = opened.get(name);',`    const revision=visibilityEpoch,active=mode;
    const current=()=>!suspended&&vision.allowed()&&mode===active&&visibilityEpoch===revision;
    if(!current())return;
    if(closing.has(name))await closing.get(name);
    if(!current())return;
    const previous = opened.get(name);`);
 show=show.replaceAll('if (suspended || !vision.allowed()) return;', 'if (!current()) return;');
 show=replace(show,'      opened.set(name, { width: frame.width, height: frame.height });','      opened.set(name, { width: frame.width, height: frame.height });\n      if(!current()){await closeOne(name);return;}');
 // Guard after the last asynchronous move/send; never leave an obsolete badge.
 show=replace(show,'      await a2.widgets.send(name, content);\n      sent.set(name, content);','      try { await a2.widgets.send(name, content); } catch(error) { if(current())throw error; }\n      if(!current()){if(opened.has(name))await closeOne(name);return;}\n      sent.set(name, content);');
 source=source.slice(0,showStart)+show+source.slice(showEnd);
 const syncStart=source.indexOf('  async function sync() {'),syncEnd=source.indexOf('  function updateHideTimer()',syncStart);
 if(syncStart<0||syncEnd<0)throw Error('Missing shop sync boundary');
 let sync=source.slice(syncStart,syncEnd);
 sync=replace(sync,'    const active = mode;','    const active = mode, revision=visibilityEpoch;\n    const current=()=>mode===active&&vision.allowed()&&!suspended&&revision===visibilityEpoch;');
 sync=sync.replaceAll('if (mode !== active || !vision.allowed()) return requestSync();','if (!current()) return;').replaceAll('if (mode !== active) return;','if (!current()) return;');
 sync=replace(sync,'    const names = new Set([closeName]);','    const names = new Set([closeName]);\n    const batch=[];\n    const flush=async()=>{const results=await Promise.allSettled(batch.splice(0));const failed=results.find(result=>result.status==="rejected");if(failed&&current())throw failed.reason;};');
 sync=replace(sync,'      if (!current()) return;\n      const card =','      if (!current()) {await flush();return;}\n      const card =');
 sync=replace(sync,'      await show(name, frame, {','      batch.push(show(name, frame, {');
 sync=replace(sync,'        live: mode === \'live\', shade: dim ? ownedFrame.shade : undefined, shadeOnly,\n      });\n    }','        live: mode === \'live\', shade: dim ? ownedFrame.shade : undefined, shadeOnly,\n      }));\n      if(batch.length>=3)await flush();\n    }\n    await flush();if(!current())return;');
 source=source.slice(0,syncStart)+sync+source.slice(syncEnd);


 // Unified live grid, leaving the existing interactive preview and manual modes intact.
 source=replace(source,"  const mappingFor = (view)","  const gridName='cloud-shop-grid';\n  let lastLiveStock=null;\n  const mappingFor = (view)");
 source=replace(source,"    if (calibration && auto.checked && fresh && view?.cards.length","    if (fresh && view?.key && mode==='live' && lastLiveStock!==view.key){lastLiveStock=view.key;vision.invalidate();}\n    if (auto.checked && fresh && view?.cards.length");
 source=replace(source,"    mode = suspended ? null : next;\n    next = mode;","    mode = suspended ? null : next;\n    if(mode==='live')lastLiveStock=stockView()?.key??null;\n    if(!mode){visibilityEpoch++;void closeOther(new Set()).catch(()=>requestSync());}\n    next = mode;");
 source=replace(source,"    let layout = shopLayout(scaleCalibration(calibration, targetDisplay())) || shopLayout(calibration);","    let layout = shopLayout(scaleCalibration(calibration, targetDisplay())) || shopLayout(calibration);\n    if(active==='live')return syncGrid(current);\n    if(!layout&&targetDisplay())layout=shopLayout(estimateCalibration(targetDisplay()));");
 source=replace(source,"    const task=Promise.resolve().then(()=>a2.widgets.close(name)).then(()=>{\n      opened.delete(name);sent.delete(name);screenReports.delete(name);","    const task=Promise.resolve().then(()=>a2.widgets.close(name)).then(async()=>{\n      opened.delete(name);sent.delete(name);screenReports.delete(name);\n      // Native close keeps the page warm. Clear its previous stock while hidden.\n      if(name===gridName)await a2.widgets.send(name,{view:'grid',cards:[]}).catch(()=>{});");
 source=replace(source,"    if (mode && (name === closeName || name === cardWidget(firstAnchor)) && data?.display)","    if (mode && (name === closeName || name === gridName || name === cardWidget(firstAnchor)) && data?.display)");
 source=replace(source,"        if (name === closeName && mode && mode !== 'align') {","        if (name === gridName && mode==='live'){\n          if(Number.isFinite(data.display?.dpi)&&data.display.dpi>0&&data.display.dpi<=8){gridDpi=data.display.dpi;requestSync();}\n        }else if (name === closeName && mode && mode !== 'align') {");
 source=replace(source,'  async function sync() {',"  let gridDpi=null,gridViewport=null;\n  async function syncGrid(current){\n    const view=stockView(), rect=gameWindow;\n    if(!current()||!view||!rect)return closeOther(new Set());\n    if(!window.CompanionShopVision.sameRect(gridViewport,rect)){gridViewport={...rect};gridDpi=null;}\n    const dpi=gridDpi||display?.dpi||calibration?.dpi||window.devicePixelRatio||1;\n    const target={...rect,dpi};\n    const autoCalibration=window.CompanionShopGrid.calibration(rect,vision.anchor(),shopPositions,dpi);\n    const saved=scaleCalibration(calibration,target);\n    const measured=vision.cardLayout();
    // At extreme proportions the timer may predict outer cards beyond the
    // viewport. Use that estimate only when measured card pins can refine it.
    const usableAuto=autoCalibration&&(!autoCalibration.requiresAnchors||measured)?autoCalibration:null;
    let layout=shopLayout(usableAuto)||shopLayout(saved)||shopLayout(estimateCalibration(target));
    if(measured&&usableAuto)layout=window.CompanionShopGrid.refine(layout,rect,measured);
    else if(saved)layout=shopLayout(saved)||layout;
    if(!layout)return closeOther(new Set());\n    const mapping=mappingFor(view),byListing=new Map(view.cards.map(card=>[card.listing,card]));\n    const entries=layout.points.map((_,slot)=>{\n      const card=byListing.get(mapping[slot]);\n      return {slot,card};\n    }).filter(entry=>entry.card);\n    const grid=window.CompanionShopGrid.compose(layout,entries);\n    if(!grid)return closeOther(new Set());\n    // Do not display obsolete stock or manual windows alongside the live grid.\n    await closeOther(new Set([gridName]));\n    if(!current())return;\n    await show(gridName,grid.frame,{view:'grid',cards:grid.cards,live:true});\n  }\n\n  async function sync() {");
 const widgetFile=path.join(dir,'widget.js');let widget=fs.readFileSync(widgetFile,'utf8');
 widget=replace(widget,"  if (activeView === 'card') {","  if (activeView === 'card' || activeView === 'grid') {");
 widget=replace(widget,"  watchesDisplay = activeView === 'close-overlay' || (activeView === 'anchor' && !data.end);","  watchesDisplay = activeView === 'grid' || activeView === 'close-overlay' || (activeView === 'anchor' && !data.end);");
 widget=replace(widget,"    case 'card':","    case 'grid':\n      if(Array.isArray(data.cards)&&data.cards.length)content=renderGrid(data.cards);\n      break;\n    case 'card':");
 widget=replace(widget,"a2.on('widget', (data) => {","function renderGrid(cards){\n  const root=node('div','market-grid');\n  for(const entry of cards){\n    if(!entry?.card||![entry.x,entry.y,entry.w,entry.h].every(Number.isFinite))continue;\n    const cell=node('div','market-cell'+(entry.sale?.featured?' featured-sale':''));\n    Object.assign(cell.style,{left:entry.x+'px',top:entry.y+'px',width:entry.w+'px',height:entry.h+'px'});\n    if(entry.dim)cell.append(node('div','market-shade'));\n    if(!entry.hideLabel){\n      const label=badge({...entry.card,discount:null});label.classList.add('market-label');\n      if(!entry.card.soldOut&&!entry.card.maxed&&(entry.card.pveTier||entry.card.pvpTier)&&entry.card.note)label.append(node('span','market-collection-note',entry.card.note));\n      Object.assign(label.style,{left:entry.badgeX+'px',top:entry.badgeY+'px',width:Math.max(0,entry.badgeWidth-2)+'px'});\n      cell.append(label);\n    }\n    if(entry.sale){\n      const sale=node('div','market-sale'+(entry.sale.featured?' market-sale-featured':''),'−'+entry.sale.value+'%');\n      sale.setAttribute('aria-label',entry.sale.value+'% discount'+(entry.sale.featured?' · exceptional sale':''));\n      cell.append(sale);\n    }\n    root.append(cell);\n  }\n  return root;\n}\n\na2.on('widget', (data) => {");
 widget=replace(widget,"  surface.hidden = !content && !shade;","  surface.classList.toggle('market-grid-surface',activeView==='grid');\n  surface.hidden = !content && !shade;");
 widget=replace(widget,"end ? 'Bottom-right card' : 'Top-left card'","end ? 'Bottom-right card · align crosshair' : 'Top-left card · align crosshair'");
 fs.writeFileSync(widgetFile,widget);
 fs.appendFileSync(path.join(dir,'shop-style.css'),"\n/* Live market: one transparent, non-interactive surface; original preview and\n   interactive calibration remain isolated. All card annotations commit together. */\n.market-grid-surface{position:fixed;inset:0;margin:0;padding:0;overflow:hidden;pointer-events:none}\n.market-grid{position:absolute;inset:0;pointer-events:none;font-variant-numeric:tabular-nums}\n.market-cell{position:absolute;pointer-events:none;isolation:isolate;container-type:inline-size}\n.market-shade{position:absolute;inset:0;background:rgb(0 0 0 / 65%);clip-path:polygon(3% 0,97% 0,100% 2%,100% 86%,50% 100%,0 86%,0 2%)}\n.market-cell .market-label{position:absolute;z-index:1;box-sizing:border-box;max-width:100%;padding:4px 6px;gap:2px;border-radius:5px;background:var(--badge-base);font-size:clamp(9px,7cqw,14px);line-height:1.15}\n.market-cell .stone-effect,.market-cell .pvp-label,.market-cell .pve-label,.market-collection-note{font-size:clamp(9px,6cqw,13px)}\n.market-sale{position:absolute;z-index:2;top:4%;right:5%;padding:2px 6px;border:1px solid #9d8b65;border-radius:5px;color:#e9dbbb;background:#24221ee8;font-size:clamp(9px,6.7cqw,14px);font-weight:700;line-height:1.2;white-space:nowrap}\n.market-sale-featured{top:3%;right:4%;padding:4px 8px;border-color:#ffe5a4;color:#23180c;background:#f5d58f;font-size:clamp(12px,9cqw,20px);font-weight:850}\n.featured-sale::before{content:\"\";position:absolute;inset:0;border:2px solid #f9d48a;border-radius:9px 9px 18px 18px;clip-path:polygon(0 0,100% 0,100% 30%,97% 30%,97% 7%,3% 7%,3% 30%,0 30%);pointer-events:none}\n\n.anchor{position:relative}.anchor::after{content:\"+\";position:absolute;left:0;top:0;transform:translate(-50%,-50%);font-size:22px;line-height:1;color:#ffda91;text-shadow:0 0 4px #000;pointer-events:none}\n");

 fs.writeFileSync(panel,source);
}
