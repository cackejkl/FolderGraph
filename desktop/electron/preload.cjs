const { contextBridge, ipcRenderer, webUtils } = require('electron');

const nativeApi = {
  isDesktop: true,
  startAssetDrag(payload){
    ipcRenderer.send('native:start-asset-drag', payload);
  },
  startFileDrag(payload){
    ipcRenderer.send('native:start-file-drag', payload);
  },
  startFilesDrag(payload){
    ipcRenderer.send('native:start-files-drag', payload);
  },
  openPath(filePath){
    return ipcRenderer.invoke('native:open-path', filePath);
  },
  showInFolder(filePath){
    return ipcRenderer.invoke('native:show-in-folder', filePath);
  },
  copyText(text){
    return ipcRenderer.invoke('native:copy-text', text);
  },
  getPathForFile(file){
    try{ return webUtils?.getPathForFile?.(file) || file?.path || ''; }catch{ return file?.path || ''; }
  },
  onToast(callback){
    ipcRenderer.on('native:toast', (_event, payload) => callback(payload));
  }
};
contextBridge.exposeInMainWorld('folderGraphNative', nativeApi);
contextBridge.exposeInMainWorld('storyboardNative', nativeApi); // 兼容旧前端名
