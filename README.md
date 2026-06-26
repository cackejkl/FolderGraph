# FolderGraph｜文件图谱

> Early test build / 早期测试版：`v0.0.1`

## 简介 / Introduction

FolderGraph 是一个本地运行的可视化素材管理画布工具，面向分镜、视觉参考、项目素材、镜头资产等本地文件夹管理场景。

FolderGraph is a local visual asset management canvas for storyboards, references, project materials, shot assets, and folder-based creative workflows.

它的核心思路不是替代系统文件夹，而是在保留用户原有文件结构的基础上，增加一层可视化组织方式。用户可以把真实文件夹中的图片、视频、文本、项目文件等素材放到画布上，形成“素材节点 + 连接关系 + 画布结构”的资料地图。

The core idea is not to replace the operating system’s file manager, but to add a visual organization layer on top of the user’s existing folder structure. Users can place images, videos, text files, project files, and other assets from real local folders onto a canvas, creating an asset map made of nodes, connections, and visual layouts.

## 项目目标 / Project Goals

FolderGraph 的长期目标是成为一个面向视觉创作者的本地资料组织工具。

The long-term goal of FolderGraph is to become a local asset organization tool for visual creators.

- 保留真实文件夹结构，不强制把素材搬进软件内部；
- Keep the real folder structure and avoid forcing assets into a closed internal database;
- 使用 `.foldergraph` 保存索引、画布、连接关系、缩略图和缓存；
- Use `.foldergraph` to store indexes, canvases, connections, thumbnails, and caches;
- 支持多素材文件夹的统一可视化管理；
- Support unified visual management across multiple asset folders;
- 支持从画布拖出真实文件，方便对接 Photoshop、After Effects、Premiere、文件管理器等生产工具；
- Allow users to drag real source files out of the canvas into tools such as Photoshop, After Effects, Premiere, or the file manager;
- 让分镜、参考图、角色设定、包装设计、项目资料之间的关系更清晰。
- Make relationships between storyboards, references, character designs, packaging designs, and project files easier to understand.

## v0.0.1 当前范围 / Current Scope

本版本是 FolderGraph 的早期测试基线，主要用于验证项目方向和基础架构。

This version is an early test baseline for FolderGraph. It is mainly intended to validate the product direction and basic architecture.

已包含 / Included:

- 本地 FastAPI 后端；
- Local FastAPI backend;
- 浏览器运行入口；
- Browser-based launch entry;
- Electron 桌面 POC 入口；
- Electron desktop proof-of-concept entry;
- 基础画布界面；
- Basic canvas interface;
- `.foldergraph` reference-first 工作区思路；
- `.foldergraph` reference-first workspace concept;
- 基础导入策略文档；
- Basic import policy documentation;
- 品牌图标和基础文档。
- Branding assets and basic documentation.

暂未完成 / Not yet included:

- 正式安装器；
- Production-ready installer;
- 完整多文件夹总画布；
- Full multi-folder global canvas;
- 大规模节点性能优化；
- Large-scale node performance optimization;
- 完整的 Canvas-first 新引擎；
- Complete Canvas-first engine;
- 完整的项目迁移与兼容策略。
- Complete project migration and compatibility strategy.

## 运行方式 / How to Run

### 浏览器版 / Browser Mode

Windows 下双击 / On Windows, double-click:

```bat
01_RUN_BROWSER.bat
```

默认会启动本地服务，并通过浏览器访问 / The local server will start and open in the browser at:

```text
http://127.0.0.1:7012
```

### Electron 桌面 POC / Electron Desktop POC

Windows 下双击 / On Windows, double-click:

```bat
03_RUN_ELECTRON_DESKTOP_POC.cmd
```

桌面版更适合测试本地文件引用、文件拖入拖出等能力。

The desktop proof-of-concept is better suited for testing local file references and drag-in / drag-out workflows.

## 技术栈 / Tech Stack

- Python / FastAPI / Uvicorn
- HTML / CSS / JavaScript
- Electron POC
- Pillow thumbnail processing / Pillow 缩略图处理

## 项目状态 / Project Status

当前为早期测试版，不建议直接用于重要生产项目。请使用测试素材文件夹进行试用，并在测试前自行备份重要文件。

This is an early test build and is not recommended for important production projects. Please test it with sample asset folders and back up important files before testing.

## 版本说明 / Versioning Notes

本仓库主线建议先公开 `v0.0.1`。后续开发版可以通过 Git tag、GitHub Release 或独立分支管理，但不建议把多个版本压缩包直接堆在主分支根目录中。

The recommended public mainline for this repository is `v0.0.1`. Future development builds should be managed through Git tags, GitHub Releases, or separate branches. Avoid placing multiple version ZIP packages directly in the root of the main branch.

## License / 许可证

License has not been selected yet. Unless a license is added later, all rights are reserved by default.

暂未选择开源许可证。在后续添加许可证之前，默认保留全部权利。
