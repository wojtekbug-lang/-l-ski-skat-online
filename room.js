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
 update() {
  const g=this.g, boss=this.sessions.keys().next().value;
  g.seats.forEach((s,me)=>this.sessions.get(s.id)?.ws.send(JSON.stringify({
   type:"game",me,boss:s.id===boss,names:g.seats.map(x=>x.name),hand:s.hand,
   legal:g.game>=0&&g.turn===me&&g.trick.length<3?this.legal(me):[],
   game:g.game,declarer:g.declarer,turn:g.turn,trick:g.trick,points:g.points,
   over:g.game>=0&&g.seats.every(x=>!x.hand.length)
  })));
 }
 broadcast() {
  const players=[...this.sessions.values()].map(x=>({name:x.name,host:x.host}));
  const msg=JSON.stringify({type:"state",players});
  for(const x of this.sessions.values())try{x.ws.send(msg)}catch{}
 }
}
