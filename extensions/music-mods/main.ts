type Edit = { start: number; end: number; stem?: string };
type Lane = { stem: string; chunks: (number[] | null)[] };
type Drag = { kind: 'new' | 'move' | 'start' | 'end'; edit: Edit; at: number; from: Edit; x: number; moved: boolean; before: string };

const names: Record<string, string> = { vocals: 'Vocals', instrumental: 'Instruments', drums: 'Drums', bass: 'Bass', guitar: 'Guitar', piano: 'Piano', other: 'Other' };
const RULER = 24, LANE = 56, GAP = 6, SHORTEST = 0.1, SKIP = '#e0a458';

const style = document.createElement('style');
style.textContent = `
  body{padding:0 2px 2rem}
  .top{display:flex;align-items:center;gap:.75rem;margin-bottom:1rem}
  .top img,.top .blank{width:3.5rem;height:3.5rem;flex:none}
  .top .who{flex:1;min-width:0}
  .top h1,.top p{margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .time{font-variant-numeric:tabular-nums;color:var(--muted);min-width:6.5rem;text-align:right}
  .tools{display:flex;align-items:center;gap:.5rem;margin-bottom:.625rem;flex-wrap:wrap}
  .pair{display:flex;padding:3px;gap:3px;border-radius:.75rem;background:var(--surface)}
  .pair button{min-height:2rem;background:transparent}
  .pair button[aria-pressed=true]{background:var(--accent);color:var(--accent-text)}
  #snap[aria-pressed=true]{background:var(--accent);color:var(--accent-text)}
  .tools .hint{flex:1;min-width:10rem;color:var(--muted);font-size:.75rem}
  .icon{width:2.25rem;padding:0;font-size:1.125rem}
  .desk{display:grid;grid-template-columns:6.5rem minmax(0,1fr);gap:.5rem;padding:.75rem;border-radius:.875rem;background:var(--surface)}
  .labels{padding-top:${RULER}px;display:grid;gap:${GAP}px;align-content:start}
  .labels button{height:${LANE}px;justify-content:flex-start;background:var(--background)}
  .labels button[aria-pressed=true]{color:var(--muted);text-decoration:line-through}
  .stage{position:relative;overflow:hidden;touch-action:none}
  canvas{display:block;width:100%;cursor:crosshair}
  .head{position:absolute;top:0;bottom:0;left:0;width:2px;background:var(--text);pointer-events:none}
  .status{margin:.625rem 0 0;color:var(--muted);font-size:.75rem;min-height:1.125rem}
  .views{width:max-content;margin-bottom:.75rem}
  #find{width:100%;margin:.625rem 0 0}
  #allList li{display:flex;align-items:center;gap:.5rem}
  #allList .who{flex:1;min-width:0}#allList .who strong,#allList .who span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #allList li[data-off] .who{opacity:.55}#allList button{min-height:2rem;flex:none}
  .ask{margin:.625rem 0}.ask p{margin:0 0 .625rem}
  .edits{margin-top:1rem}
  .edits li{display:grid;grid-template-columns:.75rem minmax(7rem,1fr) 5.5rem auto 5.5rem auto auto;align-items:center;gap:.5rem}
  .edits li[data-on]{background:var(--surface)}
  .edits li input{min-height:2rem!important;text-align:center;padding:.25rem!important;font-variant-numeric:tabular-nums}
  .edits button{min-height:2rem}
  .dot{width:.625rem;height:.625rem;border-radius:3px;background:var(--accent)}
  .dot.skip{background:${SKIP}}
  .off .stage canvas,.off .edits{opacity:.45}
  [hidden]{display:none!important}
  @media(max-width:620px){.desk{grid-template-columns:4.75rem minmax(0,1fr)}.labels button{padding:0 .5rem;font-size:.75rem}.edits li{grid-template-columns:.75rem minmax(0,1fr) 4.5rem auto 4.5rem auto}.edits li .hear{display:none}}
`;
document.head.append(style);
document.body.innerHTML = `
  <div class="top"><img class="cover" id="cover" alt="" hidden><div class="cover blank" id="blank"></div>
    <div class="who"><h1 id="title">Nothing playing</h1><p class="muted" id="artist">Play a song to change it.</p></div>
    <span class="time" id="time"></span><button id="play" class="primary">Play</button></div>
  <div class="pair views" role="group" aria-label="Show"><button id="viewSong">This song</button><button id="viewAll">All songs</button></div>
  <section id="all" hidden>
    <div class="row"><h2 class="grow" id="allCount"></h2><button id="restore" hidden>Undo remove</button><button id="allSwitch"></button></div>
    <input id="find" type="search" placeholder="Find a song or artist" aria-label="Find an edited song">
    <p class="status" id="allStatus" aria-live="polite"></p><ul class="list" id="allList"></ul>
  </section>
  <main id="main" hidden>
    <div class="tools">
      <div class="pair" role="group" aria-label="What dragging does"><button id="mute">Mute</button><button id="skip">Skip</button></div>
      <span class="hint" id="hint"></span>
      <button id="snap">Snap to beat</button>
      <button id="out" class="icon" aria-label="Zoom out">−</button><button id="in" class="icon" aria-label="Zoom in">+</button>
      <button id="undo">Undo</button><button id="enabled"></button>
    </div>
    <div class="desk"><div class="labels" id="labels"></div><div class="stage" id="stage"><canvas id="canvas" role="img"></canvas><div class="head" id="head"></div></div></div>
    <p class="status" id="status" aria-live="polite"></p>
    <section class="edits"><div class="row"><h2 class="grow" id="count"></h2><button id="open">Open .mmod</button><button id="share">Share .mmod</button><button id="clear">Remove all</button></div>
      <div class="card ask" id="ask" hidden><p id="askText"></p><div class="row"><button id="askYes" class="primary">Use it here</button><button id="askNo">Cancel</button></div></div><ul class="list" id="list"></ul></section>
  </main>`;
