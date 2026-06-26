# FolderGraph Desktop POC

这是 v2.8.26 的统一桌面客户端试验壳。

## 目标

- 使用 Electron 打开现有前端。
- 自动启动 Python FastAPI 后端。
- 提供桌面原生能力接口。
- 初步验证真实文件拖出。

## 运行方式

在项目根目录运行：

```bat
03_RUN_ELECTRON_DESKTOP_POC.bat
```

首次运行需要安装 Electron 依赖：

```bat
npm install
```

## 测试真实文件拖出

1. 用 Electron 窗口打开项目。
2. 鼠标悬停素材节点。
3. 节点标题栏右侧会出现“拖出”按钮。
4. 按住“拖出”拖到文件夹、浏览器上传框或其他软件中测试。

## 注意

这是 POC，不是正式打包版。  
后续需要继续测试不同软件是否接受拖出的真实文件。
