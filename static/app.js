const APP_VERSION = "0.0.1";
const WORLD_SIZE = 200000;
const WORLD_CENTER = WORLD_SIZE / 2;
const $ = (id) => document.getElementById(id);

const api = {
  async get(url){ const r=await fetch(url,{cache:'no-store'}); return handle(r); },
  async post(url,data){ const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data||{})}); return handle(r); },
  async put(url,data){ const r=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data||{})}); return handle(r); },
  async form(url,fd){ const r=await fetch(url,{method:'POST',body:fd}); return handle(r); }
};
async function handle(r){ const t=await r.text(); let d={}; try{d=t?JSON.parse(t):{}}catch{d={raw:t}} if(!r.ok) throw new Error(d.detail||t||`HTTP ${r.status}`); return d; }
function esc(s){return String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;')}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function rand(){return (crypto?.getRandomValues ? Array.from(crypto.getRandomValues(new Uint32Array(2))).map(x=>x.toString(16)).join('') : Math.random().toString(16).slice(2));}

const el = {
  projectName:$('projectName'), projectBasePath:$('projectBasePath'), chooseBasePathBtn:$('chooseBasePathBtn'), createProjectBtn:$('createProjectBtn'),
  openProjectPath:$('openProjectPath'), chooseOpenPathBtn:$('chooseOpenPathBtn'), openProjectBtn:$('openProjectBtn'), projectList:$('projectList'),
  currentProject:$('currentProject'), saveStatus:$('saveStatus'), folderInfoContent:$('folderInfoContent'), toggleSidebarBtn:$('toggleSidebarBtn'),
  toolSelectBtn:$('toolSelectBtn'), toolPanBtn:$('toolPanBtn'), addTextBtn:$('addTextBtn'), addFolderBtn:$('addFolderBtn'), scanFolderBtn:$('scanFolderBtn'),
  connectBtn:$('connectBtn'), groupSelectedBtn:$('groupSelectedBtn'), deleteBtn:$('deleteBtn'), undoBtn:$('undoBtn'), redoBtn:$('redoBtn'), themeBtn:$('themeBtn'), gridBtn:$('gridBtn'), fitViewBtn:$('fitViewBtn'), perfBtn:$('perfBtn'),
  breadcrumbBar:$('breadcrumbBar'), folderPathBar:$('folderPathBar'), canvasShell:$('canvasShell'), canvasViewport:$('canvasViewport'), connectionCanvas:$('connectionCanvas'), canvasWorld:$('canvasWorld'), connectionLayer:$('connectionLayer'), groupLayer:$('groupLayer'), nodeLayer:$('nodeLayer'), selectionBox:$('selectionBox'),
  miniMapPanel:$('miniMapPanel'), miniMapHeader:$('miniMapHeader'), miniMapContent:$('miniMapContent'), miniMapLines:$('miniMapLines'), miniMapToggleBtn:$('miniMapToggleBtn'), miniMapFloatBtn:$('miniMapFloatBtn'), perfPanel:$('perfPanel'), perfHeader:$('perfHeader'), perfContent:$('perfContent'), perfResetBtn:$('perfResetBtn'), perfCloseBtn:$('perfCloseBtn'), toastContainer:$('toastContainer'), menuLayer:$('menuLayer'), modalLayer:$('modalLayer')
};

const state = {
  currentProject:null, currentCanvas:null, currentCanvasId:'canvas_main', assets:new Map(), canvasStack:[{canvas_id:'canvas_main',title:'主画布'}],
  viewport:{x:0,y:0,scale:1}, tool:'select', selectedIds:new Set(), focusNodeId:null, focusCounter:0, selectedConnectionId:null, hoveredConnectionId:null, activeGroupId:null,
  isPanning:false, panStart:null, spaceDown:false, selecting:null, draggingNodes:null, resizingNode:null, connecting:null, tempConnectionPath:null,
  draggingGroup:null, resizingCollapsedGroup:null, draggingBack:null, draggingMiniMap:false, saveTimer:null, miniMapTransform:null, miniMapDragTransform:null,
  history:{undo:[],redo:[],applying:false,lastKey:''},
  perf:{enabled:false,installed:false,startedAt:0,lastPanelAt:0,frameLast:0,frameCount:0,fps:0,lastFrameMs:0,maxFrameMs:0,metrics:{},counts:{},totals:{}},
  connectionHitCache:{dirty:true,items:[],buildMs:0,builtAt:0}, connectionHover:{pending:false,x:0,y:0}, connectionCanvas:{raf:0,lastDrawMs:0},
  viewportInteractionTimer:null, fitAnim:null, miniMapThrottleTimer:null, miniMapLastAt:0
};

function toast(msg,type='normal',ms=2600){ const d=document.createElement('div'); d.className=`toast ${type}`; d.textContent=msg; el.toastContainer.appendChild(d); setTimeout(()=>{d.style.opacity='0';d.style.transition='opacity .22s';setTimeout(()=>d.remove(),240)},ms); }
function status(msg,type='normal'){ el.saveStatus.textContent=msg; el.saveStatus.style.color= type==='error'?'#ff7777':type==='saving'?'#ffd166':'#9acd32'; }
function clearMenus(){ el.menuLayer.innerHTML=''; }
function positionFloatingElement(m,x,y,opt={}){
  const pad=opt.pad??12;
  m.style.maxHeight='';
  m.style.overflowY='';
  m.style.left='0px';
  m.style.top='0px';
  const rect=m.getBoundingClientRect();
  let w=rect.width||220, h=rect.height||120;
  const maxH=Math.max(120, window.innerHeight-pad*2);
  if(h>maxH){
    m.style.maxHeight=maxH+'px';
    m.style.overflowY='auto';
    h=maxH;
  }
  let left=x, top=y;
  if(left+w+pad>window.innerWidth) left=x-w;
  if(top+h+pad>window.innerHeight) top=y-h;
  left=clamp(left,pad,Math.max(pad,window.innerWidth-w-pad));
  top=clamp(top,pad,Math.max(pad,window.innerHeight-h-pad));
  m.style.left=left+'px';
  m.style.top=top+'px';
}
function showMenu(x,y,title,items,opt={}){
  const level=opt.level??0;
  if(!opt.child) clearMenus();
  else {
    [...el.menuLayer.querySelectorAll('.float-menu')].forEach(m=>{
      if((+m.dataset.level||0)>=level) m.remove();
    });
  }

  const m=document.createElement('div');
  m.className='float-menu blender-menu'+(opt.compact?' compact':'');
  m.dataset.level=String(level);

  const rows=(items||[]).map((it,i)=>{
    if(it.separator) return `<div class="menu-separator"></div>`;
    const cls=`menu-item ${it.disabled?'disabled':''} ${it.danger?'danger':''} ${it.submenu?'has-submenu':''}`;
    const hot=it.hotkey?`<span class="menu-hotkey">${esc(it.hotkey)}</span>`:'';
    const arrow=it.submenu?`<span class="menu-arrow">›</span>`:'';
    const tip=it.tip?` title="${esc(it.tip)}"`:'';
    return `<div class="${cls}" data-i="${i}"${tip}><span class="menu-label">${esc(it.label||'')}</span>${hot}${arrow}</div>`;
  }).join('');

  m.innerHTML=`${title?`<div class="menu-title">${esc(title)}</div>`:''}${rows}`;
  m.addEventListener('pointerdown',e=>e.stopPropagation());

  let closeTimer=null;
  const scheduleClose=()=>{
    clearTimeout(closeTimer);
    closeTimer=setTimeout(()=>{
      if(![...el.menuLayer.querySelectorAll('.float-menu')].some(mm=>mm.matches(':hover'))) clearMenus();
    },260);
  };
  const cancelClose=()=>clearTimeout(closeTimer);
  m.addEventListener('mouseenter',cancelClose);
  m.addEventListener('mouseleave',scheduleClose);

  m.querySelectorAll('.menu-item').forEach(it=>{
    const item=items[+it.dataset.i];
    if(!item || item.disabled) return;

    const openSub=()=>{
      if(!item.submenu) return;
      const r=it.getBoundingClientRect();
      item.submenu(r.right+6,r.top,true,level+1);
    };
    if(item.submenu){
      it.addEventListener('mouseenter',openSub);
    }
    it.addEventListener('pointerdown',e=>{
      e.preventDefault();
      e.stopPropagation();
      if(item.submenu){ openSub(); return; }
      clearMenus();
      setTimeout(()=>item.action?.(),0);
    });
  });

  el.menuLayer.appendChild(m);
  positionFloatingElement(m,x,y,{pad:10});
  setTimeout(()=>{
    const close=e=>{
      if(!el.menuLayer.contains(e.target)){
        clearMenus();
        window.removeEventListener('pointerdown',close);
      }
    };
    window.addEventListener('pointerdown',close);
  },0);
}
function modal({title,html,inputValue='',inputPlaceholder='',buttons}){ return new Promise(res=>{ el.modalLayer.style.display='grid'; const has=inputPlaceholder!==null; el.modalLayer.innerHTML=`<div class="modal"><h3>${esc(title)}</h3><div>${html||''}</div>${has?`<input id="modalInput" value="${esc(inputValue)}" placeholder="${esc(inputPlaceholder)}"/>`:''}<div class="modal-actions">${buttons.map((b,i)=>`<button data-i="${i}" class="${b.primary?'primary':''} ${b.danger?'danger':''}">${esc(b.text)}</button>`).join('')}</div></div>`; const input=$('modalInput'); if(input)setTimeout(()=>{input.focus();input.select()},20); el.modalLayer.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{const b=buttons[+btn.dataset.i]; const value=input?input.value:undefined; el.modalLayer.style.display='none'; el.modalLayer.innerHTML=''; res({action:b.action,value});}); }); }
function ensure(){ if(!state.currentProject||!state.currentCanvas){toast('请先创建或打开项目','warn');return false} return true; }
function editing(t){ return t instanceof Element && (t.closest('input')||t.closest('textarea')||t.closest('[contenteditable="true"]')); }


function interactionBusyForViewport(){
  return Boolean(state.draggingNodes || state.resizingNode || state.connecting || state.selecting || state.draggingGroup || state.resizingCollapsedGroup || state.draggingBack || state.draggingMiniMap);
}
function denseConnectionMode(){
  return (state.currentCanvas?.connections?.length || 0) >= 120;
}
function updateConnectionDensityClass(){
  const dense=denseConnectionMode();
  el.canvasViewport?.classList.toggle('connection-dense', dense);
  el.canvasShell?.classList.toggle('connection-dense', dense);
}
function beginViewportInteraction(reason='viewport', holdMs=180){
  if(!el.canvasViewport)return;
  el.canvasViewport.classList.add('viewport-interacting');
  el.canvasShell?.classList.add('viewport-interacting');
  setHoveredConnection(null);
  clearTimeout(state.viewportInteractionTimer);
  state.viewportInteractionTimer=setTimeout(()=>endViewportInteraction(),holdMs);
}
function endViewportInteraction(){
  clearTimeout(state.viewportInteractionTimer);
  state.viewportInteractionTimer=null;
  el.canvasViewport?.classList.remove('viewport-interacting');
  el.canvasShell?.classList.remove('viewport-interacting');
}
function continuousConnectionHoverEnabled(){
  // 密集连接线状态下，连续 hover 命中检测会拖慢鼠标扫过、缩放和平移；右键/双击仍然会做按需命中。
  return !denseConnectionMode();
}
function updateGridBackground(){
  if(!el.canvasShell) return;
  const th=state.currentProject?.settings?.theme||{mode:'light',grid:'square'};
  const base=th.grid==='dot'?24:32;
  const s=clamp(base*(state.viewport?.scale||1),4,240);
  const x=((state.viewport?.x||0)%s+s)%s;
  const y=((state.viewport?.y||0)%s+s)%s;
  el.canvasShell.style.backgroundSize=`${s}px ${s}px`;
  el.canvasShell.style.backgroundPosition=`${x}px ${y}px`;
}
function ensureCanvasTitleOverlay(){
  let d=document.getElementById('canvasTitleOverlay');
  if(!d){d=document.createElement('div'); d.id='canvasTitleOverlay'; el.canvasShell.appendChild(d);}
  d.textContent=state.currentCanvas?.title||'主画布';
}
function cancelTransientInteractions(reason=''){
  if(state.isPanning) endPan();
  if(state.draggingNodes) endDrag();
  if(state.resizingNode) endResize();
  if(state.selecting){state.selecting=null; updateSelectionBox();}
  if(state.connecting) cleanupConnector();
  if(state.draggingGroup) endGroupDrag();
  if(state.draggingBack) endBackDrag();
  if(state.resizingCollapsedGroup) endCollapsedGroupResize();
  if(state.draggingMiniMap) endMiniMap();
}

function center(){ const r=el.canvasViewport.getBoundingClientRect(); state.viewport={x:r.width/2-WORLD_CENTER,y:r.height/2-WORLD_CENTER,scale:1}; }

function applyViewport(){
  const v=state.viewport;
  el.canvasWorld.style.transform=`translate(${v.x}px,${v.y}px) scale(${v.scale})`;
  el.canvasWorld.style.setProperty('--inv-scale', String(1 / Math.max(0.001, v.scale)));
  updateGridBackground();
  scheduleConnectionCanvasDraw();
  updateMiniMapThrottled();
}
function clientToWorld(x,y){ const r=el.canvasViewport.getBoundingClientRect(); return {x:(x-r.left-state.viewport.x)/state.viewport.scale,y:(y-r.top-state.viewport.y)/state.viewport.scale}; }
function worldToClient(x,y){ const r=el.canvasViewport.getBoundingClientRect(); return {x:r.left+state.viewport.x+x*state.viewport.scale,y:r.top+state.viewport.y+y*state.viewport.scale}; }

