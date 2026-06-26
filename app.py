import json, mimetypes, os, re, subprocess, sys, time, uuid
from pathlib import Path
from typing import Dict, Any, Optional, List
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
try:
    from PIL import Image
except Exception:
    Image = None

APP_DIR = Path(__file__).resolve().parent
STATIC_DIR = APP_DIR / 'static'
DEFAULT_PROJECTS_DIR = APP_DIR / 'projects'
RECENT_PROJECTS_FILE = APP_DIR / 'recent_projects.json'
SB_NAME = '.foldergraph'
PROJECT_VERSION = '0.0.1'
PROJECT_SCHEMA_VERSION = 1
app = FastAPI(title='FolderGraph v0.0.1')

class CreateProjectRequest(BaseModel):
    name: str
    base_path: Optional[str] = ''
class OpenProjectRequest(BaseModel):
    project_path: str
class SaveCanvasRequest(BaseModel):
    canvas: Dict[str, Any]
class CreateReferenceAssetRequest(BaseModel):
    path: str
class ImportPathsRequest(BaseModel):
    paths: List[str]
    mode: str = 'reference'  # reference / copy
    target_folder_path: str = ''
class CreateFolderRequest(BaseModel):
    title: str
    canvas_id: str = 'canvas_main'
class SettingsRequest(BaseModel):
    settings: Dict[str, Any]
class ScanFolderRequest(BaseModel):
    canvas_id: str = 'canvas_main'
    depth: int = 1
    mode: str = 'auto'  # auto / direct / library
    direct_limit: int = 20
    preview_limit: int = 12
    direct_threshold: int = 20

def now_ms(): return int(time.time()*1000)
def safe_name(name):
    name=(name or '').strip() or '未命名'
    name=re.sub(r'[\\/:*?"<>|]+','_',name)
    name=re.sub(r'\s+',' ',name).strip()
    return name[:120] or '未命名'
def safe_file(name): return safe_name(name or '未命名文件')
def safe_id(s): return re.sub(r'[^a-zA-Z0-9_-]','',s or '') or 'canvas_main'
def read_json(p:Path):
    if not p.exists(): raise HTTPException(404, f'文件不存在：{p}')
    return json.loads(p.read_text(encoding='utf-8'))
def write_json(p:Path, data):
    p.parent.mkdir(parents=True, exist_ok=True)
    t=p.with_suffix(p.suffix+'.tmp')
    t.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    t.replace(p)
def ensure_json(p:Path, data):
    if not p.exists(): write_json(p,data)
def rel(p:Path, base:Path): return p.relative_to(base).as_posix()
def unrel(base:Path, r:str): return base.joinpath(*str(r).split('/'))

def sb(root:Path): return root/SB_NAME
def workspace_json(root): return sb(root)/'workspace.json'
def project_json(root): return workspace_json(root)  # 兼容内部函数命名：project_id 仍作为前端项目识别符使用
def index_dir(root): return sb(root)/'index'
def assets_json(root): return index_dir(root)/'assets.json'
def folders_json(root): return index_dir(root)/'folders.json'
def tags_json(root): return index_dir(root)/'tags.json'
def canvases(root): return sb(root)/'canvases'
def thumbs(root): return sb(root)/'thumbs'
def cache_dir(root): return sb(root)/'cache'
def canvas_file(root, canvas_id):
    canvas_id=safe_id(canvas_id)
    return canvases(root)/('main.json' if canvas_id=='canvas_main' else f'{canvas_id}.json')

def hide_on_windows(path:Path):
    if sys.platform.startswith('win'):
        try: subprocess.run(['attrib','+h',str(path)],capture_output=True)
        except Exception: pass

def load_recent():
    if not RECENT_PROJECTS_FILE.exists(): return []
    try:
        x=json.loads(RECENT_PROJECTS_FILE.read_text(encoding='utf-8'))
        return x if isinstance(x,list) else []
    except Exception: return []
def save_recent(items): write_json(RECENT_PROJECTS_FILE, items[:80])
def add_recent(project):
    items=[]
    for it in load_recent():
        if it.get('project_id')==project.get('project_id') or it.get('project_path')==project.get('project_path'): continue
        items.append(it)
    items.insert(0,{'project_id':project.get('project_id'),'name':project.get('name'),'project_path':project.get('project_path'),'updated_at':project.get('updated_at',now_ms())})
    save_recent(items)
def resolve_root(path_str):
    p=Path((path_str or '').strip()).expanduser()
    if not str(p): raise HTTPException(400,'路径不能为空')
    if p.is_file() and p.name in {'workspace.json','project.json'} and p.parent.name==SB_NAME: return p.parent.parent
    if p.name==SB_NAME: return p.parent
    return p
def get_project_by_id(project_id):
    for it in load_recent():
        if it.get('project_id')==project_id:
            root=Path(it.get('project_path',''))
            pr=read_json(project_json(root)); pr['project_path']=str(root); return pr
    raise HTTPException(404,'最近项目里找不到该项目')
def root_by_id(project_id): return Path(get_project_by_id(project_id)['project_path'])

