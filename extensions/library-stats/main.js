const style = document.createElement('style');
style.textContent = `
  .numbers{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem;margin-bottom:.75rem}
  .numbers .card{margin:0}.numbers strong{display:block;font-size:1.25rem;line-height:1.2}
  .bar{height:.375rem;border-radius:1rem;background:var(--accent);margin-top:.25rem}
  .entry{margin-bottom:.625rem}.entry span{color:var(--muted);font-size:.75rem}`;
document.head.append(style);
document.body.textContent = 'Counting…';

const songs = [];
let albums = 0;
for (;;) {
  const page = await musicos.library.songs(songs.length, 1000);
  songs.push(...page.songs);
  albums = page.albums;
  if (!page.songs.length || songs.length >= page.total) break;
}
const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
const count = key => {
  const totals = new Map();
  for (const song of songs) { const name = key(song); if (name) totals.set(name, (totals.get(name) ?? 0) + 1); }
  return [...totals].sort((a, b) => b[1] - a[1]);
};
const hours = songs.reduce((sum, song) => sum + song.duration, 0) / 3600;
const numbers = element('div', 'numbers', '');
for (const [value, label] of [[songs.length, 'songs'], [albums, 'albums'], [Math.round(hours), 'hours']]) {
  const card = element('div', 'card', '');
  card.append(element('strong', '', value.toLocaleString()), element('small', '', label));
  numbers.append(card);
}
document.body.replaceChildren(numbers);
for (const [heading, entries] of [
  ['Top artists', count(song => song.artist)],
  ['Top genres', count(song => song.genre)],
  ['By decade', count(song => song.year ? `${Math.floor(song.year / 10) * 10}s` : '')],
]) {
  if (!entries.length) continue;
  const card = element('section', 'card', '');
  card.append(element('h2', '', heading));
  for (const [name, total] of entries.slice(0, 5)) {
    const entry = element('div', 'entry', ''), row = element('div', 'row', ''), bar = element('div', 'bar', '');
    row.append(element('div', 'grow', name), element('span', '', `${total} ${total === 1 ? 'song' : 'songs'}`));
    bar.style.width = `${Math.max(2, total / entries[0][1] * 100)}%`;
    entry.append(row, bar);
    card.append(entry);
  }
  document.body.append(card);
}
