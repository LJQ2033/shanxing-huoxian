/* Planar reference tracking. Coordinates returned by locate() map the unit
   reference image to pixels in the analysis canvas. */
class LandscapeTracker {
  constructor(image, region, levels) {
    this.surface = typeof OffscreenCanvas==='function' ? new OffscreenCanvas(1,1) : document.createElement('canvas');
    this.ctx = this.surface.getContext('2d', {willReadFrequently:true});
    this.points = [];
    this.levels = levels || [640, 470, 350, 255, 185].map(width => {
      const height = Math.max(1,Math.round(width * (image.naturalHeight || image.height) / (image.naturalWidth || image.width)));
      const level = this.extract(image, width, height, 250,region);
      level.points.forEach(p => { p.x /= width; p.y /= height; });
      return level;
    });
    this.kernel = new jsfeat.motion_model.homography2d();
  }

  extract(source, w, h, limit, region) {
    const J = jsfeat;
    if (this.surface.width !== w || this.surface.height !== h) {
      this.surface.width = w;
      this.surface.height = h;
    }
    this.ctx.drawImage(source, 0, 0, w, h);
    const gray = new J.matrix_t(w,h,J.U8C1_t);
    J.imgproc.grayscale(this.ctx.getImageData(0,0,w,h).data,w,h,gray);
    // A non-maximum-suppressed feature cannot occupy every adjacent pixel.
    while (this.points.length < Math.ceil(w*h/3)) this.points.push(new J.keypoint_t());
    J.fast_corners.set_threshold(12);
    const count = J.fast_corners.detect(gray,this.points,18);
    const sorted = this.points.slice(0,count).sort((a,b)=>b.score-a.score);
    const cells = new Uint16Array(60);
    const points = [];
    for (const p of sorted) {
      if(region&&!region(p.x/w,p.y/h))continue;
      const bucket = Math.min(5,Math.floor(6*p.y/h))*10 + Math.min(9,Math.floor(10*p.x/w));
      if (cells[bucket] >= Math.ceil(limit/24)) continue;
      cells[bucket]++;
      let mx=0,my=0;
      for(let dy=-9;dy<=9;dy+=2) {
        const bound=Math.floor(Math.sqrt(81-dy*dy));
        for(let dx=-bound;dx<=bound;dx+=2) {
          const value=gray.data[(p.y+dy)*w+p.x+dx];
          mx+=dx*value; my+=dy*value;
        }
      }
      points.push({x:p.x,y:p.y,angle:Math.atan2(my,mx)});
      if(points.length===limit) break;
    }
    const blurred=new J.matrix_t(w,h,J.U8C1_t);
    J.imgproc.gaussian_blur(gray,blurred,5);
    const descriptors=new J.matrix_t(32,Math.max(1,points.length),J.U8C1_t);
    if(points.length) J.orb.describe(blurred,points,points.length,descriptors);
    return {points, bits:new Uint32Array(descriptors.data.buffer,descriptors.data.byteOffset,points.length*8)};
  }

  locate(source,w,h) {
    const live=this.extract(source,w,h,300);
    return this.matchFeatures(live,w,h);
  }

  matchFeatures(live,w,h) {
    const J=jsfeat;
    if (live.points.length<10) return null;
    const candidates=[];
    for(const ref of this.levels) {
      const pairs=[];
      for(let i=0;i<live.points.length;i++) {
        let best=75,second=90,idx=-1;
        for(let j=0;j<ref.points.length;j++) {
          let d=0;
          for(let k=0;k<8;k++) {
            let v=live.bits[i*8+k]^ref.bits[j*8+k];
            v-=((v>>>1)&0x55555555);
            v=(v&0x33333333)+((v>>>2)&0x33333333);
            d+=(((v+(v>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
            if(d>=second) break;
          }
          if(d<best) {second=best;best=d;idx=j;}
          else if(d<second) second=d;
        }
        if(idx>=0 && best<64 && best<second*.83) pairs.push({i,j:idx,d:best});
      }
      const seen=new Set();
      const unique=pairs.sort((a,b)=>a.d-b.d).filter(p=>!seen.has(p.j)&&seen.add(p.j));
      if(unique.length>=9) candidates.push({ref,unique});
    }
    let winner=null;
    for(const {ref,unique} of candidates.sort((a,b)=>b.unique.length-a.unique.length)) {
      const from=unique.map(p=>ref.points[p.j]), to=unique.map(p=>live.points[p.i]);
      const matrix=new J.matrix_t(3,3,J.F32C1_t),mask=new J.matrix_t(unique.length,1,J.U8C1_t);
      if(!J.motion_estimator.ransac(new J.ransac_params_t(4,3.7,.5,.99),this.kernel,from,to,unique.length,matrix,mask,350)) continue;
      const inFrom=from.filter((p,i)=>mask.data[i]),inTo=to.filter((p,i)=>mask.data[i]);
      if(inFrom.length<9 || inFrom.length<unique.length*.32 || (winner && winner.count>=inFrom.length)) continue;
      const xs=inFrom.map(p=>p.x),ys=inFrom.map(p=>p.y);
      if(Math.max(...xs)-Math.min(...xs)<.20 || Math.max(...ys)-Math.min(...ys)<.14) continue;
      this.kernel.run(inFrom,inTo,matrix,inFrom.length);
      const m=Array.from(matrix.data).slice(0,9);
      const corners=[[0,0],[1,0],[1,1],[0,1]].map(([x,y])=>{
        const z=m[6]*x+m[7]*y+m[8];
        return [(m[0]*x+m[1]*y+m[2])/z,(m[3]*x+m[4]*y+m[5])/z];
      });
      const valid=corners.every(([x,y],i)=>{
        const b=corners[(i+1)%4],c=corners[(i+2)%4];
        return Number.isFinite(x+y) && x>-w && x<2*w && y>-h && y<2*h &&
          (b[0]-x)*(c[1]-b[1])-(b[1]-y)*(c[0]-b[0])>0;
      });
      const area=corners.reduce((sum,a,i)=>{const b=corners[(i+1)%4];return sum+a[0]*b[1]-a[1]*b[0];},0)/2;
      if(valid && area>w*h*.035 && area<w*h*4) winner={matrix:m,count:inFrom.length};
    }
    return winner;
  }
}
globalThis.LandscapeTracker=LandscapeTracker;
