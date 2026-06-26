FolderGraph v0.0.1 Early Test Build / 早期测试版

Please read this file first.
请先阅读这个文件。

This package is an early public test build of FolderGraph. It is intended to validate the reference-first local folder workflow and the basic canvas concept.

这是 FolderGraph 的早期公开测试包，主要用于验证 reference-first 本地文件夹工作流和基础画布概念。

Core principles / 核心原则：

1. FolderGraph is a local visual canvas tool for managing storyboard assets, references, and project files.
   FolderGraph 是一个本地运行的分镜资产、参考资料和项目文件可视化画布管理工具。

2. Real user files should stay in their original folders by default. They should not be copied into `.foldergraph` unless explicitly required by a workflow.
   用户真实文件默认保持在原始文件夹中，不应默认复制进 `.foldergraph`。

3. `.foldergraph` stores workspace data, canvas layouts, indexes, thumbnails, caches, logs, and backups.
   `.foldergraph` 只保存工作区数据、画布布局、索引、缩略图、缓存、日志和备份。

4. Deleting `.foldergraph` should not delete the user’s real assets.
   删除 `.foldergraph` 不应删除用户真实素材。

5. Folder import is for organizing resources. Dragging assets out of the canvas is for connecting with production tools such as Photoshop, After Effects, Premiere, and the file manager.
   导入文件夹是为了管理资源；从画布拖出真实文件是为了对接 Photoshop、After Effects、Premiere、文件管理器等生产软件。

6. This version only establishes the reference-first workspace structure and basic thumbnail foundation. It does not include the final large-scale Canvas-first engine.
   本版只建立 reference-first 工作区结构和基础缩略图能力，不包含最终的大规模 Canvas-first 引擎。

Testing note / 测试建议：

Use a new sample asset folder for testing. Check that real files remain in place, and that `.foldergraph` only contains indexes, thumbnails, caches, and workspace data.

请使用新的普通测试素材文件夹进行测试。重点观察真实文件是否保持原位，以及 `.foldergraph` 中是否只出现索引、缩略图、缓存和工作区数据。
