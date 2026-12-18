// The nine figures are arranged from the riverbank up to the two peaks.
window.createIllustration=({c,path,oval,gradient,ease,glint})=>{
  const light='#ffe7a4',dark='#123e4a';
  const palettes=[
    ['#fff9db','#ebc477','#ae6742','#e47445'],
    ['#d9ffeb','#6cc7ba','#19777a','#165464'],
    ['#ffe3ae','#e6905c','#a74438','#783a37']
  ];
  const coats=palettes.map(([a,b])=>gradient(-8,-35,6,24,a,b));
  const herd=[
    [361,414,.94,1,1],[581,445,.92,-1,0],[797,405,.9,-1,2],
    [695,339,.89,1,1],[512,342,1.14,1,0],[319,309,.84,1,2],
    [740,247,.75,-1,0],[583,229,.85,-1,2],[454,204,.82,1,1]
  ];
  function leg(x,y,angle,color,back){
    c.save();c.translate(x,y);c.rotate(angle);
    path(back?'M-11 -7Q-18 11 -34 18L-49 27L-58 25L-59 31L-46 34L-23 24Q-7 21 9 4':
      'M-6 -7L13 16L34 12L46 25L52 22L36 4L17 7L7 -11',color,light,1.8);
    c.restore();
  }
  function horse(x,y,s,dir,index,phase){
    const [cream,,shade,hair]=palettes[index];
    const swing=Math.sin(phase);
    c.save();c.translate(x,y);c.scale(s*dir,s);c.rotate(-.08+.055*swing);
    c.save();c.translate(-28,-8);c.rotate(.16*swing);
    path('M0 4C-15 -32 -34 7 -65 -16C-49 12 -22 -8 -11 8Q-36 6 -42 13Q-18 12 -3 17Z',hair,light,2.2);
    path('M-4 4Q-15 -9 -33 -4',null,cream,2);c.restore();
    leg(-20,6,.46+.33*swing,shade,true);leg(21,7,.86-.34*swing,shade,false);
    leg(19,5,-.28+.38*swing,cream,false);leg(-25,7,-.24-.22*swing,cream,true);
    path('M-33 -13 Q-18 -21 1 -12 C26 -12 9 -59 44 -54 L49 -65L53 -51 L66 -33 Q67 -22 56 -24L43 -29 C40 1 28 18 2 15L-26 12Q-51 9 -33 -13Z',coats[index],light,2.9);
    path('M42 -54 C23 -70 6 -41 -11 -47Q-4 -36 12 -41 Q4 -27 -15 -31Q-1 -18 15 -23Q29 -25 32 -43Z',hair,light,2);
    path('M-23 -15Q-17 19 5 14Q12 -1 10 -12Z',shade,light,2);
    path('M-17 -12Q-11 8 1 8L5 -11',null,light,2.3);
    path('M30 -23Q32 -14 42 -13 M39 -50Q52 -43 56 -26',null,hair,2.5);
    oval(35,-12,3.8,4,light);oval(47,-41,3.5,4,dark);oval(48,-43,1.3,1.3,'white');
    oval(61,-31,2,1.6,dark);c.restore();
  }
  return t=>{
    c.save();c.globalAlpha=.6;
    for(const [x,y,s] of [[318,358,.9],[653,405,.6],[495,267,.65],[769,358,.8],[540,483,1]]){
      c.save();c.translate(x+6*Math.sin(t+y),y);c.scale(s,s);
      path('M-86 0H57C101 0 81 -46 58 -30C46 -20 63 -14 67 -22 M-41 -12H25Q8 -55 46 -49 M-64 13H41',null,light,3);c.restore();
    }
    c.restore();
    herd.forEach(([x,y,s,d,k],i)=>{
      const p=ease((t-1.08-i*.195)/.74);
      if(!p)return;
      const phase=t*3.2+i*1.85;
      c.save();c.globalAlpha=p;
      const dx=x-d*(1-p)*115,dy=y-Math.sin(p*Math.PI)*24+3*Math.sin(phase);
      horse(dx,dy,s*(.75+.25*p),d,k,phase);
      glint(dx-63*d,dy+9,6+3*Math.sin(phase));c.restore();
    });
  };
};