function worldToViewportPoint(p){ return {x:state.viewport.x+p.x*state.viewport.scale, y:state.viewport.y+p.y*state.viewport.scale}; }
function ensureConnectionCanvasSize(){
  const canvas=el.connectionCanvas;
  if(!canvas||!el.canvasViewport) return null;
  const r=el.canvasViewport.getBoundingClientRect();
  const dpr=Math.max(1, Math.min(2.5, window.devicePixelRatio||1));
  const w=Math.max(1, Math.round(r.width*dpr));
  const h=Math.max(1, Math.round(r.height*dpr));
  if(canvas.width!==w || canvas.height!==h){
    canvas.width=w; canvas.height=h;
    canvas.style.width=Math.round(r.width)+'px';
    canvas.style.height=Math.round(r.height)+'px';
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  return {canvas,ctx,width:r.width,height:r.height,dpr};
}
function bezierDataForConnectionGeometry(g){
  // 与 SVG 命中路径使用同一套世界坐标曲线公式，避免 Canvas 可见线和点击命中线错位。
  if(!g) return null;
  const p1=g.p1, p2=g.p2;
  const dist=Math.hypot(p2.x-p1.x,p2.y-p1.y);
  const dxRaw=Math.abs(p2.x-p1.x);
  if(dist < 90) return {line:true,p1,p2,c1:p1,c2:p2,world:g};
  let dx=Math.min(180, Math.max(24, dxRaw*.38));
  if(dist < 220) dx=Math.min(dx,48);
  if(p1.side==='top'||p1.side==='bottom'||p2.side==='top'||p2.side==='bottom'){
    let dy=Math.min(160, Math.max(24, Math.abs(p2.y-p1.y)*.36));
    if(dist < 220) dy=Math.min(dy,48);
    const cy1=p1.side==='bottom'?p1.y+dy:p1.side==='top'?p1.y-dy:p1.y;
    const cy2=p2.side==='top'?p2.y-dy:p2.side==='bottom'?p2.y+dy:p2.y;
    return {line:false,p1,p2,c1:{x:p1.x,y:cy1},c2:{x:p2.x,y:cy2},world:g};
  }
  const c1={x:p1.side==='right'?p1.x+dx:p1.side==='left'?p1.x-dx:p1.x,y:p1.y};
  const c2={x:p2.side==='left'?p2.x-dx:p2.side==='right'?p2.x+dx:p2.x,y:p2.y};
  return {line:false,p1,p2,c1,c2,world:g};
}
function canvasCurvePointsForConnection(c){
  const g=connectionGeometry(c);
  const b=bezierDataForConnectionGeometry(g);
  if(!b) return null;
  return {line:b.line,p1:worldToViewportPoint(b.p1),p2:worldToViewportPoint(b.p2),c1:worldToViewportPoint(b.c1),c2:worldToViewportPoint(b.c2),world:g};
}
function connectionTouchesSelection(c){
  if(!c) return false;
  if(state.selectedIds?.has(c.from)||state.selectedIds?.has(c.to)) return true;
  if(state.activeGroupId && (c.from==='group:'+state.activeGroupId || c.to==='group:'+state.activeGroupId)) return true;
  return false;
}
function drawConnectionCanvas(){
  const setup=ensureConnectionCanvasSize();
  if(!setup) return;
  const {ctx,width,height}=setup;
  const t=perfNow();
  ctx.clearRect(0,0,width,height);
  if(!state.currentCanvas){ perfRecord('drawConnectionCanvas', perfNow()-t); return; }
  const pad=420;
  const dense=denseConnectionMode();
  const draw=(pts,opt={})=>{
    const minX=Math.min(pts.p1.x,pts.p2.x,pts.c1.x,pts.c2.x), maxX=Math.max(pts.p1.x,pts.p2.x,pts.c1.x,pts.c2.x);
    const minY=Math.min(pts.p1.y,pts.p2.y,pts.c1.y,pts.c2.y), maxY=Math.max(pts.p1.y,pts.p2.y,pts.c1.y,pts.c2.y);
    if(maxX<-pad||minX>width+pad||maxY<-pad||minY>height+pad) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts.p1.x,pts.p1.y);
    if(pts.line) ctx.lineTo(pts.p2.x,pts.p2.y);
    else ctx.bezierCurveTo(pts.c1.x,pts.c1.y,pts.c2.x,pts.c2.y,pts.p2.x,pts.p2.y);
    ctx.lineCap='round';
    ctx.lineJoin='round';
    ctx.strokeStyle=opt.stroke||'rgba(55,68,86,.34)';
    ctx.lineWidth=opt.width||1.25;
    ctx.globalAlpha=opt.alpha??1;
    if(opt.dash) ctx.setLineDash(opt.dash);
    if(opt.shadow){ctx.shadowColor=opt.shadow;ctx.shadowBlur=6;}
    ctx.stroke();
    ctx.restore();
  };
  const back=backNodeInfo();
  if(back){
    const hidden=collapsedNodeIds();
    const first=(state.currentCanvas?.nodes||[]).find(n=>!hidden.has(n.node_id));
    if(first){
      const p1={x:back.x+back.width,y:back.y+back.height/2,side:'right'},p2={x:first.x,y:first.y+first.height/2,side:'left'};
      const dist=Math.abs(p2.x-p1.x)+Math.abs(p2.y-p1.y);
      const dx=Math.min(260, Math.max(42, Math.abs((p2.x-p1.x)*state.viewport.scale)*.42));
      const pts={p1:worldToViewportPoint(p1),p2:worldToViewportPoint(p2)};
      pts.c1={x:pts.p1.x+dx,y:pts.p1.y}; pts.c2={x:pts.p2.x-dx,y:pts.p2.y};
      draw(pts,{stroke:'rgba(79,140,255,.55)',width:2,dash:[9,7]});
    }
  }
  const connections=state.currentCanvas.connections||[];
  const relatedCount=connections.reduce((n,c)=>n+(connectionTouchesSelection(c)?1:0),0);
  const denseRelated=dense && relatedCount>48;
  for(const c of connections){
    const pts=canvasCurvePointsForConnection(c);
    if(!pts) continue;
    const isSelected=state.selectedConnectionId===c.connection_id;
    const isHovered=state.hoveredConnectionId===c.connection_id;
    const isRelated=connectionTouchesSelection(c);
    let stroke=c.color || 'rgba(54,68,86,.30)';
    let widthLine=dense?1.05:1.35;
    let alpha=dense?.58:.78;
    let shadow=null;
    if(isRelated){
      // 选中文件夹这类“海量相关线”时，不再把 180 条线全部加粗染深，避免画面被黑/蓝线淹没。
      stroke=denseRelated?'rgba(48,102,188,.24)':'rgba(48,105,210,.62)';
      widthLine=denseRelated?1.12:1.75;
      alpha=denseRelated?.72:.92;
    }
    if(isHovered){ stroke='#4f8cff'; widthLine=2.4; alpha=1; }
    if(isSelected){ stroke='#ff9c3a'; widthLine=3.0; alpha=1; shadow='rgba(255,156,58,.35)'; }
    draw(pts,{stroke,width:widthLine,alpha,shadow});
  }
  state.connectionCanvas.lastDrawMs=perfNow()-t;
  perfRecord('drawConnectionCanvas', state.connectionCanvas.lastDrawMs);
}
function scheduleConnectionCanvasDraw(){
  if(!state.connectionCanvas) return;
  if(state.connectionCanvas.raf) return;
  state.connectionCanvas.raf=requestAnimationFrame(()=>{
    state.connectionCanvas.raf=0;
    drawConnectionCanvas();
  });
}
function currentViewportCenter(){ const r=el.canvasViewport.getBoundingClientRect(); return clientToWorld(r.left+r.width/2,r.top+r.height/2); }
function rectFromItems(items,pad=0){
  const rects=(items||[]).filter(r=>r && isFinite(r.x) && isFinite(r.y) && isFinite(r.width) && isFinite(r.height) && r.width>0 && r.height>0);
  if(!rects.length) return null;
  const x1=Math.min(...rects.map(r=>r.x));
  const y1=Math.min(...rects.map(r=>r.y));
  const x2=Math.max(...rects.map(r=>r.x+r.width));
  const y2=Math.max(...rects.map(r=>r.y+r.height));
  return {x:x1-pad,y:y1-pad,width:Math.max(1,x2-x1+pad*2),height:Math.max(1,y2-y1+pad*2)};
}
function connectionRect(c,pad=80){
  const geo=connectionGeometry(c);
  if(!geo) return null;
  return rectFromItems([
    {x:geo.p1.x,y:geo.p1.y,width:1,height:1},
    {x:geo.p2.x,y:geo.p2.y,width:1,height:1}
  ],pad);
}
function selectedContentRect(){
  const rects=[];
  for(const id of state.selectedIds||[]){
    const n=findNode(id);
    if(n) rects.push({x:n.x,y:n.y,width:n.width,height:n.height});
  }
  if(rects.length) return {rect:rectFromItems(rects,80), mode:rects.length===1?'single':'selection'};

  if(state.activeGroupId){
    const g=findGroup(state.activeGroupId);
    const gr=groupRectForDisplay(g);
    if(gr) return {rect:rectFromItems([gr],90), mode:'group'};
  }

  if(state.selectedConnectionId){
    const c=(state.currentCanvas?.connections||[]).find(x=>x.connection_id===state.selectedConnectionId);
    const cr=connectionRect(c,120);
    if(cr) return {rect:cr, mode:'connection'};
  }
  return null;
}
function allContentRect(){
  if(!state.currentCanvas) return null;
  const hidden=collapsedNodeIds();
  const rects=[];
  for(const n of state.currentCanvas.nodes||[]){
    if(hidden.has(n.node_id)) continue;
    rects.push({x:n.x,y:n.y,width:n.width,height:n.height});
  }
  for(const g of state.currentCanvas.groups||[]){
    const gr=groupRectForDisplay(g);
    if(gr) rects.push(gr);
  }
  const back=getReturnNodeInfo?.();
  if(back) rects.push({x:back.x,y:back.y,width:back.width,height:back.height});
  return rectFromItems(rects,140);
}
function animateViewportTo(target,opt={}){
  if(!target)return false;
  if(state.fitAnim){state.fitAnim.cancelled=true; state.fitAnim=null;}
  const start={...state.viewport};
  const duration=opt.animate===false?0:(opt.duration??280);
  if(duration<=0){
    state.viewport={...target};
    applyViewport();
    renderBackNode();
    updateMiniMap();
    scheduleSave(false);
    return true;
  }
  const anim={cancelled:false,startAt:perfNow()};
  state.fitAnim=anim;
  beginViewportInteraction('fit', duration+90);
  const ease=t=>1-Math.pow(1-t,3);
  const step=()=>{
    if(anim.cancelled)return;
    const t=clamp((perfNow()-anim.startAt)/duration,0,1);
    const k=ease(t);
    state.viewport={
      x:start.x+(target.x-start.x)*k,
      y:start.y+(target.y-start.y)*k,
      scale:start.scale+(target.scale-start.scale)*k
    };
    applyViewport();
    renderBackNode();
    if(t<1){requestAnimationFrame(step);return;}
    state.viewport={...target};
    applyViewport();
    renderBackNode();
    updateMiniMap();
    scheduleSave(false);
    state.fitAnim=null;
  };
  requestAnimationFrame(step);
  return true;
}
function applyViewportToRect(rect,opt={}){
  if(!rect) return false;
  const view=el.canvasViewport.getBoundingClientRect();
  const vw=Math.max(100,view.width), vh=Math.max(100,view.height);
  const fill=opt.fill ?? 0.82;
  const minScale=opt.minScale ?? 0.06;
  const maxScale=opt.maxScale ?? 1.75;
  const scale=clamp(Math.min((vw*fill)/Math.max(1,rect.width),(vh*fill)/Math.max(1,rect.height)),minScale,maxScale);
  const cx=rect.x+rect.width/2, cy=rect.y+rect.height/2;
  return animateViewportTo({x:vw/2-cx*scale,y:vh/2-cy*scale,scale},{animate:opt.animate!==false,duration:opt.duration??280});
}
function fitView(){
  if(!ensure()) return;
  const selected=selectedContentRect();
  if(selected?.rect){
    const isSingle=selected.mode==='single';
    const isConn=selected.mode==='connection';
    applyViewportToRect(selected.rect,{
      fill:isSingle?0.62:(isConn?0.70:0.82),
      maxScale:isSingle?1.75:1.35,
      minScale:0.06
    });
    status(isSingle?'已对焦选中节点':'已适配选中内容');
    return;
  }
  const all=allContentRect();
  if(all){
    applyViewportToRect(all,{fill:0.82,maxScale:1.0,minScale:0.04});
    status('已适配全部内容');
    return;
  }
  const r=el.canvasViewport.getBoundingClientRect();
  animateViewportTo({x:r.width/2-WORLD_CENTER,y:r.height/2-WORLD_CENTER,scale:1},{duration:280});
  status('已回到画布中心');
}
function setTool(t){ state.tool=t; el.toolSelectBtn.classList.toggle('active',t==='select'); el.toolPanBtn.classList.toggle('active',t==='pan'); el.canvasViewport.classList.toggle('pan-mode',t==='pan'||state.spaceDown); }

function applyTheme(){
  const th=state.currentProject?.settings?.theme||{mode:'light',grid:'square'};
  el.canvasShell.classList.toggle('theme-dark',th.mode==='dark');
  el.canvasShell.classList.toggle('grid-dot',th.grid==='dot');
  document.body.classList.toggle('dark-ui',th.mode==='dark');
  el.themeBtn.textContent=th.mode==='dark'?'浅色':'深色';
  el.gridBtn.textContent=th.grid==='dot'?'矩形网格':'点状网格';
  updateGridBackground();
}
// v2.9.2：以 v2.8.15 稳定锚点为基础的新主线；Ctrl+Z 只记录内容编辑，不记录视角变化。
function snapshot(){
  if(!state.currentCanvas)return null;
  return JSON.parse(JSON.stringify({
    nodes:state.currentCanvas.nodes||[],
    connections:state.currentCanvas.connections||[],
    groups:state.currentCanvas.groups||[],
    return_node:state.currentCanvas.return_node||null
  }));
}
function snapKey(s){ return JSON.stringify(s||{}); }
function pushHistory(){ if(state.history.applying||!state.currentCanvas)return; const s=snapshot(); const k=snapKey(s); if(k===state.history.lastKey)return; state.history.undo.push(s); if(state.history.undo.length>80)state.history.undo.shift(); state.history.redo=[]; state.history.lastKey=k; updateHistoryButtons(); }
function resetHistory(){ state.history={undo:[],redo:[],applying:false,lastKey:''}; pushHistory(); }
function restoreSnapshot(s){ if(!s||!state.currentCanvas)return; state.history.applying=true; state.currentCanvas.nodes=JSON.parse(JSON.stringify(s.nodes||[])); state.currentCanvas.connections=JSON.parse(JSON.stringify(s.connections||[])); state.currentCanvas.groups=JSON.parse(JSON.stringify(s.groups||[])); state.currentCanvas.return_node=s.return_node?JSON.parse(JSON.stringify(s.return_node)):null; state.selectedIds.clear(); state.selectedConnectionId=null; renderCanvas(); scheduleSave(false); state.history.lastKey=snapKey(snapshot()); setTimeout(()=>state.history.applying=false,0); updateHistoryButtons(); }
function undo(){ if(state.history.undo.length<=1){toast('没有可撤销的操作','warn',1200);return} const cur=state.history.undo.pop(); state.history.redo.push(cur); restoreSnapshot(state.history.undo[state.history.undo.length-1]); toast('已撤销','success',900); }
function redo(){ if(!state.history.redo.length){toast('没有可重做的操作','warn',1200);return} const s=state.history.redo.pop(); state.history.undo.push(s); restoreSnapshot(s); toast('已重做','success',900); }
function updateHistoryButtons(){ el.undoBtn?.classList.toggle('history-disabled',state.history.undo.length<=1); el.redoBtn?.classList.toggle('history-disabled',!state.history.redo.length); }

async function loadProjects(){ try{ const d=await api.get('/api/projects'); renderProjects(d.projects||[]); return d.projects||[];}catch(e){toast('最近项目加载失败：'+e.message,'error');return[]} }
function renderProjects(ps){ el.projectList.innerHTML=ps.length?'':'<div style="color:#888;font-size:12px;">暂无最近项目</div>'; ps.forEach(p=>{const d=document.createElement('div'); d.className='project-item'+(p.exists?'':' missing'); d.innerHTML=`<div class="project-name">${esc(p.name||'未命名')}</div><div class="project-path">${esc(p.project_path||'')}</div>`; d.onclick=()=>openProjectById(p.project_id); el.projectList.appendChild(d);}); }
async function openProjectById(id){ try{ const d=await api.get(`/api/projects/${id}`); await setProject(d.project);}catch(e){toast('打开失败：'+e.message,'error')} }
async function setProject(p){ if(state.currentProject&&state.currentCanvas)await saveCanvas(); state.currentProject=p; localStorage.setItem('foldergraph_last_project_id',p.project_id); el.currentProject.innerHTML=`<b>${esc(p.name)}</b><div style="margin-top:6px;color:#aaa;overflow-wrap:anywhere;">${esc(p.project_path)}</div>`; state.canvasStack=[{canvas_id:'canvas_main',title:'主画布'}]; await loadCanvas('canvas_main',{skipSave:true}); applyTheme(); toast('项目已打开：'+p.name,'success'); }
async function createProject(){ const name=el.projectName.value.trim(); if(!name){toast('请先输入项目名称','warn');return} try{const d=await api.post('/api/projects',{name,base_path:el.projectBasePath.value.trim()}); await setProject(d.project); await loadProjects();}catch(e){toast('创建失败：'+e.message,'error')} }
async function openByPath(){ const p=el.openProjectPath.value.trim(); if(!p){toast('请先输入文件夹路径','warn');return} try{const d=await api.post('/api/projects/open',{project_path:p}); await setProject(d.project); await loadProjects();}catch(e){toast('打开失败：'+e.message,'error')} }
async function chooseFolderInto(input){ try{const d=await api.get('/api/dialog/select-folder'); if(d.path) input.value=d.path;}catch(e){toast('选择路径失败：'+e.message,'error')} }
async function chooseFilePath(){ const d=await api.get('/api/dialog/select-file'); return d.path||''; }
async function autoOpen(ps){ const last=localStorage.getItem('foldergraph_last_project_id'); const p=ps.find(x=>x.exists&&x.project_id===last)||ps.find(x=>x.exists); if(p) await openProjectById(p.project_id); }

async function loadCanvas(id,options={}){ if(!state.currentProject)return; if(!options.skipSave)await saveCanvas(); const d=await api.get(`/api/projects/${state.currentProject.project_id}/canvas/${id}`); state.currentCanvas=d.canvas; state.currentCanvasId=id; state.currentCanvas.project_id=state.currentProject.project_id; state.currentCanvas.nodes ||= []; state.currentCanvas.connections ||= []; state.currentCanvas.groups ||= []; state.assets=new Map((d.assets||[]).map(a=>[a.asset_id,a])); state.viewport=d.canvas.viewport||{x:0,y:0,scale:1}; if(Math.abs(state.viewport.x)<5&&Math.abs(state.viewport.y)<5&&!state.currentCanvas.nodes.length){center(); state.currentCanvas.viewport={...state.viewport};} state.selectedIds.clear(); state.selectedConnectionId=null; applyViewport(); renderCanvas(); renderBreadcrumbs(); renderFolderPath(); updateFolderInfoPanel(); resetHistory(); status('已打开画布'); }
function scheduleSave(record=true){ if(!state.currentProject||!state.currentCanvas)return; if(record)pushHistory(); clearTimeout(state.saveTimer); status('等待自动保存…','saving'); state.saveTimer=setTimeout(saveCanvas,450); }
async function saveCanvas(){ if(!state.currentProject||!state.currentCanvas)return; try{ state.currentCanvas.viewport={...state.viewport}; state.currentCanvas.project_id=state.currentProject.project_id; await api.put(`/api/projects/${state.currentProject.project_id}/canvas/${state.currentCanvasId}`,{canvas:state.currentCanvas}); status('已保存'); }catch(e){status('保存失败：'+e.message,'error'); toast('保存失败：'+e.message,'error')} }
function renderBreadcrumbs(){ el.breadcrumbBar.innerHTML=''; state.canvasStack.forEach((it,i)=>{ if(i){const s=document.createElement('span');s.className='breadcrumb-sep';s.textContent='/';el.breadcrumbBar.appendChild(s)} const b=document.createElement('button'); b.className='breadcrumb-item'; b.textContent=it.title; b.onclick=async()=>{state.canvasStack=state.canvasStack.slice(0,i+1); await loadCanvas(it.canvas_id)}; el.breadcrumbBar.appendChild(b); }); }
function getCurrentRealPathText(){ const root=state.currentProject?.project_path||''; const p=state.currentCanvas?.folder_path||''; return p?`${root}\\${p.replaceAll('/', '\\')}`:root; }
function renderFolderPath(){ el.folderPathBar.textContent='当前真实路径：'+(state.currentProject?getCurrentRealPathText():'未打开项目'); }
function updateFolderInfoPanel(){ if(!el.folderInfoContent)return; if(!state.currentProject||!state.currentCanvas){el.folderInfoContent.innerHTML='未打开项目';return} const ns=state.currentCanvas.nodes||[], gs=state.currentCanvas.groups||[], cs=state.currentCanvas.connections||[]; const folders=ns.filter(n=>n.type==='folder').length, libs=ns.filter(n=>n.type==='library').length, assets=ns.filter(n=>n.asset_id).length, texts=ns.filter(n=>n.type==='text').length; const src=gs.filter(g=>(g.kind||(g.source_path?'source':'canvas'))==='source').length, cg=gs.length-src; el.folderInfoContent.innerHTML=`<div class="info-line"><span class="info-strong">${esc(state.currentCanvas.title||'当前层')}</span></div><div class="info-line">真实路径：${esc(getCurrentRealPathText())}</div><div class="info-line">节点：${ns.length}　文件夹：${folders}　素材：${assets}　文本：${texts}　素材库：${libs}</div><div class="info-line">分组：${gs.length}　结构组：${src}　画布组：${cg}</div><div class="info-line">连接线：${cs.length}</div><div class="info-line">提示：结构组来自真实文件夹扫描；画布组只影响画布整理。</div>`; }

function asset(id){ return state.assets.get(id); } function findNode(id){ return (state.currentCanvas?.nodes||[]).find(n=>n.node_id===id); } function findGroup(id){ return (state.currentCanvas?.groups||[]).find(g=>g.group_id===id); } function nextZ(){return (state.currentCanvas?.nodes||[]).reduce((m,n)=>Math.max(m,n.z_index||1),1)+1}

function nodeMinSize(n){
  const t=typeof n==='string'?n:(n?.type||'file');
  if(t==='folder') return {width:200,height:132};
  if(t==='library') return {width:320,height:220};
  if(t==='seq') return {width:92,height:92};
  if(t==='note'||t==='text') return {width:220,height:125};
  if(t==='video') return {width:180,height:120};
  if(t==='audio') return {width:260,height:130};
  if(t==='document') return {width:260,height:150};
  if(t==='image') return {width:130,height:96};
  return {width:140,height:90};
}
function clampNodeSize(n){
  const m=nodeMinSize(n);
  n.width=Math.max(n.width||m.width,m.width);
  n.height=Math.max(n.height||m.height,m.height);
  return n;
}

function fitSize(w,h,maxW,maxH,minW,minH){ const r=Math.max(minW/w,minH/h,Math.min(maxW/w,maxH/h)); return {width:Math.round(w*r),height:Math.round(h*r)+32}; }
function defaultSize(type,a){ if((type==='image'||type==='video')&&a?.dimensions?.width&&a?.dimensions?.height) return fitSize(a.dimensions.width,a.dimensions.height,type==='image'?360:420,type==='image'?280:290,type==='image'?180:220,type==='image'?120:140); if(type==='image')return{width:320,height:220}; if(type==='video')return{width:380,height:230}; if(type==='audio')return{width:380,height:170}; if(type==='document')return{width:340,height:220}; return{width:260,height:120}; }
function content(n,a){
  if(n.type==='folder')return `<div class="folder-content"><div><div class="big">📁</div><div>${esc(n.title||'文件夹')}</div></div></div>`;

  if(n.type==='library'){
    const c=n.type_counts||{}, ps=n.previews||[], total=n.file_count||0, shown=ps.length, rem=Math.max(0,total-shown);
    return `<div class="library-node-inner">
      <div class="library-title-row"><span>${esc(n.title||'素材库')}</span><span>${total} 个文件</span></div>
      <div class="library-grid">${ps.map(p=>`<div class="library-thumb">${p.asset_id?`<img src="/api/projects/${state.currentProject.project_id}/assets/${p.asset_id}/thumbnail" onerror="this.style.display='none'"/>`:''}</div>`).join('')}</div>
      <div class="library-meta-row">图 ${c.image||0} / 视频 ${c.video||0} / 音频 ${c.audio||0} / 文档 ${c.document||0} / 设计 ${c.design||0} / 3D ${c.model3d||0} / 代码 ${c.code||0} / 压缩 ${c.archive||0} / 字体 ${c.font||0} / 其他 ${c.file||0}<br>已显示 ${shown} / ${total}${rem?`，隐藏 ${rem}`:''}</div>
    </div>`;
  }

  if(n.type==='seq'){
    const style=n.seq_style||'circle';
    const label=n.seq_label||n.title||'001';
    const sub=n.seq_subtitle||'镜头';
    return `<div class="seq-content"><div class="seq-card seq-${esc(style)}"><div class="seq-label">${esc(label)}</div><div class="seq-sub">${esc(sub)}</div></div></div>`;
  }

  if(n.type==='note'){
    const txt=(n.content==='在这里写注释……'||n.content==='在这里写注释...')?'':(n.content||'');
    return `<div class="note-content note-${esc(n.note_style||'paper')}" contenteditable="true" data-placeholder="在这里写注释……" data-empty="${txt.trim()?'false':'true'}">${esc(txt)}</div>`;
  }

  if(n.type==='text'){
    const txt=(n.content==='在这里输入文案……'||n.content==='在这里输入文案...')?'':(n.content||'');
    return `<div class="text-content" contenteditable="true" data-placeholder="在这里输入文案……" data-empty="${txt.trim()?'false':'true'}">${esc(txt)}</div>`;
  }

  if(!a)return `<div class="file-icon"><div><div class="big">?</div><div>缺少素材</div></div></div>`;

  const contentUrl=`/api/projects/${state.currentProject.project_id}/assets/${a.asset_id}/content`;
  const thumbUrl=`/api/projects/${state.currentProject.project_id}/assets/${a.asset_id}/thumbnail`;
  if(a.type==='image')return `<img src="${thumbUrl}" draggable="false" data-asset-id="${esc(a.asset_id)}" data-lod="l1"/>`;
  if(a.type==='video')return `<video src="${contentUrl}" controls preload="metadata"></video>`;
  if(a.type==='audio')return `<div class="audio-content"><div class="big">♪</div><div>${esc(a.name)}</div><audio src="${contentUrl}" controls preload="metadata"></audio></div>`;
  if(a.type==='document')return `<div class="doc-content"><b>文档：</b>${esc(a.name)}<br>${esc(a.text_preview||'双击打开文件')}</div>`;
  return `<div class="file-icon"><div><div class="big">↗</div><div>${esc(a.name)}</div><div style="margin-top:6px;color:#777;font-size:12px;">双击打开</div></div></div>`;
}


