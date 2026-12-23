/* Public positions. Judge the resulting threats independently of the hint path. */
(function(root){
 'use strict';
 const R=root.GameRules;
 const at=(s,[r,c])=>s.board[r][c];
 function hits(s,turn){
   return R.getAllLegalActions({...s,turn,winner:null}).filter(a=>a.kind==='capture');
 }
 function inDanger(s){
   return hits(s,1).some(a=>at(s,a.to).rank===7);
 }
 function chasing(s){
   return hits(s,0).some(a=>at(s,a.from).rank===7&&at(s,a.to).rank===4);
 }
 function cannonLines(s){
   return hits(s,0).filter(a=>a.isCannonShot);
 }
 function aimsAtGeneral(s){
   return cannonLines(s).some(a=>at(s,a.to).rank===7);
 }
 function doubleThreat(s){
   const shots=cannonLines(s);
   return shots.some(a=>at(s,a.to).rank===7&&shots.some(b=>
     at(s,b.to).rank===4&&at(s,a.from)!==at(s,b.from)));
 }
 const lessons=[
  {name:'小卒过河',goal:'用红兵吃掉黑将。',hint:'点 D2 的兵，再点接缝对面的 E2 黑将。',
   why:'兵能吃将。D2 与 E2 虽分属两盘，仍然相邻。',
   pieces:{D2:1,A4:3,E2:-7,G3:-3,F1:-1},guide:['D2','E2'],
   won:(s,a)=>a.kind==='capture'&&at(s,a.to)?.rank===1&&s.captured.black.some(p=>p.rank===7)},
  {name:'隔岸借炮',goal:'平移一次，让红炮瞄准黑将。',hint:'选「平移」，点 C1 的黑马，再向下推。',
   why:'黑马移到 C2，恰好夹在 A2 红炮与 G2 黑将之间。敌子也能当炮架。',
   pieces:{A2:2,C1:-3,G2:-7,H4:-1,B4:1},guide:['shift','C1','down','confirm'],
   won:(s,a)=>a.type==='shift'&&aimsAtGeneral(s)},
  {name:'转危为安',goal:'旋转左盘，让帅脱险并威胁黑车。',hint:'顺转左盘，D1 的帅会落到 D4。',
   why:'帅从 D1 转到 D4，避开 E1 的卒，还能吃 E4 的车。接下来轮到黑方，它也能用机关。',
   pieces:{D1:7,B3:1,A3:-3,E1:-1,E4:-4,G3:-6,H1:3},guide:['cw','confirm'],
   won:(s,a)=>a.type==='rotate'&&!inDanger(s)&&chasing(s)},
  {name:'救帅追车',goal:'黑方上移了 E 列。救帅并继续追车。',hint:'把 D4 的帅向上走到 D3，与 E3 的车相邻。',
   why:'黑卒从 E1 绕到了 E4。双方机关都在冷却，帅退到 C4 只能脱险，走到 D3 还能追车。',
   guide:['D4','D3'],won:s=>!inDanger(s)&&chasing(s)},
  {name:'拆架借炮',goal:'让帅脱离炮口，同时用红炮瞄准黑将。',hint:'平移 C 列向上，让 C1 的黑马绕到 C4。',
   why:'黑马从 C1 绕到 C4，黑炮失去了炮架，红炮却正好借这匹马瞄准 G4 的将。',
   pieces:{A1:7,C1:-3,H1:-2,A4:2,G4:-7,B3:1,F3:-1},guide:['shift','C1','up','confirm'],
   won:s=>!inDanger(s)&&aimsAtGeneral(s)},
  {name:'一转双攻',goal:'让两门红炮分别瞄准黑将和黑车。',hint:'逆转左盘，两门炮会落在 A2 和 B4。',
   why:'A2 炮借 C2 红兵瞄准 G2 将，B4 炮借 D4 黑卒瞄准 F4 车。两条炮线同时跨过接缝。',
   pieces:{C1:2,C3:1,A2:2,A4:-1,G2:-7,F4:-4,H3:-6},guide:['ccw','confirm'],
   won:doubleThreat}
 ];
 function setup(i){
   // Reproduce the actual reply, including both players' cooldowns.
   if(i===3){
     const s=setup(2);
     R.applyAction(s,{type:'rotate',tray:0,dir:'cw'});
     R.applyAction(s,{type:'shift',tray:1,axis:'col',index:0,dir:-1});
     return s;
   }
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
 function feedback(i,before,a,after){
   if(lessons[i].won(after,a))return lessons[i].why;
   switch(i){
     case 0:
       if(a.type!=='move')return '使用机关就用掉了这一步。红兵已经紧挨着黑将。';
       return at(before,a.from).rank===1?'兵走到了空格。试试直接跨过接缝吃将。':'这一步动的是傌。能越级吃将的是 D2 的兵。';
     case 1:
       if(a.type!=='shift')return '这题只用平移。想办法把一枚棋子送到炮和将之间。';
       if(a.axis==='col'&&a.index===2)return '黑马绕到了 C4，A2 与 G2 之间还缺一个炮架。';
       if(!after.board[1][0])return '红炮离开了 A2。让炮留在原地，移动炮架试试。';
       return '第二行还缺炮架。找一枚能移到炮与将之间的棋子。';
     case 2:
       if(a.type!=='rotate')return '这题要转动左盘。看看顺转与逆转分别会把帅送到哪个角。';
       return '逆转让帅到了 A1，虽然脱险，却离 E4 的车太远了。';
     case 3:
       return inDanger(after)?'E4 的卒下一手仍能吃帅。先让帅离开 D4。':'帅到 C4 已经安全，但够不到 E3 的车。试试另一个安全格。';
     case 4:
       if(inDanger(after))return '黑炮仍能隔子打帅。找出黑炮的炮架，想想它还能帮谁。';
       return '帅已脱险，红炮却还没瞄准将。试试把原来的炮架送到第四行。';
     case 5:{
       const shots=cannonLines(after);
       if(shots.some(x=>at(after,x.to).rank===7))return '黑将已在炮口下。另一门炮还要对准第四行的黑车。';
       if(shots.some(x=>at(after,x.to).rank===4))return '黑车已在炮口下。另一门炮还要对准第二行的黑将。';
       return '两门炮要分别对准第二行和第四行，每条线上恰好留一个炮架。';
     }
   }
 }
 root.Training={lessons,setup,hits,feedback};
})(globalThis);
