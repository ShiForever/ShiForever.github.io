/* Public-information search for 平移旋转棋. Works as a standalone worker or in Node. */
(function initSearch(root) {
  'use strict';
  const DARK=8, WIN=50000, INF=99999, abs=Math.abs;
  const limits={easy:[1,55],normal:[2,170],hard:[4,440],master:[7,1120]};
  const worth=[0,140,500,295,390,480,615,810,0];
  const cell=i=>[i>>3,i%8], index=([r,c])=>8*r+c;
  const encode=p=>!p?0:!p.revealed?DARK:p.color==='red'?p.rank:-p.rank;
  const movable=(u,v)=>u===1?v===1||v===7:u===7?v!==1:u!==2&&u>=v;
  const same=(a,b)=>a.every((x,i)=>x===b[i]);
  const rays=Array.from({length:32},(_,i)=>[-8,8,-1,1].map(d=>{
    let a=[];
    for(let j=i+d;j>=0&&j<32&&(abs(d)===8||(j>>3)===(i>>3));j+=d)a.push(j);
    return a;
  }).filter(a=>a.length));
  // Permutations are local to one tray, including any opponent stones on it.
  const machines=[0,1].map(tray=>{
    const list=[], pos=(r,c)=>8*r+tray*4+c;
    for(const dir of ['cw','ccw']){
      let map=[];
      for(let r=0;r<4;r++) for(let c=0;c<4;c++)
        map.push([pos(r,c),dir==='cw'?pos(c,3-r):pos(3-c,r)]);
      list.push({map,action:{type:'rotate',dir,tray}});
    }
    for(const axis of ['row','col'])for(let i=0;i<4;i++)for(const dir of [-1,1]){
      const line=j=>axis==='row'?pos(i,j):pos(j,i);
      list.push({map:[0,1,2,3].map(j=>[line(j),line((j+dir+4)%4)]),action:{type:'shift',tray,axis,index:i,dir}});
    }
    return list;
  });
  function publicState(s) {
    const b=s.board.flat().map(encode);
    const pool=[0,5,2,2,2,2,2,1,0,5,2,2,2,2,2,1];
    function remove(v){if(v&&v!==DARK)pool[v>0?v:8-v]--}
    b.forEach(remove);
    for(const c of ['red','black'])for(const p of s.captured[c])remove((c==='red'?1:-1)*p.rank);
    return {b,pool,seat:s.turn,red:s.playerColors[0]==='red'?0:s.playerColors[0]?1:-1,
      cd:s.cooldown[0]+2*s.cooldown[1],quiet:s.noProgressPlies,over:s.winner!=null};
  }
  function outcomes(s,action) {
    const attacker=abs(s.b[index(action.from)]),sign=s.red===s.seat?1:-1;
    let take=0,loss=0,safe=0;
    s.pool.forEach((n,k)=>{
      if(!n)return;
      if((k>8?-1:1)===sign){if(attacker===2)loss+=n;else safe+=n}
      else if(attacker===2||movable(attacker,k%8))take+=n;
      else loss+=n;
    });
    return {take,loss,safe,total:take+loss+safe};
  }
  const side=s=>s.red===s.seat?1:-1;
  const id=s=>String.fromCharCode(...s.b,10+s.seat,20+s.cd);
  const sig=s=>String.fromCharCode(...s.b);
  function turn(s,b,mech,progress,pool=s.pool){
    return {b,pool,red:s.red,seat:1-s.seat,cd:(s.cd&~(1<<s.seat))|(mech?1<<s.seat:0),
      quiet:progress?0:s.quiet+1};
  }
  // Visible play, plus chance events. Uniform dark rows and equivalent mechanisms
  // are not useful search branches; the original game's legal list stays unchanged.
  function moves(s,capturesOnly=false){
    const b=s.b,us=side(s),known=[],chance=[];
    for(let i=0;i<32;i++){
      const p=b[i],u=abs(p);
      if(u===DARK){if(!capturesOnly)chance.push({i:-1,j:i});continue}
      if(p*us<=0)continue;
      for(const ray of rays[i]){
        let j=ray[0],v=b[j],screen=-1;
        if(!v&&!capturesOnly)known.push({i,j,order:0});
        if(u===2){
          for(const k of ray)if(b[k]){
            if(screen===-1)screen=k;else{j=k;break}
          }
          if(screen===-1||j===ray[0])continue;
          v=b[j];
        }
        if(v===DARK){if(!capturesOnly)chance.push({i,j,screen});continue}
        if(v*us<0&&(u===2||movable(u,abs(v))))
          known.push({i,j,screen,take:true,order:5000+worth[abs(v)]-worth[u]/5});
      }
    }
    if(!capturesOnly&&!(s.cd&(1<<s.seat))){
      const seen=new Set([sig(s)]);
      for(const m of machines[s.seat]){
        const a=b.slice();
        for(const [from,to] of m.map)a[to]=b[from];
        const k=String.fromCharCode(...a);
        if(!seen.has(k)){known.push({m,b:a,order:-7});seen.add(k)}
      }
    }
    return {known,chance};
  }
  function external(a){
    if(a.m)return a.m.action;
    if(a.i===-1)return {type:'flip',r:a.j>>3,c:a.j%8};
    return {type:'move',from:cell(a.i),to:cell(a.j),kind:a.dark?'blind':a.take?'capture':'step',
      ...(a.screen>=0?{isCannonShot:true,screen:cell(a.screen)}:{})};
  }
  function play(s,a){
    if(a.m)return turn(s,a.b,true,false);
    const b=s.b.slice();b[a.j]=b[a.i];b[a.i]=0;
    return turn(s,b,false,a.take);
  }
  function reveal(s,a,k){
    const b=s.b.slice(),pool=s.pool.slice(),target=k<8?k:8-k;
    pool[k]--; b[a.j]=target;
    if(a.i>=0){
      const p=b[a.i],enemy=p*target<0;
      if(enemy||abs(p)===2)b[a.i]=0;
      if(enemy&&(abs(p)===2||movable(abs(p),abs(target))))b[a.j]=p;
    }
    return turn(s,b,false,true,pool);
  }
  // Material includes both known stones and the inferred inventory, so a mere
  // reveal cannot be mistaken for a material gain. Two generals are not kings.
  function evaluate(s,ply=0){
    const b=s.b,us=side(s),P=s.pool;
    let nr=0,nb=0,hr=0,hb=0,rm=0,bm=0,rc=0,bc=0,rp=0,bp=0,mat=0;
    for(let i=1;i<8;i++){hr+=P[i];hb+=P[i+8];mat+=(P[i]-P[i+8])*worth[i]}
    for(let i=0;i<32;i++){
      const p=b[i];if(!p||p===DARK)continue;
      if(p>0){nr++;rm=Math.max(rm,p);if(p===2)rc++;if(p===1)rp++;mat+=worth[p]}
      else{nb++;bm=Math.max(bm,-p);if(p===-2)bc++;if(p===-1)bp++;mat-=worth[-p]}
    }
    const n=nr+nb+hr+hb;
    let win=0;
    if(!nr&&!hr)win=-1;
    else if(!nb&&!hb)win=1;
    else if(!hb&&rm>bm&&rm!==2&&!(bc&&n>=3)&&!(rm===7&&bp))win=1;
    else if(!hr&&bm>rm&&bm!==2&&!(rc&&n>=3)&&!(bm===7&&rp))win=-1;
    if(win)return win*us*(WIN-ply);
    if(s.quiet>=60)return 0;
    mat+=((bm===7||P[15])?(rp+P[1])*47:0)-((rm===7||P[7])?(bp+P[9])*47:0);
    if(n<=3)mat-=((rc+P[2])-(bc+P[10]))*(n===2?485:120);
    let pos=0,ourBest=0,theirBest=0,ours=0,theirs=0;
    const late=hr+hb<5;
    for(let i=0;i<32;i++){
      let p=b[i];if(!p||p===DARK)continue;
      const u=abs(p),sign=p>0?1:-1;
      let score=4-rays[i].length,reach=0;
      for(const ray of rays[i]){
        let j=ray[0];
        if(!b[j])score+=4;
        if(u===2){
          let screen=false;
          for(const k of ray)if(b[k]){
            if(!screen){screen=true;j=-1;score+=3}else{j=k;break}
          }
          if(!screen||j===-1)continue;
        }
        const v=b[j];
        if(v===DARK||p*v>=0||(u!==2&&!movable(u,abs(v))))continue;
        const stake=worth[abs(v)];
        if(sign===us){ourBest=Math.max(ourBest,stake);ours+=stake}
        else{theirBest=Math.max(theirBest,stake);theirs+=stake}
      }
      if(late&&u!==2){
        for(let j=0;j<32;j++){
          const v=b[j];if(!v||v===DARK||v*p>0||!movable(u,abs(v)))continue;
          const d=abs((i>>3)-(j>>3))+abs(i%8-j%8);
          reach=Math.max(reach,(10-d)*(movable(abs(v),u)?3:11));
        }
      }
      pos+=sign*(score+reach);
    }
    const tempo=ourBest*.65-theirBest*.18+Math.min(1400,ours)*.07-Math.min(1400,theirs)*.055;
    const cd=(s.cd&(1<<s.seat)?-10:0)+(s.cd&(1<<(1-s.seat))?10:0);
    return (mat+pos)*us+tempo+cd;
  }
  function choose(s,tier='hard',history=[],options={}){
    if(s.over)return null;
    const [depthCap,millis]=limits[tier]||limits.hard;
    const start=performance.now(),deadline=start+(options.ms??millis);
    const cap=options.depth??depthCap, cache=new Map(), timeout={};
    let nodes=0,depth=0;
    const tick=()=>{if((++nodes&127)===0&&performance.now()>=deadline)throw timeout};
    const {known,chance}=moves(s);
    if(s.red<0){
      const choices=chance.filter(a=>a.j%8===3||a.j%8===4);
      return {action:external(choices[Math.floor(Math.random()*choices.length)]),depth:0,nodes:0};
    }
    const repeat=history.slice(-14).map(x=>typeof x==='string'?x:sig(x));
    // Expectation over all distinct public ranks, weighted without replacement.
    // At the root the strongest candidates get an explicit capture reply.
    function expected(t,a,reply=false){
      let sum=0,count=0;
      for(let k=1;k<16;k++)if(t.pool[k]){
        const child=reveal(t,a,k);
        let v=evaluate(child,1);
        if(reply&&abs(v)<WIN-500){
          const hits=moves(child,true).known;
          for(const hit of hits)v=Math.max(v,-evaluate(play(child,hit),2));
        }
        sum-=v*t.pool[k];count+=t.pool[k];nodes++;
      }
      return sum/count;
    }
    // At deeper nodes retain a plausible uncertain alternative. Near the end
    // enumerate every site. Earlier, prefer attacks and flips far from danger.
    function riskOption(t,list){
      if(!list.length)return -INF;
      const total=t.pool.reduce((a,b)=>a+b,0);
      let best=-INF;
      if(total<=3){
        for(const a of list)best=Math.max(best,expected(t,a));
        return best;
      }
      let flip=null,risk=INF;
      for(const a of list){
        if(a.i!==-1){best=Math.max(best,expected(t,a));continue}
        let n=0;
        for(const ray of rays[a.j]){
          const v=t.b[ray[0]]; if(v!==DARK&&v)n+=v*side(t)<0?4:1;
        }
        if(n<risk){risk=n;flip=a}
      }
      return flip?Math.max(best,expected(t,flip)):best;
    }
    function calm(t,alpha,beta,ply,left){
      tick();
      let value=evaluate(t,ply);
      if(abs(value)>WIN-500||!left||t.quiet>=60)return value;
      const hits=moves(t,true).known;
      if(!hits.length)return value;
      // The static score already contains capture tempo; replace that term
      // by concrete exchanges when the next capture is explored.
      value=Math.min(value,-evaluate({...t,seat:1-t.seat},ply)+40);
      if(value>=beta)return value;
      for(const hit of hits.sort((a,b)=>b.order-a.order)){
        const v=-calm(play(t,hit),-beta,-Math.max(alpha,value),ply+1,left-1);
        if(v>value)value=v;
        if(value>=beta)break;
      }
      return value;
    }
    function search(t,d,alpha,beta,ply){
      tick();
      if(d<=0)return calm(t,alpha,beta,ply,cap>=4?2:1);
      const initial=evaluate(t,ply);
      if(abs(initial)>WIN-500||t.quiet>=60)return initial;
      const key=id(t)+','+t.quiet+','+d,old=cache.get(key);
      if(old!==undefined)return old;
      const {known:k,chance:c}=moves(t);
      if(!k.length&&!c.length)return -WIN+ply;
      const floor=alpha;
      let best=riskOption(t,c);
      if(best>=beta)return best;
      if(k.length===0&&best===-INF)return initial;
      for(const a of k){
        a.child=play(t,a);
        a.order-=evaluate(a.child,ply+1);
      }
      k.sort((a,b)=>b.order-a.order);
      for(const a of k){
        const score=-search(a.child,d-1,-beta,-Math.max(alpha,best),ply+1);
        if(score>best)best=score;
        if(best>=beta)return best;
      }
      if(best>floor)cache.set(key,best);
      return best;
    }
    for(const a of chance){
      a.dark=true;a.value=expected(s,a,cap>=2);
    }
    for(const a of known){
      a.child=play(s,a);
      const recent=sig(a.child);
      a.penalty=repeat.filter(x=>x===recent).length*95+(a.m?5:0);
      a.value=-evaluate(a.child,1)-a.penalty;
    }
    const all=known.concat(chance);
    if(!all.length){
      // If every effective move is a symmetry, any nonempty line is legal.
      const m=machines[s.seat].find(m=>m.map.some(([from])=>s.b[from]));
      return m&&!(s.cd&(1<<s.seat))?{action:m.action,depth:0,nodes}:null;
    }
    depth=1;
    for(let d=2;d<=cap;d++){
      try{
        known.sort((a,b)=>b.value-a.value);
        let alpha=-INF;
        for(const a of known){
          const val=-search(a.child,d-1,-INF,-alpha-a.penalty,1)-a.penalty;
          a.next=val;
          if(val>alpha)alpha=val;
        }
        for(const a of known)a.value=a.next;
        depth=d;
        if(alpha>=WIN-2||!known.length||performance.now()>=deadline)break;
      }catch(e){if(e===timeout)break;throw e}
    }
    if(tier==='easy')for(const a of all)a.value+=Math.random()*290-(a.m?100:0);
    all.sort((a,b)=>b.value-a.value);
    const a=all[0];
    return {action:external(a),depth,nodes,ms:Math.round(performance.now()-start)};
  }
  root.ChessAI={workerSource:'('+initSearch.toString()+')(self)',publicState,choose,outcomes,sig,chooseAction:(state,tier)=>choose(publicState(state),tier)?.action,
    debug:{moves,external,play,reveal,evaluate}};
  if(typeof document==='undefined'&&typeof root.postMessage==='function'){
    root.onmessage=e=>{const {s,tier,history}=e.data;root.postMessage(choose(s,tier,history))};
  }
})(globalThis);