def create_or_attach(root:Path, name=None):
    root.mkdir(parents=True,exist_ok=True)
    # v0.0.1：接管正常文件夹，但不搬移真实素材。
    # .foldergraph 只保存工作区描述、画布、索引、缩略图和缓存，类似 .git / .vscode / .obsidian。
    for d in [
        'canvases',
        'index',
        'thumbs',
        'cache/connections',
        'cache/minimap',
        'cache/media',
        'cache/waveform',
        'cache/video_posters',
        'backups',
        'logs'
    ]:
        (sb(root)/d).mkdir(parents=True,exist_ok=True)
    hide_on_windows(sb(root))
    ts=now_ms()
    if not project_json(root).exists():
        project={
            'project_id':uuid.uuid4().hex,
            'workspace_id':'ws_'+uuid.uuid4().hex[:12],
            'name':name or root.name,
            'version':PROJECT_VERSION,
            'schema_version':PROJECT_SCHEMA_VERSION,
            'workspace_mode':'reference_first_folder_workspace',
            'description':'本地分镜资产管理可视化画布：真实文件保持原位，.foldergraph 仅保存索引、画布、缩略图和缓存。',
            'sidecar_dir':SB_NAME,
            'source_roots':[{
                'root_id':'root_main',
                'name':'工作区根目录',
                'path':'.',
                'mode':'workspace_root',
                'writable':True
            }],
            'workspace_kind':'single_folder',
            'can_be_mounted':True,
            'storage_policy':{
                'asset_mode':'reference_first',
                'copy_external_uploads_to':'explicit_target_folder',
                'never_store_originals_in_sidecar':True,
                'sidecar_contains':['workspace_meta','canvas_state','asset_index','folder_index','tags','thumbnails','cache','logs','backups']
            },
            'import_policy':{
                'external_drop_default':'ask_reference_or_copy',
                'blank_canvas_target':'workspace_root',
                'folder_node_target':'folder_node_real_path',
                'folder_structure_group_target':'group_real_path',
                'normal_node_drop':'ask_replace_or_new_node',
                'batch_drop_prompt':'once',
                'show_exact_target_path':True,
                'copy_conflict':'auto_rename',
                'drag_out':'real_source_file'
            },
            'multi_workspace_reserved':{
                'enabled':False,
                'future_global_canvas':True,
                'mounted_workspaces':[]
            },
            'created_at':ts,
            'updated_at':ts,
            'main_canvas_id':'canvas_main',
            'asset_count':0,
            'settings':{
                'autosave_interval_seconds':3,
                'theme':{'mode':'light','grid':'square'},
                'media_lod':{
                    'runtime_enabled':False,
                    'strategy':'screen_pixel_size',
                    'levels':{
                        'l0':{'name':'low','max_px':128,'format':'webp','purpose':'far_or_small'},
                        'l1':{'name':'medium','max_px':512,'format':'webp','purpose':'normal_canvas'},
                        'original':{'name':'original','purpose':'near_or_large'}
                    },
                    'selection_basis':{
                        'primary':'media_rect_screen_pixels',
                        'formula':'max(node_media_width,node_media_height) * viewport.scale * devicePixelRatio',
                        'not_primary':'fixed_zoom_percent'
                    },
                    'viewport_policy':{
                        'inside':'auto_by_screen_px',
                        'near_buffer':'max_l1',
                        'far':'force_l0'
                    },
                    'anti_flicker':{
                        'preload_before_swap':True,
                        'keep_old_image_until_new_decoded':True,
                        'hysteresis':True,
                        'debounce_ms':160,
                        'original_concurrency':4
                    }
                }
            }
        }
        write_json(project_json(root),project)
    ensure_json(assets_json(root),[])
    ensure_json(folders_json(root),[])
    ensure_json(tags_json(root),[])
    ensure_json(canvas_file(root,'canvas_main'),{'project_id': read_json(project_json(root)).get('project_id') if project_json(root).exists() else '', 'schema_version': PROJECT_SCHEMA_VERSION, 'canvas_id':'canvas_main','title':'主画布','parent_canvas_id':None,'parent_folder_id':None,'folder_path':'','nodes':[],'connections':[],'groups':[],'viewport':{'x':0,'y':0,'scale':1},'created_at':ts,'updated_at':ts})
    pr=read_json(project_json(root)); pr.setdefault('schema_version', PROJECT_SCHEMA_VERSION); pr.setdefault('settings',{}); pr['settings'].setdefault('theme',{'mode':'light','grid':'square'}); pr['settings'].setdefault('media_lod', {'runtime_enabled': False, 'strategy': 'screen_pixel_size'})
    try:
        mc = read_json(canvas_file(root, 'canvas_main'))
        if mc.get('project_id') != pr.get('project_id'):
            mc['project_id'] = pr.get('project_id')
            write_json(canvas_file(root, 'canvas_main'), mc)
    except Exception:
        pass
    pr['project_path']=str(root); add_recent(pr); return pr

def load_assets(root): ensure_json(assets_json(root),[]); return read_json(assets_json(root))
def save_assets(root, arr): write_json(assets_json(root), arr)
def add_asset(root, asset):
    arr=load_assets(root); arr.append(asset); save_assets(root,arr)
    pr=read_json(project_json(root)); pr['asset_count']=len(arr); pr['updated_at']=now_ms(); write_json(project_json(root),pr); pr['project_path']=str(root); add_recent(pr)
    return asset
def get_asset(root, asset_id):
    for a in load_assets(root):
        if a.get('asset_id')==asset_id: return a
    raise HTTPException(404,'找不到素材记录')
def _path_inside(root: Path, p: Path) -> Optional[str]:
    try:
        return p.resolve().relative_to(root.resolve()).as_posix()
    except Exception:
        return None

def unique_visible_path(folder: Path, filename: str) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    filename=safe_file(filename)
    base=Path(filename).stem or '未命名文件'
    ext=Path(filename).suffix
    p=folder/filename
    i=1
    while p.exists():
        p=folder/f'{base}_{i}{ext}'
        i+=1
    return p

def current_canvas_folder(root: Path, canvas_id: str) -> Path:
    try:
        c=read_json(canvas_file(root, canvas_id or 'canvas_main'))
        folder_rel=c.get('folder_path','') or ''
        p=unrel(root,folder_rel) if folder_rel else root
        if p.exists() and p.is_dir():
            return p
    except Exception:
        pass
    return root


