# 象鼻山 AR 交接

基于 main 的 0df5579。保留原有多图识别、增强比对、导览及九马画山资源。原始程序化模型仍在 animation/model.js。

## 本地验收

在仓库根目录运行 `python -m http.server 8080 --bind 127.0.0.1 --directory demo`，访问 [标准侧面](http://127.0.0.1:8080/guide.html?spot=xiangbishan&reference=side)。手机相机按 [双屏测试说明](demo/测试说明.md) 配置 HTTPS。

1. 切换原景、描边、显形，确认金线沿山脊和洞口绘制，随后模型淡入。切换三种模型，检查象鼻与前腿之间的洞口。
2. 切换近景、对岸、夜景，检查缩放和方向。对岸为人工标定。用推近、斜视、遮挡样片检查重新对齐。
3. 手机开启相机对准电脑原图。缓慢平移、推近，再遮挡并移开，检查模型是否恢复。视频回放和手机走不同跟踪路径，需分别验证。
4. 共享入口改动涉及 demo/guide.html、shared 和 tracking，合并前同时回归九马画山的相机、照片比对和明信片。

## 数据和代码

- spots/xiangbishan/cameras.js 与 animation/photo-poses.js 保存预先计算的机位及模型绑定。页面复用参考图变换，未集成任意新视角的实时三维重建。
- animation/rock-bank.js、outline-guides.js 和 rock-overlay.js 提供参考轮廓、图像边缘修正和位置、画面内旋转及缩放平滑。
- animation/elephant-trial.js 加载混元、写实和卡通模型。模型与照片来源见景点 sources.txt、animation/cartoon-credits.txt 和 test-photos/sources.txt。混元模型由项目成员提供的 FBX 转换。
- tracking/live.js 在识别帧之间跟踪光流并补偿处理延迟。丢失目标后仍由识别结果重新锁定。

此分支包含网页运行资源和预计算结果。离线建图工具、原始采集集及独立实验不在分支内。
