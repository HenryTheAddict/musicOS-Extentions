document.body.innerHTML = `
  <div class="card"><h1 id="left"></h1><p id="hint" class="muted" style="margin:0"></p></div>
  <div id="choices" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:.5rem;margin-bottom:.5rem"></div>
  <div class="row"><button id="song" class="grow">End of song</button><button id="stop">Turn off</button></div>`;
const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const left = get('left'), hint = get('hint'), stop = get<HTMLButtonElement>('stop'), song = get<HTMLButtonElement>('song');

let endsAt = 0, songId: number | null = null, timer = 0, playing: musicos.PlaybackState | null = null;

function draw() {
  const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  left.textContent = endsAt ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : songId !== null ? 'After this song' : 'Off';
  hint.textContent = endsAt || songId !== null ? 'You can close this panel. The timer keeps going.' : 'Choose when to pause.';
  stop.disabled = !endsAt && songId === null;
  song.disabled = !playing?.song;
}
async function finish() {
  clear();
  await musicos.playback.pause();
  await musicos.ui.toast('Sleep Timer paused your music. Good night.');
}
function clear() { endsAt = 0; songId = null; clearInterval(timer); timer = 0; draw(); }
function start() {
  clearInterval(timer);
  timer = setInterval(() => {
    if (endsAt && Date.now() >= endsAt) void finish();
    // Pause just before the next song can start.
    else if (songId !== null && playing?.song && playing.playing && playing.song.duration - musicos.playback.position() < 0.6) void finish();
    else draw();
  }, 250);
  draw();
}
for (const minutes of [5, 15, 30, 45, 60, 90]) {
  const button = document.createElement('button');
  button.textContent = `${minutes} min`;
  button.onclick = () => { songId = null; endsAt = Date.now() + minutes * 60_000; start(); };
  get('choices').append(button);
}
song.onclick = () => { endsAt = 0; songId = playing?.song?.id ?? null; start(); };
stop.onclick = clear;
musicos.on('playback', state => {
  playing = state;
  // Skipping to another song moves the timer to it.
  if (songId !== null) songId = state.song?.id ?? null;
  draw();
});
draw();
