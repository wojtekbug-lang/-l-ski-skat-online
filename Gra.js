import {Room} from "./room.js";
export {Room};
const PT=[0,0,0,3,4,10,11,2], NP=[0,1,2,5,6,3,7,4];
Object.assign(Room.prototype, {
 async fetch(request) {
  const url=new URL(request.url);
  if(request.method==="POST") return new Response("ready");
  if(request.headers.get("Upgrade")!=="websocket") return new Response("WebSocket required",{status:426});
  const id=url.searchParams.get("key")||crypto.randomUUID(), old=this.sessions.get(id);
  if(!old&&this.sessions.size>=3) return new Response("Pokój jest pełny.",{status:409});
  const pair=new WebSocketPair(), server=pair[1]; server.accept();
  const name=(url.searchParams.get("name")||"Gracz").slice(0,18);
  this.sessions.set(id,{ws:server,name,host:url.searchParams.get("host")==="1"||!!old?.host});
  this.owner=this.owner||id;
  if(old) try{old.ws.close()}catch{}
  server.addEventListener("message",ev=>{try{this.message(id,JSON.parse(ev.data))}catch{}});
  const gone=()=>{if(this.sessions.get(id)?.ws===server){this.sessions.delete(id);this.broadcast();}};
  server.addEventListener("close",gone);server.addEventListener("error",gone);
  this.broadcast();
  if(this.g){this.update();this.next();}
  return new Response(null,{status:101,webSocket:pair[0]});
 },
 bossId() { return this.sessions.has(this.owner)?this.owner:this.sessions.keys().next().value; },
 leave(id) {
  this.g?.seats.forEach(x=>{if(x.id===id)x.id=null});
  this.sessions.delete(id); this.broadcast();
  if(this.g){this.update();this.next();}
 },
 message(id,m) {
  if(m.type==="leave") return this.leave(id);
  const boss=id===this.bossId(), g=this.g;
  if(m.type==="deal"&&boss) return this.deal();
  if(!g) return;
  const mine=g.declarer>=0&&g.seats[g.declarer].id===id;
  if(m.type==="bid"&&g.step==="bid"&&g.seats[this.actor()].id===id) this.bidding(!!m.yes);
  else if(m.type==="skat"&&mine&&g.step==="skat") this.takeSkat(m.take);
  else if(m.type==="discard"&&mine&&g.step==="discard") { if(!this.discard(m.cards)) return; }
  else if(m.type==="choose"&&mine&&g.step==="choose") return this.start(m.game);
  else if(m.type==="play"&&g.step==="play"&&g.seats[g.turn].id===id) return this.play(m.card);
  else return;
  this.update(); this.next();
 },
 takeSkat(take) {
  const g=this.g;
  if(take) { g.hand=false; g.seats[g.declarer].hand.push(...g.skat); g.skat=[]; g.step="discard"; }
  else g.step="choose";
 },
 discard(cards) {
  const g=this.g, h=g.seats[g.declarer].hand;
  if(!Array.isArray(cards)||new Set(cards).size!==2||cards.length!==2||!cards.every(c=>h.includes(c))) return false;
  g.seats[g.declarer].hand=h.filter(c=>!cards.includes(c));
  g.skat=[...cards]; g.step="choose";
  return true;
 },
 start(game) {
  const g=this.g;
  if(![0,1,2,3,4,5,6].includes(game)) return;
  if(game>=5&&[0,0,0,0,0,[23,35],[46,59]][game][g.hand?1:0]<g.bid) return;
  g.game=game; g.step="play";
  g.all=[...g.seats[g.declarer].hand,...g.skat];
  if(game<5) g.points[g.declarer]+=g.skat.reduce((a,c)=>a+PT[c%8],0);
  this.update(); this.next();
 },
 choice(h) {
  const n=[0,1,2,3].map(s=>h.filter(c=>c%8!==7&&c>>3===s).length);
  const jacks=h.filter(c=>c%8===7).length, aces=h.filter(c=>c%8===6).length;
  return jacks>=3&&aces>=2?4:n.indexOf(Math.max(...n));
 },
 auto() {
  const g=this.g;
  if(g.step==="bid") {
   const max=this.botMax(g.seats[this.actor()].hand);
   this.bidding((g.ask?(g.stage===3?18:this.nextBid()):g.bid)<=max);
   this.update(); return this.next();
  }
  const h=g.seats[g.declarer].hand;
  if(g.step==="skat") this.takeSkat(true);
  else if(g.step==="discard") {
   const t=this.choice(h);
   const value=c=>{
    if(c%8===7) return 100;
    if(t<4&&c>>3===t) return 50+PT[c%8];
    if(c%8===6) return 40;
    const same=h.filter(x=>x%8!==7&&x>>3===c>>3);
    if(c%8===5&&!same.some(x=>x%8===6)) return 0;
    return same.length*5+PT[c%8];
   };
   this.discard([...h].sort((a,b)=>value(a)-value(b)).slice(0,2));
  }
  else {
   const t=this.choice(h), base=[12,11,10,9,24];
   return this.start(base[t]*(this.matadors([...h,...g.skat],t).n+1)<g.bid?4:t);
  }
  this.update(); this.next();
 },
 trump(c) { return this.g.game<5&&(c%8===7||(this.g.game<4&&c>>3===this.g.game)); },
 suit(c) { return this.trump(c)?4:c>>3; },
 power(c) { return this.g.game>=5?NP[c%8]:c%8===7?200-(c>>3):(this.trump(c)?100:0)+c%8; },
 beats(c,best) { return this.suit(c)===this.suit(best)?this.power(c)>this.power(best):this.trump(c); },
 best() { return this.g.trick.reduce((b,x)=>this.beats(x.c,b.c)?x:b); },
 legal(p) {
  const g=this.g, h=g.seats[p].hand;
  if(!g.trick.length) return h;
  const f=h.filter(c=>this.suit(c)===this.suit(g.trick[0].c));
  return f.length?f:h;
 },
 play(c) {
  const g=this.g, p=g.turn;
  if(g.step!=="play"||g.trick.length===3||!this.legal(p).includes(c)) return;
  g.seats[p].hand=g.seats[p].hand.filter(x=>x!==c);
  g.trick.push({p,c});
  g.turn=(p+1)%3;
  if(g.trick.length===3) {
   const w=this.best().p;
   g.points[w]+=g.trick.reduce((a,x)=>a+PT[x.c%8],0);
   g.turn=w; g.tricks[w]++;
   if((g.game>=5&&w===g.declarer)||g.seats.every(x=>!x.hand.length)) this.finish();
  }
  this.update(); this.next();
 },
 next() {
  const g=this.g;
  if(!g||this.timer||g.step==="passed") return;
  const full=g.trick.length===3;
  if(g.step==="end"&&!full) return;
  if(!full) {
   const p=g.step==="bid"?this.actor():g.step==="play"?g.turn:g.declarer;
   if(g.seats[p].id||(g.step==="play"&&!g.seats[p].hand.length)) return;
  }
  this.timer=setTimeout(()=>{
   this.timer=null;
   if(full){g.trick=[];this.update();this.next();}
   else if(g.step!=="play") this.auto();
   else this.play(this.bot());
  },full?2000:900);
 },
 bot() {
  const g=this.g, p=g.turn;
  const low=[...this.legal(p)].sort((a,b)=>PT[a%8]-PT[b%8]||this.power(a)-this.power(b));
  if(!g.trick.length) return g.game>=5?[...low].sort((a,b)=>this.power(a)-this.power(b))[0]:low.find(c=>c%8===6&&!this.trump(c))??low[0];
  const best=this.best();
  if(g.game>=5) return p===g.declarer?[...low].reverse().find(c=>!this.beats(c,best.c))??low[0]:low[0];
  if(p!==g.declarer&&best.p!==g.declarer) return [...low].reverse().find(c=>!this.trump(c))??low[0];
  return low.find(c=>this.beats(c,best.c))??low[0];
 },
 update() {
  const g=this.g, boss=this.bossId(), d=g.declarer;
  const actor=g.step==="bid"?this.actor():g.step==="play"?g.turn:d;
  const scores=g.seats.map(x=>x.name+": "+(this.score[x.key]||0)).join(" · ");
  g.seats.forEach((s,me)=>this.sessions.get(s.id)?.ws.send(JSON.stringify({
   type:"game",me,boss:s.id===boss,names:g.seats.map(x=>x.name),hand:s.hand,scores,
   step:g.step,actor,declarer:d,game:g.game,trick:g.trick,result:g.result,
   bid:g.bid,ask:g.ask,next:g.stage===3?18:this.nextBid(),said:g.said,noskat:g.hand,fore:g.fore,
   legal:g.step==="play"&&g.turn===me&&g.trick.length<3?this.legal(me):[],
   open:g.game===6&&me!==d?g.seats[d].hand:[],
   skat:g.step==="end"?g.skat:[]
  })));
 },
});