function findParentGroupId(childId){
  return (state.currentCanvas?.groups||[]).find(g=>(g.child_group_ids||[]).includes(childId))?.group_id || null;
}
function groupAncestors(g){
  const out=[]; let cur=g;
  const seen=new Set();
  while(cur && !seen.has(cur.group_id)){
    seen.add(cur.group_id);
    const pid=findParentGroupId(cur.group_id);
    if(!pid) break;
    cur=findGroup(pid);
    if(cur) out.push(cur);
  }
  return out;
}
function isGroupDescendantOf(g, ancestorId){
  if(!g||!ancestorId) return false;
  return groupAncestors(g).some(a=>a.group_id===ancestorId);
}
function rootGroupOf(g){
  let cur=g, parent;
  const seen=new Set();
  while(cur && !seen.has(cur.group_id)){
    seen.add(cur.group_id);
    const pid=findParentGroupId(cur.group_id);
    if(!pid) break;
    parent=findGroup(pid);
    if(!parent) break;
    cur=parent;
  }
  return cur||g;
}
function ensureGroupZ(){
  const gs=state.currentCanvas?.groups||[];
  let i=1;
  for(const g of gs){
    if(typeof g.z_index!=='number') g.z_index=i*10;
    i++;
  }
}
function groupLayerBase(g){
  if(!g) return 0;
  // Blender-style：GROUP 是背景范围层。
  // 这里的 z-index 只控制组框之间的顺序，不再影响组内节点。
  const parentId=findParentGroupId(g.group_id);
  if(parentId){
    const p=findGroup(parentId);
    return groupLayerBase(p) + 50 + (g.z_index||0);
  }
  return 100 + (g.z_index||0)*10 + groupDepth(g);
}
function deepestGroupForNode(nodeId){
  const groups=(state.currentCanvas?.groups||[]).filter(g=>(g.node_ids||[]).includes(nodeId));
  if(!groups.length) return null;
  return groups.sort((a,b)=>groupDepth(b)-groupDepth(a))[0];
}
function isNodeInGroup(nodeId,g){ return !!g && (g.node_ids||[]).includes(nodeId); }


function focusNodeHard(id,opt={}){
  const n=findNode(id);
  const d=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);
  if(!n || !d) return;
  if(opt.exclusive!==false){
    state.selectedIds.clear();
    state.selectedIds.add(id);
  }
  state.focusNodeId=id;
  n._focus_order=++state.focusCounter;
  d.classList.toggle('selected', state.selectedIds.has(id));
  d.style.zIndex=nodeDisplayZ(n);
  // 最硬规则：当前操作节点直接进入 nodeLayer 末尾，避免浏览器绘制顺序或旧逻辑影响。
  el.nodeLayer.appendChild(d);
}

function bringNodeDomToFront(id){
  focusNodeHard(id,{exclusive:false});
}

function nodeDisplayZ(n){
  if(!n) return 3;
  const selected=state.selectedIds?.has(n.node_id);
  const dragging=!!state.draggingNodes?.starts?.some(s=>s.id===n.node_id);
  const focus=n._focus_order||0;
  if(dragging) return 990000 + focus;
  if(selected && state.focusNodeId===n.node_id) return 980000 + focus;
  if(selected) return 960000 + focus;
  const inGroup=!!deepestGroupForNode(n.node_id);
  const base=inGroup?200000:500000;
  return base + (n.z_index||0) + focus*0.01;
}
function renderSelectionOnly(){
  document.querySelectorAll('.node').forEach(d=>{
    const n=findNode(d.dataset.nodeId);
    const selected=state.selectedIds.has(d.dataset.nodeId);
    d.classList.toggle('selected', selected);
    if(n) d.style.zIndex=nodeDisplayZ(n);
  });
  const nodes=[...el.nodeLayer.querySelectorAll(':scope > .node')];
  nodes.sort((a,b)=>(parseFloat(a.style.zIndex)||0)-(parseFloat(b.style.zIndex)||0));
  for(const d of nodes) el.nodeLayer.appendChild(d);
  if(state.focusNodeId){
    const d=document.querySelector(`.node[data-node-id="${CSS.escape(state.focusNodeId)}"]`);
    if(d) el.nodeLayer.appendChild(d);
  }
}
function updateAllNodeZ(){
  document.querySelectorAll('.node').forEach(d=>{ const n=findNode(d.dataset.nodeId); if(n)d.style.zIndex=nodeDisplayZ(n); });
}
function groupPeers(id){
  const pid=findParentGroupId(id);
  const groups=state.currentCanvas?.groups||[];
  const peers=groups.filter(g=>findParentGroupId(g.group_id)===pid);
  peers.sort((a,b)=>(a.z_index||0)-(b.z_index||0));
  return peers;
}
function normalizePeerZ(peers){ peers.forEach((g,i)=>{g.z_index=(i+1)*10; g.updated_at=Date.now();}); }
function moveGroupLayer(id,mode,x=window.innerWidth-260,y=120){
  const g=findGroup(id); if(!g)return;
  const peers=groupPeers(id);
  let arr=peers.filter(Boolean);
  const idx=arr.findIndex(p=>p.group_id===id);
  if(idx<0)return;
  const item=arr.splice(idx,1)[0];
  if(mode==='top') arr.push(item);
  else if(mode==='bottom') arr.unshift(item);
  else if(mode==='up') arr.splice(Math.min(arr.length,idx+1),0,item);
  else if(mode==='down') arr.splice(Math.max(0,idx-1),0,item);
  normalizePeerZ(arr);
  state.activeGroupId=id;
  renderCanvas();
  showLayerHint(id,mode,x,y);
  scheduleSave();
}
function showLayerHint(id,mode,x,y){
  document.querySelectorAll('.layer-hint-panel').forEach(e=>e.remove());
  const g=findGroup(id); if(!g)return;
  const peers=groupPeers(id).slice().sort((a,b)=>(b.z_index||0)-(a.z_index||0));
  const idx=peers.findIndex(p=>p.group_id===id);
  const start=Math.max(0,idx-3), end=Math.min(peers.length,start+7);
  const view=peers.slice(start,end);
  const modeLabel={top:'已置于组顶层',bottom:'已置于组底层',up:'已上移一层',down:'已下移一层'}[mode]||'层级已调整';
  const m=document.createElement('div');
  m.className='layer-hint-panel';
  m.innerHTML=`<div class="layer-hint-title">${esc(modeLabel)}</div><div class="layer-hint-sub">顶层 ↑</div>${start>0?'<div class="layer-row muted">…</div>':''}${view.map(p=>`<div class="layer-row ${p.group_id===id?'current':''}"><span>${p.kind==='source'?'结构组':'画布组'}</span><b>${esc(p.title||'GROUP')}</b></div>`).join('')}${end<peers.length?'<div class="layer-row muted">…</div>':''}<div class="layer-hint-sub">↓ 底层</div><div class="layer-note">自由节点层固定在所有组上方</div>`;
  el.menuLayer.appendChild(m);
  positionFloatingElement(m,x,y,{pad:16});
  setTimeout(()=>{m.classList.add('fade-out'); setTimeout(()=>m.remove(),260);},2600);
}

function showGroupQuickMenu(id,anchor){
  const g=findGroup(id);
  if(!g)return;
  const r=anchor?.getBoundingClientRect?.() || {left:window.innerWidth/2, top:120, right:window.innerWidth/2, bottom:120};
  showMenu(r.right, r.top-8, g.title||'GROUP', [
    {label:g.collapsed?'展开':'折叠', action:()=>{g.collapsed=!g.collapsed; g.more_open=false; if(!g.collapsed)recomputeGroupBounds(g); g.updated_at=Date.now(); renderGroups(); applyCollapsedVisibility(); renderConnections(); updateMiniMap(); scheduleSave();}},
    {label:'重命名', hotkey:'F2', action:()=>renameGroup(id)},
    {separator:true},
    {label:'排列', submenu:(x,y,child,level)=>groupArrangeMenu(id,x,y,child,level)},
    {label:'颜色', submenu:(x,y,child,level)=>groupColorMenu(id,x,y,child,level)},
    {label:'层级', submenu:(x,y,child,level)=>groupLayerMenu(id,x,y,child,level)},
    {separator:true},
    {label:'解组', hotkey:'Ctrl Alt G', action:()=>ungroup(id)},
    {label:'删除', hotkey:'Delete', danger:true, action:()=>deleteGroup(id)}
  ],{compact:true});
}

function groupLayerMenu(id,x,y,child=false,level=1){
  showMenu(x,y,'组层级',[
    {label:'置于顶层',action:()=>moveGroupLayer(id,'top',x,y),tip:'只调整 GROUP 框层级，不影响节点。'},
    {label:'上移一层',action:()=>moveGroupLayer(id,'up',x,y)},
    {label:'下移一层',action:()=>moveGroupLayer(id,'down',x,y)},
    {label:'置于底层',action:()=>moveGroupLayer(id,'bottom',x,y)}
  ],{child,level,compact:true});
}

function renderCanvas(){
  ensureGroupZ();
  recomputeAllGroupBounds();
  renderGroups();
  renderNodes();
  renderBackNode();
  renderConnections();
  applyCollapsedVisibility();
  updateFolderInfoPanel();
  ensureCanvasTitleOverlay();
  const mark=document.querySelector('.origin-mark');
  if(mark) mark.textContent=state.currentCanvas?.title||'画布';
}
function renderNodes(){
  el.nodeLayer.innerHTML='';
  if(!state.currentCanvas)return;
  const hidden=collapsedNodeIds();

  for(const n of state.currentCanvas.nodes||[]){
    clampNodeSize(n);
    const a=n.asset_id?asset(n.asset_id):null;
    let badge='',bc='';
    if(n.type==='folder'){badge='文件夹';bc='folder'}
    else if(n.type==='library'){badge='素材库';bc='folder'}
    else if(n.type==='seq'){badge='序号';bc='text'}
    else if(n.type==='note'){badge='注释';bc='text'}
    else if(a){badge=a.source_mode==='managed'?'项目':'引用';bc=a.source_mode==='managed'?'managed':'reference'}
    else if(n.type==='text'){badge='文本';bc='text'}

    const d=document.createElement('div');
    d.className='node node-type-'+(n.type||'file')+(state.selectedIds.has(n.node_id)?' selected':'');
    d.dataset.nodeId=n.node_id;
    Object.assign(d.style,{
      left:n.x+'px',
      top:n.y+'px',
      width:n.width+'px',
      height:n.height+'px',
      zIndex:nodeDisplayZ(n),
      display:hidden.has(n.node_id)?'none':''
    });
    d.style.setProperty('--node-border', n.border_color || 'rgba(112,122,140,.42)');
    d.style.setProperty('--node-accent', n.border_color || '#4f8cff');

    d.innerHTML=`<div class="node-titlebar"><span class="badge ${bc}">${esc(badge)}</span><span class="node-title" title="${esc(n.title||'')}">${esc(n.title||'未命名节点')}</span></div><div class="node-content">${content(n,a)}</div><div class="connector-dot left"><span class="socket-visual"></span></div><div class="connector-dot right"><span class="socket-visual"></span></div><div class="resize-handle" aria-hidden="true"><svg viewBox="0 0 18 18" focusable="false"><path d="M4 14 H14 V4" /></svg></div>`;

    const mediaEl=d.querySelector('.node-content img,.node-content video');
    if(mediaEl && ['image','video'].includes(n.type)){
      const syncRatio=()=>{
        const w=mediaEl.naturalWidth||mediaEl.videoWidth||0;
        const h=mediaEl.naturalHeight||mediaEl.videoHeight||0;
        if(w>0&&h>0) n.media_ratio=w/h;
      };
      mediaEl.addEventListener(n.type==='video'?'loadedmetadata':'load',syncRatio,{once:true});
      syncRatio();
    }

    d.addEventListener('mousedown',e=>{
      if(e.button!==0)return;
      if(e.target.closest('.resize-handle')||e.target.closest('.connector-dot'))return;
      if(e.target.closest('video')||e.target.closest('audio'))return;
      state.selectedConnectionId=null;
      if(e.target.closest('.text-content,.note-content')){
        if(!state.selectedIds.has(n.node_id))selectOnly(n.node_id);
        renderSelectionOnly();
        renderConnections();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      nodeMouse(e,n.node_id);
      dragStart(e,n.node_id);
      renderConnections();
    });

    d.addEventListener('dblclick',e=>{
      if(e.target.closest('.text-content,.note-content'))return;
      e.stopPropagation();
      if(n.type==='folder')openFolder(n.node_id);
      else if(n.asset_id)openAsset(n.asset_id);
      else nodeMenu(n.node_id,e.clientX,e.clientY);
    });

    d.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation(); nodeMenu(n.node_id,e.clientX,e.clientY)});
    d.querySelector('.resize-handle').addEventListener('mousedown',e=>{e.stopPropagation(); resizeStart(e,n.node_id)});
    d.querySelectorAll('.connector-dot').forEach(dot=>dot.addEventListener('mousedown',e=>{e.preventDefault();e.stopPropagation(); startConnectorDrag(e,n.node_id,dot.classList.contains('left')?'left':'right')}));
    d.addEventListener('dragover',e=>{e.preventDefault();d.classList.add('selected')});
    d.addEventListener('dragleave',()=>{if(!state.selectedIds.has(n.node_id))d.classList.remove('selected')});
    d.addEventListener('drop',e=>{
      e.preventDefault();e.stopPropagation();
      const fs=[...e.dataTransfer.files||[]];
      if(!fs.length)return;
      const p=clientToWorld(e.clientX,e.clientY);
      if(n.type==='folder'){
        upload(fs,p,null,true,{targetFolderPath:targetFolderForNode(n),targetKind:'文件夹节点：'+(n.title||'文件夹')});
        return;
      }
      upload(fs,p,n.node_id,true,{targetFolderPath:state.currentCanvas?.folder_path||'',targetKind:'普通素材节点'});
    });

    const txt=d.querySelector('.text-content,.note-content');
    if(txt){
      const syncText=()=>{
        n.content=txt.innerText.replace(/\u00a0/g,' ');
        txt.dataset.empty=n.content.trim()?'false':'true';
        n.updated_at=Date.now();
        scheduleSave();
      };
      txt.addEventListener('input',syncText);
      txt.addEventListener('mousedown',e=>e.stopPropagation());
      txt.addEventListener('paste',e=>{
        e.preventDefault();
        const plain=(e.clipboardData||window.clipboardData).getData('text/plain');
        document.execCommand('insertText',false,plain);
        setTimeout(syncText,0);
      });
    }

    el.nodeLayer.appendChild(d);
  }
}
function selectOnly(id){
  state.selectedIds.clear();
  if(id){
    state.selectedIds.add(id);
    state.focusNodeId=id;
    const n=findNode(id);
    if(n) n._focus_order=++state.focusCounter;
  }else{
    state.focusNodeId=null;
  }
} function renderSelectionOnly(){document.querySelectorAll('.node').forEach(d=>d.classList.toggle('selected',state.selectedIds.has(d.dataset.nodeId)))}
function updateNodeDom(n){
  const d=document.querySelector(`.node[data-node-id="${CSS.escape(n.node_id)}"]`);
  if(d){d.style.left=n.x+'px';d.style.top=n.y+'px';d.style.width=n.width+'px';d.style.height=n.height+'px';d.style.zIndex=nodeDisplayZ(n)}
}
function nodeMouse(e,id){
  if(state.tool!=='select')return;
  state.activeGroupId=null;
  if(e.shiftKey){
    state.selectedIds.has(id)?state.selectedIds.delete(id):state.selectedIds.add(id);
    const n=findNode(id); if(n)n._focus_order=++state.focusCounter;
    state.focusNodeId=id;
    renderSelectionOnly();
    bringNodeDomToFront(id);
    return;
  }
  focusNodeHard(id,{exclusive:true});
  renderSelectionOnly();
  renderConnections();
}
function dragStart(e,id){
  if(state.tool!=='select')return;
  if(!state.selectedIds.has(id)) focusNodeHard(id,{exclusive:true});
  else focusNodeHard(id,{exclusive:false});
  const start=clientToWorld(e.clientX,e.clientY);
  state.draggingNodes={start,starts:[...state.selectedIds].map(sid=>{const n=findNode(sid);return n?{id:sid,x:n.x,y:n.y}:null}).filter(Boolean)};
  renderSelectionOnly();
}
function moveNodes(e){ if(!state.draggingNodes)return; const cur=clientToWorld(e.clientX,e.clientY),dx=cur.x-state.draggingNodes.start.x,dy=cur.y-state.draggingNodes.start.y; const moved=[]; for(const s of state.draggingNodes.starts){const n=findNode(s.id); if(!n)continue; n.x=s.x+dx;n.y=s.y+dy;n.updated_at=Date.now();moved.push(n.node_id);updateNodeDom(n)} recomputeGroupsForNodeIds(moved); markConnectionHitCacheDirty(); scheduleConnectionCanvasDraw(); updateMiniMapThrottled(); }
function endDrag(){
  if(!state.draggingNodes)return;
  const moved=state.draggingNodes.starts.map(s=>s.id);
  state.draggingNodes=null;
  recomputeGroupsForNodeIds(moved,{flash:true});
  renderSelectionOnly();
  renderConnections();
  updateMiniMap();
  scheduleSave();
}
function mediaAspectLockEnabled(n){
  return Boolean(n && ['image','video'].includes(n.type) && n.aspect_lock !== false);
}
function toggleMediaAspectLock(id){
  const n=findNode(id); if(!n || !['image','video'].includes(n.type))return;
  n.aspect_lock = !mediaAspectLockEnabled(n);
  n.updated_at=Date.now();
  scheduleSave();
  toast(n.aspect_lock?'已开启：锁定原图比例':'已关闭：可自由调整节点宽高','success',1200);
}
function mediaAspectRatio(n){
  if(!n || !['image','video'].includes(n.type)) return null;
  const a=n.asset_id?asset(n.asset_id):null;
  const w=Number(a?.dimensions?.width||0), h=Number(a?.dimensions?.height||0);
  if(w>0&&h>0) return w/h;
  if(Number(n.media_ratio)>0) return Number(n.media_ratio);
  return null;
}
function applyMediaAspectSize(n,rawW,rawH){
  const ratio=mediaAspectRatio(n);
  if(!ratio) return false;
  const min=nodeMinSize(n);
  const titleH=32;
  const desiredContentW=Math.max(min.width, rawW||n.width||min.width);
  const desiredContentH=Math.max(24, (rawH||n.height||min.height)-titleH);
  let contentW=Math.max(desiredContentW, desiredContentH*ratio);
  let contentH=contentW/ratio;
  n.width=Math.round(Math.max(min.width, contentW));
  n.height=Math.round(Math.max(min.height, contentH+titleH));
  return true;
}
function fitMediaNodeToAspect(id){
  const n=findNode(id); if(!n)return;
  if(!applyMediaAspectSize(n,n.width,n.height)){toast('当前节点没有可用的原始宽高信息','warn');return;}
  n.updated_at=Date.now();
  updateNodeDom(n);
  renderConnections();
  updateMiniMap();
  scheduleSave();
  toast('已按原图比例调整节点','success',1200);
}
function resizeStart(e,id){ const n=findNode(id); if(!n)return; state.resizingNode={nodeId:id,start:clientToWorld(e.clientX,e.clientY),w:n.width,h:n.height}; selectOnly(id); renderSelectionOnly(); }
function resizeMove(e){
  if(!state.resizingNode)return;
  const n=findNode(state.resizingNode.nodeId);
  if(!n)return;
  const cur=clientToWorld(e.clientX,e.clientY);
  const min=nodeMinSize(n);
  const rawW=Math.max(min.width,state.resizingNode.w+cur.x-state.resizingNode.start.x);
  const rawH=Math.max(min.height,state.resizingNode.h+cur.y-state.resizingNode.start.y);
  if(mediaAspectLockEnabled(n)){
    if(!applyMediaAspectSize(n,rawW,rawH)){
      n.width=rawW;
      n.height=rawH;
    }
  }else{
    n.width=rawW;
    n.height=rawH;
  }
  n.updated_at=Date.now();
  updateNodeDom(n);
  recomputeGroupsForNodeIds([n.node_id]);
  markConnectionHitCacheDirty();
  scheduleConnectionCanvasDraw();
  updateMiniMapThrottled();
}
function endResize(){ if(!state.resizingNode)return; const id=state.resizingNode.nodeId; state.resizingNode=null; recomputeGroupsForNodeIds([id],{flash:true}); renderConnections(); updateMiniMap(); scheduleSave(); }


