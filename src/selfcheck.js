  // Single post-upgrade check of the local translation path. Use original English
  // setting labels from m417z's Taskbar Thumbnail Size 1.2.1, never preset answers.
  function checkMtOnce(){
    if(!active || !enabled || !supported || !send || !autoButton.isConnected || checkMtOnce.done)return;
    checkMtOnce.done=true;
    const key='wh-zh-mt:first-check:20270101b';
    try{if(localStorage.getItem(key))return;localStorage.setItem(key,'1');}catch{return;}
    const inputs=["Thumbnail size (percentage)","Use absolute sizing","Minimum width (pixels)","Minimum height (pixels)","Maximum width (pixels)","Maximum height (pixels)","Preserve aspect ratio"];
    const box=document.createElement('aside');
    box.dataset.zhCheck='';box.setAttribute('role','status');
    box.style.cssText='position:fixed;right:24px;bottom:24px;z-index:1200;width:min(474px,90vw);padding:16px 20px 18px;box-sizing:border-box;box-shadow:0 10px 34px #0009;border:1px solid #485360;border-radius:8px;background:#191d21;color:#f1f4f7;font:14px/1.55 "Microsoft YaHei UI",sans-serif';
    const header=document.createElement('div');
    header.style.cssText='display:flex;gap:8px;align-items:center;font-weight:600;font-size:16px';
    const title=document.createElement('span');
    title.textContent='本机翻译自检';
    const count=document.createElement('span');count.style.cssText='color:#7dd3fc;font-size:13px;margin-right:auto;';
    count.textContent='正在翻译…';
    const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='关闭';
    dismiss.style.cssText='background:transparent;border:0;cursor:pointer;color:#aec4d7;font-size:13px';
    header.append(title,count,dismiss);box.append(header);
    const desc=document.createElement('div');
    desc.style.cssText='color:#aab9c5;font-size:13px;margin:4px 0 10px';
    desc.textContent='任务栏缩略图大小 1.2.1 · 英文设置样本 · 只读，未安装插件';
    box.append(desc);
    const cells=[];
    for(const line of inputs){
      const row=document.createElement('div');
      row.style.cssText='display:grid;grid-template-columns:1.3fr 1fr;gap:10px;border-top:1px solid #333b42;padding:6px 0';
      const src=document.createElement('span');src.style.color='#aab9c5';src.textContent=line;
      src.setAttribute('data-zh-sample-source','');
      const dst=document.createElement('span');dst.setAttribute('data-zh-check-text','');dst.textContent=line;
      cells.push(dst);row.append(src,dst);box.append(row);
    }
    const info=new MutationObserver(()=>{
      const n=cells.filter(c=>/[\u3400-\u9fff]/.test(c.textContent)).length;
      const message=n+' / '+inputs.length+' 项已译';
      if(count.textContent!==message)count.textContent=message;
    });
    for(const c of cells)info.observe(c,{childList:true,subtree:true,characterData:true});
    const remove=()=>{info.disconnect();box.remove();};
    dismiss.addEventListener('click',remove);
    const onPageChange=()=>{remove();};
    window.addEventListener('hashchange',onPageChange,{once:true});
    document.body.append(box);
    setTimeout(()=>{remove();window.removeEventListener('hashchange',onPageChange);},35000);
  }
