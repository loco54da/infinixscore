import test from "node:test";
import assert from "node:assert/strict";
import {onRequest} from "../functions/api/[[path]].js";
const call=(path,env={})=>onRequest({request:new Request("https://example.com"+path),env});
test("health and optional providers",async()=>{
 assert.equal((await (await call("/api/betslips/health")).json()).storage,"browser");
 assert.equal((await (await call("/api/world-football?date=2026-12-27")).json()).enabled,false);
 assert.equal((await call("/api/youtube/live-search")).status,503);
});
test("ESPN scoreboard and directory adapters",async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async url=>{
  if(String(url).includes("sports.core.api.espn.com"))return Response.json({pageCount:1,items:[{"$ref":"https://example.com/leagues/eng.1"}]});
  return Response.json({events:[{id:"123"}]});
 };
 try{
  const feed=await call("/api/espn?path=site%2Fv2%2Fsports%2Fsoccer%2Fall%2Fscoreboard&dates=20261227");
  assert.equal((await feed.json()).events.length,1);
  const directory=await call("/api/espn/leagues");
  assert.deepEqual((await directory.json()).leagues,["eng.1"]);
 }finally{globalThis.fetch=original;}
});
test("invalid inputs and provider failure",async()=>{
 assert.equal((await call("/api/espn?path=invalid")).status,400);
 const original=globalThis.fetch;globalThis.fetch=async()=>{throw Error("offline")};
 try{assert.equal((await call("/api/espn?path=site%2Fv2%2Fsports%2Fsoccer%2Fall%2Fscoreboard")).status,502)}
 finally{globalThis.fetch=original;}
});
