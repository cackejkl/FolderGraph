const { app, BrowserWindow, ipcMain, shell, clipboard, nativeImage } = require('electron');
const path = require('path');
const childProcess = require('child_process');
const fs = require('fs');
const os = require('os');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const BACKEND_URL = 'http://127.0.0.1:7012';
let backendProcess = null;
let mainWindow = null;

function sleep(ms){ return new Promise(resolve => setTimeout(resolve, ms)); }

let backendLog = '';
function appendBackendLog(prefix, data){
  const line = `[${prefix}] ${String(data).trim()}`;
  backendLog += line + '\n';
  if(backendLog.length > 12000) backendLog = backendLog.slice(-12000);
  if(prefix === 'backend stderr') console.warn(line);
  else console.log(line);
}

async function waitForBackend(timeoutMs = 12000){
  const start = Date.now();
  while(Date.now() - start < timeoutMs){
    try{
      const r = await fetch(`${BACKEND_URL}/api/health`, { cache: 'no-store' });
      if(r.ok) return true;
    }catch{}
    await sleep(350);
  }
  return false;
}

function pythonCandidates(){
  const venvPy = process.platform === 'win32'
    ? path.join(ROOT_DIR, '.venv', 'Scripts', 'python.exe')
    : path.join(ROOT_DIR, '.venv', 'bin', 'python');
  const candidates = [];
  if(fs.existsSync(venvPy)) candidates.push([venvPy, [path.join(ROOT_DIR, 'app.py')]]);
  if(process.platform === 'win32'){
    candidates.push(['python', [path.join(ROOT_DIR, 'app.py')]]);
    candidates.push(['py', ['-3', path.join(ROOT_DIR, 'app.py')]]);
  }else{
    candidates.push(['python3', [path.join(ROOT_DIR, 'app.py')]]);
    candidates.push(['python', [path.join(ROOT_DIR, 'app.py')]]);
  }
  return candidates;
}

