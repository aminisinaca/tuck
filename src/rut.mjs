// Boredom, measured from the pieces themselves: how alike are the last eight things he put on his home page?
import fs from 'node:fs';
import { p } from './lib.mjs';

const LOOK_BACK = 8;
const lum = (hex) => {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1, 7);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

export function traits(rel) {
  let t; try { t = fs.readFileSync(p('studio', rel), 'utf8'); } catch { return null; }
  const vars = Object.fromEntries([...t.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-f]{3,8})\b/gi)].map((m) => [m[1], m[2]]));
  const bg = t.match(/(?:body|html)[^{}]*\{[^}]*?background(?:-color)?\s*:\s*(#[0-9a-f]{3,8}\b|var\((--[\w-]+)\))/i);
  const hex = bg && (bg[2] ? vars[bg[2]] : bg[1]);
  const sound = /AudioContext|\bTone\./.test(t), three = /three\.module|\bTHREE\./.test(t);
  const drawn = /<canvas|createCanvas|Matter\.|<svg|d3\./i.test(t) || /\.svg$/i.test(rel);
  return {
    form: three ? '3D' : drawn ? 'drawn' : 'only text',
    tone: hex ? (lum(hex) < 0.25 ? 'dark' : 'light') : 'no set colour',
    touch: /addEventListener\(\s*['"](?:pointer|click|mouse|touch|key|input)|onclick|onpointer|mousePressed|keyPressed|<input|<button/i.test(t) ? 'can be played with' : 'nothing to do',
    size: Buffer.byteLength(t) < 6000 ? 'under 6 KB' : 'bigger than 6 KB',
    ear: sound ? 'with sound' : 'silent',
  };
}

// What may go on the home page now. Small tries are welcome in the studio, but the shelf is for things worth someone's time.
export const BAR = { bytes: 8000, words: 900 };
export function shortOf(rel) {
  const t = traits(rel); if (!t) return ['the file cannot be read'];
  const text = fs.readFileSync(p('studio', rel), 'utf8');
  const words = text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  // A real piece of writing is judged as writing.
  if (t.form === 'only text' && t.touch === 'nothing to do') return words >= BAR.words ? [] : [`it is a page of ${words} words with nothing to do. Make it something people can play with, or a real piece of writing of ${BAR.words} words or more`];
  const own = text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm, '').replace(/[ \t]+/g, ' ').replace(/\n\s*/g, '\n').length;
  const moves = /requestAnimationFrame|setAnimationLoop|@keyframes|<animate|function draw\b|Runner\.run/.test(text);
  const out = [];
  if (own < BAR.bytes) out.push(`there is about ${(own / 1000).toFixed(1)} KB of real code in it and the bar is ${BAR.bytes / 1000} KB. That is not about length: add depth, such as a second system that reacts to the first, states that change over time, consequences, a surprise`);
  if (t.touch === 'nothing to do' && t.ear === 'silent') out.push('a visitor cannot do anything with it and it makes no sound');
  if (!moves && t.ear === 'silent') out.push('nothing in it moves or changes by itself');
  return out;
}

export function rutOf(pieces) {
  const last = pieces.slice(-LOOK_BACK).map((x) => traits(x.path)).filter(Boolean);
  if (last.length < 4) return { score: 0, words: '' };
  const top = ['form', 'tone', 'touch', 'size', 'ear'].map((k) => {
    const n = {};
    for (const t of last) n[t[k]] = (n[t[k]] || 0) + 1;
    const [value, count] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    return { value, count, share: count / last.length };
  });
  // Half and half is no rut at all, all the same is a full one.
  const score = Math.round((top.reduce((s, t) => s + Math.max(0, (t.share - 0.5) * 2), 0) / top.length) * 100);
  const same = top.filter((t) => t.share >= 0.75).map((t) => `${t.count} are ${t.value.replace('nothing to do', 'pages with nothing to do').replace('can be played with', 'things to play with')}`);
  return { score, words: `Boredom: ${score}/100, measured from your last ${last.length} pieces.${same.length ? ` Of those, ${same.join(', ')}.` : ' They are nicely different from each other.'}` };
}
