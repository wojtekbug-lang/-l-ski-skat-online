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

export class Room {
 constructor(ctx) { this.ctx=ctx; this.sessions=new Map(); }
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
  server.addEventListener("message",ev=>{try{const m=JSON.parse(ev.data);if(m.type==="ping")server.send(JSON.stringify({type:"pong"}));if(m.type==="deal")this.deal(id);}catch{}});
  const remove=()=>{this.sessions.delete(id);this.broadcast();};
  server.addEventListener("close",remove);server.addEventListener("error",remove);
  server.send(JSON.stringify({type:"welcome",id}));
  this.broadcast();
  return new Response(null,{status:101,webSocket:client});
 }
 deal(from) {
  if (from!==this.sessions.keys().next().value) {
   this.sessions.get(from)?.ws.send(JSON.stringify({type:"error",message:"Rozdawać może tylko gospodarz."}));
   return;
  }
  const deck=Array.from({length:32},(_,i)=>i), r=new Uint32Array(32);
  crypto.getRandomValues(r);
  for(let i=31;i>0;i--){const j=r[i]%(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  let n=0;
  for(const x of this.sessions.values()){x.ws.send(JSON.stringify({type:"hand",cards:deck.slice(n,n+10)}));n+=10;}
 }
 broadcast() {
  const players=[...this.sessions.values()].map(x=>({name:x.name,host:x.host}));
  const msg=JSON.stringify({type:"state",players});
  for(const x of this.sessions.values())try{x.ws.send(msg)}catch{}
 }
}
