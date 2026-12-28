import {findBlender} from "../src/adapters/blender";
import {makeStudio,studioHash} from "../src/adapters/scene-studio";
import {ffmpeg} from "../src/core/media";
import fs from "node:fs";
import path from "node:path";

const bin = findBlender("auto");
if (!bin) throw Error("Blender required for inspection line");
const studio = makeStudio(bin);
const out = path.resolve("demo/direction-review");
fs.mkdirSync(path.join(out,"media"),{recursive:true});
const preview = process.argv.includes("--preview");
for (const [shot,frames] of [["wide",135],["medium",150]] as const) {
  const dir = path.join(out,shot+"-"+studioHash().slice(0,10));
  console.log(dir);
  const result=await studio("make_scene.py",{
    kind:"scene",place:"assembly",product:"vacuum",camera:{shot,move:"push",eye:"eye"},
    profile:"standard",width:1280,height:720,frames,fps:30,offline:true,samples:16,
    ...(preview?{stills:[1,Math.round(frames/2),frames]}:{})
  },dir,{timeoutMs:2400000});
  console.log(result);
  if(!result.ok) throw Error(result.error);
  if(!preview) await ffmpeg(["-framerate","30","-i",path.join(dir,"f_%04d.png"),"-pix_fmt","yuv420p","-c:v","libx264","-crf","15",path.join(out,"media",shot+".mp4")]);
}
