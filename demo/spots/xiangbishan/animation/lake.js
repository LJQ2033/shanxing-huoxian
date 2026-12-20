// Image-space shoreline samples (u0,v0,u1,v1), normalized from the reference
// photos. Last number is the estimated gap to the horizon, in frame heights.
// A single photo cannot determine metric camera height or the water level.
window.lakeSurface=function(T){
  const banks={
    landscape:[.08,.787,.56,.781,.078],
    'landscape-second':[.13,.877,.5,.868,.065],
    'landscape-2003':[.17,.878,.64,.914,.065],
    'bank-1':[.10,.76,.63,.773,.065],
    'bank-6':[.09,.809,.67,.806,.07],
    side:[.08,.831,.83,.846,.055],
    distant:[.29,.579,.54,.575,.045],
    opposite:[.31,.695,.89,.713,.058],
    arch:[.25,.835,.86,.882,.055],
    sunny:[.35,.734,.98,.75,.045],
    evening:[.4,.55,.84,.571,.04],
    night:[.27,.595,.65,.607,.045],
    'extra-03':[.35,.603,.94,.7,.065],
    'extra-04':[.28,.579,.76,.627,.055],
    'high-water':[.19,.775,.93,.786,.05]
  };
  function calibrate(name,pose,attr,original){
    const [u,v,r,s,gap]=banks[name.replace(/\.jpg$/,'')];
    const slope=(s-v)/(r-u),intercept=v-slope*u;
    const {matrix:m,width,height,f}=pose;
    // Solve v = shoreline(u) + gap*(d0/depth - 1) for local Y.
    // The XZ plane now projects below the bank when walking toward the viewer.
    const row=[0,1,2,3].map(i=>-(.5-.5*slope-intercept+gap)*m[8+i]
      -f/height*m[4+i]-slope*f/width*m[i]);
    const ax=-row[0]/row[1],az=-row[2]/row[1];
    const h=(-gap*m[11]-row[3])/row[1];
    const plane=new T.Matrix4().set(1,0,0,0, ax,1,az,h, 0,0,1,0, 0,0,0,1);
    // Classify on the unwarped topology. Normalize each sole independently,
    // including duplicated UV vertices, then taper toward the shin.
    const sole=[Infinity,Infinity,Infinity,Infinity,Infinity];
    const part=i=>original[i+2]>1.35?4:(original[i+2]<-1?2:0)+(original[i]>.23?1:0);
    for(let i=0;i<original.length;i+=3){
      if(original[i+1]<.22)sole[part(i)]=Math.min(sole[part(i)],attr.array[i+1]);
    }
    for(let i=0;i<original.length;i+=3){
      const j=part(i),y=original[i+1],a=attr.array;
      const correction=h+ax*a[i]+az*a[i+2];
      const low=1-T.MathUtils.smoothstep(y,.15,.73);
      a[i+1]-=low*sole[j]+(1-low)*correction;
      if(y<.18)a[i+1]=Math.max(0,a[i+1]);
    }
    return plane;
  }
  return {calibrate};
};
