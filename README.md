# musicOS-Extentions

These are extentions for musicOS, nothing to write home about. Submit a PR if you want yours to be in the official marketplace.

Everything in `extensions/` shows up in the app under **Settings → Extensions**.

## Make one in five minutes

1. Copy the `template` folder and rename it.
2. In musicOS open **Settings → Extensions → Add from folder…** and choose it.
3. Edit the code, then press **Details → Reload from folder**.

Write JavaScript or TypeScript. There is no build step: name your file `main.js` or `main.ts` and musicOS does the rest. Keep it to one file. If you use packages, bundle them first.

Your panel is a normal web page. Put things in `document.body` and talk to the app with the global `musicos`. [`musicos.d.ts`](musicos.d.ts) lists everything it can do, and your editor will suggest it.

```ts
document.body.innerHTML = '<div class="card"><h2 id="song"></h2></div><button class="primary">Next</button>';
musicos.on('playback', state => {
  document.querySelector('#song')!.textContent = state.song?.title ?? 'Nothing playing';
});
document.querySelector('button')!.onclick = () => musicos.playback.next();
```

## manifest.json

| Entry | |
| --- | --- |
| `id` | Same as the folder name. Lowercase letters, numbers and dashes. |
| `name`, `author`, `description`, `version` | Required. The version looks like `1.0.0`. Raise it with every change. |
| `icon` | **Required.** An image in your folder (`"icon.png"`, square, under 128 KB), or an app icon on a color: `{"name": "Song", "color": "#e8467c"}`. |
| `main` | Your code. `main.js` if you leave it out. |
| `panel` | `true`, or a size: `{"width": 360, "height": 480}`. |
| `permissions` | Any of `playback`, `playback-control`, `library`, `lyrics`, `song-edits` (mute stems and skip parts of songs). |
| `hosts` | Websites you contact, like `["api.example.com"]`. Everything else is blocked. They must allow requests from web pages (CORS). |
| `translator` | `true` if you translate lyrics with `musicos.translate(...)`. |
| `background` | `true` to keep running when the panel is closed. |
| `theme` | `"none"` to turn off the automatic styling. |

People see your permissions and hosts before they install, so ask for as little as you can.

Icon names are the files in the app's [icon folder](https://github.com/HenryTheAddict/MusicOS/tree/main/assets/icons/ui), without `.svg`.

## Looks

Plain HTML already matches the app: its font, colors, light and dark mode, album colors and interface size, and it follows changes live. You get:

- styled `button`, `input`, `select`, `textarea`, headings and links
- `button.primary`, `.card`, `.row` with `.grow`, `.list`, `.cover`, `.muted`
- the colors `--background`, `--surface`, `--surface-hover`, `--text`, `--muted`, `--accent`, `--accent-text`, `--border`

Want your own look? Add CSS on top, or set `"theme": "none"`. The colors still work.

## Rules of the sandbox

Each extension runs on its own, away from the app and from other extensions. It can't open files on its own (only ones the person picks with `musicos.files`), see where your songs are stored, show pop-ups or load code from the internet. Use `musicos.storage` to save things, since `localStorage` isn't available.

## Get it in the marketplace

Add your folder to `extensions/` and open a pull request. Run `node scripts/index.mjs --check` first to catch mistakes. After it's merged, the marketplace list updates by itself in a few minutes.
