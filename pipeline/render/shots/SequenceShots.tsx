import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { Cut, held } from "../cut";
import { LANES, NIGHT, PAPERS, PRINT } from "../palette";
import { PaperField, ease, easeInOut, settle, useShot } from "../stage";
import { mono, sans, serif } from "../theme";
import type { Comparison, ShotData } from "../types";

const Field: React.FC<{ children: React.ReactNode; heading: string | null }> = ({ children, heading }) => {
  const { id } = useShot();
  return <AbsoluteFill style={{ color: PRINT.ink, fontFamily: sans }}>
    <PaperField seed={id} />
    <div style={{ position:"absolute", left:154, top:104, width:1612, fontFamily:serif, fontWeight:600, fontSize:Math.min(78, 2530/Math.max(1,heading?.length ?? 0)), lineHeight:1.08 }}>
      {heading}
    </div>
    {children}
  </AbsoluteFill>;
};

/** The same physical space for both measures. A blank rail contains no clue to the unrevealed value. */
export const ComparisonShot: React.FC<{ comparison: Comparison; heading: string | null }> = ({comparison, heading}) => {
  const { f, dur, id } = useShot();
  const { fps } = useVideoConfig();
  return <Field heading={heading}>
    {comparison.lanes.map(({id: laneId, label, display, context, cue, fraction}, i) => {
      const lane = id + laneId;
      const color = LANES[i]!;
      const frames = Math.max(1, Math.min(fps*0.53, dur-cue-1));
      const up = f < cue ? 0 : ease(f+1,cue,cue+Math.min(7,frames));
      const fill = f < cue ? 0 : easeInOut(held(f)+1,cue,cue+frames);
      // Once both amounts are known, measure the longer rail in units of the shorter one.
      const unit = comparison.lanes[1-i]!.fraction;
      const ratio = unit > 0 ? fraction / unit : 0;
      const measure = Math.max(...comparison.lanes.map(l => l.cue)) + fps * 0.75;
      const ruler = comparison.continues && ratio > 1.1 && ratio <= 8 && dur - measure >= fps*2;
      const start = Math.max(measure, dur*0.57);
      const x = 118 + i * 884;
      return <React.Fragment key={lane}>
        {/* One sheet for each side, in its place from the first frame to the last. */}
        <Cut x={x} y={262} w={800} h={650} seed={lane+"card"+i} color={PAPERS.cream} level={2} tilt={i ? 0.5 : -0.6} edges={{ b: "torn" }} />
        <Cut x={x+30} y={236} w={740} h={18} seed={lane+"tab"+i} color={color} level={1} />
        <div style={{position:"absolute",left:x+40,top:292,width:720,height:600}}>
        <div style={{color,fontSize:Math.min(48, 2020/Math.max(1,label.length)),lineHeight:1.13,fontWeight:600,overflowWrap:"anywhere"}}>{label}</div>
        {context && <div style={{fontFamily:mono,marginTop:14,fontSize:33,color:PRINT.graphite}}>{context}</div>}
        <div style={{position:"absolute",bottom:188,width:"100%",color,fontFamily:serif,fontWeight:600,fontSize:Math.min(172,1030/Math.max(1,display.length)),lineHeight:1,opacity:up,transform:"translateY("+((1-up)*15)+"px)"}}>{display}</div>
        {/* A slot of the same length on both sheets, and the strip that is pushed into it. */}
        <div style={{position:"absolute",bottom:92,height:62,width:"100%"}}>
          <div style={{position:"absolute",inset:0,background:PRINT.track,boxShadow:"inset 3px 4px 7px rgba(70,46,20,0.34)"}}/>
          {fill*fraction > 0 && <Cut x={0} y={4} w={Math.max(3,720*fill*fraction)} h={54} seed={lane+"bar"+i} color={color} level={1} crease={0.6} />}
          {ruler && Array.from({length:Math.ceil(ratio)}, (_,j)=>{
            const at = start + j * Math.min(0.5*fps,(dur-start)*0.52/Math.ceil(ratio));
            const progress = easeInOut(held(f),at,at+fps*0.38);
            const w = 720*Math.min(unit,fraction-j*unit)*progress;
            return w > 2 && <Cut key={j} x={720*j*unit+2} y={70} w={Math.max(3,w-4)} h={24} seed={lane+"unit"+j} color={LANES[1-i]!} level={1} crease={0.4} />;
          })}
        </div>
        <div style={{opacity:ruler ? 1-ease(f,start-10,start):1,position:"absolute",bottom:68,height:14,width:"100%",background:"repeating-linear-gradient(90deg,#5C514590 0 2px, transparent 1px 5%)"}}/>
        </div>
      </React.Fragment>;
    })}
  </Field>;
};

