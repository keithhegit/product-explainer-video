---
name: product-explainer-video
description: Use when a short silent explainer video should show how a product or feature produces its result, with step-by-step code, parameters or field names on one side and the product's own footage, frames or renders on the other. Not for promo or brand films with voiceover or music, and not for directed scene films.
---

# Product explainer video

左讲原理、右看效果的无声讲解短片。左侧逐行给出真实的代码、参数或字段名，右侧是产品自己的画面、抽帧或渲染，当前行引一条光带指向右侧正在变化的位置。画面上的字段、文件名、数值都取自真实工程。

第一版只覆盖已验证的版式：1920×1080、30 fps、约 36 秒、无音轨、尾帧接回开场可循环。不做配音配乐的宣传片。

## 流程

1. **填取材单。** 复制 `assets/explainer-brief.md` 到影片工程，逐项写清步骤、每步的真实字段与取值、右侧画面、素材来源与许可、补绘与估算。写不出来源的字段不放进画面。取材规则见 [references/sourcing-and-truth.md](references/sourcing-and-truth.md)。
2. **写 `film.js`。** 自执行表达式，注册 `window.draw(f)`。一切都是帧号的纯函数，不用墙钟和随机；每帧等图片、视频、模型就绪；缓存有上限。版式与时序见 [references/layout-and-timing.md](references/layout-and-timing.md)，最小示例见 [assets/scene-example.js](assets/scene-example.js)，用 `assets/example/` 两张预览帧看效果。
3. **预览几帧。** 用 960 宽渲开场、每步中段、接缝和末帧，看节奏和版式，在最小展示尺寸下检查文字可读性。
4. **渲全片并编码。** 依赖、命令、色彩与字体检查见 [references/render-and-verify.md](references/render-and-verify.md)。只重做有问题的区间，其余帧复用。
5. **验收。** 通读 `validation.json` 的 `loop` 段得出循环结论，逐张看逐秒总览，抽查最密文字、接缝和高速动作，对照源文件核对数值。写交付说明，逐秒列出实拍与补绘。

## 契约

`capture.mjs` 注入的全局量：`canvas`、`ctx`、`kit`、`P7`、`width`、`height`、`mode`、`config`、`files`。`kit` 提供 `bg`、`panel`、`ribbon`、`alpha`、`text`、`path`、`dot`、`glow`、`edge`、`syntax`、`C`；`P7` 提供 `S`、`win`、`mix`、`sat`、`buffer`、`W`、`H` 与当前主题的字体和颜色。逻辑画布固定 1920×1080。

`paths.json`（可选）约定：`roots` 是 URL 首段到本机目录的映射，`inputs` 是模式名到文件名数组（经 `window.files` 读取），`data` 对应 `window.config`，`theme` 覆盖默认主题。浏览器禁用外网，资源只从 `roots` 白名单目录读取。

## 边界

- `video-shotcraft`：把网页或前端项目做成带配乐的宣传片。本技能不做宣传片。
- `text-motion-skill`：口播或一句文稿的动效短片。本技能没有口播和配乐。
- `hyperframes`：HTML 合成出片。本技能用 canvas 逐帧绘制加无头截帧，是另一条流水线。
- `mesh-world-remotion`、`procedural-environment-film`：三维场景导演片。本技能可以拿它们的成片或抽帧作右侧画面，但不负责导演场景。

## 容易出错的地方

- 面板按测量宽度自动缩字号，字体回退会悄悄改版式。`capture.mjs` 的字体检查失败时先换字体或改主题，不要直接放宽。
- 帧是全范围 JPEG，编码必须转 BT.709 矩阵并打标记，否则偏色。
- 成片哈希随编码器变化，不要把新编码器下的文件当成旧成片的复现。