function groupContainsPoint(g,p){
  if(!g || g.collapsed) return false;
  const r=groupRectForDisplay(g);
  return !!r && p.x>=r.x && p.x<=r.x+r.width && p.y>=r.y && p.y<=r.y+r.height;
}
function innermostGroupAtPoint(p){
  const groups=(state.currentCanvas?.groups||[])
    .filter(g=>groupContainsPoint(g,p))
    .sort((a,b)=>{
      const da=groupDepth(a), db=groupDepth(b);
      if(da!==db) return db-da;
      const ra=groupRectForDisplay(a), rb=groupRectForDisplay(b);
      return (ra.width*ra.height)-(rb.width*rb.height);
    });
  return groups[0]||null;
}
function groupHasChildGroup(parent, childId, seen=new Set()){
  if(!parent || seen.has(parent.group_id)) return false;
  seen.add(parent.group_id);
  if((parent.child_group_ids||[]).includes(childId)) return true;
  return (parent.child_group_ids||[]).some(id=>groupHasChildGroup(findGroup(id), childId, seen));
}
function addNodeToGroupAndAncestors(nodeId, group){
  if(!nodeId || !group) return false;
  const affected=new Set([group.group_id]);

  group.node_ids ||= [];
  if(!group.node_ids.includes(nodeId)) group.node_ids.push(nodeId);

  for(const g of state.currentCanvas?.groups||[]){
    if(g.group_id!==group.group_id && groupHasChildGroup(g, group.group_id)){
      g.node_ids ||= [];
      if(!g.node_ids.includes(nodeId)) g.node_ids.push(nodeId);
      affected.add(g.group_id);
    }
  }

  const ordered=[...affected].map(findGroup).filter(Boolean).sort((a,b)=>groupDepth(a)-groupDepth(b));
  for(const g of ordered) recomputeGroupBounds(g,70);
  return true;
}
function autoAdoptNodeToGroup(n,p){
  if(!n || !state.currentCanvas || !p) return false;
  const g=innermostGroupAtPoint(p);
  if(!g) return false;
  const ok=addNodeToGroupAndAncestors(n.node_id,g);
  if(ok && g.kind==='source' && ['text','note','seq'].includes(n.type)){
    toast('已加入结构组：这是画布标注，不会创建真实文件。','success',1800);
  }
  return ok;
}
function connectionTouchesSelection(c){
  if(!c) return false;
  if(state.selectedIds?.size){
    const ids=[...state.selectedIds];
    if(ids.some(id=>{
      if(c.from===id || c.to===id) return true;
      const ga=collapsedGroupForNode?.(id);
      return ga && (c.from==='group:'+ga.group_id || c.to==='group:'+ga.group_id);
    })) return true;
  }
  if(state.activeGroupId && (c.from==='group:'+state.activeGroupId || c.to==='group:'+state.activeGroupId)) return true;
  return false;
}
function ensureConnectionOverlayLayer(){
  let layer=document.getElementById('connectionOverlayLayer');
  if(!layer){
    layer=document.createElementNS('http://www.w3.org/2000/svg','svg');
    layer.id='connectionOverlayLayer';
    el.canvasWorld.appendChild(layer);
  }
  return layer;
}
function clearConnectionOverlayLayer(){
  const layer=ensureConnectionOverlayLayer();
  layer.innerHTML='';
  return layer;
}

function createTextNodeRaw(x,y){ const n={node_id:'node_'+rand(),type:'text',title:'文本节点',content:'',x,y,width:320,height:190,rotation:0,z_index:nextZ(),locked:false,collapsed:false,created_at:Date.now(),updated_at:Date.now()}; state.currentCanvas.nodes.push(n); return n; }
function textNode(x,y){
  if(!ensure())return;
  const n=createTextNodeRaw(x,y);
  autoAdoptNodeToGroup(n,{x,y});
  selectOnly(n.node_id);
  renderCanvas();
  updateMiniMap();
  scheduleSave();
}

function nextSeqLabel(){
  const nums=(state.currentCanvas?.nodes||[])
    .filter(n=>n.type==='seq')
    .map(n=>String(n.seq_label||n.title||'').match(/\d+/)?.[0])
    .filter(Boolean)
    .map(x=>parseInt(x,10));
  const next=(nums.length?Math.max(...nums)+1:1);
  return String(next).padStart(3,'0');
}
function createSeqNodeRaw(x,y){
  const label=nextSeqLabel();
  const n={
    node_id:'node_'+rand(),
    type:'seq',
    title:'镜头 '+label,
    seq_label:label,
    seq_subtitle:'镜头',
    seq_style:'circle',
    x,y,width:150,height:150,
    rotation:0,z_index:nextZ(),locked:false,collapsed:false,
    border_color:'#111827',
    created_at:Date.now(),updated_at:Date.now()
  };
  state.currentCanvas.nodes.push(n);
  return n;
}
function seqNode(x,y){
  if(!ensure())return;
  const n=createSeqNodeRaw(x,y);
  autoAdoptNodeToGroup(n,{x,y});
  selectOnly(n.node_id);
  renderCanvas();
  updateMiniMap();
  scheduleSave();
}

function createNoteNodeRaw(x,y){
  const n={
    node_id:'node_'+rand(),
    type:'note',
    title:'注释',
    content:'',
    note_style:'paper',
    x,y,width:300,height:190,
    rotation:0,z_index:nextZ(),locked:false,collapsed:false,
    border_color:'#f59e0b',
    created_at:Date.now(),updated_at:Date.now()
  };
  state.currentCanvas.nodes.push(n);
  return n;
}
function noteNode(x,y){
  if(!ensure())return;
  const n=createNoteNodeRaw(x,y);
  autoAdoptNodeToGroup(n,{x,y});
  selectOnly(n.node_id);
  renderCanvas();
  updateMiniMap();
  scheduleSave();
}

const VISUAL_COLORS=[
  ['默认',''],
  ['黑色','#111827'],
  ['蓝色','#3b82f6'],
  ['红色','#ef4444'],
  ['橙色','#f97316'],
  ['黄色','#eab308'],
  ['绿色','#22c55e'],
  ['紫色','#a855f7'],
  ['粉色','#ec4899'],
  ['灰色','#64748b']
];

function nodeColorMenu(x,y,ids=[...state.selectedIds]){
  const unique=[...new Set(ids)].filter(id=>findNode(id));
  if(!unique.length){toast('请先选中节点','warn');return;}
  showMenu(x,y,'节点轮廓颜色',VISUAL_COLORS.map(([label,color])=>({
    label,
    action:()=>{
      for(const id of unique){
        const n=findNode(id);
        if(n){ n.border_color=color||''; n.updated_at=Date.now(); }
      }
      renderCanvas(); updateMiniMap(); scheduleSave();
    }
  })));
}
function connectionColorMenu(x,y,connectionId=state.selectedConnectionId){
  const c=(state.currentCanvas?.connections||[]).find(c=>c.connection_id===connectionId);
  if(!c){toast('请先选中连接线','warn');return;}
  showMenu(x,y,'连接线颜色',VISUAL_COLORS.map(([label,color])=>({
    label,
    action:()=>{
      c.color=color||'';
      c.updated_at=Date.now();
      renderConnections(); updateMiniMap(); scheduleSave();
    }
  })));
}
function seqStyleMenu(x,y,id){
  const n=findNode(id);
  if(!n||n.type!=='seq')return;
  const styles=[
    ['圆章','circle'],
    ['场记板','slate'],
    ['胶片孔','film'],
    ['霓虹牌','neon'],
    ['印章','stamp'],
    ['丝带牌','ribbon'],
    ['极简号牌','minimal'],
    ['警示号牌','warning']
  ];
  showMenu(x,y,'序号样式',styles.map(([label,style])=>({
    label,
    action:()=>{n.seq_style=style;n.updated_at=Date.now();renderCanvas();scheduleSave();}
  })));
}
async function editSeqNode(id){
  const n=findNode(id);
  if(!n||n.type!=='seq')return;
  const r=await modal({
    title:'编辑序号节点',
    html:'<p>适合标记镜头号、段落号、参考组编号。</p>',
    inputValue:n.seq_label||n.title||'001',
    inputPlaceholder:'例如：001 / A-03 / 镜头12',
    buttons:[{text:'取消',action:'cancel'},{text:'确定',action:'ok',primary:true}]
  });
  if(r.action!=='ok')return;
  n.seq_label=(r.value||'001').trim();
  n.title='镜头 '+n.seq_label;
  n.updated_at=Date.now();
  renderCanvas();scheduleSave();
}

async function createFolderNodeRaw(x,y){ const r=await modal({title:'新建文件夹节点',html:'<p>会在当前真实文件夹中同步创建一个文件夹，并生成二级画布。</p>',inputValue:'新文件夹',inputPlaceholder:'文件夹名称',buttons:[{text:'取消',action:'cancel'},{text:'创建',action:'ok',primary:true}]}); if(r.action!=='ok')return null; const title=(r.value||'新文件夹').trim(); const d=await api.post(`/api/projects/${state.currentProject.project_id}/folders`,{title,canvas_id:state.currentCanvasId}); const f=d.folder; const n={node_id:'node_'+rand(),type:'folder',title:f.title,inner_canvas_id:f.inner_canvas_id,managed_folder_path:f.managed_folder_path,x,y,width:260,height:150,rotation:0,z_index:nextZ(),locked:false,collapsed:false,created_at:Date.now(),updated_at:Date.now()}; state.currentCanvas.nodes.push(n); return n; }
async function folderNode(x,y){
  if(!ensure())return;
  try{
    const n=await createFolderNodeRaw(x,y);
    if(!n)return;
    autoAdoptNodeToGroup(n,{x,y});
    selectOnly(n.node_id);
    renderCanvas();
    updateMiniMap();
    scheduleSave();
  }catch(e){
    toast('创建文件夹失败：'+e.message,'error');
  }
}
async function openFolder(id){ const n=findNode(id); if(!n||n.type!=='folder'||state.currentCanvasId===n.inner_canvas_id)return; await saveCanvas(); const idx=state.canvasStack.findIndex(x=>x.canvas_id===n.inner_canvas_id); if(idx>=0)state.canvasStack=state.canvasStack.slice(0,idx+1); else state.canvasStack.push({canvas_id:n.inner_canvas_id,title:n.title}); await loadCanvas(n.inner_canvas_id,{skipSave:true}); }
function parentCanvasInfo(){ if(!state.currentCanvas||state.currentCanvasId==='canvas_main')return null; const pid=state.currentCanvas.parent_canvas_id||'canvas_main'; const idx=state.canvasStack.findIndex(x=>x.canvas_id===pid); return {canvas_id:pid,title:idx>=0?state.canvasStack[idx].title:'上一级'}; }
async function goParentCanvas(){ const p=parentCanvasInfo(); if(!p)return; const idx=state.canvasStack.findIndex(x=>x.canvas_id===p.canvas_id); state.canvasStack=idx>=0?state.canvasStack.slice(0,idx+1):[{canvas_id:'canvas_main',title:'主画布'}]; await loadCanvas(p.canvas_id,{skipSave:true}); }
function getReturnNodeInfo(){ if(!state.currentCanvas||state.currentCanvasId==='canvas_main')return null; state.currentCanvas.return_node ||= {}; const rn=state.currentCanvas.return_node; if(typeof rn.x!=='number'||typeof rn.y!=='number'){ const ns=state.currentCanvas.nodes||[]; if(ns.length){rn.x=Math.min(...ns.map(n=>n.x))-360; rn.y=Math.min(...ns.map(n=>n.y));} else {const p=currentViewportCenter(); rn.x=p.x-150; rn.y=p.y-56;} } rn.width=300; rn.height=112; return rn; }
function backNodeInfo(){ const p=parentCanvasInfo(), rn=getReturnNodeInfo(); if(!p||!rn)return null; return {x:rn.x,y:rn.y,width:rn.width,height:rn.height,parent:p,currentTitle:state.currentCanvas.title||'当前文件夹'}; }
function renderBackNode(){
  const old=$('backNode'); if(old)old.remove();
  const info=backNodeInfo(); if(!info)return;
  const d=document.createElement('div');
  d.id='backNode';
  d.className='back-node';
  Object.assign(d.style,{left:info.x+'px',top:info.y+'px',width:info.width+'px',height:info.height+'px',zIndex:900000});
  d.innerHTML=`<div class="back-node-title"><span class="badge folder">返回</span><span title="${esc(info.currentTitle)}">当前：${esc(info.currentTitle)}</span></div><div class="back-node-body"><button class="back-big-btn"><span class="back-arrow">←</span><span><b>${esc(info.parent.title||'上一级')}</b><small>返回上一级</small></span></button><div class="back-current">拖动标题栏可移动</div></div>`;
  d.querySelector('.back-node-title').addEventListener('mousedown',e=>{
    e.preventDefault();
    e.stopPropagation();
    state.draggingBack={start:clientToWorld(e.clientX,e.clientY),x:info.x,y:info.y,moved:false};
  });
  d.querySelector('.back-big-btn').addEventListener('pointerdown',e=>{
    e.preventDefault();
    e.stopPropagation();
    goParentCanvas();
  });
  el.nodeLayer.appendChild(d);
}
function moveBackDrag(e){ if(!state.draggingBack)return; const cur=clientToWorld(e.clientX,e.clientY),dx=cur.x-state.draggingBack.start.x,dy=cur.y-state.draggingBack.start.y; const rn=getReturnNodeInfo(); rn.x=state.draggingBack.x+dx; rn.y=state.draggingBack.y+dy; state.draggingBack.moved=Math.abs(dx)+Math.abs(dy)>3; const d=$('backNode'); if(d){d.style.left=rn.x+'px';d.style.top=rn.y+'px'} renderConnections(); }
function endBackDrag(){ if(!state.draggingBack)return; state.suppressBackClick=state.draggingBack.moved; state.draggingBack=null; if(state.suppressBackClick)setTimeout(()=>state.suppressBackClick=false,180); scheduleSave(); }

function groupColorClass(g){ return 'color-'+(['red','orange','yellow','green','blue','purple','gray'].includes(g?.color)?g.color:'blue'); } function makeGroupKindClass(g){return (g?.kind||'source')==='canvas'?'kind-canvas':'kind-source'}
function groupColorRgb(c){return {red:'235,85,85',orange:'245,150,60',yellow:'215,180,55',green:'70,175,110',blue:'79,140,255',purple:'150,105,230',gray:'150,150,150'}[c]||'79,140,255'}
function collapsedWidth(g){ if(typeof g.collapsed_width==='number')return clamp(g.collapsed_width,220,920); return clamp(190+String(g.title||'GROUP').length*14,280,620); }

function setEquals(a,b){ if(a.size!==b.size)return false; for(const x of a) if(!b.has(x)) return false; return true; }
function setIntersectsArray(set, arr){ return (arr||[]).some(x=>set.has(x)); }
function setContainsAllArray(set, arr){ return (arr||[]).every(x=>set.has(x)); }
function nodeIdsOfGroup(g){ return Array.from(new Set(g?.node_ids || [])); }
function groupDepth(g, seen=new Set()){
  if(!g || seen.has(g.group_id)) return 0;
  seen.add(g.group_id);
  const cs=(g.child_group_ids||[]).map(findGroup).filter(Boolean);
  if(!cs.length) return 0;
  return 1 + Math.max(...cs.map(c=>groupDepth(c, seen)));
}
function nodeIsInAnyGroup(nodeId){
  return (state.currentCanvas?.groups||[]).some(g=>(g.node_ids||[]).includes(nodeId));
}
function maximalFullGroupsForSelection(sel){
  const groups=(state.currentCanvas?.groups||[]).filter(g=>(g.node_ids||[]).length && setContainsAllArray(sel,g.node_ids));
  return groups.filter(g=>{
    const gn=new Set(g.node_ids||[]);
    return !groups.some(h=>{
      if(h===g) return false;
      const hn=new Set(h.node_ids||[]);
      if(hn.size<=gn.size) return false;
      for(const id of gn) if(!hn.has(id)) return false;
      return true;
    });
  });
}
function validateGroupSelection(ids){
  const selected=Array.from(new Set(ids||[]));
  const sel=new Set(selected);
  if(!selected.length) return {ok:false, reason:'请先选中要成组的节点。'};

  const groups=(state.currentCanvas?.groups||[]).filter(g=>(g.node_ids||[]).length);

  const exact=groups.find(g=>setEquals(sel,new Set(g.node_ids||[])));
  if(exact) return {ok:false, reason:`当前选区已经完整属于分组「${exact.title||'未命名分组'}」，不需要重复成组。`};

  for(const g of groups){
    const nodes=nodeIdsOfGroup(g);
    const hit=nodes.filter(id=>sel.has(id));
    if(hit.length>0 && hit.length<nodes.length){
      return {ok:false, reason:`选区只包含分组「${g.title||'未命名分组'}」的一部分节点。请完整框选该组，或先解组后再重新成组。`};
    }
  }

  const fullGroups=maximalFullGroupsForSelection(sel);

  // 稳定版规则：最多允许二级组。已有父组或已有子组的 GROUP，不再允许继续向上套组。
  // 这样先避免三级/多级嵌套导致拖动、包裹、层级逻辑复杂化。
  if(fullGroups.some(g=>findParentGroupId(g.group_id) || (g.child_group_ids||[]).length)){
    return {ok:false, reason:'当前稳定版暂不支持对二级组或包含下级组的分组再次成组。请先解组或只对普通节点成组。'};
  }

  const covered=new Set();
  for(const g of fullGroups) for(const id of g.node_ids||[]) covered.add(id);
  const extraNodeIds=selected.filter(id=>!covered.has(id));

  return {ok:true, selectedNodeIds:selected, fullGroups, extraNodeIds};
}
function boundsForRects(rects, pad=70){
  if(!rects.length){
    const p=currentViewportCenter();
    return {x:p.x,y:p.y,width:420,height:260};
  }
  const x1=Math.min(...rects.map(r=>r.x));
  const y1=Math.min(...rects.map(r=>r.y));
  const x2=Math.max(...rects.map(r=>r.x+r.width));
  const y2=Math.max(...rects.map(r=>r.y+r.height));
  return {x:x1-pad,y:y1-pad,width:Math.max(260,x2-x1+pad*2),height:Math.max(120,y2-y1+pad*2)};
}
function boundsForGroupCreation(fullGroups, extraNodeIds, pad=70){
  const rects=[];
  for(const g of fullGroups||[]){
    const r=groupRectForDisplay(g);
    if(r) rects.push(r);
  }
  for(const id of extraNodeIds||[]){
    const n=findNode(id);
    if(n) rects.push({x:n.x,y:n.y,width:n.width,height:n.height});
  }
  return boundsForRects(rects,pad);
}
function nodesCoveredByChildGroups(g){
  const s=new Set();
  for(const gid of g?.child_group_ids||[]){
    const cg=findGroup(gid);
    for(const id of cg?.node_ids||[]) s.add(id);
  }
  return s;
}

