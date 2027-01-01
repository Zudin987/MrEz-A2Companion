import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function element(tag) {
  let text = '', classes = new Set(), parent = null;
  const attrs = new Map();
  const el = {
    tagName: tag.toUpperCase(), children: [], style: {}, dataset: {}, hidden: false, title: '',
    get textContent() { return text; }, set textContent(value) { text = String(value); },
    get className() { return [...classes].join(' '); },
    set className(value) { classes = new Set(String(value).split(/\s+/).filter(Boolean)); },
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); },
      toggle(name, force) { const on = force === undefined ? !classes.has(name) : !!force; if (on) classes.add(name); else classes.delete(name); return on; }
    },
    setAttribute(name, value) { attrs.set(name, String(value)); },
    getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
    append(...nodes) { for (const node of nodes) { if (node.parentNode) node.remove(); node.parentNode = el; el.children.push(node); } },
    remove() { if (!parent) return; const index = parent.children.indexOf(el); if (index >= 0) parent.children.splice(index, 1); parent = null; },
    get parentNode() { return parent; },
    set parentNode(value) { parent = value; }
  };
  return el;
}

function widgetHarness() {
  const hud = element('div');
  let created = 0, widget = null;
  const document = {
    querySelector(selector) { assert.equal(selector, '.hud'); return hud; },
    createElement(tag) { created++; return element(tag); }
  };
  const a2 = { on(name, fn) { if (name === 'widget') widget = fn; } };
  vm.runInNewContext(read('assistants/cleric-helper/render-widget.js'), { document, a2, Map, Set, Array, Number, String, Math, JSON });
  return { hud, emit: value => widget(value), created: () => created };
}

{
  const w = widgetHarness();
  const rows = [
    { name: 'Alice', position: true, dead: false, eligible: null },
    { name: 'Bob', position: false, dead: true, eligible: null },
    { name: 'Cara', position: null, dead: null, eligible: null }
  ];
  w.emit({ rows, opacity: 55 });
  assert.equal(w.hud.hidden, false);
  assert.equal(w.hud.style.opacity, '0.55');
  assert.equal(w.hud.children.length, 3);
  const [alice, bob, cara] = w.hud.children;
  assert.equal(alice.children[0].textContent, 'Alice');
  assert.equal(alice.children[1].textContent, '');
  assert(alice.classList.contains('alive') && alice.classList.contains('near'));
  assert(!alice.classList.contains('dead') && !alice.classList.contains('far') && !alice.classList.contains('ready'));
  assert.match(alice.title, /recently observed alive/);
  assert.match(alice.title, /inside estimated range/);
  assert.match(alice.title, /Revival availability unknown/);
  assert.equal(alice.getAttribute('aria-label'), alice.title);
  assert.equal(alice.children[1].getAttribute('aria-hidden'), 'true');
  assert.equal(bob.children[1].textContent, '☠');
  assert(bob.classList.contains('dead') && bob.classList.contains('far') && !bob.classList.contains('alive') && !bob.classList.contains('near'));
  assert.match(bob.title, /recently observed dead/);
  assert.match(bob.title, /outside estimated range/);
  assert.equal(cara.children[1].textContent, '');
  assert(cara.classList.contains('range-unknown'));
  assert(!cara.classList.contains('dead') && !cara.classList.contains('alive') && !cara.classList.contains('far') && !cara.classList.contains('near'));
  assert.match(cara.title, /health unknown/);
  assert.match(cara.title, /range unknown/);
  assert.equal(w.hud.querySelectorAll, undefined);
  assert.equal(w.hud.children.every(tile => tile.getAttribute('role') === 'listitem'), true);

  // Keyed updates keep tile nodes and only change state classes/text.
  const count = w.created();
  w.emit({ rows: [
    { name: 'Alice', position: false, dead: true, eligible: null },
    { name: 'Bob', position: true, dead: false, eligible: null },
    { name: 'Cara', position: null, dead: null, eligible: null }
  ], opacity: 100 });
  assert.equal(w.created(), count, 're-rendering existing roster must reuse DOM');
  assert.equal(w.hud.children[0], alice);
  assert.equal(w.hud.children[1], bob);
  assert(alice.classList.contains('dead') && alice.classList.contains('far') && !alice.classList.contains('alive') && !alice.classList.contains('near'));
  assert(bob.classList.contains('alive') && bob.classList.contains('near') && !bob.classList.contains('dead') && !bob.classList.contains('far'));
  assert.equal(alice.title.includes('recently observed dead'), true);
  assert.equal(w.hud.style.opacity, '1');

  // Ordering changes move the same nodes; duplicates and extra rows stay bounded.
  w.emit({ rows: [
    { name: 'Cara', dead: false },
    { name: 'Alice', dead: true },
    { name: 'Cara', dead: true }
  ], opacity: 150 });
  assert.equal(w.hud.children.length, 2);
  assert.equal(w.hud.children[0], cara);
  assert.equal(w.hud.children[1], alice);
  assert.equal(cara.children[1].textContent, '', 'first duplicate wins');
  assert.equal(w.hud.style.opacity, '1');

  // Six distinct rows are capped at five; markup is text-only.
  const longName = '<img src=x onerror=1>' + 'A'.repeat(60);
  w.emit({ rows: [
    { name: longName, dead: false, position: true },
    { name: 'P2' }, { name: 'P3' }, { name: 'P4' }, { name: 'P5' }, { name: 'P6' }
  ], opacity: 1 });
  assert.equal(w.hud.children.length, 5);
  assert.equal(w.hud.children[0].children[0].textContent, longName.slice(0, 48));
  assert.equal(w.hud.children[0].children[0].children.length, 0, 'names must never be parsed as HTML');
  assert.equal(w.hud.children[4].children[0].textContent, 'P5');
  assert.equal(w.hud.style.opacity, '0.2');

  // Unknown rows and clearing keep the transparent, empty state.
  w.emit({ rows: null, opacity: undefined });
  assert.equal(w.hud.hidden, true);
  assert.equal(w.hud.children.length, 0);
  assert.equal(w.hud.style.opacity, '0.9');
  w.emit({ rows: [{ position: false, dead: true }] });
  assert.equal(w.hud.hidden, true, 'nameless rows are ignored');
  w.emit({ rows: [{ name: '   ' }] });
  assert.equal(w.hud.hidden, true);
}

