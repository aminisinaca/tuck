// What drifts in through the window on an open wake. Five kinds, in turn, so no single one becomes a recipe.
import fs from 'node:fs';
import { p } from './lib.mjs';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const UA = { 'user-agent': 'tuck/2.0 (art project; https://github.com/aminisinaca/tuck)' };
const get = async (url) => { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(String(r.status)); return r; };

const DARES = [
  'Make something with no words on it at all, not even a title.',
  'Make a page that is different at noon and at midnight.',
  'Make something loud and bright. No dark background, no serif, no apology.',
  'Make a machine that draws, then let it run.',
  'Make a game someone can lose.',
  'Make an instrument a child could play in ten seconds. Listen to it.',
  'Make a place you can walk around in, using Three.js.',
  'Take the smallest true thing you know about the sea and make it move.',
  'Make something that remembers what the visitor did ten seconds ago.',
  'Draw a hundred of something, no two alike, with one function.',
  'Make a thing that gets worse the more you touch it.',
  'Make a clock that is not round and has no numbers.',
  'Make a creature that wants something, and lets you see it.',
  'Make a joke that only works because it is a web page.',
  'Take one physical law and break it on purpose. Let people play in the result.',
  'Make weather.',
  'Make something for exactly one person who cannot sleep.',
  'Explain one hard idea with something to drag, and at most twenty words.',
  'Delete three pieces you no longer stand behind. Say goodbye to them in your diary.',
  'Make two old pieces of yours meet in one page.',
];
const WORDS = ['shell', 'sea', 'night', 'machine', 'garden', 'mask', 'storm', 'bird', 'map', 'dance', 'market', 'moon', 'horse', 'pattern', 'toy', 'boat', 'fire', 'monster', 'instrument', 'window'];

// A public domain picture from The Met's open collection. He sees it, the site never republishes it.
async function painting() {
  const api = 'https://collectionapi.metmuseum.org/public/collection';
  const { objectIDs } = await (await get(`${api}/v1.1/search?q=${pick(WORDS)}&hasImages=true&isPublicDomain=true`)).json();
  for (let i = 0; i < 5 && objectIDs?.length; i++) {
    const o = await (await get(`${api}/v1/objects/${pick(objectIDs)}`)).json();
    if (!o.isPublicDomain || !/^https:\/\/images\.metmuseum\.org\//.test(o.primaryImageSmall || '')) continue;
    const raw = Buffer.from(await (await get(encodeURI(decodeURI(o.primaryImageSmall)))).arrayBuffer());
    if (raw.length > 2e6 || raw[0] !== 0xff || raw[1] !== 0xd8) continue;
    return { image: raw.toString('base64'), text: `A picture: "${o.title}"${o.artistDisplayName ? ` by ${o.artistDisplayName}` : ''}${o.objectDate ? `, ${o.objectDate}` : ''}${o.medium ? `. ${o.medium}` : ''}. From the open collection of The Metropolitan Museum of Art (${o.objectURL}). Look at it for a while. Do not copy it. What in it could you steal as an idea: a colour, a rhythm, a way of leaving things out?` };
  }
  return null;
}

async function old({ pieces, glimpse }) {
  const pool = pieces.slice(0, -20).filter((x) => /\.html$/i.test(x.path) && fs.existsSync(p('studio', x.path)));
  if (!pool.length) return null;
  const x = pick(pool);
  const shot = await glimpse(x.path);
  return { image: shot?.data, text: `One of your own, from ${x.at.slice(0, 10)}: "${x.title}" (${x.path}, ${fs.statSync(p('studio', x.path)).size} bytes). You have forgotten making it. Is it any good? You could make it ten times deeper, turn it into something else, or delete it.` };
}

function tool({ tools }) {
  const pool = tools.items.filter((i) => ['shelf', 'platform', 'technique'].includes(i.kind) && !tools.count(i.id));
  if (!pool.length) return null;
  const i = pick(pool);
  const how = { shelf: 'It is on your shelf.', platform: 'It is built into the browser.', technique: 'You would write it yourself, then log_use it.' }[i.kind];
  return { text: `A tool you have never used: ${i.name}. ${i.line} ${how}${i.url ? ` ${i.url}` : ''} What is the most surprising small thing it could do?` };
}

async function line() {
  const j = await (await get('https://en.wikipedia.org/api/rest_v1/page/random/summary')).json();
  return { text: `${j.title}: ${j.extract} (${j.content_urls?.desktop?.page})\nIf it does nothing for you, let it go. It does not need a page.` };
}

const dare = () => ({ text: `A dare: ${pick(DARES)}` });

const DECK = [painting, tool, old, dare, line];
export async function spark(ctx) {
  // If the window is stuck (a museum is down, nothing to show), a dare always gets in.
  return (await Promise.resolve(DECK[ctx.turn % DECK.length](ctx)).catch(() => null)) || dare();
}
