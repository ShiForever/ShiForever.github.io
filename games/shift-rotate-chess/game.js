(() => {
'use strict';
const R=GameRules,A=ChessAI,S=SoundEngine,T=Training;
const $=id=>document.getElementById(id), home=$('home'),play=$('play'),modal=$('modal'),grid=$('grid');
const tierNames={easy:'入门',normal:'进阶',hard:'高手',master:'宗师'};
const coords=([r,c])=>R.coordLabel(r,c),at=(s,[r,c])=>s.board[r][c],idx=([r,c])=>r*8+c;
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const saveKey='turnchess.v2.save',statKey='src_collector_career_v1',studyKey='turnchess.study';
const read=(key,backup)=>{try{return JSON.parse(localStorage.getItem(key))??backup}catch{return backup}};
const write=(key,value)=>{try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
let stats=read(statKey,{total:0,pveGames:0,pveWins:0,streak:0,bestStreak:0,blindKills:0});
let solved=read(studyKey,[]),saved=read(saveKey,null),tier=read('turnchess.level','hard'),seat=0;
if(!tierNames[tier])tier='hard';
let match=null,mode='pve',lesson=-1,history=[],records=[],which=-1;
let selected=null,shift=false,pivot=null,trial=null,advice=null,busy=false,job=null,epoch=0;
let timer,scene='menu',animation=false;
const lessonNow=()=>lesson>=0?T.lessons[lesson]:null;
const reviewing=()=>which>=0;
const bot=()=>mode==='pve'&&match.turn!==seat;
const state=()=>reviewing()?history[which]||match:match;
const icons={
 sound:'M11 4L5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 5q7 7 0 14',
 mute:'M11 4L5 9H2v6h3l6 5z M16 9l6 6m-6 0 6-6',
 rules:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 career:'M4 21V9h4v12zM10 21V3h4v18zM16 21v-9h4v9z',
 close:'M5 5l14 14M19 5 5 19',leave:'M10 5l-7 7 7 7m-7-7h18',
 log:'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',more:'M4 12h1m6 0h1m6 0h1M12 2a10 10 0 1 0 .01 0',
 undo:'M8 4L2 10l6 6M3 10h11q7 0 7 9',hint:'M8 17c0-4-3-4-3-9a7 7 0 0 1 14 0c0 5-3 5-3 9z M9 21h6',
 ccw:'M3 4v6h6M3 10a9 9 0 1 1 1 7',cw:'M21 4v6h-6m6 0a9 9 0 1 0-1 7',
 shift:'M2 12h20M6 8l-4 4 4 4m12-8 4 4-4 4M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4',
 left:'M19 12H4m6-6-6 6 6 6',right:'M5 12h15m-6-6 6 6-6 6',up:'M12 20V4m-6 6 6-6 6 6',down:'M12 4v16m-6-6 6 6 6-6',go:'M8 5l7 7-7 7',yes:'M4 12l6 6L21 6'
};
const icon=k=>icons[k]?'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>':'';
function btn(key,title,cls='act',ic='',off=false){
 return '<button class="'+cls+'" data-do="'+key+'" '+(off?'disabled':'')+'>'+icon(ic)+title+'</button>';
}
const brush=(key,name)=>btn(key,'<i></i>'+name+'<i></i>','brush');
const choice=(key,name)=>btn(key,name,'choice');
const row=html=>'<div class="row">'+html+'</div>';
function toast(text){
 clearTimeout(timer);$('toast').textContent=text;$('toast').className='on';
 timer=setTimeout(()=>$('toast').className='',2450);
}
function labels(){
 const names={sound:S.enabled?'音效':'静音',rules:'棋规',career:'战绩',log:'棋谱',leave:'返回',more:'选项'};
 document.querySelectorAll('.foot button,#bar button').forEach(b=>{
   const k=b.dataset.do;b.innerHTML=icon(k==='sound'&&!S.enabled?'mute':k)+names[k];
 });
}
function close(){
 const v=modal.querySelector('video');if(v)v.pause();
 modal.close();modal.innerHTML='';modal.className='';
}
function pop(title,html){
 close();
 modal.innerHTML='<div class="paper"><button class="close" data-do="close" aria-label="关闭">'+icon('close')+'</button><h2 id="modalTitle">'+title+'</h2>'+html+'</div>';
 modal.showModal();modal.scrollTop=0;
}
modal.onclick=e=>{if(e.target===modal)close()};
modal.addEventListener('cancel',e=>{e.preventDefault();close()});
function levels(){return Object.entries(tierNames).map(([id,name])=>btn('level-'+id,name,id===tier?'active':'')).join('')}
function menu(setup=false){
 close();scene=setup?'setup':'menu';play.hidden=true;home.hidden=false;
 $('menu').innerHTML=setup?
 '<div class="setup"><div><small>棋力</small>'+levels()+'</div><div><small>执手</small>'+btn('seat-0','我先手',seat?'':'active')+btn('seat-1','我后手',seat?'active':'')+'</div>'+brush('start','开局')+btn('back','返回','quiet','leave')+'</div>':
 (saved?brush('resume','继续对局')+choice('setup','人机对弈'):brush('setup','人机对弈'))+choice('pvp','双人同屏')+choice('lessons','残局研习');
 labels();
}
function study(){
 pop('残局研习','<p>执红先行，每题只走一步。</p>'+T.lessons.map((l,i)=>'<button class="entry" data-do="lesson-'+i+'"><i>'+['壹','贰','叁'][i]+'</i><span><b>'+l.name+'</b><small>'+l.goal+'</small></span>'+(solved.includes(i)?'已解':icon('go'))+'</button>').join(''));
}
function career(){
 const rate=stats.pveGames?Math.round(100*stats.pveWins/stats.pveGames)+'%':'—';
 pop('我的战绩','<div class="stats">'+[[stats.total,'对局'],[rate,'人机胜率'],[stats.bestStreak,'最高连胜'],[solved.length+'/3','残局']].map(([n,t])=>'<div><b>'+n+'</b><small>'+t+'</small></div>').join('')+'</div><p>人机对弈 '+stats.pveGames+' 局，赢了 '+stats.pveWins+' 局。双方共用盲炮吃子 '+stats.blindKills+' 次。</p><small>记录保存在当前浏览器。练习不计胜负。</small>');
}
function rules(){
 pop('棋规','<p>先手翻开任意一子，翻到什么颜色就执什么颜色。先手掌左盘，后手掌右盘。每手选翻子、走子、盲打或机关中的一种。</p>'+
 '<h3>走与吃</h3><p>上下左右走一格，可以跨过两盘接缝。同级互吃，大吃小。顺序为</p><p><b>帅将 ＞ 仕士 ＞ 相象 ＞ 俥车 ＞ 傌马 ＞ 炮 ＞ 兵卒</b></p><p>兵卒也能吃将帅，将帅不能吃兵卒。炮走一格空位，吃子时必须横竖恰隔一枚棋子，炮架无论敌我、明暗均可。炮可打任何级别。</p>'+
 '<h3>盲打</h3><p>选中明子，再选可攻击的暗子。若是友军，两子都留在原位。若是敌军，能吃则占位，不能吃则进攻子出局。盲炮打到友军会失去自己的炮。确认前可查看概率。</p>'+
 '<h3>转盘与平移</h3><p>旋转自己的半盘 90°，或点「平移」后点选格子，把所在行或列循环推一格。该盘内的敌子和暗子也会移动。试摆不耗手，确认后下一次轮到你时需停用机关一手。</p>'+
 '<h3>胜负</h3><p>对手无子或无合法走法即胜。若对手已无暗子，无有效炮，而你有一枚等级严格更高、能吃掉对方所有剩余棋子的明子，也立即获胜。连续 60 手无人翻子或损失棋子则和棋。</p>'+row(btn('close','明白了','act primary')));
}
function stop(){
 epoch++;if(job)job.terminate();job=null;busy=false;animation=false;
}
function clearSelection(){selected=null;pivot=null;shift=false;trial=null;advice=null}
function persist(){
 if(lessonNow())return;
 saved=match.winner===null?{match,mode,seat,tier,history,records}:null;
 if(!write(saveKey,saved))toast('本次无法写入本地存档，仍可在此页面继续。');
}
function start(kind,n=-1){
 stop();close();clearSelection();lesson=n;which=-1;mode=kind;
 if(kind==='resume'){
   ({match,mode,seat,tier,history,records}=saved);
 }else{
   if(mode!=='pve')seat=0;
   match=lessonNow()?T.setup(n):R.createInitialState();history=[];records=[];
 }
 scene='play';play.hidden=false;home.hidden=true;
 $('bar').querySelector('[data-do=log]').hidden=!!lessonNow();
 persist();render();nextTurn();
}
function newMatch(k){
 if(saved)pop('另开一局','<p>新棋局会替换当前未完的存档。</p>'+row(btn('close','取消')+btn('replace-'+k,'开新局','act primary')));
 else start(k);
}
function leave(){
 stop();clearSelection();match=null;which=-1;menu();
}
function logbook(){
 const counts=R.getIntel(match,match.turn);
 const lost=c=>match.captured[c].map(p=>p.label).join(' ')||'无';
 pop('棋谱','<small>未翻 '+counts.totalHidden+' 枚　红 '+counts.hiddenRed+'　黑 '+counts.hiddenBlack+'　｜　无进展 '+match.noProgressPlies+'/60</small><p>红方已失　'+lost('red')+'<br>黑方已失　'+lost('black')+'</p><div class="list">'+
 records.map((o,i)=>'<button data-do="replay-'+(i+1)+'"><b>'+(i+1)+'</b>'+o.text+'</button>').reverse().join('')+'</div>'+row(btn('replay-0','从头复盘','act primary','',!records.length)));
}
function options(){
 const canPlay=!reviewing()&&match.winner===null&&!lessonNow();
 pop('棋局选项',(mode==='pve'&&canPlay?'<p>对手棋力</p><div class="tiers">'+levels()+'</div>':'')+'<div class="stack">'+
 (lessonNow()?btn('lessons','选择题目')+btn('retry','重新练习'):btn('restart','重新开局')+(canPlay?btn('resign','认输','act dangerText'):''))+
 btn('leave',canPlay?'保存并返回':'返回主菜单')+'</div>');
}
function result(){
 const w=match.winner,draw=w==='draw',win=!draw&&(mode==='pvp'||w===seat);
 const title=draw?'和棋':mode==='pvp'?R.colorName(match.playerColors[w])+'胜':win?'你赢了':'惜败';
 pop(title,'<p>'+match.winReason+'</p><div class="stats">'+[[match.ply,'手'],[match.stats.captures,'吃子'],[match.stats.mechanismsUsed,'机关'],[match.stats.blindEngagements,'盲打']].map(([n,l])=>'<div><b>'+n+'</b><small>'+l+'</small></div>').join('')+'</div>'+
 row(btn('replay-0','复盘','act','',!records.length)+btn('restart','再来一局','act primary'))+row(btn('leave','返回主菜单','quiet')+(win?btn('video','胜利短片','quiet'):'')));
}
function finish(){
 const won=match.winner===seat&&mode==='pve';
 stats.total++;stats.blindKills+=match.stats.blindCannonKills;
 if(mode==='pve'){stats.pveGames++;stats.pveWins+=Number(won);stats.streak=won?stats.streak+1:0;stats.bestStreak=Math.max(stats.streak,stats.bestStreak)}
 write(statKey,stats);persist();render();
 if(match.winner!=='draw')(mode==='pvp'||won)?S.playVictory():S.playDefeat();
 result();
}
function showLesson(ok){
 const l=lessonNow();
 if(ok&&!solved.includes(lesson)){solved.push(lesson);write(studyKey,solved)}
 pop(ok?'破局':'再试一手','<p>'+(ok?l.why:l.goal)+'</p>'+row(btn('retry','重试')+(ok?(lesson<2?btn('lesson-'+(lesson+1),'下一题','act primary'):btn('lessons','返回题册','act primary')):btn('studyHint','看提示','act primary'))));
}
function describe(a,s){
 if(a.type==='flip')return '翻开 '+coords([a.r,a.c]);
 if(a.type==='rotate')return (a.dir==='cw'?'顺':'逆')+'时针旋转'+(a.tray?'右':'左')+'盘';
 if(a.type==='shift')return (a.axis==='row'?'第 '+(a.index+1)+' 行向'+(a.dir>0?'右':'左'):R.COL_NAMES[a.index+4*a.tray]+' 列向'+(a.dir>0?'下':'上'))+'移';
 return coords(a.from)+' '+at(s,a.from).label+({step:' 走到 ',capture:' 吃 ',blind:' 盲打 '})[a.kind]+coords(a.to);
}
function preview(a){
 const t=R.cloneState(match);R.applyAction(t,a);return t;
}
function isMech(a){return a?.type==='shift'||a?.type==='rotate'}
function actionCells(a){
 if(!a)return [];
 if(a.type==='move')return [idx(a.from),idx(a.to)];
 if(a.type==='flip')return [a.r*8+a.c];
 return Array.from({length:32},(_,i)=>i).filter(i=>Math.floor(i%8/4)===a.tray&&(a.type==='rotate'||(a.axis==='row'?i>>3:i%4)===a.index));
}
function metrics(s){
 const list=turn=>Array.from(new Set(T.hits(s,turn).map(a=>idx(a.to))));
 return {targets:list(match.turn),danger:list(1-match.turn)};
}
function player(s,who){
 const color=s.playerColors[who],glyph=color?(color==='red'?'红':'黑'):(who?'后':'先');
 const name=mode==='pve'?(who===seat?'你':tierNames[tier]):mode==='pvp'?(who?'后手':'先手'):(who?'黑方':'你');
 const count=color?16-s.captured[color].length:16;
 return '<div class="player '+(who===s.turn?'active':'')+'"><div class="coin '+(color||'')+'">'+glyph+'</div><div><strong>'+name+'</strong><small>'+(who?'右盘':'左盘')+' · '+count+' 子<span>　'+(color?s.cooldown[who]?'机关冷却':'机关可用':'待定色')+'</span></small></div></div>';
}
function stone(p){
 return !p?'':'<span class="stone '+(p.revealed?'face '+p.color:'dark')+'" data-id="'+(p.revealed?p.id:'x')+'">'+(p.revealed?p.label:'<svg aria-hidden="true" viewBox="0 0 100 100"><use href="#pine"/></svg>')+'</span>';
}
function render(){
 if(!match||scene!=='play')return;
 const s=state(),done=s.winner!==null,studyMode=lessonNow(),review=reviewing();
 const test=isMech(trial)?preview(trial):null,b=test||s;
 const last=records[(review?which:records.length)-1],prev=actionCells(last?.action);
 const human=!busy&&!review&&!done&&!(studyMode&&history.length);
 const title=review?'复盘':studyMode?studyMode.name:done?'终局':bot()?'对手思考中':mode==='pvp'?(s.turn?'后手行棋':'先手行棋'):'轮到你';
 $('players').innerHTML=player(s,0)+'<div class="turn"><small>'+(studyMode?'残局 · '+(lesson+1)+'/3':review?'第 '+which+' / '+records.length+' 手':'第 '+(s.ply+(done?0:1))+' 手')+'</small><b>'+title+'</b></div>'+player(s,1);
 const pc=selected?at(s,selected):null,legal=pc?R.getPieceMoves(s,...selected):[];
 const intel=R.getIntel(s,s.turn),marks=test?metrics(test):null;
 const changed=actionCells(trial),recommend=actionCells(advice),color=s.playerColors[s.turn];
 let html='';
 for(let tray=0;tray<2;tray++){
   html+='<div class="tray" data-tray="'+tray+'">';
   for(let r=0;r<4;r++)for(let c=4*tray;c<4*tray+4;c++){
     const p=b.board[r][c],i=r*8+c,xy=[r,c],a=legal.find(x=>same(x.to,xy));
     const name=!p?'空位':p.revealed?R.colorName(p.color)+p.label:'暗子';
     let cls='cell',badge='';
     if(!trial&&!shift&&!selected&&!advice&&prev.includes(i))cls+=' last';
     if(human&&(shift?tray===s.turn:!test&&(a||p&&(!p.revealed||p.color===color))))cls+=' tap';
     if(!trial&&shift&&pivot&&tray===s.turn&&(pivot[0]===r||pivot[1]===c))cls+=' scope';
     if(same(selected,xy)||same(pivot,xy)&&!trial)cls+=' selected';
     if(a&&!trial){cls+=' '+a.kind;badge=a.kind==='step'?'':a.kind==='blind'?'探':'吃'}
     if(trial?.kind==='blind'&&same(trial.to,xy)){cls+=' blind';badge='探'}
     if(test&&changed.includes(i))cls+=' preview';
     if(marks?.targets.includes(i)){cls+=' aim';badge='吃'}
     if(marks?.danger.includes(i)){cls+=' danger';badge='危'}
     if(!trial&&recommend.includes(i)){cls+=' aim';if(!isMech(advice))badge=advice.type==='flip'?'翻':same(advice.from,xy)?'起':'落'}
     html+='<button class="'+cls+'" data-pos="'+i+'" aria-label="'+coords(xy)+' '+name+' '+badge+'"'+(r===0?' data-col="'+R.COL_NAMES[c]+'"':'')+(c===0||c===7?' data-row="'+(r+1)+'"':'')+'>'+stone(p)+'<span class="mark"></span>'+(badge?'<span class="badge">'+badge+'</span>':'')+'</button>';
   }
   html+='</div>';
 }
 grid.innerHTML=html;
 const base=last?.summary||'翻开任意暗子，决定双方棋色';
 let line=base,sub=studyMode?studyMode.goal:color?'暗子 '+intel.totalHidden+' 枚　·　红 '+intel.hiddenRed+'　黑 '+intel.hiddenBlack+(s.noProgressPlies>=32?'　·　无进展 '+s.noProgressPlies+'/60':''):'先手掌左盘，后手掌右盘';
 let bar='';
 if(review){
   line=last?.text||'初始棋局';sub='复盘中，原对局不会改变';
   bar=btn('prev','上手','act','left',which===0)+btn('next','下手','act','right',which===records.length)+btn('live','退出复盘','act primary');
 }else if(studyMode&&history.length){
   const ok=studyMode.won(s,last.action);
   line=ok?'已破局':'还差一步';sub=studyMode.goal;
   bar=btn('retry','重试')+btn('lessonResult','查看结果','act primary');
 }else if(done){
   line=s.winReason;sub='';bar=btn('result','查看结果','act primary')+btn('log','棋谱');
 }else if(trial){
   line='试摆　'+describe(trial,s);
   if(test){
     sub='可吃 '+marks.targets.length+' 子　·　受攻 '+marks.danger.length+' 子　·　下一手机关冷却';
     if(test.winner!==null)sub=test.winReason;
   }else{
     const {take,loss,safe,total}=A.outcomes(A.publicState(match),trial);
     const pct=x=>(100*x/total).toFixed(1).replace(/\.0$/,'')+'%';
     line=describe(trial,s)+'　吃子 '+pct(take)+'　<em>损子 '+pct(loss)+'</em>';
     sub=trial.isCannonShot?'盲炮若打中友军，将损失自己的炮':'安全翻开 '+pct(safe)+'　·　根据剩余 '+total+' 枚暗子计算';
   }
   bar=btn('cancelTrial',test?'返回':'取消')+(test?btn('opposite','反向试摆'):'')+btn('confirm',test?'确认落子':'确认盲打','act primary','yes');
 }else if(shift){
   line=pivot?'已选 '+coords(pivot)+'，选择平移方向':'点选'+(s.turn?'右':'左')+'盘中的一格';
   sub='横向推整行，纵向推整列。边缘的棋子绕回另一端。';
   const noRow=!pivot||!R.isRowNonEmpty(s.board,s.turn,pivot[0]),noCol=!pivot||!R.isColNonEmpty(s.board,s.turn,pivot[1]%4);
   bar=btn('cancel','取消','quiet')+['left','right','up','down'].map((d,j)=>btn(d,'左右上下'[j],'act',d,j<2?noRow:noCol)).join('');
 }else{
   if(studyMode){line=studyMode.goal;sub='执红 · 一手破局'}
   if(busy&&!animation&&!bot()){line='正在推演…'}
   if(pc){
     line=coords(selected)+'　'+pc.label+'　'+(legal.length?'选择落点':'暂无可走的格子');
     sub=pc.rank===2?'炮只隔一子进攻，标「探」的暗子可以先看风险':'「吃」为明吃，「探」为盲打。再点原子取消选择。';
   }
   if(advice){
     line='建议　'+describe(advice,s);
     if(advice.type==='flip')sub='翻子也会暴露己方。留意相邻敌子和炮线。';
     else if(advice.kind==='blind'){
       const o=A.outcomes(A.publicState(s),advice);
       sub='可吃 '+o.take+' 枚　·　安全 '+o.safe+' 枚　·　损子 '+o.loss+' 枚';
     }else{
       const next=preview(advice),m=metrics(next);
       sub=next.winner!==null?next.winReason:'走后可吃 '+m.targets.length+' 子　·　受攻 '+m.danger.length+' 子';
     }
   }
   const no=!R.canUseMechanism(s)||!human;
   bar=btn('undo',studyMode?'重试':'悔棋','quiet','undo',!studyMode&&!canUndo())+
     btn('ccw','逆转','act mech','ccw',no)+btn('shift','平移','act mech','shift',no)+btn('cw','顺转','act mech','cw',no)+
     btn(pc||advice?'cancel':'hint',pc||advice?'取消':'提示','quiet',pc||advice?'close':'hint',!human);
 }
 $('note').innerHTML='<div>'+line+'</div>'+(sub?'<small>'+sub+'</small>':'');
 $('tools').innerHTML=bar;
 const newLine=test&&T.hits(test,match.turn).find(a=>a.isCannonShot);
 drawPath(newLine|| (trial?.isCannonShot?trial:advice?.type==='move'?advice:legal.find(a=>a.isCannonShot&&a.kind==='capture')||(!selected&&!trial&&!shift&&last?.action?.isCannonShot?last.action:null)));
}
function square(i){return grid.querySelector('[data-pos="'+i+'"]')}
function drawPath(a){
 const svg=$('paths');svg.innerHTML='';if(!a)return;
 const box=svg.getBoundingClientRect();
 function center(xy){const b=square(idx(xy)).getBoundingClientRect();return [b.left+b.width/2-box.left,b.top+b.height/2-box.top]}
 const [x,y]=center(a.from),[u,v]=center(a.to);
 const w=square(0).offsetWidth,dist=Math.hypot(u-x,v-y),dx=w*.39*(u-x)/dist,dy=w*.39*(v-y)/dist;
 svg.innerHTML='<path d="M'+(x+dx)+' '+(y+dy)+' L'+(u-dx)+' '+(v-dy)+'" stroke="#a2381d" stroke-width="2.5" stroke-dasharray="6 4"/>';
 if(a.screen){const [cx,cy]=center(a.screen);svg.innerHTML+='<circle cx="'+cx+'" cy="'+cy+'" r="'+w*.44+'" fill="none" stroke="#e2a135" stroke-width="3"/>'}
}
function canUndo(){return match&&match.winner===null&&!animation&&history.some(s=>mode!=='pve'||s.turn===seat)}
function undo(){
 if(lessonNow()){start('study',lesson);return}
 if(!canUndo())return;
 stop();clearSelection();
 do{match=history.pop();records.pop()}while(mode==='pve'&&match.turn!==seat&&history.length);
 persist();render();S.playWoodClick();
}
function tap(i){
 if(busy||reviewing()||match.winner!==null||bot()||lessonNow()&&history.length)return;
 const r=i>>3,c=i%8,xy=[r,c],p=at(match,xy);
 if(trial){toast('请先确认或取消这一步');return}
 advice=null;
 if(shift){
   if((c>>2)!==match.turn){toast('只能平移自己掌管的半盘');return}
   pivot=xy;S.playWoodClick();render();return;
 }
 if(selected){
   const a=R.getPieceMoves(match,...selected).find(m=>same(m.to,xy));
   if(a){
     if(a.kind==='blind'){trial=a;render()}else commit(a);
     return;
   }
   if(!p||!p.revealed||p.color!==match.playerColors[match.turn]||same(selected,xy)){
     clearSelection();render();return;
   }
 }
 if(p&&!p.revealed){commit({type:'flip',r,c});return}
 if(p&&p.color===match.playerColors[match.turn]){selected=xy;S.playWoodClick(.92);render()}
 else if(p)toast('这枚棋子属于对方');
}
function tryMechanism(a){
 if(busy||reviewing()||!R.canUseMechanism(match))return;
 trial=a;selected=null;advice=null;S.playWoodClick(.85,.14);render();
}
function brief(a,e,before){
 const actor=mode==='pve'?(e.actor===seat?'你':'对手'):e.actor?'后手':'先手';
 const title=actor+' · '+describe(a,before);
 if(a.type==='flip'){
   const p=match.board[a.r][a.c];
   return title+'　'+(p.color==='red'?'红':'黑')+p.label;
 }
 if(a.kind==='blind'){
   const name=at(before,a.to).label;
   return title+'　'+(e.outcome==='blind-safe'?'翻出友军'+name:e.outcome.includes('kill')?'吃掉'+name:'遇到'+name+'，损子');
 }
 return title+(a.kind==='capture'?' '+at(before,a.to).label:'');
}
function animateMove(a){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return 20;
 const ease='cubic-bezier(.25,.67,.3,1)',ms=isMech(a)?460:a.type==='flip'?340:315;
 const size=square(0).getBoundingClientRect().width;
 if(a.type==='rotate'){
   const tray=grid.children[a.tray],d=a.dir==='cw'?-90:90;
   tray.style.zIndex=4;
   tray.animate([{transform:'rotate('+d+'deg) scale(.98)'},{transform:'rotate(0deg)'}],{duration:ms,easing:ease});
   tray.querySelectorAll('.stone').forEach(p=>p.animate([{transform:'rotate('+(-d)+'deg)'},{transform:'rotate(0deg)'}],{duration:ms,easing:ease}));
 }else if(a.type==='shift'){
   for(const i of actionCells(a)){
     const p=square(i).querySelector('.stone');if(!p)continue;
     const wrap=(a.axis==='row'?i%4:i>>3)===(a.dir===1?0:3);
     p.animate([{transform:'translate'+(a.axis==='row'?'X':'Y')+'('+(-size*a.dir*(wrap?.45:1))+'px)',opacity:wrap?0:1},{transform:'none',opacity:1}],{duration:ms,easing:ease});
   }
 }else{
   const end=a.type==='flip'?[a.r,a.c]:a.to;
   const p=square(idx(end)).querySelector('.stone');
   if(!p)return ms;
   if(a.type==='flip'||a.kind==='blind'){
     p.animate([{transform:'rotateY(-89deg) scale(.8)'},{transform:'rotateY(12deg) scale(1.1)',offset:.72},{transform:'none'}],{duration:ms,easing:ease});
   }else{
     const from=square(idx(a.from)).getBoundingClientRect(),to=square(idx(a.to)).getBoundingClientRect();
     p.style.zIndex=4;p.animate([{transform:'translate('+(from.x-to.x)+'px,'+(from.y-to.y)+'px) scale(1.08)'},{transform:'none'}],{duration:ms,easing:ease});
   }
 }
 return ms;
}
function commit(a,shown=false){
 if(animation||!match||match.winner!==null||reviewing())return;
 const token=++epoch;busy=true;animation=true;clearSelection();
 if(a.kind==='blind'&&!shown&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   // Let the player see what was underneath before a capture removes it.
   const target=at(match,a.to);
   render();
   const cell=square(idx(a.to));
   cell.innerHTML=stone({...target,revealed:true});
   cell.classList.add('last');
   const piece=cell.querySelector('.stone');
   piece.animate([{transform:'rotateY(90deg)'},{transform:'rotateY(0deg) scale(1.08)'}],{duration:245,fill:'forwards'});
   $('note').textContent=coords(a.to)+'　翻出'+R.colorName(target.color)+target.label;
   drawPath(a);S.playFlip();
   setTimeout(()=>{if(token===epoch){animation=false;commit(a,true)}},520);
   return;
 }
 const before=R.cloneState(match);history.push(before);
 const e=R.applyAction(match,a);
 records.push({action:a,text:e.logText.replaceAll('暴毙','出局').replaceAll('！',''),summary:brief(a,e,before)});
 persist();
 if(a.type==='rotate')S.playRotate();else if(a.type==='shift')S.playShift();else if(a.type==='flip')S.playFlip();
 else if(a.kind==='step')S.playWoodClick();else if(a.isCannonShot)S.playBoom();else S.playCapture();
 render();
 const ms=animateMove(a.kind==='blind'&&e.outcome.includes('kill')?{...a,kind:'capture'}:a);
 setTimeout(()=>{
   if(token!==epoch)return;
   animation=false;busy=false;
   if(lessonNow()){render();showLesson(lessonNow().won(match,a));return}
   if(match.winner!==null){finish();return}
   render();nextTurn();
 },ms+40);
}
function canonical(action){
 return R.getAllLegalActions(match).find(a=>a.type===action?.type&&
   (a.type==='flip'?a.r===action.r&&a.c===action.c:
    a.type==='move'?same(a.from,action.from)&&same(a.to,action.to):
    a.tray===action.tray&&a.dir===action.dir&&a.axis===action.axis&&a.index===action.index));
}
function think(hint=false){
 const token=++epoch;busy=true;clearSelection();render();
 const start=performance.now(),level=hint?'hard':tier;
 const input={s:A.publicState(match),tier:level,history:history.slice(-14).map(s=>A.sig(A.publicState(s)))};
 let done=false;
 const respond=result=>{
   if(done||token!==epoch)return;
   done=true;if(job)job.terminate();job=null;
   const a=canonical(result?.action)||R.getAllLegalActions(match)[0];
   setTimeout(()=>{
     if(token!==epoch)return;
     busy=false;
     if(hint){advice=a;render()}else if(a)commit(a);
   },Math.max(0,(hint?140:540)-(performance.now()-start)));
 };
 const fallback=()=>{if(!done&&epoch===token)respond(A.choose(input.s,level,input.history,{ms:230}))};
 try{
   const src=URL.createObjectURL(new Blob([A.workerSource],{type:'text/javascript'}));
   const w=job=new Worker(src);URL.revokeObjectURL(src);
   w.onmessage=e=>respond(e.data);w.onerror=e=>{e.preventDefault();fallback()};
   w.postMessage(input);
   setTimeout(fallback,3500);
 }catch{setTimeout(fallback,20)}
}
function nextTurn(){if(match&&match.winner===null&&bot()&&!reviewing())think()}
function replay(i){
 if(animation)return;
 stop();close();clearSelection();which=i;render();if(i<0)nextTurn();
}
function command(k){
 if(k==='close'){close();return}
 if(k==='sound'){S.toggle();labels();return}
 if(k==='rules'){rules();return}
 if(k==='career'){career();return}
 if(k==='lessons'){study();return}
 if(k==='studyHint'){start('study',lesson);toast(lessonNow().hint);return}
 if(k==='setup'||k==='back'){menu(k==='setup');return}
 if(k.startsWith('seat-')){seat=+k.at(-1);menu(true);return}
 if(k.startsWith('level-')){
   tier=k.slice(6);write('turnchess.level',tier);
   if(scene==='play'){persist();options();render();if(busy&&bot()&&!animation){stop();think()}}
   else menu(true);return;
 }
 if(k==='start'||k==='pvp'){newMatch(k==='start'?'pve':'pvp');return}
 if(k.startsWith('replace-')){start(k.slice(8));return}
 if(k==='resume'){start('resume');return}
 if(k.startsWith('lesson-')){start('study',+k.at(-1));return}
 if(k==='leave'){if(animation)return;leave();return}
 if(k==='retry'){start('study',lesson);return}
 if(k==='lessonResult'){showLesson(lessonNow().won(match,records[0].action));return}
 if(k==='more'){if(!animation)options();return}
 if(k==='log'){if(!animation)logbook();return}
 if(k==='restart'){
   if(match.winner!==null){start(mode);return}
   pop('重新开局','<p>本局棋谱将被替换。</p>'+row(btn('close','取消')+btn('replace-'+mode,'重新开局','act primary')));return;
 }
 if(k==='resign'){
   pop('确认认输？','<p>认输将结束本局并计入战绩。</p>'+row(btn('close','继续对局')+btn('giveup','认输','act dangerText')));return;
 }
 if(k==='giveup'&&match.winner===null){
   const who=mode==='pve'?seat:match.turn;
   stop();close();clearSelection();match.winner=1-who;match.winReason=(mode==='pve'?'你':who?'后手':'先手')+'认输';finish();return;
 }
 if(k==='result'){result();return}
 if(k==='video'){
   pop('胜利短片','<video src="video.mp4" controls playsinline autoplay></video>'+row(btn('result','返回结算','act primary')));
   modal.className='cinema';const v=modal.querySelector('video');v.muted=!S.enabled;v.onended=result;return;
 }
 if(k.startsWith('replay-')){replay(+k.slice(7));return}
 if(k==='prev'||k==='next'||k==='live'){replay(k==='live'?-1:which+(k==='prev'?-1:1));return}
 if(k==='undo'){undo();return}
 if(busy||reviewing()||match.winner!==null||bot())return;
 if(k==='cancel'){clearSelection();render()}
 if(k==='hint'){
   if(lessonNow())toast(lessonNow().hint);
   else if(match.playerColors[0]===null)toast('暗子随机洗匀，首翻任选一枚即可。');
   else think(true);
 }
 if(k==='shift'){clearSelection();shift=true;render()}
 if(k==='cw'||k==='ccw'){clearSelection();tryMechanism({type:'rotate',tray:match.turn,dir:k})}
 if(['left','right','up','down'].includes(k)&&pivot){
   const row=k==='left'||k==='right';
   tryMechanism({type:'shift',tray:match.turn,axis:row?'row':'col',index:row?pivot[0]:pivot[1]%4,dir:k==='left'||k==='up'?-1:1});
 }
 if(k==='cancelTrial'){trial=null;render()}
 if(k==='opposite'&&isMech(trial)){tryMechanism({...trial,dir:trial.type==='rotate'?(trial.dir==='cw'?'ccw':'cw'):-trial.dir})}
 if(k==='confirm'&&trial){const a=canonical(trial);if(a)commit(a)}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;
 if(b.dataset.pos!==undefined)tap(+b.dataset.pos);
 else if(b.dataset.do){if(scene!=='play'&&b.dataset.do!=='sound')S.playWoodClick(1.12,.11);command(b.dataset.do)}
});
grid.addEventListener('pointerover',e=>{
 if(!selected||trial||at(match,selected)?.rank!==2)return;
 const b=e.target.closest('.cell');if(!b)return;
 drawPath(R.getPieceMoves(match,...selected).find(a=>a.isCannonShot&&idx(a.to)===+b.dataset.pos));
});
document.addEventListener('keydown',e=>{
 if(modal.open)return;
 if(e.key==='Escape'){
   if(scene==='setup')menu();
   else if(scene==='play'){
     if(reviewing())replay(-1);
     else if(!busy){clearSelection();render()}
   }
 }
 if(reviewing()&&e.key==='ArrowLeft'&&which>0)replay(which-1);
 if(reviewing()&&e.key==='ArrowRight'&&which<records.length)replay(which+1);
});
window.addEventListener('resize',()=>{if(scene==='play'&&!animation)render()});
window.render_game_to_text=()=>JSON.stringify({scene,mode,lesson,seat,tier,which,busy,trial,selected,position:match?A.publicState(state()):null,ply:match?.ply,over:match?.winner});
document.querySelector('.leaves').innerHTML=[61,84,96,77,48,93,66].map((x,i)=>'<svg viewBox="0 0 40 44" style="left:'+x+'%;--delay:-'+(i*3.61)+'s;--dur:'+(12+i*1.6)+'s;--size:'+(9+i*1.2)+'px"><use href="#leaf"/></svg>').join('');
menu();
})();
