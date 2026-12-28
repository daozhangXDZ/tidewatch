# 构建、媒体与交付

[开发手册](README.md) · [测试与排错](testing.md) · [Blender 资产](assets.md)

## 先看写入范围

| 命令 | 输入与输出 | 何时运行 |
| --- | --- | --- |
| `npm run dev` | 源文件和 `public/`，本地热更新服务 | 开发时保持运行 |
| `npm run assets` | Python → `blender/Tidewatch.blend`、`public/art/coast.glb` | 需要重建场景时。会覆盖两份已跟踪资产 |
| `npm run build` | 网页源文件与资源 → `dist/`、根目录 `潮汐巡航.html` | 运行时或资源改动后，测试离线版之前 |
| `npm test` | 开发页面、根目录 HTML → 终端断言 | 每次交付代码前。命令自身不生成离线包 |
| `npm run preview` | `dist/` → 本地静态预览服务 | 构建后复核打包版本 |
| `npm run storyboard` | 实时场景 → 六张 JPG、`storyboard/takes.js`、`storyboard/分镜.jpg` | 刷新分镜或配色时 |
| `node tools/seasons.mjs` | 游戏首屏与四种船型 → `storyboard/` 的游戏界面、极光巡航、四季航线 JPG | 检查船型及四季色调后刷新 |
| `npm run reel` | 实时场景与离线音频 → `storyboard/潮汐巡航.mp4` | 明确需要更新演示视频时 |

`node_modules/`、`dist/`、`.test-output/` 等由 [.gitignore](../.gitignore) 排除。离线 HTML、BLEND、GLB 和演示素材已纳入版本管理。即使源文件相同，BLEND、截图、鱼获和视频也可能变化。纯文档修改保留已有二进制产物。想验证生成流程时优先使用[临时副本](README.md)。

## 两种游戏交付物

```sh
npm run build
npm test
npm run preview
```

1. **静态网站**。Vite 使用相对基址 `./`。打开预览命令打印的 URL，检查 `index.html`、`assets/`、`art/` 下资源能加载。部署时一起复制 `dist/` 的完整内容，保留相对路径。通过 HTTP 服务打开模块入口。
2. **离线单文件**。将根目录 [潮汐巡航.html](../潮汐巡航.html) 单独复制到空目录。断网打开，检查可驾驶，按 3 能看到雷暴，按 F 能抛竿。分发时只需这一个文件。根目录 [index.html](../index.html) 是开发入口。

[standalone.mjs](../tools/standalone.mjs) 从构建出的 HTML 中匹配一份样式表和一个模块入口，内联其文本，并把 GLB、PNG 写入以 `file-` 开头的 data URL 容器。[scene.js](../src/scene.js) 的 `getArt()` 先读对应容器，否则使用相对网络路径。若改 Vite 版本、标签属性、拆包策略或引入字体、Worker、动态 import，检查离线文件是否还有外部依赖。先验证离线支持再拆分 JS，构建日志的 chunk 大小警告本身不代表构建失败。

## 更新画面资料

### 分镜与取色

[frames.mjs](../tools/frames.mjs) 中每个镜头包含 ID、标题、文字和场景初值。脚本在 1600 × 900 的开发页面隐藏 HUD，推进至目标画面。垂钓镜头实际触发咬钩与收竿，雷暴等待闪光，巨浪另设波前位置。检查日志里垂钓有收获、闪光值大于零，逐帧打开 [分镜页](../storyboard/index.html) 的原图核对构图。

[palette.mjs](../tools/palette.mjs) 将截图缩小到 128 × 72，在 OKLab 空间取五组颜色，按亮度排列。色值和说明写入 [takes.js](../storyboard/takes.js)，总图由分镜页截图生成。改镜头文字时编辑 `frames.mjs`，改分镜排版时编辑 `storyboard/index.html`。

**README 的游戏界面截图需单独更新**。`npm run storyboard` 会隐藏界面，不会生成 `storyboard/游戏界面.jpg`。以下示例在忽略目录生成一张带 HUD 的预览，确认画面后再按需替换。

```sh
node --input-type=module <<'NODE'
import { mkdirSync } from 'node:fs'
import { browserTest } from './tools/browser.mjs'
mkdirSync('.test-output', { recursive: true })
await browserTest(async (url, newPage) => {
  const page = await newPage()
  await page.goto(url)
  await page.waitForFunction(() => Boolean(window.tide))
  await page.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 48; i++) window.tide.frame(0.025, false)
    window.tide.frame(0)
  })
  await page.locator('#hud').waitFor({ state: 'visible' })
  await page.screenshot({ path: '.test-output/hud.jpg', quality: 95, type: 'jpeg' })
})
NODE
```

### 短片与音轨

[reel.mjs](../tools/reel.mjs) 独立定义六段机位与时长。修改分镜预设不会同步修改视频。重录前检查 FFmpeg 和临时磁盘空间。程序写入临时 JPEG 和音频采样，完成或失败后清理临时目录。目标 MP4 会被覆盖。

当前设定为 1440 × 810、30 fps、25.5 秒，共 765 帧。脚本在初始化前注入 `window.captureAudio`，使用单声道 48 kHz OfflineAudioContext 逐帧调度音效。画面时间可以随镜头重置，整片音频时钟保持递增。使用以下命令核验成片，另试听雷声与水声，并检查切镜、黑帧、过浪和结尾。

```sh
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate,duration -of compact 'storyboard/潮汐巡航.mp4'
```

预期有 H.264 视频和 AAC 音频两条流。当前成片约 56 MiB，推送时可能收到大文件提醒。只在演示需要更新时提交新视频，避免无关改动增加仓库历史体积。

## Git 与远端

1. 查看 `git status -sb`、`git diff --stat` 与 `git diff --check`。对照任务区分手写变更、必要产物和临时输出。文档链接使用相对路径，检查大小写、中文文件名和图片预览。
2. 需要提交时逐路径暂存，检查 `git diff --cached --stat` 和 `git diff --cached --check`。构建生成的 HTML 含压缩脚本和内嵌数据，若报告上游生成的空白差异，应定位来源，避免手改打包文件。
3. 用户要求推送时，先核对远程仓库和分支。向已确认的目标分支正常推送。若远端有新增提交，先查看分歧并保留双方工作。
4. 推送后核对远端分支的提交 ID 和本地 HEAD，最后说明仓库链接、提交、验证范围和未验证项。只上传仓库时无需更改可见性或启用网页托管。

以下核对命令适用于本地与 `origin` 的目标分支同名的情形。若分支名不同，使用实际推送目标查询。

```sh
git branch --show-current
git rev-parse HEAD
git ls-remote origin "refs/heads/$(git branch --show-current)"
git status -sb
```
