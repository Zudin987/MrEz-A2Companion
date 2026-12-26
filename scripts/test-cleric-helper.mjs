import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function element(tag) {
  let text = '', classes = new Set(), parent = null;
  const attrs = new Map();
  const el = {
    tagName: tag.toUpperCase(), children: [], style: {}, hidden: false, title: '',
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
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(css, /\.ready\b|@keyframes/);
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
  const nodes = new Map(), handlers = new Map(), overlayCalls = [], lockCalls = [], saves = [], widgetLocks = [], windowEvents = new Map();
  const make = id => {
    const node = { id, value: '', checked: false, disabled: false, textContent: '', oninput: null, onchange: null };
    nodes.set(id, node);
    return node;
  };
  for (const id of ['overlay', 'lock', 'opacity', 'percent', 'save-status', 'feedback', 'preview', 'preview-status']) make(id);
  nodes.get('opacity').value = '90';
  nodes.get('percent').textContent = '90%';
  let timerId = 0;
  const timers = new Map();
  const Companion = {
    overlay(name, size, status) { overlayCalls.push({ name, size, status }); return payload => overlayCalls.push(payload); },
    preference(write, root) { assert.equal(typeof write, 'function'); return async value => { saves.push(value); await write(value); }; },
    async lock(control, previous, report) { lockCalls.push({ control, previous }); return options.lockResult === null ? null : control.checked; }
  };
  const a2 = {
    on(name, fn) { handlers.set(name, fn); },
    ready: async () => {},
    storage: { get: async key => { assert.equal(key, 'appearance'); return stored; }, set: async (key, value) => { assert.equal(key, 'appearance'); } },
    widgets: { lock: async value => { widgetLocks.push(value); } }
  };
  const document = { getElementById: id => { assert(nodes.has(id), 'missing element #' + id); return nodes.get(id); } };
  const window = { addEventListener: (name, fn) => windowEvents.set(name, fn) };
  vm.runInNewContext(read('assistants/cleric-helper/plugin.js'), {
    Companion, a2, document, window, Number, Math, String, Error, Promise, JSON,
    setTimeout(fn, ms) { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); }
  });
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  return { nodes, handlers, overlayCalls, lockCalls, saves, widgetLocks, windowEvents, timers, flush };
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
  assert.equal(p.overlayCalls.at(-1), null, 'empty roster keeps overlay closed');

  const rows = Array.from({ length: 6 }, (_, i) => ({ name: 'P' + (i + 1), dead: i === 0, position: i === 0, eligible: null }));
  p.handlers.get('clericRoster')(rows);
  assert.deepEqual(JSON.parse(JSON.stringify(p.overlayCalls.at(-1))), { rows: JSON.parse(JSON.stringify(rows.slice(0, 5))), opacity: 42 });
  assert.equal(p.timers.size, 1, 'roster refresh schedules one stale-clear timer');
  p.handlers.get('clericRoster')(rows);
  assert.equal(p.timers.size, 1, 'repeated roster refresh replaces the previous timer');
  const timer = [...p.timers.values()][0];
  assert.equal(timer.ms, 2500);
  timer.fn();
  assert.equal(p.timers.size, 0);
  assert.equal(p.overlayCalls.at(-1), null, 'stale roster closes after 2.5s without updates');

  p.handlers.get('clericRoster')(rows);
  assert.equal(p.timers.size, 1);
  p.handlers.get('game')({ running: true });
  assert.equal(p.timers.size, 1, 'game still running keeps roster');
  p.handlers.get('clericRoster')([]);
  assert.equal(p.timers.size, 0, 'empty snapshot does not schedule stale timer');
  p.handlers.get('clericRoster')(rows);
  p.handlers.get('game')({ running: false });
  assert.equal(p.timers.size, 0);
  assert.equal(p.overlayCalls.at(-1), null);

  p.nodes.get('overlay').checked = false;
  p.nodes.get('overlay').onchange();
  assert.equal(p.overlayCalls.at(-1), null);
  assert.deepEqual(JSON.parse(JSON.stringify(p.saves.at(-1))), { overlay: false, lock: true, opacity: 42 });

  p.nodes.get('overlay').checked = true;
  p.nodes.get('overlay').onchange();
  p.handlers.get('clericRoster')(rows);
  p.nodes.get('opacity').value = '77';
  p.nodes.get('opacity').oninput();
  assert.equal(p.nodes.get('percent').textContent, '77%');
  assert.deepEqual(JSON.parse(JSON.stringify(p.overlayCalls.at(-1))), { rows: JSON.parse(JSON.stringify(rows.slice(0, 5))), opacity: 77 });
  p.nodes.get('opacity').onchange();
  assert.deepEqual(JSON.parse(JSON.stringify(p.saves.at(-1))), { overlay: true, lock: true, opacity: 77 });

  p.nodes.get('lock').checked = false;
  await p.nodes.get('lock').onchange();
  await p.flush();
  assert.equal(p.lockCalls.at(-1).previous, true);
  assert.deepEqual(JSON.parse(JSON.stringify(p.saves.at(-1))), { overlay: true, lock: false, opacity: 77 });

  p.handlers.get('clericRoster')(rows);
  assert.equal(p.timers.size, 1);
  p.windowEvents.get('pagehide')();
  assert.equal(p.timers.size, 0, 'pagehide clears pending timer');
}

