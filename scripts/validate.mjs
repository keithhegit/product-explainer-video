// validate.mjs — 完整解码成片，核对格式与时间戳，导出逐秒总览和 validation.json。
//
// 用法（在影片工程目录里运行）：
//   node <技能>/scripts/validate.mjs "Delivery/film.mp4" ["Delivery/film.jpg"] [报告前缀=validation]
//
// 报告里的 loop 段把首末帧差异（接缝）与相邻帧差异放在一起，按同一规则直接给出
// 循环结论：接缝不大于片内最大的相邻帧差异即判为可无缝循环。
import fs from 'node:fs';import {execFileSync} from 'node:child_process';import path from 'node:path';import {createHash} from 'node:crypto';

const [mp4,jpg=mp4.replace(/\.mp4$/,'.jpg'),prefix='validation']=process.argv.slice(2);
function probe(p){return JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,width,height,avg_frame_rate,codec_name,time_base,nb_frames,pix_fmt,duration,color_range,color_space','-of','json',p])).streams}
const all=probe(mp4),s=all[0],pic=probe(jpg)[0];
if(s.width!==1920||s.height!==1080||all.length!==1||s.avg_frame_rate!=='30/1'||s.codec_name!=='h264'||s.pix_fmt!=='yuv420p'||pic.width!==1920||pic.height!==1080||pic.codec_name!=='mjpeg')throw Error('format mismatch');
if(s.color_space!=='bt709'||s.color_range!=='tv')throw Error('color tags: expected bt709/tv, got '+s.color_space+'/'+s.color_range);
const frames=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','packet=pts_time','-of','json',mp4])).packets.map(p=>Number(p.pts_time)).sort((a,b)=>a-b);
if(frames.length!==Number(s.nb_frames)||frames.some((t,i)=>Math.abs(t-i/30)>.00001))throw Error('frame timing');

const n=frames.length;
let ff=args=>execFileSync('ffmpeg',['-v','error','-y','-xerror','-i',mp4,...args],{maxBuffer:30000000});
const rgb=ff(['-vf','scale=128:72:flags=area,format=gray','-f','rawvideo','-']);const w=128*72;if(rgb.length!==w*n)throw Error('decode length');
function diff(i,j){let d=0;for(let p=0;p<w;p++)d+=Math.abs(rgb[i*w+p]-rgb[j*w+p]);return d/w}
let means=frames.map((t,i)=>rgb.subarray(i*w,i*w+w).reduce((a,b)=>a+b,0)/w);
let changes=frames.map((t,i)=>[i,diff((i+n-1)%n,i)]);          // 环形差分：changes[0] 是接缝，其余是相邻帧
let adjacent=[];for(let i=1;i<n;i++)adjacent.push(diff(i-1,i));
const sorted=[...adjacent].sort((a,b)=>a-b);
const median=sorted[Math.floor(sorted.length/2)],adjMax=sorted[sorted.length-1];
const seam=changes[0][1];
const loop={
 seamMAE:seam,adjacentMedian:median,adjacentMax:adjMax,
 firstAdjacent:adjacent[0],lastAdjacent:adjacent[adjacent.length-1],
 seamOverMedian:median?seam/median:null,
 verdict:seam<=adjMax?'seamless':'seam-jump',
 rule:'接缝（末帧对首帧）不大于片内最大相邻帧差异即判为 seamless'
};
ff(['-vf','fps=1,scale=320:180,tile=5x4:padding=2','-q:v','2',prefix+'-%02d.jpg']);
const qa={file:path.resolve(mp4),...s,cover:pic.width+'x'+pic.height,sha256:createHash('sha256').update(fs.readFileSync(mp4)).digest('hex'),decoded:n,firstLastMAE:seam,maxChange:changes.sort((a,b)=>b[1]-a[1]).slice(0,5),loop,minLuma:Math.min(...means),maxLuma:Math.max(...means)};
fs.writeFileSync(prefix+'.json',JSON.stringify(qa,null,2));
console.log([path.basename(mp4),s.duration,s.nb_frames,qa.sha256.slice(0,12),'seam',seam.toFixed(2),'adjacent median',median.toFixed(2),'max',adjMax.toFixed(2),loop.verdict,'brightness',qa.minLuma.toFixed(2),qa.maxLuma.toFixed(2)].join(' '));
