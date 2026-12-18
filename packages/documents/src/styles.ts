export const documentStyles = `
* { box-sizing: border-box }
html { color: var(--ink); background: var(--canvas); font-family: var(--font); line-height: 1.5 }
body { margin: 0 }
button, select { font: inherit }
button, select, nav a { border: 1px solid var(--border); border-radius: var(--radius); background: var(--paper); color: var(--ink); padding: .35rem .7rem; cursor: pointer; text-decoration: none }
button:focus-visible, a:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px }
button:disabled { opacity: .5; cursor: default }
a { color: inherit }
[hidden] { display: none !important }
h1, h2, h3, p, figure { margin: 0 }
p + p { margin-top: .65em }
h1, h2, h3 { line-height: 1.15; text-wrap: balance }
h1 { font-size: clamp(1.7rem, 3.75vw, 3.2rem); letter-spacing: -.035em }
h2 { font-size: clamp(1.25rem, 2.4vw, 2.1rem); letter-spacing: -.022em }
h3 { font-size: 1.05rem }
.shell { width: min(100%, 88rem); margin: auto; padding: 1rem clamp(.75rem, 3vw, 2.5rem) 2rem }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem; margin-bottom: 1rem }
.toolbar output { margin-right: auto; padding-inline: .35rem; font-variant-numeric: tabular-nums }
.navigator { display: flex; gap: .45rem; overflow-x: auto; margin-bottom: 1rem; padding: .25rem }
.navigator a { flex: 0 0 auto; max-width: 16rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis }
.navigator a[aria-current] { outline: 2px solid var(--accent); outline-offset: -2px }
main { min-width: 0; zoom: var(--zoom, 1); display: grid; align-content: start; gap: var(--gap) }
.sheet { width: 100%; min-width: 0; min-height: 15rem; overflow-wrap: anywhere; border: 1px solid var(--border); border-radius: var(--radius); padding: clamp(1rem, 4vw, 3.25rem); background: var(--paper); color: var(--ink); display: flex; flex-direction: column; gap: var(--gap) }
.presentation main { container-type: inline-size }
.presentation .sheet { aspect-ratio: 16 / 9; height: 56.25cqi; min-height: 0; overflow: auto }
.presentation .sheet > * { flex-shrink: 0 }
.cover { background: var(--cover); border-top: .35rem solid var(--accent); justify-content: safe center }
.sheet > header, .sheet > footer { display: flex; align-items: center; justify-content: space-between; gap: .75rem; font-size: .82em }
.sheet > footer { border-top: 1px solid var(--border); padding-top: .65rem; margin-top: auto }
.brand { width: auto; max-width: min(35%, 9rem); max-height: 3rem; object-fit: contain }
.section, .block { min-width: 0 }
.section > h3 { margin-bottom: .65rem }
.grid { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: var(--gap) }
.block { grid-column: span var(--span); align-content: start }
.block[data-size="sm"] { font-size: .86em }
.block[data-size="lg"] { font-size: 1.16em }
.block[data-weight="medium"] { font-weight: 500 }
.block[data-weight="bold"] { font-weight: 700 }
.boxed, .data, .insight { padding: clamp(.65rem, 1.7vw, 1.25rem); border: 1px solid var(--border); background: var(--panel); border-radius: var(--radius) }
.insight { border-inline-start: .25rem solid var(--accent) }
.data h3, .insight h3 { margin-bottom: .55rem }
.value { display: block; font-size: clamp(1.45rem, 4vw, 2.65rem); line-height: 1.1; font-variant-numeric: tabular-nums; letter-spacing: -.035em; margin: .25em 0 }
.meta { display: block; font-size: .79em; margin-top: .6rem }
.chart { display: block; width: 100%; max-height: 18rem; overflow: visible }
.chart text { fill: currentColor; font: 10px var(--font) }
.legend { display: flex; flex-wrap: wrap; gap: .25rem .8rem; font-size: .82em }
.legend span { display: inline-flex; gap: .35em; align-items: center }
.swatch { width: .65em; height: .65em; background: var(--series); display: inline-block; border-radius: 50% }
.table { overflow-x: auto }
table { width: 100%; border-collapse: collapse; text-align: start; font-variant-numeric: tabular-nums }
th, td { padding: .4rem .55rem; border-bottom: 1px solid var(--border); text-align: start; vertical-align: top }
thead th { background: var(--paper) }
.miniature { display: block; position: relative; overflow: hidden; aspect-ratio: 16 / 9; margin-bottom: .28rem; border: 1px solid var(--border); border-radius: .25rem; pointer-events: none }
.miniature .sheet { width: 52rem; height: 29.25rem; min-height: 0; transform: scale(.21); transform-origin: top left; border: 0 }
.miniature .sheet > :is(header, footer) { display: none }
@media screen and (min-width: 960px) {
  .presentation .shell { display: grid; grid-template-columns: 12.5rem minmax(0, 1fr); column-gap: var(--gap); align-items: start }
  .presentation .toolbar { grid-column: 1 / -1 }
  .presentation .navigator { flex-direction: column; max-height: 78dvh; overflow-y: auto }
  .presentation .navigator a { max-width: none }
  .presentation main { grid-column: 2; grid-row: 2 }
  .presentation main:only-of-type { grid-column: 1 / -1 }
  .presentation .navigator + main { grid-column: 2 }
}
@media screen and (max-width: 959px) {
  .miniature { display: none }
}
tbody tr:nth-child(even) { background: var(--paper) }
.document-image { display: block; max-width: 100%; max-height: 25rem; object-fit: contain; margin: auto }
.labelled-icon { display: flex; gap: .5rem; align-items: center }
.labelled-icon b { font-size: 1.4em }
progress { display: block; width: 100%; accent-color: var(--accent) }
hr { border: 0; border-top: 1px solid var(--border) }
.markdown :is(h1,h2,h3,h4,pre,blockquote) { margin: .5em 0 }
.markdown pre { overflow-x: auto; padding: .65rem; background: var(--panel) }
.markdown code { font-family: ui-monospace, monospace }
.spacer-sm { height: .5rem }
.spacer-md { height: 1rem }
.spacer-lg { height: 2rem }
.thumb .shell { padding: .25rem }
.thumb .sheet { min-height: 12rem; padding: .7rem; gap: .5rem }
.thumb h1, .thumb h2 { font-size: 1.15rem }
.thumb .grid { gap: .4rem }
.thumb .value { font-size: 1.15rem }
@media screen and (max-width: 640px) {
  .shell .grid { grid-template-columns: minmax(0, 1fr) }
  .shell .block { grid-column: 1 }
  .navigator { padding-inline: .15rem }
}
.print-deck { position: absolute; inset: 0 auto auto 0; visibility: hidden; pointer-events: none }
.print-page { width: 320mm; height: 179.8mm; page: slide; break-inside: avoid; overflow: hidden; background: var(--paper) }
.print-page + .print-page { break-before: page }
.print-deck .print-page .sheet {
  border: 0;
  border-radius: 0;
  padding: 10mm;
  width: 320mm;
  height: auto;
  min-height: 100%;
  aspect-ratio: auto;
  overflow: visible;
  margin-inline: auto;
  transform-origin: top center;
}
.print-deck h1 { font-size: 2.8rem }
.print-deck h2 { font-size: 2rem }
.print-deck .value { font-size: 2.2rem }
.print-deck :is(.boxed, .data, .insight) { padding: 1.2rem }
@page { margin: 10mm; size: A4 }
@page slide { margin: 0; size: 320mm 180mm }
@media print {
  html, body { background: var(--paper); print-color-adjust: exact; -webkit-print-color-adjust: exact }
  .shell { width: 100%; padding: 0 }
  .toolbar, .navigator, .screen { display: none !important }
  main { display: block; zoom: 1 }
  .sheet { border: 0; border-radius: 0 }
  .sheet + .sheet { break-before: page }
  .presentation .sheet[hidden] { display: flex !important }
  .presentation .sheet { page: slide; width: 100%; height: auto; min-height: 180mm; overflow: visible }
  .block, tr { break-inside: avoid }
  .presentation .shell:has(~ .print-deck) { display: none }
  .print-deck { position: static; visibility: visible }
  .print-page .sheet { page: auto }
}
`

