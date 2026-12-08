/* Sculpture drawn in the reference photograph's coordinate system. */
(() => {
  "use strict";

  window.createMountainModel = function createMountainModel(THREE) {
    const group = new THREE.Group();
    group.name = "象鼻山 · 三维象形";
    const outline = new THREE.Group();
    const sculpture = new THREE.Group();
    const strokes = [];
    const volumes = [];
    const geometries = new Set();
    const materials = new Set();

    // The artwork is calibrated in pixels of the 1280 × 720 fixed-camera image.
    // Positive depth points towards the visitor; y flips into Three's up axis.
    const frame = { x: -0.5, y: 360/1280, width: 1/1280, height: -1/1280 };
    const sculptureFrame = new THREE.Group();
    sculptureFrame.add(outline, sculpture);
    group.add(sculptureFrame);
    sculptureFrame.position.set(frame.x, frame.y, 0);
    sculptureFrame.scale.set(frame.width, frame.height, frame.width);

    function surface(color, opacity, edgeColor = 0xffdeac) {
      const material = new THREE.ShaderMaterial({
        uniforms: {
          baseTone: { value: new THREE.Color(color) },
          edgeTone: { value: new THREE.Color(edgeColor) },
          alpha: { value: 0 }
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vToEye;
          void main() {
            vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vToEye = -viewPosition.xyz;
            gl_Position = projectionMatrix * viewPosition;
          }`,
        fragmentShader: `
          uniform vec3 baseTone;
          uniform vec3 edgeTone;
          uniform float alpha;
          varying vec3 vNormal;
          varying vec3 vToEye;
          void main() {
            vec3 n = normalize(vNormal);
            vec3 eye = normalize(vToEye);
            float rim = pow(1.0-abs(dot(n, eye)), 2.2);
            float diffuse = max(0.0, dot(n, normalize(vec3(-0.35,0.80,0.65))));
            vec3 tone = mix(baseTone*(0.62+0.52*diffuse),edgeTone,0.35*rim);
            gl_FragColor = vec4(tone, alpha*(0.76+0.24*rim));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true, depthWrite: false, side: THREE.FrontSide
      });
      volumes.push({ material, opacity });
      materials.add(material);
      return material;
    }
    function mount(geometry, material, order) {
      geometries.add(geometry);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = order;
      sculpture.add(mesh);
      return mesh;
    }
    function curve(points) {
      return new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, "centripetal");
    }

    // A loft joins elliptical cross-sections along a bendable centre line.
    // Each input station gives x, y, z, apparent radius, and depth radius.
    function loft(stations, material, order) {
      const axis = curve(stations.map(s => s.slice(0, 3)));
      const radius = curve(stations.map((s, i) => [i / (stations.length - 1), s[3], s[4]]));
      const steps = Math.max(26, stations.length * 8);
      const sides = 32;
      const positions = [], indices = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const c = axis.getPoint(t), tangent = axis.getTangent(t), r = radius.getPoint(t);
        const length = Math.hypot(tangent.x, tangent.y) || 1;
        const nx = -tangent.y / length, ny = tangent.x / length;
        for (let j = 0; j < sides; j++) {
          const a = j / sides * 2 * Math.PI;
          const radial = Math.cos(a) * Math.max(0.0002, r.y);
          positions.push(c.x + nx * radial, c.y + ny * radial,
            c.z + Math.sin(a) * Math.max(0.0002, r.z));
        }
      }
      for (let i = 0; i < steps; i++) for (let j = 0; j < sides; j++) {
        const a = i * sides + j, b = i * sides + (j+1) % sides;
        indices.push(a,b,a+sides, b,b+sides,a+sides);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return mount(geometry, material, order);
    }

    // A convex ear with a folded lip; view-facing triangles retain its domed volume.
    function earPatch(rim, center, material) {
      const perimeter = new THREE.CatmullRomCurve3(
        rim.map(p => new THREE.Vector3(...p)), true, "centripetal");
      const segments = 56, rings = 10, vertices = [...center], indices = [];
      for (let i = 1; i <= rings; i++) {
        const fraction = i / rings;
        for (let j = 0; j < segments; j++) {
          const b = perimeter.getPoint(j/segments);
          vertices.push(
            center[0] + (b.x-center[0])*fraction,
            center[1] + (b.y-center[1])*fraction,
            center[2] + (b.z-center[2])*fraction*fraction
          );
          const here = 1+(i-1)*segments+j, next = 1+(i-1)*segments+(j+1)%segments;
          if (i === 1) indices.push(0,here,next);
          else indices.push(here-segments,here,next, here-segments,next,next-segments);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices,3));
      geo.computeVertexNormals();
      material.side = THREE.DoubleSide;
      material.forceSinglePass = true;
      return mount(geo, material, 13);
    }
    function stroke(points, thickness, startFraction, endFraction, color, opacity, detail=false) {
      const trajectory = curve(points);
      const steps = Math.max(32, points.length*8), sides = 6;
      const geo = new THREE.TubeGeometry(trajectory, steps, thickness, sides, false);
      const mat = new THREE.MeshBasicMaterial({color, transparent:true, opacity:0, depthWrite:false});
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = detail ? 22 : 21;
      outline.add(mesh);
      strokes.push({geo, mat, startFraction, endFraction, steps, sides, opacity, detail});
      materials.add(mat); geometries.add(geo);
    }
    function ellipsoid(x,y,z,rx,ry,rz,material,order) {
      const mesh = mount(new THREE.SphereGeometry(1,24,16), material, order);
      mesh.position.set(x,y,z); mesh.scale.set(rx,ry,rz);
      return mesh;
    }

    // For the two largest forms, a photographed silhouette supplies each station's
    // upper/lower (or left/right) bound, while an elliptical section adds depth.
    function profile(stations, vertical, material, order, zCenter=0) {
      const edge = curve(stations.map(([along,lo,hi]) => [along,lo,hi]));
      const depth = curve(stations.map(([along,lo,hi,r]) => [along,r,0]));
      const steps=96, sides=48, vertices=[], indices=[];
      for(let i=0;i<=steps;i++) {
        const t=i/steps, p=edge.getPoint(t), z=depth.getPoint(t).y;
        for(let j=0;j<sides;j++) {
          const a=2*Math.PI*j/sides, dir=vertical ? -1 : 1;
          const cross=(p.y+p.z)/2 + dir*Math.cos(a)*(p.z-p.y)/2;
          vertices.push(vertical ? cross : p.x, vertical ? p.x : cross,
            zCenter+Math.sin(a)*z);
        }
      }
      for(let i=0;i<steps;i++) for(let j=0;j<sides;j++) {
        const a=i*sides+j,b=i*sides+(j+1)%sides;
        indices.push(a,b,a+sides,b,b+sides,a+sides);
      }
      const geo=new THREE.BufferGeometry();
      geo.setIndex(indices);geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
      geo.computeVertexNormals();return mount(geo,material,order);
    }
    const jade=surface(0x7aaf9e,0.72), shadow=surface(0x487d74,0.59);
    const earTone=surface(0x93b3a1,0.71), ivory=surface(0xf5daab,0.91);
    const dark=surface(0x332f27,0.97), glint=surface(0xffefc8,0.98);
    const gold=0xffdf99, pale=0xa0e6d2;
    // Four legs recede to different depths. Their planted positions follow the
    // river edge; the foreground foot starts just to the right of the rock arch.
    loft([[492,352,-20,5,3],[501,414,-20,49,48],[514,479,-16,34,28],
      [528,533,-12,27,20],[534,554,-10,25,19],[535,559,-10,1,1]],shadow,3);
    loft([[1007,342,-23,1,1],[990,390,-24,56,43],[973,443,-20,34,26],
      [966,507,-13,26,20],[966,523,-13,23,18],[967,527,-13,1,1]],shadow,3);
    loft([[1053,355,2,1,1],[1062,393,4,58,56],[1071,446,5,42,38],
      [1073,480,8,33,27],[1082,514,10,30,25],[1085,518,10,1,1]],jade,5);
    loft([[431,349,8,1,1],[421,400,14,74,62],[407,460,18,61,48],
      [393,507,20,53,39],[387,548,25,51,37],[385,561,24,45,26],[385,564,24,1,1]],jade,7);
    profile([[287,323,325,1],[323,272,407,54],[416,236,453,98],
      [556,185,444,128],[690,164,448,137],[819,149,444,132],
      [950,174,436,116],[1062,227,424,96],[1127,286,403,63],
      [1163,345,374,18],[1167,358,361,1]],false,jade,8);
    profile([[263,317,319,1],[271,297,359,20],[290,251,400,39],
      [323,174,433,60],[358,124,440,74],[393,83,437,81],
      [422,78,416,77],[446,83,394,70],[461,94,356,58],
      [469,110,260,44],[470.5,144,179,4]],true,jade,9,7);
    profile([[385,93,160,7],[401,80,222,33],[431,81,250,54],
      [457,83,257,58],[479,80,231,50],[503,84,217,44],
      [526,83,208,36],[548,81,194,30],[559,80,184,21],
      [565,95,165,11],[567,115,139,1]],true,jade,10,13);
    const earRim=[[300,288,65],[343,273,79],[398,276,77],[436,302,73],
      [433,342,86],[412,386,94],[387,423,93],[358,440,91],
      [334,420,103],[329,397,107],[305,378,112],[294,344,107]];
    earPatch(earRim,[364,346,143],earTone);
    // Small ivory and eyelids keep the head readable over the rock texture.
    loft([[234,444,92,2,2],[221,449,96,8,7],[211,458,98,7,6],
      [202,469,102,5,4],[190,476,102,2.5,2],[183,477,101,0.3,0.3]],ivory,14);
    ellipsoid(231,386,99,7.5,4.7,2.8,dark,16);
    ellipsoid(229,384.5,102,1.6,1.3,1,glint,17);

    // Calibrated outer ridge and inner arch are readable before the sculpture
    // emerges; tubular strokes still have a side profile from an oblique view.
    stroke([[1165,354,3],[1133,292,8],[1093,250,12],[1012,196,13],[945,175,15],
      [818,150,13],[692,165,12],[567,180,14],[451,227,16],[325,265,21],
      [235,301,24],[172,327,26],[119,357,29],[80,398,27]],2.15,0,0.44,gold,0.97);
    stroke([[80,398,27],[80,426,25],[85,459,23],[82,487,20],[84,518,18],
      [80,549,16],[85,562,15],[120,565,16],[162,561,18],[189,554,19],
      [211,531,20],[217,501,21],[230,481,24],[259,467,25],[286,470,26],
      [314,480,26],[333,503,24],[337,530,22],[334,562,18]],2.4,0.24,0.61,gold,0.98);
    stroke([[335,562,18],[377,563,20],[422,560,23],[438,552,24]],1.6,0.54,0.67,pale,0.82);
    stroke([...earRim,earRim[0]],1.65,0.47,0.81,gold,0.89,true);
    stroke([[309,302,94],[333,294,113],[363,295,123],[391,306,121],
      [397,323,122]],1.2,0.60,0.82,pale,0.82,true);
    stroke([[213,387,101],[224,380,103],[233,379,104],[243,382,101],
      [249,387,98]],1.9,0.52,0.73,gold,0.93,true);
    stroke([[92,480,45],[118,485,63],[149,487,68],[180,482,67]],1.05,0.63,0.78,pale,0.68,true);
    stroke([[93,502,43],[120,506,59],[149,509,65],[171,506,65]],1.0,0.67,0.82,pale,0.62,true);
    stroke([[90,526,40],[116,530,52],[143,532,57]],0.95,0.71,0.84,pale,0.59,true);

    const cap = value => Math.min(1,Math.max(0,value));
    const ease = v => { const t=cap(v); return t*t*(3-2*t); };
    function update(reveal=1, mode="shape") {
      const t = cap(Number.isFinite(reveal) ? reveal : 0);
      group.visible = mode !== "original" && t > 0;
      if (!group.visible) return;
      const shape = mode === "shape";
      const fill = shape ? ease((t-0.39)/0.61) : 0;
      sculpture.visible = fill > 0;
      for (const {material,opacity} of volumes) material.uniforms.alpha.value = opacity*fill;
      for (const s of strokes) {
        const progress = cap((t-s.startFraction)/(s.endFraction-s.startFraction));
        s.geo.setDrawRange(0, Math.floor(s.steps*progress)*s.sides*6);
        s.mat.opacity = s.opacity * (s.detail ? fill : (1-0.24*fill));
      }
    }
    update(0,"shape");
    return {group, update, dispose() {
      geometries.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
    }};
  };
})();
