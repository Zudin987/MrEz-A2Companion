import fs from 'node:fs';
import path from 'node:path';

export function stageShopVision(bundle){
 const dir=path.join(bundle,'black-cloud-cards');
 const html=path.join(dir,'index.html'),panel=path.join(dir,'panel.js');
 for(const name of ['shop-vision.js','shop-visibility.js']){
  fs.copyFileSync(new URL('../assistants/black-cloud-cards/'+name,import.meta.url),path.join(dir,name));
 }
 function replace(text,needle,next){
  if(text.split(needle).length!==2)throw Error('Black Cloud integration anchor is missing or repeated: '+needle.slice(0,100));
  return text.replace(needle,next);
 }
 let page=fs.readFileSync(html,'utf8');
 page=replace(page,'<section class="surface"><div class="section-head"><h2>Current shop stock</h2></div><ol class="cards" id="cards" aria-label="Black Cloud Merchant stock"></ol><p class="empty" id="empty">Open Black Cloud Merchant and switch to Special, Pets or Skins.</p></section>','<details class="surface" id="shop-diagnostics" hidden><summary>Shop detection diagnostics</summary><ol class="cards" id="cards" aria-label="Black Cloud Merchant stock"></ol><p class="empty" id="empty">Open Black Cloud Merchant and switch to Special, Pets or Skins.</p></details>');
 page=replace(page,'<script src="panel.js"></script>','<script src="shop-vision.js"></script><script src="shop-visibility.js"></script><script src="panel.js"></script>');
 const controls='<div class="shop-calibration"><h3>2. Automatic shop detection</h3><strong id="shop-progress"></strong><p>Open the Black Cloud Special tab. The refresh timer confirms shop visibility automatically. Badges hide during purchase confirmation and on other screens. Changing resolution does not require pixel calibration.</p><p id="shop-vision-status" class="status-line" role="status"></p><p id="shop-live-status" class="status-line" role="status"></p></div>';
 page=replace(page,'<details><summary>Advanced badge visibility</summary>','<details id="shop-fallback" hidden><summary>Legacy timeout (not used)</summary>');
 page=replace(page,'<h2>Overlay setup</h2><p>Align badges to your shop layout and run a preview.</p>','<h2>Badge setup</h2><h3>1. Align the cards</h3><p>Open Black Cloud, then align the badges with the cards.</p>');
 const preview='<button type="button" id="preview">Test badge layout</button>';
 page=replace(page,preview,'');
 page=replace(page,'<details><summary>Live badge controls</summary>',controls+'<h3>3. Check the result</h3><p>Open Black Cloud: badges should appear. Click an item: badges should disappear. No purchase needed.</p><p id="shop-verify-grid" role="status">Grid: not yet verified</p><p id="shop-verify-purchase" role="status">Purchase: not yet verified</p><div class="toolbar">'+preview+'</div><details><summary>Live badge controls</summary>');
 fs.writeFileSync(html,page);
 let source=fs.readFileSync(panel,'utf8');
 source=replace(source,'  const mappingFor = (view)',`  let visibilityEpoch=0;
  const closing=new Map();
  const vision = window.createShopVisibility({
    get: id => document.getElementById(id),
    sample: () => a2.sampleBlackCloudShop(),
    eligible: () => Boolean(calibration) && !suspended && gameRunning !== false,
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


 fs.writeFileSync(panel,source);
}
