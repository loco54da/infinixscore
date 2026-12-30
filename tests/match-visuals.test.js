import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const window = {};
vm.runInNewContext(readFileSync(new URL("../public/match-visuals.js",import.meta.url),"utf8"), {
  window, setInterval(){}, document:{addEventListener(){}}
});
const visual=window.InfinixMatchVisuals;
const match={eventId:"1",home:"Home",away:"Away",homeTeamId:"1",awayTeamId:"2"};
test("lineup pitch uses confirmed starters",()=>{
  const html=visual.lineups({summary:{rosters:[{homeAway:"home",formation:"4-3-3",roster:[
    {starter:true,jersey:"1",position:{abbreviation:"G"},athlete:{displayName:"Keeper"}},
    {starter:false,jersey:"12",position:{abbreviation:"F"},athlete:{displayName:"Sub"}}
  ]}]}},match);
  assert.match(html,/4-3-3/);assert.match(html,/Keeper/);assert.doesNotMatch(html,/Sub/);
});
test("shot map requires supplied coordinates",()=>{
  assert.match(visual.shotMap({summary:{keyEvents:[{type:{text:"Goal"},scoringPlay:true}]}},match),/not available/);
  const html=visual.shotMap({summary:{keyEvents:[{id:"g1",type:{text:"Goal"},scoringPlay:true,fieldPositionX:.8,fieldPositionY:.4}]}},match);
  assert.match(html,/data-mv-shot="g1"/);assert.match(html,/left:80%;top:40%/);
});