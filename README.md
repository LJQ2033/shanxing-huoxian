# 山形活现

面向桂林象形山水的手机 WebAR 导览。首页提供定位和景点选择，现有象鼻山与九马画山两个体验。进入景点后可用相机对齐山体、查看描边、2D 绘卷和三维形象，听讲解，拍摄明信片。

## 本地体验

按 [双屏测试说明](demo/测试说明.md) 启动服务。浏览器打开首页，在电脑样片页选择景点，手机进入同一景点开启相机。

## 导览模式

首页的[风景导览](http://127.0.0.1:8173/scenery.html)提供桂林缩景总览和[象鼻山三维验证版](http://127.0.0.1:8173/scenery.html?spot=xiangbishan)。支持环绕与飞行，可在帧率面板选择画质。场景由程序生成，依据景点照片进行艺术化建模。九马画山暂时只在总览上标记，原有 AR 体验可继续使用。详见[手机测试步骤](demo/测试说明.md#风景导览)。

两个景点都支持原景、描边和 2D 绘卷。象鼻山的「3D 显形」可在画面左上切换混元象、写实象和卡通象，「经典显形」保留早期造型。九马画山的「3D 浮雕」沿用原有立体马群。横屏和普通取景共用当前模式。

- [象鼻山绘卷](http://127.0.0.1:8173/guide.html?spot=xiangbishan&mode=shape) · [侧看水月洞的 3D 大象](http://127.0.0.1:8173/guide.html?spot=xiangbishan&mode=spatial&reference=side)
- [九马画山绘卷](http://127.0.0.1:8173/guide.html?spot=jiumahuashan&mode=shape) · [马群浮雕](http://127.0.0.1:8173/guide.html?spot=jiumahuashan&mode=spatial)

拍照后可直接保存原版，或从相册导入合影。可选的 AI 编辑使用本地 Python 服务转发，配置见[测试说明](demo/测试说明.md#ai-明信片)。请勿把密钥放入网页目录。

## 网页目录

- `demo/index.html` 是景点首页，`guide.html` 是共享的导览页，`screen.html` 用于电脑投屏。
- `demo/catalog.js` 登记景点和测试坐标。`resolveSpot({latitude, longitude, accuracy})` 接受 WGS84 经纬度和以米计的精度，返回一个景点或 null。可在这里接入景区查询服务。
- `demo/scenery.html` 为三维地图页面。`demo/scenery/` 目录包含相机、渲染、地形、总览与操作界面。`demo/spots/xiangbishan/scenery/` 保存象鼻山场景代码和横竖屏预览，独立于相机识别、AR 模型和明信片。
- `demo/shared/` 管理页面、相机、明信片和通用视觉样式。`demo/tracking/` 管理轻量跟踪、增强匹配和照片标注。`vendor/` 包含第三方库与许可。
- 两个景点分别放在 [象鼻山](demo/spots/xiangbishan) 和 [九马画山](demo/spots/jiumahuashan)。新增景点时复制一份完整的景点目录，修改配置和资源，并在 catalog.js 登记。

## 设计与标定交接

| 每个景点内的文件 | 用途 |
| --- | --- |
| `references/` | 识别用的实拍照片。标准图为 landscape.jpg，尺寸 1280 × 720。重绘时以它作底图，导出的艺术图放入 animation。 |
| `animation/illustration.js` | 2D 绘卷的矢量图形、配色和动作。共享的绘制与渐显逻辑在 `demo/shared/painting.js`。 |
| `animation/model.js` | 原有程序化形象。象鼻山保留为经典显形，九马画山保留为 3D 浮雕。 |
| `content.spatial` | 可选的 3D 模块入口。模型、材质、相机标定和轮廓的对应关系见[空间模型交接](AR-XIANGBISHAN.md)。 |
| `content.js` | 讲解字幕、山体取样范围、三点校准、照片金线和样片说明。坐标按图像宽高归一化，左上角为原点。 |
| `samples/`、`audio/` | 电脑投屏用的无声视频和语音讲解。 |
| `recognition/views.js` | 各机位对应的参考图与从标准图映射到该图的矩阵。 |
| `recognition/kaze-bank.bin` | 离线生成的增强匹配数据。换图、重标机位或修改取样范围后要重新生成。 |
| `sources.txt` | 摄影署名、原作链接和许可。 |

设计人员只修改动画时，可以沿用原有参考图和机位标定。更换标准图时，需要同时检查轮廓、三点位置、机位矩阵和模型贴合。

## 项目资料

- [山形活现工作计划（PDF）](output/pdf/山形活现工作计划.pdf)
- [项目建议书](山形活现.docx)
- [前期需求拆解](山形活现项目拆解.docx)