def resolve_target_folder(root: Path, target_folder_path: str = '') -> Path:
    target = (target_folder_path or '').strip().replace('\\','/').strip('/')
    p = unrel(root, target) if target else root
    try:
        p_resolved = p.resolve()
        root_resolved = root.resolve()
        p_resolved.relative_to(root_resolved)
    except Exception:
        raise HTTPException(400, '目标路径必须在当前工作区真实文件夹内')
    p.mkdir(parents=True, exist_ok=True)
    return p

def asset_path(root,a):
    mode=a.get('source_mode') or 'reference'
    paths=a.get('paths') or {}
    rel_path=a.get('relative_path') or a.get('workspace_path') or paths.get('relative') or paths.get('workspace') or paths.get('managed') or a.get('managed_path')
    if mode in {'workspace','workspace_import','folder_reference','managed_visible'} and rel_path:
        return unrel(root, rel_path)
    if rel_path and not a.get('original_path'):
        return unrel(root, rel_path)
    return Path(a.get('original_path') or paths.get('original','')).expanduser()

def detect_asset_kind(name, ct=''):
    ext=Path(name or '').suffix.lower()
    ct=(ct or '').lower()
    image_ext={'.png','.jpg','.jpeg','.webp','.gif','.bmp','.tif','.tiff','.svg','.heic','.heif','.avif','.ico'}
    video_ext={'.mp4','.mov','.avi','.mkv','.webm','.m4v','.mpg','.mpeg','.wmv','.flv','.3gp'}
    audio_ext={'.mp3','.wav','.ogg','.flac','.m4a','.aac','.aiff','.ape','.wma'}
    doc_ext={'.txt','.md','.json','.csv','.rtf','.docx','.doc','.pdf','.ppt','.pptx','.xls','.xlsx','.pages','.numbers','.key'}
    design_ext={'.psd','.psb','.ai','.ait','.eps','.indd','.idml','.sketch','.fig','.xd','.cdr','.afdesign','.afphoto','.clip'}
    model_ext={'.obj','.fbx','.gltf','.glb','.stl','.blend','.dae','.3ds','.abc','.usd','.usdz','.ply'}
    archive_ext={'.zip','.rar','.7z','.tar','.gz','.bz2','.xz','.iso'}
    code_ext={'.html','.css','.js','.ts','.tsx','.jsx','.py','.java','.c','.cpp','.h','.hpp','.cs','.go','.rs','.php','.rb','.swift','.kt','.xml','.yaml','.yml','.toml','.sql','.sh','.bat','.cmd','.ps1'}
    font_ext={'.ttf','.otf','.woff','.woff2','.ttc'}
    subtitle_ext={'.srt','.ass','.vtt'}
    if ext in image_ext or ct.startswith('image/'):
        return {'type':'image','kind':'vector_image' if ext=='.svg' else 'raster_image'}
    if ext in video_ext or ct.startswith('video/'):
        return {'type':'video','kind':'video'}
    if ext in audio_ext or ct.startswith('audio/'):
        return {'type':'audio','kind':'audio'}
    if ext in design_ext:
        return {'type':'design','kind':'design_source'}
    if ext in model_ext:
        return {'type':'model3d','kind':'model_3d'}
    if ext in archive_ext:
        return {'type':'archive','kind':'archive'}
    if ext in font_ext:
        return {'type':'font','kind':'font'}
    if ext in code_ext:
        return {'type':'code','kind':'code'}
    if ext in subtitle_ext:
        return {'type':'document','kind':'subtitle'}
    if ext in doc_ext or ct.startswith('text/'):
        return {'type':'document','kind':'document'}
    return {'type':'file','kind':'unknown'}

def detect_type(name, ct=''):
    return detect_asset_kind(name, ct).get('type','file')

def blank_type_counts():
    return {'image':0,'video':0,'audio':0,'document':0,'design':0,'model3d':0,'archive':0,'code':0,'font':0,'file':0}

def folder_for(t): return {'image':'images','video':'videos','audio':'audio','document':'documents','design':'design','model3d':'models3d','archive':'archives','code':'code','font':'fonts'}.get(t,'others')
def text_preview(data,name):
    if Path(name).suffix.lower() not in {'.txt','.md','.json','.csv','.log','.py','.js','.ts','.html','.css','.xml','.yaml','.yml','.toml'}: return ''
    for enc in ['utf-8-sig','utf-8','gbk']:
        try: return data.decode(enc)[:20000]
        except Exception: pass
    return data.decode('utf-8','replace')[:20000]
def image_dims(src):
    if Image is None or not src.exists(): return {}
    try:
        with Image.open(src) as img:
            return {'width': int(img.width), 'height': int(img.height)}
    except Exception:
        return {}

def _prepare_thumb_image(src: Path, max_px: int):
    with Image.open(src) as img:
        img.thumbnail((max_px, max_px))
        if img.mode in ('RGBA','LA','P'):
            if img.mode=='P':
                img=img.convert('RGBA')
            bg=Image.new('RGB', img.size, (255,255,255))
            rgba=img.convert('RGBA')
            bg.paste(rgba, mask=rgba.split()[-1])
            img=bg
        else:
            img=img.convert('RGB')
        return img.copy()

