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
  assert.equal(alice.children[1].textContent, 'Alice');
  assert.equal(alice.children[3].textContent, '');
  assert(alice.classList.contains('alive') && alice.classList.contains('near'));
  assert(!alice.classList.contains('dead') && !alice.classList.contains('far') && !alice.classList.contains('ready'));
  assert.match(alice.title, /alive/);
  assert.match(alice.title, /near/);
  assert.match(alice.title, /Revival availability is not confirmed/);
  assert.equal(alice.getAttribute('aria-label'), alice.title);
  assert.equal(alice.children[3].getAttribute('aria-hidden'), 'true');
  assert.equal(bob.children[3].textContent, '☠');
  assert(bob.classList.contains('dead') && bob.classList.contains('far') && !bob.classList.contains('alive') && !bob.classList.contains('near'));
  assert.match(bob.title, /dead/);
  assert.match(bob.title, /estimated out of range/);
  assert.equal(cara.children[3].textContent, '?');
  assert(cara.classList.contains('unknown'));
  assert(!cara.classList.contains('dead') && !cara.classList.contains('alive') && !cara.classList.contains('far') && !cara.classList.contains('near'));
  assert.match(cara.title, /HP unknown; range unknown/);
  assert.equal(cara.children[2].textContent, 'HP ? · RANGE ?');
  assert.equal(alice.children[2].textContent, 'ALIVE · NEAR');
  assert.equal(bob.children[2].textContent, 'DEAD · FAR');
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
  assert.equal(alice.title.includes('dead'), true);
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
  assert.equal(cara.children[3].textContent, '', 'first duplicate wins');
  assert.equal(w.hud.style.opacity, '1');

  // Six distinct rows are capped at four; markup is text-only.
  const longName = '<img src=x onerror=1>' + 'A'.repeat(60);
  w.emit({ rows: [
    { name: longName, dead: false, position: true },
    { name: 'P2' }, { name: 'P3' }, { name: 'P4' }, { name: 'P5' }, { name: 'P6' }
  ], opacity: 1 });
  assert.equal(w.hud.children.length, 4);
  assert.equal(w.hud.children[0].children[1].textContent, longName.slice(0, 48));
  assert.equal(w.hud.children[0].children[1].children.length, 0, 'names must never be parsed as HTML');
  assert.equal(w.hud.children[3].children[1].textContent, 'P4');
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
  assert.match(css, /\.hud\{[^}]*flex-direction:row/);
  assert.match(css, /\.hud\[hidden\]\{display:none!important\}/);
  assert.match(css, /\.tile\{[^}]*grid-template-columns/);
  assert.match(css, /\.tile\.far\{[^}]*--rim:#d87816/);
  assert.match(css, /padding:2px;mask:/);
  assert.match(css, /\.tile\.heal\{--accent:#ff63df/);
  assert.match(css, /\.tile\.dead\{--accent:#ff465b/);
  assert.doesNotMatch(css, /\.hud\.native/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(css, /\.ready\b/);
  assert.match(css, /\.tile\.near\.dead\{--accent:#ff465b;--rim:#a90e2d\}/);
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

const basicPrefs=p=>({overlay:p.overlay,lock:p.lock,opacity:p.opacity});
function pluginHarness(stored, options = {}) {
  const nodes = new Map(), handlers = new Map(), overlayCalls = [], nativeCalls = [], lockCalls = [], saves = [], widgetLocks = [], widgetCloses = [], windowEvents = new Map();
  const make = id => {
    const node = { id, value: '', checked: false, disabled: false, textContent: '', oninput: null, onchange: null, clicks:0, click(){this.clicks++;} };
    nodes.set(id, node);
    return node;
  };
  for (const id of ['scale','scale-value','gap','gap-value','glass','glass-value','preset','overlay', 'lock', 'opacity', 'percent', 'save-status', 'feedback', 'preview', 'preview-status','heal-enabled','heal-threshold','heal-percent','heal-blink','heal-audio','heal-nearby','heal-sound','heal-phrase','heal-voice-row','heal-file-row','heal-file-name','heal-choose-file','heal-clear','heal-test','heal-volume','heal-volume-value']) make(id);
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
    chooseClericSound: options.chooseSound || (async()=>new ArrayBuffer(0)),
    storage: { get: async key => { assert.equal(key, 'appearance'); return stored; }, set: async (key, value) => { assert.equal(key, 'appearance'); } },
    widgets: { lock: async value => { widgetLocks.push(value); },close:async name=>widgetCloses.push(name) }
  };
  const document = { getElementById: id => { assert(nodes.has(id), 'missing element #' + id); return nodes.get(id); } };
  const window = { addEventListener: (name, fn) => windowEvents.set(name, fn) };
  const spoken=[];let time=10000;
  const speechSynthesis={getVoices:()=>[{localService:true,lang:'en-US'}],speak:u=>spoken.push(u.text),cancel:()=>{}};
  function SpeechSynthesisUtterance(text){this.text=text;}
  vm.runInNewContext(read('assistants/cleric-helper/plugin.js'), {
    Companion, a2, document, window, Number, Math, String, Error, Promise, JSON, speechSynthesis, SpeechSynthesisUtterance, ArrayBuffer, Uint8Array, TextDecoder, btoa, Date:{now:()=>time},
    setTimeout(fn, ms) { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); }
  });
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  return { nodes, handlers, overlayCalls, nativeCalls, lockCalls, saves, widgetLocks, widgetCloses, windowEvents, timers, flush, spoken, advance:ms=>{time+=ms;} };
}

{
  const p = pluginHarness({ overlay: true, lock: true, opacity: 42 });
  await p.flush();
  assert.equal(p.overlayCalls[0].name, 'party');
  assert.equal(p.overlayCalls[0].size.width, 744);
  assert.equal(p.overlayCalls[0].size.height, 92);
  assert.equal(p.nodes.get('overlay').disabled, false);
  assert.equal(p.nodes.get('overlay').checked, true);
  assert.equal(p.nodes.get('lock').checked, true);
  assert.equal(p.nodes.get('opacity').value, 42);
  assert.equal(p.nodes.get('percent').textContent, '42%');
  assert.equal(p.nodes.get('heal-volume').value, 75);
  p.nodes.get('heal-volume').value='35';p.nodes.get('heal-volume').oninput();await p.flush();
  assert.equal(p.nodes.get('heal-volume-value').textContent,'35%');
  p.nodes.get('heal-volume').onchange();await p.flush();
  assert.equal(p.saves.at(-1).healVolume,35,'notification volume persists');
  await p.nodes.get('heal-choose-file').onclick();
  assert.match(p.nodes.get('feedback').textContent,/cancelled/,'native cancellation is visible');
  assert.deepEqual(p.widgetLocks, [true]);
  assert.equal(p.overlayCalls.at(-1), null, 'empty roster does not open the panel');

  const rows = Array.from({ length: 6 }, (_, i) => ({ name: 'P' + (i + 1), dead: i === 0, position: i === 0, eligible: null }));
  p.handlers.get('clericRoster')(rows); await p.flush();
  assert.deepEqual(JSON.parse(JSON.stringify(p.overlayCalls.at(-1))), { rows: JSON.parse(JSON.stringify(rows.slice(0, 4))), opacity: 42, scale:100,gap:8,glass:65 });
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
  assert.deepEqual(basicPrefs(p.saves.at(-1)), { overlay: false, lock: true, opacity: 42 });

  p.nodes.get('overlay').checked = true;
  p.nodes.get('overlay').onchange(); await p.flush();
  p.handlers.get('clericRoster')(rows); await p.flush();
  p.nodes.get('opacity').value = '77';
  p.nodes.get('opacity').oninput(); await p.flush();
  assert.equal(p.nodes.get('percent').textContent, '77%');
  assert.deepEqual(JSON.parse(JSON.stringify(p.overlayCalls.at(-1))), { rows: JSON.parse(JSON.stringify(rows.slice(0, 4))), opacity: 77, scale:100,gap:8,glass:65 });
  p.nodes.get('opacity').onchange(); await p.flush();
  assert.deepEqual(basicPrefs(p.saves.at(-1)), { overlay: true, lock: true, opacity: 77 });

  p.nodes.get('lock').checked = false;
  await p.nodes.get('lock').onchange();
  await p.flush();
  assert.equal(p.lockCalls.at(-1).previous, true);
  assert.deepEqual(basicPrefs(p.saves.at(-1)), { overlay: true, lock: false, opacity: 77 });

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
  locked.nodes.get('preview').onclick();assert.equal(locked.overlayCalls.at(-1),null);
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
  assert.equal(p.overlayCalls.at(-1), null, 'overlay disabled by default or empty roster');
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
  assert.match(health, /if \*was_dead\{20000\}else\{10000\}/);
  assert.match(health, /max_hp=max_hp\.or_else\(\|\|inner\.hp_max\.get\(&id\)/);
  assert.match(health, /player_servers\.get\(&name\)\.is_some_and/);
  assert.match(health, /companion_cleric_health\.insert\(id,\(name,server,dbid,dead,now,party_gen,zone_gen,inst_gen,hp_percent\)\)/);

  const prep = read('scripts/prepare.mjs');
  const marker = prep.indexOf("'cleric health cache'");
  const start = prep.lastIndexOf("d=replaceOnce(d,'    companion_meter: Option<companion_meter::Meter>,", marker);
  const tap = prep.indexOf("'cleric frame tap'");
  assert(start > 0 && marker > start && tap > marker);
  const block = prep.slice(start, tap);
  assert.match(block, /companion_cleric_health: std::collections::HashMap<i32, \(String, u16, u64, bool, u64, u64, u64, u64, Option<f32>\)>/);
  assert.match(block, /cleric_positions: std::collections::HashMap<u64,\(u32,u32,\[f32;3\],u64,u64,u64,u64\)>/);
  assert.match(block, /cleric_own_position: Option<\(\[f32;3\],u64,u64,u64,u64\)>/);
  assert.match(block, /"dead":dead,"eligible":eligible,"distance":distance_m,"hpPercent":hp_percent/);
  assert.match(block,/note_hp_with_max\(actor_id, hp_info.value, Some\(hp_max_info.value\)\)/);
  assert.match(block,/companion_cleric_health\(&mut inner,entity_id,hp==0,hp,max\)/);
  assert.match(block,/companion_cleric_health\(&mut inner,entity_id,true,0,None\)/);
  assert.match(block,/companion_cleric_context\(&self\)->\(Option<i32>,bool\)/);
  assert.match(block,/map\.is_some_and\(companion_meter::dungeon_map\)/);
  assert.match(roster,/max>0 && max<=50_000_000 && hp>=0 && hp<=max/);
  assert.match(block, /companion_cleric_health\.retain\([^\n]*\*party==party_gen&&\*zone==zone_gen&&\*inst==inst_gen/);
  assert.equal((block.match(/if \*dead\{20000\}else\{10000\}/g)||[]).length,2,'alive HP observations stay fresh for 10 seconds; death remains visible for 20 seconds');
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
  assert.match(prep,/\"mapId\":context\.0,\"inDungeon\":context\.1/);
  assert.doesNotMatch(read('assistants/cleric-helper/render-widget.js'), /eligible===true/);
  assert.doesNotMatch(read('assistants/cleric-helper/plugin.js'), /eligible/);
  assert.match(block,/!companion_roster_ready\(&inner\) \|\| inner.party_members.is_empty\(\)/);
  assert.match(health,/!companion_roster_ready\(inner\)/);
  const ui = read('assistants/cleric-helper/index.html');
  assert.match(ui, /estimated range/);
  assert.match(ui, /revival availability is not guaranteed/i);
}

{
 let scans=0;const p=pluginHarness({overlay:true,mode:'native',alignment:'manual'},{align:async()=>{scans++;return null;}});await p.flush();
 p.handlers.get('clericRoster')({rows:[{name:'Ally',dead:true,position:true}]});await p.flush();
 assert.equal(scans,0);assert.equal(p.nativeCalls.length,0);assert.equal(p.overlayCalls.at(-1).rows[0].name,'Ally');
 p.nodes.get('opacity').onchange();await p.flush();assert.deepEqual(basicPrefs(p.saves.at(-1)),{overlay:true,lock:false,opacity:90});
 assert.doesNotMatch(read('assistants/cleric-helper/plugin.js'),/clericAlign|native-party/);
}
console.log('PASS party panel states, bounded roster, legacy migration, preview and no OCR');

{
 const p=pluginHarness({overlay:true});await p.flush();
 const row={name:"Dawink",dead:null,position:true};
 p.handlers.get("clericRoster")({rows:[row],mapId:600081,inDungeon:true});await p.flush();
 assert.equal(p.overlayCalls.at(-1).rows[0].name,"Dawink","dungeon party should show");
 p.handlers.get("clericRoster")({rows:[row],mapId:100,inDungeon:false});await p.flush();
 assert.equal(p.overlayCalls.at(-1),null,"leaving the dungeon must clear the previous run");
 p.handlers.get("clericRoster")({rows:[row],mapId:100,inDungeon:false});await p.flush();
 assert.equal(p.overlayCalls.at(-1),null,"town roster must not resurrect the previous dungeon overlay");
 p.handlers.get("clericRoster")({rows:[row],mapId:600082,inDungeon:true});await p.flush();
 assert.equal(p.overlayCalls.at(-1).rows[0].name,"Dawink","entering a new dungeon starts a fresh session");
}


{
 const w=widgetHarness();w.emit({rows:[{name:"A",dead:false,position:true,heal:true,healBlink:true},{name:"B",dead:false,position:false,heal:true},{name:"C",dead:true,position:true,heal:true}]});
 const [a,b,c]=w.hud.children;assert.equal(a.children[2].textContent,"HEAL");assert(a.classList.contains("heal-blink"));assert.equal(b.children[2].textContent,"HEAL · FAR");assert(!b.classList.contains("heal-blink"));assert.match(c.children[2].textContent,/DEAD/);assert(!c.classList.contains("heal"));
}
{
 const p=pluginHarness({overlay:true,healAudio:true,healSound:"voice",healPhrase:"Heal now"});await p.flush();
 const emit=async(hp,position=true,dead=false)=>{p.handlers.get("clericRoster")([{name:"Ally",hpPercent:hp,position,dead}]);await p.flush();return p.overlayCalls.at(-1).rows[0];};
 assert.equal((await emit(60)).heal,undefined);assert.equal((await emit(49)).heal,true);assert.deepEqual(p.spoken,["Heal now"]);
 p.advance(5000);assert.equal((await emit(52)).heal,true);assert.equal(p.spoken.length,1);
 assert.equal((await emit(null)).heal,undefined);assert.equal((await emit(49)).heal,true);assert.equal(p.spoken.length,1,"stale HP cannot rearm a warning");
 assert.equal((await emit(55)).heal,undefined);assert.equal((await emit(40,false)).heal,true);assert.equal(p.spoken.length,1,"far teammates are silent");
 assert.equal((await emit(40,true)).heal,true);assert.equal(p.spoken.length,2);
 p.advance(5000);assert.equal((await emit(0,true,true)).heal,undefined);assert.equal((await emit(45)).heal,true);assert.equal(p.spoken.length,3);
 p.nodes.get("heal-enabled").checked=false;p.nodes.get("heal-enabled").onchange();await p.flush();assert.equal((await emit(30)).heal,undefined);
 assert.equal(p.spoken.length,3);assert.equal(p.saves.at(-1).healEnabled,false);
}
console.log("PASS heal warnings: paired HP, hysteresis, stale/dead suppression, range and audio episode gating");

{
 const p=pluginHarness({overlay:true,healAudio:true,healSound:"voice"});await p.flush();
 const low=name=>({name,dead:false,position:true,hpPercent:15});
 p.handlers.get("clericRoster")([low("A"),low("B")]);await p.flush();assert.equal(p.spoken.length,1);
 p.advance(1000);p.handlers.get("clericRoster")([low("A"),low("B"),low("C")]);await p.flush();assert.equal(p.spoken.length,1);
 p.advance(5000);p.handlers.get("clericRoster")([low("A"),low("B"),low("C"),low("D")]);await p.flush();assert.equal(p.spoken.length,2);
 p.nodes.get("overlay").checked=false;p.nodes.get("overlay").onchange();p.advance(5000);p.handlers.get("clericRoster")([low("E")]);await p.flush();assert.equal(p.spoken.length,2);
}

{
 const p=pluginHarness({overlay:true,scale:999,gap:-1,glass:0});
 await p.flush();
 p.handlers.get("clericRoster")([{name:"Ally",job:"Fighter",dead:false,position:true}]);
 const payload=p.overlayCalls.at(-1);
 assert.equal(payload.scale,150);
 assert.equal(payload.gap,2);
 assert.equal(payload.glass,0);
 const w=widgetHarness();w.emit(payload);
 assert.equal(w.hud.children[0].children[0].style.backgroundImage,'url("assets/brawler.png")');
 assert.equal(w.hud.style.fontSize,"21px");
 const preset=p.nodes.get("preset");
 preset.value="75";preset.onchange();await p.flush();
 assert.equal(p.saves.at(-1).scale,75);
 p.handlers.get("widget-message")({name:"party",data:{cardScale:111}});
 await p.flush();assert.equal(p.saves.at(-1).scale,110);
 assert.equal(p.nodes.get("preset").value,"");
}
console.log("PASS Celestial sizing, saved presets, custom scale and class jewel");

for(const mode of ["low","recovered","dead","stale","far","left"]){
 const p=pluginHarness({overlay:true,healAudio:true,healSound:"voice"});await p.flush();
 const emit=(name,hp=30,position=true,dead=false)=>p.handlers.get("clericRoster")(name?[{name,dead,position,hpPercent:hp}]:[]);
 emit("A");p.advance(1000);emit("B");
 for(let i=0;i<8;i++){
 p.advance(1000);
 emit(mode==="left"?null:"B",mode==="recovered"?80:mode==="stale"?null:30,mode!=="far",mode==="dead");
 }
 assert.equal(p.spoken.length,mode==="low"?2:1,mode);
}
console.log("PASS low, recovered, dead, unknown HP, far and departed during cooldown");

{
 const {buildSettingsIndex}=await import("./ux-settings-index.mjs");
 const {fileURLToPath}=await import("node:url");
 const ids=new Set(buildSettingsIndex(fileURLToPath(new URL("../assistants",import.meta.url))).filter(r=>r.tab==="cleric").map(r=>r.task));
 for(const id of ["overlay","scale","gap","glass","opacity","heal-enabled","heal-threshold","heal-audio","heal-nearby","heal-sound"])assert(ids.has("control-id:"+id),id);
}
console.log("PASS Cleric Helper settings search");

{
 const filename=new TextEncoder().encode("heal 音.wav"),data=Uint8Array.of(82,73,70,70,0,0,0,0,87,65,86,69);
 const result=new Uint8Array(3+filename.length+data.length);
 result.set([2,filename.length,0]);result.set(filename,3);result.set(data,3+filename.length);
 let calls=0,resolve;
 const p=pluginHarness({healSound:"custom"},{chooseSound:()=>{calls++;return new Promise(r=>resolve=r);}});
 await p.flush();
 const choose=p.nodes.get("heal-choose-file");
 const pending=choose.onclick();assert.equal(choose.disabled,true);
 await choose.onclick();assert.equal(calls,1,"only one native dialog may open");
 resolve(result.buffer);await pending;await p.flush();
 assert.equal(choose.disabled,false);
 assert.equal(p.saves.at(-1).healClipName,"heal 音.wav");
 assert.equal(p.saves.at(-1).healClip,"data:audio/wav;base64,"+Buffer.from(data).toString("base64"));
 const count=p.saves.length;
 const cancel=choose.onclick();resolve(new ArrayBuffer(0));await cancel;assert.equal(p.saves.length,count);
 const invalid=choose.onclick();resolve(new Uint8Array([4,1,0,65,1]).buffer);await invalid;
 assert.equal(p.saves.length,count);assert.match(p.nodes.get("feedback").textContent,/Invalid audio/);
 const error=pluginHarness({healSound:"custom"},{chooseSound:async()=>{throw Error("Picker failed");}});
 await error.flush();await error.nodes.get("heal-choose-file").onclick();
 assert.equal(error.nodes.get("feedback").textContent,"Picker failed");
 assert.equal(error.nodes.get("heal-choose-file").disabled,false);
 const prep=read("scripts/prepare.mjs");
 assert.match(prep,/chooseClericSound: \(\) => call\("cleric.sound", \[\]\)/);
 assert.match(prep,/"cleric.sound": \(\) => \{\s*if \(id !== "cleric-helper" \|\| !docked \|\| !allowed\("storage"\)\)/);
 assert.doesNotMatch(read("assistants/cleric-helper/index.html"),/type="file"/);
}
console.log("PASS native audio picker: single dialog, UTF-8 filename, persistence, cancellation and errors");
