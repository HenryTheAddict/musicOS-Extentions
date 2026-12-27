// Buttons, inputs, .card, .row and .list already match the app, in light and dark.
document.body.innerHTML = `
  <div class="card"><h2 id="title"></h2><p id="artist" class="muted"></p></div>
  <button id="toggle" class="primary"></button>`;

const title = document.querySelector<HTMLElement>('#title')!;
const artist = document.querySelector<HTMLElement>('#artist')!;
const toggle = document.querySelector<HTMLButtonElement>('#toggle')!;
let playing = false;

musicos.on('playback', state => {
  playing = state.playing;
  title.textContent = state.song?.title ?? 'Nothing playing';
  artist.textContent = state.song?.artist ?? 'Play something in musicOS.';
  toggle.textContent = playing ? 'Pause' : 'Play';
  toggle.disabled = !state.song;
});
toggle.onclick = () => (playing ? musicos.playback.pause() : musicos.playback.play());