/** A two-state change, with one fixed subject. Keep the old value in sight. */
export const TransferShot: React.FC<{data: Extract<ShotData,{type:"flow"}>; heading: string|null; at:number}> = ({data,heading,at}) => {
  const {f,dur,id}=useShot();
  const {fps}=useVideoConfig();
  const hit=Math.max(0,Math.min(dur-1,at));
  const t=easeInOut(held(f),Math.max(0,hit-fps*0.55),Math.max(1,hit));
  const up=f<hit?0:ease(f+1,hit,hit+Math.min(9,Math.max(1,dur-hit-1)));
  return <Field heading={heading}>
    {/* The same subject carried from one name to the other: the string stays, the counter moves. */}
    <svg width={1920} height={1080} style={{position:"absolute",inset:0}}>
      <path d="M250 470 Q960 640 1670 470" fill="none" stroke={PRINT.graphite} strokeWidth={5} strokeDasharray="4 15" strokeLinecap="round"/>
      <path d="M250 470 Q960 640 1670 470" fill="none" stroke={PRINT.red} strokeWidth={7} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1-t} strokeLinecap="round" opacity={t>0?1:0}/>
    </svg>
    {data.nodes.map((node,i)=>{
      const p=settle(held(f),hit,hit+12);
      const there=!i||held(f)>=hit;
      return <React.Fragment key={i}>
        {i===1&&<div style={{position:"absolute",left:1050,top:590,width:710,height:290,border:"3px dashed "+PRINT.rule,opacity:there?0:1}}/>}
        {there&&<div style={{position:"absolute",left:160+i*890,top:590,width:710,height:290,transform:i?`translateY(${(1-p)*-44}px) rotate(${((1-p)*5).toFixed(2)}deg)`:undefined}}>
          <Cut w={710} h={290} seed={id+"node"+i} color={LANES[i]!} level={i?3:2} tilt={i?1.1:-1} edges={{b:"torn"}} crease={0.65}>
            <div style={{position:"absolute",inset:"24px 40px",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",textAlign:"center",color:NIGHT.type,fontFamily:serif,fontWeight:600,fontSize:Math.min(86,2020/Math.max(1,node.label.length)),lineHeight:1.1}}>
              {node.label}{node.display && <div style={{fontFamily:mono,fontWeight:400,fontSize:50,marginTop:16}}>{node.display}</div>}
            </div>
          </Cut>
        </div>}
      </React.Fragment>;
    })}
    <div style={{position:"absolute",left:0,top:0,width:88,height:88,transform:`translate(${(250*(1-t)*(1-t)+2*960*t*(1-t)+1670*t*t-44).toFixed(1)}px, ${(470*(1-t)*(1-t)+2*640*t*(1-t)+470*t*t-44).toFixed(1)}px) rotate(${(t*200).toFixed(1)}deg)`}}>
      <Cut w={88} h={88} seed={id+"coin"} color={PAPERS.ochre} level={2} shape={Array.from({length:28},(_,k):[number,number]=>[44+Math.cos(k/28*Math.PI*2)*(42+(k%3)*0.8),44+Math.sin(k/28*Math.PI*2)*(42+(k%4)*0.6)])} />
    </div>
    <div style={{position:"absolute",left:260,right:260,top:330,textAlign:"center",fontSize:46,fontWeight:500,opacity:up}}>{data.links[0]?.label}</div>
  </Field>;
};
