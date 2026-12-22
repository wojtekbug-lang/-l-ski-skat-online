(()=>{
const S=[["🌰","Żołędzie","#6d4c1d"],["🍃","Zielone","#2e7d32"],["♥","Serca","#c62828"],["🔔","Dzwonki","#a06a00"]];
const R=["7","8","9","Wyżnik","Król","10","As","Dolnik"], G=["Żołędzie","Zielone","Serca","Dzwonki","Grand"];
const $=i=>document.getElementById(i);
const box=document.createElement("div");
box.innerHTML='<button id="deal">Rozdaj karty</button><div id="info" class="status"></div><div id="setup" class="hidden">Kto gra? <select id="who"></select> W co? <select id="what"></select> <button id="start">Start</button></div><h3>Stół</h3><div id="table" style="display:flex;gap:6px;min-height:90px"></div><h3>Twoje karty</h3><div id="hand" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0"></div>';
$("room").insertBefore(box,$("leave"));
G.forEach((n,i)=>$("what").add(new Option(n,i)));
const send=m=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(m))};
$("deal").onclick=()=>send({type:"deal"});
$("start").onclick=()=>send({type:"start",declarer:+$("who").value,game:+$("what").value});
const order=c=>c%8===7?c>>3:10+(c>>3)*10+7-c%8;
function card(c){
 const s=S[c>>3], d=document.createElement("div");
 d.style.cssText="width:62px;padding:8px 2px;border:2px solid #999;border-radius:8px;text-align:center;background:#fff;font-size:12px;color:"+s[2];
 d.innerHTML="<b>"+R[c%8]+"</b><br><span style='font-size:22px'>"+s[0]+"</span><br>"+s[1];
 return d;
}
function show(m){
 $("deal").classList.toggle("hidden",!m.boss);
 $("setup").classList.toggle("hidden",!(m.boss&&m.game<0));
 if(m.game<0){const v=$("who").value;$("who").innerHTML="";m.names.forEach((n,i)=>$("who").add(new Option(n,i)));$("who").value=v||m.me;}
 let t="Czekamy, aż gospodarz wybierze grę.";
 if(m.game>=0){
  t="Gra "+m.names[m.declarer]+": "+G[m.game]+". "+(m.turn===m.me?"TWÓJ RUCH":"Ruch: "+m.names[m.turn]);
  if(m.over){const p=m.points[m.declarer];t=m.names[m.declarer]+" "+(p>60?"WYGRYWA":"PRZEGRYWA")+" ("+p+" pkt)";}
 }
 $("info").textContent=t;
 $("table").innerHTML="";
 m.trick.forEach(x=>{const w=document.createElement("div");w.textContent=m.names[x.p];w.appendChild(card(x.c));$("table").appendChild(w)});
 $("hand").innerHTML="";
 m.hand.sort((a,b)=>order(a)-order(b)).forEach(c=>{
  const d=card(c);
  if(m.legal.includes(c)){d.style.borderColor="#245b35";d.style.background="#edf5ee";d.onclick=()=>send({type:"play",card:c});}
  $("hand").appendChild(d);
 });
}
const old=connect;
connect=function(code,create){
 ["hand","table","info"].forEach(i=>$(i).innerHTML="");
 old(code,create);
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.type==="game")show(m)});
};
})();
