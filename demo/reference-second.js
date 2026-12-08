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
  image: 'assets/landscape-second.jpg',
  video: 'assets/scene-second.mp4',
  transform: [
    0.911788977, -0.028459937, 0.058908721,
   -0.189554263,  0.999620394, 0.072406715,
   -0.205934464, -0.022935831, 1
  ]
};
