// Painted in the 1280 × 720 coordinates of references/landscape.jpg.
window.createIllustration=({c,path,oval,gradient,ease,glint})=>{
  // Fit flat art to the arch and the ridge in this particular view. Composing
  // the camera motion separately avoids stretching the back on side views.
  const artFits=new Map();
  function paintingPose(ref,screen,canonical,isLive){
    const key=ref?.image?.split('/').pop();
    if(!key||key==='landscape.jpg')return canonical;
    const paths=window.rockBank?.[key]?.paths||window.outlineGuides?.[key];
    if(!paths||!ref.transform)return canonical;
    if(!artFits.has(key)){
      const [x,y]=paths[2][0], [right]=paths[3].at(-1);
      const sx=(right-x)*1280/249;
      const sy=(y-Math.min(...paths[0].map(p=>p[1])))*720/412;
      const offset=[sx,0,x-sx*85/1280,0,sy,y-sy*562/720,0,0,1];
      const inv=new THREE.Matrix3().set(...ref.transform).invert().transpose().toArray();
      artFits.set(key,{offset,tracking:composeHomographies(inv,offset)});
    }
    const fit=artFits.get(key);
    return composeHomographies(screen,isLive?fit.tracking:fit.offset);
  }
  const gilt='#ffdf90',light='#fff4c2',deep='#154b53',foam='#defbea';
  const skin=gradient(330,182,402,575,'#b1e5cd','#65bfb9','#278384');
  const ear=gradient(345,242,526,450,'#78cfc1','#288589','#125663');
  const leg=gradient(588,380,590,550,'#164955','#337b79');
  const flower=(x,y,r)=>{
    c.save();c.translate(x,y);c.rotate(.32);
    for(let i=0;i<5;i++){c.rotate(2*Math.PI/5);oval(0,-r*.58,r*.35,r*.55,light);}
    oval(0,0,r*.28,r*.28,'#e89443');c.restore();
  };
  function mist(x,y,s){
    c.save();c.translate(x,y);c.scale(s,s);
    path('M-92 0H36C63 0 64 -27 46 -27C32 -27 31 -11 42 -11 M-32 -12H-8C-31 -41 22 -66 27 -29 M-57 11H78',null,light,3.2);
    c.restore();
  }
  const body='M81 399 C106 357 156 341 215 312 Q280 269 337 256 C493 211 630 149 815 151 C973 151 1124 235 1127 372 Q1129 426 1090 461 L1088 506 Q1087 529 1066 530 L973 530 Q955 529 950 506 L933 434 C796 483 675 474 515 432 Q486 442 475 473 L454 541 Q449 566 420 566 L348 565 Q328 565 333 544 Q347 473 275 466 Q232 459 215 513 C204 554 175 566 114 565 Q65 565 75 538 C91 498 66 440 81 399Z';
  const paint=t=>{
    const beat=Math.sin(t*1.55);
    c.globalAlpha=.94;
    path('M456 383L474 518Q476 550 502 550L569 550Q589 550 579 523L557 406 M895 390L863 499Q858 521 885 521L946 521Q967 521 970 492L989 382',leg,gilt,4);
    c.save();c.translate(1101,311);c.rotate(.08*beat);
    path('M0 0Q55 35 54 123Q55 154 75 170',null,gilt,7);
    path('M74 147Q60 174 94 191Q102 164 74 147',deep,gilt,3);c.restore();
    const p=path(body,skin,gilt,6);
    c.save();c.clip(p);
    // Landscape in miniature on the elephant's back.
    path('M501 378Q606 351 660 281L696 299L757 224L801 270L836 238L911 304L954 281L1140 390V491H492Z','#459c9d');
    path('M476 384Q597 376 668 324L718 349Q759 334 790 288Q806 272 821 293L851 330L907 286L990 363Q1061 352 1149 337V522H494Z','#22757e');
    path('M477 418 Q670 375 756 394 T1129 381 V471 Q852 547 451 433Z','#1a626b');
    path('M546 381Q701 400 794 345T1088 376 M590 409Q750 427 885 366T1112 399',null,'#c6edce',2.6);
    path('M568 218Q614 332 727 361Q810 390 918 333Q989 294 1011 190',null,gilt,5);
    path('M577 210Q651 352 790 353Q944 333 1002 189',null,light,2);
    oval(809,252,45,45,'#f8cd71');oval(797,240,37,37,'#ffebaa');
    path('M669 319L715 268L741 289Q774 273 800 236Q814 223 827 246L867 289L889 271L933 309Q810 404 669 319Z','#2b7f82',gilt,3);
    path('M774 267L804 234Q813 226 824 243L843 270L821 255L813 269L801 251Z',light);
    mist(689+beat*5,235,.62);mist(928+beat*4,247,.56);
    for(const [x,y] of [[801,373],[743,365],[857,359],[691,346],[905,341]]){
      pathAt(x,y);
    }
    function pathAt(x,y){c.save();c.translate(x,y);path('M0 0Q-16 17 0 30Q16 17 0 0',gilt);c.restore();}
    for(const [x,y] of [[339,565],[955,530],[82,568]]){
      for(let i=0;i<3;i++)oval(x+20+32*i,y,13,16,'#e0edd2');
    }
    path('M79 433 Q112 448 150 435 M78 461Q106 475 132 468 M82 491Q102 500 119 497 M342 531Q392 542 455 529 M948 494Q1014 505 1089 491',null,'#24686b',4);
    path('M92 400 Q167 336 266 309 M557 226Q698 165 848 165',null,foam,5);
    c.restore();
    // Folded ear with a gold border and osmanthus blossom.
    c.save();c.translate(359,293);c.rotate(.032*beat);
    path('M-27 -2C-5 -57 119 -98 195 -51C267 -4 207 83 145 140Q106 181 55 145Q6 120 -12 63',ear,gilt,6);
    path('M1 6C51 -58 191 -71 196 4Q195 68 114 126Q60 147 21 60',null,'#a9e0c9',3);
    path('M31 38 Q128 -35 166 11 C191 46 115 88 77 66 C42 44 119 2 125 36 Q122 56 102 46',null,gilt,4);
    flower(171,-35,19);flower(200,-13,10);c.restore();
    c.globalAlpha=1;
    c.save();c.translate(232,379);
    const blink=Math.min(1,Math.abs((t+1.7)%4.5-2.25)*10);
    c.scale(1,.08+.92*blink);
    oval(0,0,20,23,deep);oval(-2,2,14,17,'#10323e');
    oval(-6,-8,6.4,6.4,'#fffced');oval(6,6,3,3,foam);c.restore();
    path('M207 342Q228 326 247 339 M195 433Q238 461 273 428',null,deep,6);
    oval(284,406,25,12,'#f9b39a',-.13);
    path('M225 448Q215 477 175 479Q201 495 249 457Z',light,gilt,3);
    flower(319,294,21);flower(294,315,10);
    path('M293 288Q269 285 258 302Q286 302 293 288M312 269Q310 249 338 245Q327 266 312 269',deep);
    for(let i=0;i<3;i++){
      const a=(t*.48+i/3)%1;
      c.globalAlpha=(1-a)*ease(a*8);
      c.beginPath();c.ellipse(144,565,55+94*a,4+a*14,0,0,Math.PI*2);c.strokeStyle=light;c.lineWidth=3;c.stroke();
    }
    for(const [i,[x,y]] of [[186,291],[556,184],[1171,314],[647,462],[76,488],[980,218],[489,490]].entries()){
      c.globalAlpha=.8;glint(x,y+4*Math.cos(t+i),8+6*Math.sin(t*2.4+i*3));
    }
  };

  // Extend the image-fitted rock edge along the animal's painted back.
  paint.ridge=t=>{
    const span=ease((t-.12)/1.65);
    c.save();c.globalAlpha=1-ease((t-2.15)/.78);
    c.setLineDash([span*895,1100]);
    c.shadowColor='#482b0f';c.shadowBlur=4;
    path('M514 195C611 165 732 147 815 151C973 151 1124 235 1127 372Q1129 426 1090 461L1088 506Q1087 529 1066 530',null,'#ffdf90',4);
    c.restore();
  };
  paint.pose=paintingPose;
  return paint;
};
