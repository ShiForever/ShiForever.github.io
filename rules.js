/* =========================================================
   平移旋转棋 · 核心规则与状态引擎 (纯逻辑、可克隆)
   ========================================================= */
(function () {
  const ROWS = 4;
  const COLS = 8;
  const COL_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  // 红黑统一显示「炮」
  const PIECE_SPECS = [
    { rank: 7, red: '帅', black: '将', count: 1 },
    { rank: 6, red: '仕', black: '士', count: 2 },
    { rank: 5, red: '相', black: '象', count: 2 },
    { rank: 4, red: '俥', black: '车', count: 2 },
    { rank: 3, red: '傌', black: '马', count: 2 },
    { rank: 2, red: '炮', black: '炮', count: 2 },
    { rank: 1, red: '兵', black: '卒', count: 5 }
  ];

  const DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  function coordLabel(r, c) {
    return `${COL_NAMES[c]}${r + 1}`;
  }

  function colorName(color) {
    return color === 'red' ? '红方' : '黑方';
  }

  function trayColRange(tray) {
    return tray === 0 ? [0, 3] : [4, 7];
  }

  function createInitialState() {
    const pool = [];
    let uid = 1;
    for (const spec of PIECE_SPECS) {
      for (let i = 0; i < spec.count; i++) {
        pool.push({ id: uid++, color: 'red', rank: spec.rank, label: spec.red, revealed: false });
        pool.push({ id: uid++, color: 'black', rank: spec.rank, label: spec.black, revealed: false });
      }
    }
    // Fisher-Yates 全盘 32 格完全随机混洗
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const board = [];
    let idx = 0;
    for (let r = 0; r < ROWS; r++) {
      const row = [];
      for (let c = 0; c < COLS; c++) {
        row.push(pool[idx++]);
      }
      board.push(row);
    }

    return {
      board,
      turn: 0, // 0 = 先手（左盘 A-D），1 = 后手（右盘 E-H）
      playerColors: [null, null], // 首翻定色
      cooldown: [0, 0], // 旋转与平移共享 1 回合冷却
      ply: 0,
      noProgressPlies: 0,
      captured: { red: [], black: [] },
      winner: null, // 0, 1, 'draw', or null
      winReason: '',
      lastHighlight: null, // { from: [r,c] | null, to: [r,c] | null }
      stats: {
        captures: 0,
        blindEngagements: 0,
        blindCannonKills: 0,
        mechanismsUsed: 0,
        pawnKillsGeneral: false
      }
    };
  }

  function cloneState(s) {
    return {
      board: s.board.map(row => row.map(p => (p ? { ...p } : null))),
      turn: s.turn,
      playerColors: [s.playerColors[0], s.playerColors[1]],
      cooldown: [s.cooldown[0], s.cooldown[1]],
      ply: s.ply,
      noProgressPlies: s.noProgressPlies,
      captured: {
        red: s.captured.red.map(p => ({ ...p })),
        black: s.captured.black.map(p => ({ ...p }))
      },
      winner: s.winner,
      winReason: s.winReason,
      lastHighlight: s.lastHighlight
        ? {
            from: s.lastHighlight.from ? [...s.lastHighlight.from] : null,
            to: s.lastHighlight.to ? [...s.lastHighlight.to] : null
          }
        : null,
      stats: { ...s.stats }
    };
  }

  // 普通棋子吃子判定（不含炮）
  function canRegularCapture(attacker, target) {
    if (attacker.rank === 1) {
      return target.rank === 1 || target.rank === 7;
    }
    if (attacker.rank === 7) {
      return target.rank !== 1;
    }
    return attacker.rank >= target.rank;
  }

  // 炮隔恰一子（不限颜色/明暗）扫描全盘 4x8 直线目标
  function getCannonTargets(board, r, c, myColor) {
    const results = [];
    for (const [dr, dc] of DIRS) {
      let nr = r + dr;
      let nc = c + dc;
      let screen = null;
      while (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
        const cell = board[nr][nc];
        if (cell) {
          if (!screen) {
            screen = [nr, nc];
          } else {
            if (!cell.revealed) {
              results.push({ to: [nr, nc], kind: 'blind', screen });
            } else if (cell.color !== myColor) {
              results.push({ to: [nr, nc], kind: 'capture', screen });
            }
            break;
          }
        }
        nr += dr;
        nc += dc;
      }
    }
    return results;
  }

  function getPieceMoves(state, r, c) {
    const piece = state.board[r][c];
    const myColor = state.playerColors[state.turn];
    if (!piece || !piece.revealed || !myColor || piece.color !== myColor) return [];

    const moves = [];
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
      const target = state.board[nr][nc];
      if (!target) {
        moves.push({ type: 'move', from: [r, c], to: [nr, nc], kind: 'step' });
      } else if (piece.rank !== 2) {
        if (!target.revealed) {
          moves.push({ type: 'move', from: [r, c], to: [nr, nc], kind: 'blind' });
        } else if (target.color !== myColor && canRegularCapture(piece, target)) {
          moves.push({ type: 'move', from: [r, c], to: [nr, nc], kind: 'capture' });
        }
      }
    }

    if (piece.rank === 2) {
      const shots = getCannonTargets(state.board, r, c, myColor);
      for (const s of shots) {
        moves.push({
          type: 'move',
          from: [r, c],
          to: s.to,
          kind: s.kind,
          isCannonShot: true,
          screen: s.screen
        });
      }
    }
    return moves;
  }

  function trayHasAnyPiece(board, tray) {
    const [c0, c1] = trayColRange(tray);
    for (let r = 0; r < ROWS; r++) {
      for (let c = c0; c <= c1; c++) {
        if (board[r][c]) return true;
      }
    }
    return false;
  }

  function isRowNonEmpty(board, tray, row) {
    const [c0, c1] = trayColRange(tray);
    for (let c = c0; c <= c1; c++) {
      if (board[row][c]) return true;
    }
    return false;
  }

  function isColNonEmpty(board, tray, localCol) {
    const c = tray * 4 + localCol;
    for (let r = 0; r < ROWS; r++) {
      if (board[r][c]) return true;
    }
    return false;
  }

  function canUseMechanism(state, player = state.turn) {
    return (
      state.winner === null &&
      state.playerColors[0] !== null &&
      state.cooldown[player] === 0 &&
      trayHasAnyPiece(state.board, player)
    );
  }

  function getAllLegalActions(state) {
    if (state.winner !== null) return [];
    const actions = [];

    // 1. 翻开任意暗子
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = state.board[r][c];
        if (p && !p.revealed) {
          actions.push({ type: 'flip', r, c });
        }
      }
    }

    // 首翻定色前只能翻暗子
    if (state.playerColors[0] === null) return actions;

    // 2. 己方明子走子/吃子/盲打
    const myColor = state.playerColors[state.turn];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = state.board[r][c];
        if (p && p.revealed && p.color === myColor) {
          const ms = getPieceMoves(state, r, c);
          for (const m of ms) actions.push(m);
        }
      }
    }

    // 3. 己方机关盘操作（共享 1 回合冷却）
    if (canUseMechanism(state, state.turn)) {
      const tray = state.turn;
      actions.push({ type: 'rotate', tray, dir: 'cw' });
      actions.push({ type: 'rotate', tray, dir: 'ccw' });

      for (let row = 0; row < ROWS; row++) {
        if (isRowNonEmpty(state.board, tray, row)) {
          actions.push({ type: 'shift', tray, axis: 'row', index: row, dir: -1 });
          actions.push({ type: 'shift', tray, axis: 'row', index: row, dir: 1 });
        }
      }
      for (let lc = 0; lc < 4; lc++) {
        if (isColNonEmpty(state.board, tray, lc)) {
          actions.push({ type: 'shift', tray, axis: 'col', index: lc, dir: -1 });
          actions.push({ type: 'shift', tray, axis: 'col', index: lc, dir: 1 });
        }
      }
    }

    return actions;
  }

  function countPiecesByColor(board) {
    let red = 0;
    let black = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (p) {
          if (p.color === 'red') red++;
          else black++;
        }
      }
    }
    return { red, black };
  }

  // 纯公开信息暗子情报计算（不作弊）
  function getIntel(state, perspectivePlayer) {
    let totalHidden = 0;
    let revealedRed = 0;
    let revealedBlack = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = state.board[r][c];
        if (!p) continue;
        if (!p.revealed) totalHidden++;
        else if (p.color === 'red') revealedRed++;
        else revealedBlack++;
      }
    }
    const hiddenRed = 16 - revealedRed - state.captured.red.length;
    const hiddenBlack = 16 - revealedBlack - state.captured.black.length;

    const myColor = state.playerColors[perspectivePlayer];
    if (!myColor) {
      return {
        totalHidden,
        enemyHidden: null,
        allyHidden: null,
        blindCannonHitRate: null,
        hiddenRed,
        hiddenBlack
      };
    }

    const allyHidden = myColor === 'red' ? hiddenRed : hiddenBlack;
    const enemyHidden = myColor === 'red' ? hiddenBlack : hiddenRed;
    const blindCannonHitRate = totalHidden > 0 ? enemyHidden / totalHidden : 0;

    return {
      totalHidden,
      enemyHidden,
      allyHidden,
      blindCannonHitRate,
      hiddenRed,
      hiddenBlack
    };
  }

  // 计算旋转后的目标坐标（用于 UI 幽灵预览与逻辑执行）
  function mapRotateCell(r, localCol, dir) {
    if (dir === 'cw') {
      return [localCol, 3 - r];
    }
    return [3 - localCol, r];
  }

  // 计算循环平移后的目标坐标
  function mapShiftCell(r, localCol, axis, index, dir) {
    if (axis === 'row' && r === index) {
      return [r, (localCol + dir + 4) % 4];
    }
    if (axis === 'col' && localCol === index) {
      return [(r + dir + 4) % 4, localCol];
    }
    return [r, localCol];
  }

  // 判定「绝对子力压制」直接判胜（敌方暗子归零、敌方场上全明且无反制手段时立即生效）
  function checkAbsoluteDominance(state) {
    const revealedByColor = { red: [], black: [] };
    let totalPieces = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = state.board[r][c];
        if (!p) continue;
        totalPieces++;
        if (p.revealed) revealedByColor[p.color].push(p);
      }
    }

    const hiddenCount = {
      red: 16 - revealedByColor.red.length - state.captured.red.length,
      black: 16 - revealedByColor.black.length - state.captured.black.length
    };

    for (let winner = 0; winner < 2; winner++) {
      const winColor = state.playerColors[winner];
      const loseColor = state.playerColors[1 - winner];
      if (!winColor || !loseColor) continue;

      // 败方残存暗子必须归零（敌暗 = 0，纯公开信息，绝不泄露暗子身份）
      if (hiddenCount[loseColor] > 0) continue;

      const winPieces = revealedByColor[winColor];
      const losePieces = revealedByColor[loseColor];
      if (winPieces.length === 0 || losePieces.length === 0) continue;

      // 若败方有有效「炮」（全盘至少 3 子时炮才能隔子打子），则未构成绝对压制
      const loseHasActiveCannon = totalPieces >= 3 && losePieces.some(p => p.rank === 2);
      if (loseHasActiveCannon) continue;

      const loseMaxRank = Math.max(...losePieces.map(p => p.rank));
      const loseHasPawn = losePieces.some(p => p.rank === 1);

      const invincible = winPieces.find(p => {
        if (p.rank <= loseMaxRank) return false;
        if (p.rank === 2) return false;
        if (p.rank === 7 && loseHasPawn) return false;
        return losePieces.every(lp => canRegularCapture(p, lp));
      });

      if (invincible) {
        const loseMaxPiece = losePieces.find(p => p.rank === loseMaxRank);
        return {
          winner,
          reason: `绝对子力压制：${colorName(loseColor)}已无暗子，${colorName(winColor)}【${invincible.label}】高于对手最大子【${loseMaxPiece.label}】且无炮反制，直接判胜`
        };
      }
    }
    return null;
  }

  function applyAction(state, action) {
    const actor = state.turn;
    let actorColor = state.playerColors[actor];
    const event = {
      actor,
      actorColor,
      type: action.type,
      outcome: 'normal',
      logText: '',
      floatText: '',
      floatType: '',
      floatCell: null,
      assignedColors: false,
      shake: false
    };

    let madeProgress = false;
    let usedMechanism = false;

    if (action.type === 'flip') {
      const p = state.board[action.r][action.c];
      p.revealed = true;
      madeProgress = true;
      state.lastHighlight = { from: null, to: [action.r, action.c] };
      event.floatCell = [action.r, action.c];

      if (state.playerColors[0] === null) {
        state.playerColors[0] = p.color;
        state.playerColors[1] = p.color === 'red' ? 'black' : 'red';
        actorColor = p.color;
        event.actorColor = actorColor;
        event.assignedColors = true;
        event.logText = `首翻 ${coordLabel(action.r, action.c)} 现【${p.label}】→ 先手执${colorName(p.color)}，双盘机关解锁`;
        event.floatText = `定色：先手执${p.color === 'red' ? '红' : '黑'}`;
        event.floatType = 'ft-mech';
      } else {
        event.logText = `${colorName(actorColor)} 翻开 ${coordLabel(action.r, action.c)} →【${p.color === 'red' ? '红' : '黑'}${p.label}】`;
      }
    } else if (action.type === 'move') {
      const [fr, fc] = action.from;
      const [tr, tc] = action.to;
      const attacker = state.board[fr][fc];
      const target = state.board[tr][tc];
      state.lastHighlight = { from: [fr, fc], to: [tr, tc] };
      event.floatCell = [tr, tc];

      if (!target) {
        // 普通空格移动
        state.board[tr][tc] = attacker;
        state.board[fr][fc] = null;
        event.outcome = 'step';
        event.logText = `${colorName(actorColor)}【${attacker.label}】${coordLabel(fr, fc)} → ${coordLabel(tr, tc)}`;
      } else if (target.revealed) {
        // 明子吃子
        madeProgress = true;
        state.stats.captures++;
        if (attacker.rank === 1 && target.rank === 7) state.stats.pawnKillsGeneral = true;
        state.captured[target.color].push(target);
        state.board[tr][tc] = attacker;
        state.board[fr][fc] = null;
        event.outcome = action.isCannonShot ? 'cannon-kill' : 'capture';
        event.shake = action.isCannonShot || target.rank >= 6;
        event.floatText = action.isCannonShot ? `炮轰【${target.label}】` : `吃【${target.label}】`;
        event.floatType = 'ft-kill';
        event.logText = `${colorName(actorColor)}【${attacker.label}】${coordLabel(fr, fc)} ${action.isCannonShot ? '隔子炮击' : '吃'} ${coordLabel(tr, tc)}【${target.label}】`;
      } else {
        // 盲打暗子！立即翻开结算
        target.revealed = true;
        madeProgress = true;
        state.stats.blindEngagements++;

        if (action.isCannonShot) {
          // 炮隔子盲打
          if (target.color !== attacker.color) {
            state.stats.captures++;
            state.stats.blindCannonKills++;
            state.captured[target.color].push(target);
            state.board[tr][tc] = attacker;
            state.board[fr][fc] = null;
            event.outcome = 'blind-cannon-kill';
            event.shake = true;
            event.floatText = `盲炮斩【${target.label}】!`;
            event.floatType = 'ft-boom';
            event.logText = `${colorName(actorColor)}【炮】${coordLabel(fr, fc)} 盲射 ${coordLabel(tr, tc)} → 击杀敌方【${target.label}】！`;
          } else {
            // 误伤友军 → 炮自身暴毙
            state.captured[attacker.color].push(attacker);
            state.board[fr][fc] = null;
            event.outcome = 'blind-cannon-backfire';
            event.shake = true;
            event.floatCell = [fr, fc];
            event.floatText = `误伤友军 · 炮暴毙!`;
            event.floatType = 'ft-boom';
            event.logText = `${colorName(actorColor)}【炮】${coordLabel(fr, fc)} 盲射 ${coordLabel(tr, tc)} 误中友军【${target.label}】，炮自身暴毙！`;
          }
        } else {
          // 普通棋子相邻盲打
          if (target.color === attacker.color) {
            // 安全翻开：友军翻明，攻击方退回原位
            event.outcome = 'blind-safe';
            event.floatText = `安全翻开【${target.label}】`;
            event.floatType = 'ft-safe';
            event.logText = `${colorName(actorColor)}【${attacker.label}】盲探 ${coordLabel(tr, tc)} → 友军【${target.label}】安全翻开`;
          } else if (canRegularCapture(attacker, target)) {
            state.stats.captures++;
            if (attacker.rank === 1 && target.rank === 7) state.stats.pawnKillsGeneral = true;
            state.captured[target.color].push(target);
            state.board[tr][tc] = attacker;
            state.board[fr][fc] = null;
            event.outcome = 'blind-kill';
            event.shake = true;
            event.floatText = `盲杀【${target.label}】!`;
            event.floatType = 'ft-kill';
            event.logText = `${colorName(actorColor)}【${attacker.label}】${coordLabel(fr, fc)} 盲打 ${coordLabel(tr, tc)} → 斩杀【${target.label}】！`;
          } else {
            // 等级不足或帅撞卒 → 攻击方暴毙
            state.captured[attacker.color].push(attacker);
            state.board[fr][fc] = null;
            event.outcome = 'blind-self-destruct';
            event.shake = true;
            event.floatCell = [fr, fc];
            event.floatText = `撞【${target.label}】暴毙!`;
            event.floatType = 'ft-boom';
            event.logText = `${colorName(actorColor)}【${attacker.label}】盲撞 ${coordLabel(tr, tc)} 敌方【${target.label}】，当场暴毙！`;
          }
        }
      }
    } else if (action.type === 'rotate') {
      usedMechanism = true;
      state.stats.mechanismsUsed++;
      const tray = action.tray;
      const offset = tray * 4;
      const temp = Array.from({ length: 4 }, () => Array(4).fill(null));
      for (let r = 0; r < 4; r++) {
        for (let lc = 0; lc < 4; lc++) {
          const [nr, nlc] = mapRotateCell(r, lc, action.dir);
          temp[nr][nlc] = state.board[r][offset + lc];
        }
      }
      for (let r = 0; r < 4; r++) {
        for (let lc = 0; lc < 4; lc++) {
          state.board[r][offset + lc] = temp[r][lc];
        }
      }
      state.lastHighlight = null;
      event.outcome = 'rotate';
      event.floatCell = [1.5, offset + 1.5];
      event.floatText = action.dir === 'cw' ? '顺时针旋转 90°' : '逆时针旋转 90°';
      event.floatType = 'ft-mech';
      event.logText = `${colorName(actorColor)} 发动${tray === 0 ? '左盘' : '右盘'}${action.dir === 'cw' ? '顺时针' : '逆时针'}旋转 90°（机关冷却 1 回合）`;
    } else if (action.type === 'shift') {
      usedMechanism = true;
      state.stats.mechanismsUsed++;
      const tray = action.tray;
      const offset = tray * 4;
      if (action.axis === 'row') {
        const r = action.index;
        const copy = [0, 1, 2, 3].map(lc => state.board[r][offset + lc]);
        for (let lc = 0; lc < 4; lc++) {
          const nlc = (lc + action.dir + 4) % 4;
          state.board[r][offset + nlc] = copy[lc];
        }
        event.floatCell = [r, offset + 1.5];
        event.floatText = `第 ${r + 1} 行${action.dir === 1 ? '右' : '左'}移`;
        event.logText = `${colorName(actorColor)} 将${tray === 0 ? '左盘' : '右盘'}第 ${r + 1} 行循环${action.dir === 1 ? '右' : '左'}移（机关冷却 1 回合）`;
      } else {
        const lc = action.index;
        const c = offset + lc;
        const copy = [0, 1, 2, 3].map(r => state.board[r][c]);
        for (let r = 0; r < 4; r++) {
          const nr = (r + action.dir + 4) % 4;
          state.board[nr][c] = copy[r];
        }
        event.floatCell = [1.5, c];
        event.floatText = `${COL_NAMES[c]} 列${action.dir === 1 ? '下' : '上'}移`;
        event.logText = `${colorName(actorColor)} 将${tray === 0 ? '左盘' : '右盘'} ${COL_NAMES[c]} 列循环${action.dir === 1 ? '下' : '上'}移（机关冷却 1 回合）`;
      }
      state.lastHighlight = null;
      event.outcome = 'shift';
      event.floatType = 'ft-mech';
    }

    // 共享 1 回合机关冷却更新
    if (usedMechanism) {
      state.cooldown[actor] = 1;
    } else if (state.cooldown[actor] > 0) {
      state.cooldown[actor] = 0;
    }

    state.ply++;
    state.noProgressPlies = madeProgress ? 0 : state.noProgressPlies + 1;
    state.turn = 1 - actor;

    // 终局判定
    if (state.playerColors[0] !== null) {
      const counts = countPiecesByColor(state.board);
      const p0Count = counts[state.playerColors[0]];
      const p1Count = counts[state.playerColors[1]];

      if (p0Count === 0 && p1Count === 0) {
        state.winner = 'draw';
        state.winReason = '双方同归于尽，握手言和';
      } else if (p0Count === 0) {
        state.winner = 1;
        state.winReason = `${colorName(state.playerColors[0])}全军覆没`;
      } else if (p1Count === 0) {
        state.winner = 0;
        state.winReason = `${colorName(state.playerColors[1])}全军覆没`;
      } else {
        const dom = checkAbsoluteDominance(state);
        if (dom) {
          state.winner = dom.winner;
          state.winReason = dom.reason;
        } else if (state.noProgressPlies >= 60) {
          state.winner = 'draw';
          state.winReason = '连续 60 步无翻棋与吃子，按规判和';
        } else {
          const nextMoves = getAllLegalActions(state);
          if (nextMoves.length === 0) {
            state.winner = actor;
            state.winReason = `${colorName(state.playerColors[state.turn])}无合法步法（困毙）`;
          }
        }
      }
    }

    return event;
  }

  window.GameRules = {
    ROWS,
    COLS,
    COL_NAMES,
    PIECE_SPECS,
    coordLabel,
    colorName,
    trayColRange,
    createInitialState,
    cloneState,
    canRegularCapture,
    getCannonTargets,
    getPieceMoves,
    trayHasAnyPiece,
    isRowNonEmpty,
    isColNonEmpty,
    canUseMechanism,
    getAllLegalActions,
    countPiecesByColor,
    getIntel,
    mapRotateCell,
    mapShiftCell,
    checkAbsoluteDominance,
    applyAction
  };
})();
