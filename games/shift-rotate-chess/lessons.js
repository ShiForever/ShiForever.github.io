/* Small, fully public positions. Goals are predicates, not hard-coded inputs. */
(function(root){
 const R=root.GameRules;
 const lessons=[
  {name:'小卒过河',goal:'只走一步，用红兵吃掉黑将。',hint:'兵可以吃将。选中 D2 的兵，再点 E2 的将。',why:'兵和卒是将帅的克星。即使隔着双盘的接缝，左右两格依然相邻。',
   pieces:{D2:1,A4:3,E2:-7,G3:-4,F1:-1},
   won:(s,a)=>a.kind==='capture'&&s.board[1][4]?.rank===1&&s.captured.black.some(p=>p.rank===7)},
  {name:'隔岸借炮',goal:'平移一次，让红炮隔一子瞄准黑将。',hint:'选「平移」，点 C1，再向下推。黑马也可以当炮架。',why:'炮架不限颜色。把黑马推至第二行，就能隔着它瞄准另一盘的将。',
   pieces:{A2:2,C1:-3,G2:-7,H4:-1,B4:1},
   won:(s,a)=>a.type==='shift'&&hits(s,0).some(x=>x.isCannonShot&&x.to[1]===6&&x.to[0]===1)},
  {name:'转危为安',goal:'旋转左盘，让帅脱离卒的威胁，同时逼近并能吃黑车。',hint:'D1 的帅顺时针旋转后到 D4，正好与 E4 的车相邻。',why:'你可以把自己的帅从对手的卒旁边转走。对面棋盘上的棋子仍在原地。',
   pieces:{D1:7,B3:1,A3:-3,E1:-1,E4:-4,G3:-6,H1:3},
   won:(s,a)=>a.type==='rotate'&&hits(s,0).some(x=>s.board[x.from[0]][x.from[1]].rank===7&&s.board[x.to[0]][x.to[1]].rank===4)&&!hits(s,1).some(x=>s.board[x.to[0]][x.to[1]].rank===7)}
 ];
 function hits(s,turn){
   return R.getAllLegalActions({...s,turn,winner:null}).filter(a=>a.kind==='capture');
 }
 function setup(i){
   const s=R.createInitialState(),all=s.board.flat();
   s.playerColors=['red','black'];s.board=Array.from({length:4},()=>Array(8).fill(null));
   for(const [cell,v] of Object.entries(lessons[i].pieces)){
     const j=all.findIndex(p=>p.rank===Math.abs(v)&&p.color===(v>0?'red':'black'));
     if(j<0)throw Error('Invalid lesson inventory');
     const [p]=all.splice(j,1);p.revealed=true;s.board[cell[1]-1][cell.charCodeAt(0)-65]=p;
   }
   for(const p of all){p.revealed=true;s.captured[p.color].push(p)}
   return s;
 }
 root.Training={lessons,setup,hits};
})(globalThis);
