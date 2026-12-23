# 评论区做游戏

**[在线试玩](https://dsponline.cn/pinglunqu/)**　·　[参与讨论](https://github.com/snowsnow0926/pinglunqu-zuo-youxi/issues)　·　[非商业使用许可](LICENSE)

我们从一片空地开始。你从山脊走下来，脚下是草地，前面是山谷。**如果只能加一样东西，你想加什么？第一次碰它会发生什么？**

![从出生点望向山谷](web/ridge.webp)

## 第一期 · 原野

这是一张可以走进去的低多边形 3D 地图。没有预设角色、任务、建筑或采集系统。欢迎在视频评论区或 [Issues](https://github.com/snowsnow0926/pinglunqu-zuo-youxi/issues) 留下你的想法。

## 许可

**源码公开，禁止未经授权的商业使用。** 允许非商业学习、运行、修改和分享。分享时须保留来源与许可，修改版请说明改动。商业使用需提前取得相关权利人的书面授权，详见 [非商业使用许可](LICENSE)。Godot 引擎及其第三方组件保留[原许可](GODOT-LICENSE.txt)。

## 浏览器试玩

主站在[腾讯云](https://dsponline.cn/pinglunqu/)，另有[备用试玩站](https://pinglunqu-zuo-youxi.quentin-banks664932.chatgpt.site/)。点击「进入世界」即可自由探索，点「自动漫游」可观看 15 秒实机镜头。手机用左下角的摇杆移动，在画面右半边滑动视角。纸飞机按钮切换飞行，按住升降按钮调整高度。建议使用支持 WebGL 2 和 DecompressionStream 的现代浏览器。

## 电脑操作

| 按键 | 动作 |
| --- | --- |
| W、A、S、D | 移动 |
| 鼠标 | 点击画面后环顾，Esc 释放 |
| Shift、空格 | 加速、跳跃 |
| F | 切换步行和飞行 |
| E 或空格、Q | 飞行时上升、下降 |
| 1 或 R | 回到出生点 |
| 2、3 | 前往谷底、空中俯瞰 |
| C | 播放或停止 15 秒运镜 |
| F11 | 全屏 |

## 构建网页版

使用 Node.js 22 或更新版本，在仓库根目录运行以下命令。无需安装 npm 包。

~~~sh
node tools/build-web.mjs
node tools/check-web.mjs
python -m http.server 8136 --bind 127.0.0.1 --directory dist
~~~

在浏览器打开 [本地试玩页](http://127.0.0.1:8136/)。部署时将构建后的 dist 目录作为静态网站根目录，或将其内容放到子路径下。请保留 license.txt 和全部资源文件。所有 .bin 文件由浏览器自行解压，服务器按普通二进制文件提供即可。

[网页版](web) 使用原生 WebGL 2 渲染。构建脚本复用 Godot 的地形顶点、三角形对角线、云层和着色器代码。键鼠、触控和镜头逻辑在浏览器本地运行。首次加载使用同一片地形的精简网格，地形和云层合计约 164 KB。之后在后台载入完整网格和云图。支持省流量模式的浏览器在开启该模式时只请求精简版。

## 打开 Godot 工程

用 Godot 4.7.1 标准版导入 [project.godot](project.godot)，按 F5 运行。打开现有地形无需 Python。Windows 版使用 D3D12。当前是有限范围的原型，探索半径为 1,400 米。

- [FirstLand.tscn](FirstLand.tscn) 为主场景。[terrain.gd](scripts/terrain.gd) 从同一组三角形读取渲染网格和行走高度。
- [explore.gd](scripts/explore.gd) 定义出生点、谷底、移动和电影镜头。后续各期可以沿原路线拍摄，方便对比。
- [materials](materials) 包含地表、雾、天空和云影着色器。固定日照方向的地形阴影已预计算。
- [world](world) 中的地形和云图可以重新生成。若要改动它们，使用 Python 3.12 和 NumPy 2.3.5，在工程根目录执行以下命令。前两行会覆盖已有地形和云图。

~~~sh
python tools/bake_land.py
python tools/bake_sky.py
godot --headless --path . --script res://tools/checks.gd
~~~

导出 Windows 版需安装与 Godot 版本对应的导出模板。

~~~sh
godot --headless --path . --export-release Windows ../Pinglunqu-Zuo-Youxi.exe
~~~

## 录制镜头

先创建帧目录，再运行下方命令，将示例中的目录换成自己的路径。最后一个参数用 covers 导出两张 PNG，用 stills 加拍整秒检查帧，用 movie 输出 900 张 JPEG。

~~~sh
godot --path . --script res://tools/capture.gd --resolution 256x144 --disable-vsync --fixed-fps 60 -- /path/to/frames 3840 60 movie
~~~