function collapsedNodeIds(){ const s=new Set(); for(const g of state.currentCanvas?.groups||[]) if(g.collapsed) for(const id of g.node_ids||[]) s.add(id); return s; }
function groupBoundsFromNodeIds(ids,pad=70){
  const set=new Set(ids||[]);
  const rects=(state.currentCanvas?.nodes||[])
    .filter(n=>set.has(n.node_id))
    .map(n=>({x:n.x,y:n.y,width:n.width,height:n.height}));
  return boundsForRects(rects,pad);
}
function recomputeGroupBounds(g,pad=70){
  if(!g||g.collapsed)return false;

  const rects=[];
  const covered=nodesCoveredByChildGroups(g);

  for(const gid of g.child_group_ids||[]){
    const cg=findGroup(gid);
    const r=groupRectForDisplay(cg);
    if(r) rects.push(r);
  }

  for(const id of g.node_ids||[]){
    if(covered.has(id)) continue;
    const n=findNode(id);
    if(n) rects.push({x:n.x,y:n.y,width:n.width,height:n.height});
  }

  // 兼容旧组：没有 child_group_ids 时按节点包裹。
  if(!rects.length){
    for(const id of g.node_ids||[]){
      const n=findNode(id);
      if(n) rects.push({x:n.x,y:n.y,width:n.width,height:n.height});
    }
  }

  const b=boundsForRects(rects,pad);
  const ch=Math.abs((g.x||0)-b.x)>0.5||Math.abs((g.y||0)-b.y)>0.5||Math.abs((g.width||0)-b.width)>0.5||Math.abs((g.height||0)-b.height)>0.5;
  if(ch){
    g.x=b.x;g.y=b.y;g.width=b.width;g.height=b.height;g.updated_at=Date.now();
  }
  return ch;
}
function recomputeGroupsForNodeIds(ids,opt={}){
  const set=new Set(ids||[]);
  let ch=false;
  const groups=state.currentCanvas?.groups||[];

  // 反复计算几轮，保证子组先变化后，父组也能跟着包住。
  const ordered=[...groups].sort((a,b)=>groupDepth(a)-groupDepth(b));
  for(let round=0; round<3; round++){
    for(const g of ordered){
      const touchesNode=(g.node_ids||[]).some(id=>set.has(id));
      const touchesChild=(g.child_group_ids||[]).some(gid=>{
        const cg=findGroup(gid);
        return (cg?.node_ids||[]).some(id=>set.has(id));
      });
      if(touchesNode||touchesChild){
        const c=recomputeGroupBounds(g,opt.padding??70);
        if(c&&opt.flash)g._flash=true;
        ch=c||ch;
      }
    }
  }
  if(ch)renderGroups();
  return ch;
}
function recomputeAllGroupBounds(){ let ch=false; for(const g of state.currentCanvas?.groups||[])ch=recomputeGroupBounds(g)||ch; return ch; }
function groupRectForDisplay(g){ if(!g)return null; const w=g.collapsed?collapsedWidth(g):(g.width||500), h=g.collapsed?44:(g.height||280); return{id:'group:'+g.group_id,type:'group',group_id:g.group_id,x:g.x||0,y:g.y||0,width:w,height:h}; }

function renderGroups(){
  el.groupLayer.innerHTML='';
  if(!state.currentCanvas)return;

  const ordered=[...(state.currentCanvas.groups||[])].sort((a,b)=>(groupLayerBase(a)-groupLayerBase(b)));

  for(const g of ordered){
    g.kind ||= g.source_path?'source':'canvas';
    const box=document.createElement('div');
    const isParent=(g.child_group_ids||[]).length>0;
    box.className=`group-box ${groupColorClass(g)} ${makeGroupKindClass(g)} ${g.collapsed?'collapsed':''} ${g.more_open?'more-open':''} ${isParent?'group-parent':''} ${state.activeGroupId===g.group_id?'active-group':''}`;
    box.dataset.groupId=g.group_id;

    const w=collapsedWidth(g);
    Object.assign(box.style,{
      left:(g.x||0)+'px',
      top:(g.y||0)+'px',
      width:(g.collapsed?w:(g.width||500))+'px',
      height:(g.collapsed?44:(g.height||280))+'px',
      zIndex:groupLayerBase(g)
    });
    box.style.setProperty('--group-color',groupColorRgb(g.color||'blue'));

    const meta=[
      (g.node_ids||[]).length+' 个节点',
      isParent?((g.child_group_ids||[]).length+' 个下级组'):null,
      g.folder_count!=null?g.folder_count+' 个文件夹':null,
      g.file_count!=null?g.file_count+' 个文件':null
    ].filter(Boolean).join(' / ');

    const actions=g.collapsed
      ? `<button class="group-btn collapse-btn">展开</button><button class="group-btn rename-btn">改名</button><button class="group-btn delete-btn">删除</button>`
      : `<button class="group-btn collapse-btn">折叠</button><button class="group-btn rename-btn">改名</button><button class="group-btn more-btn">△</button>`;

    box.innerHTML=`
      <div class="group-header">
        <span class="group-kind ${esc(g.kind)}"></span>
        <span class="group-title" title="${esc(g.source_path||g.title||'')}">${esc(g.title||'GROUP')}</span>
        <span class="group-actions">${actions}</span>
      </div>
      ${!g.collapsed?`<div class="group-big-title">${esc(g.title||'GROUP')}</div>`:''}
      <div class="group-meta">${esc(meta)}　${esc(g.source_path||'')}</div>
      <div class="group-extra">
        <button class="group-btn arrange-btn">排列</button>
        <button class="group-btn color-btn">颜色</button>
        <button class="group-btn layer-btn">层级</button>
        <button class="group-btn ungroup-btn">解组</button>
        <button class="group-btn delete-btn danger">删除</button>
      </div>
      ${g.collapsed?`<div class="connector-dot left"></div><div class="connector-dot right"></div><div class="group-width-handle" title="拖动调整折叠宽度"></div>`:''}
    `;

    const stop=e=>{e.preventDefault(); e.stopPropagation();};
    box.querySelector('.group-header').addEventListener('mousedown',e=>{
      if(e.target.closest('button'))return;
      e.stopPropagation();
      startGroupDrag(e,g.group_id);
    });

    const bindBtn=(sel,fn)=>{
      box.querySelectorAll(sel).forEach(b=>b.addEventListener('pointerdown',e=>{
        stop(e); fn(e);
      }));
    };

    bindBtn('.collapse-btn',()=>{
      g.collapsed=!g.collapsed;
      g.more_open=false;
      if(!g.collapsed)recomputeGroupBounds(g);
      g.updated_at=Date.now();
      renderGroups(); applyCollapsedVisibility(); renderConnections(); updateMiniMap(); scheduleSave();
    });
    bindBtn('.more-btn',e=>{
      showGroupQuickMenu(g.group_id, e.currentTarget);
    });

    const moreBtn=box.querySelector('.more-btn');
    if(moreBtn){
      moreBtn.addEventListener('mouseenter',()=>showGroupQuickMenu(g.group_id, moreBtn));
    }
    bindBtn('.rename-btn',()=>renameGroup(g.group_id));
    bindBtn('.delete-btn',()=>deleteGroup(g.group_id));
    bindBtn('.arrange-btn',e=>{g.more_open=false; renderGroups(); groupArrangeMenu(g.group_id,e.clientX,e.clientY)});
    bindBtn('.color-btn',e=>{g.more_open=false; renderGroups(); groupColorMenu(g.group_id,e.clientX,e.clientY)});
    bindBtn('.layer-btn',e=>{g.more_open=false; renderGroups(); groupLayerMenu(g.group_id,e.clientX,e.clientY)});
    bindBtn('.ungroup-btn',()=>{g.more_open=false; renderGroups(); ungroup(g.group_id)});

    const h=box.querySelector('.group-width-handle');
    if(h)h.addEventListener('mousedown',e=>{
      e.preventDefault();e.stopPropagation();
      state.resizingCollapsedGroup={groupId:g.group_id,startX:e.clientX,width:collapsedWidth(g)};
    });

    box.querySelectorAll('.connector-dot').forEach(dot=>dot.addEventListener('mousedown',e=>{
      e.preventDefault();e.stopPropagation();
      startConnectorDrag(e,'group:'+g.group_id,dot.classList.contains('left')?'left':'right');
    }));

    box.addEventListener('dragover',e=>{e.preventDefault(); box.classList.add('active-group');});
    box.addEventListener('dragleave',()=>{ if(state.activeGroupId!==g.group_id) box.classList.remove('active-group'); });
    box.addEventListener('drop',e=>{
      e.preventDefault(); e.stopPropagation();
      const fs=[...e.dataTransfer.files||[]];
      if(!fs.length)return;
      const targetRel=targetFolderForGroup(g);
      if(targetRel){
        upload(fs,clientToWorld(e.clientX,e.clientY),null,true,{targetFolderPath:targetRel,targetKind:'文件夹结构组：'+(g.title||'结构组')});
      }else{
        upload(fs,clientToWorld(e.clientX,e.clientY),null,true,{targetFolderPath:state.currentCanvas?.folder_path||'',targetKind:'画布整理组'});
      }
    });

    el.groupLayer.appendChild(box);
  }
}
function applyCollapsedVisibility(){ const hidden=collapsedNodeIds(); document.querySelectorAll('.node').forEach(d=>{d.style.display=hidden.has(d.dataset.nodeId)?'none':''}); }

function collectDescendantGroupIds(groupId, out=new Set()){
  const g=findGroup(groupId);
  if(!g) return out;
  for(const cid of g.child_group_ids||[]){
    if(!out.has(cid)){
      out.add(cid);
      collectDescendantGroupIds(cid,out);
    }
  }
  return out;
}
function collectGroupNodeIdsDeep(groupId){
  const ids=new Set();
  const gids=new Set([groupId]);
  collectDescendantGroupIds(groupId,gids);
  for(const gid of gids){
    const g=findGroup(gid);
    for(const id of g?.node_ids||[]) ids.add(id);
  }
  return [...ids];
}
function parentGroupIdsOf(groupId){
  const arr=[];
  let cur=groupId;
  while(true){
    const p=findParentGroupId(cur);
    if(!p) break;
    arr.push(p);
    cur=p;
  }
  return arr;
}


function updateAllGroupDomRects(){
  for(const g of state.currentCanvas?.groups||[]){
    const d=document.querySelector(`.group-box[data-group-id="${CSS.escape(g.group_id)}"]`);
    if(!d) continue;
    const w=collapsedWidth(g);
    d.style.left=(g.x||0)+'px';
    d.style.top=(g.y||0)+'px';
    d.style.width=(g.collapsed?w:(g.width||500))+'px';
    d.style.height=(g.collapsed?44:(g.height||280))+'px';
    d.style.zIndex=groupLayerBase(g);
  }
}

function startGroupDrag(e,id){
  const g=findGroup(id);
  if(!g)return;
  state.activeGroupId=id;
  const start=clientToWorld(e.clientX,e.clientY);

  const groupIds=[id,...collectDescendantGroupIds(id)];
  const groupStarts=groupIds.map(gid=>{
    const gg=findGroup(gid);
    return gg?{id:gid,x:gg.x||0,y:gg.y||0}:null;
  }).filter(Boolean);

  const nodeStarts=collectGroupNodeIdsDeep(id)
    .map(i=>findNode(i))
    .filter(Boolean)
    .map(n=>({id:n.node_id,x:n.x,y:n.y}));

  state.draggingGroup={groupId:id,start,groupStarts,nodeStarts};
  renderGroups();
  renderSelectionOnly();
}
function moveGroupDrag(e){
  if(!state.draggingGroup)return;
  const cur=clientToWorld(e.clientX,e.clientY);
  const dx=cur.x-state.draggingGroup.start.x;
  const dy=cur.y-state.draggingGroup.start.y;

  for(const s of state.draggingGroup.groupStarts||[]){
    const g=findGroup(s.id);
    if(g){
      g.x=s.x+dx;
      g.y=s.y+dy;
    }
  }

  for(const s of state.draggingGroup.nodeStarts||[]){
    const n=findNode(s.id);
    if(n){
      n.x=s.x+dx;
      n.y=s.y+dy;
      updateNodeDom(n);
    }
  }

  // 实时重算，避免拖动子组时父组留在原地，或拖动父组时子组框脱节。
  recomputeAllGroupBounds();
  updateAllGroupDomRects();

  renderConnections();
  updateMiniMapThrottled();
}
function endGroupDrag(){
  if(!state.draggingGroup)return;
  const id=state.draggingGroup.groupId;
  const movedNodes=(state.draggingGroup.nodeStarts||[]).map(s=>s.id);
  state.draggingGroup=null;
  state.activeGroupId=id;

  recomputeAllGroupBounds();
  recomputeGroupsForNodeIds(movedNodes);

  renderGroups();
  renderSelectionOnly();
  renderConnections();
  updateMiniMap();
  scheduleSave();
}
function moveCollapsedGroupResize(e){ if(!state.resizingCollapsedGroup)return; const g=findGroup(state.resizingCollapsedGroup.groupId); if(!g)return; const dx=(e.clientX-state.resizingCollapsedGroup.startX)/(state.viewport.scale||1); g.collapsed_width=clamp(state.resizingCollapsedGroup.width+dx,220,920); const d=document.querySelector(`.group-box[data-group-id="${CSS.escape(g.group_id)}"]`); if(d)d.style.width=g.collapsed_width+'px'; renderConnections(); updateMiniMapThrottled(); }
function endCollapsedGroupResize(){ if(!state.resizingCollapsedGroup)return; state.resizingCollapsedGroup=null; renderGroups(); renderConnections(); updateMiniMap(); scheduleSave(); }
async function renameGroup(id){ const g=findGroup(id); if(!g)return; const r=await modal({title:'重命名分组',html:`<p>${g.kind==='source'?'结构组来自真实文件夹扫描；当前只修改画布显示名。':'画布组只影响画布整理。'}</p>`,inputValue:g.title||'',inputPlaceholder:'分组名称',buttons:[{text:'取消',action:'cancel'},{text:'确定',action:'ok',primary:true}]}); if(r.action!=='ok')return; g.title=(r.value||'未命名分组').trim(); g.updated_at=Date.now(); renderCanvas(); updateMiniMap(); scheduleSave(); }
async function deleteGroup(id){ const g=findGroup(id); if(!g)return; const r=await modal({title:'删除分组',html:'<p>只删除这个 GROUP 分组框，不删除节点，也不删除真实文件。</p>',inputPlaceholder:null,buttons:[{text:'取消',action:'cancel'},{text:'删除分组',action:'ok',danger:true}]}); if(r.action!=='ok')return; state.currentCanvas.groups=state.currentCanvas.groups.filter(x=>x.group_id!==id); renderCanvas(); updateMiniMap(); scheduleSave(); }
async function ungroup(id){ const g=findGroup(id); if(!g)return; const r=await modal({title:'解组',html:'<p>只删除 GROUP 框，不删除节点和真实文件。</p>',inputPlaceholder:null,buttons:[{text:'取消',action:'cancel'},{text:'确认解组',action:'ok',primary:true}]}); if(r.action!=='ok')return; state.currentCanvas.groups=state.currentCanvas.groups.filter(x=>x.group_id!==id); renderCanvas(); scheduleSave(); }
function groupArrangeMenu(id,x,y,child=false,level=1){
  showMenu(x,y,'分组排列',[
    {label:'宫格排列',action:()=>arrangeGroupNodes(id,'grid')},
    {label:'水平排列',action:()=>arrangeGroupNodes(id,'horizontal')},
    {label:'垂直排列',action:()=>arrangeGroupNodes(id,'vertical')}
  ],{child,level,compact:true});
}
function groupColorMenu(id,x,y,child=false,level=1){
  showMenu(x,y,'分组颜色',['blue:蓝色','red:红色','orange:橙色','yellow:黄色','green:绿色','purple:紫色','gray:灰色'].map(s=>{const [c,l]=s.split(':');return{label:l,action:()=>setGroupColor(id,c)}}),{child,level,compact:true});
}
function setGroupColor(id,c){ const g=findGroup(id); if(!g)return; g.color=c; g.updated_at=Date.now(); renderGroups(); updateMiniMap(); scheduleSave(); }
function arrangeGroupNodes(id,mode){ const g=findGroup(id); if(!g)return; const ns=(g.node_ids||[]).map(findNode).filter(Boolean); if(!ns.length)return; g.collapsed=false; const sx=(g.x||ns[0].x)+70, sy=(g.y||ns[0].y)+70, gapX=36,gapY=36; if(mode==='horizontal'){let x=sx; for(const n of ns){n.x=x;n.y=sy;x+=n.width+gapX}}else if(mode==='vertical'){let y=sy; for(const n of ns){n.x=sx;n.y=y;y+=n.height+gapY}}else{const cols=Math.ceil(Math.sqrt(ns.length)),cw=Math.max(...ns.map(n=>n.width))+gapX,ch=Math.max(...ns.map(n=>n.height))+gapY; ns.forEach((n,i)=>{n.x=sx+(i%cols)*cw;n.y=sy+Math.floor(i/cols)*ch})} ns.forEach(n=>{n.updated_at=Date.now();updateNodeDom(n)}); recomputeGroupBounds(g); renderCanvas(); updateMiniMap(); scheduleSave(); }
function createCanvasGroupFromSelection(){
  if(!ensure())return;
  const ids=[...state.selectedIds];
  const v=validateGroupSelection(ids);

  if(!v.ok){
    toast(v.reason,'warn',4200);
    return;
  }

  const hasChildGroups=v.fullGroups.length>0;
  const b=hasChildGroups
    ? boundsForGroupCreation(v.fullGroups,v.extraNodeIds,70)
    : groupBoundsFromNodeIds(v.selectedNodeIds,70);

  const title=hasChildGroups?'二级画布组':'画布提示组';
  const color=hasChildGroups?'orange':'purple';

  const child_group_ids=v.fullGroups.map(g=>g.group_id);
  const node_ids=Array.from(new Set(v.selectedNodeIds));

  const g={
    group_id:'group_'+rand(),
    kind:'canvas',
    title,
    source_path:'',
    child_group_ids,
    node_ids,
    x:b.x,y:b.y,width:b.width,height:b.height,
    collapsed:false,
    color,
    created_at:Date.now(),
    updated_at:Date.now()
  };

  state.currentCanvas.groups.push(g);
  renderCanvas();
  updateMiniMap();
  scheduleSave();

  if(hasChildGroups){
    toast(`已创建上级组，包含 ${child_group_ids.length} 个完整下级组。`,'success');
  }else{
    toast('已创建画布提示组。','success');
  }
}
function makeGroupForScannedResult(d){
  const ids=(d.nodes||[]).map(n=>n.node_id);
  if(!ids.length)return null;
  // 如果扫描结果只有一个节点，不额外创建外层结构组，避免画布过度包裹。
  if(ids.length===1)return null;
  const b=groupBoundsFromNodeIds(ids);
  const info=d.group||{};
  const g={
    group_id:'group_'+rand(),
    kind:'source',
    title:info.title||('导入：'+((d.scanned_path||'文件夹').split(/[\\/]/).pop())),
    source_path:info.source_path||d.scanned_path||'',
    folder_path:info.folder_path||'',
    folder_count:info.folder_count,
    file_count:info.file_count,
    node_ids:ids,
    x:b.x,y:b.y,width:b.width,height:b.height,
    collapsed:false,
    color:'blue',
    created_at:Date.now(),
    updated_at:Date.now()
  };
  state.currentCanvas.groups.push(g);
  return g;
}

