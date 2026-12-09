/* Maps original image (u,v) to the second image's (u,v), origin top-left.
   Both source frames are 1280 by 720. Manually paired and patch-refined
   landmarks are recorded in pixels as (old x,y) -> (new x,y).
   Fit: (82,553)->(135,617); (259,466)->(297,518); (458,560)->(511,620);
   (684,131)->(792,126); (293,441)->(328,489); (531,492)->(594,540);
   (78,401)->(128,452); (336,556)->(380,617); (453,362)->(501,394);
   (830,344)->(957,355); (85,562)->(135,629); (189,554)->(233,621);
   (217,501)->(262,559); (945,175)->(1100,158).
   Independent checks: (216,521)->(256,579); (381,534)->(421,592);
   (192,459)->(228,512); (399,492)->(441,543); (628,333)->(703,352).
   Their residuals are 3.4, 8.4, 10.3, 9.5 and 9.6 pixels, respectively. */
window.secondReference = {
  image: 'spots/xiangbishan/references/landscape-second.jpg',
  video: 'spots/xiangbishan/samples/scene-second.mp4',
  transform: [
    0.911788977, -0.028459937, 0.058908721,
   -0.189554263,  0.999620394, 0.072406715,
   -0.205934464, -0.022935831, 1
  ]
};

// Canonical 2024 model view to the cropped 2003 photograph (unit coordinates).
window.extraReferences=[{
  name:'2003 年实拍机位',
  image:'spots/xiangbishan/references/landscape-2003.jpg',
  transform:[1.015917433,-.105689648,.141181016,-.049674006,1.068289890,-.059973633,-.187962244,-.128530272,1]
}];

window.extraReferences.push({
  name:'侧面近景',image:'spots/xiangbishan/references/side.jpg',
  transform:[1.099978,-.089971,.043188,-.371125,1.099645,-.001286,-.65,.1,1]
},{
  name:'对岸全景',image:'spots/xiangbishan/references/opposite.jpg',
  transform:[-.844092,-.193006,.939851,-.046621,.506263,.170258,-.173756,-.236188,1]
},{
  name:'水月洞夜景',image:'spots/xiangbishan/references/night.jpg',
  transform:[.760154,-.034665,.215255,-.020016,.814298,-.038937,0,0,1]
},{
  name:'水月洞近景',image:'spots/xiangbishan/references/arch.jpg',
  transform:[1.567054,.048817,.10395,-.107392,1.983959,-.715405,0,0,1]
});

// Additional calibrated views
window.extraReferences.push(
  {name:'江面远景',image:'spots/xiangbishan/references/distant.jpg',
   transform:[0.5845118, 0.0489043, 0.2185372, 0.0263154, 0.5142729, 0.16635, 0, 0, 1]},
  {name:'夜间侧景',image:'spots/xiangbishan/references/evening.jpg',
   transform:[0.6775565, -0.0003144, 0.3394232, 0.0184154, 0.8953156, -0.1510256, 0, 0, 1]},
  {name:'丰水期洞口',image:'spots/xiangbishan/references/high-water.jpg',
   transform:[1.656421, -0.0029887, 0.0495945, -0.0310951, 1.4883815, -0.3790593, 0, 0, 1]},
  {name:'晴日斜视',image:'spots/xiangbishan/references/sunny.jpg',
   transform:[1.0964403, -0.0091473, 0.2759332, -0.0850043, 1.413191, -0.3557516, 0, 0, 1]},
  {name:'沿岸机位 1',image:'spots/xiangbishan/references/bank-1.jpg',
   transform:[1.4032399, -0.1634617, 0.097772, -0.067235, 1.0531656, -0.0481066, 0, 0, 1]},
  {name:'沿岸机位 6',image:'spots/xiangbishan/references/bank-6.jpg',
   transform:[1.4935578, -0.1156939, 0.0332508, -0.1056294, 1.1609247, -0.0808834, 0, 0, 1]}
);
