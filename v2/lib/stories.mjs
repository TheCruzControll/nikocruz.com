// Key approved stories by the public project slug, never by the 3D model.
// The matching item opts in with story: true. The release tests check both sides.
export const stories = new Map();

const chapters = [
  ['decisions', 'Decisions'],
  ['tradeoffs', 'Implementation tradeoffs'],
  ['outcomes', 'Outcomes']
];
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function figure(media, lead = false) {
  const { src, alt, width, height, caption, poster, captions } = media;
  const attrs = `src="${escape(src)}" width="${escape(String(width))}" height="${escape(String(height))}"`;
  // A still poster and explicit playback are the default for every reader.
  const visual = media.type === 'clip'
    ? `<video controls playsinline preload="none" poster="${escape(poster)}" aria-label="${escape(alt)}" ${attrs}>
       <track kind="captions" srclang="en" label="English" src="${escape(captions)}" default>
       <a href="${escape(src)}">Download clip</a></video>`
    : `<img ${attrs} alt="${escape(alt)}" decoding="async"${lead ? '' : ' loading="lazy"'}>`;
  return `<figure>${visual}<figcaption>${escape(caption)}</figcaption></figure>`;
}

function chapter(heading, blocks) {
  const content = blocks.map(({ text, media }) =>
    `<p>${escape(text)}</p>${media ? figure(media) : ''}`).join('\n');
  return `<section><h2>${heading}</h2><div>${content}</div></section>`;
}

export function storyPage(slug, story) {
  const title = escape(story.title), result = escape(story.result);
  const back = `<a class="action" href="/#${slug}">Back to project</a>`;
  return `<!doctype html>
<html lang="en" class="tb"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Niko Cruz</title>
<meta name="description" content="${result}">
<link rel="canonical" href="/projects/${slug}/story">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/toe-beans.css">
<link rel="stylesheet" href="/shelf.css?v=toe-beans">
<style>
.story{max-width:68rem;margin:auto;padding:clamp(1.4rem,4.6vh,3.875rem) var(--edge) 4rem;overflow-wrap:anywhere}
.story nav{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;margin-bottom:clamp(2rem,6vw,5rem)}
.story nav a:first-child{display:flex;align-items:center;min-height:44px;text-decoration:none;font:1.4rem var(--tb-font-display);letter-spacing:-.047em}
.story .mark{margin-right:.32em}
.story article{padding:0;font-size:clamp(1.0625rem,1.75vw,1.25rem);line-height:1.55}
.story h1{font:400 clamp(2.375rem,6vw,5rem)/1.08 var(--tb-font-display);letter-spacing:-.052em;text-wrap:balance;margin:.22em 0}
.story p{max-width:60ch;text-wrap:pretty}
.story .action{min-height:44px}
.story .result{font-size:1.17em;max-width:48ch}
.story section{display:grid;gap:1rem;align-items:baseline;padding:2rem 0;border-top:1px solid #d6d9de}
.story section:first-of-type{border:0}
.story h2{font-size:clamp(1.5rem,3vw,2rem);margin:0}
.story figure{margin:0 0 2rem}
.story div>*+*{margin-top:1.2em}
.story div figure:last-child{margin-bottom:0}
.story figure img,.story video{display:block;width:100%;height:auto;max-height:74vh;object-fit:contain;border-radius:16px}
.story video:focus-visible{outline:2px solid var(--blue);outline-offset:5px}
.story figcaption{margin-top:.75em;color:var(--quiet);font-size:.875em;line-height:1.4}
@media(min-width:48rem){.story section{grid-template-columns:28% minmax(0,1fr);gap:5%}}
</style></head>
<body><main class="story">
<nav><a href="/"><img class="mark" src="/mark.svg" width="46" height="46" alt="">Niko Cruz</a>${back}</nav>
<article>
<p class="category">Case study</p>
<h1>${title}</h1>
<p class="result">${result}</p>
<section><h2>Design question</h2><p>${escape(story.question)}</p></section>
${figure(story.lead, true)}
${chapters.map(([key, heading]) => chapter(heading, story[key])).join('\n')}
</article>
${back}
</main></body></html>`;
}
