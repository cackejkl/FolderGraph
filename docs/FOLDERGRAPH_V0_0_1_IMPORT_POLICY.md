# FolderGraph v0.0.1 Import Policy / 导入策略

## 目标 / Goal

本版本将 FolderGraph 的核心逻辑收束为 reference-first 文件夹接管方式。

This version defines FolderGraph as a reference-first local folder management workflow.

FolderGraph 不应该把用户真实素材默认搬进软件内部，而应该尽量保留真实文件的位置，只在 `.foldergraph` 中保存索引、缩略图、画布布局、连接关系和缓存。

FolderGraph should not move real user assets into the application by default. Instead, it should keep source files in place and store only indexes, thumbnails, canvas layouts, connections, and caches inside `.foldergraph`.

## 文件结构 / Folder Structure

正常文件夹示例 / Example folder structure:

```text
User Asset Folder / 用户素材文件夹/
  Character References / 角色参考/
  Scene References / 场景参考/
  Video References / 视频参考/
  .foldergraph/
    workspace.json
    canvases/
    index/
    thumbs/
    cache/
    backups/
    logs/
```

`.foldergraph` 不能成为真实素材仓库。

`.foldergraph` must not become the real asset storage folder.

## 拖入逻辑 / Drag-in Logic

- 拖到画布空白处：目标为当前画布对应真实文件夹；主画布即工作区根目录。
- Drop onto empty canvas space: the target is the real folder represented by the current canvas. For the main canvas, this is the workspace root folder.
- 拖到文件夹节点：目标为该文件夹节点对应的真实文件夹。
- Drop onto a folder node: the target is the real folder represented by that node.
- 拖到文件夹结构组：目标为结构组所属真实文件夹。
- Drop onto a folder group: the target is the real folder represented by that group.
- 拖到普通素材节点：提示替换或新建。
- Drop onto a normal asset node: prompt the user to replace the node or create a new one.
- 批量拖入：只询问一次。
- Batch drag-in: ask only once.
- 每次询问都必须显示准确目标路径。
- Every prompt must show the exact target path.

## 导入方式 / Import Modes

- 引用源文件：不复制真实文件，只建立索引和画布节点。
- Reference source files: do not copy real files; only create indexes and canvas nodes.
- 复制进入目标文件夹：复制到用户可见真实文件夹，不进入 `.foldergraph`。
- Copy into target folder: copy files into the user-visible real folder, not into `.foldergraph`.

## 拖出逻辑 / Drag-out Logic

拖出节点时应拖出真实源文件，不是缩略图，不是缓存文件。

When dragging a node out of the canvas, the application should provide the real source file, not a thumbnail or cache file.

## 后续方向 / Future Direction

- v0.0.2：连接线层 transform cache。
- v0.0.2: Connection layer transform cache.
- v0.0.3：连接线视觉策略。
- v0.0.3: Connection visual strategy.
- v0.0.4：多级缩略图运行时 LOD。
- v0.0.4: Runtime LOD for multi-level thumbnails.
- v1.0.0：500–1000 节点可用，准备正式开源发布。
- v1.0.0: Usable with 500–1000 nodes and ready for a formal open-source release.
