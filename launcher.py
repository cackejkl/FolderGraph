import socket, threading, time, webbrowser
import uvicorn
from app import app
DEFAULT_PORT=7012
def free(port):
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
        s.settimeout(.25); return s.connect_ex(('127.0.0.1',port))!=0
def find(start=DEFAULT_PORT):
    for p in range(start,start+50):
        if free(p): return p
    return start
def choose(default,suggested):
    try:
        import tkinter as tk
        root=tk.Tk();root.title('FolderGraph 启动设置');root.geometry('420x210');root.attributes('-topmost',True)
        tk.Label(root,text=f'默认端口 {default} 已被占用。\n\n请输入新端口，或取消启动。',justify='left',anchor='w').pack(padx=18,pady=(18,8),fill='x')
        ent=tk.Entry(root);ent.insert(0,str(suggested));ent.pack(padx=18,pady=6,fill='x');res={'p':None}
        def ok():
            try: res['p']=int(ent.get().strip());root.destroy()
            except Exception: pass
        def cancel(): root.destroy()
        fr=tk.Frame(root);fr.pack(pady=12);tk.Button(fr,text='使用此端口启动',command=ok,width=16).pack(side='left',padx=6);tk.Button(fr,text='取消',command=cancel,width=10).pack(side='left',padx=6);root.mainloop();return res['p']
    except Exception: return suggested
def run(port): uvicorn.run(app,host='127.0.0.1',port=port,log_level='info')
def main():
    port=DEFAULT_PORT
    if not free(port):
        port=choose(DEFAULT_PORT,find(DEFAULT_PORT+1))
        if not port: print('已取消启动'); return
    url=f'http://127.0.0.1:{port}'; print('FolderGraph 桌面版启动中：',url)
    threading.Thread(target=run,args=(port,),daemon=True).start(); time.sleep(1.5)
    try:
        import webview
        webview.create_window('FolderGraph FolderGraph',url,width=1400,height=900)
        webview.start()
    except Exception as e:
        print('pywebview 启动失败，改用系统浏览器打开：',e); webbrowser.open(url)
        while True: time.sleep(1)
if __name__=='__main__': main()
