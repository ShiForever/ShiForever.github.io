/* =========================================================
   平移旋转棋 · 四阶公平 AI 引擎（绝不偷看暗子）
   入门 / 进阶 / 高手（2-ply Alpha-Beta）/ 宗师（3-ply 深度战术）
   ========================================================= */
(function () {
  const R = window.GameRules;

  const BASE_VAL = {
    7: 960, // 帅/将
    6: 540, // 仕/士
    5: 420, // 相/象
    4: 340, // 俥/车
    3: 240, // 傌/马
    2: 520, // 炮（4x8 跨中线极强）
    1: 165  // 兵/卒
  };

  // 基于纯公开信息，推算尚未翻开的暗子池构成（不偷看真实棋盘）
  function buildPublicUnknownPool(state) {
    const counts = {
      red: { 7: 1, 6: 2, 5: 2, 4: 2, 3: 2, 2: 2, 1: 5 },
      black: { 7: 1, 6: 2, 5: 2, 4: 2, 3: 2, 2: 2, 1: 5 }
    };
    for (let r = 0; r < R.ROWS; r++) {
      for (let c = 0; c < R.COLS; c++) {
        const p = state.board[r][c];
        if (p && p.revealed) counts[p.color][p.rank]--;
      }
    }
    for (const p of state.captured.red) counts.red[p.rank]--;
    for (const p of state.captured.black) counts.black[p.rank]--;

    let redTotal = 0;
    let blackTotal = 0;
    for (let rk = 1; rk <= 7; rk++) {
      counts.red[rk] = Math.max(0, counts.red[rk]);
      counts.black[rk] = Math.max(0, counts.black[rk]);
      redTotal += counts.red[rk];
      blackTotal += counts.black[rk];
    }
    return { counts, total: redTotal + blackTotal, redTotal, blackTotal };
  }

  function pieceValue(piece, enemyGenAlive) {
    if (piece.rank === 1 && enemyGenAlive) return 315;
    return BASE_VAL[piece.rank] || 150;
  }

  // 静态局面评估（从 aiPlayer 视角，严格仅使用公开信息）
  function evaluateState(state, aiPlayer, isMaster) {
    if (state.winner === aiPlayer) return 50000 - state.ply;
    if (state.winner === 1 - aiPlayer) return -50000 + state.ply;
    if (state.winner === 'draw') return 0;

    const myColor = state.playerColors[aiPlayer];
    const oppColor = state.playerColors[1 - aiPlayer];
    if (!myColor) return 0;

    let myGenAlive = false;
    let oppGenAlive = false;
    const myRevealed = [];
    const oppRevealed = [];

    for (let r = 0; r < R.ROWS; r++) {
      for (let c = 0; c < R.COLS; c++) {
        const p = state.board[r][c];
        if (!p || !p.revealed) continue;
        if (p.color === myColor) {
          myRevealed.push({ p, r, c });
          if (p.rank === 7) myGenAlive = true;
        } else {
          oppRevealed.push({ p, r, c });
          if (p.rank === 7) oppGenAlive = true;
        }
      }
    }

    const pool = buildPublicUnknownPool(state);
    if (pool.counts[myColor][7] > 0) myGenAlive = true;
    if (pool.counts[oppColor][7] > 0) oppGenAlive = true;

    let score = 0;

    // 1. 公开明子子力 + 阵位
    for (const { p, c } of myRevealed) {
      let val = pieceValue(p, oppGenAlive);
      if (c === 3 || c === 4) val += 14;
      score += val;
    }
    for (const { p, c } of oppRevealed) {
      let val = pieceValue(p, myGenAlive);
      if (c === 3 || c === 4) val += 14;
      score -= val;
    }

    // 2. 暗子残存数量差（基于公开阵亡差推算）
    const myHidden = myColor === 'red' ? pool.redTotal : pool.blackTotal;
    const oppHidden = oppColor === 'red' ? pool.redTotal : pool.blackTotal;
    score += (myHidden - oppHidden) * 260;

    // 3. 战术威胁、炮架与残局追击距离引导（大幅降低无效拉锯和棋率）
    const weight = isMaster ? 1.05 : 0.72;
    const endgameFactor = pool.total <= 6 ? 1.8 : 1.0;

    for (const { p, r, c } of myRevealed) {
      if (p.rank === 2) {
        const targets = R.getCannonTargets(state.board, r, c, myColor);
        for (const t of targets) {
          if (t.kind === 'capture') {
            const tp = state.board[t.to[0]][t.to[1]];
            score += pieceValue(tp, myGenAlive) * 0.4 * weight;
          } else if (pool.total > 0) {
            const hitRate = oppHidden / pool.total;
            if (hitRate > 0.56) score += 72 * hitRate * weight;
          }
        }
      } else {
        let bestPursuit = 0;
        for (const { p: op, r: or, c: oc } of oppRevealed) {
          const dist = Math.abs(r - or) + Math.abs(c - oc);
          const iCanEat = R.canRegularCapture(p, op);
          const oppCanEat = op.rank !== 2 && R.canRegularCapture(op, p);

          if (dist === 1) {
            if (iCanEat) score += pieceValue(op, myGenAlive) * 0.28 * weight;
            if (oppCanEat) score -= pieceValue(p, oppGenAlive) * 0.34 * weight;
          } else if (iCanEat && !oppCanEat) {
            // 主动逼近可吃敌子（残局权重加倍，防止 60 步拖和）
            const mult = p.rank === 1 && op.rank === 7 ? 24 : isMaster ? 13 : 9;
            const pursuit = Math.max(0, 8 - dist) * mult * endgameFactor;
            if (pursuit > bestPursuit) bestPursuit = pursuit;
          } else if (isMaster && oppCanEat && !iCanEat && dist <= 3) {
            // 宗师：高价值弱势子（尤其帅/将遇卒）保持安全距离
            const evade = p.rank === 7 && op.rank === 1 ? 26 : 9;
            score -= (4 - dist) * evade;
          }
        }
        score += bestPursuit;
      }
    }

    // 对手炮威胁惩罚
    for (const { p, r, c } of oppRevealed) {
      if (p.rank === 2) {
        const targets = R.getCannonTargets(state.board, r, c, oppColor);
        for (const t of targets) {
          if (t.kind === 'capture') {
            const tp = state.board[t.to[0]][t.to[1]];
            score -= pieceValue(tp, oppGenAlive) * 0.45 * weight;
          }
        }
      }
    }

    // 4. 冷却节奏价值 + 残局压制逼近奖励
    if (isMaster) {
      if (state.cooldown[aiPlayer] === 0) score += 26;
      if (state.cooldown[1 - aiPlayer] === 0) score -= 22;
      // 当接近无进度和棋且己方占优时，鼓励主动打破僵局
      if (state.noProgressPlies > 20 && score > 120) {
        score -= (state.noProgressPlies - 20) * 6;
      }
    }

    return score;
  }

  // 纯公开概率计算「盲打」期望得分（绝不偷看暗子）
  function blindActionExpectedBonus(state, action, actor) {
    const pool = buildPublicUnknownPool(state);
    if (pool.total === 0) return -50;
    const myColor = state.playerColors[actor];
    const oppColor = state.playerColors[1 - actor];
    const attacker = state.board[action.from[0]][action.from[1]];
    const oppHidden = oppColor === 'red' ? pool.redTotal : pool.blackTotal;
    const allyHidden = myColor === 'red' ? pool.redTotal : pool.blackTotal;

    if (action.isCannonShot) {
      const pHit = oppHidden / pool.total;
      const pBackfire = allyHidden / pool.total;
      return pHit * 420 - pBackfire * 560;
    }

    let winVal = 0;
    let loseProb = 0;
    for (let rk = 1; rk <= 7; rk++) {
      const cnt = pool.counts[oppColor][rk];
      if (!cnt) continue;
      const prob = cnt / pool.total;
      const dummyTarget = { rank: rk, color: oppColor };
      if (R.canRegularCapture(attacker, dummyTarget)) {
        winVal += prob * (BASE_VAL[rk] + 60);
      } else {
        loseProb += prob;
      }
    }
    const safeProb = allyHidden / pool.total;
    const selfCost = BASE_VAL[attacker.rank] + 40;
    return winVal + safeProb * 25 - loseProb * selfCost;
  }

  function scoreAction1Ply(state, action, aiPlayer, isMaster, baseEval) {
    if (action.type === 'flip') {
      let bonus = 16 + Math.random() * 6;
      if (action.c === 3 || action.c === 4) bonus += 8;
      return baseEval + bonus;
    }

    if (action.type === 'move' && action.kind === 'blind') {
      return baseEval + blindActionExpectedBonus(state, action, aiPlayer);
    }

    const next = R.cloneState(state);
    R.applyAction(next, action);
    let sc = evaluateState(next, aiPlayer, isMaster);

    // 抑制无实际战术收益的机关空转（修复进阶 AI 反复空转的问题）
    if ((action.type === 'rotate' || action.type === 'shift') && sc <= baseEval + 18) {
      sc -= 48;
    }
    return sc;
  }

  // Alpha-Beta 搜索（高手 2-ply，宗师 3-ply）
  function minimax(state, depth, alpha, beta, maximizingPlayer, aiPlayer, isMaster) {
    if (depth === 0 || state.winner !== null) {
      return evaluateState(state, aiPlayer, isMaster);
    }

    const actions = R.getAllLegalActions(state);
    if (actions.length === 0) return evaluateState(state, aiPlayer, isMaster);

    const detActions = [];
    let flipAdded = 0;
    for (const a of actions) {
      if (a.type === 'flip') {
        if (flipAdded < 1) {
          detActions.push(a);
          flipAdded++;
        }
      } else if (a.type === 'move' && a.kind === 'blind') {
        continue;
      } else {
        detActions.push(a);
      }
    }

    if (detActions.length === 0) return evaluateState(state, aiPlayer, isMaster);

    // 走法排序：明吃 > 炮击 > 普通步 > 旋转 > 平移，大幅提升 Alpha-Beta 剪枝率
    detActions.sort((a, b) => {
      const rankOf = act => {
        if (act.type === 'move' && act.kind === 'capture') return act.isCannonShot ? 4 : 3;
        if (act.type === 'move') return 2;
        if (act.type === 'rotate') return 1;
        return 0;
      };
      return rankOf(b) - rankOf(a);
    });

    const limit = isMaster ? (depth >= 2 ? 12 : 10) : 14;
    const subset = detActions.slice(0, limit);

    if (maximizingPlayer) {
      let best = -Infinity;
      for (const a of subset) {
        let val;
        if (a.type === 'flip') {
          val = evaluateState(state, aiPlayer, isMaster) + 14;
        } else {
          const ns = R.cloneState(state);
          R.applyAction(ns, a);
          val = minimax(ns, depth - 1, alpha, beta, false, aiPlayer, isMaster);
        }
        if (val > best) best = val;
        if (val > alpha) alpha = val;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const a of subset) {
        let val;
        if (a.type === 'flip') {
          val = evaluateState(state, aiPlayer, isMaster) - 14;
        } else {
          const ns = R.cloneState(state);
          R.applyAction(ns, a);
          val = minimax(ns, depth - 1, alpha, beta, true, aiPlayer, isMaster);
        }
        if (val < best) best = val;
        if (val < beta) beta = val;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function chooseAction(state, tier = 'normal') {
    const aiPlayer = state.turn;
    const actions = R.getAllLegalActions(state);
    if (actions.length === 0) return null;

    // 首翻定色阶段：随机选一个中腹位置翻开
    if (state.playerColors[0] === null) {
      const centerFlips = actions.filter(a => a.c >= 2 && a.c <= 5);
      const list = centerFlips.length ? centerFlips : actions;
      return list[Math.floor(Math.random() * list.length)];
    }

    const isMaster = tier === 'master';
    const baseEval = evaluateState(state, aiPlayer, isMaster);

    // 1. 入门（Easy）：偏好明吃与翻棋，带随机失误，极少用机关
    if (tier === 'easy') {
      const scored = actions.map(a => {
        let s = scoreAction1Ply(state, a, aiPlayer, false, baseEval);
        if (a.type === 'rotate' || a.type === 'shift') s -= 130;
        s += (Math.random() - 0.5) * 280;
        return { a, s };
      });
      scored.sort((x, y) => y.s - x.s);
      const topN = Math.min(3, scored.length);
      return scored[Math.floor(Math.random() * topN)].a;
    }

    // 2. 进阶（Normal）：完整 1-ply 战术评估 + 抑制无效机关空转
    if (tier === 'normal') {
      const scored = actions.map(a => ({
        a,
        s: scoreAction1Ply(state, a, aiPlayer, false, baseEval) + (Math.random() - 0.5) * 20
      }));
      scored.sort((x, y) => y.s - x.s);
      return scored[0].a;
    }

    // 3. 高手（Hard：2-ply） & 4. 宗师（Master：3-ply 机关连招深度前瞻）
    const prelim = actions.map(a => ({
      a,
      p: scoreAction1Ply(state, a, aiPlayer, isMaster, baseEval)
    }));
    prelim.sort((x, y) => y.p - x.p);

    const candidates = [];
    const seen = new Set();
    const pushCand = item => {
      const key = JSON.stringify(item.a);
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push(item.a);
      }
    };

    const topK = isMaster ? 14 : 11;
    for (let i = 0; i < Math.min(topK, prelim.length); i++) pushCand(prelim[i]);

    // 保留所有旋转与代表性平移，让 3-ply 宗师能够算出“先机关设伏 → 下步绝杀”
    let shiftCount = 0;
    for (const item of prelim) {
      if (item.a.type === 'rotate') pushCand(item);
      else if (item.a.type === 'shift' && shiftCount < (isMaster ? 6 : 4)) {
        pushCand(item);
        shiftCount++;
      }
    }

    const searchDepth = isMaster ? 2 : 1; // 宗师：己方 -> 对手 -> 己方（完整 3-ply）
    let bestAction = candidates[0];
    let bestScore = -Infinity;

    for (const a of candidates) {
      let score;
      if (a.type === 'flip') {
        score = baseEval + 18 + (Math.random() - 0.5) * 8;
      } else if (a.type === 'move' && a.kind === 'blind') {
        score = baseEval + blindActionExpectedBonus(state, a, aiPlayer);
      } else {
        const ns = R.cloneState(state);
        R.applyAction(ns, a);
        score = minimax(ns, searchDepth, -Infinity, Infinity, false, aiPlayer, isMaster);
        if ((a.type === 'rotate' || a.type === 'shift') && score <= baseEval + 20) {
          score -= 42;
        }
      }
      score += (Math.random() - 0.5) * (isMaster ? 3 : 10);
      if (score > bestScore) {
        bestScore = score;
        bestAction = a;
      }
    }

    return bestAction;
  }

  window.ChessAI = { chooseAction };
})();