def make_thumb_levels(root, asset_id, src):
    """v2.9.6 LOD 基础：为图片生成 L0/L1 两级缩略图。运行时切换在后续版本实现。"""
    if Image is None or not src.exists(): return {}, ''
    out_dir=thumbs(root)/asset_id
    out_dir.mkdir(parents=True,exist_ok=True)
    levels={'l0':128,'l1':512}
    meta={}
    for level,max_px in levels.items():
        try:
            img=_prepare_thumb_image(src, max_px)
            out=out_dir/f'{level}_{max_px}.webp'
            try:
                img.save(out,'WEBP',quality=82 if level=='l0' else 86,method=4)
                media_type='image/webp'
            except Exception:
                out=out_dir/f'{level}_{max_px}.jpg'
                img.save(out,'JPEG',quality=82 if level=='l0' else 86,optimize=True)
                media_type='image/jpeg'
            meta[level]={'path':rel(out,root),'max_px':max_px,'width':int(img.width),'height':int(img.height),'media_type':media_type}
        except Exception:
            pass
    default_path=(meta.get('l1') or meta.get('l0') or {}).get('path','')
    return meta, default_path

def make_thumb(root, asset_id, src):
    thumbs_meta, default_path = make_thumb_levels(root, asset_id, src)
    return default_path
def open_system(path:Path):
    if not path.exists(): raise HTTPException(404,f'路径不存在：{path}')
    try:
        if sys.platform.startswith('win'): os.startfile(str(path))
        elif sys.platform=='darwin': subprocess.Popen(['open',str(path)])
        else: subprocess.Popen(['xdg-open',str(path)])
    except Exception as e: raise HTTPException(500,f'打开失败：{e}')
def choose_folder(title='选择文件夹'):
    try:
        import tkinter as tk
        from tkinter import filedialog
        root=tk.Tk(); root.withdraw(); root.attributes('-topmost',True); p=filedialog.askdirectory(title=title); root.destroy(); return p or ''
    except Exception as e: raise HTTPException(500,f'打开文件夹选择窗口失败：{e}')
def choose_file(title='选择文件'):
    try:
        import tkinter as tk
        from tkinter import filedialog
        root=tk.Tk(); root.withdraw(); root.attributes('-topmost',True); p=filedialog.askopenfilename(title=title); root.destroy(); return p or ''
    except Exception as e: raise HTTPException(500,f'打开文件选择窗口失败：{e}')
def unique_folder(root, parent_rel, title):
    base=safe_name(title); parent=(parent_rel or '').strip('/\\'); i=1
    while True:
        name=base if i==1 else f'{base}_{i}'; r=f'{parent}/{name}' if parent else name; p=unrel(root,r)
        if not p.exists(): return r,p
        i+=1

def should_skip_scan_path(p: Path) -> bool:
    name = p.name
    if name in {SB_NAME, '__pycache__', 'proxies', 'trash'}:
        return True
    if name.startswith('.'):
        return True
    return False

def existing_workspace_asset_by_path(root: Path, rel_path: str):
    norm_rel=str(rel_path).replace('\\','/').strip('/')
    for a in load_assets(root):
        paths=a.get('paths') or {}
        if a.get('source_mode') in {'workspace','workspace_import','folder_reference','managed_visible'}:
            known=a.get('relative_path') or a.get('workspace_path') or a.get('managed_path') or paths.get('relative') or paths.get('workspace') or paths.get('managed')
            if str(known).replace('\\','/').strip('/') == norm_rel:
                return a
    return None

def existing_reference_asset_by_path(root: Path, path: Path):
    try:
        target=str(path.resolve())
    except Exception:
        target=str(path)
    for a in load_assets(root):
        paths=a.get('paths') or {}
        cand=a.get('original_path') or paths.get('original') or ''
        try:
            if cand and str(Path(cand).expanduser().resolve()) == target:
                return a
        except Exception:
            if cand == target:
                return a
    return None

def asset_from_existing_file(root: Path, p: Path):
    rel_path = _path_inside(root, p)
    if rel_path is None:
        existed = existing_reference_asset_by_path(root, p)
        if existed:
            return existed
        source_mode='reference'
        paths={'original':str(p)}
        relative_path=''
        original_path=str(p)
    else:
        existed = existing_workspace_asset_by_path(root, rel_path)
        if existed:
            return existed
        source_mode='workspace'
        paths={'root_id':'root_main','relative':rel_path,'workspace':rel_path}
        relative_path=rel_path
        original_path=''
    name = safe_file(p.name)
    kind_info = detect_asset_kind(name, mimetypes.guess_type(name)[0] or '')
    t = kind_info['type']
    aid = 'asset_' + uuid.uuid4().hex[:12]
    preview = ''
    try:
        if t in {'document','code'} and p.exists() and p.stat().st_size < 1024 * 1024 * 3:
            preview = text_preview(p.read_bytes(), name)
    except Exception:
        preview = ''
    thumbs_meta, thumb = make_thumb_levels(root, aid, p) if t == 'image' else ({}, '')
    dims = image_dims(p) if t == 'image' else {}
    asset = {
        'asset_id': aid,
        'schema_version': PROJECT_SCHEMA_VERSION,
        'name': name,
        'type': t,
        'kind': kind_info.get('kind', t),
        'source_mode': source_mode,
        'root_id': 'root_main' if relative_path else '',
        'relative_path': relative_path,
        'original_path': original_path,
        'managed_path': '',
        'workspace_path': relative_path,
        'paths': paths,
        'thumbnail_path': thumb,
        'thumbnails': thumbs_meta,
        'file_size': p.stat().st_size if p.exists() else 0,
        'mime_type': mimetypes.guess_type(name)[0] or '',
        'dimensions': dims,
        'text_preview': preview,
        'status': 'ok' if p.exists() else 'missing',
        'created_at': now_ms(),
        'updated_at': now_ms()
    }
    add_asset(root, asset)
    return asset

