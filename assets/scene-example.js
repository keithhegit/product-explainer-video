(()=>{
 const {S,mix,win,font,mono,pale,gold,cyan}=P7;
 const {bg,path,text,alpha,ribbon,panel,edge,glow}=kit;
 window.draw=f=>{
  bg(f,1367,491);
  // 示例仅展示时间关系。每条片子应替换为本项目的图像、视频或三维渲染。
  const angle=.02*f,radius=134+102*S(0,85,f);
  const point=[1367+Math.cos(angle)*radius,491+Math.sin(angle)*radius];
  glow(...point,88,88,'#ffc468a8');
  const tip=panel(f,{title:'开启北门',tag:'door.json',duration:138,y:236,step:70,width:698,px:37,
    rows:[[2,'axis = [0, 1, 0]'],[20,'left.openAngle  =  π / 2'],[42,'right.openAngle = −π / 2'],[68,'open(left, right)']],footer:'MC 大教堂'});
  ribbon(f,tip,point,win(f,2,18,99,120)*.67);
 };
})();