function startBackend(){
  const appPy = path.join(ROOT_DIR, 'app.py');
  if(!fs.existsSync(appPy)){
    appendBackendLog('backend error', `app.py not found: ${appPy}`);
    return false;
  }

  for(const [cmd, args] of pythonCandidates()){
    try{
      appendBackendLog('backend', `starting: ${cmd} ${args.join(' ')}`);
      backendProcess = childProcess.spawn(cmd, args, {
        cwd: ROOT_DIR,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      backendProcess.stdout.on('data', data => appendBackendLog('backend stdout', data));
      backendProcess.stderr.on('data', data => appendBackendLog('backend stderr', data));
      backendProcess.on('exit', code => appendBackendLog('backend exit', code));
      return true;
    }catch(err){
      appendBackendLog('backend error', `failed with ${cmd}: ${err.message || err}`);
    }
  }
  return false;
}

function backendErrorHtml(){
  const escaped = backendLog
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>FolderGraph 启动诊断</title>
<style>
  body{margin:0;background:#111318;color:#e8edf4;font-family:Segoe UI,Microsoft YaHei,sans-serif;padding:32px;}
  .card{max-width:980px;margin:auto;background:#1b1f27;border:1px solid #313846;border-radius:18px;padding:28px;box-shadow:0 18px 50px rgba(0,0,0,.35);}
  h1{margin:0 0 16px;font-size:24px;}
  p{line-height:1.8;color:#c9d2df;}
  code{background:#0e1117;border:1px solid #2b3240;border-radius:6px;padding:2px 6px;}
  pre{white-space:pre-wrap;background:#0e1117;border:1px solid #2b3240;border-radius:12px;padding:16px;max-height:360px;overflow:auto;color:#d9e2f1;}
</style>
</head>
<body>
  <div class="card">
    <h1>后端服务没有成功启动</h1>
    <p>Electron 已启动，但无法访问 <code>${BACKEND_URL}</code>。本版会优先使用项目内 <code>.venv</code> 的 Python；如果仍失败，请查看同目录 <code>desktop_poc_debug.log</code>。</p>
    <p>可先关闭所有旧的 <code>python.exe / electron.exe / node.exe</code>，再重新运行 <code>03_RUN_ELECTRON_DESKTOP_POC.cmd</code>。</p>
    <pre>${escaped || '暂无后端日志。'}</pre>
  </div>
</body>
</html>`;
}

async function createWindow(){
  const alreadyRunning = await waitForBackend(700);
  if(!alreadyRunning){
    startBackend();
  }

  const ok = await waitForBackend(16000);

  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    title: 'FolderGraph v0.0.1',
    backgroundColor: '#111318',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if(ok){
    await mainWindow.loadURL(BACKEND_URL);
  }else{
    await mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(backendErrorHtml()));
  }
}

async function getAssetPath(projectId, assetId){
  const url = `${BACKEND_URL}/api/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(assetId)}/path`;
  const r = await fetch(url, { cache: 'no-store' });
  if(!r.ok) throw new Error(await r.text());
  return await r.json();
}


ipcMain.on('native:start-file-drag', (event, payload) => {
  try{
    if(!payload || !payload.filePath) {
      event.sender.send('native:toast', { type:'warn', message:'没有收到真实文件路径。' });
      return;
    }
    const filePath = path.resolve(String(payload.filePath));
    if(!fs.existsSync(filePath)) {
      event.sender.send('native:toast', { type:'warn', message:'真实文件不存在，无法拖出。' });
      return;
    }
    const iconPath = path.join(__dirname, 'drag-icon.png');
    let icon = nativeImage.createFromPath(iconPath);
    if(icon.isEmpty()){
      icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAVklEQVR4nO2XQQrAIAwE/f9P7m5hQbApg9Y0kUMhC1MizqYCEgAAAAAAAAAA4P8s2dQUM3JHqmt5VR0bkHMCcCkA9h6AfQfgcwD2HoD9CfiO4QaqXTiA5UbY8QAAAABJRU5ErkJggg==');
    }
    console.log('[native drag]', filePath);
    event.sender.send('native:toast', { type:'normal', message:'开始拖出真实文件。' });
    event.sender.startDrag({
      file: filePath,
      icon
    });
  }catch(err){
    console.error('start file drag failed', err);
    event.sender.send('native:toast', { type:'error', message:'拖出真实文件失败：' + (err.message || err) });
  }
});


function validExistingFiles(paths){
  return [...new Set((paths||[]).map(p=>path.resolve(String(p))).filter(p=>fs.existsSync(p) && fs.statSync(p).isFile()))];
}
function uniqueDestPath(dir, name){
  const parsed=path.parse(name || 'file');
  let candidate=path.join(dir, name || 'file');
  let i=2;
  while(fs.existsSync(candidate)){
    candidate=path.join(dir, `${parsed.name}_${i}${parsed.ext}`);
    i++;
  }
  return candidate;
}

ipcMain.on('native:start-files-drag', (event, payload) => {
  try{
    const files=validExistingFiles(payload?.filePaths || []);
    if(!files.length){
      event.sender.send('native:toast', { type:'warn', message:'没有可拖出的真实文件。' });
      return;
    }
    const iconPath = path.join(__dirname, 'drag-icon.png');
    let icon = nativeImage.createFromPath(iconPath);
    if(icon.isEmpty()){
      icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAVklEQVR4nO2XQQrAIAwE/f9P7m5hQbApg9Y0kUMhC1MizqYCEgAAAAAAAAAA4P8s2dQUM3JHqmt5VR0bkHMCcCkA9h6AfQfgcwD2HoD9CfiO4QaqXTiA5UbY8QAAAABJRU5ErkJggg==');
    }
    if(files.length===1){
      event.sender.startDrag({ file: files[0], icon });
      return;
    }

    // Electron official examples show single-file startDrag; recent Chromium/Electron builds may accept `files`.
    // Try native multi-file first; if the runtime rejects it, fall back to dragging a temporary export folder.
    try{
      event.sender.send('native:toast', { type:'normal', message:`开始拖出 ${files.length} 个真实文件。` });
      event.sender.startDrag({ files, icon });
    }catch(multiErr){
      const tempDir=fs.mkdtempSync(path.join(os.tmpdir(), 'foldergraph-drag-'));
      for(const f of files){
        const dst=uniqueDestPath(tempDir, path.basename(f));
        fs.copyFileSync(f,dst);
      }
      event.sender.send('native:toast', { type:'warn', message:`多文件原生拖出失败，已改为拖出临时文件夹。` });
      event.sender.startDrag({ file: tempDir, icon });
    }
  }catch(err){
    console.error('start files drag failed', err);
    event.sender.send('native:toast', { type:'error', message:'批量拖出失败：' + (err.message || err) });
  }
});

ipcMain.on('native:start-asset-drag', async (event, payload) => {
  try{
    if(!payload || !payload.projectId || !payload.assetId) return;
    const info = await getAssetPath(payload.projectId, payload.assetId);
    if(!info.exists || !info.is_file) {
      event.sender.send('native:toast', { type:'warn', message:'真实文件不存在，无法拖出。' });
      return;
    }

    const iconPath = path.join(__dirname, 'drag-icon.png');
    event.sender.startDrag({
      file: info.path,
      icon: iconPath
    });
  }catch(err){
    console.error('start asset drag failed', err);
    event.sender.send('native:toast', { type:'error', message:'拖出真实文件失败：' + (err.message || err) });
  }
});

ipcMain.handle('native:open-path', async (_event, filePath) => {
  if(!filePath) return { ok:false };
  await shell.openPath(filePath);
  return { ok:true };
});

ipcMain.handle('native:show-in-folder', async (_event, filePath) => {
  if(!filePath) return { ok:false };
  shell.showItemInFolder(filePath);
  return { ok:true };
});

ipcMain.handle('native:copy-text', async (_event, text) => {
  clipboard.writeText(String(text || ''));
  return { ok:true };
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if(process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if(backendProcess && !backendProcess.killed){
    try{ backendProcess.kill(); }catch{}
  }
});
