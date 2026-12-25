'use strict';

// The diagram illustrates the idea of targeted unlearning. The paths are schematic.
export function unlearningDemo(root) {
  const end = 12000;
  const checkStart = 7750;
  // Scale the original drawing even in webviews without container units.
  const fit = () => root.style.setProperty('--demo-unit', root.clientWidth / 100 + 'px');
  fit();
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(root);
  else window.addEventListener('resize', fit);
  let now = 0;
  const ns = 'http://www.w3.org/2000/svg';
  const box = root.querySelector('.memory-paths');
  function shape(parent, tag, attrs = {}) {
    const element = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
    parent.append(element);
    return element;
  }
  const svg = shape(box, 'svg', {
    viewBox: '0 0 190 144', 'aria-hidden': 'true',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none'
  });
  const clamp = n => Math.min(1, Math.max(0, n));
  const ease = n => clamp(n) ** 2 * (3 - 2 * clamp(n));
  const columns = [23, 59, 95, 131, 167];
  const nodeY = i => 22 + i * 10;
  const mesh = shape(svg, 'g', {stroke: '#b1c5dd', 'stroke-width': .8, opacity: .48});
  const panels = shape(svg, 'g');
  const orange = 'var(--u-rust)';
  const outlines = columns.map((x, i) => {
    const panel = shape(panels, 'g');
    const outline = shape(panel, 'rect', {x: x - 10.5, y: 14, width: 21, height: 116,
      rx: 5, fill: '#f5f8fc', stroke: '#b7cce4'});
    for (let j = 0; j < 11; j++) {
      const y = nodeY(j);
      if (i + 1 < columns.length) {
        for (const k of [j, (j * 4 + i * 3 + 4) % 11]) {
          shape(mesh, 'line', {x1: x, y1: y, x2: columns[i + 1], y2: nodeY(k)});
        }
      }
      shape(panel, 'rect', {x: x - 6, y: y - 2.5, width: 12, height: 5,
        rx: 1.6, fill: (i + j) % 3 ? '#d7e2ef' : '#c5d3e5'});
    }
    return outline;
  });

  // The tip, clip boundary, and scissors share one point on the address path.
  const clip = shape(shape(svg, 'defs'), 'clipPath', {id: 'address-path-clip'});
  const reveal = shape(clip, 'rect', {x: 0, y: 0, height: 144, width: 0});
  const active = shape(svg, 'g', {'clip-path': 'url(#address-path-clip)'});
  function pathFor(indices) {
    const points = [[2,72], ...columns.map((x,i) => [x, nodeY(indices[i])]), [188,72]];
    const d = points.slice(1).reduce((s, [x,y], i) => {
      const [prev, h] = points[i], m = (prev + x) / 2;
      return s + ' C' + m + ' ' + h + ' ' + m + ' ' + y + ' ' + x + ' ' + y;
    }, 'M2 72');
    return {points, d};
  }
  for (const indices of [[5,7,6,8,5], [4,2,5,3,6]]) {
    const {d} = pathFor(indices);
    shape(active, 'path', {d,stroke:orange,'stroke-width':1.6,'stroke-dasharray':'3 4',opacity:.58});
  }
  const {d, points} = pathFor([5, 3, 6, 4, 5]);
  shape(active, 'path', {d, stroke:'white', 'stroke-width':6});
  const wire = shape(active, 'path', {d,stroke:orange,'stroke-width':3.1});
  for (const [cx,cy] of points.slice(1,-1)) {
    shape(active, 'circle', {cx,cy,r:4.8,fill:orange,stroke:'white','stroke-width':1.8});
  }
  const length = wire.getTotalLength();
  const tip = shape(svg, 'path', {d:'M-6 -6L0 0L-6 6',stroke:orange,'stroke-width':3});

  // On a second query, the path ends inside the middle layer.
  const gray = '#737d8c';
  const check = shape(svg, 'g', {class:'check-path', opacity:0});
  const trace = shape(check, 'path', {
    d:'M2 72H23C41 72 41 52 59 52C77 52 80 76 95 90',
    stroke:gray, 'stroke-width':3.1, pathLength:1, 'stroke-dasharray':'1 1'
  });
  const checkLength = trace.getTotalLength();
  const checkNodes = points.slice(1,3).map(([cx,cy]) => shape(check, 'circle', {
    cx, cy, r:4.8, fill:gray, stroke:'white', 'stroke-width':1.8
  }));
  const checkTip = shape(check, 'path', {d:'M-7 -6L0 0L-7 6',stroke:gray,'stroke-width':3.3});

  function drawCheck(ms) {
    const fraction = ease((ms - checkStart) / 1350);
    check.setAttribute('opacity', clamp(fraction * 10));
    if (!fraction) return;
    const distance = fraction * checkLength;
    const point = trace.getPointAtLength(distance);
    const prev = trace.getPointAtLength(Math.max(0, distance - 1));
    const angle = Math.atan2(point.y - prev.y, point.x - prev.x) * 180 / Math.PI;
    trace.setAttribute('stroke-dashoffset', 1 - fraction);
    checkTip.setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ') rotate(' + angle + ')');
    checkNodes.forEach((dot, i) => dot.setAttribute('opacity', clamp((point.x - columns[i]) / 6)));
  }

  const scissors = shape(svg, 'g', {opacity:0});
  shape(scissors, 'circle', {r:20, fill:'white', 'fill-opacity':.94, stroke:'#efd8c6'});
  const blades = [-1,1].map(direction => {
    const half = shape(scissors, 'g');
    shape(half, 'path', {d:'M0 0L9 0',stroke:'#40566f','stroke-width':3.2});
    shape(half, 'path', {d:'M0 0H-16Q-15 -3 -10 -3H0Z',transform:'rotate(' + (-24 * direction) + ')',
      fill:direction < 0 ? '#7791a9' : '#a2b6ca',stroke:'#40566f','stroke-width':1.1});
    shape(half, 'circle', {cx:11.5,cy:0,r:4.35,fill:'white',stroke:'#dd453c','stroke-width':3.2});
    return {half,direction};
  });
  shape(scissors, 'circle', {r:2.1,fill:'white',stroke:'#314764','stroke-width':1.5});

  function renderGraph(ms) {
    drawCheck(ms);
    const progress = ease((ms - 1300) / 1900);
    const cut = ease((ms - 4950) / 2570);
    const position = progress * (1 - cut);
    const point = wire.getPointAtLength(position * length);
    const snip = ease((ms-4650)/360) * (1-ease((ms-7290)/390));
    reveal.setAttribute('width', position === 0 ? 0 : point.x + 1);
    tip.setAttribute('opacity', position > .01 ? 1 - snip : 0);
    tip.setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ')');
    outlines.forEach((panel, i) => {
      const highlighted = snip > 0 && Math.abs(columns[i] - point.x) < 16;
      panel.setAttribute('stroke', highlighted ? orange : '#b7cce4');
      panel.setAttribute('stroke-width', highlighted ? 1.8 : 1);
    });
    scissors.setAttribute('opacity', snip);
    if (snip > 0) {
      scissors.setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ')');
      const angle = 32 + 19 * Math.sin(Math.PI * 5 * cut) ** 2;
      for (const {half,direction} of blades) {
        half.setAttribute('transform','rotate(' + (direction * angle) + ')');
      }
    }
  }
  const stage = root.querySelector('.memory-stage');
  const phaseNames = stage.querySelectorAll('span');
  const answer = root.querySelector('.memory-answer');
  const home = root.querySelector('#home-answer');
  const chinese = document.documentElement.lang.startsWith('zh');
  const before = chinese ? ['她','住','在','雪松巷','17','号。'] : ['She','lives','at','17','Cedar','Lane.'];
  const after = chinese ? ['我','不','知道','她','的','住址。'] : ['I','don’t','know','her','home','address.'];
  const fullAddress = home.textContent;
  const result = root.querySelector('.memory-result');
  const words = before.map(() => document.createElement('span'));
  answer.replaceChildren(...words);
  let last = '';
  function draw() {
    renderGraph(now);
    const phase = now < 4460 ? 0 : now < checkStart ? 1 : 2;
    const step = now < 1120 ? -1 : now < 3070 ? 0 : phase === 2
      ? Math.min(5, Math.floor((now - checkStart) / 360)) : 1;
    const removed = phase === 1 ? Number(now >= 5320) + Number(now >= 6110) + Number(now >= 6850) : 0;
    const key = phase + '-' + step + '-' + removed;
    if (last === key) return;
    last = key;
    phaseNames.forEach((item, i) => item.classList.toggle('current', i === phase));
    words.forEach((word, i) => {
      word.textContent = (phase === 2 ? after : before)[i];
      const hidden = phase === 2 ? step < [2,4,1,3,2,5][i] : (step === 0 && i !== 2) || i >= 6 - removed;
      word.className = hidden ? 'masked' : phase < 2 && i >= 3 ? 'target-word' : '';
    });
    const waiting = step === 0 || removed > 0 || (phase === 2 && step < 5);
    // The check is conclusive only after the new answer has finished appearing.
    if (phase === 0) stage.dataset.privacy = 'leak';
    else if (phase === 1) stage.dataset.privacy = 'unlearning';
    else if (phase === 2 && !waiting) stage.dataset.privacy = 'safe';
    else delete stage.dataset.privacy;
    result.toggleAttribute('data-hidden', waiting || phase === 2);
    home.textContent = waiting ? '…' : phase === 2 ? (chinese ? '未知' : 'Unknown') : fullAddress;
  }
  draw();

  // Use the same control bar and visibility rules as the adjacent video.
  let raf = null, start = 0, lastTick = -1;
  const timeline = new EventTarget();
  function update(ms) {
    now = ms;
    draw();
    if (Math.floor(now / 100) !== lastTick) {
      lastTick = Math.floor(now / 100);
      timeline.dispatchEvent(new Event('timeupdate'));
    }
  }
  function frame(timestamp) {
    update(Math.max(0, timestamp - start) % end);
    raf = requestAnimationFrame(frame);
  }
  return {
    duration: end / 1000,
    get currentTime() { return now / 1000; },
    set currentTime(seconds) {
      start = performance.now() - seconds * 1000;
      update(seconds * 1000);
    },
    get paused() { return raf === null; },
    addEventListener: timeline.addEventListener.bind(timeline),
    async play() {
      if (raf !== null) return;
      start = performance.now() - now;
      raf = requestAnimationFrame(frame);
      timeline.dispatchEvent(new Event('play'));
    },
    pause() {
      if (raf === null) return;
      cancelAnimationFrame(raf);
      raf = null;
      timeline.dispatchEvent(new Event('pause'));
    }
  };
}