export const documentScript = `
(() => {
  const toolbar = document.querySelector('.toolbar');
  toolbar.hidden = false;
  toolbar.querySelector('[data-print]').addEventListener('click', () => window.print());
  const main = document.querySelector('main');
  const zoom = toolbar.querySelector('[data-zoom]');
  zoom.addEventListener('change', () => main.style.setProperty('--zoom', zoom.value));
  const pages = Array.from(main.querySelectorAll('.sheet'));
  const links = Array.from(document.querySelectorAll('.navigator a'));
  if (!document.body.classList.contains('presentation')) {
    links.forEach((link, index) => {
      link.addEventListener('click', event => {
        event.preventDefault();
        pages[index].scrollIntoView({ block: 'start' });
        pages[index].focus({ preventScroll: true });
      });
    });
    return;
  }
  const slides = pages;
  let printDeck;
  window.addEventListener('beforeprint', () => {
    printDeck?.remove();
    printDeck = document.createElement('div');
    printDeck.className = 'print-deck';
    const printPages = slides.map(slide => {
      const page = document.createElement('div');
      page.className = 'print-page';
      const copy = slide.cloneNode(true);
      copy.removeAttribute('id');
      copy.removeAttribute('hidden');
      page.append(copy);
      printDeck.append(page);
      return {page, copy};
    });
    document.body.append(printDeck);
    // Measure a full-width slide before scaling so print keeps its screen layout.
    const scales = printPages.map(({page, copy}) =>
      Math.min(1, page.getBoundingClientRect().height / copy.getBoundingClientRect().height)
    );
    printPages.forEach(({copy}, index) => {
      copy.style.transform = 'scale(' + scales[index] + ')';
    });
  });
  window.addEventListener('afterprint', () => printDeck?.remove());
  const previous = toolbar.querySelector('[data-previous]');
  const next = toolbar.querySelector('[data-next]');
  const fullscreen = toolbar.querySelector('[data-fullscreen]');
  const output = toolbar.querySelector('output');
  const numbers = new Intl.NumberFormat(document.documentElement.lang);
  let current = 0;
  function show(index) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    slides.forEach((slide, i) => { slide.hidden = i !== current; });
    links.forEach((link, i) => {
      if (i === current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    output.value = numbers.format(current + 1) + ' / ' + numbers.format(slides.length);
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
  }
  links.forEach((link, i) => {
    const miniature = document.createElement('span');
    miniature.className = 'miniature';
    miniature.setAttribute('aria-hidden', 'true');
    const copy = slides[i].cloneNode(true);
    copy.removeAttribute('id');
    copy.removeAttribute('hidden');
    miniature.append(copy);
    link.prepend(miniature);
    link.addEventListener('click', event => { event.preventDefault(); show(i); });
  });
  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.addEventListener('click', () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => {});
  });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target instanceof HTMLSelectElement) return;
    const rtl = document.documentElement.dir === 'rtl';
    if (event.key === 'ArrowRight') show(current + (rtl ? -1 : 1));
    else if (event.key === 'ArrowLeft') show(current + (rtl ? 1 : -1));
    else if (event.key === 'Home') show(0);
    else if (event.key === 'End') show(slides.length - 1);
    else return;
    event.preventDefault();
  });
  show(0);
})();
`
