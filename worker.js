import {Room} from "./Gra.js";
export {Room};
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
