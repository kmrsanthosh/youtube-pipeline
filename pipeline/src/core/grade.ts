import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ffmpegPath, parseAviFrames } from "./media";
import type { RenderShot } from "../../render/types";
import { log } from "./log";

const run = promisify(execFile);

/** Small decoded luma samples only. Avoid decoding an entire long archive just for the grade. */
export async function exposure(file: string) {
  const { stdout } = await run(ffmpegPath(), ["-loglevel","error","-i",file,"-an","-t","3","-r","2","-vf","scale=64:36,format=gray","-frames:v","6","-c:v","rawvideo","-f","avi","-"],
    {encoding:"buffer",windowsHide:true,timeout:30000,maxBuffer:1024*1024});
  const frames = parseAviFrames(stdout,64*36);
  if (!frames.length) throw Error("No image samples");
  const pixels=frames.flatMap(a=>Array.from(a)).sort((a,b)=>a-b);
  const at=(q:number)=>pixels[Math.floor(q*pixels.length)]!/255;
  return { mid:at(0.5), high:at(0.96) };
}

/** Preserve white and black. Smoothly bend the midtones toward the sequence reference. */
export function curve(mid:number, high:number, target:number) {
  const lift = Math.max(-0.105,Math.min(0.085,(target-mid)*0.48));
  const shoulder = Math.max(0, high-0.82)*0.28;
  return Array.from({length:17},(_,i)=>{
    const x=i/16;
    return +(x+4*x*(1-x)*(lift-shoulder*x)).toFixed(4);
  });
}

/** Staged shots set the exposure reference. Keep their Blender grade, source pages and graphics intact. */
export async function matchExposure(shots:RenderShot[], files:{from:string;to:string}[]) {
  const paths=new Map(files.map(f=>[f.to,f.from]));
  const samples=new Map<string,Awaited<ReturnType<typeof exposure>>>();
  const references=new Map<string,number>();
  for(const s of shots){
    if(!s.direction || !["photo","footage","staged"].includes(s.data.type) || !("src" in s.data)) continue;
    const file=paths.get(s.data.src);
    if(!file) continue;
    try {
      const sample=samples.get(file)??await exposure(file);
      samples.set(file,sample);
      if(s.data.type==="staged" && !references.has(s.direction.sequence))
        references.set(s.direction.sequence, Math.max(0.2,Math.min(0.52,sample.mid)));
    } catch(e) { log.warn(`grade: ${s.id} keeps the house grade (${(e as Error).message.slice(0,100)})`); }
  }
  for(const s of shots){
    if(!s.direction || (s.data.type!=="photo" && s.data.type!=="footage")) continue;
    const sample=samples.get(paths.get(s.data.src)??"");
    if(!sample) continue;
    const target=references.get(s.direction.sequence)??(s.tone==="oxblood"?0.24:0.36);
    s.curve=curve(sample.mid,sample.high,target);
  }
}
