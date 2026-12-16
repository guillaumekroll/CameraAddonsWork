// Mode Noël : guirlandes lumineuses, neige, cadeaux, Père Noël + traîneau, bonhomme de neige, étoile filante.
// Canvas + requestAnimationFrame ; aucune boucle active quand tout est désactivé.
// Écoute les messages WebSocket relayés par overlay.html (événement 'overlay:msg').
// Emojis : Noto Emoji (Google), licence CC BY 4.0.
(() => {
  const W = 1920, H = 1080;
  const params = new URLSearchParams(location.search);
  const only = params.get('only');
  if (only && only !== 'fx' && only !== 'xmas') return;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

  // ---------- Calques ----------
  const css = document.createElement('style');
  css.textContent = `
    .xm-back, .xm-front { position: absolute; inset: 0; width: ${W}px; height: ${H}px; pointer-events: none; }
    .xm-front { z-index: 50; }
    .xm-santa { position: absolute; left: 0; top: 0; z-index: 51; pointer-events: none; will-change: transform; }
    .xm-santa svg { display: block; width: 100%; height: 100%; filter: drop-shadow(0 12px 14px rgba(0,0,0,.4)); }
    .xm-flip { width: 100%; height: 100%; }
    .xm-bubble { position: absolute; top: -12%; transform: translateX(-50%); background: #fff; color: #c81d25; font: 800 italic 1em/1 'Trebuchet MS', 'Inter', sans-serif;
      padding: .45em .8em; border-radius: 1.2em; white-space: nowrap; box-shadow: 0 6px 18px rgba(0,0,0,.35); opacity: 0; animation: xmHo 2.4s ease-in-out forwards; }
    .xm-bubble::after { content: ''; position: absolute; left: 50%; bottom: -.45em; width: .8em; height: .8em; background: #fff; transform: translateX(-50%) rotate(45deg); }
    @keyframes xmHo { 0% { opacity: 0; transform: translateX(-50%) scale(.4); } 15% { opacity: 1; transform: translateX(-50%) scale(1.1); } 25%,80% { opacity: 1; transform: translateX(-50%) scale(1); } 100% { opacity: 0; transform: translateX(-50%) scale(.9); } }
    .xm-deer { transform-origin: 60px 55px; animation: xmBob var(--gal, .5s) ease-in-out infinite alternate; }
    .xm-lf { animation: xmLeg var(--gal, .5s) ease-in-out infinite alternate; }
    .xm-lb { animation: xmLeg var(--gal, .5s) ease-in-out infinite alternate-reverse; }
    .xm-nose { animation: xmNose 1s ease-in-out infinite alternate; }
    @keyframes xmBob { from { transform: translateY(0) rotate(-2deg); } to { transform: translateY(-8px) rotate(2deg); } }
    @keyframes xmLeg { from { transform: rotate(-30deg); } to { transform: rotate(30deg); } }
    @keyframes xmNose { from { opacity: .45; } to { opacity: 1; } }
    .xm-snowman { position: absolute; left: 0; top: 0; z-index: 49; pointer-events: none; will-change: transform; }
    .xm-snowman img { display: block; width: 100%; height: 100%; filter: drop-shadow(0 8px 10px rgba(0,0,0,.4)); transform-origin: 50% 100%; animation: xmWaddle .5s ease-in-out infinite alternate; }
    @keyframes xmWaddle { from { transform: rotate(-7deg) translateY(0); } to { transform: rotate(7deg) translateY(-10px); } }
  `;
  document.head.appendChild(css);

  const mk = (cls) => { const c = document.createElement('canvas'); c.className = cls; c.width = W; c.height = H; return c; };
  const back = mk('xm-back'), front = mk('xm-front');
  const bctx = back.getContext('2d'), fctx = front.getContext('2d');
  // Guirlandes au-dessus du voile, sous le contour et le panneau (comme Matrix) ; neige, cadeaux et passages devant
  const edge = document.getElementById('edge');
  edge ? edge.before(back) : document.body.prepend(back);
  document.body.appendChild(front);

  // ---------- Config ----------
  let cfg = {
    xmas: false, xmasLights: true, xmasLightsCount: 5, xmasLightsSize: 1, xmasLightsSpeed: 1, xmasLightsPattern: 'mix',
    xmasLightsPalette: 'classic', xmasLightsGlow: 0.7,
    xmasSnow: true, xmasSnowCount: 150, xmasSnowSpeed: 1, xmasSnowSize: 1, xmasSnowWind: 0.3, xmasSnowPile: false,
    xmasGifts: true, xmasGiftsRate: 4, xmasGiftsSpeed: 1, xmasGiftsSize: 90, xmasGiftsSpin: true,
    xmasSanta: true, xmasSantaMinSec: 40, xmasSantaMaxSec: 120, xmasSantaSize: 1, xmasSantaSpeed: 1, xmasSantaHeight: 25,
    xmasSantaDir: 'random', xmasSantaTrail: true, xmasSantaHo: true, xmasSnowman: false, xmasStar: true,
  };
  let burstUntil = 0;
  let E = {}; // config effective (rafale comprise)
  const now = () => performance.now();

  function computeE() {
    const b = now() < burstUntil, on = !!cfg.xmas;
    E = {
      burst: b,
      lights: b || (on && cfg.xmasLights),
      lightsCount: b ? 10 : cfg.xmasLightsCount,
      lightsSpeed: cfg.xmasLightsSpeed * (b ? 1.8 : 1),
      snow: b || (on && cfg.xmasSnow),
      snowCount: b ? Math.min(600, Math.max(300, cfg.xmasSnowCount * 2.5)) : cfg.xmasSnowCount,
      snowSpeed: cfg.xmasSnowSpeed * (b ? 1.4 : 1),
      gifts: b || (on && cfg.xmasGifts),
      giftsRate: cfg.xmasGiftsRate * (b ? 4 : 1),
    };
  }

  // ---------- Couleurs ----------
  const CLASSIC = ['#ff2d2d', '#2fe05a', '#3a86ff', '#ffd426', '#ff7a1a', '#c04bff'];
  const GOLD = ['#ffd36b', '#ffb52e', '#fff0b0', '#ffc94d'];
  const stageEl = () => document.querySelector('.stage') || document.documentElement;
  function modeColors() {
    const cs = getComputedStyle(stageEl());
    const a = cs.getPropertyValue('--accent').trim() || '#38e1ff';
    const a2 = cs.getPropertyValue('--accent-2').trim() || '#5b5cff';
    return [a, a2, '#ffffff'];
  }
  const palette = () => (cfg.xmasLightsPalette === 'gold' ? GOLD : cfg.xmasLightsPalette === 'mode' ? modeColors() : CLASSIC);

  // Convertit n'importe quelle couleur CSS en [r,g,b] via un pixel de canvas
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  function rgb(c) {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#ffffff';
    probe.fillStyle = c;
    probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]];
  }

  // ---------- Guirlandes ----------
  let strands = [], bulbs = [], wireCanvas = null, sprites = [], bulbR = 7, lightsSig = '', spriteSig = '', brightness = null;

  // Arc pendant entre a et b, creusé dans le sens (sx,sy)
  function swag(pts, ax, ay, bx, by, sx, sy, sag) {
    const n = 22;
    for (let i = pts.length ? 1 : 0; i <= n; i++) {
      const u = i / n, k = sag * 4 * u * (1 - u);
      pts.push([lerp(ax, bx, u) + sx * k, lerp(ay, by, u) + sy * k]);
    }
  }

  function buildStrands(count, size) {
    strands = [];
    const add = (pts, sx, sy) => strands.push({ id: strands.length, pts, sx, sy });
    const levels = count >= 8 ? 3 : count >= 4 ? 2 : 1;
    // Pourtour : 4 côtés, par rangées concentriques
    for (let L = 0; L < levels; L++) {
      const ins = 14 + L * 38, sag = 16;
      let p = [];
      for (let x = -20; x < W + 20; x += 240) swag(p, x, ins, x + 240, ins, 0, 1, sag);
      add(p, 0, 1);
      p = [];
      for (let x = -20 + (L % 2) * 120; x < W + 20; x += 240) swag(p, x, H - ins, x + 240, H - ins, 0, -1, sag);
      add(p, 0, -1);
      p = [];
      for (let y = -20; y < H + 20; y += 200) swag(p, ins, y, ins, y + 200, 1, 0, sag);
      add(p, 1, 0);
      p = [];
      for (let y = -20 + (L % 2) * 100; y < H + 20; y += 200) swag(p, W - ins, y, W - ins, y + 200, -1, 0, sag);
      add(p, -1, 0);
    }
    // Festons en travers de l'écran
    const top = 120, bottom = H - 130;
    const step = count > 1 ? (bottom - top) / (count - 1) : 0;
    const sag = count > 1 ? Math.min(80, step * 0.55) : 70;
    for (let k = 0; k < count; k++) {
      const y = top + k * step;
      const seg = 480;
      const p = [];
      for (let x = -seg + (k % 2) * (seg / 2); x < W + seg; x += seg) swag(p, x, y, x + seg, y, 0, 1, sag);
      add(p, 0, 1);
    }
    // Ampoules le long de chaque fil
    bulbR = 7 * size;
    const spacing = 24 + bulbR * 2.2;
    bulbs = [];
    for (const s of strands) {
      const pts = s.pts;
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      let next = spacing * 0.5, seg = 1, g = 0;
      while (next < cum[cum.length - 1]) {
        while (seg < cum.length - 1 && cum[seg] < next) seg++;
        const u = (next - cum[seg - 1]) / (cum[seg] - cum[seg - 1] || 1);
        const x = lerp(pts[seg - 1][0], pts[seg][0], u), y = lerp(pts[seg - 1][1], pts[seg][1], u);
        let tx = pts[seg][0] - pts[seg - 1][0], ty = pts[seg][1] - pts[seg - 1][1];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl; ty /= tl;
        let nx = -ty, ny = tx; // normale ; on garde celle qui pend du côté du creux
        if (nx * s.sx + ny * s.sy < 0) { nx = -nx; ny = -ny; }
        if (x > -30 && x < W + 30 && y > -30 && y < H + 30) {
          bulbs.push({ x, y, ang: Math.atan2(-nx, ny), s: s.id, g, id: bulbs.length, ph: Math.random(), ci: g + s.id * 2 });
          g++;
        }
        next += spacing;
      }
    }
    brightness = new Float32Array(bulbs.length);
    // Fil (pré-rendu une fois)
    wireCanvas = document.createElement('canvas');
    wireCanvas.width = W; wireCanvas.height = H;
    const w = wireCanvas.getContext('2d');
    w.lineCap = w.lineJoin = 'round';
    for (const [col, lw] of [['#10321c', 3.5], ['#2a6b3a', 1.4]]) {
      w.strokeStyle = col; w.lineWidth = lw;
      for (const s of strands) {
        w.beginPath();
        s.pts.forEach(([x, y], i) => (i ? w.lineTo(x, y) : w.moveTo(x, y)));
        w.stroke();
      }
    }
  }

  function buildSprites(pal, size, glow) {
    sprites = pal.map((c) => {
      const [r, g, b] = rgb(c);
      const R = Math.ceil(bulbR * (1.6 + glow * 2.8));
      const S = R * 2;
      const mkS = () => { const cv = document.createElement('canvas'); cv.width = cv.height = S; return cv; };
      const drop = bulbR * 1.7; // distance du fil au centre de l'ampoule
      const draw = (ctx, lit) => {
        ctx.translate(S / 2, S / 2);
        if (lit && glow > 0) {
          const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
          gr.addColorStop(0, `rgba(${r},${g},${b},${0.55 * glow + 0.2})`);
          gr.addColorStop(0.35, `rgba(${r},${g},${b},${0.22 * glow})`);
          gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
          ctx.fillStyle = gr;
          ctx.fillRect(-R, -R, S, S);
        }
        if (!lit) { // culot + support, toujours visibles
          ctx.fillStyle = '#16301d';
          ctx.fillRect(-bulbR * 0.38, -bulbR * 1.35, bulbR * 0.76, bulbR * 0.7);
        }
        ctx.beginPath();
        ctx.ellipse(0, 0, bulbR * 0.72, bulbR * 1.0, 0, 0, Math.PI * 2);
        if (lit) {
          const cg = ctx.createRadialGradient(-bulbR * 0.2, -bulbR * 0.3, 0, 0, 0, bulbR);
          cg.addColorStop(0, '#ffffff');
          cg.addColorStop(0.35, `rgb(${Math.min(255, r + 70)},${Math.min(255, g + 70)},${Math.min(255, b + 70)})`);
          cg.addColorStop(1, `rgb(${r},${g},${b})`);
          ctx.fillStyle = cg;
        } else ctx.fillStyle = `rgb(${r * 0.28 | 0},${g * 0.28 | 0},${b * 0.28 | 0})`;
        ctx.fill();
      };
      const off = mkS(), lit = mkS();
      draw(off.getContext('2d'), false);
      draw(lit.getContext('2d'), true);
      return { off, lit, S, drop };
    });
  }

  // Motifs : renvoient une luminosité 0..1
  const PATS = {
    chase: (b, t, sp) => { const u = (((b.g - t * sp * 7) % 8) + 8) % 8; return u < 3 ? 1 - u / 6 : 0.1; },
    random: (b, t, sp) => (hash(Math.floor(t * sp * 2.5 + b.ph * 7), b.id) > 0.55 ? 1 : 0.1),
    twinkle: (b, t, sp) => { const s = 0.5 + 0.5 * Math.sin(t * sp * 3 + b.ph * 6.283); return 0.15 + 0.85 * s * s; },
    alternate: (b, t, sp) => (((b.g & 1) ^ (Math.floor(t * sp * 1.6) & 1)) ? 1 : 0.12),
    wave: (b, t, sp) => { const s = 0.5 + 0.5 * Math.sin(t * sp * 3.5 - b.x * 0.012 - b.y * 0.006); return 0.1 + 0.9 * s * s; },
    fixed: (b, t) => 0.88 + 0.12 * Math.sin(t * 2 + b.ph * 6),
  };
  const MIX = ['chase', 'twinkle', 'alternate', 'wave', 'random'];
  function bright(b, t, sp, pattern) {
    if (pattern !== 'mix') return PATS[pattern](b, t, sp);
    const x = t / 7 + b.s * 0.61, i = Math.floor(x), f = x - i;
    const a = PATS[MIX[i % 5]](b, t, sp);
    if (f < 0.85) return a;
    return lerp(a, PATS[MIX[(i + 1) % 5]](b, t, sp), (f - 0.85) / 0.15);
  }

  let modeSig = '';
  function ensureLights() {
    const sig = `${E.lightsCount}|${cfg.xmasLightsSize}`;
    if (sig !== lightsSig) { lightsSig = sig; spriteSig = ''; buildStrands(E.lightsCount, cfg.xmasLightsSize); }
    const pal = palette();
    const ssig = `${cfg.xmasLightsPalette}|${cfg.xmasLightsSize}|${cfg.xmasLightsGlow}|${pal.join()}|${lightsSig}`;
    if (ssig !== spriteSig) { spriteSig = ssig; buildSprites(pal, cfg.xmasLightsSize, cfg.xmasLightsGlow); }
  }

  let lightsFade = 0;
  function drawBack(t, dt) {
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, W, H);
    drawPile(bctx);
    if (lightsFade <= 0.01) return;
    ensureLights();
    bctx.globalAlpha = lightsFade;
    bctx.drawImage(wireCanvas, 0, 0);
    const n = bulbs.length, sp = E.lightsSpeed, pat = cfg.xmasLightsPattern, sl = sprites.length;
    for (let i = 0; i < n; i++) brightness[i] = bright(bulbs[i], t, sp, pat);
    bctx.globalCompositeOperation = 'source-over';
    for (let pass = 0; pass < 2; pass++) {
      bctx.globalCompositeOperation = pass ? 'lighter' : 'source-over';
      for (let i = 0; i < n; i++) {
        const b = bulbs[i], sprite = sprites[b.ci % sl];
        const a = pass ? brightness[i] * lightsFade : lightsFade;
        if (a < 0.02) continue;
        const ang = b.ang + Math.sin(t * 1.7 + b.ph * 6.283) * 0.06, c = Math.cos(ang), s = Math.sin(ang);
        bctx.setTransform(c, s, -s, c, b.x, b.y);
        bctx.globalAlpha = a;
        bctx.drawImage(pass ? sprite.lit : sprite.off, -sprite.S / 2, sprite.drop - sprite.S / 2);
      }
    }
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalAlpha = 1;
    bctx.globalCompositeOperation = 'source-over';
  }

  // ---------- Neige ----------
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  {
    const c = dot.getContext('2d'), g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  }
  const flakes = [];
  const COLS = 120, COLW = W / COLS;
  const pile = new Float32Array(COLS);
  let pileMax = 0, snowFade = 0;
  const newFlake = (top) => {
    const r = (1.5 + Math.pow(Math.random(), 2) * 4.5) * cfg.xmasSnowSize;
    return { x: rand(-100, W + 100), y: top ? rand(-60, -4) : rand(0, H), r, vy: 40 + r * 16 + rand(0, 20), ph: rand(0, 6.28), a: rand(0.55, 1) };
  };
  function updateSnow(t, dt) {
    const target = E.snow ? Math.round(E.snowCount) : 0;
    while (flakes.length < target) flakes.push(newFlake(false));
    if (flakes.length > target) flakes.length = Math.max(target, flakes.length - Math.ceil(flakes.length * 0.05));
    const sp = E.snowSpeed, wind = cfg.xmasSnowWind * 55, piling = E.snow && cfg.xmasSnowPile;
    for (const f of flakes) {
      f.y += f.vy * sp * dt;
      f.x += (wind + Math.sin(t * 0.8 + f.ph) * 14) * dt * (0.6 + f.r * 0.1);
      if (f.x < -120) f.x = W + 100; else if (f.x > W + 120) f.x = -100;
      if (piling) {
        const col = clamp(Math.floor(f.x / COLW), 0, COLS - 1);
        if (f.y > H - pile[col] - 2 && pile[col] < 38) {
          const add = f.r * 0.05;
          pile[col] += add; // le tas déborde un peu sur les voisines
          if (col > 0) pile[col - 1] += add * 0.5;
          if (col < COLS - 1) pile[col + 1] += add * 0.5;
          Object.assign(f, newFlake(true));
          continue;
        }
      }
      if (f.y > H + 10) Object.assign(f, newFlake(true));
    }
    // Le tas se lisse en continu et fond quand l'option est coupée
    pileMax = 0;
    for (let i = 0; i < COLS; i++) {
      if (!piling) pile[i] *= 1 - dt * 0.4;
      if (pile[i] < 0.2 && !piling) pile[i] = 0;
      if (pile[i] > pileMax) pileMax = pile[i];
    }
    if (piling && (Math.round(t * 10) % 5 === 0)) {
      for (let i = 1; i < COLS - 1; i++) pile[i] = pile[i] * 0.96 + (pile[i - 1] + pile[i + 1]) * 0.02;
    }
  }
  function drawPile(ctx) {
    if (pileMax < 0.3) return;
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let i = 0; i < COLS; i++) ctx.lineTo(i * COLW + COLW / 2, H - pile[i]);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }
  function drawSnow(ctx) {
    if (snowFade <= 0.01) return;
    for (const f of flakes) {
      ctx.globalAlpha = f.a * snowFade;
      ctx.drawImage(dot, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Images (cadeaux, bonhomme de neige, étoile) ----------
  const imgs = {};
  const img = (name) => {
    if (!imgs[name]) { imgs[name] = new Image(); imgs[name].src = `/assets/xmas/${name}.webp`; }
    return imgs[name];
  };
  const giftVariants = [];
  function giftSprite(i) {
    const im = img('1f381');
    if (!im.complete || !im.naturalWidth) return null;
    if (!giftVariants.length) {
      for (const hue of [0, 70, 140, 210, 280]) {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const x = c.getContext('2d');
        x.filter = `hue-rotate(${hue}deg)`;
        x.drawImage(im, 0, 0, 128, 128);
        giftVariants.push(c);
      }
    }
    return giftVariants[i % giftVariants.length];
  }

  // ---------- Cadeaux ----------
  const gifts = [];
  function updateGifts(t, dt) {
    if (E.gifts) {
      img('1f381');
      if (Math.random() < (E.giftsRate / 10) * dt && gifts.length < 80) {
        const size = cfg.xmasGiftsSize * rand(0.7, 1.15);
        gifts.push({
          x: rand(40, W - 40), y: -size, size, vy: rand(150, 250) * cfg.xmasGiftsSpeed * (E.burst ? 1.3 : 1),
          rot: rand(0, 6.28), vr: cfg.xmasGiftsSpin ? rand(-1.6, 1.6) : 0, amp: rand(8, 36), ph: rand(0, 6.28),
          v: Math.floor(Math.random() * 5),
        });
      }
    }
    for (let i = gifts.length - 1; i >= 0; i--) {
      const g = gifts[i];
      g.y += g.vy * dt;
      g.rot += g.vr * dt;
      g.sx = Math.sin(t * 1.2 + g.ph) * g.amp;
      if (g.y > H + g.size) gifts.splice(i, 1);
    }
  }
  function drawGifts(ctx) {
    for (const g of gifts) {
      const s = giftSprite(g.v);
      if (!s) continue;
      const c = Math.cos(g.rot), sn = Math.sin(g.rot);
      ctx.setTransform(c, sn, -sn, c, g.x + g.sx, g.y);
      ctx.drawImage(s, -g.size / 2, -g.size / 2, g.size, g.size);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- Étincelles (traînée du traîneau, étoile filante) ----------
  const sparks = [];
  function spark(x, y, vx, vy, life, r, gold) {
    if (sparks.length > 450) return;
    sparks.push({ x, y, vx, vy, life, max: life, r, c: gold ? (Math.random() < 0.5 ? '255,214,102' : '255,244,200') : '255,255,255' });
  }
  function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 40 * dt;
    }
  }
  function drawSparks(ctx) {
    if (!sparks.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const s of sparks) {
      const k = s.life / s.max;
      ctx.globalAlpha = k;
      ctx.fillStyle = `rgb(${s.c})`;
      const r = s.r * (0.4 + k);
      // petite croix scintillante
      ctx.fillRect(s.x - r, s.y - r * 0.25, r * 2, r * 0.5);
      ctx.fillRect(s.x - r * 0.25, s.y - r, r * 0.5, r * 2);
      ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.55, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- Père Noël, traîneau, rennes (SVG inline, face à droite) ----------
  const deer = (x, i, lead) => `
    <g transform="translate(${x} 150)"><g class="xm-deer" style="animation-delay:${(-i * 0.13).toFixed(2)}s">
      <g class="xm-lb" style="transform-origin:42px 62px;animation-delay:${(-i * 0.09).toFixed(2)}s">
        <path d="M38 62 L32 98 M48 62 L46 98" stroke="#6a421e" stroke-width="7" stroke-linecap="round"/>
        <path d="M30 99 h6 M44 99 h6" stroke="#1d130b" stroke-width="5" stroke-linecap="round"/></g>
      <g class="xm-lf" style="transform-origin:76px 62px;animation-delay:${(-i * 0.09).toFixed(2)}s">
        <path d="M72 62 L72 98 M82 60 L88 96" stroke="#6a421e" stroke-width="7" stroke-linecap="round"/>
        <path d="M70 99 h6 M86 97 h6" stroke="#1d130b" stroke-width="5" stroke-linecap="round"/></g>
      <ellipse cx="22" cy="46" rx="8" ry="5.5" fill="#f5ecd9"/>
      <ellipse cx="58" cy="52" rx="37" ry="19" fill="#9a6332"/>
      <ellipse cx="60" cy="61" rx="28" ry="8" fill="#c99a63" opacity=".8"/>
      <path d="M48 36 Q60 30 74 37 L72 48 Q60 43 50 48 Z" fill="#c0262d" stroke="#e8c547" stroke-width="1.5"/>
      <path d="M80 44 L97 20 L113 30 L96 60 Z" fill="#9a6332"/>
      <path d="M86 44 L92 62" stroke="#e8c547" stroke-width="3" stroke-linecap="round"/>
      <circle cx="91" cy="62" r="3.4" fill="#f2c94c" stroke="#a37f12" stroke-width="1"/>
      <path d="M98 20 L90 8 L103 15 Z" fill="#7a4d26"/>
      <path d="M104 15 L103 0 M103 7 L94 -2 M104 11 L114 3 M103 0 L99 -8 M108 9 L117 8" stroke="#c9a36a" stroke-width="3.2" stroke-linecap="round" fill="none"/>
      <ellipse cx="106" cy="28" rx="15" ry="11" transform="rotate(14 106 28)" fill="#a86d38"/>
      <ellipse cx="119" cy="35" rx="9" ry="6.5" fill="#d0a56e"/>
      <circle cx="109" cy="25" r="2.4" fill="#1b1109"/><circle cx="110" cy="24" r=".8" fill="#fff"/>
      ${lead
        ? '<circle class="xm-nose" cx="127" cy="34" r="13" fill="#ff2a2a" opacity=".45"/><circle cx="127" cy="34" r="5.2" fill="#ff3a3a" stroke="#ffb0b0" stroke-width="1"/>'
        : '<circle cx="127" cy="34" r="3.6" fill="#2a1a10"/>'}
    </g></g>`;

  const SANTA_SVG = (() => {
    const xs = [272, 407, 542, 677];
    let harness = '<path d="M244 192 L292 204" stroke="#e8c547" stroke-width="3" fill="none"/>';
    for (let i = 0; i < 3; i++) harness += `<path d="M${xs[i] + 92} 208 L${xs[i + 1] + 22} 202" stroke="#e8c547" stroke-width="2.5" fill="none"/>`;
    return `<svg viewBox="0 0 820 300" xmlns="http://www.w3.org/2000/svg" overflow="visible">
    ${harness}
    ${xs.map((x, i) => deer(x, 3 - i, i === 3)).reverse().join('')}
    <!-- sac de cadeaux -->
    <rect x="34" y="96" width="30" height="28" fill="#2fa84f"/><rect x="46" y="96" width="6" height="28" fill="#ffd426"/>
    <rect x="66" y="106" width="26" height="24" fill="#3a86ff"/><rect x="76" y="106" width="6" height="24" fill="#fff"/>
    <path d="M22 168 C0 126 38 92 74 124 C96 140 90 160 84 170 Z" fill="#c79a5b" stroke="#8d6633" stroke-width="2.5"/>
    <path d="M52 128 Q60 140 80 138" stroke="#7a5a2a" stroke-width="3" fill="none"/>
    <!-- Père Noël -->
    <ellipse cx="152" cy="142" rx="40" ry="38" fill="#d62828"/>
    <rect x="148" y="106" width="8" height="74" fill="#fff"/>
    <rect x="112" y="146" width="80" height="10" fill="#1c1c1c"/><rect x="142" y="143" width="16" height="16" rx="2" fill="#e8c547"/>
    <path d="M176 128 Q204 132 222 150" stroke="#d62828" stroke-width="15" stroke-linecap="round" fill="none"/>
    <circle cx="225" cy="153" r="9" fill="#fff"/>
    <path d="M225 153 Q262 168 296 202" stroke="#8a6d2f" stroke-width="2.2" fill="none"/>
    <circle cx="152" cy="90" r="23" fill="#f7cfa6"/>
    <circle cx="140" cy="97" r="5" fill="#f4a0a0" opacity=".55"/><circle cx="164" cy="97" r="5" fill="#f4a0a0" opacity=".55"/>
    <path d="M128 94 Q128 134 152 138 Q176 134 176 94 Q164 108 152 104 Q140 108 128 94 Z" fill="#fff"/>
    <ellipse cx="142" cy="98" rx="10" ry="5.5" fill="#fff"/><ellipse cx="162" cy="98" rx="10" ry="5.5" fill="#fff"/>
    <circle cx="152" cy="93" r="5.5" fill="#f2a58d"/>
    <circle cx="142" cy="85" r="2.3" fill="#222"/><circle cx="162" cy="85" r="2.3" fill="#222"/>
    <path d="M136 78 q6 -4 12 -1 M156 77 q6 -3 12 1" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>
    <path d="M128 78 Q150 18 194 54 Q170 52 176 78 Z" fill="#d62828"/>
    <rect x="126" y="70" width="52" height="15" rx="7.5" fill="#fff"/>
    <circle cx="194" cy="54" r="9.5" fill="#fff"/>
    <!-- traîneau -->
    <path d="M30 166 H252 C252 218 216 238 176 238 H72 C46 238 30 208 30 166 Z" fill="#b3202a" stroke="#e8c547" stroke-width="4"/>
    <path d="M34 188 H250" stroke="#e8c547" stroke-width="3"/>
    <path d="M252 166 C274 162 280 140 264 128 M30 166 C8 162 4 140 20 130" stroke="#e8c547" stroke-width="6" stroke-linecap="round" fill="none"/>
    <path d="M82 238 V254 M178 238 V254" stroke="#d9b24a" stroke-width="5"/>
    <path d="M6 258 H248 C280 258 290 236 270 218" stroke="#d9b24a" stroke-width="7" stroke-linecap="round" fill="none"/>
  </svg>`;
  })();

  const passes = []; // passages en cours : { update(dt,t) -> false si terminé, draw?(ctx) }

  function santaPass() {
    const size = cfg.xmasSantaSize, w = 820 * 0.8 * size, h = (300 / 820) * w;
    const dir = cfg.xmasSantaDir === 'ltr' ? 1 : cfg.xmasSantaDir === 'rtl' ? -1 : Math.random() < 0.5 ? 1 : -1;
    const speed = 380 * cfg.xmasSantaSpeed * (E.burst ? 1.3 : 1);
    const baseY = clamp((cfg.xmasSantaHeight / 100) * H - h / 2, -h * 0.3, H - h * 0.7);
    const el = document.createElement('div');
    el.className = 'xm-santa';
    el.style.cssText = `width:${w}px;height:${h}px;--gal:${clamp(0.5 / cfg.xmasSantaSpeed, 0.22, 1).toFixed(2)}s`;
    el.innerHTML = `<div class="xm-flip" style="transform:scaleX(${dir})">${SANTA_SVG}</div>`;
    document.body.appendChild(el);
    let x = dir === 1 ? -w - 20 : W + 20, hoDone = !cfg.xmasSantaHo, y = baseY, tail = 0;
    const total = W + w + 40;
    passes.push({
      update(dt, t) {
        x += dir * speed * dt;
        y = baseY + Math.sin(t * 2.2) * 10;
        el.style.transform = `translate3d(${x}px,${y}px,0)`;
        const prog = dir === 1 ? (x + w + 20) / total : (W + 20 - x) / total;
        if (!hoDone && prog > 0.3) {
          hoDone = true;
          const b = document.createElement('div');
          b.className = 'xm-bubble';
          b.style.cssText = `left:${dir === 1 ? 19 : 81}%;font-size:${Math.round(40 * size)}px`;
          b.textContent = 'Ho ho ho !';
          el.appendChild(b);
          setTimeout(() => b.remove(), 2500);
        }
        if (cfg.xmasSantaTrail) {
          tail += dt;
          while (tail > 0.012) {
            tail -= 0.012;
            const tx = x + (dir === 1 ? 0.01 : 0.99) * w, ty = y + h * (0.55 + Math.random() * 0.4);
            spark(tx, ty, -dir * rand(30, 120), rand(-40, 40), rand(0.7, 1.5), rand(2, 5) * size, true);
          }
        }
        if (prog >= 1) { el.remove(); return false; }
        return true;
      },
      cancel() { el.remove(); },
    });
  }

  function snowmanPass() {
    const size = 170 * cfg.xmasSantaSize;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const el = document.createElement('div');
    el.className = 'xm-snowman';
    el.style.cssText = `width:${size}px;height:${size}px`;
    el.innerHTML = `<img src="${img('26c4').src}" alt="">`;
    document.body.appendChild(el);
    let x = dir === 1 ? -size : W;
    const y = H - size - 12, speed = 150 * cfg.xmasSantaSpeed;
    el.querySelector('img').style.transform = '';
    passes.push({
      update(dt) {
        x += dir * speed * dt;
        el.style.transform = `translate3d(${x}px,${y}px,0)`;
        if ((dir === 1 && x > W) || (dir === -1 && x < -size - 10)) { el.remove(); return false; }
        return true;
      },
      cancel() { el.remove(); },
    });
  }

  function starPass() {
    const im = img('1f31f'), dir = Math.random() < 0.5 ? 1 : -1;
    let x = dir === 1 ? rand(-100, W * 0.3) : rand(W * 0.7, W + 100), y = rand(-60, H * 0.15);
    const vx = dir * rand(700, 950), vy = rand(330, 480), size = rand(60, 90);
    let rot = 0, last = 0;
    passes.push({
      update(dt) {
        x += vx * dt; y += vy * dt; rot += dt * 5; last += dt;
        for (let i = 0; i < 2; i++) spark(x + rand(-8, 8), y + rand(-8, 8), -vx * 0.05, -vy * 0.05, rand(0.5, 1.2), rand(2, 5), true);
        return y < H + 80 && x > -120 && x < W + 120;
      },
      draw(ctx) {
        if (!im.complete || !im.naturalWidth) return;
        const c = Math.cos(rot), s = Math.sin(rot);
        ctx.setTransform(c, s, -s, c, x, y);
        ctx.drawImage(im, -size / 2, -size / 2, size, size);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      },
    });
  }

  // Passages automatiques : intervalle aléatoire min–max, on choisit parmi les passages activés
  let passTimer = 0;
  function schedulePass() {
    const want = cfg.xmas && (cfg.xmasSanta || cfg.xmasSnowman || cfg.xmasStar);
    if (!want) { clearTimeout(passTimer); passTimer = 0; return; }
    if (passTimer) return;
    passTimer = setTimeout(() => {
      passTimer = 0;
      if (cfg.xmas) {
        const list = [];
        if (cfg.xmasSanta) list.push(santaPass, santaPass, santaPass);
        if (cfg.xmasStar) list.push(starPass, starPass);
        if (cfg.xmasSnowman) list.push(snowmanPass);
        if (list.length) { list[Math.floor(Math.random() * list.length)](); kick(); }
      }
      schedulePass();
    }, rand(cfg.xmasSantaMinSec, cfg.xmasSantaMaxSec) * 1000);
  }

  // Rafale « Noël ! » : tout à fond
  let burstTimers = [];
  function burst(ms = 15000) {
    burstUntil = now() + ms;
    burstTimers.forEach(clearTimeout);
    burstTimers = [];
    kick();
    const at = (d, f) => burstTimers.push(setTimeout(() => { if (now() < burstUntil) { f(); kick(); } }, d));
    at(300, santaPass); at(2500, starPass); at(6500, starPass); at(7500, santaPass); at(10500, starPass);
    if (ms > 12000) at(11500, snowmanPass);
  }

  // ---------- Boucle ----------
  let raf = 0, last = 0, frame = 0, t0 = performance.now(), lastMode = 0;
  const hasWork = () => E.lights || E.snow || E.gifts || lightsFade > 0.01 || snowFade > 0.01 || flakes.length || gifts.length || passes.length || sparks.length || pileMax >= 0.3;

  function tick(ts) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000));
    last = ts;
    const t = (ts - t0) / 1000;
    frame++;
    computeE();
    lightsFade = clamp(lightsFade + (E.lights ? dt / 0.8 : -dt / 0.8), 0, 1);
    snowFade = clamp(snowFade + (E.snow ? dt / 0.8 : -dt / 0.8), 0, 1);
    if (snowFade <= 0 && !E.snow) flakes.length = 0;
    if (cfg.xmasLightsPalette === 'mode' && ts - lastMode > 1000) { lastMode = ts; spriteSig = ''; }

    updateSnow(t, dt);
    updateGifts(t, dt);
    for (let i = passes.length - 1; i >= 0; i--) if (!passes[i].update(dt, t)) passes.splice(i, 1);
    updateSparks(dt);

    if (frame % 2 === 0) drawBack(t, dt); // guirlandes à 30 i/s
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, W, H);
    drawSnow(fctx);
    drawGifts(fctx);
    for (const p of passes) if (p.draw) p.draw(fctx);
    drawSparks(fctx);

    if (hasWork()) raf = requestAnimationFrame(tick);
    else { bctx.clearRect(0, 0, W, H); fctx.clearRect(0, 0, W, H); }
  }
  function kick() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function applyState(state) {
    const fx = (state && state.fx) || {};
    const prev = cfg;
    cfg = { ...cfg, ...fx };
    if (prev.xmasSantaMinSec !== cfg.xmasSantaMinSec || prev.xmasSantaMaxSec !== cfg.xmasSantaMaxSec) { clearTimeout(passTimer); passTimer = 0; }
    schedulePass();
    computeE();
    if (cfg.xmas || E.burst || hasWork()) kick();
    if (cfg.xmas) img('1f381');
  }

  window.addEventListener('overlay:msg', (e) => {
    const d = e.detail;
    if (d.type === 'state') applyState(d.state);
    else if (d.type === 'fx') {
      if (d.effect === 'santa') { computeE(); santaPass(); kick(); }
      else if (d.effect === 'xmas') burst();
    }
  });
  if (window.__overlayLastState) applyState(window.__overlayLastState.state);

  // Test sans serveur : overlay?preview=1&fx=xmas (tout à fond) | fx=santa (passage en boucle)
  const test = params.get('fx');
  if (test === 'xmas') burst(3600000);
  else if (test === 'santa') {
    const go = () => { computeE(); santaPass(); kick(); };
    go();
    setInterval(go, 14000);
  }
})();
