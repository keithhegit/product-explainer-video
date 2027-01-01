# 渲染与验收

## 依赖

- Node.js 22 及以上。
- Google Chrome（`capture.mjs` 用 Playwright 的 `channel:'chrome'` 启动本机安装的 Chrome）。
- PATH 上的 `ffmpeg` 与 `ffprobe`。
- 脚本依赖自包含在技能里，版本钉死：

  ```powershell
  cd <技能>/scripts
  npm ci
  ```

  `playwright-core` 1.56.1、`three` 0.180.0。`capture.mjs` 从自身目录解析依赖，影片工程不需要自己的 `node_modules`。

## 影片工程

每段片一个目录，里面放：

- `film.js`：自执行表达式，注册 `window.draw(f)`，可异步。
- 源素材：本目录文件用 `/local/文件名` 读取；别的目录在 `paths.json` 的 `roots` 里加一条。
- `paths.json`（可选）：`roots`、`inputs`、`data`、`theme`。

`film.js` 可用的全局量由 `capture.mjs` 注入：

| 全局量 | 内容 |
| --- | --- |
| `canvas`、`ctx` | 1920×1080 逻辑画布，按输出宽度等比缩放 |
| `kit` | `bg`、`panel`、`ribbon`、`alpha`、`text`、`path`、`dot`、`glow`、`edge`、`syntax`、`C` |
| `P7` | `S`、`win`、`mix`、`sat`、`buffer`、`W`、`H`、字体与颜色 |
| `width`、`height`、`mode` | 输出尺寸与当前模式 |
| `config` | `paths.json` 的 `data` |
| `files` | `paths.json` 的 `inputs[mode]` 对应的文件 |

Three.js 可直接动态导入（`import('three')`、`import('three/addons/loaders/GLTFLoader.js')`）。浏览器禁用外网，资源只从 `roots` 白名单目录读取。

## 命令

在影片工程目录运行，把 `<技能>` 换成技能目录：

```powershell
node <技能>/scripts/capture.mjs film.js '0,58,120,448,900,1079' proof all 960   # 预览几帧
node <技能>/scripts/capture.mjs film.js '0:1080' frames all 1920                 # 全片
node <技能>/scripts/encode.mjs 'frames/%04d.jpg' 'Delivery/film.mp4' 1080
node <技能>/scripts/validate.mjs 'Delivery/film.mp4' 'Delivery/film.jpg' validation
```

- 帧区间含起点不含终点，逗号可拼段，`0:1080:2` 可跳帧。帧数变了就把 1080 换成真实帧数。
- 先渲低清预览看节奏和版式，再渲全片。
- 只重做有问题的区间，其余帧复用，重新编码后完整复查。
- 封面用最能一眼说明过程的原尺寸帧，另存为与视频同名。

## 字体检查

`panel()` 按 `measureText` 自动缩小字号来适配宽度，字体一旦回退到别的字形，版式会悄悄改变而不报错。所以 `capture.mjs` 在执行 `film.js` 之前做字体检查，结果写进影片工程目录的 `fontcheck.json`：

- 记录 `document.fonts.check()` 的结果和几个探针字符串的测量宽度。
- 声明字体未生效（宽度与通用字体族完全一致）时失败。
- 主题里给了 `fontCheck.expect` 基线宽度时，按 `tolerance` 严格比较，不符即失败。
- 确实要在别的字体环境下出片时，在 `theme.fontCheck.strict` 里设 `false`，并自行核对版式。

## 编码与色彩

截帧得到的是全范围（full range）BT.601 JPEG。`encode.mjs` 显式做 BT.601 全范围到 BT.709 有限范围的矩阵与范围转换，输出 `yuv420p`，并写入 `bt709` 色彩标记与 `tv` 范围标记。只做范围压缩而不转矩阵、或转了矩阵不打标记，播放器会按 BT.709 解码而偏色。

## 哈希

成片哈希随编码器变化。旧成片若由别的编码器（例如 Remotion 的 `stitchFramesToVideo`）产出，换成本技能的 ffmpeg 编码后重渲，哈希必然与旧 `validation.json` 里的 `sha256` 不同；这是编码器差异，不是画面差异。新文件不要当成旧成片的复现，要比较画面就逐帧对比。

## 验收清单

- 通读 `validation.json`，逐张看 `validation-*.jpg` 逐秒总览。
- `loop` 段给出循环结论：接缝差异不大于片内最大相邻帧差异即判为 `seamless`。
- 从成片抽查头尾、最密文字、接缝和高速动作。
- 核查无反字、裁切、乱码、穿模、静止卡顿和意外黑场。
- 对照源文件核对画面上的字段、文件名、数值。
- 两个项目的源帧尺寸或色彩不同，先统一渲染到同规格帧序列再编码。
- 避免同时读取多段大文件造成管道堵塞。
