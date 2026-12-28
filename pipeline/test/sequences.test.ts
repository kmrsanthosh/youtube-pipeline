import { describe, expect, it } from "vitest";
import { directSequences, sequenceChecks } from "../src/sequences";
import { curve } from "../src/core/grade";
import { animaticHtml } from "../src/core/animatic";
import { stageSpec, stagedProblem } from "../src/checks/staged";
import { StagedLlm, type Direction } from "../src/schemas";
import type { RenderShot } from "../render/types";
import { CUT } from "../render/timing";
import { chromium } from "playwright";

function compare(ids: string[], i: number): RenderShot {
  const direction: Direction = { sequence: "swap", intent: "compare", entities: ids, tone: i ? "ember" : "steel", set:null, reveal: "share" };
  const bars=ids.map((id,j)=>({label:id,display:i?(j?"95%":"5%"):(j?"$74M":"$190M"),value:i?(j?0.95:0.05):(j?74:190),highlight:!!j}));
  return { id:"v"+i, direction, startFrame:i*180, durationInFrames:180, heading:null, note:null, sourceTag:"filing", cues:[12,100],
    enter:{kind:"fade",dir:[0,0],frames:12},data:i?{type:"chart",kind:"bar",unit:"share",bars}:{type:"scene",kind:"stacks",items:bars,rest:null} };
}
const pair=()=>[compare(["loan","bill"],0),compare(["bill","loan"],1)];
const words=[{text:"5%",startMs:8300},{text:"95.",startMs:11000}];

describe("joined comparisons",()=>{
  it("aligns a reversed chart without swapping the underlying claims or revealing the answer early",()=>{
    const original=pair();
    const out=directSequences(original,words,30);
    const [a,b]=out;
    expect(a?.comparison?.continues).toBe(true);
    expect(b?.comparison?.lanes).toMatchObject([
      {id:"loan",context:"$190M",display:"95%",cue:150,fraction:0.95,color:a!.comparison!.lanes[0]!.color},
      {id:"bill",context:"$74M",display:"5%",cue:69,fraction:0.05,color:a!.comparison!.lanes[1]!.color}]);
    expect(b?.tone).toBe("steel");
    expect(b?.enter?.kind).toBe("cut");
    expect(b?.cues).toEqual([69,150]);
    expect(original).toEqual(pair());
    expect(sequenceChecks(out,30)).toEqual({blocks:[],warnings:[]});
  });
  it("blocks swapped identities, incorrect values and dissolves over adjacent claims",()=>{
    const out=directSequences(pair(),words,30);
    const s=out[1]!;
    s.comparison!.lanes.reverse();
    s.comparison!.lanes[0]!.display="20%";
    s.enter={kind:"fade",frames:6,dir:[0,0]};
    expect(sequenceChecks(out,30).blocks.length).toBeGreaterThanOrEqual(4);
  });
  it("rejects a missing or duplicate subject, never guesses by numerical rank",()=>{
    for(const ids of [["bill","bill"],["bill"],["bill","buyer"]]) {
      const out=directSequences([pair()[0]!,compare(ids,1)],words,30);
      expect(out[1]?.comparison).toBeUndefined();
      expect(sequenceChecks(out,30).blocks.length).toBeGreaterThan(0);
    }
  });
  it("never links two different sequences",()=>{
    const shots=pair();
    shots[1]!.direction!.sequence="new";
    const out=directSequences(shots,words,30);
    expect(out[1]?.comparison?.linked).toBe(false);
    expect(out[1]?.comparison?.lanes[0]?.context).toBeUndefined();
    expect(out[1]?.tone).toBe("ember");
  });
  it("keeps previous manifests on their original path",()=>{
    const s={...pair()[0]!,direction:undefined};
    expect(directSequences([s],[],30)).toEqual([s]);
  });
  it("warns on a within-sequence exposure jump",()=>{
    const samples=Array.from({length:16},(_,i)=>new Uint8Array([i<12?40:175]));
    expect(sequenceChecks(directSequences(pair(),words,30),30,samples).warnings[0]).toContain("exposure");
  });
  it("reserves transfer animation for one forward relationship",()=>{
    const s=pair()[0]!;
    s.direction!.intent="transfer";
    s.data={type:"flow",nodes:["old","new"].map(label=>({label,highlight:false,display:null})),links:[{from:0,to:1,label:null}]};
    expect(directSequences([s],[],30)[0]?.transfer?.at).toBe(100);
    s.data.links[0]!.from=1;
    expect(directSequences([s],[],30)[0]?.transfer).toBeUndefined();
  });
});

describe("art direction",()=>{
  it("leaves legal black and white intact and never reverses luminance",()=>{
    for(const x of [0,0.25,0.5,0.75,1]){
      const c=curve(x,1,1-x);
      expect(c[0]).toBe(0);
      expect(c.at(-1)).toBe(1);
      expect(c.every((p,i)=>i===0||p>c[i-1]!)).toBe(true);
    }
  });
  it("escapes a quoted script end tag in the local review file",()=>{
    const html=animaticHtml({shots:[{label:"</script><script>alert(1)</script>",enter:CUT}]});
    expect(html.match(/<script>/g)).toHaveLength(1);
    expect(html).not.toContain("</script><script>");
  });
  it("plays the review without revealing the second value until its cue",async()=>{
    const browser=await chromium.launch({channel:"chrome",headless:true});
    try {
      const page=await browser.newPage();
      const errors:string[]=[];
      page.on("pageerror", e=>errors.push(e.message));
      await page.setContent(animaticHtml({fps:30,shots:[{id:"v1",from:0,type:"chart",label:"Ownership",lanes:[
        {label:"Loan",cue:90,display:"95%"},{label:"Bill",cue:0,display:"5%"},
      ]}]}));
      expect(await page.locator("#label").textContent()).toContain("Loan  …");
      await page.locator("audio").evaluate(audio=>{
        Object.defineProperty(audio,"currentTime",{value:3.2});
        audio.dispatchEvent(new Event("timeupdate"));
      });
      expect(await page.locator("#label").textContent()).toContain("Loan  95%");
      expect(await page.locator("#screen").getAttribute("class")).toBe("paper");
      expect(await page.locator("#label span").evaluateAll(nodes => new Set(nodes.map(n => getComputedStyle(n).color)).size)).toBe(2);
      expect(errors).toEqual([]);
    } finally { await browser.close(); }
  },15000);
  it("builds a procedural line without model searches and validates its product",()=>{
    const s=StagedLlm.parse({place:"assembly",product:"vacuum",mood:"cold",ground:null,things:[],people:[],
      camera:{on:"all",to:null,shot:"wide",angle:25,eye:"eye",move:"descend",light:"steady"}});
    expect(stagedProblem(s)).toBeNull();
    const spec=stageSpec(s,new Map(),{width:1280,height:720,frames:135,fps:30,seed:9});
    expect(spec).toMatchObject({place:"assembly",product:"vacuum",things:[],people:[]});
    expect(stagedProblem({...s,product:null})).toBeTruthy();
  });
});
