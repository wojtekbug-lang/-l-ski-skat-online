import {Room} from "./Room.js";
export {Room};
const PT=[0,0,0,3,4,10,11,2];
Object.assign(Room.prototype, {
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
  if(!g||g.game<0||this.timer) return;
  const full=g.trick.length===3;
  if(!full&&(this.sessions.has(g.seats[g.turn].id)||!g.seats[g.turn].hand.length)) return;
  this.timer=setTimeout(()=>{
   this.timer=null;
   if(full){g.trick=[];this.update();this.next();}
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
});
