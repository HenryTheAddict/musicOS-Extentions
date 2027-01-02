// node scripts/index.mjs          writes index.json, the list the app reads
// node scripts/index.mjs --check  only checks the extensions
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync, lstatSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const root = new URL('../extensions/', import.meta.url).pathname;
const permissions = ['playback', 'playback-control', 'library', 'lyrics', 'song-edits'];
const types = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
const allowed = new Set([...Object.keys(types), '.js', '.ts', '.json', '.css', '.woff2', '.ttf', '.md', '.txt']);
const known = new Set(['id', 'name', 'version', 'author', 'description', 'icon', 'main', 'permissions', 'hosts', 'panel', 'translator', 'background', 'theme']);
const problems = [];

function files(folder) {
  return readdirSync(folder).sort().flatMap(name => {
    const path = join(folder, name), info = lstatSync(path);
    if (info.isSymbolicLink()) throw Error(`${name} is a link. Use a real file.`);
    return info.isDirectory() ? files(path) : [path];
  });
}
function check(id) {
  const folder = join(root, id), need = (ok, message) => { if (!ok) throw Error(message); };
  const text = (value, limit) => typeof value === 'string' && value.trim() && value.length <= limit;
  const m = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'));
  for (const key of Object.keys(m)) need(known.has(key), `manifest.json has an unknown entry "${key}"`);
  need(m.id === id, `"id" must match the folder name "${id}"`);
  need(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id) && id.length >= 3 && id.length <= 40, 'the id must be 3 to 40 lowercase letters, numbers and single dashes');
  need(text(m.name, 40), '"name" is required, up to 40 characters');
  need(text(m.author, 60), '"author" is required, up to 60 characters');
  need(text(m.description, 200), '"description" is required, up to 200 characters');
  need(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(m.version), '"version" must look like 1.0.0');
  need(m.icon, '"icon" is required: an image file, or {"name": "Song", "color": "#e8467c"}');
  if (typeof m.icon === 'string') need(types[extname(m.icon)] && statSync(join(folder, m.icon)).size <= 128 * 1024, '"icon" must be a PNG, JPEG, WebP, GIF or SVG under 128 KB');
  else need(text(m.icon.name, 40) && /^#[0-9a-f]{6}$/i.test(m.icon.color), 'a built-in icon needs a "name" and a "color" like #e8467c');
  const main = m.main ?? 'main.js';
  need(/\.(js|ts)$/.test(main), '"main" must be a .js or .ts file');
  const code = readFileSync(join(folder, main), 'utf8');
  need(!/^\s*(import\s*[\w{*'"]|export\s+[^{]|export\s*\{[^}]+\})/m.test(code), `${main} must be one file without imports. Bundle it first if you use packages.`);
  need((m.permissions ?? []).every(p => permissions.includes(p)), `"permissions" can only contain ${permissions.join(', ')}`);
  need((m.hosts ?? []).length <= 8 && (m.hosts ?? []).every(h => /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(h)), '"hosts" must be website names like api.example.com');
  need(['app', 'none', undefined].includes(m.theme), '"theme" must be app or none');
  need(m.panel || m.translator || m.background, 'the extension does nothing: add "panel", "translator" or "background"');
  const list = files(folder).map(path => {
    const name = relative(folder, path).replaceAll('\\', '/');
    need(allowed.has(extname(name).toLowerCase()) && /^[\w@-][\w.@-]*(\/[\w@-][\w.@-]*){0,3}$/.test(name), `${name} is not an allowed file`);
    const data = readFileSync(path);
    need(data.length <= 2 * 1024 * 1024, `${name} is over 2 MB`);
    return { path: name, sha256: createHash('sha256').update(data).digest('hex'), size: data.length };
  });
  need(list.length <= 60 && list.reduce((sum, file) => sum + file.size, 0) <= 8 * 1024 * 1024, 'an extension can have up to 60 files and 8 MB');
  const icon = typeof m.icon === 'string' ? `data:${types[extname(m.icon)]};base64,${readFileSync(join(folder, m.icon)).toString('base64')}` : null;
  return { ...m, main, icon_image: icon, files: list.map(({ path, sha256 }) => ({ path, sha256 })) };
}

const extensions = [];
for (const id of readdirSync(root).sort()) {
  if (!statSync(join(root, id)).isDirectory()) continue;
  try { extensions.push(check(id)); } catch (error) { problems.push(`${id}: ${error.message}`); }
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
if (!process.argv.includes('--check')) writeFileSync(new URL('../index.json', import.meta.url), JSON.stringify({ version: 1, extensions }, null, 1) + '\n');
console.log(`${extensions.length} extensions are ready.`);
