(()=>{
const S=[["🌰","Żołędzie","#6d4c1d"],["🍃","Zielone","#2e7d32"],["♥","Serca","#c62828"],["🔔","Dzwonki","#a06a00"]];
const R=["7","8","9","Wyżnik","Król","10","As","Dolnik"];
const box=document.createElement("div");
box.innerHTML='<button id="deal">Rozdaj karty</button><div id="hand" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0"></div>';
const room=document.getElementById("room");
room.insertBefore(box,document.getElementById("leave"));
const hand=box.querySelector("#hand");
box.querySelector("#deal").onclick=()=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify({type:"deal"}))};
const order=c=>(c%8===7?0:1+(c>>3))*10+(c%8===7?c>>3:7-c%8);
function show(cards){
 hand.innerHTML="";
 cards.sort((a,b)=>order(a)-order(b)).forEach(c=>{
  const s=S[c>>3], d=document.createElement("div");
  d.style.cssText="width:62px;padding:10px 2px;border:1px solid #999;border-radius:8px;text-align:center;background:#fff;font-size:13px;color:"+s[2];
  d.innerHTML="<b>"+R[c%8]+"</b><br><span style='font-size:22px'>"+s[0]+"</span><br>"+s[1];
  hand.appendChild(d);
 });
}
const old=connect;
connect=function(code,create){
 hand.innerHTML="";
 old(code,create);
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.type==="hand")show(m.cards)});
};
})();