@app.get('/')
def index():
    return FileResponse(STATIC_DIR/'index.html',headers={'Cache-Control':'no-store, no-cache, must-revalidate, max-age=0','Pragma':'no-cache','Expires':'0'})
@app.get('/favicon.ico')
def favicon(): return Response(status_code=204)
@app.get('/api/health')
def health(): return {'ok':True,'app':'FolderGraph','version':PROJECT_VERSION,'workspace_mode':'reference_first_import_policy'}
@app.get('/api/dialog/select-folder')
def dialog_folder(): return {'path':choose_folder()}
@app.get('/api/dialog/select-file')
def dialog_file(): return {'path':choose_file()}
@app.get('/api/projects')
def list_projects():
    arr=[]
    for it in load_recent():
        root=Path(it.get('project_path','')); arr.append({**it,'exists':project_json(root).exists()})
    return {'projects':arr}
@app.post('/api/projects')
def create_project(req:CreateProjectRequest):
    name=safe_name(req.name); base=Path(req.base_path).expanduser() if req.base_path and req.base_path.strip() else DEFAULT_PROJECTS_DIR
    root=base/name
    if project_json(root).exists(): raise HTTPException(400,'该项目已经存在')
    return {'project':create_or_attach(root,name)}
@app.post('/api/projects/open')
def open_project(req:OpenProjectRequest):
    root=resolve_root(req.project_path)
    if not root.exists(): raise HTTPException(404,'文件夹不存在')
    return {'project':create_or_attach(root,root.name)}
@app.get('/api/projects/{project_id}')
def get_project(project_id:str): return {'project':get_project_by_id(project_id)}
@app.put('/api/projects/{project_id}/settings')
def put_settings(project_id:str, req:SettingsRequest):
    root=root_by_id(project_id); pr=read_json(project_json(root)); pr['settings']=req.settings; pr['updated_at']=now_ms(); write_json(project_json(root),pr); pr['project_path']=str(root); add_recent(pr); return {'project':pr}
@app.get('/api/projects/{project_id}/canvas/{canvas_id}')
def get_canvas_api(project_id:str, canvas_id:str):
    root=root_by_id(project_id)
    c = read_json(canvas_file(root,canvas_id))
    if c.get('project_id') != project_id:
        c['project_id'] = project_id
        write_json(canvas_file(root,canvas_id), c)
    return {'canvas':c,'assets':load_assets(root)}
@app.put('/api/projects/{project_id}/canvas/{canvas_id}')
def put_canvas(project_id:str, canvas_id:str, req:SaveCanvasRequest):
    root=root_by_id(project_id)
    c=req.canvas
    incoming_project_id = c.get('project_id')
    if incoming_project_id and incoming_project_id != project_id:
        raise HTTPException(409, '拒绝保存：画布所属项目与当前项目不一致，已阻止跨项目误写。')
    c['project_id'] = project_id
    c['canvas_id']=safe_id(canvas_id)
    c['updated_at']=now_ms()
    write_json(canvas_file(root,canvas_id),c)
    pr=read_json(project_json(root)); pr['updated_at']=now_ms(); write_json(project_json(root),pr); pr['project_path']=str(root); add_recent(pr); return {'ok':True,'updated_at':c['updated_at']}
@app.post('/api/projects/{project_id}/canvas/{canvas_id}/beacon')
def beacon(project_id:str, canvas_id:str, req:SaveCanvasRequest): return put_canvas(project_id,canvas_id,req)
@app.get('/api/projects/{project_id}/canvas/main')
def old_get(project_id:str): return get_canvas_api(project_id,'canvas_main')
@app.put('/api/projects/{project_id}/canvas/main')
def old_put(project_id:str, req:SaveCanvasRequest): return put_canvas(project_id,'canvas_main',req)

@app.post('/api/projects/{project_id}/folders')
def create_folder(project_id:str, req:CreateFolderRequest):
    root=root_by_id(project_id); parent=read_json(canvas_file(root,req.canvas_id)); parent_path=parent.get('folder_path','')
    folder_rel, folder_path=unique_folder(root,parent_path,req.title); folder_path.mkdir(parents=True,exist_ok=True)
    cid='canvas_'+uuid.uuid4().hex[:12]; ts=now_ms(); title=safe_name(req.title)
    inner={'project_id': project_id, 'canvas_id':cid,'title':title,'parent_canvas_id':req.canvas_id,'parent_folder_id':'','folder_path':folder_rel,'nodes':[],'connections':[],'groups':[],'viewport':{'x':0,'y':0,'scale':1},'created_at':ts,'updated_at':ts}
    write_json(canvas_file(root,cid),inner)
    return {'folder':{'title':title,'inner_canvas_id':cid,'managed_folder_path':folder_rel}}
@app.post('/api/projects/{project_id}/folders/reveal')
def reveal_folder(project_id:str, payload:Dict[str,Any]):
    root=root_by_id(project_id); p=unrel(root,str(payload.get('folder_path',''))) if payload.get('folder_path') else root; open_system(p); return {'ok':True}


def scan_items_for_folder(path: Path) -> List[Path]:
    if not path.exists() or not path.is_dir():
        return []
    return [p for p in sorted(path.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower())) if not should_skip_scan_path(p)]

def count_folder_summary(path: Path) -> Dict[str, Any]:
    items = scan_items_for_folder(path)
    files = [p for p in items if p.is_file()]
    folders = [p for p in items if p.is_dir()]
    type_counts: Dict[str, int] = blank_type_counts()
    for p in files:
        t = detect_type(p.name, mimetypes.guess_type(p.name)[0] or '')
        type_counts[t] = type_counts.get(t, 0) + 1
    return {
        'path': str(path),
        'name': path.name or str(path),
        'folder_count': len(folders),
        'file_count': len(files),
        'total_count': len(items),
        'type_counts': type_counts,
        'sample_folders': [p.name for p in folders[:12]],
        'sample_files': [p.name for p in files[:12]],
    }

