/* Christmas lights overlay: strings of twinkling bulbs across the top and down both sides,
   plus a row of lights on every card. Purely decorative (never blocks taps).
   On from config.christmas.from to config.christmas.until (defaults: Dec 1 – Jan 6).
   Anyone can switch it off with the "Lights" button at the bottom of the page. */
(function () {
  'use strict';
  const cfg = (window.PICKEM_CONFIG || {}).christmas || {};
  if (cfg.enabled === false) return;
  const now = new Date();
  const y = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const from = new Date(cfg.from || y + '-12-01T00:00:00');
  const until = new Date(cfg.until || (y + 1) + '-01-07T00:00:00');
  if (!(now >= from && now < until)) return;

  const KEY = 'ape:lights';
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) {}

  const COLORS = ['#ff2d2d', '#1fd65f', '#ffd21f', '#2d8cff', '#ffffff', '#ff7a1f'];
  const NS = 'http://www.w3.org/2000/svg';
  const layer = document.createElement('div');
  layer.id = 'xmas';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);

  // One string of lights along a gently drooping wire. horizontal: across the top; else down a side.
  function string(len, horizontal, side) {
    const gap = 46, sag = 14, pad = 24;
    const n = Math.max(4, Math.round((len - pad * 2) / gap));
    const step = (len - pad * 2) / n;
    const thick = 46;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'xmas-string xs-' + (horizontal ? 'top' : side));
    svg.setAttribute('width', horizontal ? len : thick);
    svg.setAttribute('height', horizontal ? thick : len);
    let d = '';
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = pad + i * step;
      // the wire dips between hooks; bulbs hang at the low points
      if (i === 0) d += horizontal ? `M${t},6` : `M${side === 'left' ? 6 : thick - 6},${t}`;
      else {
        const mid = t - step / 2;
        d += horizontal ? ` Q${mid},${6 + sag * 2} ${t},6` : ` Q${side === 'left' ? 6 + sag * 2 : thick - 6 - sag * 2},${mid} ${side === 'left' ? 6 : thick - 6},${t}`;
        pts.push(mid);
      }
    }
    const wire = document.createElementNS(NS, 'path');
    wire.setAttribute('d', d);
    wire.setAttribute('class', 'xmas-wire');
    svg.appendChild(wire);
    pts.forEach((p, i) => {
      const g = document.createElementNS(NS, 'g');
      const c = COLORS[(i + (side === 'right' ? 3 : side === 'left' ? 1 : 0)) % COLORS.length];
      const x = horizontal ? p : side === 'left' ? 6 + sag : thick - 6 - sag;
      const yy = horizontal ? 6 + sag : p;
      const rot = horizontal ? 0 : side === 'left' ? -90 : 90;
      g.setAttribute('transform', `translate(${x},${yy}) rotate(${rot})`);
      g.setAttribute('class', 'xmas-bulb');
      g.style.setProperty('--c', c);
      g.style.animationDelay = (-Math.random() * 3).toFixed(2) + 's';
      g.style.animationDuration = (1.6 + Math.random() * 1.8).toFixed(2) + 's';
      g.innerHTML = '<rect x="-3.5" y="-1" width="7" height="7" rx="1.5" class="xmas-socket"/>'
        + '<path d="M0 4 C-7 7 -7 19 0 23 C7 19 7 7 0 4 Z" class="xmas-glass" fill="' + c + '"/>'
        + '<ellipse cx="-2" cy="11" rx="1.6" ry="3.5" fill="#fff" opacity=".55"/>';
      svg.appendChild(g);
    });
    return svg;
  }

  function build() {
    layer.innerHTML = '';
    if (!on) return;
    const w = document.documentElement.clientWidth, h = window.innerHeight;
    layer.appendChild(string(w, true));
    if (w >= 700) { // side strings only where there's room beside the content
      layer.appendChild(string(h, false, 'left'));
      layer.appendChild(string(h, false, 'right'));
    }
  }
  let t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(build, 150); });

  function apply() {
    document.body.classList.toggle('xmas-on', on);
    build();
    const b = document.getElementById('xmasToggle');
    if (b) b.textContent = on ? '🎄 Lights: on' : '🎄 Lights: off';
  }
  // the on/off switch, next to the Commissioner link
  const foot = document.querySelector('.foot');
  if (foot) {
    const b = document.createElement('button');
    b.id = 'xmasToggle'; b.className = 'linkbtn xmas-toggle'; b.type = 'button';
    b.addEventListener('click', () => {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
      apply();
    });
    foot.appendChild(document.createTextNode(' · '));
    foot.appendChild(b);
  }
  apply();
})();
