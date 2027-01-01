// encode.mjs — 用 PATH 上的 ffmpeg 把 JPEG 帧序列编码成 H.264 MP4（无音轨）。
//
// 用法（在影片工程目录里运行）：
//   node <技能>/scripts/encode.mjs "frames/%04d.jpg" "Delivery/film.mp4" 1080 [首帧=0] [crf=16]
//
// 色彩：截帧得到的是全范围（full range）BT.601 JPEG。直接交给 ffmpeg 会只做范围压缩、
// 矩阵仍是 BT.601，却被标成 BT.709，播放器按 709 解码就会偏色。这里显式做
// BT.601 全范围 -> BT.709 有限范围（tv）的矩阵与范围转换，并写入 bt709 标记。
// 转换用 accurate_rnd+full_chroma_int：默认的快速路径在范围压缩时向下取整，
// 整片会暗约 0.5–0.9 个灰阶；加上 accurate_rnd 后残余偏置降到 0.2 以内。
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';

const [sequence,mp4,count,first='0',crf='16']=process.argv.slice(2),n=+count;
if(!sequence||!mp4)throw Error('node encode.mjs "frames/%04d.jpg" "Delivery/movie.mp4" 1080 [first] [crf]');
if(!Number.isInteger(n)||n<1)throw Error('node encode.mjs "frames/%04d.jpg" "Delivery/movie.mp4" 1080');

const pattern=path.resolve(sequence);
for(let i=0;i<n;i++){let file=pattern.replace(/%0?(\d*)d/,(_,w)=>String(+first+i).padStart(+w,0));if(!fs.existsSync(file)||!fs.statSync(file).size)throw Error(file)}

const out=path.resolve(mp4);fs.mkdirSync(path.dirname(out),{recursive:true});
const args=[
 '-y','-hide_banner','-loglevel','error','-xerror',
 '-framerate','30','-start_number',String(+first),'-i',pattern,
 '-frames:v',String(n),'-an','-map_metadata','-1',
 '-vf','scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=limited:flags=accurate_rnd+full_chroma_int+bitexact,format=yuv420p',
 '-c:v','libx264','-preset','fast','-crf',String(+crf),'-pix_fmt','yuv420p',
 '-colorspace:v','bt709','-color_primaries:v','bt709','-color_trc:v','bt709','-color_range','tv',
 '-video_track_timescale','90000','-threads','4','-movflags','+faststart',
 out];
execFileSync('ffmpeg',args,{stdio:['ignore','inherit','inherit']});

const a=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,avg_frame_rate,duration,nb_frames,pix_fmt,color_range,color_space,color_transfer,color_primaries','-of','json',out])).streams;
console.log(out,a);
const v=a[0];
if(a.length!==1||v.width!==1920||v.height!==1080||v.codec_name!=='h264'||v.avg_frame_rate!=='30/1'||v.pix_fmt!=='yuv420p'||Number(v.nb_frames)!==n)throw Error('check output');
if(v.color_space!=='bt709'||v.color_range!=='tv')throw Error('color tags missing: expected bt709/tv, got '+v.color_space+'/'+v.color_range);
