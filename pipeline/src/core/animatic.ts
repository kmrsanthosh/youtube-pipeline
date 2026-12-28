import path from "node:path";
import type { RenderProps } from "../../render/types";
import type { Shot } from "../schemas";
import type { VideoStore } from "./store";
import { LANES, NIGHT, onPaper, PRINT, TONES } from "../../render/palette";
import { lead } from "../../render/timing";

/** A local, voice-timed rough cut. Reference only the assets already cleared for this film. */
export function writeAnimatic(store: VideoStore, plan: Shot[], props: RenderProps, files: {from:string;to:string}[]) {
  const byId = new Map(plan.map(s=>[s.id,s]));
  const media = new Map(files.map(f=>[f.to,path.relative(store.path("direction"),f.from).split(path.sep).map(encodeURIComponent).join("/")]));
  const shots = props.shots.map(s=>{
    const data = s.data;
    const planned = byId.get(s.id);
    const camera = planned?.staged?.camera;
    const src = data.type==="photo" || data.type==="footage" ? data.src : data.type==="document" ? data.scan?.src :
      "backdrop" in data ? data.backdrop?.src : undefined;
    const label = data.type==="document" ? data.quote : data.type==="statement" ? data.text :
      data.type==="chapter" ? data.title : data.type==="number" ? data.display+" "+data.label :
      data.type==="flow" ? data.nodes.map(n=>n.label).join(" → ") : s.heading || planned?.anchor || s.id;
    return {
      id:s.id, from:(s.startFrame-lead(s.enter))/props.fps, end:(s.startFrame+s.durationInFrames)/props.fps,
      direction:s.direction, paper:!!s.comparison || onPaper(data), label, claims:planned?.claims, type:data.type, tone:s.tone, enter:s.enter?.kind,
      lens:camera ? [planned?.staged?.place,camera.shot,camera.move,camera.on].join(" · ") : "",
      src:src && media.get(src), lanes:s.comparison?.lanes, transfer:s.transfer,
    };
  });
  const data = { fps:props.fps, shots };
  store.writeJson("direction/plan.json",data);
  store.writeText("direction/animatic.html",animaticHtml(data));
}

// Never put script text into HTML markup. All labels, including source quotes, use textContent.
export function animaticHtml(data: unknown) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Halfpenny • Sequence review</title>
<style>
*{box-sizing:border-box}body{background:#101315;color:#efeee7;font:16px/1.4 system-ui;margin:3vw}
main{display:grid;grid-template-columns:2.6fr 1fr;gap:2vw;max-width:1580px;margin:auto}
#screen{aspect-ratio:16/9;position:relative;overflow:hidden;display:grid;place-items:center;background:#131a23}
#screen>*{grid-area:1/1}img,video{position:absolute;width:100%;height:100%;object-fit:contain;inset:0}
#label{padding:6%;font:clamp(18px,2.6vw,46px)/1.2 Georgia;white-space:pre-line;max-height:100%;overflow:hidden;position:relative;text-shadow:0 2px 10px #000}
#screen.paper #label{color:${PRINT.ink};text-shadow:none}
#screen.media #label{background:linear-gradient(transparent,#000d);align-self:end;justify-self:stretch;font:clamp(14px,1.6vw,26px)/1.3 system-ui;padding:8% 4% 4%}
audio{width:100%;margin-top:1em}nav{overflow:auto;max-height:80vh}button{padding:13px;background:#1b2226;color:#dce3e4;border:1px solid #344149;cursor:pointer;text-align:left;width:100%}button[aria-current=true]{color:#FFD65A;background:#1C3553}h1{font:32px Georgia}#detail{color:#acbbc2}#name{color:#FFD65A}
@media(max-width:720px){main{display:block}nav{max-height:32vh}}
</style><main><section><h1>Halfpenny / Sequence review</h1>
<div id="screen"><img hidden alt=""><video hidden muted playsinline></video><div id="label"></div></div>
<audio controls src="../voice/narration.wav"></audio><h3 id="name"></h3><p id="detail"></p></section><nav></nav></main>
<script>
const {fps,shots}=${JSON.stringify(data).replaceAll("<","\\u003c")};
const get=x=>document.querySelector(x), voice=get("audio"), pic=get("img"), clip=get("video"), nav=get("nav");
let current=-1;
const clock=t=>Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0");
shots.forEach(s=>{const b=document.createElement("button");b.textContent=clock(s.from)+"  ·  "+s.id+"  "+(s.direction?.sequence||s.type);b.onclick=()=>{voice.currentTime=s.from;draw()};nav.appendChild(b)});
function draw(){
 const t=voice.currentTime,i=Math.max(0,shots.findLastIndex(x=>x.from<=t)),s=shots[i],d=s.direction;
 if(i!==current){
  nav.children[current]?.removeAttribute("aria-current");current=i;
  const active=nav.children[i];active.setAttribute("aria-current","true");nav.scrollTop=active.offsetTop-nav.offsetTop-nav.clientHeight/2;
  get("#name").textContent=[s.id,d?.sequence,d?.intent,s.type,s.enter,s.tone].filter(Boolean).join("  /  ");
  get("#detail").textContent=[d?.reveal,s.lens,d?.set,(s.claims||[]).join(" ")].filter(Boolean).join("   ·   ");
  const screen=get("#screen");
  const paper=s.paper||s.lanes;
  screen.className=s.src?"media":paper?"paper":"";
  const colors=${JSON.stringify(TONES)};
  screen.style.background=paper?"${PRINT.paper}":"radial-gradient(ellipse at 30% 30%,"+(colors[s.tone]?.key||"#344353")+"55,${NIGHT.base} 85%),${NIGHT.base}";
  pic.hidden=clip.hidden=true;clip.pause();
  if(s.src){const el=s.type==="footage"?clip:pic;el.src=s.src;el.hidden=false}
 }
 if(!clip.hidden){
  if(Math.abs(clip.currentTime-(t-s.from))>.3)clip.currentTime=Math.max(0,t-s.from);
  if(voice.paused)clip.pause();else if(clip.paused&&!clip.ended)clip.play().catch(()=>{});
 }
 const f=(t-s.from)*fps;
 const label=s.transfer&&f<s.transfer.at?s.label.split(" → ")[0]:s.label;
 const caption=get("#label");
 caption.textContent=s.lens?s.lens+"\\n"+(d?.reveal||label):label;
 if(s.lanes){
  const colors=${JSON.stringify(LANES)};
  s.lanes.forEach((lane,i)=>{
   const part=document.createElement("span");
   part.style.color=colors[i];
   part.textContent=lane.label+"  "+(f>=lane.cue?lane.display:"…");
   caption.append(i?"    /    ":"\\n",part);
  });
 }
}
voice.ontimeupdate=voice.onseeked=voice.onpause=draw;draw();
</script></html>`;
}