{
  const css = read('assistants/cleric-helper/cleric.css');
  assert.match(css, /html,body\{background:transparent!important/);
  assert.match(css, /\.hud\{[^}]*background:transparent!important/);
  assert.match(css, /\.hud\[hidden\]\{display:none!important\}/);
  assert.match(css, /\.tile\{[^}]*background:transparent/);
  assert.match(css, /\.tile\.far\{border-color:#f0b35a/);
  assert.match(css, /\.hud\.native\{[^}]*width:100%[^}]*min-width:0[^}]*max-width:none/,'native layout must not inherit 190px minimum width');
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(css, /\.ready\b/);
  assert.match(css,/\.hud\.native \.tile\.res-near::before\{animation:cleric-test-pulse/);
  assert.doesNotMatch(read('assistants/cleric-helper/render-widget.js'), /\.ready\b|HEALTH_TEXT=\{[^}]*ready/i);
  const manifest = JSON.parse(read('assistants/cleric-helper/manifest.json'));
  assert.equal(manifest.id, 'cleric-helper');
  assert.deepEqual(manifest.permissions, ['storage', 'widgets']);
  assert.deepEqual(manifest.decoders, []);
  assert.match(manifest.description, /observed health/i);
  assert.match(manifest.description, /Revival availability is unknown/);
  assert.doesNotMatch(manifest.description, /confirmed|ready check/i);
  const doc = read('docs/cleric-helper-preview.md');
  assert.match(doc, /estimated/i);
  assert.match(doc, /unknown/i);
  assert.match(doc, /live in-game validation/i);
}

function pluginHarness(stored, options = {}) {
  const nodes = new Map(), handlers = new Map(), overlayCalls = [], nativeCalls = [], lockCalls = [], saves = [], widgetLocks = [], widgetCloses = [], windowEvents = new Map();
  const make = id => {
    const node = { id, value: '', checked: false, disabled: false, textContent: '', oninput: null, onchange: null };
    nodes.set(id, node);
    return node;
  };
  for (const id of ['overlay', 'lock', 'opacity', 'percent', 'save-status', 'feedback', 'preview', 'preview-status','mode','alignment','native-settings','manual-settings','strip-lock','retry-alignment','align-status','calibrate','order','manual-x','manual-y','manual-pitch','manual-height']) make(id);
  nodes.get('opacity').value = '90';
  nodes.get('percent').textContent = '90%';
  let timerId = 0;
  const timers = new Map();
  const Companion = {
    overlay(name, size, status) { const calls=name==='native-party'?nativeCalls:overlayCalls;calls.push({ name, size, status }); return payload => calls.push(payload); },
    preference(write, root) { assert.equal(typeof write, 'function'); return async value => { saves.push(value); await write(value); }; },
    async lock(control, previous, report) { lockCalls.push({ control, previous }); return options.lockResult === null ? null : control.checked; }
  };
  const a2 = {
    on(name, fn) { handlers.set(name, fn); },
    ready: async () => {},
    clericAlign: options.align|| (async()=>null),
    storage: { get: async key => { assert.equal(key, 'appearance'); return stored; }, set: async (key, value) => { assert.equal(key, 'appearance'); } },
    widgets: { lock: async value => { widgetLocks.push(value); },close:async name=>widgetCloses.push(name) }
  };
  const document = { getElementById: id => { assert(nodes.has(id), 'missing element #' + id); return nodes.get(id); } };
  const window = { addEventListener: (name, fn) => windowEvents.set(name, fn) };
  vm.runInNewContext(read('assistants/cleric-helper/alignment.js')+'\n'+read('assistants/cleric-helper/plugin.js'), {
    Companion, a2, document, window, Number, Math, String, Error, Promise, JSON,
    setTimeout(fn, ms) { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); }
  });
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  return { nodes, handlers, overlayCalls, nativeCalls, lockCalls, saves, widgetLocks, widgetCloses, windowEvents, timers, flush };
}

{
  const p = pluginHarness({ overlay: true, lock: true, opacity: 42 });
  await p.flush();
  assert.equal(p.overlayCalls[0].name, 'party');
  assert.equal(p.overlayCalls[0].size.width, 600);
  assert.equal(p.overlayCalls[0].size.height, 28);
  assert.equal(p.nodes.get('overlay').disabled, false);
  assert.equal(p.nodes.get('overlay').checked, true);
  assert.equal(p.nodes.get('lock').checked, true);
  assert.equal(p.nodes.get('opacity').value, 42);
  assert.equal(p.nodes.get('percent').textContent, '42%');
  assert.deepEqual(p.widgetLocks, [true]);
  assert.equal(p.overlayCalls.length, 1, 'empty roster does not open the strip');

  const rows = Array.from({ length: 6 }, (_, i) => ({ name: 'P' + (i + 1), dead: i === 0, position: i === 0, eligible: null }));
  p.handlers.get('clericRoster')(rows); await p.flush();
  assert.deepEqual(JSON.parse(JSON.stringify(p.overlayCalls.at(-1))), { rows: JSON.parse(JSON.stringify(rows.slice(0, 5))), opacity: 42 });
  assert.equal(p.timers.size, 1, 'roster refresh schedules one stale-clear timer');
  p.handlers.get('clericRoster')(rows); await p.flush();
  assert.equal(p.timers.size, 1, 'repeated roster refresh replaces the previous timer');
  const timer = [...p.timers.values()][0];
  assert.equal(timer.ms, 2500);
  timer.fn(); await p.flush();
  assert.equal(p.timers.size, 0);
  assert.equal(p.overlayCalls.at(-1), null, 'stale roster closes after 2.5s without updates');

  p.handlers.get('clericRoster')(rows); await p.flush();
  assert.equal(p.timers.size, 1);
  p.handlers.get('game')({ running: true }); await p.flush();
  assert.equal(p.timers.size, 1, 'game still running keeps roster');
  p.handlers.get('clericRoster')([]); await p.flush();
  assert.equal(p.timers.size, 0, 'empty snapshot does not schedule stale timer');
  p.handlers.get('clericRoster')(rows); await p.flush();
  p.handlers.get('game')({ running: false }); await p.flush();
  assert.equal(p.timers.size, 0);
  assert.equal(p.overlayCalls.at(-1), null);

  p.nodes.get('overlay').checked = false;
  p.nodes.get('overlay').onchange(); await p.flush();
  assert.equal(p.overlayCalls.at(-1), null);
  assert.deepEqual(JSON.parse(JSON.stringify(p.saves.at(-1))), { overlay: false, lock: true, opacity: 42, mode:"strip",alignment:"auto",manual:null });

  p.nodes.get('overlay').checked = true;
  p.nodes.get('overlay').onchange(); await p.flush();
  p.handlers.get('clericRoster')(rows); await p.flush();
  p.nodes.get('opacity').value = '77';
  p.nodes.get('opacity').oninput(); await p.flush();
  assert.equal(p.nodes.get('percent').textContent, '77%');
  assert.deepEqual(JSON.parse(JSON.stringify(p.overlayCalls.at(-1))), { rows: JSON.parse(JSON.stringify(rows.slice(0, 5))), opacity: 77 });
  p.nodes.get('opacity').onchange(); await p.flush();
  assert.deepEqual(JSON.parse(JSON.stringify(p.saves.at(-1))), { overlay: true, lock: true, opacity: 77, mode:"strip",alignment:"auto",manual:null });

  p.nodes.get('lock').checked = false;
  await p.nodes.get('lock').onchange();
  await p.flush();
  assert.equal(p.lockCalls.at(-1).previous, true);
  assert.deepEqual(JSON.parse(JSON.stringify(p.saves.at(-1))), { overlay: true, lock: false, opacity: 77, mode:"strip",alignment:"auto",manual:null });

  p.handlers.get('clericRoster')(rows); await p.flush();
  assert.equal(p.timers.size, 1);
  p.windowEvents.get('pagehide')();
  assert.equal(p.timers.size, 0, 'pagehide clears pending timer');
}

{
  const p=pluginHarness({overlay:false,lock:false,opacity:55});await p.flush();
  p.handlers.get('companionTask')('preview'); await p.flush();
  assert.equal(p.overlayCalls.at(-1).preview,true);
  assert.equal(p.overlayCalls.at(-1).rows.length,4);
  assert.equal(p.overlayCalls.at(-1).opacity,55);
  assert.equal(p.saves.length,0,'Preview must not enable or change saved preferences');
  assert.equal(p.timers.size,1);
  p.nodes.get('preview').onclick(); await p.flush();
  assert.equal(p.overlayCalls.at(-1),null);
  assert.equal(p.timers.size,0);
  p.nodes.get('preview').onclick(); await p.flush();
  const expiry=[...p.timers.values()][0];assert.equal(expiry.ms,30000);expiry.fn(); await p.flush();
  assert.equal(p.overlayCalls.at(-1),null);
  const locked=pluginHarness({overlay:false,lock:true,opacity:55});await locked.flush();
  locked.nodes.get('preview').onclick();assert.equal(locked.overlayCalls.length,1);
  assert.match(locked.nodes.get('preview-status').textContent,/Unlock/);
}
{
  const p=pluginHarness({overlay:true,lock:false,opacity:55});await p.flush();
  p.nodes.get('preview').onclick(); await p.flush();
  p.handlers.get('clericRoster')([{name:'Live player',dead:false,position:true}]); await p.flush();
  assert.equal(p.overlayCalls.at(-1).preview,undefined);
  assert.equal(p.overlayCalls.at(-1).rows[0].name,'Live player');
}

for (const [stored, expected] of [
  [{ overlay: false, opacity: 999 }, 100],
  [{ overlay: true, opacity: 5 }, 20],
  [{ overlay: true, opacity: 'invalid' }, 90],
  [null, 90]
]) {
  const p = pluginHarness(stored);
  await p.flush();
  assert.equal(p.nodes.get('opacity').value, expected);
  assert.equal(p.nodes.get('percent').textContent, expected + '%');
  assert.equal(p.nodes.get('overlay').checked, stored?.overlay === true);
  assert.equal(p.nodes.get('lock').checked, false);
  assert.equal(p.overlayCalls.length, 1, 'overlay disabled by default or empty roster');
}

{
  const p = pluginHarness({ overlay: true, opacity: 60 }, { lockResult: null });
  await p.flush();
  p.nodes.get('lock').checked = true;
  await p.nodes.get('lock').onchange();
  await p.flush();
  assert.equal(p.lockCalls.length, 1);
  assert.equal(p.saves.length, 0, 'failed lock change must not be saved');
}

{
  // Native Cleric caches must remain context-bound, bounded and never claim verified revival.
  const roster = read('native/companion_roster.rs');
  const health = roster.slice(roster.indexOf('fn companion_cleric_health'));
  assert.match(health, /dbid==0/);
  assert.match(health, /inner\.party_generation,inner\.zone_generation,inner\.instance_generation/);
  assert.match(health, /companion_cleric_health\.len\(\)>=32/);
  assert.match(health, /if \*was_dead\{20000\}else\{5000\}/);
  assert.match(health, /companion_cleric_health\.insert\(id,\(name,server,dbid,dead,now,party_gen,zone_gen,inst_gen\)\)/);

  const prep = read('scripts/prepare.mjs');
  const marker = prep.indexOf("'cleric health cache'");
  const start = prep.lastIndexOf("d=replaceOnce(d,'    companion_meter: Option<companion_meter::Meter>,", marker);
  const tap = prep.indexOf("'cleric frame tap'");
  assert(start > 0 && marker > start && tap > marker);
  const block = prep.slice(start, tap);
  assert.match(block, /companion_cleric_health: std::collections::HashMap<i32, \(String, u16, u64, bool, u64, u64, u64, u64\)>/);
  assert.match(block, /cleric_positions: std::collections::HashMap<u64,\(u32,u32,\[f32;3\],u64,u64,u64,u64\)>/);
  assert.match(block, /cleric_own_position: Option<\(\[f32;3\],u64,u64,u64,u64\)>/);
  assert.match(block, /"dead":dead,"eligible":eligible,"distance":distance_m/);
  assert.match(block, /companion_cleric_health\.retain\([^\n]*\*party==party_gen&&\*zone==zone_gen&&\*inst==inst_gen/);
  assert.equal((block.match(/if \*dead\{20000\}else\{5000\}/g)||[]).length,2,'explicit death has bounded longer lifetime in both cache and lookup');
  assert.match(block, /cleric_positions\.retain\([^\n]*\*party==party_gen&&\*zone==zone_gen&&\*inst==inst_gen/);
  assert.match(block, /cleric_positions\.len\(\)>=32/);
  assert.match(block, /map==0\|\|current_map!=Some\(map\)/);
  assert.match(block, /party!=party_gen\|\|zone!=zone_gen\|\|inst!=inst_gen\|\|own_party!=party_gen\|\|own_zone!=zone_gen\|\|own_inst!=inst_gen/);
  assert.match(block, /map==0\|\|current_map\.and_then\(\|m\|u32::try_from\(m\)\.ok\(\)\)!=Some\(map\)/);
  assert.match(block, /distance\.is_finite\(\)/);
  assert.match(block, /let eligible=if dead==Some\(true\)\{distance_m.map\(\|m\|m<=40.0\)\}else\{None\}/);
  assert.match(block, /own_instance!=instance/);
  assert.match(block, /cleric_positions\.remove\(&key\)/);
  assert.match(block, /own_party_sample/);
  assert.match(block, /if matches!\(opcode,\[0x1c,0x92\]\|\[0x23,0x36\]/);
  assert.match(read('assistants/cleric-helper/render-widget.js'), /eligible===true/);
  assert.doesNotMatch(read('assistants/cleric-helper/plugin.js'), /eligible/);
  assert.match(block,/!companion_roster_ready\(&inner\) \|\| inner.party_members.is_empty\(\)/);
  assert.match(health,/!companion_roster_ready\(inner\)/);
  const ui = read('assistants/cleric-helper/index.html');
  assert.match(ui, /estimated indicator/);
  assert.match(ui, /revival availability remains unknown/i);
}
{
  const w=widgetHarness();
  const anchor=[.1,.1,.2,.05];
  w.emit({mode:'native',opacity:90,rows:[{name:'Normal',dead:false,position:true,anchor},{name:'Far',dead:false,position:false,anchor},{name:'Dead near',dead:true,position:true,eligible:null,anchor},{name:'Dead far',dead:true,position:false,anchor},{name:'Unknown',dead:null,position:null,anchor}]});
  assert.equal(w.hud.children.length,3,'normal and unknown native icons are untouched');
  assert.equal(w.hud.children[0].children[0].textContent,'','Original party name must not be drawn');
  assert(w.hud.children[0].children[0].hidden);
  assert.equal(w.hud.children[0].children[1].textContent,'!');
  assert(w.hud.children[0].classList.contains('far'));
  assert.equal(w.hud.children[0].style.width,'20%');
  assert.equal(w.hud.children[1].children[1].textContent,'☠?');
  assert(!w.hud.children[1].classList.contains('dead-near'));
  assert.equal(w.hud.children[2].children[1].textContent,'☠?');
  assert(w.hud.children[2].classList.contains('far'));
  w.emit({mode:'native',rows:[{name:'Dead near',dead:true,position:true,eligible:true,distance:22,anchor}]});
  assert.equal(w.hud.children[0].children[1].textContent,'✚');
  assert.equal(w.hud.children[0].dataset.distance,'22m');
  assert(w.hud.children[0].classList.contains('res-near'));
  w.emit({mode:'native',rows:[{name:'Dead near',dead:true,position:true,eligible:false,anchor}]});
  assert.equal(w.hud.children[0].children[1].textContent,'☠');
  assert(!w.hud.children[0].classList.contains('dead-near'));
  w.emit({mode:'native',test:true,rows:[{name:'Healthy',dead:false,position:true,anchor},{name:'Unknown',anchor:[.1,.3,.2,.05]}]});
  assert.equal(w.hud.children.length,2,'alignment test draws every verified icon, regardless of live alerts');
  assert(w.hud.classList.contains('testing'));
  w.emit({mode:'native',rows:[{name:'Invalid',dead:true,anchor:[1,2,3,4]}]});assert(w.hud.hidden);
}
{
 const a=vm.runInNewContext(read('assistants/cleric-helper/alignment.js')+'\nClericAlignment');
 const rows=[{name:'A',position:false},{name:'B',dead:true,position:true}];
 const sample={rect:{x:-1920,y:100,width:1920,height:1080},positions:[{name:'B',iconRect:[.1,.3,.02,.03555]},{name:'A',iconRect:[.1,.25,.02,.03555]}]};
 const view=a.payload(sample,rows,70);assert(view);assert(view.bounds[0]<0);assert(view.bounds[2]<50,'Only icon width is occupied');
 // Native party icon geometry is measured in physical pixels. Exercise five
 // HUD proportions without a fixed-size assumption in the renderer.
 for(const proportion of [.65,.8,1,1.2,1.45]){
  const iconSize=.02*proportion;
  const scaled={...sample,positions:sample.positions.map(p=>({...p,iconRect:[p.iconRect[0],p.iconRect[1],iconSize,iconSize*1920/1080]}))};
  const result=a.payload(scaled,rows,70);
  assert(result,'native icon geometry at UI proportion '+proportion);
  assert.equal(result.rows.length,2);
 }
 assert.equal(a.payload({...sample,positions:sample.positions.map(p=>({name:p.name,rect:p.iconRect}))},rows,90),null,'Reject legacy name rectangles');assert.equal(view.rows[0].name,'A');assert(view.rows[0].anchor[1]<view.rows[1].anchor[1]);
 assert.equal(a.payload({...sample,positions:[sample.positions[0],sample.positions[0]]},rows,90),null);
 const config={roster:a.key(rows),order:['B','A'],x:.1,y:.25,pitch:.05,width:.04,height:.012};
 assert.equal(a.manualRects(config,rows)[0][1],.3);
 assert.equal(a.manualRects(config,[rows[1],rows[0]]),null,'manual mapping invalidated on roster order change');
 const p=pluginHarness({overlay:true,mode:'native'},{align:async()=>sample});await p.flush();p.handlers.get('clericRoster')(rows);await p.flush();assert.equal(p.nativeCalls.at(-1).mode,'native');assert.equal(p.overlayCalls.length,1,'native mode never opens the strip');assert.deepEqual(p.widgetCloses,['party'],'native mode closes any cached strip');
 p.handlers.get('clericRoster')([]);await p.flush();assert.equal(p.nativeCalls.at(-1),null);
 const fallback=pluginHarness({overlay:true,mode:'native'});await fallback.flush();fallback.handlers.get('clericRoster')(rows);await fallback.flush();assert.equal(fallback.nativeCalls.length,1,'never open the native widget when alignment is missing');assert.equal(fallback.overlayCalls.length,1,'failed native alignment does not open standalone strip');
}
console.log('PASS Cleric Helper: keyed overlay states, context-bound bounded native cache and fixed preferences.');


{
 const rows=[{name:'Ally',position:false},{name:'Other',position:true}];
 for(const settings of [{overlay:false,mode:'native'},{overlay:true,mode:'strip'}]){
  let scans=0;
  const p=pluginHarness(settings,{align:async()=>{scans++;return null;}});
  await p.flush();p.handlers.get('clericRoster')(rows);p.nodes.get('retry-alignment').onclick();await p.flush();
  assert.equal(scans,0,'disabled/strip attempted capture');
 }
 const sample={rect:{x:0,y:0,width:1920,height:1080},positions:[{name:'Ally',iconRect:[.1,.2,.02,.03555]}]};
 const preview={...sample,preview:true,positions:[{name:"Test row 1",iconRect:[.1,.2,.02,.03555]},{name:"Test row 2",iconRect:[.1,.25,.02,.03555]}]};
 const p=pluginHarness({overlay:true,mode:'native'},{align:async names=>names.length?sample:preview});
 await p.flush();p.handlers.get('clericRoster')(rows);await p.flush();
 assert.equal(p.nativeCalls.at(-1).rows[0].name,'Ally');
 p.handlers.get('clericRoster')([{name:'Ally',position:false},{name:'Other',dead:true}]);await p.flush();assert.equal(p.nativeCalls.at(-1).rows[0].name,'Ally','verified alert is retained even when another alert cannot align');
 p.handlers.get('clericRoster')([{name:'Ally',position:true},{name:'Other',dead:true}]);await p.flush();
 assert.equal(p.nativeCalls.at(-1),null,'unverified alert identity must remain untouched');
 p.handlers.get('clericRoster')([{name:'Ally',position:true}]);await p.flush();
 p.nodes.get('preview').onclick();await p.flush();
 assert.equal(p.nativeCalls.at(-1).test,true);assert.equal(p.overlayCalls.length,1,'native preview tests real icons, not a sample strip');
 p.nodes.get('overlay').checked=false;p.nodes.get('overlay').onchange();await p.flush();
 assert.equal(p.nativeCalls.at(-1),null);
}

{
 const {exclusiveOverlay}=vm.runInNewContext(read('assistants/cleric-helper/alignment.js')+'\nClericAlignment');
 const active=new Set(),calls=[];let releaseClose;
 const present=exclusiveOverlay(Object.fromEntries(['strip','native'].map(kind=>[kind, async view=>{
   calls.push([kind,view]);
   if(view){assert(!active.size||active.has(kind),'two overlays visible');active.add(kind);}
   else {if(kind==='strip')await new Promise(resolve=>{releaseClose=resolve;});active.delete(kind);}
 }])));
 await present('strip',{id:1});
 const switching=present('native',{id:2});
 assert.deepEqual([...active],['strip']);
 assert(!calls.some(([kind,view])=>kind==='native'&&view),'native cannot open before strip closes');
 await present('strip',{id:3});
 releaseClose();
 await switching;
 assert.deepEqual([...active],['strip']);
 assert.equal(calls.at(-1)[1].id,3);
 const closing=present(null,null);releaseClose();await closing;
 assert.equal(active.size,0);
}
{
 const p=pluginHarness({overlay:true,mode:'strip'});await p.flush();
 p.nodes.get('preview').onclick();await p.flush();assert.equal(p.overlayCalls.at(-1).preview,true);
 p.nodes.get('mode').value='native';p.nodes.get('mode').onchange();await p.flush();
 assert.equal(p.overlayCalls.at(-1),null,'switching to native closes the strip preview');
}
console.log('PASS exclusive overlay handoff with delayed close and superseding roster update');

{
 const rows=[{name:"Ally",position:false,dead:false},{name:"Other",position:true,dead:false}];
 let sample={rect:{x:0,y:0,width:1920,height:1080},positions:[{name:"Ally",iconRect:[.1,.2,.02,.03555]},{name:"Other",iconRect:[.1,.25,.02,.03555]}]};
 const p=pluginHarness({overlay:true,mode:"native"},{align:async()=>sample});
 await p.flush();p.handlers.get("clericRoster")(rows);await p.flush();
 const original=p.nativeCalls.at(-1);assert.equal(original.mode,"native");assert.equal(original.rows[0].position,false);
 sample={...sample,positions:sample.positions.map(pt=>({...pt,iconRect:[pt.iconRect[0]+.14,pt.iconRect[1]+.12,...pt.iconRect.slice(2)]}))};
 p.handlers.get("clericRoster")([{...rows[0],position:true,dead:true},rows[1]]);await p.flush();
 const relocated=p.nativeCalls.at(-1);assert.equal(relocated.rows[0].dead,true);assert(relocated.bounds[0]>original.bounds[0]+200);assert(relocated.bounds[1]>original.bounds[1]+100);
 assert.match(p.nodes.get("align-status").textContent,/Death 1 · Far 0/);
 assert.equal(p.overlayCalls.length,1);
 p.handlers.get("clericRoster")([{...rows[0],position:true,dead:false},rows[1]]);await p.flush();assert.equal(p.nativeCalls.at(-1),null);
}
console.log("PASS native alerts follow relocated HUD; test displays healthy and unknown matched icons");

{
 const a=vm.runInNewContext(read('assistants/cleric-helper/alignment.js')+'\nClericAlignment');
 const sample={preview:true,rect:{x:0,y:0,width:1920,height:1080},positions:[{name:"Test row 1",iconRect:[.1,.2,.02,.03555]},{name:"Test row 2",iconRect:[.1,.25,.02,.03555]}]};
 assert.equal(a.testPayload({...sample,preview:false},80,true,0),null);
 const first=a.testPayload(sample,80,true,0),next=a.testPayload(sample,80,true,1);
 assert(first.rows[0].position===false&&!first.rows[0].dead);
 assert(first.rows[1].dead===true&&first.rows[1].position===false);
 assert(next.rows[1].dead===true&&next.rows[1].position===true&&next.rows[1].eligible===true);
 const calls=[];
 const p=pluginHarness({overlay:true,mode:"native"},{align:async(names,manual)=>{calls.push([Array.from(names),manual]);return sample;}});
 await p.flush();
 p.handlers.get("clericRoster")({rows:[],status:"Waiting for packet party roster"});await p.flush();
 assert.equal(calls.length,0,"idle empty roster never captures");
 p.nodes.get("retry-alignment").onclick();await p.flush();
 assert.equal(calls.length,1);assert.deepEqual(calls[0],[[],null]);assert.equal(p.nativeCalls.at(-1).test,true);assert.equal(p.nativeCalls.at(-1).simulated,false);
 p.handlers.get("clericRoster")({rows:[],status:"Waiting for packet party roster"});await p.flush();
 assert.equal(p.nativeCalls.at(-1).test,true,"empty heartbeat must not stop the validation");
 p.nodes.get("preview").onclick();await p.flush();
 assert.equal(p.nativeCalls.at(-1).test,true);assert.equal(p.nativeCalls.at(-1).simulated,true);
 const w=widgetHarness();w.emit(p.nativeCalls.at(-1));
 assert.equal(w.hud.children.length,2);assert(w.hud.classList.contains("simulated"));assert(w.hud.children[0].classList.contains("far"));assert.equal(w.hud.children[1].children[1].textContent,"☠");
 w.emit(next);assert(w.hud.children[1].classList.contains("res-near"));
 p.nodes.get("overlay").checked=false;p.nodes.get("overlay").onchange();await p.flush();assert.equal(p.nativeCalls.at(-1),null);
 assert.equal(p.timers.size,0,"disabling clears test timers");
}
{
 const rows=[{name:"Ally",dead:false,position:false}];let scans=0;
 const p=pluginHarness({overlay:true,mode:"native"},{align:async()=>{scans++;return {diagnostic:"AION 2 is not the foreground window. Return to the game; native alignment will retry."};}});
 await p.flush();p.handlers.get("clericRoster")(rows);await p.flush();
 assert.equal(scans,1,"native capture attempted once for an alert");
 assert.match(p.nodes.get("align-status").textContent,/not the foreground window/);
 const retry=[...p.timers.values()].find(t=>t.ms===1800);
 assert(retry,"failed native alignment schedules bounded recovery");
 retry.fn();await p.flush();
 assert.equal(scans,2,"native alignment retries after focus recovery interval");
 assert.equal(p.overlayCalls.length,1,"native recovery never opens standalone strip");
 const native=read("native/companion_shop_vision.rs");
 assert.match(native,/AION 2 is not the foreground window/);
 assert.match(native,/screen capture failed or focus changed/);
 assert.match(native,/Capture succeeded, but party rows could not be verified/);
 assert.match(read("assistants/cleric-helper/plugin.js"),/Native overlay active/);
}
console.log("PASS visual tests without packet roster, all simulated states, and disabled cleanup");