{
  const p=pluginHarness({overlay:false,lock:false,opacity:55});await p.flush();
  p.handlers.get('companionTask')('preview');
  assert.equal(p.overlayCalls.at(-1).preview,true);
  assert.equal(p.overlayCalls.at(-1).rows.length,4);
  assert.equal(p.overlayCalls.at(-1).opacity,55);
  assert.equal(p.saves.length,0,'Preview must not enable or change saved preferences');
  assert.equal(p.timers.size,1);
  p.nodes.get('preview').onclick();
  assert.equal(p.overlayCalls.at(-1),null);
  assert.equal(p.timers.size,0);
  p.nodes.get('preview').onclick();
  const expiry=[...p.timers.values()][0];assert.equal(expiry.ms,30000);expiry.fn();
  assert.equal(p.overlayCalls.at(-1),null);
  const locked=pluginHarness({overlay:false,lock:true,opacity:55});await locked.flush();
  locked.nodes.get('preview').onclick();assert.equal(locked.overlayCalls.at(-1),null);
  assert.match(locked.nodes.get('preview-status').textContent,/Unlock/);
}
{
  const p=pluginHarness({overlay:true,lock:false,opacity:55});await p.flush();
  p.nodes.get('preview').onclick();
  p.handlers.get('clericRoster')([{name:'Live player',dead:false,position:true}]);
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
  assert.match(block, /"dead":dead,"eligible":null/);
  assert.match(block, /companion_cleric_health\.retain\([^\n]*\*party==party_gen&&\*zone==zone_gen&&\*inst==inst_gen/);
  assert.match(block, /cleric_positions\.retain\([^\n]*\*party==party_gen&&\*zone==zone_gen&&\*inst==inst_gen/);
  assert.match(block, /cleric_positions\.len\(\)>=32/);
  assert.match(block, /map==0\|\|current_map!=Some\(map\)/);
  assert.match(block, /party!=party_gen\|\|zone!=zone_gen\|\|inst!=inst_gen\|\|own_party!=party_gen\|\|own_zone!=zone_gen\|\|own_inst!=inst_gen/);
  assert.match(block, /map==0\|\|current_map\.and_then\(\|m\|u32::try_from\(m\)\.ok\(\)\)!=Some\(map\)/);
  assert.match(block, /distance\.is_finite\(\)/);
  assert.match(block, /own_instance!=instance/);
  assert.match(block, /cleric_positions\.remove\(&key\)/);
  assert.match(block, /own_party_sample/);
  assert.match(block, /if matches!\(opcode,\[0x1c,0x92\]\|\[0x23,0x36\]/);
  assert.doesNotMatch(read('assistants/cleric-helper/render-widget.js'), /eligible/);
  assert.doesNotMatch(read('assistants/cleric-helper/plugin.js'), /eligible/);
  const ui = read('assistants/cleric-helper/index.html');
  assert.match(ui, /estimated indicator/);
  assert.match(ui, /revival availability remains unknown/i);
}
console.log('PASS Cleric Helper: keyed overlay states, context-bound bounded native cache and fixed preferences.');

