const PT=[0,0,0,3,4,10,11,2], BASE=[12,11,10,9,24], NV={5:[23,35],6:[46,59]};
const VALUES=[...new Set([23,35,46,59,...BASE.flatMap((b,i)=>Array.from({length:i<4?17:10},(_,k)=>b*(k+2)))])].sort((a,b)=>a-b);
export class Room {
 constructor(ctx) { this.sessions=new Map(); this.g=null; this.round=0; this.order=[]; this.score={}; }
 broadcast() {
  const players=[...this.sessions.values()].map(x=>({name:x.name,host:x.host}));
  const msg=JSON.stringify({type:"state",players});
  for(const x of this.sessions.values())try{x.ws.send(msg)}catch{}
 }
 deal() {
  const deck=Array.from({length:32},(_,i)=>i), r=new Uint32Array(32);
  crypto.getRandomValues(r);
  for(let i=31;i>0;i--){const j=r[i]%(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  this.order=this.order.filter(id=>this.sessions.has(id));
  for(const id of this.sessions.keys()) if(!this.order.includes(id)) this.order.push(id);
  const seats=this.order.map(id=>({id,key:id,name:this.sessions.get(id).name}));
  while(seats.length<3) { const n="Komputer "+(seats.length+1); seats.push({id:null,key:n,name:n}); }
  seats.forEach((s,i)=>s.hand=deck.slice(i*10,i*10+10));
  clearTimeout(this.timer); this.timer=null;
  const f=this.round++%3;
  this.g={seats,skat:deck.slice(30),game:-1,declarer:-1,turn:f,trick:[],points:[0,0,0],tricks:[0,0,0],
   step:"bid",stage:1,fore:f,bidder:(f+1)%3,holder:f,ask:true,bid:0,said:"",result:"",hand:true};
  this.update(); this.next();
 }
 nextBid() { return VALUES.find(v=>v>this.g.bid); }
 actor() { const g=this.g; return g.ask?g.bidder:g.holder; }
 bidding(yes) {
  const g=this.g, a=this.actor();
  if(g.ask&&g.stage<3&&!this.nextBid()) yes=false;
  g.said=g.seats[a].name+": "+(!yes?"pas":g.ask?(g.stage===3?18:this.nextBid()):"trzymam");
  if(g.stage===3) {
   if(yes) { g.bid=18; this.win(a); } else g.step="passed";
   return;
  }
  if(yes) { if(g.ask) g.bid=this.nextBid(); g.ask=!g.ask; return; }
  const w=g.ask?g.holder:g.bidder;
  if(g.stage===1) { g.stage=2; g.holder=w; g.bidder=(g.fore+2)%3; g.ask=true; }
  else if(g.bid) this.win(w);
  else { g.stage=3; g.bidder=g.fore; g.ask=true; }
 }
 win(p) { this.g.declarer=p; this.g.step="skat"; }
 matadors(cards,game) {
  const seq=[7,15,23,31];
  if(game<4) for(let r=6;r>=0;r--) seq.push(game*8+r);
  const have=cards.includes(seq[0]);
  let n=1; while(n<seq.length&&cards.includes(seq[n])===have) n++;
  return {n,have};
 }
 botMax(h) {
  const t=this.choice(h), jacks=h.filter(c=>c%8===7).length, aces=h.filter(c=>c%8===6).length;
  const trumps=jacks+h.filter(c=>c%8!==7&&c>>3===t).length;
  if(t<4&&!(trumps>=5||(trumps===4&&aces>=2))) return 0;
  return BASE[t]*(this.matadors(h,t).n+1);
 }
 finish() {
  const g=this.g, d=g.declarer, p=g.points[d], name=g.seats[d].name;
  let value, won, text;
  if(g.game>=5) {
   value=NV[g.game][g.hand?1:0]; won=g.tricks[d]===0;
   text=won?"nie wziął żadnej lewy":"wziął lewę";
  } else {
   const m=this.matadors(g.all,g.game), all=g.tricks[d]===10, none=g.tricks[d]===0;
   const extra=(g.hand?1:0)+(p>=90||p<=30?1:0)+(all||none?1:0);
   const mult=m.n+1+extra;
   value=BASE[g.game]*mult; won=p>60;
   text=p+" pkt, "+(m.have?"z ":"bez ")+m.n+", mnożnik "+mult;
   if(value<g.bid) { won=false; value=BASE[g.game]*Math.ceil(g.bid/BASE[g.game]); text+=", przelicytował"; }
  }
  const change=won?value:-2*value, key=g.seats[d].key;
  this.score[key]=(this.score[key]||0)+change;
  g.result=name+" "+(won?"WYGRYWA":"PRZEGRYWA")+" ("+text+"): "+(change>0?"+":"")+change;
  g.step="end";
 }
}
