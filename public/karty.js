(()=>{
const S=[["🌰","Żołędzie","#6d4c1d"],["🍃","Zielone","#2e7d32"],["♥","Serca","#c62828"],["🔔","Dzwonki","#a06a00"]];
const R=["7","8","9","Wyżnik","Król","10","As","Dupek"], G=["Żołędzie","Zielone","Serca","Dzwonki","Grand","Null","Null otwarty"];
const $=i=>document.getElementById(i);
const box=document.createElement("div");
box.innerHTML='<button id="deal">Rozdaj karty</button><div id="info" class="status"></div><div id="act"></div><div id="scores" class="muted"></div><div id="open" style="display:flex;flex-wrap:wrap;gap:6px"></div><h3>Stół</h3><div id="table" style="display:flex;gap:6px;min-height:90px"></div><h3>Twoje karty</h3><div id="hand" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0"></div>';
$("room").insertBefore(box,$("leave"));
const send=m=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(m))};
$("deal").onclick=()=>send({type:"deal"});
let sel=[];
function btn(text,fn){const b=document.createElement("button");b.textContent=text;b.onclick=fn;$("act").appendChild(b);return b;}
const NP=[0,1,2,5,6,3,7,4];
let game=-1;
const order=c=>game>=5?(c>>3)*10+7-NP[c%8]:c%8===7?c>>3:((c>>3)===game?1:2+(c>>3))*10+7-c%8;
function card(c){
 const s=S[c>>3], d=document.createElement("div");
 d.style.cssText="width:62px;padding:8px 2px;border:2px solid #999;border-radius:8px;text-align:center;background:#fff;font-size:12px;color:"+s[2];
 d.innerHTML="<b>"+R[c%8]+"</b><br><span style='font-size:22px'>"+s[0]+"</span><br>"+s[1];
 return d;
}
function show(m){
 $("deal").classList.toggle("hidden",!m.boss);
 const mine=m.declarer===m.me, my=m.actor===m.me, who=m.names[m.declarer];
 game=m.game;
 if(m.step!=="discard")sel=[];
 $("act").innerHTML="";
 let t;
 if(m.step==="bid"){
  t=(m.said?m.said+". ":"Zaczyna "+m.names[m.actor]+". ")+"Stawka: "+(m.bid||"brak")+". ";
  t+=my?"Twoja kolej.":"Czekamy: "+m.names[m.actor];
  if(my){if(!m.ask||m.next)btn(m.ask?"Mówię "+m.next:"Trzymam "+m.bid,()=>send({type:"bid",yes:true}));btn("Pas",()=>send({type:"bid",yes:false}));}
 } else if(m.step==="passed"){
  t="Wszyscy pasują. Gospodarz rozdaje od nowa.";
 } else if(m.step==="skat"){
  t=who+" gra za "+m.bid+". "+(mine?"Bierzesz skata?":"Decyduje o skacie.");
  if(mine){btn("Biorę skata",()=>send({type:"skat",take:true}));btn("Gram z ręki",()=>send({type:"skat",take:false}));}
 } else if(m.step==="discard"){
  t=mine?"Stuknij 2 karty do odrzucenia.":who+" odrzuca 2 karty.";
  if(mine)btn("Odrzuć ("+sel.length+"/2)",()=>{if(sel.length===2)send({type:"discard",cards:sel})});
 } else if(m.step==="choose"){
  t=mine?"Stawka "+m.bid+". W co grasz?":who+" wybiera grę.";
  const nv={5:m.noskat?35:23,6:m.noskat?59:46};
  if(mine)G.forEach((n,i)=>{if(i<5||nv[i]>=m.bid)btn(n,()=>send({type:"choose",game:i}))});
 } else if(m.step==="end"){
  t=m.result+". Skat: "+m.skat.map(c=>R[c%8]+" "+S[c>>3][0]).join(", ");
 } else {
  t="Gra "+who+" za "+m.bid+": "+G[m.game]+". "+(my?"TWÓJ RUCH":"Ruch: "+m.names[m.actor]);
 }
 $("info").textContent=t;
 $("scores").textContent=m.scores;
 $("open").innerHTML="";
 if(m.open.length){$("open").append("Karty grającego:");m.open.sort((a,b)=>order(a)-order(b)).forEach(c=>$("open").appendChild(card(c)));}
 $("table").innerHTML="";
 m.trick.forEach(x=>{const w=document.createElement("div");w.textContent=m.names[x.p];w.appendChild(card(x.c));$("table").appendChild(w)});
 $("hand").innerHTML="";
 m.hand.sort((a,b)=>order(a)-order(b)).forEach(c=>{
  const d=card(c);
  if(m.step==="discard"&&mine){
   if(sel.includes(c)){d.style.borderColor="#c62828";d.style.background="#fde8e8";}
   d.onclick=()=>{sel=sel.includes(c)?sel.filter(x=>x!==c):sel.length<2?[...sel,c]:sel;show(m)};
  }
  if(m.legal.includes(c)){d.style.borderColor="#245b35";d.style.background="#edf5ee";d.onclick=()=>send({type:"play",card:c});}
  $("hand").appendChild(d);
 });
}
let key;
try{key=sessionStorage.getItem("skatKey")}catch(e){}
if(!key){key=Math.random().toString(36).slice(2)+Date.now().toString(36);try{sessionStorage.setItem("skatKey",key)}catch(e){}}
let host=false, retry=null;
const inRoom=()=>!$("room").classList.contains("hidden");
const awake=()=>{navigator.wakeLock?.request("screen").catch(()=>{})};
function join(){
 clearTimeout(retry);
 if(ws){ws.onclose=ws.onmessage=ws.onerror=ws.onopen=null;try{ws.close()}catch(e){}}
 const proto=location.protocol==="https:"?"wss":"ws";
 const sock=ws=new WebSocket(proto+"://"+location.host+"/room/"+roomCode+"?name="+encodeURIComponent(myName)+"&key="+key+(host?"&host=1":""));
 sock.onopen=()=>{$("home").classList.add("hidden");$("room").classList.remove("hidden");$("code").textContent=roomCode;$("roomStatus").textContent="Połączono z pokojem.";awake();};
 sock.onmessage=e=>{
  const m=JSON.parse(e.data);
  if(m.type==="state"){$("players").innerHTML="";m.players.forEach(p=>{const li=document.createElement("li");li.textContent=p.name+(p.host?" (gospodarz)":"");$("players").appendChild(li)});$("roomStatus").textContent="W pokoju: "+m.players.length+"/3 graczy.";}
  if(m.type==="error")$("roomStatus").textContent=m.message;
  if(m.type==="game")show(m);
 };
 sock.onclose=()=>{
  if(inRoom()){$("roomStatus").textContent="Łączę ponownie…";retry=setTimeout(join,2000);}
  else status("Nie udało się połączyć z pokojem.");
 };
}
connect=function(code,create){
 myName=$("name").value.trim()||"Gracz"; roomCode=code; host=create;
 ["hand","table","info","act","scores","open"].forEach(i=>$(i).innerHTML="");
 join();
};
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&inRoom()){join();awake();}});
const quit=$("leave").onclick;
$("leave").onclick=()=>{clearTimeout(retry);send({type:"leave"});if(ws)ws.onclose=null;quit();};
})();
