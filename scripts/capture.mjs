// capture.mjs — 无头 Chrome 逐帧截取 canvas，输出全范围 JPEG 帧序列。
//
// 用法（在影片工程目录里运行）：
//   node <技能>/scripts/capture.mjs [film.js] [帧] [输出目录] [模式] [宽度]
//   帧：'0,58,120' 或 '0:1080' 或 '0:1080:2'（含起点不含终点，逗号可拼段）
//   模式：与 paths.json 的 inputs 键对应，默认 all
//   宽度：输出宽度，高度按 16:9，默认 1920（预览用 960）
//
// 依赖从本文件所在目录解析（scripts/node_modules），与影片工程无关：
//   cd <技能>/scripts && npm ci
//
// paths.json（可选，放在影片工程目录）：
//   roots  URL 首段 -> 本机目录，例如 {"art":"D:/assets/art"}
//   inputs 模式名 -> 本机文件数组，经 window.files 读取
//   data   -> window.config
//   theme  -> 传给 P7.configure 的主题覆盖（字体、颜色、版式、fontCheck）
//
// 浏览器只允许访问 film.invalid，且只从 roots 白名单目录读文件；外网全部拦截。
import {chromium} from 'playwright-core';
import path from 'node:path';import fs from 'node:fs';import {fileURLToPath} from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const kitFile=path.resolve(here,'../assets/explainer-kit.js');
const three=path.resolve(here,'node_modules/three');
if(!fs.existsSync(kitFile))throw Error('kit not found: '+kitFile);
if(!fs.existsSync(three))throw Error('run "npm ci" in '+here);

const [program='film.js',frames='0',target='frames',mode='all',scale='1920']=process.argv.slice(2);
const width=Number(scale),height=Math.round(width*9/16);
const opts=fs.existsSync('paths.json')?JSON.parse(fs.readFileSync('paths.json','utf8').replace(/^\uFEFF/,'')):{};
const roots={three,...opts.roots,local:process.cwd()};
const framesList=frames.split(',').flatMap(k=>{let [a,b,d=1]=k.split(':').map(Number);return Number.isFinite(b)?Array.from({length:Math.ceil((b-a)/d)},(_,i)=>a+i*d):[a]});

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--disable-background-networking']});
try{
 const p=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});let errors=0;
 p.on('pageerror',e=>{console.log(e.message);errors++});p.on('console',m=>{if(m.type()!=='warning')console.log(m.text().slice(0,460))});
 await p.route('**/*',r=>{let url=new URL(r.request().url());if(url.hostname!=='film.invalid')return r.abort();
  if(url.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><body style="margin:0"><input type="file" multiple hidden></body>'});
  let [key,...comps]=decodeURIComponent(url.pathname).slice(1).split('/');if(!Object.hasOwn(roots,key))return r.abort();
  const root=path.resolve(roots[key]),file=path.resolve(root,...comps);if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return r.abort();
  return r.fulfill({path:file,...(/\.m?js$/.test(file)?{contentType:'text/javascript'}:{})})});
 await p.goto('http://film.invalid/');
 if(opts.inputs?.[mode])await p.locator('input').setInputFiles(opts.inputs[mode].map(f=>path.resolve(f)));

 // 先装绘制库并应用主题，再执行 film.js：film.js 顶部会解构 P7 的字体与颜色。
 await p.evaluate(fs.readFileSync(kitFile,'utf8'));
 await p.evaluate(theme=>{P7.configure(theme)},opts.theme||null);
 await p.evaluate(({width,height,mode,config})=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d',{alpha:false});ctx.scale(width/1920,height/1080);Object.assign(window,{width,height,mode,config,canvas,ctx,kit:P7.setup(ctx),files:document.querySelector('input').files})},{width,height,mode,config:opts.data||{}});

 // 字体检查。panel() 按 measureText 自动缩放字号，字体回退会悄悄改版式：
 // 声明字体未生效（宽度与通用字体族一致）或与基线宽度不符时失败。
 const fonts=await p.evaluate(()=>P7.fontReport());
 const check=await p.evaluate(()=>P7.theme.fontCheck);
 const problems=[];
 for(const face of ['sans','mono']){
  const r=fonts[face];if(!r)continue;
  if(!r.applied)problems.push(face+' 字体未生效：声明的字体族（'+r.families.map(d=>d.family).join('、')+'）都没有安装，测量宽度与通用字体族一致，版式会变');
  else if(r.resolved!==r.families[0].family)problems.push(face+' 字体回退：首选 '+r.families[0].family+' 未安装，实际用的是 '+r.resolved+'，版式会变');
  for(const probe of r.probes){
   const base=(check.expect||[]).find(e=>e.face===face&&e.text===probe.text&&e.size===probe.size);
   if(base&&Math.abs(base.width-probe.width)>check.tolerance)problems.push(face+' 探针 "'+probe.text+'" 宽度 '+probe.width.toFixed(2)+' 与基线 '+base.width+' 不符');
  }
 }
 fs.writeFileSync('fontcheck.json',JSON.stringify({fonts,problems},null,2));
 console.log('fonts',JSON.stringify(fonts));
 if(problems.length&&check.strict!==false){console.log('font check failed:\n'+problems.join('\n'));throw Error('font check failed')}

 await p.evaluate(fs.readFileSync(program,'utf8').replace(/^\uFEFF/,''));
 fs.mkdirSync(target,{recursive:true});
 for(let f of framesList){
  let d=await p.evaluate(async f=>{const pic=await window.draw(f)||canvas;return pic.toDataURL('image/jpeg',.973).split(',')[1]},f);
  fs.writeFileSync(path.join(target,String(f).padStart(4,'0')+'.jpg'),Buffer.from(d,'base64'));
  if(f%120===0)console.log('frame',f);
  if(errors)throw Error('page exception');
 }
 console.log('done',framesList.length);
}finally{await browser.close()}