function isGroupId(id){return String(id).startsWith('group:')} function groupId(id){return String(id).replace(/^group:/,'')} function collapsedGroupForNode(id){return (state.currentCanvas?.groups||[]).find(g=>g.collapsed&&(g.node_ids||[]).includes(id))}
function subject(id){ if(isGroupId(id)){const g=findGroup(groupId(id)); return groupRectForDisplay(g)} const cg=collapsedGroupForNode(id); if(cg)return groupRectForDisplay(cg); const n=findNode(id); return n?{id:n.node_id,type:'node',x:n.x,y:n.y,width:n.width,height:n.height}:null; }
function sameCollapsedGroup(a,b){ const ga=isGroupId(a)?findGroup(groupId(a)):collapsedGroupForNode(a), gb=isGroupId(b)?findGroup(groupId(b)):collapsedGroupForNode(b); return ga&&gb&&ga.group_id===gb.group_id; }
function pointOnSide(s,side){ if(side==='left')return{x:s.x,y:s.y+s.height/2,side}; if(side==='top')return{x:s.x+s.width/2,y:s.y,side}; if(side==='bottom')return{x:s.x+s.width/2,y:s.y+s.height,side}; return{x:s.x+s.width,y:s.y+s.height/2,side:'right'}; }
function chooseSides(a,b){ return (a.x+a.width/2)<= (b.x+b.width/2)?{from:'right',to:'left'}:{from:'left',to:'right'}; } function opposite(side){return side==='left'?'right':side==='right'?'left':side==='top'?'bottom':'top'}
function curveD(p1,p2){
  const dist=Math.hypot(p2.x-p1.x,p2.y-p1.y);
  const dxRaw=Math.abs(p2.x-p1.x);
  if(dist < 90) return `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
  let dx=Math.min(180, Math.max(24, dxRaw*.38));
  if(dist < 220) dx=Math.min(dx,48);
  const c1=p1.side==='right'?p1.x+dx:p1.side==='left'?p1.x-dx:p1.x;
  const c2=p2.side==='left'?p2.x-dx:p2.side==='right'?p2.x+dx:p2.x;
  if(p1.side==='top'||p1.side==='bottom'||p2.side==='top'||p2.side==='bottom'){
    let dy=Math.min(160, Math.max(24, Math.abs(p2.y-p1.y)*.36));
    if(dist < 220) dy=Math.min(dy,48);
    const cy1=p1.side==='bottom'?p1.y+dy:p1.side==='top'?p1.y-dy:p1.y;
    const cy2=p2.side==='top'?p2.y-dy:p2.side==='bottom'?p2.y+dy:p2.y;
    return `M ${p1.x} ${p1.y} C ${p1.x} ${cy1}, ${p2.x} ${cy2}, ${p2.x} ${p2.y}`;
  }
  return `M ${p1.x} ${p1.y} C ${c1} ${p1.y}, ${c2} ${p2.y}, ${p2.x} ${p2.y}`;
}
function connectionGeometry(c){ if(!c||sameCollapsedGroup(c.from,c.to))return null; const a=subject(c.from),b=subject(c.to); if(!a||!b)return null; if(!c.from_side||!c.to_side){const s=chooseSides(a,b); c.from_side ||= s.from; c.to_side ||= s.to;} let fs=c.from_side,ts=c.to_side; if(isGroupId(c.from)||collapsedGroupForNode(c.from)){const s=chooseSides(a,b); fs=s.from} if(isGroupId(c.to)||collapsedGroupForNode(c.to)){const s=chooseSides(a,b); ts=s.to} const p1=pointOnSide(a,fs),p2=pointOnSide(b,ts); return{p1,p2,d:curveD(p1,p2)}; }

function markConnectionHitCacheDirty(){
  if(state.connectionHitCache) state.connectionHitCache.dirty=true;
}
function setHoveredConnection(id){
  if(id===state.hoveredConnectionId)return;
  state.hoveredConnectionId=id||null;
  drawConnectionCanvas();
}
function renderConnections(){
  // v2.9.4：普通连接线改由屏幕空间 Canvas 批量绘制。
  // SVG 层只保留临时拖拽连线，避免 180+ 条 path 参与 DOM/SVG 绘制和鼠标事件。
  el.connectionLayer.innerHTML='';
  clearConnectionOverlayLayer();
  markConnectionHitCacheDirty();
  updateConnectionDensityClass();
  drawConnectionCanvas();

  if(state.connecting&&state.tempConnectionPath){
    if(!state.tempConnectionPath.parentNode) el.connectionLayer.appendChild(state.tempConnectionPath);
  }
}
function connectionSamples(c){
  const g=connectionGeometry(c);
  return g ? connectionSamplesFromGeometry(g,16) : [];
}
function connectionSamplesFromGeometry(g,steps=28){
  if(!g?.d)return[];
  const path=state._connectionSamplePath || (state._connectionSamplePath=document.createElementNS('http://www.w3.org/2000/svg','path'));
  path.setAttribute('d',g.d);
  let len=0;
  try{len=path.getTotalLength?.()||0;}catch{return[]}
  if(!len)return[];
  const pts=[];
  for(let i=0;i<=steps;i++){
    const p=path.getPointAtLength(len*i/steps);
    pts.push({x:p.x,y:p.y});
  }
  return pts;
}
function rebuildConnectionHitCache(){
  const t=perfNow();
  const items=[];
  for(const c of state.currentCanvas?.connections||[]){
    const g=connectionGeometry(c);
    if(!g)continue;
    const pts=connectionSamplesFromGeometry(g,16);
    if(pts.length>1){
      const xs=pts.map(p=>p.x), ys=pts.map(p=>p.y);
      items.push({connection:c,pts,bbox:{minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)}});
    }
  }
  state.connectionHitCache={dirty:false,items,buildMs:perfNow()-t,builtAt:Date.now()};
  perfRecord('rebuildConnectionHitCache', state.connectionHitCache.buildMs);
}
function getConnectionHitItems(){
  if(!state.connectionHitCache || state.connectionHitCache.dirty) rebuildConnectionHitCache();
  return state.connectionHitCache?.items||[];
}
function distPointSegment(p,a,b){ const dx=b.x-a.x,dy=b.y-a.y; if(dx===0&&dy===0)return Math.hypot(p.x-a.x,p.y-a.y); const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy),0,1); return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy)); }
function connectionAtWorld(p){ const th=18/state.viewport.scale; let best=null,bd=Infinity; for(const item of getConnectionHitItems()){const b=item.bbox; if(b && (p.x<b.minX-th || p.x>b.maxX+th || p.y<b.minY-th || p.y>b.maxY+th))continue; const pts=item.pts; for(let i=1;i<pts.length;i++){const d=distPointSegment(p,pts[i-1],pts[i]); if(d<bd){bd=d;best=item.connection}}} return bd<=th?best:null; }
function connectionAtClient(x,y){return connectionAtWorld(clientToWorld(x,y))}
function scheduleConnectionHover(x,y){
  if(!state.currentCanvas)return;
  if(!continuousConnectionHoverEnabled()){setHoveredConnection(null);return;}
  state.connectionHover.x=x;
  state.connectionHover.y=y;
  if(state.connectionHover.pending)return;
  state.connectionHover.pending=true;
  requestAnimationFrame(()=>{
    state.connectionHover.pending=false;
    if(state.connecting||state.isPanning||state.draggingNodes||state.resizingNode||state.selecting||state.draggingGroup||state.draggingBack||state.resizingCollapsedGroup||state.draggingMiniMap||!state.currentCanvas)return;
    const hit=connectionAtClient(state.connectionHover.x,state.connectionHover.y);
    setHoveredConnection(hit?.connection_id||null);
  });
}

function targetAtPoint(x,y){
  const elx=document.elementFromPoint(x,y);
  const dot=elx?.closest?.('.connector-dot');
  if(dot){
    const side=dot.classList.contains('left')?'left':'right';
    const n=dot.closest('.node'); if(n?.dataset.nodeId)return{id:n.dataset.nodeId,side};
    const g=dot.closest('.group-box'); if(g?.dataset.groupId)return{id:'group:'+g.dataset.groupId,side};
  }
  const node=elx?.closest?.('.node');
  if(node?.dataset.nodeId){const r=node.getBoundingClientRect(); return {id:node.dataset.nodeId,side:(x-r.left)<r.width/2?'left':'right'};}
  const group=elx?.closest?.('.group-box.collapsed');
  if(group?.dataset.groupId){const r=group.getBoundingClientRect(); return {id:'group:'+group.dataset.groupId,side:(x-r.left)<r.width/2?'left':'right'};}
  return null;
}

function startConnectorDrag(e,id,side){
  const s=subject(id); if(!s)return;
  e?.preventDefault?.(); e?.stopPropagation?.();
  if(state.tempConnectionPath) state.tempConnectionPath.remove();
  state.connecting={fromId:id,fromSide:side,fromPoint:pointOnSide(s,side)};
  document.body.classList.add('connecting-mode');
  state.tempConnectionPath=document.createElementNS('http://www.w3.org/2000/svg','path');
  state.tempConnectionPath.setAttribute('class','temp-connection-line');
  el.connectionLayer.appendChild(state.tempConnectionPath);
  moveConnectorDrag(e);
}

function moveConnectorDrag(e){
  if(!state.connecting||!state.tempConnectionPath||!e)return;
  const p=clientToWorld(e.clientX,e.clientY);
  const to={x:p.x,y:p.y,side:p.x>=state.connecting.fromPoint.x?'left':'right'};
  state.tempConnectionPath.setAttribute('d',curveD(state.connecting.fromPoint,to));
}
function cleanupConnector(){ document.body.classList.remove('connecting-mode'); state.tempConnectionPath?.remove(); state.tempConnectionPath=null; state.connecting=null; }

function endConnectorDrag(e){
  if(!state.connecting)return;
  const start={fromId:state.connecting.fromId,fromSide:state.connecting.fromSide};
  const t=targetAtPoint(e.clientX,e.clientY);
  const p=clientToWorld(e.clientX,e.clientY);
  cleanupConnector();
  if(t&&t.id!==start.fromId){addConnection(start.fromId,t.id,start.fromSide,t.side);return}
  showCreateMenuForPendingConnection(e.clientX,e.clientY,p,start);
}

function addConnection(from,to,fromSide=null,toSide=null){
  const a=subject(from),b=subject(to); if(!a||!b||from===to)return;
  if(!fromSide||!toSide){const s=chooseSides(a,b); fromSide||=s.from; toSide||=s.to;}
  const exists=(state.currentCanvas.connections||[]).some(c=>c.from===from&&c.to===to&&c.from_side===fromSide&&c.to_side===toSide);
  if(exists){toast('这两个连接点已经有连接','warn');return}
  const c={connection_id:'conn_'+rand(),from,to,from_side:fromSide,to_side:toSide,created_at:Date.now()};
  state.currentCanvas.connections.push(c);
  state.selectedConnectionId=c.connection_id;
  state.selectedIds.clear();
  renderSelectionOnly();
  renderConnections();
  updateMiniMap();
  scheduleSave();
}
function connectSelected(){ const ids=[...state.selectedIds]; if(ids.length!==2){toast('请选中 2 个节点后再连接','warn');return} const a=subject(ids[0]),b=subject(ids[1]); const s=chooseSides(a,b); addConnection(ids[0],ids[1],s.from,s.to); }
function deleteConnection(id){ state.currentCanvas.connections=(state.currentCanvas.connections||[]).filter(c=>c.connection_id!==id); state.selectedConnectionId=null; renderConnections(); updateMiniMap(); scheduleSave(); }
function connectionMenu(id,x,y){
  state.selectedConnectionId=id;
  renderConnections();
  showMenu(x,y,'连接线',[
    {label:'连接线颜色',action:()=>connectionColorMenu(x,y,id)},
    {separator:true},
    {label:'删除连接',hotkey:'Delete',danger:true,action:()=>deleteConnection(id)}
  ]);
}
function showCreateMenuForPendingConnection(x,y,p,start){ showMenu(x,y,'创建并连接',[{label:'文本',action:()=>{const n=createTextNodeRaw(p.x,p.y);renderCanvas();addConnection(start.fromId,n.node_id,start.fromSide,opposite(start.fromSide))}},{label:'文件夹',action:async()=>{const n=await createFolderNodeRaw(p.x,p.y);if(n){renderCanvas();addConnection(start.fromId,n.node_id,start.fromSide,opposite(start.fromSide))}}},{label:'图像',action:()=>chooseUploadAndConnect(p,'image/*',start)},{label:'视频',action:()=>chooseUploadAndConnect(p,'video/*',start)},{label:'音频',action:()=>chooseUploadAndConnect(p,'audio/*',start)},{label:'文档 / 文件',action:()=>chooseUploadAndConnect(p,'',start)},{label:'快捷方式',action:()=>createReferenceShortcutAndConnect(p,start)},{label:'取消连接',action:()=>{}}]); }

async function getMediaDims(file,type){ return new Promise(res=>{ if(!['image','video'].includes(type))return res(null); const url=URL.createObjectURL(file); if(type==='image'){const img=new Image(); img.onload=()=>{const d={width:img.naturalWidth,height:img.naturalHeight};URL.revokeObjectURL(url);res(d)}; img.onerror=()=>{URL.revokeObjectURL(url);res(null)}; img.src=url;}else{const v=document.createElement('video'); v.preload='metadata'; v.onloadedmetadata=()=>{const d={width:v.videoWidth||16,height:v.videoHeight||9};URL.revokeObjectURL(url);res(d)}; v.onerror=()=>{URL.revokeObjectURL(url);res(null)}; v.src=url;}}); }
function createNodeFromAsset(a,x,y,target=null){
  if(target){
    const n=findNode(target);
    if(!n)return null;
    n.type=a.type;
    n.asset_id=a.asset_id;
    n.title=a.name;
    if(a.type==='document')n.content=a.text_preview||'';
    n.updated_at=Date.now();
    selectOnly(n.node_id);
    renderCanvas();
    scheduleSave();
    return n;
  }
  const s=defaultSize(a.type,a);
  const n={
    node_id:'node_'+rand(),
    type:a.type,
    title:a.name,
    asset_id:a.asset_id,
    content:a.type==='document'?(a.text_preview||''):'',
    x,y,width:s.width,height:s.height,
    rotation:0,z_index:nextZ(),locked:false,collapsed:false,
    created_at:Date.now(),updated_at:Date.now()
  };
  state.currentCanvas.nodes.push(n);
  autoAdoptNodeToGroup(n,{x,y});
  selectOnly(n.node_id);
  return n;
}
function nativeApi(){ return window.folderGraphNative || window.foldergraphNative || null; }
function nativeFilePath(file){
  try{
    const api=nativeApi();
    if(api?.getPathForFile){ const p=api.getPathForFile(file); if(p) return p; }
    if(file?.path) return file.path;
  }catch{}
  return '';
}
function getDroppedPaths(files){ return (files||[]).map(f=>nativeFilePath(f)).filter(Boolean); }
function joinDisplayPath(root, rel){
  root=String(root||''); rel=String(rel||'').replaceAll('/', '\\').replace(/^\\+/, '');
  if(!rel) return root;
  return root.replace(/[\\/]+$/,'') + '\\' + rel;
}
function targetPathText(rel=''){ return joinDisplayPath(state.currentProject?.project_path||'', rel||''); }
function targetFolderForNode(n){ return n?.type==='folder' ? (n.managed_folder_path||'') : ''; }
function targetFolderForGroup(g){ return (g?.kind==='source' || g?.source_path) ? (g.folder_path||'') : ''; }
async function askImportMode(files, opts={}){
  const count=(files||[]).length;
  const targetRel=opts.targetFolderPath||'';
  const paths=getDroppedPaths(files);
  const canReference=paths.length===count && count>0;
  const target=targetPathText(targetRel);
  const targetKind=opts.targetKind||'画布空白处';
  const extra=opts.target ? '<p>你正在拖到已有素材节点上，可选择替换此节点或在附近新建节点。</p>' : '';
  const html=`<p>你正在导入 <b>${count}</b> 个文件。</p>${extra}<p>目标位置：</p><p style="overflow-wrap:anywhere;color:#333;background:#f3f6f7;border-radius:8px;padding:8px;">${esc(target)}</p><p style="color:#666;line-height:1.7;">位置类型：${esc(targetKind)}<br>引用源文件：不复制真实文件，只创建索引/快捷方式节点。<br>复制进入目标文件夹：复制到上方可见真实文件夹，不会写入 .foldergraph。</p>${canReference?'':'<p style="color:#b36b00;">当前环境无法读取原始绝对路径，因此只能复制进入目标文件夹。Electron 桌面版通常可引用源文件。</p>'}`;
  const buttons=[{text:'取消',action:'cancel'}];
  if(canReference) buttons.push({text:'引用源文件',action: opts.target ? 'replace_reference' : 'reference'});
  buttons.push({text: opts.target?'复制并替换':'复制进入目标文件夹',action: opts.target ? 'replace_copy' : 'copy',primary:true});
  if(opts.target) buttons.push({text:'在此位置新建节点',action:'new_copy'});
  const r=await modal({title:'导入文件',html,inputPlaceholder:null,buttons});
  return {...r, paths, canReference, targetRel};
}
async function importAssetsByPaths(paths, mode, targetFolderPath){
  const d=await api.post(`/api/projects/${state.currentProject.project_id}/assets/import-paths`,{paths,mode,target_folder_path:targetFolderPath||''});
  return d.assets||[];
}
async function copyUploadFiles(files, targetFolderPath){
  const out=[];
  for(const f of files){
    const fd=new FormData();
    fd.append('file',f);
    fd.append('canvas_id',state.currentCanvasId);
    fd.append('target_folder_path',targetFolderPath||'');
    const d=await api.form(`/api/projects/${state.currentProject.project_id}/assets/upload`,fd);
    const a=d.asset;
    if(!a.dimensions?.width){const dims=await getMediaDims(f,a.type); if(dims)a.dimensions=dims;}
    out.push(a);
  }
  return out;
}
async function upload(files,p,target=null,ask=true,opts={}){
  if(!ensure()||!files.length)return;
  let action='copy', paths=[], targetFolderPath=opts.targetFolderPath||'';
  let realTarget=target;
  if(ask){
    const r=await askImportMode(files,{...opts,target});
    if(r.action==='cancel')return;
    action=r.action;
    paths=r.paths;
    targetFolderPath=r.targetRel;
    if(action==='new_copy'){ realTarget=null; action='copy'; }
    if(action==='replace_reference'){ action='reference'; }
    if(action==='replace_copy'){ action='copy'; }
  }
  let assets=[];
  try{
    if(action==='reference' && paths.length===files.length){
      assets=await importAssetsByPaths(paths,'reference',targetFolderPath);
    }else if(action==='copy' && paths.length===files.length && nativeApi()?.isDesktop){
      assets=await importAssetsByPaths(paths,'copy',targetFolderPath);
    }else{
      assets=await copyUploadFiles(files,targetFolderPath);
    }
  }catch(e){
    toast('导入失败：'+e.message,'error'); return;
  }
  let i=0;
  for(const a of assets){
    state.assets.set(a.asset_id,a);
    createNodeFromAsset(a,p.x+(i%4)*30,p.y+Math.floor(i/4)*30,realTarget&&i===0?realTarget:null);
    i++;
  }
  renderCanvas(); updateMiniMap(); scheduleSave();
  toast((action==='reference'?'已创建引用节点':'已复制并导入') + `：${assets.length} 个文件`,'success');
}
function chooseUpload(p,accept=''){ const input=document.createElement('input'); input.type='file'; input.multiple=true; if(accept)input.accept=accept; input.onchange=()=>{const fs=[...input.files||[]]; if(fs.length)upload(fs,p)}; input.click(); }
async function uploadAndConnect(files,p,start){ await upload(files,p,null,true); const last=[...state.selectedIds][0]; if(last)addConnection(start.fromId,last,start.fromSide,opposite(start.fromSide)); }
function chooseUploadAndConnect(p,accept,start){ const input=document.createElement('input'); input.type='file'; input.multiple=true; if(accept)input.accept=accept; input.onchange=()=>{const fs=[...input.files||[]]; if(fs.length)uploadAndConnect(fs,p,start)}; input.click(); }
async function createReferenceShortcutAt(x,y){ const r=await modal({title:'创建快捷方式节点',html:'<p>请输入文件完整路径，或点击“选择文件”。</p>',inputValue:'',inputPlaceholder:'例如：D:\\素材库\\镜头001.psd',buttons:[{text:'取消',action:'cancel'},{text:'选择文件',action:'choose'},{text:'创建',action:'ok',primary:true}]}); let value=r.value, act=r.action; if(act==='choose'){value=await chooseFilePath(); if(!value)return; act='ok'} if(act!=='ok')return; const path=(value||'').trim(); if(!path)return; try{const d=await api.post(`/api/projects/${state.currentProject.project_id}/assets/reference`,{path}); state.assets.set(d.asset.asset_id,d.asset); createNodeFromAsset(d.asset,x,y); renderCanvas(); scheduleSave();}catch(e){toast('创建失败：'+e.message,'error')} }
async function createReferenceShortcutAndConnect(p,start){ await createReferenceShortcutAt(p.x,p.y); const last=[...state.selectedIds][0]; if(last)addConnection(start.fromId,last,start.fromSide,opposite(start.fromSide)); }
async function openAsset(id){ try{await api.post(`/api/projects/${state.currentProject.project_id}/assets/${id}/open`,{})}catch(e){toast('打开失败：'+e.message,'error')} }

async function revealLibraryNode(id){
  const n=findNode(id); if(!n)return;
  const p=n.managed_folder_path||n.library_folder_path||'';
  try{await api.post(`/api/projects/${state.currentProject.project_id}/folders/reveal`,{folder_path:p})}
  catch(e){toast('打开素材库路径失败：'+e.message,'error')}
}

async function revealAsset(id){ try{await api.post(`/api/projects/${state.currentProject.project_id}/assets/${id}/reveal`,{})}catch(e){toast('打开路径失败：'+e.message,'error')} }
async function revealFolderNode(id){ const n=findNode(id); if(!n)return; try{await api.post(`/api/projects/${state.currentProject.project_id}/folders/reveal`,{folder_path:n.managed_folder_path||''})}catch(e){toast('打开真实文件夹失败：'+e.message,'error')} }
function replaceNodeFile(id){ const n=findNode(id); if(!n)return; const input=document.createElement('input'); input.type='file'; input.onchange=()=>{const fs=[...input.files||[]]; if(fs.length)upload([fs[0]],{x:n.x,y:n.y},id,false)}; input.click(); }

function canvasMenu(x,y){
  if(!ensure())return;
  const p=clientToWorld(x,y);
  const items=[
    {label:'选择',action:()=>setTool('select')},
    {label:'拖动',hotkey:'Space',action:()=>setTool('pan')}
  ];
  if(state.selectedIds.size)items.push({separator:true},{label:`成组：已选中 ${state.selectedIds.size} 个节点`,hotkey:'Ctrl G',action:createCanvasGroupFromSelection});
  if(state.selectedConnectionId)items.push({separator:true},{label:'连接线颜色',action:()=>connectionColorMenu(x,y,state.selectedConnectionId)});
  if(state.selectedIds.size)items.push({label:'节点轮廓颜色',action:()=>nodeColorMenu(x,y)});
  items.push(
    {separator:true},
    {label:'序号节点',action:()=>seqNode(p.x,p.y)},
    {label:'注释节点',action:()=>noteNode(p.x,p.y)},
    {label:'文本',action:()=>textNode(p.x,p.y)},
    {label:'文件夹',action:()=>folderNode(p.x,p.y)},
    {separator:true},
    {label:'图像',action:()=>chooseUpload(p,'image/*')},
    {label:'视频',action:()=>chooseUpload(p,'video/*')},
    {label:'音频',action:()=>chooseUpload(p,'audio/*')},
    {label:'文档 / 文件',action:()=>chooseUpload(p,'')},
    {label:'快捷方式',action:()=>createReferenceShortcutAt(p.x,p.y)}
  );
  showMenu(x,y,'创建 / 工具',items);
}

document.addEventListener('paste',e=>{
  const t=e.target;
  if(t && (t.closest?.('.text-content') || t.closest?.('.note-content'))){
    e.preventDefault();
    const plain=(e.clipboardData||window.clipboardData).getData('text/plain');
    document.execCommand('insertText',false,plain);
  }
},true);

function nodeMenu(id,x,y){
  const n=findNode(id);
  if(!n)return;
  const a=n.asset_id?asset(n.asset_id):null;
  const selectedCount=state.selectedIds.size||0;
  const groupItem=selectedCount?[{label:`成组：已选中 ${selectedCount} 个节点`,hotkey:'Ctrl G',action:createCanvasGroupFromSelection}]:[];
  const colorItems=[{label:'节点轮廓颜色',action:()=>nodeColorMenu(x,y,state.selectedIds.has(id)?[...state.selectedIds]:[id])}];

  if(n.type==='library'){
    showMenu(x,y,n.title||'素材库',[
      {label:'打开真实路径',hotkey:'Alt O',action:()=>revealLibraryNode(id)},
      {label:'重新扫描素材库',disabled:true,action:()=>{}},
      {label:'调整预览数量',disabled:true,action:()=>{}},
      {separator:true},
      ...groupItem,
      ...colorItems,
      {label:'重命名',hotkey:'F2',action:()=>renameNode(id)},
      {separator:true},
      {label:'删除',hotkey:'Delete',danger:true,action:()=>{selectOnly(id);delSelected()}}
    ]);
    return;
  }

  if(n.type==='folder'){
    showMenu(x,y,n.title||'文件夹',[
      {label:'进入文件夹',hotkey:'Enter',action:()=>openFolder(id)},
      {label:'打开真实文件夹',hotkey:'Alt O',action:()=>revealFolderNode(id)},
      {separator:true},
      ...groupItem,
      ...colorItems,
      {label:'重命名',hotkey:'F2',action:()=>renameNode(id)},
      {separator:true},
      {label:'删除',hotkey:'Delete',danger:true,action:()=>{selectOnly(id);delSelected()}}
    ]);
    return;
  }

  if(n.type==='seq'){
    showMenu(x,y,n.title||'序号节点',[
      {label:'编辑序号',hotkey:'F2',action:()=>editSeqNode(id)},
      {label:'切换序号样式',action:()=>seqStyleMenu(x,y,id)},
      {separator:true},
      ...groupItem,
      ...colorItems,
      {separator:true},
      {label:'删除',hotkey:'Delete',danger:true,action:()=>{selectOnly(id);delSelected()}}
    ]);
    return;
  }

  if(n.type==='note'){
    showMenu(x,y,n.title||'注释节点',[
      {label:'重命名',hotkey:'F2',action:()=>renameNode(id)},
      {separator:true},
      ...groupItem,
      ...colorItems,
      {separator:true},
      {label:'删除',hotkey:'Delete',danger:true,action:()=>{selectOnly(id);delSelected()}}
    ]);
    return;
  }

  showMenu(x,y,n.title||'节点',[
    {label:'打开',hotkey:'Enter',disabled:!a,action:()=>openAsset(a.asset_id)},
    {label:'打开路径',hotkey:'Alt O',disabled:!a,action:()=>revealAsset(a.asset_id)},
    {label:'替换文件',disabled:!a,action:()=>replaceNodeFile(id)},
    {separator:true},
    ...groupItem,
    ...colorItems,
    ...(['image','video'].includes(n.type)?[
      {label:(mediaAspectLockEnabled(n)?'✓ 锁定原图比例':'□ 锁定原图比例'),action:()=>toggleMediaAspectLock(id)},
      {label:'按原图比例调整',action:()=>fitMediaNodeToAspect(id)}
    ]:[]),
    {label:'重命名',hotkey:'F2',action:()=>renameNode(id)},
    {separator:true},
    {label:'删除',hotkey:'Delete',danger:true,action:()=>{selectOnly(id);delSelected()}}
  ]);
}
async function renameNode(id){ const n=findNode(id); if(!n)return; const r=await modal({title:'重命名节点',html:'<p>当前只修改画布节点显示名，不影响真实文件名。</p>',inputValue:n.title||'',inputPlaceholder:'节点名称',buttons:[{text:'取消',action:'cancel'},{text:'确定',action:'ok',primary:true}]}); if(r.action!=='ok')return; n.title=(r.value||'未命名节点').trim(); n.updated_at=Date.now(); renderCanvas(); scheduleSave(); }
function delSelected(){ if(!ensure())return; if(state.selectedIds.size){const ids=new Set(state.selectedIds); state.currentCanvas.nodes=state.currentCanvas.nodes.filter(n=>!ids.has(n.node_id)); state.currentCanvas.connections=(state.currentCanvas.connections||[]).filter(c=>!ids.has(c.from)&&!ids.has(c.to)); for(const g of state.currentCanvas.groups||[])g.node_ids=(g.node_ids||[]).filter(id=>!ids.has(id)); state.selectedIds.clear(); state.selectedConnectionId=null; renderCanvas(); updateMiniMap(); scheduleSave(); return;} if(state.selectedConnectionId){deleteConnection(state.selectedConnectionId);return} toast('没有选中节点或连线','warn'); }

function scanOptionsModal(sum){ return new Promise(res=>{const c=sum.type_counts||{}; el.modalLayer.style.display='grid'; el.modalLayer.innerHTML=`<div class="modal"><h3>扫描当前文件夹</h3><div class="scan-summary"><div><b>${esc(sum.name||'当前文件夹')}</b></div><div>路径：${esc(sum.path||'')}</div><div>子文件夹：${sum.folder_count||0}　文件：${sum.file_count||0}</div><div>图片 ${c.image||0} / 视频 ${c.video||0} / 音频 ${c.audio||0} / 文档 ${c.document||0} / 设计 ${c.design||0} / 3D ${c.model3d||0} / 代码 ${c.code||0} / 压缩 ${c.archive||0} / 字体 ${c.font||0} / 其他 ${c.file||0}</div></div><div class="scan-grid"><div class="scan-field"><label>扫描深度</label><select id="scanDepth"><option value="1">只扫描当前层</option><option value="2">扫描两级</option></select></div><div class="scan-field"><label>展开方式</label><select id="scanMode"><option value="auto">自动</option><option value="direct">直接生成独立节点</option><option value="library">生成资产库节点</option></select></div><div class="scan-field"><label>直接节点数量上限</label><input id="scanDirectLimit" type="number" min="1" max="500" value="${Math.min(sum.file_count||20,20)||20}"></div><div class="scan-field"><label>资产库预览数量</label><input id="scanPreviewLimit" type="number" min="1" max="80" value="${Math.min(sum.file_count||12,12)||12}"></div><div class="scan-field"><label>自动模式阈值</label><input id="scanThreshold" type="number" min="1" max="500" value="20"></div></div><div class="modal-actions"><button data-a="cancel">取消</button><button data-a="ok" class="primary">开始扫描</button></div></div>`; el.modalLayer.querySelectorAll('button').forEach(b=>b.onclick=()=>{const a=b.dataset.a;if(a!=='ok'){el.modalLayer.style.display='none';el.modalLayer.innerHTML='';res({action:a});return} const out={action:'ok',depth:+$('scanDepth').value,mode:$('scanMode').value,direct_limit:+$('scanDirectLimit').value,preview_limit:+$('scanPreviewLimit').value,direct_threshold:+$('scanThreshold').value}; el.modalLayer.style.display='none';el.modalLayer.innerHTML='';res(out);}); }); }
function norm(p){return String(p||'').replaceAll('\\','/').replace(/\/+$/,'').toLowerCase()}
async function scanCurrentFolder(){ if(!ensure())return; try{const insp=await api.post(`/api/projects/${state.currentProject.project_id}/scan-folder/inspect`,{canvas_id:state.currentCanvasId,depth:1}); const sum=insp.summary||{}; const existing=(state.currentCanvas.groups||[]).find(g=>norm(g.source_path)===norm(sum.path)); if(existing){const r=await modal({title:'该文件夹已扫描过',html:`<p>当前画布已存在这个来源路径的结构组：</p><p style="overflow-wrap:anywhere;color:#555;">${esc(sum.path||'')}</p><p>继续扫描会追加一组重复节点。</p>`,inputPlaceholder:null,buttons:[{text:'取消',action:'cancel'},{text:'继续追加',action:'ok',primary:true}]}); if(r.action!=='ok')return;} const opt=await scanOptionsModal(sum); if(opt.action!=='ok')return; const d=await api.post(`/api/projects/${state.currentProject.project_id}/scan-folder`,{canvas_id:state.currentCanvasId,depth:opt.depth,mode:opt.mode,direct_limit:opt.direct_limit,preview_limit:opt.preview_limit,direct_threshold:opt.direct_threshold}); state.currentCanvas.nodes.push(...(d.nodes||[])); state.currentCanvas.connections.push(...(d.connections||[])); makeGroupForScannedResult(d); renderCanvas(); updateMiniMap(); scheduleSave(); toast('已扫描并创建结构组','success');}catch(e){toast('扫描失败：'+e.message,'error')} }

function blankTarget(t){return t===el.canvasViewport||t===el.canvasWorld||t===el.nodeLayer||t===el.connectionLayer||t===el.groupLayer}

function wheel(e){
  e.preventDefault();
  if(!state.currentCanvas)return;
  if(interactionBusyForViewport() || e.buttons){ return; }
  beginViewportInteraction('wheel',220);
  const r=el.canvasViewport.getBoundingClientRect();
  const mx=e.clientX-r.left,my=e.clientY-r.top;
  const old=state.viewport.scale;
  const ns=clamp(old*(e.deltaY<0?1.1:.9),.08,6);
  const wx=(mx-state.viewport.x)/old, wy=(my-state.viewport.y)/old;
  state.viewport.scale=ns;
  state.viewport.x=mx-wx*ns;
  state.viewport.y=my-wy*ns;
  applyViewport();
  renderBackNode();
  scheduleSave(false);
}
function startPan(e){ e.preventDefault(); state.isPanning=true; state.panStart={mx:e.clientX,my:e.clientY,x:state.viewport.x,y:state.viewport.y}; el.canvasViewport.classList.add('panning'); beginViewportInteraction('pan',260); }
function movePan(e){ if(!state.isPanning)return; beginViewportInteraction('pan',260); state.viewport.x=state.panStart.x+e.clientX-state.panStart.mx; state.viewport.y=state.panStart.y+e.clientY-state.panStart.my; applyViewport(); renderBackNode(); }
function endPan(){ if(!state.isPanning)return; state.isPanning=false; el.canvasViewport.classList.remove('panning'); beginViewportInteraction('pan-end',130); scheduleSave(false); }
function canvasDown(e){
  clearMenus();
  for(const g of state.currentCanvas?.groups||[])g.more_open=false;
  if(state.currentCanvas)renderGroups();
  if(!state.currentCanvas)return;
  if(state.tool==='pan'||state.spaceDown||e.button===1){startPan(e);return}
  const hit=connectionAtClient(e.clientX,e.clientY);
  if(e.button===0&&hit){state.selectedIds.clear();state.selectedConnectionId=hit.connection_id;state.activeGroupId=null;renderSelectionOnly();renderConnections();return}
  if(state.tool==='select'&&blankTarget(e.target)){
    state.activeGroupId=null;
    state.selectedConnectionId=null;
    if(!e.shiftKey){state.selectedIds.clear();state.focusNodeId=null;renderSelectionOnly()}
    renderGroups();
    startSelect(e);
  }
}
function startSelect(e){const p=clientToWorld(e.clientX,e.clientY); state.selecting={start:p,current:p}; updateSelectionBox();}
function moveSelect(e){ if(!state.selecting)return; state.selecting.current=clientToWorld(e.clientX,e.clientY); updateSelectionBox(); }
function updateSelectionBox(){ const s=state.selecting; if(!s){el.selectionBox.style.display='none';return} const x=Math.min(s.start.x,s.current.x),y=Math.min(s.start.y,s.current.y),w=Math.abs(s.current.x-s.start.x),h=Math.abs(s.current.y-s.start.y); Object.assign(el.selectionBox.style,{display:'block',left:x+'px',top:y+'px',width:w+'px',height:h+'px'}); }
function endSelect(e){ if(!state.selecting)return; const s=state.selecting,x1=Math.min(s.start.x,s.current.x),y1=Math.min(s.start.y,s.current.y),x2=Math.max(s.start.x,s.current.x),y2=Math.max(s.start.y,s.current.y); if(!e.shiftKey)state.selectedIds.clear(); for(const n of state.currentCanvas.nodes||[]){if(!(n.x+n.width<x1||n.x>x2||n.y+n.height<y1||n.y>y2))state.selectedIds.add(n.node_id)} state.selecting=null; updateSelectionBox(); renderSelectionOnly(); }
function canvasDblClick(e){ if(e.target.closest('.node')||e.target.closest('.group-box')||e.target.closest('.back-node'))return; const hit=connectionAtClient(e.clientX,e.clientY); if(hit){connectionMenu(hit.connection_id,e.clientX,e.clientY);return} canvasMenu(e.clientX,e.clientY); }
function canvasContext(e){ if(e.target.closest('.node')||e.target.closest('.group-box')||e.target.closest('.back-node'))return; e.preventDefault(); const hit=connectionAtClient(e.clientX,e.clientY); if(hit){connectionMenu(hit.connection_id,e.clientX,e.clientY);return} canvasMenu(e.clientX,e.clientY); }

function mouseMove(e){
  movePan(e); moveNodes(e); resizeMove(e); moveSelect(e); moveConnectorDrag(e); moveGroupDrag(e); moveBackDrag(e); moveCollapsedGroupResize(e);
  if(!state.connecting&&!state.isPanning&&!state.draggingNodes&&!state.resizingNode&&!state.selecting&&!state.draggingGroup&&!state.draggingBack&&!state.resizingCollapsedGroup&&!state.draggingMiniMap&&state.currentCanvas){
    scheduleConnectionHover(e.clientX,e.clientY);
  }
}

function mouseUp(e){
  endConnectorDrag(e);
  endPan();
  endDrag();
  endResize();
  endSelect(e);
  endGroupDrag();
  endBackDrag();
  endCollapsedGroupResize();
}
let miniMapPending=false; function updateMiniMapThrottled(){
  if(!el.miniMapPanel || el.miniMapPanel.classList.contains('hidden'))return;
  const now=perfNow();
  const busy=el.canvasViewport?.classList.contains('viewport-interacting') || state.isPanning || state.draggingMiniMap;
  const minGap=busy?180:90;
  const run=()=>{state.miniMapThrottleTimer=null; if(miniMapPending)return; miniMapPending=true; requestAnimationFrame(()=>{miniMapPending=false; state.miniMapLastAt=perfNow(); updateMiniMap();});};
  if(now-(state.miniMapLastAt||0) < minGap){
    if(!state.miniMapThrottleTimer) state.miniMapThrottleTimer=setTimeout(run, minGap-(now-(state.miniMapLastAt||0)));
    return;
  }
  run();
}
function miniMapColor(g){const rgb=groupColorRgb(g.color||'blue'); return{border:`rgba(${rgb},.75)`,bg:`rgba(${rgb},.10)`}}
function updateMiniMap(){ if(!el.miniMapContent||!state.currentCanvas||el.miniMapPanel.classList.contains('hidden'))return; const hidden=collapsedNodeIds(), nodes=(state.currentCanvas.nodes||[]).filter(n=>!hidden.has(n.node_id)), groups=state.currentCanvas.groups||[]; let box={minX:WORLD_CENTER-1000,minY:WORLD_CENTER-700,maxX:WORLD_CENTER+1000,maxY:WORLD_CENTER+700}; for(const n of nodes){box.minX=Math.min(box.minX,n.x);box.minY=Math.min(box.minY,n.y);box.maxX=Math.max(box.maxX,n.x+n.width);box.maxY=Math.max(box.maxY,n.y+n.height)} for(const g of groups){const r=groupRectForDisplay(g); if(!r)continue; box.minX=Math.min(box.minX,r.x);box.minY=Math.min(box.minY,r.y);box.maxX=Math.max(box.maxX,r.x+r.width);box.maxY=Math.max(box.maxY,r.y+r.height)} const r=el.canvasViewport.getBoundingClientRect(),vx=(0-state.viewport.x)/state.viewport.scale,vy=(0-state.viewport.y)/state.viewport.scale,vw=r.width/state.viewport.scale,vh=r.height/state.viewport.scale; box.minX=Math.min(box.minX,vx);box.minY=Math.min(box.minY,vy);box.maxX=Math.max(box.maxX,vx+vw);box.maxY=Math.max(box.maxY,vy+vh); const pad=260; box.minX-=pad;box.minY-=pad;box.maxX+=pad;box.maxY+=pad; const w=el.miniMapContent.clientWidth||300,h=el.miniMapContent.clientHeight||170,sc=Math.min(w/(box.maxX-box.minX||1),h/(box.maxY-box.minY||1)),ox=(w-(box.maxX-box.minX)*sc)/2,oy=(h-(box.maxY-box.minY)*sc)/2,mapX=x=>ox+(x-box.minX)*sc,mapY=y=>oy+(y-box.minY)*sc; state.miniMapTransform={box,sc,ox,oy,w,h}; el.miniMapContent.innerHTML=''; el.miniMapLines.innerHTML=''; el.miniMapLines.setAttribute('viewBox',`0 0 ${w} ${h}`); for(const g of groups){const gr=groupRectForDisplay(g); if(!gr)continue; const d=document.createElement('div'); d.className='mm-group '+makeGroupKindClass(g); const c=miniMapColor(g); Object.assign(d.style,{left:mapX(gr.x)+'px',top:mapY(gr.y)+'px',width:Math.max(6,gr.width*sc)+'px',height:Math.max(6,gr.height*sc)+'px',borderColor:c.border,background:c.bg}); el.miniMapContent.appendChild(d);} for(const c of state.currentCanvas.connections||[]){const geo=connectionGeometry(c); if(!geo)continue; const ax=mapX(geo.p1.x),ay=mapY(geo.p1.y),bx=mapX(geo.p2.x),by=mapY(geo.p2.y),dx=Math.max(16,Math.abs(bx-ax)*.35); const p=document.createElementNS('http://www.w3.org/2000/svg','path'); p.setAttribute('class','mm-line'); p.setAttribute('d',`M ${ax} ${ay} C ${ax+dx} ${ay}, ${bx-dx} ${by}, ${bx} ${by}`); el.miniMapLines.appendChild(p);} for(const n of nodes){const d=document.createElement('div'); d.className='mm-node'; Object.assign(d.style,{left:mapX(n.x)+'px',top:mapY(n.y)+'px',width:Math.max(4,n.width*sc)+'px',height:Math.max(4,n.height*sc)+'px'}); el.miniMapContent.appendChild(d);} const vp=document.createElement('div'); vp.className='mm-viewport'; Object.assign(vp.style,{left:mapX(vx)+'px',top:mapY(vy)+'px',width:Math.max(10,vw*sc)+'px',height:Math.max(10,vh*sc)+'px'}); el.miniMapContent.appendChild(vp); el.miniMapPanel.classList.toggle('dark',el.canvasShell.classList.contains('theme-dark')); }
function miniWorld(e){const m=(state.draggingMiniMap&&state.miniMapDragTransform)||state.miniMapTransform;if(!m)return null;const r=el.miniMapContent.getBoundingClientRect();return{x:(e.clientX-r.left-m.ox)/m.sc+m.box.minX,y:(e.clientY-r.top-m.oy)/m.sc+m.box.minY}}
function centerOnWorld(p,opt={}){if(!p)return; beginViewportInteraction('minimap',180); const r=el.canvasViewport.getBoundingClientRect(); state.viewport.x=r.width/2-p.x*state.viewport.scale; state.viewport.y=r.height/2-p.y*state.viewport.scale; applyViewport(); renderBackNode(); if(!opt.skipMiniMap) updateMiniMapThrottled(); }

function startMiniMap(e){
  if(!state.currentCanvas||e.button!==0)return;
  e.preventDefault(); e.stopPropagation();
  updateMiniMap();
  state.draggingMiniMap=true;
  state.miniMapDragTransform=state.miniMapTransform?JSON.parse(JSON.stringify(state.miniMapTransform)):null;
  el.miniMapContent.classList.add('dragging-viewport');
  centerOnWorld(miniWorld(e),{skipMiniMap:true});
  const onMove=ev=>moveMiniMap(ev);
  const onUp=ev=>{window.removeEventListener('pointermove',onMove,true); window.removeEventListener('pointerup',onUp,true); window.removeEventListener('pointercancel',onUp,true); endMiniMap();};
  window.addEventListener('pointermove',onMove,true);
  window.addEventListener('pointerup',onUp,true);
  window.addEventListener('pointercancel',onUp,true);
}

function moveMiniMap(e){
  if(!state.draggingMiniMap)return;
  e?.preventDefault?.();
  centerOnWorld(miniWorld(e),{skipMiniMap:true});
}

function endMiniMap(){
  if(!state.draggingMiniMap)return;
  state.draggingMiniMap=false;
  state.miniMapDragTransform=null;
  el.miniMapContent.classList.remove('dragging-viewport');
  updateMiniMapThrottled();
  scheduleSave(false);
}


// v2.9.2 Connection Hover Cache：性能检测面板，只做观测，不改变渲染架构。
function perfNow(){ return (window.performance && performance.now) ? performance.now() : Date.now(); }
function perfReset(){
  if(!state.perf) return;
  state.perf.startedAt=perfNow();
  state.perf.frameLast=0;
  state.perf.frameCount=0;
  state.perf.fps=0;
  state.perf.lastFrameMs=0;
  state.perf.maxFrameMs=0;
  state.perf.metrics={};
  state.perf.counts={};
  state.perf.totals={};
  updatePerfPanel(true);
}
function perfRecord(name, ms){
  const p=state.perf;
  if(!p) return;
  p.counts[name]=(p.counts[name]||0)+1;
  p.totals[name]=(p.totals[name]||0)+ms;
  const m=p.metrics[name] || (p.metrics[name]={last:0,max:0,avg:0,count:0});
  m.last=ms;
  m.max=Math.max(m.max||0,ms);
  m.count++;
  m.avg=p.totals[name]/Math.max(1,p.counts[name]);
}
function perfWrap(name, fn){
  return function(...args){
    const t=perfNow();
    try { return fn.apply(this,args); }
    finally { perfRecord(name, perfNow()-t); }
  };
}
function installPerfProbe(){
  if(state.perf.installed) return;
  state.perf.installed=true;
  state.perf.startedAt=perfNow();
  renderCanvas = perfWrap('renderCanvas', renderCanvas);
  renderNodes = perfWrap('renderNodes', renderNodes);
  renderConnections = perfWrap('renderConnections', renderConnections);
  updateMiniMap = perfWrap('updateMiniMap', updateMiniMap);
  applyViewport = perfWrap('applyViewport', applyViewport);
  wheel = perfWrap('wheel', wheel);
  connectionAtClient = perfWrap('connectionAtClient', connectionAtClient);
  requestAnimationFrame(perfFrameLoop);
}
function perfFrameLoop(t){
  const p=state.perf;
  if(p.frameLast){
    const d=t-p.frameLast;
    p.lastFrameMs=d;
    p.maxFrameMs=Math.max(p.maxFrameMs||0,d);
    p.frameCount++;
    if(!p._fpsStart) p._fpsStart=t;
    if(t-p._fpsStart>=1000){
      p.fps=Math.round((p.frameCount*1000)/(t-p._fpsStart));
      p.frameCount=0;
      p._fpsStart=t;
    }
  }
  p.frameLast=t;
  if(p.enabled && t-(p.lastPanelAt||0)>500){
    p.lastPanelAt=t;
    updatePerfPanel();
  }
  requestAnimationFrame(perfFrameLoop);
}
function currentWorldViewRect(bufferPx=0){
  if(!el.canvasViewport) return null;
  const r=el.canvasViewport.getBoundingClientRect();
  const s=Math.max(0.001,state.viewport.scale||1);
  const buf=bufferPx/s;
  return {
    x:(0-state.viewport.x)/s-buf,
    y:(0-state.viewport.y)/s-buf,
    width:r.width/s+buf*2,
    height:r.height/s+buf*2
  };
}
function rectIntersects(a,b){
  return !!a && !!b && !(a.x+a.width<b.x || a.x>b.x+b.width || a.y+a.height<b.y || a.y>b.y+b.height);
}
function perfCounts(){
  const canvas=state.currentCanvas;
  const nodes=canvas?.nodes||[];
  const groups=canvas?.groups||[];
  const conns=canvas?.connections||[];
  const hidden=collapsedNodeIds?.() || new Set();
  const view=currentWorldViewRect(0);
  const near=currentWorldViewRect(1200);
  let imageNodes=0, hiddenNodes=0, inView=0, nearView=0;
  for(const n of nodes){
    if(n.asset_id){ const a=asset(n.asset_id); if(a?.type==='image') imageNodes++; }
    if(hidden.has(n.node_id)) hiddenNodes++;
    const nr={x:n.x,y:n.y,width:n.width,height:n.height};
    if(rectIntersects(nr,view)) inView++;
    if(rectIntersects(nr,near)) nearView++;
  }
  const imgs=Array.from(document.querySelectorAll('#nodeLayer img'));
  let loadedImgs=0;
  for(const img of imgs) if(img.complete && img.naturalWidth>0) loadedImgs++;
  return {
    nodes:nodes.length,
    imageNodes,
    connections:conns.length,
    groups:groups.length,
    hiddenNodes,
    domNodes:document.querySelectorAll('#nodeLayer .node').length,
    svgPaths:document.querySelectorAll('#connectionLayer path').length,
    hitCache:state.connectionHitCache?.items?.length||0,
    miniMapNodes:document.querySelectorAll('#miniMapContent .mm-node').length,
    nodeImages:imgs.length,
    loadedImages:loadedImgs,
    inView,
    nearView,
    selected:state.selectedIds?.size||0,
    zoom:state.viewport.scale||1
  };
}
function fmtMs(v){ return (Number(v)||0).toFixed(2)+' ms'; }
function fmtNum(v){ return Number(v||0).toLocaleString('zh-CN'); }
function perfMetricRow(name,label){
  const m=state.perf.metrics[name]||{};
  const count=state.perf.counts[name]||0;
  return `<tr><td>${label}</td><td>${fmtMs(m.last)}</td><td>${fmtMs(m.avg)}</td><td>${fmtMs(m.max)}</td><td>${fmtNum(count)}</td></tr>`;
}
function updatePerfPanel(force=false){
  if(!state.perf?.enabled && !force) return;
  if(!el.perfContent) return;
  const c=perfCounts();
  const age=(perfNow()-(state.perf.startedAt||perfNow()))/1000;
  el.perfContent.innerHTML=`
    <div class="perf-grid">
      <div><b>${fmtNum(c.nodes)}</b><span>节点</span></div>
      <div><b>${fmtNum(c.imageNodes)}</b><span>图片节点</span></div>
      <div><b>${fmtNum(c.connections)}</b><span>连接线</span></div>
      <div><b>${fmtNum(c.groups)}</b><span>组</span></div>
      <div><b>${fmtNum(c.inView)}</b><span>视口内节点</span></div>
      <div><b>${fmtNum(c.nearView)}</b><span>视口附近节点</span></div>
      <div><b>${fmtNum(c.domNodes)}</b><span>DOM节点</span></div>
      <div><b>${fmtNum(c.svgPaths)}</b><span>SVG路径</span></div>
      <div><b>${fmtNum(c.hitCache)}</b><span>命中缓存</span></div>
      <div><b>${denseConnectionMode()?'开启':'关闭'}</b><span>密集线保护</span></div>
      <div><b>${fmtNum(c.loadedImages)}/${fmtNum(c.nodeImages)}</b><span>已加载图片</span></div>
      <div><b>${(c.zoom*100).toFixed(0)}%</b><span>缩放</span></div>
      <div><b>${state.perf.fps||0}</b><span>FPS</span></div>
      <div><b>${fmtMs(state.perf.maxFrameMs)}</b><span>最大帧间隔</span></div>
    </div>
    <table class="perf-table">
      <thead><tr><th>函数</th><th>最近</th><th>平均</th><th>最大</th><th>次数</th></tr></thead>
      <tbody>
        ${perfMetricRow('renderCanvas','整画布 renderCanvas')}
        ${perfMetricRow('renderNodes','节点 renderNodes')}
        ${perfMetricRow('renderConnections','连线 renderConnections')}
        ${perfMetricRow('drawConnectionCanvas','Canvas绘制 drawConnectionCanvas')}
        ${perfMetricRow('connectionAtClient','连线命中 connectionAtClient')}
        ${perfMetricRow('rebuildConnectionHitCache','命中缓存 rebuildCache')}
        ${perfMetricRow('updateMiniMap','小地图 updateMiniMap')}
        ${perfMetricRow('applyViewport','视角 applyViewport')}
        ${perfMetricRow('wheel','滚轮 wheel')}
      </tbody>
    </table>
    <div class="perf-note">统计已运行 ${age.toFixed(0)} 秒。本面板记录耗时；FolderGraph v0.0.1：真实文件保持原位，.foldergraph 只保存索引、画布、缩略图和缓存；运行时 LOD 切换后续版本实现。</div>`;
}
function setPerfPanelVisible(on){
  state.perf.enabled=!!on;
  el.perfPanel?.classList.toggle('hidden',!state.perf.enabled);
  el.perfBtn?.classList.toggle('active',state.perf.enabled);
  if(state.perf.enabled) updatePerfPanel(true);
}
function bindPerfPanel(){
  el.perfBtn && (el.perfBtn.onclick=()=>setPerfPanelVisible(!state.perf.enabled));
  el.perfCloseBtn && (el.perfCloseBtn.onclick=()=>setPerfPanelVisible(false));
  el.perfResetBtn && (el.perfResetBtn.onclick=()=>{perfReset();toast('性能统计已重置','success',900);});
}

function bind(){ el.createProjectBtn.onclick=createProject; el.chooseBasePathBtn.onclick=()=>chooseFolderInto(el.projectBasePath); el.openProjectBtn.onclick=openByPath; el.chooseOpenPathBtn.onclick=()=>chooseFolderInto(el.openProjectPath); el.toggleSidebarBtn.onclick=()=>{document.body.classList.toggle('sidebar-collapsed'); el.toggleSidebarBtn.textContent=document.body.classList.contains('sidebar-collapsed')?'显示侧栏':'隐藏侧栏'}; el.toolSelectBtn.onclick=()=>setTool('select'); el.toolPanBtn.onclick=()=>setTool('pan'); el.addTextBtn.onclick=()=>{const p=currentViewportCenter(); textNode(p.x,p.y)}; el.addFolderBtn.onclick=()=>{const p=currentViewportCenter(); folderNode(p.x,p.y)}; el.scanFolderBtn.onclick=scanCurrentFolder; el.connectBtn.onclick=connectSelected; el.groupSelectedBtn.onclick=createCanvasGroupFromSelection; el.deleteBtn.onclick=delSelected; el.undoBtn.onclick=undo; el.redoBtn.onclick=redo; el.fitViewBtn.onclick=fitView; el.themeBtn.onclick=async()=>{if(!ensure())return; state.currentProject.settings ||= {}; state.currentProject.settings.theme ||= {mode:'light',grid:'square'}; state.currentProject.settings.theme.mode=state.currentProject.settings.theme.mode==='dark'?'light':'dark'; applyTheme(); await api.put(`/api/projects/${state.currentProject.project_id}/settings`,{settings:state.currentProject.settings});}; el.gridBtn.onclick=async()=>{if(!ensure())return; state.currentProject.settings ||= {}; state.currentProject.settings.theme ||= {mode:'light',grid:'square'}; state.currentProject.settings.theme.grid=state.currentProject.settings.theme.grid==='dot'?'square':'dot'; applyTheme(); await api.put(`/api/projects/${state.currentProject.project_id}/settings`,{settings:state.currentProject.settings});}; el.canvasViewport.addEventListener('wheel',wheel,{passive:false}); el.canvasViewport.addEventListener('mousedown',canvasDown); el.canvasViewport.addEventListener('dblclick',canvasDblClick); el.canvasViewport.addEventListener('contextmenu',canvasContext); window.addEventListener('mousemove',mouseMove); window.addEventListener('mouseup',mouseUp); window.addEventListener('dragover',e=>{e.preventDefault(); if(state.currentCanvas)el.canvasViewport.classList.add('drag-over')}); window.addEventListener('drop',e=>{e.preventDefault(); el.canvasViewport.classList.remove('drag-over'); if(!state.currentCanvas){toast('请先创建或打开项目','warn');return} if(e.target.closest('.node'))return; const fs=[...e.dataTransfer.files||[]]; if(fs.length)upload(fs,clientToWorld(e.clientX,e.clientY),null,true,{targetFolderPath:state.currentCanvas?.folder_path||'',targetKind:'画布空白处'});}); window.addEventListener('dragstart',e=>{if(e.target.closest?.('.node'))e.preventDefault()},true); window.addEventListener('keydown',e=>{ if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveCanvas();return} if(editing(e.target))return;
      if(e.key==='Enter' && state.selectedIds.size===1){const id=[...state.selectedIds][0]; const n=findNode(id); const a=n?.asset_id?asset(n.asset_id):null; if(a){e.preventDefault();openAsset(a.asset_id);return} if(n?.type==='folder'){e.preventDefault();openFolder(id);return}}
      if(e.altKey && e.key.toLowerCase()==='o' && state.selectedIds.size===1){const id=[...state.selectedIds][0]; const n=findNode(id); const a=n?.asset_id?asset(n.asset_id):null; e.preventDefault(); if(a)revealAsset(a.asset_id); else if(n?.type==='folder')revealFolderNode(id); return}
      if(e.key==='F2' && state.selectedIds.size===1){e.preventDefault();renameNode([...state.selectedIds][0]);return}
      if(e.code==='Space'&&!state.spaceDown){state.spaceDown=true;el.canvasViewport.classList.add('pan-mode');e.preventDefault()} if(e.key==='Delete')delSelected(); if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();state.selectedConnectionId=null;state.selectedIds=new Set((state.currentCanvas?.nodes||[]).map(n=>n.node_id));renderSelectionOnly();renderConnections()} if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.shiftKey){e.preventDefault();undo()} if(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y')||((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='z')){e.preventDefault();redo()} }); window.addEventListener('keyup',e=>{if(e.code==='Space'){state.spaceDown=false;el.canvasViewport.classList.toggle('pan-mode',state.tool==='pan')}}); el.miniMapToggleBtn.onclick=e=>{e.stopPropagation();el.miniMapPanel.classList.add('hidden');el.miniMapFloatBtn.classList.add('show')}; el.miniMapFloatBtn.onclick=()=>{el.miniMapPanel.classList.remove('hidden');el.miniMapFloatBtn.classList.remove('show');updateMiniMap()}; el.miniMapContent.addEventListener('pointerdown',startMiniMap); window.addEventListener('beforeunload',()=>{if(!state.currentProject||!state.currentCanvas)return; try{state.currentCanvas.viewport={...state.viewport}; navigator.sendBeacon(`/api/projects/${state.currentProject.project_id}/canvas/${state.currentCanvasId}/beacon`,new Blob([JSON.stringify({canvas:state.currentCanvas})],{type:'application/json'}));}catch{}}); }
window.addEventListener('blur',()=>cancelTransientInteractions('window-blur'));
async function boot(){
  document.body.insertAdjacentHTML('beforeend',`<div class="version-pill"><span>FolderGraph v${APP_VERSION}</span><em>Early Test Build</em></div>`);
  installPerfProbe();
  bind();
  bindPerfPanel();
  setTool('select');
  center();
  applyViewport();
  const ps=await loadProjects();
  await autoOpen(ps);
  applyTheme();
  updateHistoryButtons();
  toast('FolderGraph v0.0.1 已启用：真实文件保持原位，.foldergraph 只保存索引、画布、缩略图和缓存；拖入时会确认引用或复制目标。','success',4200);
}
boot();
