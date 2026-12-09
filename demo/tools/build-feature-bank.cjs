/* Rebuild the lazy-loaded KAZE reference bank after changing calibrated views.
   Run: node demo/tools/build-feature-bank.cjs (requires Python with Pillow). */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const cv=require(path.join(root,'vendor/opencv.js'));
const spot=process.argv[2]||'xiangbishan';
if(!/^[a-z0-9-]+$/.test(spot))throw Error('Invalid spot');
const dir='spots/'+spot+'/';
const context=vm.createContext({cv});
context.window=context;
for(const name of [dir+'content',dir+'recognition/views','tracking/view-matcher','tracking/kaze-core']){
  vm.runInContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),context);
}
const decode=[
  'from PIL import Image',
  'import struct, sys',
  'im=Image.open(sys.argv[1]).convert("L")',
  'im.thumbnail((900,900),Image.Resampling.LANCZOS)',
  'sys.stdout.buffer.write(struct.pack("<II",*im.size)+im.tobytes())'
].join('\n');
function build(){
  const refs=[
    {name:'标准机位',image:dir+'references/landscape.jpg',transform:[1,0,0,0,1,0,0,0,1]},
    {...context.window.secondReference,name:'江岸机位'},...context.window.extraReferences
  ];
  const meta=[],sections=[];
  for(const ref of refs){
    const raw=execFileSync('python',['-c',decode,path.join(root,ref.image)],{maxBuffer:2_000_000});
    const gray=new cv.Mat(raw.readUInt32LE(4),raw.readUInt32LE(0),cv.CV_8UC1);
    gray.data.set(raw.subarray(8));
    const features=context.kazeFeatures(gray);gray.delete();
    const inside=context.rockRegion(ref.transform);
    const ids=features.coords.map((point,i)=>inside(...point)?i:-1).filter(i=>i>=0);
    const cols=features.desc.cols,descriptors=new Float32Array(ids.length*cols);
    ids.forEach((id,i)=>descriptors.set(features.desc.data32F.subarray(id*cols,(id+1)*cols),i*cols));
    const xy=Float32Array.from(ids.flatMap(i=>features.coords[i]));
    sections.push(Buffer.from(xy.buffer),Buffer.from(descriptors.buffer));
    meta.push({name:ref.name,transform:ref.transform,rows:ids.length,cols});
    features.desc.delete();
  }
  const json=Buffer.from(JSON.stringify(meta));
  const header=Buffer.alloc(8+4*Math.ceil(json.length/4),32);
  header.write('SXF1');header.writeUInt32LE(header.length-8,4);json.copy(header,8);
  fs.writeFileSync(path.join(root,dir+'recognition/kaze-bank.bin'),Buffer.concat([header,...sections]));
}
if(cv.Mat)build();else cv.onRuntimeInitialized=build;
