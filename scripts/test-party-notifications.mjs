import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

function element(tag, parent = null) {
  let text = '', classes = new Set(), attached = parent;
  const attrs = new Map();
  const el = {
    tagName: tag.toUpperCase(), children: [], hidden: false, disabled: false, title: '', src: '', alt: '', decoding: '',
    style: { values: {}, setProperty(name, value) { this.values[name] = value; } },
    onclick: null,
    get textContent() { return text; }, set textContent(value) { text = String(value); },
    get className() { return [...classes].join(' '); },
    set className(value) { classes = new Set(String(value).split(/\s+/).filter(Boolean)); },
    classList: {
      add(name) { classes.add(name); }, remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    setAttribute(name, value) { attrs.set(name, String(value)); },
    getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
    append(...nodes) {
      for (const node of nodes) {
        if (node.parentNode) node.remove();
        node.parentNode = el;
        el.children.push(node);
      }
    },
    remove() {
      if (!attached) return;
      const index = attached.children.indexOf(el);
      if (index >= 0) attached.children.splice(index, 1);
      attached = null; el.parentNode = null;
    },
    replaceWith(next) {
      if (!attached) return;
      const index = attached.children.indexOf(el);
      if (index < 0) return;
      if (next.parentNode) next.remove();
      attached.children[index] = next;
      next.parentNode = attached;
      attached = null; el.parentNode = null;
    },
    get parentNode() { return attached; },
    set parentNode(value) { attached = value; }
  };
  return el;
}

function noticeHarness(invoke, initial) {
  const root = element('main');
  root.id = 'notice'; root.hidden = true;
  let created = 0, handler = null, listenCalls = 0;
  const invokeCalls = [];
  let now=0, nextTimer=0;const timers=new Map();
  const document = {
    getElementById(id) { assert.equal(id, 'notice'); return root; },
    createElement(tag) { created++; return element(tag); }
  };
  const window = {
    __TAURI__: {
      core: {
        invoke: async (command, args) => {
          invokeCalls.push({ command, args: JSON.parse(JSON.stringify(args ?? null)) });
          if (command === 'companion_party_notice') return invoke(args, command, invokeCalls);
          return null;
        }
      },
      event: {
        listen: async (name, callback) => {
          assert.equal(name, 'party-notice-changed');
          listenCalls++; handler = callback;
          return () => {};
        }
      }
    }
  };
  vm.runInNewContext(read('dashboard/party-notice.js'), { window, document, Set, Map, Number, String, Array, JSON, console, performance:{now:()=>now}, setInterval:fn=>{const id=++nextTimer;timers.set(id,fn);return id},clearInterval:id=>timers.delete(id) });
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  return {
    root, invokeCalls, flush, advance(ms){now+=ms;for(const fn of [...timers.values()])fn();},get timerCount(){return timers.size;}, get created() { return created; },
    emit(rows) { assert(handler, 'event listener registered'); handler({ payload: rows }); },
    get handler() { return handler; }
  };
}

const defaultInvoke = (args, _command, calls) => {
  if (args && args.id) return null;
  return calls.initial ?? null;
};

function cardParts(card) {
  const img = card.children[0].children[0]?.tagName === 'IMG' ? card.children[0].children[0] : null;
  const copy = card.children.find(child => child.className === 'copy' || child.className === 'copy alert-copy');
  const power = card.children.find(child => child.className === 'power');
  const button = card.children.find(child => child.tagName === 'BUTTON');
  return { icon: card.children[0], img, copy, h1: copy.children[0], name: copy.children[1], meta: copy.children[2], power, button };
}

{
  const rows = [
    { id: 1, kind: 'partyRequest', name: 'Alice', job: 'Cleric', cp: 123456, repeat: false },
    { id: 2, kind: 'partyInvite', name: '<b>Bob</b>', job: 'Guardian', cp: 0, repeat: false },
    { id: 3, kind: 'partyReady', name: 'Carol', job: 'Cleric', cp: 999999, repeat: true }
  ];
  const h = noticeHarness(defaultInvoke, rows);
  h.invokeCalls.initial = rows;
  await h.flush();
  assert.equal(h.root.hidden, false);
  assert.equal(h.root.children.length, 3);
  assert.equal(h.root.children.every(row => row.tagName === 'ARTICLE' && row.className.startsWith('notice-row')), true);
  const [first, second, ready] = h.root.children.map(cardParts);

  assert.match(first.img.src, /^data:image\/png;base64,/);
  assert.equal(first.img.alt, '');
  assert.equal(first.img.decoding, 'async');
  assert.equal(first.h1.textContent, 'Party join request · #1');
  assert.equal(first.name.textContent, 'Alice');
  assert.equal(first.name.title, 'Alice');
  assert.equal(first.meta.textContent, 'Cleric');
  assert.equal(first.power.children[0].textContent, '♛ TOP CP');
  assert(h.root.children[0].classList.contains('highest-cp'));
  assert.equal(first.power.children[1].textContent, '123,456');
  assert.equal(first.power.children[1].className, 'power-value');
  assert.equal(first.button.textContent, '×');
  assert.equal(first.button.title, 'Dismiss notification');
  assert.equal(first.button.getAttribute('aria-label'), 'Dismiss Alice');
  assert.equal(first.button.type, 'button');

  // Display the same canonical Global class name used by the icon.
  assert.match(second.img.src, /^data:image\/png;base64,/);
  assert.equal(second.h1.textContent, 'Party invitation');
  assert.equal(second.name.textContent, '<b>Bob</b>');
  assert.equal(second.meta.textContent, 'Templar');
  assert.equal(second.power.children[1].textContent, '—');
  assert.equal(second.power.children[1].className, 'power-value missing');

  // Ready-check alerts are honest prompts, not confirmed state, and omit the power panel.
  assert.equal(ready.icon.textContent, '!');
  assert.equal(ready.copy.className, 'copy alert-copy');
  assert.equal(ready.h1.textContent, 'Party ready check');
  assert.equal(ready.name.textContent, 'Ready to enter?');
  assert.equal(ready.meta.textContent, 'Respond in game');
  assert.equal(ready.power, undefined);

  // Keyed updates replace only changed rows, keep identity when unchanged and reorder safely.
  const oldFirst = h.root.children[0], oldSecond = h.root.children[1], oldReady = h.root.children[2];
  const createdBefore = h.created;
  const nextRows = [
    { ...rows[0] },
    { ...rows[1], cp: 55555 },
    { ...rows[2] }
  ];
  h.emit(nextRows);
  assert.equal(h.root.children[0], oldFirst);
  assert.equal(h.root.children[2], oldReady);
  assert.notEqual(h.root.children[1], oldSecond);
  assert.equal(oldSecond.parentNode, null);
  assert.equal(cardParts(h.root.children[1]).power.children[1].textContent, '55,555');
  assert(h.created > createdBefore);

  const createdStable = h.created;
  h.emit([nextRows[2], nextRows[0], nextRows[0]]);
  assert.equal(h.root.children.length, 2, 'duplicate event ids are ignored');
  assert.equal(h.root.children[0], oldReady);
  assert.equal(h.root.children[1], oldFirst);
  assert.equal(h.created, createdStable, 'reorder and duplicates reuse existing cards');

  // Alert and fallback copy for cancelled matchmaking and missing identity fields.
  h.emit([
    { id: 40, kind: 'matchCancelled', name: 'Ignored', job: 'Cleric', cp: 12 },
    { id: 41, kind: 'mystery', name: '', job: '', cp: -5 },
    null, 'bad', 7
  ]);
  assert.equal(h.root.children.length, 2);
  const cancelled = cardParts(h.root.children[0]);
  assert.equal(cancelled.h1.textContent, 'Matchmaking cancelled');
  assert.equal(cancelled.name.textContent, 'Match cancelled');
  assert.equal(cancelled.meta.textContent, 'Queue ended');
  assert.equal(cancelled.icon.textContent, '!');
  const fallback = cardParts(h.root.children[1]);
  assert.equal(fallback.icon.textContent, '');
  assert.equal(fallback.img, null);
  assert.equal(fallback.h1.textContent, 'Notification');
  assert.equal(fallback.name.textContent, 'Unknown player');
  assert.equal(fallback.meta.textContent, 'Unknown class');
  assert.equal(fallback.power.children[1].textContent, '—');

  // A live invite may initially have CP only, then receive class enrichment.
  h.emit([{id: 42, kind:'partyInvite', name:'Late', cp: 185420}]);
  assert.equal(cardParts(h.root.children[0]).img, null);
  h.emit([{id: 42, kind:'partyInvite', name:'Late', cp: 185420, job:' Fighter '}]);
  const late=cardParts(h.root.children[0]);
  assert.match(late.img.src,/^data:image\/png;base64,/);
  assert.equal(late.meta.textContent,'Brawler');
  assert.equal(late.power.children[1].textContent,'185,420');

  // Every invite/request type uses the canonical Global name and matching icon.
  for(const kind of ['partyInvite','partyRequest','forceInvite','forceRequest']){
    for(const [raw,expected] of [
      ['Guardian','Templar'],[' Elementalist ','Spiritmaster'],['Fighter','Brawler'],
      ['Gladiator','Gladiator'],['Templar','Templar'],['Assassin','Assassin'],
      ['Ranger','Ranger'],['Sorcerer','Sorcerer'],['Spiritmaster','Spiritmaster'],
      ['Cleric','Cleric'],['Chanter','Chanter'],['Brawler','Brawler']
    ]){
      h.emit([{id:42,kind,name:'Class test',job:raw}]);
      const actual=cardParts(h.root.children[0]);
      assert.equal(actual.meta.textContent,expected,kind+' '+raw);
      h.emit([{id:42,kind,name:'Class test',job:expected}]);
      assert.equal(actual.img.src,cardParts(h.root.children[0]).img.src);
    }
  }

  // Keep all applicants in arrival order, independent of CP and other notices.
  const many = Array.from({ length: 12 }, (_, i) => ({
    id: 100 + i, kind: 'partyRequest', name: 'Player ' + i, job: 'Ranger',
    cp: i===0 ? null : i===4||i===8 ? 245800 : (i+1)*1000
  }));
  const ordinary={id:90,kind:'partyInvite',name:'Invite',cp:999999};
  h.emit([ordinary,...many,many[4]]);
  assert.equal(h.root.children.length,13);
  assert.deepEqual(h.root.children.slice(1).map(c=>cardParts(c).name.textContent),many.map(v=>v.name));
  assert.equal(cardParts(h.root.children.at(-1)).h1.textContent,'Party join request · #12');
  const winners=()=>h.root.children.filter(c=>c.classList.contains('highest-cp')).map(c=>cardParts(c).name.textContent);
  assert.deepEqual(winners(),['Player 4','Player 8'],'ties both win; ordinary invites are excluded');
  assert.equal(cardParts(h.root.children[1]).power.children[1].textContent,'—');
  const oldWinner=h.root.children[5];
  many[0]={...many[0],cp:300000,job:'Cleric'};
  h.emit([ordinary,...many]);
  assert.deepEqual(winners(),['Player 0'],'late CP enrichment updates the highlight');
  assert.equal(h.root.children[5],oldWinner,'unchanged rows retain their DOM identity');
  h.emit([ordinary,...many.slice(1)]);
  assert.deepEqual(winners(),['Player 4','Player 8'],'dismissing top restores the next best');
  h.emit([{id:200,kind:'partyRequest',name:'Unknown',cp:null},{id:201,kind:'partyRequest',name:'Zero',cp:0}]);
  assert.deepEqual(winners(),[],'unknown and zero CP never win');
  h.emit([]);
  assert.equal(h.root.hidden, true);
  assert.equal(h.root.children.length, 0);
  h.emit(null);
  assert.equal(h.root.hidden, true);
}

{
  const h=noticeHarness(async()=>null);await h.flush();
  const applicant={id:301,kind:'partyRequest',name:'Cross-server',job:'Cleric',cp:185420,serverId:1506,expiresInMs:24320};
  h.emit([applicant]);
  const card=h.root.children[0],parts=cardParts(card);
  assert.equal(parts.meta.textContent,'Cleric · Ariel');
  assert.equal(parts.h1.textContent,'Party join request · #1 · 25s');
  assert.equal(h.timerCount,1);
  h.advance(1320);assert.equal(parts.h1.textContent,'Party join request · #1 · 23s');
  assert.equal(h.root.children[0],card,'countdown does not rebuild card');
  h.advance(23000);assert.equal(parts.h1.textContent,'Party join request · #1 · 0s');assert.equal(h.timerCount,0);
  h.emit([{...applicant,serverId:9999,expiresInMs:null}]);
  assert.equal(cardParts(h.root.children[0]).meta.textContent,'Cleric');
  assert.equal(cardParts(h.root.children[0]).h1.textContent,'Party join request · #1');
  h.emit([applicant]);assert.equal(h.timerCount,1);h.emit([]);assert.equal(h.timerCount,0);
}

{
  const h=noticeHarness(async()=>null);await h.flush();
  const invite={id:302,kind:'partyInvite',name:'Known player',job:'Cleric',cp:185420,serverId:1506,cpCached:true};
  h.emit([invite]);assert.equal(cardParts(h.root.children[0]).power.children[0].textContent,'LAST KNOWN CP');
  h.emit([{...invite,cp:186000,cpCached:false}]);assert.equal(cardParts(h.root.children[0]).power.children[0].textContent,'COMBAT POWER');
}
{
  // Initial invoke response must not overwrite a newer event payload.
  let resolveInitial;
  const rows = [{ id: 1, kind: 'partyInvite', name: 'Initial', job: 'Ranger', cp: 1000 }];
  const h = noticeHarness((args, command, calls) => {
    if (args?.id) return null;
    return new Promise(resolve => { resolveInitial = resolve; });
  }, rows);
  await h.flush();
  assert.equal(typeof resolveInitial, 'function');
  h.emit([{ id: 2, kind: 'partyRequest', name: 'Fresh', job: 'Cleric', cp: 2000 }]);
  resolveInitial(rows);
  await h.flush();
  assert.equal(h.root.children.length, 1);
  assert.equal(cardParts(h.root.children[0]).name.textContent, 'Fresh');
}

{
  // Dismiss disables the button, ignores a stale response after a newer event and recovers on failure.
  const rows = [
    { id: 11, kind: 'partyRequest', name: 'One', job: 'Cleric', cp: 1111 },
    { id: 12, kind: 'forceRequest', name: 'Two', job: 'Ranger', cp: 2222 }
  ];
  let finishDismiss, dismissCalls = 0, id11Calls = 0;
  const h = noticeHarness((args, command, calls) => {
    if (!args?.id) return rows;
    dismissCalls++;
    if (args.id === 11) {
      id11Calls++;
      if (id11Calls === 1) return new Promise(resolve => { finishDismiss = resolve; });
      if (id11Calls === 2) return Promise.reject(new Error('busy'));
      return Promise.resolve([]);
    }
    if (args.id === 12) return Promise.reject(new Error('busy'));
    return null;
  }, rows);
  await h.flush();
  assert.equal(h.root.children.length, 2);

  const firstButton = cardParts(h.root.children[0]).button;
  const firstClick = firstButton.onclick();
  assert.equal(firstButton.disabled, true);
  await firstButton.onclick();
  assert.equal(dismissCalls, 1, 'disabled button cannot send duplicate dismiss requests');
  assert.deepEqual(h.invokeCalls.at(-1), { command: 'companion_party_notice', args: { id: 11 } });

  // A newer event wins over the in-flight stale response.
  const fresher = [{ id: 11, kind: 'partyRequest', name: 'One updated', job: 'Cleric', cp: 3333 }];
  h.emit(fresher);
  finishDismiss(null);
  await firstClick;
  await h.flush();
  assert.equal(h.root.hidden, false);
  assert.equal(cardParts(h.root.children[0]).name.textContent, 'One updated');

  // A rejected dismiss re-enables its button.
  const secondButton = cardParts(h.root.children[0]).button;
  await secondButton.onclick();
  assert.equal(secondButton.disabled, false);
  assert.equal(h.root.children.length, 1);

  // A successful dismissal of the last card hides the root.
  await secondButton.onclick();
  await h.flush();
  assert.equal(h.root.hidden, true);
  assert.equal(h.root.children.length, 0);
}

{
  const h=noticeHarness(async()=>null);await h.flush();
  h.emit([{id:0,kind:'partyRequest',name:'Preview player',job:'Cleric',cp:245800,preview:true}]);
  const card=h.root.children[0];assert(card.classList.contains('preview'));
  assert.equal(card.children[1].children[0].textContent,'Preview · drag to move');
  card.onpointerdown({button:0,target:{closest:()=>null}});await h.flush();
  assert.equal(h.invokeCalls.at(-1).command,'companion_party_overlay_preview');
  assert.equal(h.invokeCalls.at(-1).args.action,'drag');
  await card.children.at(-1).onclick();
  assert.equal(h.invokeCalls.at(-1).args.action,'finish');
  assert.equal(h.root.hidden,true);
}
{
  const html = read('dashboard/party-notice.html');
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<meta name="viewport" content="width=device-width,initial-scale=1">/);
  assert.match(html, /html,body\{[^}]*background:transparent!important/);
  assert.match(html, /main\{display:flex[^}]*height:100%/);
  assert.doesNotMatch(html, /main\{[^}]*background:/);
  assert.match(html, /main\[hidden\]\{display:none\}/);
  assert.match(html, /overflow-x:hidden;overflow-y:auto/);
  assert.match(html, /@keyframes notice-in/);
  assert.match(html, /\.notice-row\.highest-cp\{border-color:#e2b957/);
  assert.doesNotMatch(html, /infinite/);
  assert.match(html, /@media\(max-width:360px\)/);
  assert.match(html, /height:78px;min-width/);
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(html, /<main id="notice" aria-label="Party and matchmaking notifications" aria-live="polite" hidden>/);
  assert.match(html, /<script defer src="party-notice\.js"><\/script>/);
  const script = read('dashboard/party-notice.js');
  assert.doesNotMatch(script, /innerHTML|\.ready\b/);
  assert.match(script, /button\.disabled=false/);
  assert.match(script, /rev===updates/);
  assert.match(script, /const invoke=window\.__TAURI__\?\.core\?\.invoke,listen=window\.__TAURI__\?\.event\?\.listen;/);
  assert.match(read('dashboard/companion.js'), /Only the party ready check repeats by default\./);
}

{
  const rust = read('native/companion_party_notifications.rs');
  const kinds = JSON.parse(rust.match(/const KINDS: \[&str;10\] = (\[[^\n]+\]);/)[1]);
  assert.deepEqual(kinds, ['partyInvite', 'partyRequest', 'forceInvite', 'forceRequest', 'dungeonInvite', 'partyReady', 'forceReady', 'arenaReady', 'battlefieldReady', 'matchCancelled']);
  const sounds = JSON.parse(rust.match(/const SOUNDS: \[&str;6\] = (\[[^\n]+\]);/)[1]);
  assert.deepEqual(sounds, ['doublePing', 'softPop', 'crystalTap', 'digitalChirp', 'bellTick', 'arcadeBlip']);

  const defaults = rust.slice(rust.indexOf('impl Default for Prefs'), rust.indexOf('impl Prefs'));
  assert.match(defaults, /events\[5\]\.repeat=true;/);
  assert.doesNotMatch(defaults, /events\[6\]\.repeat=true/);
  assert.match(defaults, /schema:0/);
  assert.match(defaults, /volume:65,interval:5,tone:SOUNDS\[0\]/);
  const normalized = rust.slice(rust.indexOf('fn normalized'), rust.indexOf('fn allows'));
  assert.match(normalized, /if self\.schema<PREFS_SCHEMA/);
  assert.match(normalized, /self\.events\[6\]\.repeat=false/);
  assert.match(normalized, /self\.schema=PREFS_SCHEMA/);
  assert.match(normalized, /self\.volume=self\.volume\.min\(100\)/);
  assert.match(normalized, /\[1,3,5\]\.contains\(&self\.interval\)/);

  const layout = rust.slice(rust.indexOf('fn notice_margin_x'), rust.indexOf('fn render(app:'));
  assert.match(layout, /m\.work_area\(\)/);
  assert.match(layout, /m\.scale_factor\(\)/);
  assert.match(layout, /w\.set_position\(tauri::PhysicalPosition::new\(x,y\)\)/);
  assert.match(layout, /w\.set_size\(tauri::LogicalSize::new\(width,height\)\)/);
  assert.match(layout, /notice_size\(count,1920\.0,1080\.0\)/);
  const render = rust.slice(rust.indexOf('fn render(app:'), rust.indexOf('pub(super) fn observe'));
  assert.match(render, /\.visible\(false\)/);
  assert.match(render, /get_webview_window\(LABEL\)\.is_none\(\)/);
  const emit = render.indexOf('emit_to(LABEL,"party-notice-changed"');
  const relayout = render.indexOf('layout_notice(&app,&w,count)');
  const show = render.indexOf('w.show()');
  assert(emit > 0 && relayout > emit && show > relayout, 'deliver content before resizing and showing the window');
  const heartbeat = rust.slice(rust.indexOf('pub(super) fn heartbeat'), rust.indexOf('#[tauri::command]'));
  assert.match(heartbeat, /is_visible\(\)\.unwrap_or\(false\)/);
  assert.match(heartbeat, /if reset\|\|changed\|\|recover\|\|enriched\{render\(app\)\}/);
  const command = rust.slice(rust.indexOf('pub fn companion_party_notice'), rust.indexOf('#[cfg(test)]'));
  assert.match(command, /let was_active=r\.active\.as_ref\(\)\.map\(\|a\|a\.id\);/);
  assert.match(command, /r\.active\.as_ref\(\)\.map\(\|a\|a\.id\)!=was_active/);
  for (const test of ['only_party_ready_repeats_by_default', 'companion_notification_window_layout', 'companion_notification_defaults_and_audio']) {
    assert.match(rust, new RegExp('fn ' + test + '\\('), 'missing native test ' + test);
  }

  const smoke = read('scripts/smoke-desktop-ui.mjs');
  assert.match(smoke, /repeat:i===5\}\)/);
  assert.doesNotMatch(smoke, /repeat:i===5\|\|i===6/);
}
console.log('PASS Party & Matchmaking notifications: keyed UI, dismiss races, repeat defaults, layout and lifecycle guards.');
