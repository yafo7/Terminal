# Terminal Seven · Web

| 入口 | 用法 |
| --- | --- |
| [模型库](http://127.0.0.1:5208/library.html#models) | 按场景分组，筛选、收藏、查看 GLB、单独测试动画 |
| [场景库](http://127.0.0.1:5208/library.html#scenes) | 打开固定机位。预览允许换场、调时、试画、名片校样及声音试听 |
| [游戏入口](http://127.0.0.1:5208/) | 选择开始游戏，经教程和来电进入倒计时。输入 `sleep` 回车可暂停、调整设置或回主页 |

三项入口放在素材库顶栏。游戏入口另开页面。带 `?preview=1#06` 的链接直达画室预览。普通刷新和返回主页都保留通关标记及开场来电顺序。

输入 `reset` 并按回车会结束本局，清除通关记录、来电顺序和本轮文件变动，保留声音与显示设置。Web 回到主菜单。结局画面和通关后的猫动画也接受这条指令。地址参数 `?reset=1` 仍可在游戏入口清除进度。

输入文件名时，浅色文字预览下一次 Tab 的补全结果。回车只提交实际输入。文件索引与 Tab 都显示完整后缀，`cat photo1`、`mv lp1 player`、`mv rain_window DVD` 等指令也可省略后缀。Room 的两张相框图片来自场景使用的雪景和花束贴图，作者仍在同名 TXT 中编辑照片说明。

## 日常命令

在 `web/` 使用 Node.js 24。全新工作副本先运行 `npm ci`。默认命令指向 [desk3d](desk3d/README.md)。日常修改测试通过后只发布 Web 验收版。作者明确要求时才制作 Windows 包，`.build/release/` 只保留最新验证通过的一个游戏 ZIP。

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 热更新开发服 127.0.0.1:5207 |
| `npm run library` | 兼容原独立素材库启动方式，端口 5197 |
| `npm run check` | 检查游戏、脚本、测试、旧版 TypeScript |
| `npm run check:assets` | 校验模型、场景、房间与资源，统计空文本和未放入的媒体 |
| `npm run test:flow` | 复测新手教程、主线、存储、入口与通关隔离 |
| `npm run verify` | 类型检查、资源检查和所有测试 |
| `npm run proof` | 读取作者文件，生成离线校样页和 UTF-8 CSV 清单 |
| `npm run stress` | 命令与重置压力测试，默认 1,000 轮 |
| `npm run soak -- story 1920` | 在独立、静音的无界面浏览器内走完教程和游戏流程 |
| `npm run soak -- terminal 1600` | 验证 CRT 补全虚影、输入法、换盘与重置后重新开局 |
| `npm run soak -- signal 1600` | 检查电话与播音转场、取消和减少动态效果，在 `.build/qa/` 保存连续帧对照图 |
| `npm run soak -- album 1440` | 验证档案室首访、日记连续翻阅、画作留边、未作画穿越、合书与归位 |
| `npm run package:win` | 创建 Windows x64 试玩包，重新解压并自检 |
| `npm run build` → `npm run preview` | 完整 Web，输出 `desk3d/dist/` |
| `npm run build:player` → `npm run preview:player` | 纯游玩 Web，输出 `.build/player/`，可交给桌面壳 |
| `npm run acceptance:publish` | 测试后构建完整 Web，检查导出和 HTTP，再原子切换 5208 |
| `npm run acceptance:serve` | 只恢复本机验收服务 |

两个构建都需要通过静态服务或桌面应用协议加载。保留 `build:game` 和 `preview:game` 作为完整 Web 的兼容命令。历史二维版使用 `dev:legacy`、`build:legacy`、`preview:legacy`，输出 `dist/`。详见 [原型说明](README.legacy.md)。

## 正文校样和回归

`npm run soak -- controls 1440` 在独立的无界面浏览器中测试主页、暂停和继续、双向拨号、鼠标与键盘、书墙、媒体播放、播音和重新开局。使用隔离的站点存储，全程静音。真实计时检查用 `npm run soak -- timeout 1280`，中途暂停一次，归零时核对房间文件。

生成后直接打开 [离线校样](.build/proof/TerminalSeven-proof.html) 或 [清单](.build/proof/copy-index.csv)。校样使用与实机相同的 CRT 字体、正文折行和索引布局。试排只存在当前页面内，刷新会丢失编辑。修改原稿后再次运行 `npm run proof` 并刷新页面。使用 `npm run soak -- proof 1280` 复测生成的页面。

对解压的 Windows 版本运行 `node scripts/desktop-soak.mjs <解压后的应用目录> controls` 验证回主页、设置保留与退出。最后一个参数改成 `story` 可测试完整流程，省略参数可测试暂停跨过原截止时间、继续计时，以及到时还原磁盘文件。这些测试使用独立的临时副本。

桌面包、自然计时和磁盘往返检查见 [长测记录](../docs/technical/overnight-check-2026-12-27.md)。验收服务器和桌面包使用各自的文件存储。

## 镜头回归

启动开发服后可打开 [最终画面检查](http://127.0.0.1:5207/motion-check.html) 或 [后期前的线性缓冲检查](http://127.0.0.1:5207/motion-check.html?raw=1)。参数 `width=1920` 可以指定测试宽度。两种检查均会加载真实场景，在固定时间采样，不读写用户进度。线性检查只显示数据。

每轮覆盖 16 个机位、关灯视图、上下左右拖动、斜向极限、1–3 倍变焦、书墙 56 格和 8 条同房间有向路线。Δ 是第一次微移时每个像素 RGB 三通道中最大绝对差的全帧均值，范围 0–255。脚本还会检查回位误差、转场两端的连续性和着色器错误。读回像素会让 GPU 等待，这个页面不用于测帧率，也不能诊断显示器扫描撕裂。

## 修改入口

作者文件放在 [docs/example](../docs/example/)，编译时输出三个房间目录。切勿直接编辑 `.acceptance/`、`.build/` 或 `dist/` 下的产物。当前资源和构建边界见 [工程交接](../docs/technical/web-release.md)。含谜底的流程说明见 [主线实测](../docs/design/main-puzzle-loop-check-2026-12-26.md)。
