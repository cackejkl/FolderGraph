# GitHub 版本管理建议 / GitHub Versioning Guide

## 推荐方式 / Recommended Workflow

不要把多个版本文件夹直接堆在主分支中，例如：

Do not place multiple version folders directly in the main branch, for example:

```text
FolderGraph_v0_0_1/
FolderGraph_v0_0_1_fix1/
FolderGraph_v0_0_2/
FolderGraph_v0_2_0_dev1/
```

更推荐使用 / Recommended approach:

1. `main`：只放当前公开版本源码；
   `main`: keep only the current public source version;
2. `git tag`：给每个稳定节点打版本标签；
   `git tag`: mark each stable version point;
3. `GitHub Releases`：给用户下载对应版本压缩包；
   `GitHub Releases`: provide downloadable packages for users;
4. `dev/*` 或 `prototype/*` 分支：保存不适合公开主线的实验版本。
   `dev/*` or `prototype/*` branches: keep experimental versions away from the public mainline.

## 建议的版本安排 / Suggested Version Plan

- `main`：公开 `v0.0.1` 早期测试版；
- `main`: public `v0.0.1` early test build;
- `tag v0.0.1`：对应第一版公开测试源码；
- `tag v0.0.1`: first public test source snapshot;
- `tag v0.0.1-fix1`：如果确定要公开修复版，再从对应代码打 tag；
- `tag v0.0.1-fix1`: use this only if you decide to publish the fix build;
- `branch prototype/v0.0.2-dom-performance`：保存连接线性能优化实验；
- `branch prototype/v0.0.2-dom-performance`: keep connection performance experiments;
- `branch dev/canvas-engine-skeleton`：保存 Canvas 引擎骨架，但建议先设为私有或暂不公开。
- `branch dev/canvas-engine-skeleton`: keep the Canvas engine skeleton, preferably private or unpublished at this stage.

## 常用命令 / Common Commands

首次上传 / First upload:

```bash
git init
git add .
git commit -m "Initial public early test build v0.0.1"
git branch -M main
git remote add origin https://github.com/<your-username>/FolderGraph.git
git push -u origin main
```

打版本标签 / Create a version tag:

```bash
git tag -a v0.0.1 -m "FolderGraph v0.0.1 early test build"
git push origin v0.0.1
```

创建实验分支 / Create an experimental branch:

```bash
git checkout -b dev/canvas-engine-skeleton
git add .
git commit -m "Add canvas engine skeleton prototype"
git push -u origin dev/canvas-engine-skeleton
```