def make_asset_library_node(root: Path, folder_path: Path, parent_id: str, x: int, y: int, preview_limit: int, ts: int, z_index: int):
    files = [p for p in scan_items_for_folder(folder_path) if p.is_file()]
    type_counts: Dict[str, int] = blank_type_counts()
    for p in files:
        t = detect_type(p.name, mimetypes.guess_type(p.name)[0] or '')
        type_counts[t] = type_counts.get(t, 0) + 1

    previews = []
    for p in files[:max(1, min(int(preview_limit or 12), 80))]:
        try:
            a = asset_from_existing_file(root, p)
            previews.append({
                'asset_id': a.get('asset_id'),
                'name': a.get('name'),
                'type': a.get('type'),
                'thumbnail_path': a.get('thumbnail_path', ''),
                'dimensions': a.get('dimensions', {})
            })
        except Exception:
            pass

    nid = 'node_' + uuid.uuid4().hex[:10]
    folder_rel = rel(folder_path, root)
    node = {
        'node_id': nid,
        'type': 'library',
        'title': (folder_path.name or '素材库') + ' 素材库',
        'library_folder_path': folder_rel,
        'managed_folder_path': folder_rel,
        'file_count': len(files),
        'type_counts': type_counts,
        'previews': previews,
        'x': x,
        'y': y,
        'width': 430,
        'height': 280,
        'rotation': 0,
        'z_index': z_index,
        'locked': False,
        'collapsed': False,
        'created_at': ts,
        'updated_at': ts
    }
    conn = {'connection_id': 'conn_' + uuid.uuid4().hex[:10], 'from': parent_id, 'to': nid, 'created_at': ts} if parent_id else None
    return node, conn

@app.post('/api/projects/{project_id}/scan-folder/inspect')
def inspect_scan_folder(project_id: str, req: ScanFolderRequest):
    root = root_by_id(project_id)
    canvas = read_json(canvas_file(root, req.canvas_id))
    base_rel = canvas.get('folder_path', '') or ''
    base_path = unrel(root, base_rel) if base_rel else root
    if not base_path.exists() or not base_path.is_dir():
        raise HTTPException(404, '当前画布对应的真实文件夹不存在')
    summary = count_folder_summary(base_path)
    summary['canvas_id'] = req.canvas_id
    summary['folder_path'] = base_rel
    summary['recommended_mode'] = 'direct' if summary['file_count'] <= int(req.direct_threshold or 20) else 'library'
    summary['recommended_direct_limit'] = min(summary['file_count'], int(req.direct_limit or 20))
    summary['recommended_preview_limit'] = min(summary['file_count'], int(req.preview_limit or 12))
    return {'summary': summary}


