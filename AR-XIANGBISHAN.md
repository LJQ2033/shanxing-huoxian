# 象鼻山 AR 交接

本地整合了 feature/xiangbishan-ar 的 34c43e2 和原有导览。2D 绘卷、经典造型和空间模型共享识别结果，各自负责绘制。

## 本地验收

在仓库根目录运行 `python -m http.server 8080 --bind 127.0.0.1 --directory demo`，访问 [标准侧面](http://127.0.0.1:8080/guide.html?spot=xiangbishan&reference=side)。手机相机按 [双屏测试说明](demo/测试说明.md) 配置 HTTPS。

1. 切换原景、描边、2D 绘卷、3D 显形，确认金线沿山脊和洞口绘制，随后模型淡入。在「调整模型」中切换三种模型，检查象鼻与前腿之间的洞口。
2. 切换近景、对岸、夜景，检查缩放和方向。对岸为人工标定。用推近、斜视、遮挡样片检查重新对齐。
3. 手机开启相机对准电脑原图。缓慢平移、推近，再遮挡并移开，检查模型是否恢复。视频回放和手机走不同跟踪路径，需分别验证。
4. 共享入口改动涉及 demo/guide.html、shared 和 tracking，改动后同时回归九马画山的相机、照片比对和明信片。

## 数据和代码

- spots/xiangbishan/cameras.js 与 animation/photo-poses.js 保存预先计算的机位及模型绑定。页面复用参考图变换，未集成任意新视角的实时三维重建。
- animation/rock-bank.js、outline-guides.js 和 rock-overlay.js 提供参考轮廓、图像边缘修正和位置、画面内旋转及缩放平滑。
- animation/elephant-trial.js 加载混元、写实和卡通模型。模型与照片来源见景点 sources.txt、animation/cartoon-credits.txt 和 test-photos/sources.txt。混元模型由项目成员提供的 FBX 转换。
- tracking/live.js 在识别帧之间跟踪光流并补偿处理延迟。丢失目标后仍由识别结果重新锁定。

此分支包含网页运行资源和预计算结果。离线建图工具、原始采集集及独立实验不在分支内。

## 接入其他景点

每个景点的 `animation/illustration.js` 实现 `createIllustration`，返回接收动画秒数的绘制函数。绘图坐标为 1280 × 720。可选的 `pose` 方法把该机位的局部地标映射到画面。象鼻山使用洞口与山脊来修正绘卷，左右岸会镜像。

需要独立空间模型时，在景点 `content.js` 里定义 `content.spatial`。示例见 [象鼻山配置](demo/spots/xiangbishan/content.js)。

- `scripts` 列出景点目录下的相对脚本路径，`lookup(key)` 按参考图文件名取机位标定。
- `bind(THREE, anchor, classic)` 返回 `model` 和 `overlay`。模型挂在共享锚点下，`activate()` 按需加载，`mesh` 返回当前网格，`update(mode, trace)` 根据模式控制可见性和淡入。可选的 `showControls`、`share` 和 `credit` 分别负责调节面板、扫码参数和署名。
- `overlay.update(ctx, ref, matrix, live, now, seconds, mode, mesh)` 在取景画面叠加校正后的轮廓，返回可靠性 `reliable`、进度 `reveal` 和定位函数 `place(anchor, camera)`。没有可靠标定时隐藏空间模型。
- 目前使用 Three.js 的几何 JSON 与纹理。更换几何或原点时要复核各机位的对齐，不能仅将 GLB 放进目录就自动切换模型。
