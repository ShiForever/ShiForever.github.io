/* =========================================================
   平移旋转棋 · 典藏正式版 交互与视觉特效控制器
   ========================================================= */
(function () {
  const R = window.GameRules;
  const AI = window.ChessAI;
  const SFX = window.SoundEngine;

  const TIER_LABELS = {
    easy: '入门 AI',
    normal: '进阶 AI',
    hard: '高手 AI',
    master: '宗师 AI'
  };

  // ==================== 生涯战绩持久化 ====================
  const STATS_KEY = 'src_collector_career_v1';
  function loadCareer() {
    try {
      const raw = JSON.parse(localStorage.getItem(STATS_KEY));
      if (raw && typeof raw.total === 'number') return raw;
    } catch (_) {}
    return { total: 0, pveGames: 0, pveWins: 0, streak: 0, bestStreak: 0, blindKills: 0 };
  }

  function saveCareer(c) {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(c));
    } catch (_) {}
  }

  // ==================== 程序化实木纹理绘制 ====================
  function drawWoodTexture(canvas, palette) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, palette.c1);
    grad.addColorStop(0.5, palette.c2);
    grad.addColorStop(1, palette.c3);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 木纹年轮与纤维
    ctx.save();
    for (let i = 0; i < palette.lines; i++) {
      const yBase = (i / palette.lines) * h;
      ctx.beginPath();
      ctx.moveTo(0, yBase);
      const amp = palette.amp * (0.5 + Math.random());
      const freq = 0.004 + Math.random() * 0.006;
      const phase = Math.random() * Math.PI * 2;
      for (let x = 0; x <= w; x += 24) {
        const y = yBase + Math.sin(x * freq + phase) * amp;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i % 3 === 0 ? palette.grainLight : palette.grainDark;
      ctx.lineWidth = 0.8 + Math.random() * 1.8;
      ctx.stroke();
    }

    // 细微温润木漆光泽暗角
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.1, w * 0.5, h * 0.5, w * 0.72);
    vig.addColorStop(0, 'rgba(255, 224, 172, 0.05)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function initWoodCanvases() {
    const tableCanvas = document.getElementById('table-wood-canvas');
    tableCanvas.width = Math.max(window.innerWidth, 1280);
    tableCanvas.height = Math.max(window.innerHeight, 720);
    drawWoodTexture(tableCanvas, {
      c1: '#23130c',
      c2: '#170c07',
      c3: '#0f0704',
      grainLight: 'rgba(130, 74, 38, 0.08)',
      grainDark: 'rgba(0, 0, 0, 0.22)',
      lines: 95,
      amp: 9
    });

    drawWoodTexture(document.getElementById('tray-canvas-0'), {
      c1: '#6e492a',
      c2: '#5a3a20',
      c3: '#472c17',
      grainLight: 'rgba(235, 195, 130, 0.09)',
      grainDark: 'rgba(24, 12, 5, 0.18)',
      lines: 58,
      amp: 5
    });

    drawWoodTexture(document.getElementById('tray-canvas-1'), {
      c1: '#674427',
      c2: '#52341c',
      c3: '#402714',
      grainLight: 'rgba(225, 185, 122, 0.08)',
      grainDark: 'rgba(20, 10, 4, 0.2)',
      lines: 58,
      amp: 5
    });
  }

  // ==================== 粒子爆发引擎 ====================
  const particles = [];
  let particleLoopId = null;

  function resizeParticleCanvas() {
    const chassis = document.getElementById('board-chassis');
    const pc = document.getElementById('particle-canvas');
    if (!chassis || !pc) return;
    pc.width = chassis.clientWidth;
    pc.height = chassis.clientHeight;
  }

  function spawnParticles(x, y, color, count = 20) {
    resizeParticleCanvas();
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 1.6 + Math.random() * 4.4;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        life: 1,
        decay: 0.022 + Math.random() * 0.024,
        size: 2.2 + Math.random() * 3.4,
        color
      });
    }
    if (!particleLoopId) runParticleLoop();
  }

  function runParticleLoop() {
    const pc = document.getElementById('particle-canvas');
    const ctx = pc.getContext('2d');
    ctx.clearRect(0, 0, pc.width, pc.height);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.09;
      p.vx *= 0.96;
      p.life -= p.decay;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (particles.length > 0) {
      particleLoopId = requestAnimationFrame(runParticleLoop);
    } else {
      particleLoopId = null;
    }
  }

  // ==================== 主游戏状态与 DOM 控制 ====================
  const app = {
    mode: 'pve', // 'pve' | 'pvp'
    aiTier: 'normal',
    state: null,
    selected: null, // [r, c] | null
    legalMovesForSelected: [],
    shiftMode: false,
    busy: false, // 动画或 AI 思考锁
    gearAngles: [0, 0],
    flipAnimCell: null,
    career: loadCareer(),
    victoryVideoCallback: null,
    aiTimerId: null
  };

  function getCellCenterInChassis(r, c) {
    const chassis = document.getElementById('board-chassis');
    const cRect = chassis.getBoundingClientRect();
    const r0 = Math.floor(r);
    const c0 = Math.floor(c);
    const r1 = Math.ceil(r);
    const c1 = Math.ceil(c);
    const el0 = document.querySelector(`.cell[data-r="${r0}"][data-c="${c0}"]`);
    const el1 = document.querySelector(`.cell[data-r="${r1}"][data-c="${c1}"]`);
    if (!el0) return { x: cRect.width / 2, y: cRect.height / 2 };
    const rect0 = el0.getBoundingClientRect();
    const rect1 = el1 ? el1.getBoundingClientRect() : rect0;
    const cx = (rect0.left + rect0.width / 2 + rect1.left + rect1.width / 2) / 2 - cRect.left;
    const cy = (rect0.top + rect0.height / 2 + rect1.top + rect1.height / 2) / 2 - cRect.top;
    return { x: cx, y: cy };
  }

  function showFloatingText(r, c, text, cls) {
    if (!text) return;
    const layer = document.getElementById('floating-text-layer');
    const pos = getCellCenterInChassis(r, c);
    const el = document.createElement('div');
    el.className = `floating-combat-text ${cls || 'ft-mech'}`;
    el.textContent = text;
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1200);
  }

  function triggerMicroShake() {
    const tt = document.getElementById('tabletop');
    tt.classList.remove('shake');
    void tt.offsetWidth;
    tt.classList.add('shake');
  }

  // ==================== 炮弹道虚线与炮架高亮 ====================
  function clearTacticalSvg() {
    const svg = document.getElementById('tactical-svg');
    if (svg) svg.innerHTML = '';
  }

  function drawCannonLine(from, screen, to) {
    clearTacticalSvg();
    const svg = document.getElementById('tactical-svg');
    const pFrom = getCellCenterInChassis(from[0], from[1]);
    const pScreen = getCellCenterInChassis(screen[0], screen[1]);
    const pTo = getCellCenterInChassis(to[0], to[1]);

    const ns = 'http://www.w3.org/2000/svg';
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', pFrom.x);
    line.setAttribute('y1', pFrom.y);
    line.setAttribute('x2', pTo.x);
    line.setAttribute('y2', pTo.y);
    line.setAttribute('class', 'cannon-dash-line');
    svg.appendChild(line);

    const ring = document.createElementNS(ns, 'circle');
    ring.setAttribute('cx', pScreen.x);
    ring.setAttribute('cy', pScreen.y);
    ring.setAttribute('r', '36');
    ring.setAttribute('class', 'cannon-screen-ring');
    svg.appendChild(ring);

    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', pScreen.x);
    label.setAttribute('y', pScreen.y - 42);
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('fill', '#ffe29c');
    label.setAttribute('font-size', '12');
    label.setAttribute('font-weight', '700');
    label.textContent = '炮架';
    svg.appendChild(label);
  }

  // ==================== 棋盘旋转完整预览 & 平移幽灵预览 ====================
  function clearGhosts() {
    document.querySelectorAll('.ghost-piece, .rotate-preview-piece').forEach(el => el.remove());
    document.querySelectorAll('.wood-tray.rotate-preview-active').forEach(el => {
      el.classList.remove('rotate-preview-active');
    });
  }

  function showRotationGhost(tray, dir) {
    clearGhosts();
    const trayEl = document.getElementById(`tray-${tray}`);
    if (trayEl) trayEl.classList.add('rotate-preview-active');

    const offset = tray * 4;
    for (let r = 0; r < 4; r++) {
      for (let lc = 0; lc < 4; lc++) {
        const p = app.state.board[r][offset + lc];
        if (!p) continue;
        const [nr, nlc] = R.mapRotateCell(r, lc, dir);
        mountRotatePreviewPiece(nr, offset + nlc, p);
      }
    }
  }

  function mountRotatePreviewPiece(r, c, piece) {
    const cellEl = document.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
    if (!cellEl) return;
    const pEl = document.createElement('div');
    pEl.className = 'piece rotate-preview-piece';
    if (!piece.revealed) {
      pEl.classList.add('hidden-piece');
      pEl.textContent = '暗';
    } else {
      pEl.classList.add(piece.color === 'red' ? 'red-piece' : 'black-piece');
      pEl.textContent = piece.label;
    }
    cellEl.appendChild(pEl);
  }

  function showShiftGhost(tray, axis, index, dir) {
    clearGhosts();
    const offset = tray * 4;
    for (let r = 0; r < 4; r++) {
      for (let lc = 0; lc < 4; lc++) {
        if (axis === 'row' && r !== index) continue;
        if (axis === 'col' && lc !== index) continue;
        const p = app.state.board[r][offset + lc];
        if (!p) continue;
        const [nr, nlc] = R.mapShiftCell(r, lc, axis, index, dir);
        mountGhost(nr, offset + nlc, p);
      }
    }
  }

  function mountGhost(r, c, piece) {
    const cellEl = document.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
    if (!cellEl) return;
    const g = document.createElement('div');
    g.className = 'ghost-piece';
    if (piece.revealed) {
      g.classList.add(piece.color === 'red' ? 'ghost-red' : 'ghost-black');
      g.textContent = piece.label;
    } else {
      g.textContent = '暗';
    }
    cellEl.appendChild(g);
  }

  // ==================== 平移模式外围箭头构建 ====================
  function buildShiftArrows(tray) {
    const layer = document.getElementById(`shift-arrows-${tray}`);
    layer.innerHTML = '';

    const trayEl = document.getElementById(`tray-${tray}`);
    const pad = 10;
    const innerPad = 8;
    const w = trayEl.offsetWidth;
    const h = trayEl.offsetHeight;
    const cellStep = (w - innerPad * 2) / 4;

    const addArrow = (x, y, symbol, axis, index, dir, enabled, title) => {
      const btn = document.createElement('button');
      btn.className = 'shift-arrow-btn' + (enabled ? '' : ' disabled-arrow');
      btn.textContent = symbol;
      btn.title = title;
      btn.style.left = `${x - 13}px`;
      btn.style.top = `${y - 13}px`;
      if (enabled) {
        btn.addEventListener('mouseenter', () => showShiftGhost(tray, axis, index, dir));
        btn.addEventListener('mouseleave', clearGhosts);
        btn.addEventListener('click', e => {
          e.stopPropagation();
          clearGhosts();
          executeHumanAction({ type: 'shift', tray, axis, index, dir });
        });
      }
      layer.appendChild(btn);
    };

    for (let r = 0; r < 4; r++) {
      const cy = pad + innerPad + cellStep * (r + 0.5);
      const ok = R.isRowNonEmpty(app.state.board, tray, r);
      addArrow(pad - 12, cy, '◀', 'row', r, -1, ok, `第 ${r + 1} 行向左循环平移`);
      addArrow(pad + w + 12, cy, '▶', 'row', r, 1, ok, `第 ${r + 1} 行向右循环平移`);
    }

    for (let lc = 0; lc < 4; lc++) {
      const cx = pad + innerPad + cellStep * (lc + 0.5);
      const ok = R.isColNonEmpty(app.state.board, tray, lc);
      const colName = R.COL_NAMES[tray * 4 + lc];
      addArrow(cx, pad - 12, '▲', 'col', lc, -1, ok, `${colName} 列向上循环平移`);
      addArrow(cx, pad + h + 12, '▼', 'col', lc, 1, ok, `${colName} 列向下循环平移`);
    }
  }

  function setShiftMode(active) {
    app.shiftMode = active;
    clearGhosts();
    const chassis = document.getElementById('board-chassis');
    const btn = document.getElementById('btn-shift-mode');
    chassis.classList.toggle('shift-mode-gap', active);
    btn.classList.toggle('active-mode', active);

    const layer0 = document.getElementById('shift-arrows-0');
    const layer1 = document.getElementById('shift-arrows-1');
    layer0.classList.remove('visible');
    layer1.classList.remove('visible');

    if (active && app.state) {
      app.selected = null;
      app.legalMovesForSelected = [];
      clearTacticalSvg();
      renderBoard();
      const tray = app.state.turn;
      buildShiftArrows(tray);
      document.getElementById(`shift-arrows-${tray}`).classList.add('visible');
    }
    updateHintText();
  }

  // ==================== 盲打两阶段动画：先翻开看清暗子 → 再落子斩杀/撞死/退回 ====================
  function animateBlindAttack(action, onDone) {
    const stateRef = app.state;
    const [fr, fc] = action.from;
    const [tr, tc] = action.to;
    const attacker = stateRef.board[fr][fc];
    const target = stateRef.board[tr][tc];
    const fromCell = document.querySelector(`.cell[data-r="${fr}"][data-c="${fc}"]`);
    const toCell = document.querySelector(`.cell[data-r="${tr}"][data-c="${tc}"]`);
    const origPiece = fromCell ? fromCell.querySelector('.piece') : null;
    const targetPieceEl = toCell ? toCell.querySelector('.piece') : null;

    if (!attacker || !target || !origPiece || !toCell || !targetPieceEl) {
      onDone();
      return;
    }

    const isCannon = Boolean(action.isCannonShot);
    const isEnemy = target.color !== attacker.color;
    let outcome;
    if (isCannon) {
      outcome = isEnemy ? 'blind-cannon-kill' : 'blind-cannon-backfire';
    } else if (!isEnemy) {
      outcome = 'blind-safe';
    } else if (R.canRegularCapture(attacker, target)) {
      outcome = 'blind-kill';
    } else {
      outcome = 'blind-self-destruct';
    }

    // 第一阶段：先翻开目标暗子，让玩家清楚看到翻出了什么棋
    if (isCannon && action.screen) {
      drawCannonLine(action.from, action.screen, action.to);
    }
    SFX.playFlip();
    toCell.classList.add('blind-reveal-cell');
    targetPieceEl.classList.remove('hidden-piece');
    targetPieceEl.classList.add(target.color === 'red' ? 'red-piece' : 'black-piece', 'flip-anim');
    targetPieceEl.textContent = target.label;

    const REVEAL_HOLD_MS = 640;

    setTimeout(() => {
      if (app.state !== stateRef) {
        clearTacticalSvg();
        return;
      }

      const chassis = document.getElementById('board-chassis');
      const cRect = chassis.getBoundingClientRect();
      const fRect = origPiece.getBoundingClientRect();
      const tRect = toCell.getBoundingClientRect();

      const startX = fRect.left - cRect.left;
      const startY = fRect.top - cRect.top;
      const endX = tRect.left + (tRect.width - fRect.width) / 2 - cRect.left;
      const endY = tRect.top + (tRect.height - fRect.height) / 2 - cRect.top;
      const dx = endX - startX;
      const dy = endY - startY;

      const clone = origPiece.cloneNode(true);
      clone.classList.add('flying-piece');
      clone.style.left = `${startX}px`;
      clone.style.top = `${startY}px`;
      clone.style.width = `${fRect.width}px`;
      clone.style.height = `${fRect.height}px`;
      chassis.appendChild(clone);
      origPiece.style.visibility = 'hidden';

      SFX.playWoodClick(1.45, 0.14);

      let keyframes;
      let duration;
      let easing = 'cubic-bezier(0.25, 0.85, 0.3, 1)';

      if (outcome === 'blind-kill' || outcome === 'blind-cannon-kill') {
        // 第二阶段 A：抬子腾跃，重重落子吃掉已翻开的敌子
        const liftH = isCannon ? -38 : -24;
        const apexLift = isCannon ? -56 : -30;
        duration = isCannon ? 460 : 390;
        keyframes = [
          { transform: 'translate3d(0px, 0px, 0) scale(1)', boxShadow: '0 5px 12px rgba(0,0,0,0.6)', offset: 0 },
          { transform: `translate3d(0px, ${liftH}px, 0) scale(1.18)`, boxShadow: '0 22px 28px rgba(0,0,0,0.78)', offset: 0.28 },
          { transform: `translate3d(${dx * 0.55}px, ${dy * 0.55 + apexLift}px, 0) scale(${isCannon ? 1.28 : 1.2})`, boxShadow: '0 28px 34px rgba(0,0,0,0.72)', offset: 0.58 },
          { transform: `translate3d(${dx}px, ${dy + liftH * 0.45}px, 0) scale(1.12)`, boxShadow: '0 18px 22px rgba(0,0,0,0.75)', offset: 0.8 },
          { transform: `translate3d(${dx}px, ${dy}px, 0) scale(1)`, boxShadow: '0 5px 12px rgba(0,0,0,0.6)', offset: 1 }
        ];

        setTimeout(() => {
          if (app.state === stateRef) targetPieceEl.classList.add('captured-victim');
        }, Math.floor(duration * 0.74));
      } else if (outcome === 'blind-self-destruct') {
        // 第二阶段 B：己方棋子较小，冲向目标撞击后被震飞碎裂暴毙
        duration = 540;
        easing = 'cubic-bezier(0.22, 0.8, 0.3, 1)';
        keyframes = [
          { transform: 'translate3d(0px, 0px, 0) scale(1)', opacity: 1, filter: 'none', offset: 0 },
          { transform: 'translate3d(0px, -22px, 0) scale(1.14)', opacity: 1, filter: 'none', offset: 0.24 },
          { transform: `translate3d(${dx * 0.68}px, ${dy * 0.68 - 8}px, 0) scale(1.12)`, opacity: 1, filter: 'brightness(1.2)', offset: 0.46 },
          { transform: `translate3d(${dx * 0.32}px, ${dy * 0.32 - 14}px, 0) scale(1.18) rotate(12deg)`, opacity: 0.92, filter: 'brightness(1.45) drop-shadow(0 0 12px rgba(255,70,58,0.95))', offset: 0.66 },
          { transform: `translate3d(${dx * 0.12}px, ${dy * 0.12 + 4}px, 0) scale(0.28) rotate(-24deg)`, opacity: 0, filter: 'brightness(1.6) drop-shadow(0 0 16px rgba(255,50,40,1))', offset: 1 }
        ];

        setTimeout(() => {
          if (app.state === stateRef) {
            targetPieceEl.classList.add('defender-stand');
            SFX.playWoodClick(0.75, 0.26);
          }
        }, Math.floor(duration * 0.44));
      } else if (outcome === 'blind-cannon-backfire') {
        // 第二阶段 C：盲炮误中友军，炮身前冲受阻后在原地剧烈震颤暴毙
        duration = 480;
        keyframes = [
          { transform: 'translate3d(0px, 0px, 0) scale(1)', opacity: 1, filter: 'none', offset: 0 },
          { transform: `translate3d(${dx * 0.1}px, ${dy * 0.1 - 24}px, 0) scale(1.18)`, opacity: 1, filter: 'brightness(1.15)', offset: 0.26 },
          { transform: 'translate3d(-7px, -10px, 0) scale(1.22) rotate(-10deg)', opacity: 0.95, filter: 'brightness(1.5) drop-shadow(0 0 14px rgba(255,70,58,0.95))', offset: 0.52 },
          { transform: 'translate3d(7px, -4px, 0) scale(1.14) rotate(12deg)', opacity: 0.8, filter: 'brightness(1.55) drop-shadow(0 0 16px rgba(255,60,48,1))', offset: 0.72 },
          { transform: 'translate3d(0px, 6px, 0) scale(0.26) rotate(-22deg)', opacity: 0, filter: 'brightness(1.7)', offset: 1 }
        ];
      } else {
        // 第二阶段 D：翻出友军，轻抬试探后安全落回原位
        duration = 360;
        keyframes = [
          { transform: 'translate3d(0px, 0px, 0) scale(1)', boxShadow: '0 5px 12px rgba(0,0,0,0.6)', offset: 0 },
          { transform: `translate3d(${dx * 0.28}px, ${dy * 0.28 - 14}px, 0) scale(1.1)`, boxShadow: '0 16px 22px rgba(0,0,0,0.72)', offset: 0.42 },
          { transform: 'translate3d(0px, 0px, 0) scale(1)', boxShadow: '0 5px 12px rgba(0,0,0,0.6)', offset: 1 }
        ];
      }

      const anim = clone.animate(keyframes, {
        duration,
        easing,
        fill: 'forwards'
      });

      anim.onfinish = () => {
        clone.remove();
        toCell.classList.remove('blind-reveal-cell');
        clearTacticalSvg();
        if (app.state === stateRef) onDone();
      };
    }, REVEAL_HOLD_MS);
  }

  // ==================== 抬子 → 腾跃/滑行 → 重落吃子动画 ====================
  function animatePieceMove(action, onDone) {
    const [fr, fc] = action.from;
    const [tr, tc] = action.to;
    const fromCell = document.querySelector(`.cell[data-r="${fr}"][data-c="${fc}"]`);
    const toCell = document.querySelector(`.cell[data-r="${tr}"][data-c="${tc}"]`);
    const origPiece = fromCell ? fromCell.querySelector('.piece') : null;
    if (!origPiece || !toCell) {
      onDone();
      return;
    }

    const chassis = document.getElementById('board-chassis');
    const cRect = chassis.getBoundingClientRect();
    const fRect = origPiece.getBoundingClientRect();
    const tRect = toCell.getBoundingClientRect();

    const startX = fRect.left - cRect.left;
    const startY = fRect.top - cRect.top;
    const endX = tRect.left + (tRect.width - fRect.width) / 2 - cRect.left;
    const endY = tRect.top + (tRect.height - fRect.height) / 2 - cRect.top;
    const dx = endX - startX;
    const dy = endY - startY;

    const clone = origPiece.cloneNode(true);
    clone.classList.add('flying-piece');
    clone.style.left = `${startX}px`;
    clone.style.top = `${startY}px`;
    clone.style.width = `${fRect.width}px`;
    clone.style.height = `${fRect.height}px`;
    chassis.appendChild(clone);
    origPiece.style.visibility = 'hidden';

    // 轻触抬子音效
    SFX.playWoodClick(1.45, 0.14);

    const isAttack = action.kind === 'capture';
    const isCannon = Boolean(action.isCannonShot);
    const liftH = isCannon ? -38 : isAttack ? -24 : -14;
    const apexLift = isCannon ? -56 : isAttack ? -30 : -18;
    const duration = isCannon ? 470 : isAttack ? 420 : 300;

    // 炮击时在空中保留瞬时弹道提示
    if (isCannon && action.screen) {
      drawCannonLine(action.from, action.screen, action.to);
    }

    const targetPieceEl = toCell.querySelector('.piece');

    const keyframes = [
      {
        transform: 'translate3d(0px, 0px, 0) scale(1)',
        boxShadow: '0 5px 12px rgba(0,0,0,0.6)',
        offset: 0
      },
      {
        transform: `translate3d(0px, ${liftH}px, 0) scale(1.18)`,
        boxShadow: '0 22px 28px rgba(0,0,0,0.78)',
        offset: 0.28
      },
      {
        transform: `translate3d(${dx * 0.55}px, ${dy * 0.55 + apexLift}px, 0) scale(${isCannon ? 1.28 : 1.2})`,
        boxShadow: '0 28px 34px rgba(0,0,0,0.72)',
        offset: 0.58
      },
      {
        transform: `translate3d(${dx}px, ${dy + liftH * 0.45}px, 0) scale(1.12)`,
        boxShadow: '0 18px 22px rgba(0,0,0,0.75)',
        offset: 0.8
      },
      {
        transform: `translate3d(${dx}px, ${dy}px, 0) scale(1)`,
        boxShadow: '0 5px 12px rgba(0,0,0,0.6)',
        offset: 1
      }
    ];

    const anim = clone.animate(keyframes, {
      duration,
      easing: 'cubic-bezier(0.25, 0.85, 0.3, 1)',
      fill: 'forwards'
    });

    // 若是明子吃子，在即将砸落瞬间让被吃棋子受击退散
    if (action.kind === 'capture' && targetPieceEl) {
      setTimeout(() => {
        targetPieceEl.classList.add('captured-victim');
      }, Math.floor(duration * 0.76));
    }

    anim.onfinish = () => {
      clone.remove();
      clearTacticalSvg();
      onDone();
    };
  }

  // ==================== 传送带循环平移动画 ====================
  function animateConveyorShift(action, onDone) {
    const trayEl = document.getElementById(`tray-${action.tray}`);
    const offset = action.tray * 4;
    const trayRect = trayEl.getBoundingClientRect();
    const cellEl0 = document.querySelector(`.cell[data-r="0"][data-c="${offset}"]`);
    const cellEl1 = document.querySelector(`.cell[data-r="0"][data-c="${offset + 1}"]`);
    const step = cellEl1 ? cellEl1.getBoundingClientRect().left - cellEl0.getBoundingClientRect().left : 90;

    const clones = [];
    const hiddenOriginals = [];

    const makeClone = (r, c, dx, dy) => {
      const cell = document.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
      const pieceEl = cell ? cell.querySelector('.piece') : null;
      if (!pieceEl) return;
      const rect = pieceEl.getBoundingClientRect();

      const c1 = pieceEl.cloneNode(true);
      c1.classList.add('conveyor-clone');
      c1.style.left = `${rect.left - trayRect.left}px`;
      c1.style.top = `${rect.top - trayRect.top}px`;
      c1.style.width = `${rect.width}px`;
      c1.style.height = `${rect.height}px`;
      trayEl.appendChild(c1);
      clones.push({ el: c1, dx, dy });

      const isWrapping =
        (action.axis === 'row' && ((action.dir === 1 && c === offset + 3) || (action.dir === -1 && c === offset))) ||
        (action.axis === 'col' && ((action.dir === 1 && r === 3) || (action.dir === -1 && r === 0)));

      if (isWrapping) {
        const c2 = pieceEl.cloneNode(true);
        c2.classList.add('conveyor-clone');
        const startShiftX = action.axis === 'row' ? -action.dir * step * 4 : 0;
        const startShiftY = action.axis === 'col' ? -action.dir * step * 4 : 0;
        c2.style.left = `${rect.left - trayRect.left + startShiftX}px`;
        c2.style.top = `${rect.top - trayRect.top + startShiftY}px`;
        c2.style.width = `${rect.width}px`;
        c2.style.height = `${rect.height}px`;
        trayEl.appendChild(c2);
        clones.push({ el: c2, dx, dy });
      }

      pieceEl.style.visibility = 'hidden';
      hiddenOriginals.push(pieceEl);
    };

    if (action.axis === 'row') {
      for (let lc = 0; lc < 4; lc++) {
        makeClone(action.index, offset + lc, action.dir * step, 0);
      }
    } else {
      for (let r = 0; r < 4; r++) {
        makeClone(r, offset + action.index, 0, action.dir * step);
      }
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        for (const item of clones) {
          item.el.style.transform = `translate(${item.dx}px, ${item.dy}px)`;
        }
      });
    });

    setTimeout(() => {
      clones.forEach(item => item.el.remove());
      hiddenOriginals.forEach(el => (el.style.visibility = ''));
      onDone();
    }, 350);
  }

  // ==================== 90° 实木盘与黄铜齿轮旋转动画 ====================
  function animateTrayRotate(action, onDone) {
    const trayEl = document.getElementById(`tray-${action.tray}`);
    const gearEl = document.getElementById(`gear-${action.tray}`);
    const delta = action.dir === 'cw' ? 90 : -90;
    app.gearAngles[action.tray] += delta;

    trayEl.style.transform = `rotate(${delta}deg)`;
    gearEl.style.transform = `rotate(${app.gearAngles[action.tray]}deg)`;

    setTimeout(() => {
      trayEl.style.transition = 'none';
      trayEl.style.transform = 'rotate(0deg)';
      void trayEl.offsetWidth;
      trayEl.style.transition = '';
      onDone();
    }, 500);
  }

  // ==================== 胜利视频动画控制 ====================
  function playVictoryVideo(onDone) {
    const overlay = document.getElementById('victory-video-overlay');
    const video = document.getElementById('victory-video');
    const unmuteBtn = document.getElementById('btn-video-unmute');
    if (!overlay || !video) {
      onDone();
      return;
    }

    app.victoryVideoCallback = onDone;
    overlay.classList.remove('hidden');
    overlay.setAttribute('aria-hidden', 'false');
    unmuteBtn.classList.add('hidden');
    video.currentTime = 0;
    video.muted = !SFX.enabled;

    const p = video.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // 浏览器自动播放策略拦截带声音视频时，自动静音播放并提供开声按钮
        video.muted = true;
        unmuteBtn.classList.remove('hidden');
        video.play().catch(() => finishVictoryVideo());
      });
    }
  }

  function finishVictoryVideo() {
    const overlay = document.getElementById('victory-video-overlay');
    const video = document.getElementById('victory-video');
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.setAttribute('aria-hidden', 'true');
    }
    const cb = app.victoryVideoCallback;
    app.victoryVideoCallback = null;
    if (cb) cb();
  }

  // ==================== 核心行动执行管线 ====================
  function isHumanTurn() {
    if (!app.state || app.state.winner !== null) return false;
    if (app.mode === 'pvp') return true;
    return app.state.turn === 0;
  }

  function executeHumanAction(action) {
    if (app.busy || !isHumanTurn()) return;
    runActionPipeline(action);
  }

  function runActionPipeline(action) {
    app.busy = true;
    app.selected = null;
    app.legalMovesForSelected = [];
    clearTacticalSvg();
    clearGhosts();
    if (app.shiftMode) setShiftMode(false);
    renderActionDock();

    const finalize = () => {
      const ev = R.applyAction(app.state, action);
      app.flipAnimCell = action.type === 'flip' ? [action.r, action.c] : null;

      // 关键修复：先解除 busy 锁再渲染操作台，确保轮到玩家时旋转/平移按钮立即解锁可点
      app.busy = false;
      renderAll();

      handleActionFeedback(action, ev);
      appendBattleLog(ev);

      if (app.state.winner !== null) {
        const shouldPlayVideo =
          (app.mode === 'pve' && app.state.winner === 0) ||
          (app.mode === 'pvp' && app.state.winner !== 'draw');
        setTimeout(() => {
          if (shouldPlayVideo) {
            playVictoryVideo(() => showGameOver(true));
          } else {
            showGameOver(false);
          }
        }, 560);
        return;
      }

      if (app.mode === 'pve' && app.state.turn === 1) {
        scheduleAiTurn();
      }
    };

    if (action.type === 'rotate') {
      SFX.playRotate();
      animateTrayRotate(action, finalize);
    } else if (action.type === 'shift') {
      SFX.playShift();
      animateConveyorShift(action, finalize);
    } else if (action.type === 'move') {
      if (action.kind === 'blind') {
        animateBlindAttack(action, finalize);
      } else {
        animatePieceMove(action, finalize);
      }
    } else {
      finalize();
    }
  }

  function handleActionFeedback(action, ev) {
    if (ev.assignedColors) {
      SFX.playColorAssign();
    } else if (action.type === 'flip') {
      SFX.playFlip();
    } else if (ev.outcome === 'step') {
      SFX.playWoodClick(1.0);
    } else if (ev.outcome === 'capture' || ev.outcome === 'cannon-kill' || ev.outcome === 'blind-kill') {
      SFX.playCapture();
    } else if (
      ev.outcome === 'blind-cannon-kill' ||
      ev.outcome === 'blind-cannon-backfire' ||
      ev.outcome === 'blind-self-destruct'
    ) {
      SFX.playBoom();
    } else if (ev.outcome === 'blind-safe') {
      SFX.playWoodClick(1.15, 0.16);
    }

    if (ev.shake) triggerMicroShake();

    if (ev.floatCell && ev.floatText) {
      showFloatingText(ev.floatCell[0], ev.floatCell[1], ev.floatText, ev.floatType);
    }

    if (ev.floatCell) {
      const pos = getCellCenterInChassis(ev.floatCell[0], ev.floatCell[1]);
      if (ev.outcome === 'blind-cannon-kill' || ev.outcome === 'cannon-kill') {
        spawnParticles(pos.x, pos.y, '#ffb84d', 26);
      } else if (ev.outcome === 'blind-self-destruct' || ev.outcome === 'blind-cannon-backfire') {
        spawnParticles(pos.x, pos.y, '#ff4d42', 28);
      } else if (ev.outcome === 'capture' || ev.outcome === 'blind-kill') {
        spawnParticles(pos.x, pos.y, '#e8c47a', 18);
      } else if (ev.assignedColors) {
        spawnParticles(pos.x, pos.y, '#fae4a8', 24);
      }
    }
  }

  function clearAiTimer() {
    if (app.aiTimerId !== null) {
      clearTimeout(app.aiTimerId);
      app.aiTimerId = null;
    }
  }

  function scheduleAiTurn() {
    clearAiTimer();
    app.busy = true;
    renderActionDock();
    updateHintText();
    const delay = app.aiTier === 'master' ? 620 : app.aiTier === 'hard' ? 540 : 460;
    app.aiTimerId = setTimeout(() => {
      app.aiTimerId = null;
      if (!app.state || app.state.winner !== null || app.state.turn !== 1) {
        app.busy = false;
        renderActionDock();
        return;
      }
      const action = AI.chooseAction(app.state, app.aiTier);
      app.busy = false;
      if (action) runActionPipeline(action);
      else renderActionDock();
    }, delay);
  }

  // ==================== 渲染界面 ====================
  function renderAll() {
    renderHUD();
    renderBoard();
    renderActionDock();
    renderDrawer();
    updateHintText();
  }

  function renderHUD() {
    const s = app.state;
    const counts = R.countPiecesByColor(s.board);

    for (let p = 0; p < 2; p++) {
      const card = document.getElementById(`player-card-${p}`);
      const emblem = document.getElementById(`seal-emblem-${p}`);
      const nameEl = document.getElementById(`player-name-${p}`);
      const countEl = document.getElementById(`count-${p}`);
      const cdEl = document.getElementById(`cd-pill-${p}`);
      const trayWrap = document.getElementById(`tray-wrap-${p}`);

      const isTurn = s.turn === p && s.winner === null;
      card.classList.toggle('active-turn', isTurn);
      trayWrap.classList.toggle('active-tray', isTurn && s.playerColors[0] !== null);

      const color = s.playerColors[p];
      emblem.classList.remove('color-red', 'color-black');
      if (color === 'red') {
        emblem.classList.add('color-red');
        emblem.textContent = '红';
        countEl.textContent = counts.red;
      } else if (color === 'black') {
        emblem.classList.add('color-black');
        emblem.textContent = '黑';
        countEl.textContent = counts.black;
      } else {
        emblem.textContent = p === 0 ? '先' : '后';
        countEl.textContent = '16';
      }

      if (p === 0) {
        nameEl.textContent = app.mode === 'pve' ? '玩家（先手）' : '玩家一（先手）';
      } else {
        nameEl.textContent = app.mode === 'pve' ? TIER_LABELS[app.aiTier] : '玩家二（后手）';
      }

      cdEl.classList.remove('ready', 'cooling', 'locked');
      if (s.playerColors[0] === null) {
        cdEl.classList.add('locked');
        cdEl.textContent = '首翻未解锁';
      } else if (s.cooldown[p] > 0) {
        cdEl.classList.add('cooling');
        cdEl.textContent = '机关冷却 1 回合';
      } else {
        cdEl.classList.add('ready');
        cdEl.textContent = '机关就绪';
      }
    }

    const fullTurn = Math.floor(s.ply / 2) + 1;
    document.getElementById('turn-counter').textContent = `第 ${fullTurn} 回合`;
    const phaseEl = document.getElementById('phase-text');
    if (s.winner !== null) {
      phaseEl.textContent = s.winner === 'draw' ? '对局和棋' : `${R.colorName(s.playerColors[s.winner])}胜出`;
    } else if (s.playerColors[0] === null) {
      phaseEl.textContent = '首翻定色：请翻开任意暗子';
    } else {
      const turnColor = R.colorName(s.playerColors[s.turn]);
      const who = app.mode === 'pve' && s.turn === 1 ? `${TIER_LABELS[app.aiTier]}思考中…` : `轮到 ${turnColor} 行动`;
      phaseEl.textContent = who;
    }

    const persp = app.mode === 'pve' ? 0 : s.turn;
    const intel = R.getIntel(s, persp);
    document.getElementById('intel-hidden').textContent = intel.totalHidden;
    if (intel.enemyHidden === null) {
      document.getElementById('intel-enemy-hidden').textContent = '--';
      document.getElementById('intel-ally-hidden').textContent = '--';
      document.getElementById('intel-cannon-rate').textContent = '--';
    } else {
      document.getElementById('intel-enemy-hidden').textContent = intel.enemyHidden;
      document.getElementById('intel-ally-hidden').textContent = intel.allyHidden;
      document.getElementById('intel-cannon-rate').textContent =
        intel.totalHidden > 0 ? `${Math.round(intel.blindCannonHitRate * 100)}%` : '0%';
    }
  }

  function renderBoard() {
    const s = app.state;
    const moveMap = new Map();
    for (const m of app.legalMovesForSelected) {
      moveMap.set(`${m.to[0]},${m.to[1]}`, m);
    }

    for (let tray = 0; tray < 2; tray++) {
      const grid = document.getElementById(`grid-${tray}`);
      grid.innerHTML = '';
      const offset = tray * 4;

      for (let r = 0; r < R.ROWS; r++) {
        for (let lc = 0; lc < 4; lc++) {
          const c = offset + lc;
          const cell = document.createElement('div');
          cell.className = 'cell';
          cell.dataset.r = r;
          cell.dataset.c = c;

          const coord = document.createElement('span');
          coord.className = 'cell-coord';
          coord.textContent = R.coordLabel(r, c);
          cell.appendChild(coord);

          if (app.selected && app.selected[0] === r && app.selected[1] === c) {
            cell.classList.add('selected');
          }

          if (s.lastHighlight) {
            if (s.lastHighlight.from && s.lastHighlight.from[0] === r && s.lastHighlight.from[1] === c) {
              cell.classList.add('last-from');
            }
            if (s.lastHighlight.to && s.lastHighlight.to[0] === r && s.lastHighlight.to[1] === c) {
              cell.classList.add('last-to');
            }
          }

          const legalMove = moveMap.get(`${r},${c}`);
          if (legalMove) {
            if (legalMove.kind === 'step') cell.classList.add('valid-move');
            else if (legalMove.kind === 'capture') cell.classList.add('valid-capture');
            else if (legalMove.kind === 'blind') cell.classList.add('valid-blind');
          }

          const p = s.board[r][c];
          if (p) {
            const pEl = document.createElement('div');
            pEl.className = 'piece';
            if (!p.revealed) {
              pEl.classList.add('hidden-piece');
              pEl.textContent = '暗';
            } else {
              pEl.classList.add(p.color === 'red' ? 'red-piece' : 'black-piece');
              pEl.textContent = p.label;
            }
            if (app.flipAnimCell && app.flipAnimCell[0] === r && app.flipAnimCell[1] === c) {
              pEl.classList.add('flip-anim');
            }
            cell.appendChild(pEl);
          }

          if (legalMove && legalMove.isCannonShot) {
            cell.addEventListener('mouseenter', () => {
              drawCannonLine(legalMove.from, legalMove.screen, legalMove.to);
            });
            cell.addEventListener('mouseleave', clearTacticalSvg);
          }

          cell.addEventListener('click', () => onCellClick(r, c));
          grid.appendChild(cell);
        }
      }
    }
    app.flipAnimCell = null;
  }

  function renderActionDock() {
    const canMech = isHumanTurn() && !app.busy && R.canUseMechanism(app.state, app.state.turn);
    const btnCcw = document.getElementById('btn-rot-ccw');
    const btnCw = document.getElementById('btn-rot-cw');
    const btnShift = document.getElementById('btn-shift-mode');

    btnCcw.disabled = !canMech;
    btnCw.disabled = !canMech;
    btnShift.disabled = !canMech;

    const tip =
      app.state.playerColors[0] === null
        ? '首翻定色后解锁己方机关盘'
        : app.state.cooldown[app.state.turn] > 0
        ? '机关冷却中：需走子或翻棋一回合后恢复'
        : '发动己方 4×4 机关盘（消耗本回合，冷却 1 回合）';
    btnCcw.title = tip;
    btnCw.title = tip;
    btnShift.title = tip;
  }

  function updateHintText() {
    const el = document.getElementById('action-hint');
    const s = app.state;
    if (!s) return;
    if (s.winner !== null) {
      el.textContent = `对局已结束：${s.winReason}`;
    } else if (app.mode === 'pve' && s.turn === 1) {
      el.textContent = `${TIER_LABELS[app.aiTier]}正在推演局势…`;
    } else if (s.playerColors[0] === null) {
      el.textContent = '首回合：请点击全盘任意暗子翻开以定红黑';
    } else if (app.shiftMode) {
      el.textContent = '平移模式：点击己方木盘外侧黄铜箭头推动整行或整列（再次点击按钮取消）';
    } else if (app.selected) {
      const p = s.board[app.selected[0]][app.selected[1]];
      el.textContent =
        p && p.rank === 2
          ? '已选中【炮】：绿点走空格，红框隔子明杀，橙框隔子盲射（悬停查看炮架弹道）'
          : '已选中己方棋子：绿点移动，红框明吃，橙框盲打相邻暗子';
    } else if (s.cooldown[s.turn] > 0) {
      el.textContent = '本回合机关冷却中，请选择翻开暗子或移动己方明子';
    } else {
      el.textContent = '可翻开任意暗子、移动明子，或悬停下方机关按钮预览旋转/平移落点';
    }
  }

  function renderDrawer() {
    const s = app.state;
    const renderCap = (elId, list, cls) => {
      const el = document.getElementById(elId);
      if (list.length === 0) {
        el.innerHTML = '<span class="empty-note">暂无阵亡</span>';
        return;
      }
      const sorted = [...list].sort((a, b) => b.rank - a.rank);
      el.innerHTML = sorted.map(p => `<span class="cap-chip ${cls}">${p.label}</span>`).join('');
    };
    renderCap('captured-red', s.captured.red, 'red');
    renderCap('captured-black', s.captured.black, 'black');
  }

  function appendBattleLog(ev) {
    const ul = document.getElementById('battle-log');
    const li = document.createElement('li');
    const cls = ev.assignedColors ? 'log-system' : ev.actorColor === 'red' ? 'log-red' : 'log-black';
    li.className = cls;
    li.textContent = `#${app.state.ply} ${ev.logText}`;
    ul.prepend(li);
  }

  // ==================== 棋格点击交互 ====================
  function onCellClick(r, c) {
    if (app.busy || !isHumanTurn()) return;
    if (app.shiftMode) setShiftMode(false);

    const s = app.state;
    const clicked = s.board[r][c];

    if (s.playerColors[0] === null) {
      if (clicked && !clicked.revealed) {
        executeHumanAction({ type: 'flip', r, c });
      }
      return;
    }

    if (app.selected) {
      const hit = app.legalMovesForSelected.find(m => m.to[0] === r && m.to[1] === c);
      if (hit) {
        executeHumanAction(hit);
        return;
      }
    }

    const myColor = s.playerColors[s.turn];

    if (clicked && clicked.revealed && clicked.color === myColor) {
      if (app.selected && app.selected[0] === r && app.selected[1] === c) {
        app.selected = null;
        app.legalMovesForSelected = [];
      } else {
        app.selected = [r, c];
        app.legalMovesForSelected = R.getPieceMoves(s, r, c);
        SFX.playWoodClick(1.35, 0.14);
      }
      clearTacticalSvg();
      renderBoard();
      updateHintText();
      return;
    }

    if (clicked && !clicked.revealed) {
      executeHumanAction({ type: 'flip', r, c });
      return;
    }

    if (app.selected) {
      app.selected = null;
      app.legalMovesForSelected = [];
      clearTacticalSvg();
      renderBoard();
      updateHintText();
    }
  }

  // ==================== 终局结算与动态荣耀称号 ====================
  function computeHonorTitle(s, winner) {
    if (winner === 'draw') return '棋逢对手';
    if (s.winReason && s.winReason.includes('绝对子力压制')) return '绝对压制';
    if (s.stats.blindCannonKills >= 2) return '盲炮惊雷';
    if (s.stats.pawnKillsGeneral) return '以弱胜强';
    if (s.stats.mechanismsUsed >= 5) return '神机妙算';
    if (s.ply <= 34) return '雷霆速决';
    return '稳如泰山';
  }

  function showGameOver(playedVideo = false) {
    const s = app.state;
    const modal = document.getElementById('gameover-modal');
    const seal = document.getElementById('go-seal');
    const title = document.getElementById('go-title');
    const honor = document.getElementById('go-honor');
    const reason = document.getElementById('go-reason');

    const isDraw = s.winner === 'draw';
    const playerWon = app.mode === 'pve' && s.winner === 0;
    const aiWon = app.mode === 'pve' && s.winner === 1;

    app.career.total++;
    app.career.blindKills += s.stats.blindCannonKills;
    if (app.mode === 'pve') {
      app.career.pveGames++;
      if (playerWon) {
        app.career.pveWins++;
        app.career.streak++;
        if (app.career.streak > app.career.bestStreak) app.career.bestStreak = app.career.streak;
      } else if (aiWon) {
        app.career.streak = 0;
      }
    }
    saveCareer(app.career);
    renderCareerStrip();

    if (isDraw) {
      seal.textContent = '和';
      title.textContent = '握手言和';
      SFX.playColorAssign();
    } else {
      const winColor = R.colorName(s.playerColors[s.winner]);
      seal.textContent = aiWon ? '败' : '胜';
      title.textContent =
        app.mode === 'pve'
          ? playerWon
            ? `凯旋 · ${winColor}胜出`
            : `${TIER_LABELS[app.aiTier]}胜出`
          : `${winColor}大胜`;
      if (aiWon) SFX.playDefeat();
      else if (!playedVideo) SFX.playVictory();
    }

    honor.textContent = `荣耀称号 · ${computeHonorTitle(s, s.winner)}`;
    reason.textContent = s.winReason;
    document.getElementById('go-turns').textContent = Math.ceil(s.ply / 2);
    document.getElementById('go-captures').textContent = s.stats.captures;
    document.getElementById('go-blinds').textContent = s.stats.blindEngagements;
    document.getElementById('go-mechs').textContent = s.stats.mechanismsUsed;

    modal.classList.remove('hidden');
  }

  function renderCareerStrip() {
    const c = app.career;
    document.getElementById('stat-total').textContent = c.total;
    const rate = c.pveGames > 0 ? Math.round((c.pveWins / c.pveGames) * 100) : 0;
    document.getElementById('stat-winrate').textContent = `${rate}%`;
    document.getElementById('stat-streak').textContent = c.bestStreak;
    document.getElementById('stat-blindkills').textContent = c.blindKills;
  }

  // ==================== 开局与事件绑定 ====================
  function startNewGame() {
    clearAiTimer();
    finishVictoryVideo();
    app.state = R.createInitialState();
    app.selected = null;
    app.legalMovesForSelected = [];
    app.shiftMode = false;
    app.busy = false;
    app.gearAngles = [0, 0];
    document.getElementById('gear-0').style.transform = 'rotate(0deg)';
    document.getElementById('gear-1').style.transform = 'rotate(0deg)';
    document.getElementById('board-chassis').classList.remove('shift-mode-gap');
    document.getElementById('btn-shift-mode').classList.remove('active-mode');
    document.getElementById('shift-arrows-0').classList.remove('visible');
    document.getElementById('shift-arrows-1').classList.remove('visible');
    document.getElementById('battle-log').innerHTML =
      '<li class="log-system">新局开启：32 枚棋子全盘混洗暗置，请先手首翻定色。</li>';
    document.getElementById('gameover-modal').classList.add('hidden');
    document.getElementById('title-overlay').classList.add('hidden');
    clearTacticalSvg();
    clearGhosts();
    renderAll();
    SFX.playWoodClick(0.95, 0.22);
  }

  function bindEvents() {
    document.querySelectorAll('#mode-selector .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#mode-selector .seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        app.mode = btn.dataset.mode;
        document.getElementById('ai-tier-block').classList.toggle('disabled-block', app.mode === 'pvp');
        SFX.playWoodClick(1.2, 0.14);
      });
    });

    document.querySelectorAll('#ai-tier-selector .tier-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#ai-tier-selector .tier-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        app.aiTier = btn.dataset.tier;
        SFX.playWoodClick(1.25, 0.14);
      });
    });

    document.getElementById('btn-start-game').addEventListener('click', startNewGame);
    document.getElementById('btn-play-again').addEventListener('click', startNewGame);
    document.getElementById('btn-restart').addEventListener('click', startNewGame);

    const openMenu = () => {
      clearAiTimer();
      finishVictoryVideo();
      document.getElementById('gameover-modal').classList.add('hidden');
      renderCareerStrip();
      document.getElementById('title-overlay').classList.remove('hidden');
    };
    document.getElementById('btn-menu').addEventListener('click', openMenu);
    document.getElementById('btn-go-menu').addEventListener('click', openMenu);

    document.getElementById('btn-resign').addEventListener('click', () => {
      if (!app.state || app.state.winner !== null || app.busy) return;
      if (app.state.playerColors[0] === null) return;
      const loser = app.mode === 'pve' ? 0 : app.state.turn;
      app.state.winner = 1 - loser;
      app.state.winReason = `${R.colorName(app.state.playerColors[loser])}投子认负`;
      renderHUD();
      showGameOver(false);
    });

    const btnCcw = document.getElementById('btn-rot-ccw');
    const btnCw = document.getElementById('btn-rot-cw');
    btnCcw.addEventListener('mouseenter', () => {
      if (!btnCcw.disabled) showRotationGhost(app.state.turn, 'ccw');
    });
    btnCcw.addEventListener('mouseleave', clearGhosts);
    btnCcw.addEventListener('click', () => {
      if (!btnCcw.disabled) executeHumanAction({ type: 'rotate', tray: app.state.turn, dir: 'ccw' });
    });

    btnCw.addEventListener('mouseenter', () => {
      if (!btnCw.disabled) showRotationGhost(app.state.turn, 'cw');
    });
    btnCw.addEventListener('mouseleave', clearGhosts);
    btnCw.addEventListener('click', () => {
      if (!btnCw.disabled) executeHumanAction({ type: 'rotate', tray: app.state.turn, dir: 'cw' });
    });

    document.getElementById('btn-shift-mode').addEventListener('click', () => {
      if (document.getElementById('btn-shift-mode').disabled) return;
      SFX.playWoodClick(1.15, 0.14);
      setShiftMode(!app.shiftMode);
    });

    const btnSound = document.getElementById('btn-sound');
    btnSound.textContent = SFX.enabled ? '🔊' : '🔇';
    btnSound.addEventListener('click', () => {
      const on = SFX.toggle();
      btnSound.textContent = on ? '🔊' : '🔇';
    });

    const drawer = document.getElementById('side-drawer');
    document.getElementById('btn-drawer').addEventListener('click', () => {
      drawer.classList.toggle('open');
      SFX.playWoodClick(1.1, 0.12);
    });
    document.getElementById('btn-close-drawer').addEventListener('click', () => {
      drawer.classList.remove('open');
    });

    // 胜利视频事件
    const video = document.getElementById('victory-video');
    video.addEventListener('ended', finishVictoryVideo);
    video.addEventListener('error', finishVictoryVideo);
    document.getElementById('btn-skip-video').addEventListener('click', finishVictoryVideo);
    document.getElementById('btn-video-unmute').addEventListener('click', () => {
      video.muted = false;
      document.getElementById('btn-video-unmute').classList.add('hidden');
    });

    const ruleModal = document.getElementById('rulebook-modal');
    const openRules = () => {
      ruleModal.classList.remove('hidden');
      SFX.playWoodClick(1.15, 0.12);
    };
    document.getElementById('btn-rules').addEventListener('click', openRules);
    document.getElementById('btn-title-rules').addEventListener('click', openRules);
    document.getElementById('btn-close-rules').addEventListener('click', () => {
      ruleModal.classList.add('hidden');
    });
    ruleModal.addEventListener('click', e => {
      if (e.target === ruleModal) ruleModal.classList.add('hidden');
    });

    document.querySelectorAll('#rule-tabs .rule-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('#rule-tabs .rule-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('#rule-body .rule-pane').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        const target = document.querySelector(`#rule-body .rule-pane[data-pane="${tab.dataset.tab}"]`);
        if (target) target.classList.add('active');
      });
    });

    window.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (!ruleModal.classList.contains('hidden')) {
        ruleModal.classList.add('hidden');
      } else if (drawer.classList.contains('open')) {
        drawer.classList.remove('open');
      } else if (app.shiftMode) {
        setShiftMode(false);
      }
    });

    window.addEventListener('resize', () => {
      initWoodCanvases();
      resizeParticleCanvas();
      if (app.shiftMode && app.state) buildShiftArrows(app.state.turn);
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    initWoodCanvases();
    renderCareerStrip();
    bindEvents();
    app.state = R.createInitialState();
    renderAll();
  });
})();
