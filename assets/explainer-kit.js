/* explainer-kit.js — 左讲原理、右看效果的讲解片绘制库。
 *
 * 契约（film.js 依赖，改名或改用法即破坏兼容）：
 *   window.P7 = { setup, buffer, W, H, S, win, mix, sat, font, mono, pale, gold, cyan }
 *   kit = P7.setup(ctx) -> { C, alpha, glow, path, dot, text, bg, ribbon, panel, edge, syntax }
 *   逻辑画布固定 1920 × 1080；capture.mjs 负责按 scale 缩放。
 *
 * 主题：字体、颜色、版式数值都来自 T（默认主题见 DEFAULT_THEME）。
 * capture.mjs 会在执行 film.js 之前调用 P7.configure(theme)，所以 film.js 顶部
 * 解构 P7.font / P7.mono / P7.pale / P7.gold / P7.cyan 拿到的是当前主题的值。
 */
(()=>{
const W=1920,H=1080,tau=2*Math.PI,
 sat=t=>Math.max(0,Math.min(1,t)),mix=(a,b,t)=>a+(b-a)*t,
 S=(a,b,x)=>{let p=sat((x-a)/(b-a));return p*p*(3-2*p)},
 win=(f,a,b,c,d)=>S(a,b,f)*(1-S(c,d,f));

/* 默认主题。数值按已验证的一批讲解片（1920×1080、30 fps、约 36 秒）定出，
 * 每一项后面写了理由；换版式时整体覆盖，不要只改单个数字。 */
const DEFAULT_THEME={
 fonts:{
  /* 正文与标题用无衬线中文字体，代码与字段名用等宽字体。
   * panel() 会按 measureText 自动缩小字号来适配宽度，字体一旦回退到别的字形，
   * 版式会悄悄改变而不报错，所以字体必须显式声明并由 capture.mjs 检查。 */
  sans:'"Microsoft YaHei",sans-serif',
  mono:'Consolas,monospace'
 },
 colors:{
  pale:'#fff8ed',   // 正文米白：深底上对比高，长时间阅读不刺眼
  gold:'#efc887',   // 标题标识与当前行：只给"正在讲的东西"用
  cyan:'#98dfec',   // 变量与字段名：与金色区分"名字"和"数值"
  number:'#edb4ff', // 数值淡紫：一眼分出字面量
  string:'#ffdda1', // 字符串
  comment:'#abc0cc',// 注释
  plain:'#e6e8ed',  // 运算符与标点
  dim:'#79879a'     // 已讲过的行号
 },
 layout:{
  stage:{x:1370,y:505},        // 右侧画面视觉重心；切换步骤时不要移动它
  edge:{x0:590,x1:1000},       // 左侧柔化遮罩起止：盖住左缘，不遮右侧画面
  text:{size:34},              // 标签默认字号
  panel:{                      // 左侧代码面板
   x:114,                      // 左边距：约 6% 画宽，480px 窄屏下仍留白
   y:222,                      // 标题基线
   step:66,                    // 行距：约 1.8 倍行字号，行间不挤
   width:714,                  // 面板可用宽度，超出则按 measureText 缩字号
   px:36,                      // 代码行字号上限
   first:1,                    // 行号起始
   fade:8,                     // 淡入淡出帧数
   start:4,                    // 第一行出现前的停顿帧
   gap:16,                     // 相邻两行出现的间隔帧
   title:57,                   // 标题字号
   tag:31,                     // 工程名/文件名标签字号
   index:26,                   // 行号字号
   footer:34                   // 脚注字号
  }
 },
 fontCheck:{
  /* 字体检查探针：capture.mjs 用它们量宽度。expect 留空时只做"声明字体是否生效"
   * 的启发式判断；填入基线宽度后按 tolerance 严格比较，不符即失败。 */
  probes:[
   {face:'sans',text:'开启北门',size:57,bold:true},
   {face:'sans',text:'参数示意 Product',size:36},
   {face:'mono',text:'right.openAngle = -π / 2',size:44},
   {face:'mono',text:'0123456789',size:36}
  ],
  expect:null,
  tolerance:0.5,
  strict:true
 }
};
let T=JSON.parse(JSON.stringify(DEFAULT_THEME));
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
function merge(a,b){for(const k in b){if(isObj(b[k])&&isObj(a[k]))merge(a[k],b[k]);else a[k]=b[k]}return a}
function configure(patch){if(patch)merge(T,patch);return JSON.parse(JSON.stringify(T))}

function buffer(w=W,h=H){const el=document.createElement('canvas');el.width=w;el.height=h;return el.getContext('2d')}

/* 字体检查：记录 document.fonts.check() 结果和探针字符串的测量宽度。
 * 字体是否安装用两种通用字体族对照来判断：把声明的字体族分别接在 monospace 和 serif 前面，
 * 任何一种情况下宽度与纯通用字体族不同，才说明这个字体族真的存在。
 * 只对照一种通用字体族会误判——系统默认无衬线字体常常就是声明的那个字体族。
 * applied 为 false 说明声明的字体族都没有生效，版式会变。 */
function fontReport(){
 const measure=(stack,text,size,bold)=>{const c=buffer(8,8);c.font=(bold?'bold ':'')+size+'px '+stack;return c.measureText(text).width};
 const generics=['monospace','serif'];
 const out={};
 for(const face of ['sans','mono']){
  const stack=T.fonts[face];
  const families=stack.split(',').map(s=>s.trim().replace(/^["']|["']$/g,'')).filter(s=>s&&!/^(sans-serif|serif|monospace|cursive|fantasy|system-ui|ui-.*)$/.test(s));
  const probes=T.fontCheck.probes.filter(p=>p.face===face).map(p=>({text:p.text,size:p.size,bold:!!p.bold,width:measure(stack,p.text,p.size,p.bold)}));
  const detected=families.map(family=>{
   const q='"'+family+'"';
   const hit=probes.some(p=>generics.some(g=>Math.abs(measure(q+','+g,p.text,p.size,p.bold)-measure(g,p.text,p.size,p.bold))>.01));
   return {family,available:hit,fontsCheck:document.fonts.check('16px '+q)};
  });
  out[face]={stack,families:detected,resolved:(detected.find(d=>d.available)||{}).family||null,probes,applied:detected.some(d=>d.available)};
 }
 return out;
}

function setup(C){
 let seed=6005;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const dust=Array.from({length:390},()=>[rand()*W,rand()*H,.23+rand()**4*1.54,rand(),rand()*tau]);
 const beam=Array.from({length:620},()=>[rand(),rand(),rand(),rand(),rand()]);
 function alpha(a,cb){if(a<=0)return;C.save();C.globalAlpha*=sat(a);cb();C.restore()}
 function glow(x,y,w,h,col){C.save();C.translate(x,y);C.scale(w,h);let g=C.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,col);g.addColorStop(1,'transparent');C.fillStyle=g;C.fillRect(-1,-1,2,2);C.restore()}
 function path(pts,color,w=1){C.beginPath();for(let [i,[x,y]] of pts.entries())i?C.lineTo(x,y):C.moveTo(x,y);C.strokeStyle=color;C.lineWidth=w;C.stroke()}
 function dot(x,y,r,col){C.beginPath();C.arc(x,y,r,0,tau);C.fillStyle=col;C.fill()}
 function text(s,x,y,size=T.layout.text.size,col=T.colors.pale,face=T.fonts.sans,bold=false){C.font=(bold?'bold ':'')+size+'px '+face;C.fillStyle=col;C.fillText(s,x,y);return C.measureText(s).width}
 function bg(f,x=T.layout.stage.x,y=T.layout.stage.y){let g=C.createLinearGradient(0,0,W,H);g.addColorStop(0,'#080d14');g.addColorStop(.56,'#141721');g.addColorStop(1,'#0e0b12');C.fillStyle=g;C.fillRect(0,0,W,H);glow(x-145,y-83,970,950,'#445167af');glow(x+315,y-100,790,830,'#83474765');glow(1110,-20,610,730,'#f9e4d520');glow(x-190,H,820,264,'#63375345');
 C.save();C.translate(x,y);C.rotate(-.5+f*.00097);for(let j=0;j<3;j++){const r=433+15*j;C.beginPath();C.arc(0,0,r,0,tau);C.lineWidth=1;C.strokeStyle='#ecd0aa1e';C.stroke();for(let a of [4.15+j*.14,.25+j*.1]){C.beginPath();C.arc(0,0,r,a,a+.68);C.strokeStyle='#ffda9156';C.lineWidth=1.6;C.stroke()}}
 for(let i=0;i<144;i++){let a=i*tau/144,r=465,end=r+(i%6?4:11);path([[r*Math.cos(a),r*Math.sin(a)],[end*Math.cos(a),end*Math.sin(a)]],'#ffd69b38',1.1)}C.restore();
 for(let [a,b,r,k,t] of dust)dot((a+f*k*.2+22*Math.sin(t+f*.008))%W,(b+2160-f*(.04+.28*k))%H,r,'rgba(255,217,160,'+(.06+.25*k)+')')}
 function ribbon(f,start,end,strength=1){if(!start||!end||strength<=.005)return;const [x,y]=start,[u,v]=end;C.save();C.globalCompositeOperation='lighter';C.globalAlpha*=sat(strength);let base=C.globalAlpha;
 const pt=(t,h=0,w=0)=>[mix(x,u,t)+Math.sin(Math.PI*t)*w,mix(y,v,t*t*(3-2*t))+(h-52+10*Math.sin(t*7+f*.05))*Math.sin(Math.PI*t)];
 for(let j=-1;j<=1;j++){path(Array.from({length:58},(_,i)=>pt(i/57,j*13,j*5)),j?'#ffdc9d41':'#ffd4869c',j?1:1.6)}
 for(let [i,[s,k,a,b,h]] of beam.entries()){let t=(s+f*(.019+.012*k))%1;let [m,n]=pt(t,(b-.5)*(25+97*a),(k-.5)*73);n+=(a-.5)*t*28; C.globalAlpha=base*(.18+.8*h);if(i<10)text(i%2?'1':'0',m,n,18,'#ffe2ad',T.fonts.mono);else{C.fillStyle=a<.14?T.colors.cyan:T.colors.gold;let r=.65+2.5*k**3;C.fillRect(m,n,r,r)}}C.globalAlpha=base;glow(x,y,38,38,'#ffc363a6');glow(u,v,74,66,'#ffb15483');C.restore()}
 function syntax(s,x,y,px,count){C.font=px+'px '+T.fonts.mono;const tokens=String(s).match(/"[^"]*"|'[^']*'|\/\/.*|[\d]+(?:\.[\d]+)?|[\w\u3400-\u9fff]+|./gu)||[];let left=count;for(let tok of tokens){if(left<=0)break;const piece=tok.slice(0,left);left-=tok.length;let col=tok.startsWith('//')?T.colors.comment:/^['"]/.test(tok)?T.colors.string:/^\d/.test(tok)?T.colors.number:/^[\w\u3400-\u9fff]/u.test(tok)?T.colors.cyan:T.colors.plain;x+=text(piece,x,y,px,col,T.fonts.mono)}return x}
 // f 是本面板的本地帧；rows 每行可写成 [本地起始帧, 文本, 打字帧数]。
 function panel(f,{title,tag='',rows=[],duration=120,x=T.layout.panel.x,y=T.layout.panel.y,step=T.layout.panel.step,width=T.layout.panel.width,px=T.layout.panel.px,first=T.layout.panel.first,fade=T.layout.panel.fade,fadeOut=fade,footer='',start=T.layout.panel.start,gap=T.layout.panel.gap}={}){
 const P=T.layout.panel;
 let opacity=win(f,-1,fade,duration-fadeOut,duration),tip=null; if(!opacity)return tip;
 alpha(opacity,()=>{let tx=x-14*(1-opacity);let ww=text(title,tx,y,P.title,T.colors.pale,T.fonts.sans,true);if(tag){path([[tx+ww+28,y-18],[tx+ww+86,y-18]],T.colors.gold,2.6);text(tag,tx+ww+108,y-5,P.tag,T.colors.gold,T.fonts.mono)}
 const lines=rows.map((e,i)=>Array.isArray(e)?e:[start+i*gap,e,10]);let now=-1;lines.forEach(([a],i)=>{if(f>=a)now=i});
 lines.forEach(([a,str,len=11],i)=>{if(f<a)return;let by=y+107+step*i,running=now===i;C.font=px+'px '+T.fonts.mono;let fs=Math.min(px,Math.floor(px*width/Math.max(C.measureText(str).width,1)));let shown=Math.ceil(str.length*sat((f-a+1)/len));let al=running?1:.82;
 if(running){const hl=C.createLinearGradient(x-16,0,x+width,0);hl.addColorStop(0,'#eeb96d20');hl.addColorStop(1,'#ffbe6200');C.fillStyle=hl;C.fillRect(x-16,by-42,width+20,57);path([[x-18,by-38],[x-18,by+10]],T.colors.gold,3)}
 text(String(first+i).padStart(2,'0'),x-69,by-1,P.index,running?T.colors.gold:T.colors.dim,T.fonts.mono);let end;alpha(al,()=>end=syntax(str,x,by,fs,shown));
 if(running){tip=[end+14,by-13];if(shown<str.length||Math.floor((f-a)/12)%2===0)path([[end+7,by-28],[end+7,by+4]],T.colors.gold,3)}
 });if(footer){const line=y+144+step*lines.length;alpha(S(lines.at(-1)?.[0]||0,(lines.at(-1)?.[0]||0)+10,f),()=>{path([[tx,line-31],[tx+width-24,line-31]],'#f2daa34a',1.4);text(footer,tx,line+25,P.footer,T.colors.gold,T.fonts.sans)})}});return tip}
 function edge(x0=T.layout.edge.x0,x1=T.layout.edge.x1){let m=C.createLinearGradient(x0,0,x1,0);m.addColorStop(0,'#0b1019');m.addColorStop(.4,'#0b1019e0');m.addColorStop(1,'#0b101900');C.fillStyle=m;C.fillRect(0,0,x1,H)}
 return {C,alpha,glow,path,dot,text,bg,ribbon,panel,edge,syntax};}

window.P7={setup,buffer,W,H,S,win,mix,sat,configure,fontReport,
 get theme(){return JSON.parse(JSON.stringify(T))},
 get font(){return T.fonts.sans},get mono(){return T.fonts.mono},
 get pale(){return T.colors.pale},get gold(){return T.colors.gold},get cyan(){return T.colors.cyan}};
})();