@app.post('/api/projects/{project_id}/scan-folder')
def scan_folder(project_id: str, req: ScanFolderRequest):
    """扫描当前真实文件夹；少量文件可直接铺开，大量文件生成资产库节点。"""
    root = root_by_id(project_id)
    canvas = read_json(canvas_file(root, req.canvas_id))
    base_rel = canvas.get('folder_path', '') or ''
    base_path = unrel(root, base_rel) if base_rel else root
    if not base_path.exists() or not base_path.is_dir():
        raise HTTPException(404, '当前画布对应的真实文件夹不存在')

    depth = max(1, min(int(req.depth or 1), 2))
    mode = (req.mode or 'auto').lower()
    direct_limit = max(1, min(int(req.direct_limit or 20), 500))
    preview_limit = max(1, min(int(req.preview_limit or 12), 80))
    direct_threshold = max(1, min(int(req.direct_threshold or 20), 500))

    nodes: List[Dict[str, Any]] = []
    connections: List[Dict[str, Any]] = []
    ts = now_ms()
    start_x = 100000
    start_y = 100000

    root_node_id = 'node_' + uuid.uuid4().hex[:10]
    root_title = base_path.name or '项目根目录'
    nodes.append({
        'node_id': root_node_id, 'type': 'folder', 'title': root_title,
        'inner_canvas_id': req.canvas_id, 'managed_folder_path': base_rel,
        'x': start_x, 'y': start_y, 'width': 260, 'height': 150,
        'rotation': 0, 'z_index': 1, 'locked': False, 'collapsed': False,
        'created_at': ts, 'updated_at': ts,
        'scan_root': True
    })

    def make_folder_node(path: Path, parent_id: str, level: int, index: int):
        folder_rel = rel(path, root)
        cid = 'canvas_' + uuid.uuid4().hex[:12]
        title = safe_name(path.name)
        inner = {
            'project_id': project_id,
            'canvas_id': cid, 'title': title,
            'parent_canvas_id': req.canvas_id,
            'parent_folder_id': '',
            'folder_path': folder_rel,
            'nodes': [], 'connections': [], 'groups': [],
            'viewport': {'x': 0, 'y': 0, 'scale': 1},
            'created_at': ts, 'updated_at': ts
        }
        ensure_json(canvas_file(root, cid), inner)
        nid = 'node_' + uuid.uuid4().hex[:10]
        nodes.append({
            'node_id': nid, 'type': 'folder', 'title': title,
            'inner_canvas_id': cid, 'managed_folder_path': folder_rel,
            'x': start_x + level * 470, 'y': start_y + index * 210,
            'width': 260, 'height': 150,
            'rotation': 0, 'z_index': len(nodes) + 1,
            'locked': False, 'collapsed': False,
            'created_at': ts, 'updated_at': ts
        })
        connections.append({'connection_id': 'conn_' + uuid.uuid4().hex[:10], 'from': parent_id, 'to': nid, 'created_at': ts})
        return nid

    def make_file_node(path: Path, parent_id: str, level: int, index: int):
        asset = asset_from_existing_file(root, path)
        size = {'width': 260, 'height': 120}
        if asset.get('type') == 'image' and asset.get('dimensions', {}).get('width'):
            w, h = asset['dimensions']['width'], asset['dimensions']['height']
            ratio = max(180 / w, 120 / h, min(360 / w, 260 / h))
            size = {'width': round(w * ratio), 'height': round(h * ratio) + 30}
        nid = 'node_' + uuid.uuid4().hex[:10]
        nodes.append({
            'node_id': nid, 'type': asset.get('type', 'file'), 'title': asset['name'],
            'asset_id': asset['asset_id'],
            'x': start_x + level * 470, 'y': start_y + index * 190,
            'width': size['width'], 'height': size['height'],
            'rotation': 0, 'z_index': len(nodes) + 1,
            'locked': False, 'collapsed': False,
            'created_at': ts, 'updated_at': ts
        })
        connections.append({'connection_id': 'conn_' + uuid.uuid4().hex[:10], 'from': parent_id, 'to': nid, 'created_at': ts})

    def handle_files_for_folder(folder_path: Path, parent_id: str, level: int, start_index: int):
        files = [p for p in scan_items_for_folder(folder_path) if p.is_file()]
        if not files:
            return 0

        real_mode = mode
        if real_mode == 'auto':
            real_mode = 'direct' if len(files) <= direct_threshold else 'library'

        if real_mode == 'library':
            node, conn = make_asset_library_node(
                root, folder_path, parent_id,
                start_x + level * 470,
                start_y + start_index * 190,
                preview_limit, ts, len(nodes) + 1
            )
            nodes.append(node)
            if conn:
                connections.append(conn)
            return 1

        count = 0
        for j, f in enumerate(files[:direct_limit]):
            make_file_node(f, parent_id, level, start_index + j)
            count += 1
        if len(files) > direct_limit:
            node, conn = make_asset_library_node(
                root, folder_path, parent_id,
                start_x + level * 470,
                start_y + (start_index + count) * 190,
                preview_limit, ts, len(nodes) + 1
            )
            node['title'] = f'剩余 {len(files) - direct_limit} 个素材'
            nodes.append(node)
            if conn:
                connections.append(conn)
            count += 1
        return count

    items = scan_items_for_folder(base_path)
    folders = [p for p in items if p.is_dir()]
    index = 0

    for i, p in enumerate(folders[:120]):
        fid = make_folder_node(p, root_node_id, 1, index)
        index += 1

        if depth >= 2:
            children = scan_items_for_folder(p)
            child_folders = [c for c in children if c.is_dir()]
            child_index = index
            for c in child_folders[:60]:
                make_folder_node(c, fid, 2, child_index)
                child_index += 1
            index = child_index
            index += handle_files_for_folder(p, fid, 2, index)

    index += handle_files_for_folder(base_path, root_node_id, 1, index)

    return {
        'nodes': nodes,
        'connections': connections,
        'group': {
            'title': '导入：' + (base_path.name or '项目根目录'),
            'source_path': str(base_path),
            'folder_path': base_rel,
            'file_count': len([p for p in scan_items_for_folder(base_path) if p.is_file()]),
            'folder_count': len([p for p in scan_items_for_folder(base_path) if p.is_dir()])
        },
        'scanned_path': str(base_path),
        'depth': depth,
        'mode': mode,
        'direct_limit': direct_limit,
        'preview_limit': preview_limit
    }


@app.get('/api/projects/{project_id}/assets/{asset_id}/path')
def asset_real_path(project_id: str, asset_id: str):
    root = root_by_id(project_id)
    a = get_asset(root, asset_id)
    p = asset_path(root, a)
    return {
        'asset_id': asset_id,
        'path': str(p),
        'exists': p.exists(),
        'is_file': p.is_file(),
        'source_mode': a.get('source_mode'),
        'thumbnail': str(unrel(root, a.get('thumbnail_path',''))) if a.get('thumbnail_path') else ''
    }

@app.post('/api/projects/{project_id}/assets/import-paths')
def import_paths(project_id: str, req: ImportPathsRequest):
    root = root_by_id(project_id)
    mode = (req.mode or 'reference').lower()
    if mode not in {'reference','copy'}:
        raise HTTPException(400, '导入方式只支持 reference / copy')
    target_dir = resolve_target_folder(root, req.target_folder_path or '')
    assets = []
    for path_str in req.paths or []:
        p = Path(str(path_str).strip()).expanduser()
        if not p.exists() or not p.is_file():
            continue
        if mode == 'copy':
            out = unique_visible_path(target_dir, p.name)
            out.write_bytes(p.read_bytes())
            a = asset_from_existing_file(root, out)
            a['imported_via'] = 'copy_to_visible_folder'
            a['import_target_folder_path'] = rel(target_dir, root) if target_dir != root else ''
        else:
            a = asset_from_existing_file(root, p)
            a['imported_via'] = 'reference_source_file'
            a['import_target_folder_path'] = req.target_folder_path or ''
        a['updated_at'] = now_ms()
        arr = load_assets(root)
        for i, old in enumerate(arr):
            if old.get('asset_id') == a.get('asset_id'):
                arr[i] = a
                save_assets(root, arr)
                break
        assets.append(a)
    return {'assets': assets, 'mode': mode, 'target_path': str(target_dir)}