const get = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T;
const canvas = get<HTMLCanvasElement>('canvas'), stage = get('stage'), list = get('list'), paint = canvas.getContext('2d')!;

let song: musicos.Song | null = null, playing = false, tool: 'mute' | 'skip' = 'mute';
let edits: Edit[] = [], enabled = true, loaded = false, selected: Edit | null = null, history: string[] = [];
let lanes: Lane[] = [], chunkSeconds = 6, wave: number[] = [], from = 0, span = 1, drag: Drag | null = null, hover: string | null = null;
let beats: number[] = [], snap = true;
let view: 'song' | 'all' = 'song', poll = 0, colors: Record<string, string> = {}, drawn = 0;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const clock = (seconds: number, exact = false) => {
  const tenths = Math.round(Math.max(0, seconds) * 10), whole = exact ? Math.floor(tenths / 10) : Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}${exact ? `.${tenths % 10}` : ''}`;
};
/** Reads 1:23.4, 83.4 or 1:02:03. */
const readClock = (text: string) => {
  const parts = text.trim().split(':').map(Number);
  return parts.length && parts.length < 4 && parts.every(part => Number.isFinite(part) && part >= 0) ? parts.reduce((sum, part) => sum * 60 + part, 0) : null;
};
const label = (edit: Edit) => edit.stem ? `${names[edit.stem] ?? edit.stem} muted` : 'Skipped';
const length = () => Math.max(1, song?.duration ?? 1);
const width = () => stage.clientWidth || 1;
const toX = (seconds: number) => (seconds - from) / span * width();
const toTime = (x: number) => clamp(from + x / width() * span, 0, length());

/** The beats on each side of a time. The song's own start and end count too. */
function around(seconds: number) {
  let low = 0, high = beats.length;
  while (low < high) { const middle = (low + high) >> 1; if (beats[middle] <= seconds) low = middle + 1; else high = middle; }
  return [beats[low - 1] ?? 0, beats[low] ?? length()] as const;
}
const onBeat = (seconds: number) => { const [before, after] = around(seconds); return seconds - before <= after - seconds ? before : after; };

// Saving goes one at a time and always sends the newest version.
let saving: Promise<unknown> | null = null, waiting: { id: number; mods: { enabled: boolean; edits: Edit[] } } | null = null, timer = 0;
function save() {
  if (!song || !loaded) return;
  waiting = { id: song.id, mods: { enabled, edits: edits.map(edit => ({ ...edit })) } };
  clearTimeout(timer);
  timer = setTimeout(flush, 120);
}
function flush() {
  clearTimeout(timer);
  if (saving || !waiting) return;
  const { id, mods } = waiting;
  waiting = null;
  saving = musicos.mods.set(id, mods).catch(error => musicos.ui.toast(`Music Mods could not save. ${error.message}`)).finally(() => { saving = null; flush(); });
}
/** Overlapping edits of the same kind become one. */
function tidy() {
  const sorted = [...edits].sort((a, b) => a.start - b.start), kept: Edit[] = [];
  for (const edit of sorted) {
    const same = kept.find(item => item.stem === edit.stem && edit.start <= item.end);
    if (!same) { kept.push(edit); continue; }
    same.end = Math.max(same.end, edit.end);
    if (selected === edit) selected = same;
  }
  edits = kept;
  if (selected && !edits.includes(selected)) selected = null;
}
function change(before: string) {
  tidy();
  if (JSON.stringify(edits) !== before) { history.push(before); if (history.length > 100) history.shift(); save(); }
  show();
}
function edited(action: () => void) { const before = JSON.stringify(edits); action(); change(before); }

function size() {
  const rows = Math.max(1, lanes.length), height = RULER + rows * LANE + (rows - 1) * GAP, scale = devicePixelRatio || 1;
  canvas.style.height = `${height}px`;
  canvas.width = Math.round(width() * scale);
  canvas.height = Math.round(height * scale);
  draw();
}
function draw() { if (!drawn) drawn = requestAnimationFrame(() => { drawn = 0; render(); }); }
function bar(x: number, w: number, middle: number, level: number) {
  const h = Math.max(2, level * (LANE - 12));
  paint.fillRect(x, middle - h / 2, w, h);
}
function render() {
  const scale = devicePixelRatio || 1, w = width();
  paint.setTransform(scale, 0, 0, scale, 0, 0);
  paint.clearRect(0, 0, w, canvas.height);
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600], step = steps.find(value => value / span * w >= 64) ?? 1200;
  paint.font = '11px "MusicOS Sans",system-ui'; paint.textBaseline = 'top'; paint.fillStyle = colors.muted;
  for (let at = Math.ceil(from / step) * step; at < from + span; at += step) {
    const x = toX(at);
    if (x + 30 < w) paint.fillText(clock(at, step < 1), x + 4, 3);
    paint.fillRect(x, 4, 1, 12);
  }
  const live = edits.filter(edit => edit.end > from && edit.start < from + span);
  lanes.forEach((lane, row) => {
    const top = RULER + row * (LANE + GAP), middle = top + LANE / 2;
    paint.fillStyle = colors.background;
    paint.beginPath(); paint.roundRect(0, top, w, LANE, 8); paint.fill();
    const mutes = live.filter(edit => edit.stem === lane.stem), bins = lane.chunks.find(Boolean)?.length ?? 24, slot = chunkSeconds / bins;
    // Group bins so bars stay at least three pixels apart at any zoom.
    const group = Math.max(1, Math.ceil(3 / (slot / span * w))), each = slot * group;
    for (let index = Math.floor(from / each); index * each < from + span; index++) {
      const at = index * each;
      if (at >= length()) break;
      let level = 0, known = false;
      for (let bin = index * group; bin < (index + 1) * group; bin++) {
        const chunk = lane.chunks[Math.floor(bin / bins)];
        if (chunk) { known = true; level = Math.max(level, chunk[bin % bins] / 255); }
      }
      const middleOf = at + each / 2, muted = mutes.some(edit => middleOf >= edit.start && middleOf < edit.end);
      if (!known) level = (wave[clamp(Math.floor(at / length() * wave.length), 0, wave.length - 1)] ?? 0) / 255 * 0.5;
      paint.globalAlpha = !known ? 0.25 : muted ? 0.3 : 1;
      paint.fillStyle = known && !muted ? colors.accent : colors.muted;
      bar(toX(at), Math.max(1.5, each / span * w - 1.5), middle, level);
    }
    paint.globalAlpha = 1;
    for (const edit of mutes) outline(edit, top, LANE, colors.accent);
  });
  const height = lanes.length * (LANE + GAP) - GAP;
  if (snap && beats.length > 1) {
    // Show every beat, or every 2nd, 4th… when they would be too close to tell apart.
    const close = (beats[beats.length - 1] - beats[0]) / (beats.length - 1) / span * w, every = 2 ** Math.max(0, Math.ceil(Math.log2(8 / close)));
    paint.globalAlpha = 0.22; paint.fillStyle = colors.text;
    for (let index = 0; index < beats.length; index += every) if (beats[index] >= from && beats[index] <= from + span) paint.fillRect(Math.round(toX(beats[index])), RULER, 1, height);
    paint.globalAlpha = 1;
  }
  for (const edit of live) if (!edit.stem) {
    paint.globalAlpha = 0.28; paint.fillStyle = SKIP;
    paint.fillRect(toX(edit.start), RULER, toX(edit.end) - toX(edit.start), height);
    paint.globalAlpha = 1;
    outline(edit, RULER, height, SKIP);
  }
}
function outline(edit: Edit, top: number, height: number, color: string) {
  const x = toX(edit.start), w = Math.max(3, toX(edit.end) - x), strong = edit === selected;
  paint.strokeStyle = color; paint.lineWidth = strong ? 2.5 : 1.25;
  paint.beginPath(); paint.roundRect(x + 1, top + 1, Math.max(1, w - 2), height - 2, 7); paint.stroke();
  if (w > 64) { paint.fillStyle = colors.text; paint.fillText(edit.stem ? 'Muted' : 'Skipped', x + 8, top + 6); }
  if (strong) { paint.fillStyle = color; for (const edge of [x, x + w - 4]) { paint.beginPath(); paint.roundRect(edge, top + height / 2 - 10, 4, 20, 2); paint.fill(); } }
}

function show() {
  get('main').hidden = !song || view === 'all';
  get('all').hidden = view !== 'all';
  get('viewSong').setAttribute('aria-pressed', String(view === 'song'));
  get('viewAll').setAttribute('aria-pressed', String(view === 'all'));
  get('main').classList.toggle('off', !enabled);
  for (const name of ['mute', 'skip'] as const) get(name).setAttribute('aria-pressed', String(tool === name));
  get('hint').textContent = tool === 'mute' ? 'Drag across a stem to mute that part. Click to jump there.' : 'Drag to cut that part out of the song. Click to jump there.';
  const toggle = get('enabled');
  toggle.textContent = enabled ? 'Edits on' : 'Edits off';
  toggle.setAttribute('aria-pressed', String(enabled));
  toggle.disabled = !loaded;
  get('undo').disabled = !history.length;
  get('snap').disabled = !beats.length;
  get('snap').setAttribute('aria-pressed', String(snap && !!beats.length));
  get('snap').title = beats.length ? 'Hold Option or Alt while dragging to place an edit freely' : 'musicOS hasn’t found a steady beat in this song';
  get('clear').hidden = !edits.length;
  get('share').disabled = !edits.length;
  get('open').disabled = !loaded;
  get('count').textContent = edits.length ? `${edits.length} ${edits.length === 1 ? 'edit' : 'edits'}` : 'No edits yet';
  get('in').disabled = span <= 5; get('out').disabled = span >= length();
  const labels = get('labels'), wanted = lanes.map(lane => lane.stem).join();
  if (labels.dataset.stems !== wanted) {
    labels.dataset.stems = wanted;
    labels.replaceChildren(...lanes.map(({ stem }) => {
      const button = document.createElement('button');
      button.textContent = names[stem] ?? stem; button.dataset.stem = stem;
      button.title = `Mute ${names[stem] ?? stem} for the whole song`;
      button.onclick = () => edited(() => {
        const whole = edits.some(edit => edit.stem === stem && covers(edit));
        edits = edits.filter(edit => edit.stem !== stem);
        if (!whole) edits.push(selected = { start: 0, end: length(), stem });
      });
      return button;
    }));
    size();
  }
  for (const button of labels.querySelectorAll('button')) button.setAttribute('aria-pressed', String(edits.some(edit => edit.stem === button.dataset.stem && covers(edit))));
  canvas.setAttribute('aria-label', edits.length ? `Timeline. ${edits.map(edit => `${label(edit)} ${clock(edit.start)} to ${clock(edit.end)}`).join('. ')}` : 'Timeline with no edits');
  rows();
  draw();
}
const covers = (edit: Edit) => edit.start <= 0.05 && edit.end >= length() - 0.5;
function rows() {
  // Leave the list alone while a time is being typed into it.
  if (list.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement) return;
  list.replaceChildren(...edits.map(edit => {
    const row = document.createElement('li'), name = label(edit);
    if (edit === selected) row.dataset.on = '';
    row.innerHTML = '<span class="dot"></span><span></span><input><span class="muted">to</span><input><button class="hear">Hear it</button><button class="gone">Remove</button>';
    if (!edit.stem) row.firstElementChild!.classList.add('skip');
    row.children[1].textContent = name;
    const [start, end] = row.querySelectorAll('input');
    for (const [input, key] of [[start, 'start'], [end, 'end']] as const) {
      input.value = clock(edit[key], true);
      input.setAttribute('aria-label', `${name}, ${key}`);
      input.onfocus = () => { selected = edit; draw(); };
      input.onkeydown = event => { if (event.key === 'Enter') input.blur(); };
      input.onblur = () => {
        const value = readClock(input.value);
        setTimeout(() => edited(() => {
          if (value === null || clock(edit[key], true) === input.value.trim()) return;
          if (key === 'start') edit.start = clamp(value, 0, edit.end - SHORTEST); else edit.end = clamp(value, edit.start + SHORTEST, length());
        }));
      };
    }
    const hear = row.querySelector<HTMLButtonElement>('.hear')!, gone = row.querySelector<HTMLButtonElement>('.gone')!;
    hear.setAttribute('aria-label', `Hear ${name} at ${clock(edit.start)}`);
    gone.setAttribute('aria-label', `Remove ${name} at ${clock(edit.start)}`);
    hear.onclick = async () => { selected = edit; await seek(Math.max(0, edit.start - 2)); if (!playing) await musicos.playback.play(); show(); };
    gone.onclick = () => remove(edit);
    return row;
  }));
}
const remove = (edit: Edit) => edited(() => { edits = edits.filter(item => item !== edit); if (selected === edit) selected = null; });
const seek = (seconds: number) => musicos.playback.seek(seconds);

function laneAt(y: number) { return lanes[clamp(Math.floor((y - RULER) / (LANE + GAP)), 0, lanes.length - 1)]?.stem; }
function hit(x: number, y: number) {
  if (y < RULER) return null;
  const stem = laneAt(y);
  for (const edit of [...edits].reverse().sort((a, b) => Number(b === selected) - Number(a === selected))) {
    if (edit.stem && edit.stem !== stem) continue;
    const a = toX(edit.start), b = toX(edit.end);
    if (x < a - 5 || x > b + 5) continue;
    const reach = Math.min(8, (b - a) / 3);
    return { edit, kind: x < a + reach ? 'start' : x > b - reach ? 'end' : 'move' } as const;
  }
  return null;
}
const point = (event: PointerEvent | WheelEvent) => { const box = canvas.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top }; };
canvas.onpointerdown = event => {
  if (event.button || !lanes.length) return;
  canvas.setPointerCapture(event.pointerId);
  (document.activeElement as HTMLElement | null)?.blur();
  const { x, y } = point(event), at = toTime(x), found = hit(x, y), before = JSON.stringify(edits);
  const edit = found?.edit ?? { start: at, end: at, ...(tool === 'mute' ? { stem: laneAt(y) } : {}) };
  drag = { kind: found?.kind ?? 'new', edit, at, from: { ...edit }, x, moved: false, before };
  if (found) { selected = edit; draw(); }
};
canvas.onpointermove = event => {
  const { x, y } = point(event);
  if (!drag) {
    const found = hit(x, y), cursor = !found ? 'crosshair' : found.kind === 'move' ? 'grab' : 'ew-resize';
    if (hover !== cursor) canvas.style.cursor = hover = cursor;
    return;
  }
  if (!drag.moved && Math.abs(x - drag.x) < 4) return;
  const { edit, kind } = drag, now = toTime(x), by = now - drag.at;
  const place = snap && beats.length && !event.altKey ? onBeat : (seconds: number) => seconds;
  if (!drag.moved) { drag.moved = true; if (kind === 'new') { edits.push(edit); selected = edit; } }
  if (kind === 'new') {
    const low = Math.min(drag.at, now), high = Math.max(drag.at, now);
    edit.start = place(low); edit.end = place(high);
    // A short drag takes the whole beat it is on.
    if (edit.start === edit.end && low < high) [edit.start, edit.end] = around((low + high) / 2);
  }
  else if (kind === 'start') edit.start = clamp(place(drag.from.start + by), 0, edit.end - SHORTEST);
  else if (kind === 'end') edit.end = clamp(place(drag.from.end + by), edit.start + SHORTEST, length());
  else { const size = drag.from.end - drag.from.start; edit.start = clamp(place(drag.from.start + by), 0, length() - size); edit.end = edit.start + size; }
  draw();
};
canvas.onpointerup = () => {
  if (!drag) return;
  const { moved, before, edit, at, kind } = drag;
  drag = null;
  if (!moved) { if (kind === 'new') { selected = null; void seek(at); } show(); return; }
  if (edit.end - edit.start < SHORTEST) { edits = edits.filter(item => item !== edit); selected = null; }
  change(before);
};
canvas.onpointercancel = () => { if (!drag) return; edits = JSON.parse(drag.before); selected = null; drag = null; show(); };
function zoom(factor: number, x = width() / 2) {
  const at = toTime(x);
  span = clamp(span * factor, Math.min(4, length()), length());
  from = clamp(at - x / width() * span, 0, length() - span);
  show();
}
stage.addEventListener('wheel', event => {
  if (event.ctrlKey || event.metaKey) { event.preventDefault(); zoom(Math.exp(event.deltaY * 0.01), point(event).x); }
  else if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) { event.preventDefault(); from = clamp(from + event.deltaX / width() * span, 0, length() - span); draw(); }
}, { passive: false });
get('in').onclick = () => zoom(0.5);
get('out').onclick = () => zoom(2);
get('mute').onclick = () => { tool = 'mute'; show(); };
get('skip').onclick = () => { tool = 'skip'; show(); };
get('enabled').onclick = () => { enabled = !enabled; save(); show(); };
get('snap').onclick = () => { snap = !snap; void musicos.storage.set('snap', snap).catch(() => {}); show(); };
get('clear').onclick = () => edited(() => { edits = []; selected = null; });
/** A .mmod file is plain JSON, so people can read and change it. Times are seconds in the original song. */
type Mod = { format: 'musicos-mods'; version: 1; song: { title: string; artist: string; album: string; duration: number }; edits: Edit[] };
let asked: Mod | null = null;
const round = (seconds: number) => Math.round(seconds * 1000) / 1000;
function readMod(text: string): Mod {
  let data: any;
  try { data = JSON.parse(text); } catch { throw Error('This isn’t a Music Mods file.'); }
  if (data?.format !== 'musicos-mods' || !Array.isArray(data.edits)) throw Error('This isn’t a Music Mods file.');
  if (data.version !== 1) throw Error('This file needs a newer Music Mods.');
  const word = (value: unknown) => typeof value === 'string' ? value.slice(0, 300) : '';
  const list = data.edits.map((edit: any) => {
    const fine = Number.isFinite(edit?.start) && Number.isFinite(edit?.end) && edit.start >= 0 && edit.end > edit.start && (edit.stem === undefined || Object.hasOwn(names, edit.stem));
    if (!fine) throw Error('This Music Mods file has an edit that doesn’t make sense.');
    return { start: edit.start, end: edit.end, ...(edit.stem ? { stem: edit.stem } : {}) };
  });
  if (!list.length || list.length > 500) throw Error(list.length ? 'This file has too many edits.' : 'This file has no edits.');
  return { format: 'musicos-mods', version: 1, song: { title: word(data.song?.title), artist: word(data.song?.artist), album: word(data.song?.album), duration: Number(data.song?.duration) || 0 }, edits: list };
}
function useMod(mod: Mod) {
  const fits = mod.edits.filter(edit => edit.start < length() - SHORTEST).map(edit => ({ ...edit, end: Math.min(edit.end, length()) }));
  asked = null; get('ask').hidden = true;
  if (!fits.length) return void musicos.ui.toast('Those edits are all past the end of this song.');
  enabled = true;
  edited(() => { edits = fits; selected = null; });
  save();
  const missing = [...new Set(edits.flatMap(edit => edit.stem && lanes.length && !lanes.some(lane => lane.stem === edit.stem) ? [names[edit.stem]] : []))];
  void musicos.ui.toast(missing.length ? `Added. Your stem model can’t mute ${missing.join(' or ')} on its own.` : `${edits.length} ${edits.length === 1 ? 'edit' : 'edits'} added`);
}
get('share').onclick = () => { if (song && edits.length) void share(song, edits); };
async function share({ title, artist, album, duration }: musicos.Song, edits: Edit[]) {
  const mod: Mod = { format: 'musicos-mods', version: 1, song: { title, artist, album, duration }, edits: edits.map(edit => ({ ...edit, start: round(edit.start), end: round(edit.end) })) };
  try { if (await musicos.files.save(`${artist} - ${title}.mmod`, JSON.stringify(mod, null, 2) + '\n')) void musicos.ui.toast('Saved. Anyone with this song can open it.'); }
  catch (error) { void musicos.ui.toast((error as Error).message); }
}
get('open').onclick = async () => {
  const id = song?.id;
  try {
    const file = await musicos.files.open(['mmod']);
    if (!file) return;
    const mod = readMod(file.text);
    if (!song || song.id !== id) throw Error('The song changed. Open the file again.');
    const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const close = !mod.song.duration || Math.abs(mod.song.duration - song.duration) <= 2;
    if (close && (!mod.song.title || plain(mod.song.title) === plain(song.title))) return useMod(mod);
    asked = mod;
    get('askText').textContent = `This file was made for “${mod.song.title || 'another song'}”${mod.song.artist ? ` by ${mod.song.artist}` : ''}${mod.song.duration ? ` (${clock(mod.song.duration)})` : ''}. “${song.title}” is ${clock(song.duration)}, so the edits may not line up.`;
    get('ask').hidden = false;
    get('askYes').focus();
  } catch (error) { void musicos.ui.toast((error as Error).message); }
};
get('askYes').onclick = () => { if (asked) useMod(asked); };
get('askNo').onclick = () => { asked = null; get('ask').hidden = true; };
type Edited = musicos.SongMods & { song: musicos.Song };
let songs: Edited[] = [], removed: Edited | null = null, busy = false;
async function openAll() {
  view = 'all';
  show();
  try { await settle(); songs = (await musicos.mods.list()).sort((a, b) => a.song.artist.localeCompare(b.song.artist) || a.song.title.localeCompare(b.song.title)); }
  catch (error) { get('allStatus').textContent = (error as Error).message; return; }
  showAll();
}
/** Waits until the open song's own changes are saved. */
async function settle() { flush(); while (saving) { await saving; flush(); } }
function showAll() {
  const words = get<HTMLInputElement>('find').value.toLowerCase().split(/\s+/).filter(Boolean);
  const found = songs.filter(({ song }) => words.every(word => `${song.title} ${song.artist} ${song.album}`.toLowerCase().includes(word)));
  const on = songs.some(item => item.enabled);
  get('allCount').textContent = `${songs.length} edited ${songs.length === 1 ? 'song' : 'songs'}`;
  get('find').hidden = songs.length < 6 && !words.length;
  get('restore').hidden = !removed;
  get('allSwitch').hidden = !songs.length;
  get('allSwitch').textContent = on ? 'Turn all off' : 'Turn all on';
  get('allStatus').textContent = !songs.length ? 'Songs you mute or skip parts of show up here.' : found.length ? '' : 'No edited songs match.';
  get('allList').replaceChildren(...found.map(item => {
    const row = document.createElement('li'), { title, artist, id } = item.song, skips = item.edits.filter(edit => !edit.stem).length, mutes = item.edits.length - skips;
    row.toggleAttribute('data-off', !item.enabled);
    row.innerHTML = '<div class="who"><strong></strong><span class="muted"></span></div>';
    row.querySelector('strong')!.textContent = title;
    row.querySelector('span')!.textContent = [artist, mutes && `${mutes} muted`, skips && `${skips} skipped`].filter(Boolean).join(' · ');
    const add = (text: string, name: string, run: () => unknown) => { const button = document.createElement('button'); button.textContent = text; button.setAttribute('aria-label', name); button.onclick = () => void run(); row.append(button); return button; };
    add('Edit', `Play and edit ${title}`, async () => {
      try { if (song?.id !== id) await musicos.playback.playSongs([id]); view = 'song'; show(); } catch (error) { void musicos.ui.toast((error as Error).message); }
    });
    add(item.enabled ? 'On' : 'Off', `Edits for ${title}`, () => store([{ ...item, enabled: !item.enabled }])).setAttribute('aria-pressed', String(item.enabled));
    add('Share', `Share edits for ${title}`, () => share(item.song, item.edits));
    add('Remove', `Remove edits for ${title}`, async () => { if (await store([{ ...item, edits: [] }])) { removed = item; showAll(); } });
    return row;
  }));
}
/** Saves other songs' edits, and keeps the open song in step when it is one of them. */
async function store(items: Edited[]) {
  if (busy) return false;
  busy = true;
  try {
    await settle();
    for (const item of items) await musicos.mods.set(item.song.id, { enabled: item.enabled, edits: item.edits });
    return true;
  } catch (error) { void musicos.ui.toast((error as Error).message); return false; }
  finally {
    busy = false;
    if (song && items.some(item => item.song.id === song!.id)) await load(song).catch(() => {});
    await openAll();
  }
}
get('viewSong').onclick = () => { view = 'song'; show(); if (!song) void musicos.ui.toast('Play a song to edit it.'); };
get('viewAll').onclick = () => { removed = null; void openAll(); };
get('find').oninput = showAll;
get('allSwitch').onclick = () => { const on = songs.some(item => item.enabled); void store(songs.filter(item => item.enabled === on).map(item => ({ ...item, enabled: !on }))); };
get('restore').onclick = () => { const item = removed; if (!item) return; removed = null; void store([item]); };
function undo() { const last = history.pop(); if (last === undefined) return; edits = JSON.parse(last); selected = null; save(); show(); }
get('undo').onclick = undo;
get('play').onclick = () => playing ? musicos.playback.pause() : musicos.playback.play();
addEventListener('keydown', event => {
  if (event.target instanceof HTMLInputElement || view === 'all' && event.key !== ' ') return;
  if ((event.metaKey || event.ctrlKey) && event.key === 'z') { event.preventDefault(); undo(); }
  else if ((event.key === 'Backspace' || event.key === 'Delete') && selected) { event.preventDefault(); remove(selected); }
  else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); get('play').click(); }
});

async function stems(id: number) {
  clearTimeout(poll);
  if (song?.id !== id) return;
  let wait = 1500;
  try {
    const data = await musicos.mods.stems(id);
    if (song?.id !== id) return;
    lanes = data.lanes; chunkSeconds = data.chunk_seconds;
    const state = data.status.state, done = data.ready >= data.total;
    const simple = lanes.length === 2 ? ' To mute drums or bass on their own, choose an HTDemucs model in Settings › Models.' : '';
    get('status').textContent = done ? simple.trim()
      : state === 'unavailable' || state === 'failed' ? `Skipping works, but muting can’t yet. ${data.status.reason}`
      : `Separating the stems: ${Math.floor(data.ready / data.total * 100)}% ready. Muting starts working as each part finishes.${simple}`;
    show();
    // Keep asking: it tells musicOS that these stems are still wanted.
    if (done) return;
    if (data.ready && state === 'rendering') wait = 1000;
  } catch (error) { get('status').textContent = (error as Error).message; wait = 3000; }
  poll = setTimeout(() => stems(id), wait);
}
async function load(next: musicos.Song | null) {
  if (timer && waiting) flush();
  clearTimeout(poll);
  song = next; edits = []; history = []; selected = null; drag = null; wave = []; beats = []; lanes = []; enabled = true; loaded = false;
  asked = null; get('ask').hidden = true;
  from = 0; span = length();
  get('title').textContent = next?.title ?? 'Nothing playing';
  get('artist').textContent = next?.artist ?? 'Play a song to change it.';
  get('time').textContent = ''; get('status').textContent = '';
  get('cover').hidden = true; get('blank').hidden = false;
  show();
  if (!next) return;
  const { id } = next;
  void musicos.playback.artwork().then(url => { if (url && song?.id === id) { const cover = get<HTMLImageElement>('cover'); cover.src = url; cover.hidden = false; get('blank').hidden = true; } }).catch(() => {});
  void musicos.mods.waveform(id).then(({ low, mid, high }) => { if (song?.id === id) { wave = low.map((value, i) => Math.max(value, mid[i], high[i])); draw(); } }).catch(() => {});
  void musicos.mods.beats(id).then(found => { if (song?.id === id) { beats = found.filter(at => at > 0 && at < length()); show(); } }).catch(() => {});
  const saved = await musicos.mods.get(id);
  if (song?.id !== id) return;
  edits = saved.edits; enabled = saved.enabled; loaded = true;
  show();
  await stems(id);
}
musicos.on('playback', state => {
  playing = state.playing;
  get('play').textContent = playing ? 'Pause' : 'Play';
  get('play').disabled = !state.song;
  if (state.song?.id !== song?.id || !state.song && song) void load(state.song).catch(error => { get('status').textContent = error.message; });
});
musicos.on('theme', theme => { colors = theme.colors; draw(); });
new ResizeObserver(size).observe(stage);
let shown = '';
function tick() {
  requestAnimationFrame(tick);
  if (!song) return;
  const at = clamp(musicos.playback.position(), 0, length()), x = toX(at), text = `${clock(at)} / ${clock(song.duration)}`;
  get('head').style.transform = `translateX(${x}px)`;
  get('head').style.opacity = x < 0 || x > width() ? '0' : '1';
  if (text !== shown) get('time').textContent = shown = text;
  // Follow the song while zoomed in, unless the person is working on the timeline.
  if (playing && !drag && span < length() && x > width() && x < width() * 1.1) { from = clamp(at - span * 0.1, 0, length() - span); draw(); }
}
tick();
show();
void musicos.storage.get('snap', true).then(value => { snap = value !== false; show(); }).catch(() => {});
