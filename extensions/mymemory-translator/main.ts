// MyMemory accepts 500 bytes at a time and keeps line breaks, so lines travel together.
const limit = 480;
const size = (text: string) => new TextEncoder().encode(text).length;

function groups(lines: string[]) {
  const result: string[][] = [];
  let bytes = Infinity;
  for (const line of lines) {
    const next = size(line) + 1;
    if (bytes + next > limit) { result.push([]); bytes = 0; }
    result[result.length - 1].push(line);
    bytes += next;
  }
  return result;
}

async function ask(text: string, target: string): Promise<string> {
  const query = new URLSearchParams({ q: text, langpair: `Autodetect|${target}` });
  const response = await fetch(`https://api.mymemory.translated.net/get?${query}`);
  if (response.status === 429) throw new Error('MyMemory’s daily limit is reached. Try again tomorrow.');
  if (!response.ok) throw new Error(`MyMemory answered with an error (${response.status}).`);
  const data = await response.json();
  if (data.quotaFinished) throw new Error('MyMemory’s daily limit is reached. Try again tomorrow.');
  if (Number(data.responseStatus) !== 200) throw new Error(String(data.responseDetails || 'MyMemory could not translate this song.'));
  return String(data.responseData.translatedText);
}

async function translateGroup(lines: string[], target: string): Promise<string[]> {
  const translated = (await ask(lines.join('\n'), target)).split('\n');
  if (translated.length === lines.length) return translated;
  // Rarely lines are merged. Asking one at a time keeps them beside the right words.
  const single: string[] = [];
  for (const line of lines) single.push((await ask(line, target)).replace(/\n/g, ' '));
  return single;
}

const names: Record<string, string> = { 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW' };
musicos.translate(async ({ lines, target }) => {
  const result: string[] = [];
  for (const group of groups(lines)) result.push(...await translateGroup(group, names[target] ?? target));
  return result;
});
