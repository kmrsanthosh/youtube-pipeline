// Isolated comparison, never invokes the runner, TTS, upload, or writes to videos/.
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { matchExposure } from "../src/core/grade";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { ffmpeg, probeVideo } from "../src/core/media";
import { CHROMIUM_OPTIONS } from "../src/core/gpu";
import type { RenderProps } from "../render/types";

const root = path.resolve("videos/2026-12-27-how-did-the-maker-of-the-roomba-end-up-owned-by");
const out = path.resolve("demo/direction-review");
const pub = path.join(out,"media");
fs.mkdirSync(pub,{recursive:true});
const mode = process.argv[2] ?? "directed";
if (!["original","baseline","directed","paper"].includes(mode)) throw Error("Choose original, baseline, directed or paper");
const ranges = [[0,18],[521,20],[582,27]] as const;
const props: RenderProps = JSON.parse(fs.readFileSync(path.join(root,"render/props.json"),"utf8"));
props.audio = "";
const fps = props.fps;
if (fps !== 30) throw Error("Requires the 30fps Roomba cut");
const shot = (id:string) => structuredClone(props.shots.find(s=>s.id===id)!);
const files = ["v1.mp4","v2.jpg","v3.jpg","v4.mp4","v5.jpg","v6.mp4","v118.jpg","page-v115.png","v124.jpg","v129.jpg"];
for (const file of files) {
  const sub = file.startsWith("page-") ? "assets/pages" : file.endsWith(".jpg") ? "assets/photos" : file==="v6.mp4" ? "assets/footage" : "scenes3d";
  fs.copyFileSync(path.join(root,sub,file.replace(/^page-/,"")),path.join(pub,file));
}
if (mode==="baseline") {
  for(const s of props.shots) s.tone=s.startFrame<15000?"ember":s.startFrame<17000?"verdigris":"oxblood";
}
if (mode==="directed" || mode==="paper") {
  const {directPilot} = await import("./roomba-pilot");
  props.shots=directPilot(shot,JSON.parse(fs.readFileSync(path.join(root,"voice/timings.json"),"utf8")).words);
  const assets=fs.readdirSync(pub).map(to=>({to,from:path.join(pub,to)}));
  await matchExposure(props.shots,assets);
  fs.writeFileSync(path.join(out,mode+".json"),JSON.stringify(props.shots,null,2));
}
const serveUrl = mode==="original"?"":await bundle({entryPoint:path.resolve("render/index.ts"),publicDir:pub});
const composition = serveUrl ? await selectComposition({serveUrl,id:"Documentary",inputProps:props,chromiumOptions:CHROMIUM_OPTIONS}) : null;
if(process.argv.includes("--stills") && composition){
  const frames = process.argv.includes("--graphics")
    ? [573,899,1406,1842,2556,5942,9102,10042,15989,17093]
    : [90,225,363,500,15830,16107,17690,17989,18071,18221];
  for (const frame of frames) {
    await renderStill({serveUrl,composition,inputProps:props,frame,scale:0.5,chromiumOptions:CHROMIUM_OPTIONS,
      imageFormat:"png",output:path.join(out,"review-"+frame+".png")});
  }
  process.exit(0);
}
const video:string[]=[], audio:Buffer[]=[];
const wav=fs.readFileSync(path.join(root,"voice/narration.wav"));
const data=wav.indexOf("data")+8;
if (data<44 || wav.readUInt32LE(28)!==192000) throw Error("Expected 48kHz stereo PCM narration");
for(const [at,length] of ranges) {
  const ts=path.join(out,mode+"-"+at+".ts");
  audio.push(wav.subarray(data+192000*at,data+192000*(at+length)));
  if(composition) {
    await renderMedia({serveUrl,composition,inputProps:props,chromiumOptions:CHROMIUM_OPTIONS,
      frameRange:[at*fps,(at+length)*fps-1],scale:2/3,concurrency:4,muted:true,codec:"h264-ts",crf:17,
      outputLocation:ts,timeoutInMilliseconds:45000});
  } else await ffmpeg(["-ss",String(at),"-i",path.join(root,"final.mp4"),"-t",String(length),"-an","-vf","scale=1280:720","-c:v","libx264","-crf","17","-f","mpegts",ts]);
  video.push(ts);
  console.log(mode,at,"done");
}
const mp4=path.join(out,mode+".mp4");
const sound=Buffer.concat([wav.subarray(0,data),...audio]);
sound.writeUInt32LE(sound.length-8,4);
sound.writeUInt32LE(sound.length-data,data-4);
const voice=path.join(out,mode+".wav");
fs.writeFileSync(voice,sound);
await ffmpeg(["-i","concat:"+video.join("|"),"-i",voice,"-c:v","copy","-c:a","libfdk_aac","-b:a","192k","-movflags","+faststart",mp4]);
const player = fs.readFileSync(path.resolve("scripts/roomba-compare.html"),"utf8");
// Historical renders are optional on a fresh checkout.
fs.writeFileSync(path.join(out,"index.html"),player.replace(/<button data-src="(\w+)"[^>]*>[^<]+<\/button>/g,
  (button, name) => fs.existsSync(path.join(out,name+".mp4")) ? button : ""));
console.log(mp4,await probeVideo(mp4));
