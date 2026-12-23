import {Room} from "./room.js";
export {Room};
const PT=[0,0,0,3,4,10,11,2];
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
  if(m.type==="declare"&&boss&&g.declarer<0&&[0,1,2].includes(m.declarer)) g.declarer=m.declarer;
  else if(m.type==="skat"&&mine&&g.step==="skat") this.takeSkat(m.take);
  else if(m.type==="discard"&&mine&&g.step==="discard") { if(!this.discard(m.cards)) return; }
  else if(m.type==="choose"&&mine&&g.step==="choose") return this.start(m.game);
  else if(m.type==="play"&&g.seats[g.turn].id===id) return this.play(m.card);
  else return;
  this.update(); this.next();
 },
 takeSkat(take) {
  const g=this.g;
  if(take) { g.seats[g.declarer].hand.push(...g.skat); g.skat=[]; g.step="discard"; }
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
  if(![0,1,2,3,4].includes(game)) return;
  g.game=game; g.step="play";
  g.points[g.declarer]+=g.skat.reduce((a,c)=>a+PT[c%8],0);
  this.update(); this.next();
 },
 choice(h) {
  const n=[0,1,2,3].map(s=>h.filter(c=>c%8!==7&&c>>3===s).length);
  const jacks=h.filter(c=>c%8===7).length, aces=h.filter(c=>c%8===6).length;
  return jacks>=3&&aces>=2?4:n.indexOf(Math.max(...n));
 },
 auto() {
  const g=this.g, h=g.seats[g.declarer].hand;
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
  else return this.start(this.choice(h));
  this.update(); this.next();
 },
 trump(c) { return c%8===7||(this.g.game<4&&c>>3===this.g.game); },
 suit(c) { return this.trump(c)?4:c>>3; },
 power(c) { return c%8===7?200-(c>>3):(this.trump(c)?100:0)+c%8; },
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
  if(g.game<0||g.trick.length===3||!this.legal(p).includes(c)) return;
  g.seats[p].hand=g.seats[p].hand.filter(x=>x!==c);
  g.trick.push({p,c});
  g.turn=(p+1)%3;
  if(g.trick.length===3) {
   const w=this.best().p;
   g.points[w]+=g.trick.reduce((a,x)=>a+PT[x.c%8],0);
   g.turn=w;
  }
  this.update(); this.next();
 },
 next() {
  const g=this.g;
  if(!g||this.timer) return;
  const full=g.trick.length===3;
  if(g.game<0) { if(g.declarer<0||g.seats[g.declarer].id) return; }
  else if(!full&&(g.seats[g.turn].id||!g.seats[g.turn].hand.length)) return;
  this.timer=setTimeout(()=>{
   this.timer=null;
   if(full){g.trick=[];this.update();this.next();}
   else if(g.game<0) this.auto();
   else this.play(this.bot());
  },full?2000:900);
 },
 bot() {
  const g=this.g, p=g.turn;
  const low=[...this.legal(p)].sort((a,b)=>PT[a%8]-PT[b%8]||this.power(a)-this.power(b));
  if(!g.trick.length) return low.find(c=>c%8===6&&!this.trump(c))??low[0];
  const best=this.best();
  if(p!==g.declarer&&best.p!==g.declarer) return [...low].reverse().find(c=>!this.trump(c))??low[0];
  return low.find(c=>this.beats(c,best.c))??low[0];
 },
 update() {
  const g=this.g, boss=this.bossId();
  g.step=g.step||"skat";
  const over=g.game>=0&&g.seats.every(x=>!x.hand.length);
  g.seats.forEach((s,me)=>this.sessions.get(s.id)?.ws.send(JSON.stringify({
   type:"game",me,boss:s.id===boss,names:g.seats.map(x=>x.name),hand:s.hand,
   step:g.declarer<0?"who":g.step,
   legal:g.game>=0&&g.turn===me&&g.trick.length<3?this.legal(me):[],
   game:g.game,declarer:g.declarer,turn:g.turn,trick:g.trick,points:g.points,
   skat:over?g.skat:[],over
  })));
 },
});