@app.post('/api/projects/{project_id}/assets/upload')
async def upload_asset(project_id:str, file:UploadFile=File(...), canvas_id:str=Form('canvas_main'), target_folder_path:str=Form('')):
    # 浏览器 File 上传拿不到可靠原始绝对路径；因此复制到“当前画布对应的可见真实文件夹”，而不是 .foldergraph。
    # Electron 路线后续优先走 reference path，能保留源文件位置时就不复制。
    root=root_by_id(project_id); name=safe_file(file.filename or '未命名文件'); data=await file.read()
    if not data: raise HTTPException(400,'文件为空')
    target_dir=resolve_target_folder(root, target_folder_path) if target_folder_path else current_canvas_folder(root, canvas_id)
    out=unique_visible_path(target_dir, name)
    out.write_bytes(data)
    asset=asset_from_existing_file(root,out)
    asset['imported_via']='browser_upload_copy_to_visible_folder'
    asset['import_target_folder_path']=rel(target_dir, root) if target_dir != root else ''
    asset['updated_at']=now_ms()
    arr=load_assets(root)
    for i,a in enumerate(arr):
        if a.get('asset_id')==asset.get('asset_id'):
            arr[i]=asset
            break
    save_assets(root,arr)
    return {'asset':asset}
@app.post('/api/projects/{project_id}/assets/reference')
def ref_asset(project_id:str, req:CreateReferenceAssetRequest):
    root=root_by_id(project_id); p=Path(req.path.strip()).expanduser()
    if not str(p).strip():
        raise HTTPException(400,'路径不能为空')
    # 如果文件在工作区内部，作为 workspace 素材索引；如果在外部，作为 external reference。
    if p.exists() and p.is_file():
        asset=asset_from_existing_file(root,p)
        return {'asset':asset}
    name=safe_file(p.name or '快捷方式')
    kind_info=detect_asset_kind(name,mimetypes.guess_type(str(p))[0] or '')
    t=kind_info['type']
    aid='asset_'+uuid.uuid4().hex[:12]
    asset={'asset_id':aid,'schema_version':PROJECT_SCHEMA_VERSION,'name':name,'type':t,'kind':kind_info.get('kind',t),'source_mode':'reference','root_id':'','relative_path':'','original_path':str(p),'managed_path':'','workspace_path':'','paths':{'original':str(p)},'thumbnail_path':'','thumbnails':{},'file_size':0,'mime_type':mimetypes.guess_type(name)[0] or '','dimensions':{},'text_preview':'','status':'missing','created_at':now_ms(),'updated_at':now_ms()}
    add_asset(root,asset); return {'asset':asset}
@app.get('/api/projects/{project_id}/assets/{asset_id}/content')
def asset_content(project_id:str, asset_id:str):
    root=root_by_id(project_id); a=get_asset(root,asset_id); p=asset_path(root,a)
    if not p.exists() or not p.is_file(): raise HTTPException(404,'素材文件不存在')
    return FileResponse(p,media_type=a.get('mime_type') or mimetypes.guess_type(str(p))[0] or 'application/octet-stream',filename=a.get('name') or p.name)
def _thumb_response(root: Path, a: Dict[str, Any], level: str = 'l1'):
    thumbs_meta=a.get('thumbnails') or {}
    candidates=[]
    if level in thumbs_meta:
        candidates.append(thumbs_meta[level])
    if level!='l1' and 'l1' in thumbs_meta:
        candidates.append(thumbs_meta['l1'])
    if 'l0' in thumbs_meta:
        candidates.append(thumbs_meta['l0'])
    if a.get('thumbnail_path'):
        candidates.append({'path':a.get('thumbnail_path'), 'media_type':'image/jpeg'})
    for it in candidates:
        tr=(it or {}).get('path','')
        if tr and unrel(root,tr).exists():
            p=unrel(root,tr)
            mt=(it or {}).get('media_type') or mimetypes.guess_type(str(p))[0] or 'image/jpeg'
            return FileResponse(p,media_type=mt)
    p=asset_path(root,a)
    if a.get('type')=='image' and p.exists(): return FileResponse(p)
    raise HTTPException(404,'没有缩略图')

@app.get('/api/projects/{project_id}/assets/{asset_id}/thumbnail/{level}')
def asset_thumb_level(project_id:str, asset_id:str, level:str):
    level=(level or 'l1').lower()
    if level in {'original','l2'}:
        return asset_content(project_id, asset_id)
    if level not in {'l0','l1'}:
        raise HTTPException(400,'缩略图层级只支持 l0 / l1 / original')
    root=root_by_id(project_id); a=get_asset(root,asset_id)
    return _thumb_response(root,a,level)

@app.get('/api/projects/{project_id}/assets/{asset_id}/thumbnail')
def asset_thumb(project_id:str, asset_id:str):
    root=root_by_id(project_id); a=get_asset(root,asset_id)
    return _thumb_response(root,a,'l1')
@app.post('/api/projects/{project_id}/assets/{asset_id}/open')
def open_asset(project_id:str, asset_id:str): root=root_by_id(project_id); open_system(asset_path(root,get_asset(root,asset_id))); return {'ok':True}
@app.post('/api/projects/{project_id}/assets/{asset_id}/reveal')
def reveal_asset(project_id:str, asset_id:str):
    root=root_by_id(project_id); p=asset_path(root,get_asset(root,asset_id)); open_system(p.parent if p.is_file() else p); return {'ok':True}

app.mount('/static', StaticFiles(directory=STATIC_DIR), name='static')
if __name__=='__main__':
    import uvicorn
    print('FolderGraph v0.0.1 正在启动...')
    print('浏览器版访问：http://127.0.0.1:7012')
    uvicorn.run(app,host='127.0.0.1',port=7012)
