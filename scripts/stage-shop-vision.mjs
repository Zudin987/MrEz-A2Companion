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
 source=replace(source,'  const mappingFor = (view)',`  const vision = window.createShopVisibility({
    get: id => document.getElementById(id),
    sample: () => a2.sampleBlackCloudShop(),
    eligible: () => Boolean(calibration) && !suspended && gameRunning !== false,
    change: rect => {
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
 // Refresh the existing game-viewport poll and timeout when visual settings change.

 fs.writeFileSync(panel,source);
}
