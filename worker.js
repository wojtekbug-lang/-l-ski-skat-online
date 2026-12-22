export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/api/create" && request.method === "POST") {
   const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
   let code = "";
   for (let i=0;i<6;i++) code += alphabet[Math.floor(Math.random()*alphabet.length)];
   const id = env.ROOMS.idFromName(code);
   const stub = env.ROOMS.get(id);
   await stub.fetch("https://room/init", {method:"POST"});
   return Response.json({code});
  }
  const match = url.pathname.match(/^\/room\/([A-Z0-9]{6})$/);
  if (match) {
   const id = env.ROOMS.idFromName(match[1]);
   return env.ROOMS.get(id).fetch(request);
  }
  if (url.pathname === "/") return env.ASSETS.fetch(request);
  return new Response("Not found", {status:404});
 }
};

const PT=[0,0,0,3,4,10,11,2];
export class Room {
 constructor(ctx) { this.sessions=new Map(); this.g=null; this.round=0; }
 async fetch(request) {
  const url=new URL(request.url);
  if (request.method==="POST") return new Response("ready");
  if (request.headers.get("Upgrade")!=="websocket") return new Response("WebSocket required",{status:426});
  const name=(url.searchParams.get("name")||"Gracz").slice(0,18);
  const host=url.searchParams.get("host")==="1";
  if (this.sessions.size>=3) return new Response("Pokój jest pełny.",{status:409});
  const pair=new WebSocketPair(), client=pair[0], server=pair[1]; server.accept();
  const id=crypto.randomUUID();
  this.sessions.set(id,{ws:server,name,host});
  server.addEventListener("message",ev=>{try{this.message(id,JSON.parse(ev.data))}catch{}});
  const remove=()=>{this.sessions.delete(id);this.broadcast();this.next();};
  server.addEventListener("close",remove);server.addEventListener("error",remove);
  this.broadcast();
  return new Response(null,{status:101,webSocket:client});
 }
 message(id,m) {
  const boss=id===this.sessions.keys().next().value, g=this.g;
  if (m.type==="deal"&&boss) this.deal();
  if (!g) return;
  if (m.type==="start"&&boss&&g.game<0&&[0,1,2].includes(m.declarer)&&[0,1,2,3,4].includes(m.game)) {
   g.game=m.game; g.declarer=m.declarer;
   g.points[m.declarer]+=g.skat.reduce((a,c)=>a+PT[c%8],0);
   this.update(); this.next();
  }
  if (m.type==="play"&&g.seats[g.turn]?.id===id) this.play(m.card);
 }
 deal() {
  const deck=Array.from({length:32},(_,i)=>i), r=new Uint32Array(32);
  crypto.getRandomValues(r);
  for(let i=31;i>0;i--){const j=r[i]%(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  const seats=[...this.sessions].map(([id,x])=>({id,name:x.name}));
  while(seats.length<3) seats.push({id:null,name:"Komputer "+(seats.length+1)});
  seats.forEach((s,i)=>s.hand=deck.slice(i*10,i*10+10));
  clearTimeout(this.timer); this.timer=null;
  this.g={seats,skat:deck.slice(30),game:-1,declarer:-1,turn:this.round++%3,trick:[],points:[0,0,0]};
  this.update();
 }
 trump(c) { return c%8===7||(this.g.game<4&&c>>3===this.g.game); }
 suit(c) { return this.trump(c)?4:c>>3; }
 power(c) { return c%8===7?200-(c>>3):(this.trump(c)?100:0)+c%8; }
 beats(c,best) { return this.suit(c)===this.suit(best)?this.power(c)>this.power(best):this.trump(c); }
 best() { return this.g.trick.reduce((b,x)=>this.beats(x.c,b.c)?x:b); }
 legal(p) {
  const g=this.g, h=g.seats[p].hand;
  if(!g.trick.length) return h;
  const f=h.filter(c=>this.suit(c)===this.suit(g.trick[0].c));
  return f.length?f:h;
 }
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
 }
 next() {
  const g=this.g;
  if(!g||g.game<0||this.timer) return;
  const full=g.trick.length===3;
  if(!full&&(this.sessions.has(g.seats[g.turn].id)||!g.seats[g.turn].hand.length)) return;
  this.timer=setTimeout(()=>{
   this.timer=null;
   if(full){g.trick=[];this.update();this.next();}
   else this.play(this.bot());
  },full?2000:900);
 }
 bot() {
  const g=this.g, p=g.turn;
  const low=[...this.legal(p)].sort((a,b)=>PT[a%8]-PT[b%8]||this.power(a)-this.power(b));
  if(!g.trick.length) return low.find(c=>c%8===6&&!this.trump(c))??low[0];
  const best=this.best();
  if(p!==g.declarer&&best.p!==g.declarer) ret
