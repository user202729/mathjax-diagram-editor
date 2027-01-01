const $ = id => document.getElementById(id);
const input = $('input'), output = $('output');
$('preamble').value=preamble();
let validTex='';
function previewSource(){return $('preamble').value+'\n'+validTex}
const canvas = document.querySelector('canvas');
let current,points=[],drag,slider;
let targets=[],nearby=[],press;
const colors={from:'#e6b800',to:'#008754',at:'#008754'};
function paintCoordinates(){
  const layers=[];
  for(const row of nearby)
    layers.push(`linear-gradient(#2874c6,#2874c6) 2px ${10+row*20-input.scrollTop}px / 3px 16px no-repeat padding-box`);
  for(const {key,from,end} of points){
    const lines=input.value.slice(0,from).split('\n');
    const y=(lines.length-1)*20-input.scrollTop;
    const col=lines.at(-1).length;
    const color=key==='from'?'#fff8d9':'#e2f5e6';
    layers.push(`linear-gradient(${color},${color}) calc(${col}ch - ${input.scrollLeft}px) ${y}px / ${end-from}ch 20px no-repeat content-box`);
  }
  input.style.background= [...layers,
    'var(--highlight,none) var(--position,0 0) / var(--width,0px) 20px no-repeat content-box',
    'linear-gradient(#ffe5e5,#ffe5e5) 0 var(--error-y,-100px) / 100% 20px no-repeat content-box padding-box var(--readonly,white)'].join(',');
}
const labels=new Map();
let labelHub;
function syncLabels(){
  if(!labelHub || !current) return;
  const batch=[];
  for(const [item,node] of labels){
    if(current.items[item]?.tex===node.tex) continue;
    const jax=labelHub.getJaxFor(node.math);
    if(jax) jax.Remove();
    node.remove();
    labels.delete(item);
  }
  current.items.forEach((item,i)=>{
    if(item.type!=='text' || labels.has(i)) return;
    const node=document.createElement('span');
    node.style.visibility='hidden';
    node.tex=item.tex;
    node.math=document.createElement('script');
    node.math.type='math/tex';
    node.math.textContent=item.tex;
    const baseline=document.createElement('i');
    baseline.style.display='inline-block';
    node.append(node.math,baseline);
    $('labels').append(node);
    labels.set(i,node);
    batch.push(node);
  });
  if(batch.length) labelHub.Queue(['Typeset',labelHub,batch],()=>{
    for(const node of batch) if(node.querySelector('.MathJax_PHTML')) node.style.visibility='visible';
    plot();
  });
}
function plot() {
  if (!current) return;
  targets=[];
  const [l,b,w,h] = drag?.frame || current.frame, W=canvas.clientWidth,H=canvas.clientHeight;
  const ratio=devicePixelRatio, scale=Math.min((W-42)/w,(H-42)/h);
  canvas.width=W*ratio; canvas.height=H*ratio;
  const c=canvas.getContext('2d');
  c.scale(ratio,ratio);
  const X=x=>W/2+(x-l-w/2)*scale, Y=y=>H/2-(y-b-h/2)*scale;
  const stroke=(x,y,u,v)=>{c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()};
  const step=10**Math.ceil(Math.log10(21/scale));
  if (!(step>0 && Number.isFinite(step))) return;
  if($('showGrid').checked){
    const ax=Math.min(W-16,Math.max(16,X(0))), ay=Math.min(H-16,Math.max(16,Y(0)));
    c.font='10px monospace'; c.fillStyle='#7a898a';
    for(let i=0;i<=Math.ceil(w/step);i++){
      const x=+(Math.ceil(l/step)*step+i*step).toPrecision(8);
      if(x>l+w) break;
      c.strokeStyle=x===0?'#b6bfc2':'#edf0ef';stroke(X(x),0,X(x),H);
      c.fillText(x,X(x)+3,ay+12);
    }
    for(let i=0;i<=Math.ceil(h/step);i++){
      const y=+(Math.ceil(b/step)*step+i*step).toPrecision(8);
      if(y>b+h) break;
      c.strokeStyle=y===0?'#b6bfc2':'#edf0ef';stroke(0,Y(y),W,Y(y));
      if(y!==0)c.fillText(y,ax+4,Y(y)-4);
    }
  }
  if($('showFrame').checked){
    const [left,bottom,width,height]=current.frame;
    const border=new Path2D();
    border.rect(X(left),Y(bottom+height),width*scale,height*scale);
    targets.push({row:current.frameRow,path:border,stroke:1});
    c.strokeStyle='#bac8c3';c.setLineDash([4,4]);c.strokeRect(X(left),Y(bottom+height),width*scale,height*scale);c.setLineDash([]);
  }
  c.fillStyle=c.strokeStyle='black';
  const em=scale*18/37.795;
  for(const [i,item] of current.items.entries()){
    const [x,y]=item.at || item.from;
    const path=new Path2D();
    c.save();c.translate(X(x),Y(y));
    switch(item.type){
      case 'line':
        c.lineWidth=item.thickness*scale;
        path.moveTo(0,0);path.lineTo(X(item.to[0])-X(x),Y(item.to[1])-Y(y));c.stroke(path);break;
      case 'circle':path.arc(0,0,.21*em*fontSizes[item.fontsize],0,2*Math.PI);c.fill(path);break;
      case 'diamond':{
        const side=item.size*scale/Math.SQRT2;
        c.rotate(Math.PI/4);path.rect(-side/2,-side/2,side,side);c.fill(path);break;
      }
      case 'rect':path.rect(-item.width*scale/2,-item.height*scale/2,item.width*scale,item.height*scale);c.fill(path);break;
      case 'text':{
        const [dx,dy]=textOffset(item.horizontal,item.vertical,1);
        const u0=dx*item.gap*scale,v0=-dy*item.gap*scale;
        const node=labels.get(i);
        if(node){
          node.style.fontSize=`${em*fontSizes[item.fontsize]}px`;
          if(node.style.visibility==='visible'){
            const {width,height}=node.getBoundingClientRect();
            const u=u0+(dx-1)*width/2;
            const v=v0-(dy>0?height:dy<0?0:node.lastChild.offsetTop);
            node.style.left=`${X(x)+u}px`;
            node.style.top=`${Y(y)+v}px`;
            path.rect(u,v,width,height);
            break;
          }
        }
        c.font=`${em*fontSizes[item.fontsize]}px Georgia,serif`;
        c.textAlign=dx<0?'right':dx>0?'left':'center';
        c.textBaseline=dy<0?'top':'alphabetic';
        const text=item.tex.replace(/^\\text\{([^{}]*)\}$/, '$1');
        const m=c.measureText(text);
        path.rect(u0-m.actualBoundingBoxLeft,v0-m.actualBoundingBoxAscent,
          m.actualBoundingBoxLeft+m.actualBoundingBoxRight,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent);
        c.fillText(text,u0,v0);break;
      }
    }
    const screen=new Path2D();
    screen.addPath(path,new DOMMatrix().scale(1/ratio).multiply(c.getTransform()));
    targets.push({row:item.row,path:screen,stroke:item.type==='line'?c.lineWidth:0});
    c.restore();
  }
  for (const point of points) {
    const x=X(point.x), y=Y(point.y);
    Object.assign(point,{px:x,py:y,scale});
    c.strokeStyle=colors[point.key];c.lineWidth=2;
    stroke(x-14,y,x+14,y);stroke(x,y-14,x,y+14);
  }
}
function hover(e){
  const c=canvas.getContext('2d');
  c.save();c.resetTransform();c.lineCap=c.lineJoin='round';
  nearby=!e || $('status').textContent ? [] : targets.filter(({path,stroke})=>{
    c.lineWidth=stroke+12; // Six pixels of tolerance on either side.
    return (!stroke && c.isPointInPath(path,e.offsetX,e.offsetY)) ||
      c.isPointInStroke(path,e.offsetX,e.offsetY);
  }).map(t=>t.row).sort((a,b)=>a-b);
  c.restore();
  paintCoordinates();
}
canvas.onpointerleave=()=>hover(null);
canvas.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0) return;
  press=e;
  canvas.setPointerCapture(e.pointerId);
  const distance=p=>Math.hypot(e.offsetX-p.px,e.offsetY-p.py);
  const point=points.slice().sort((a,b)=>distance(a)-distance(b))[0];
  if (!point || distance(point)>18) return;
  e.preventDefault();
  input.focus({preventScroll:true});
  drag={...point,point,frame:current.frame,left:e.clientX,top:e.clientY};
  input.style.removeProperty('--highlight');
};
canvas.onpointermove=e=>{
  if(!e.isPrimary) return;
  if(press && Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)<4) return;
  press=null;
  if(!drag) return hover(e);
  nearby=[];
  if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
  const x=drag.x+(e.clientX-drag.left)/drag.scale;
  const y=drag.y-(e.clientY-drag.top)/drag.scale;
  const point=drag.point;
  const ix=Math.round(x),iy=Math.round(y),limit=Math.min(.15,6/drag.scale);
  const snap=Math.abs(x-ix)<=limit && Math.abs(y-iy)<=limit;
  point.x=snap?ix:+x.toFixed(2);
  point.y=snap?iy:+y.toFixed(2);
  const next=`${point.x},${point.y}`;
  input.setRangeText(next,point.from,point.end,'end');
  const delta=point.from+next.length-point.end;
  for(const p of points) if(p.from>=point.end){p.from+=delta;p.end+=delta}
  point.end+=delta;
  update();
};
canvas.onpointerup=e=>{
  if(!e.isPrimary) return;
  hover(e.pointerType==='touch' && !press ? null : e);
  if(!press || !nearby.length) return;
  const row=input.value.slice(0,input.selectionStart).split('\n').length-1;
  const next=nearby.find(n=>n>row) ?? nearby[0];
  const pos=input.value.split('\n').slice(0,next).reduce((n,line)=>n+line.length+1,0);
  input.focus({preventScroll:true});
  input.setSelectionRange(pos,pos);
  input.scrollLeft=0;
  if(next*20<input.scrollTop || next*20+36>input.scrollTop+input.clientHeight)
    input.scrollTop=next*20- input.clientHeight/2+18;
};
canvas.onlostpointercapture=e=>{
  if(!e.isPrimary) return;
  press=drag=null;showOptions();
};
$('showGrid').onchange=$('showFrame').onchange=plot;
new ResizeObserver(plot).observe(canvas);

// Each iframe gets a separate MathJax global. Never interpolate user input into HTML.
function startRenderer() {
  const mode=frameElement.title;
  const box=document.querySelector('main');
  function fit() {
    const s=Math.min(1,(innerWidth-20)/box.offsetWidth,(innerHeight-20)/box.offsetHeight);
    box.style.transform=`translate(-50%,-50%) scale(${s})`;
  }
  new ResizeObserver(fit).observe(box);
  addEventListener('resize',fit);
  function error(message){box.textContent=message;box.style.color='firebrick'}
  const math=document.createElement('script');
  math.type='math/tex; mode=display';math.textContent=parent.previewSource();box.append(math);
  window.MathJax={
    jax:['input/TeX','output/'+mode],
    extensions:['TeX/bbox.js'],menuSettings:{renderer:mode},messageStyle:'none',
    SVG:{useFontCache:false},
    'HTML-CSS':{availableFonts:[],webFont:'TeX'},'fast-preview':{disabled:mode!=='PreviewHTML'},
    AuthorInit(){
      MathJax.Hub.Register.StartupHook('End Jax',()=>{MathJax.Hub.setRenderer(mode)});
      MathJax.Hub.Register.StartupHook('End',()=>{
        const jax=MathJax.Hub.getJaxFor(math);
        if (!jax) return error('MathJax could not initialize');
        window.render=()=>MathJax.Hub.Queue(['Text',jax,parent.previewSource()]);
        if (jax.originalText!==parent.previewSource()) window.render();
      });
    }
  };
  const script=document.createElement('script');
  script.src='https://cdn.jsdelivr.net/npm/mathjax@2.7.9/MathJax.js?config=TeX-AMS_HTML';
  script.onerror=()=>error('Cannot load MathJax from jsDelivr. Check your connection and reload.');
  document.head.append(script);
}
const page=`<!doctype html><meta charset="utf-8"><style>
body{margin:0;overflow:hidden;font:18px serif}
main{position:absolute;left:50%;top:50%;width:max-content}.MathJax_SVG_Display,.MathJax_Display{margin:0!important}
</style><body><main></main><script>(${startRenderer})();<\/script>`;
let timer;
const example=input.value;
$('example').onclick=()=>{
  setMode(false);
  input.value=example;
  input.setSelectionRange(0,0);
  input.focus();
  update();
  showOptions();
};
let urlTimer,revision=0;
function saveDrawing(source){
  const id=++revision;
  clearTimeout(urlTimer);
  urlTimer=setTimeout(async()=>{
    try{
      const stream=new Blob([source]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
      const data=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))
        .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
      if(id===revision) history.replaceState(null,'','#dg='+data);
    }catch(error){console.warn('Could not update drawing URL',error)}
  },200);
}
async function loadDrawing(){
  const id=++revision;
  clearTimeout(urlTimer);
  let source=example;
  if(location.hash.startsWith('#dg=')){
    try{
      const data=atob(location.hash.slice(4).replaceAll('-','+').replaceAll('_','/'));
      const bytes=Uint8Array.from(data,c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      source=await new Response(stream).text();
    }catch(error){
      if(id===revision) $('status').textContent='Could not load drawing from URL.';
      return;
    }
  }
  if(id!==revision) return;
  setMode(false);
  input.value=source;
  input.setSelectionRange(0,0);
  update(false);
  showOptions();
}
function update(save=true){
  nearby=[];
  if (drag || slider) paintCoordinates();
  clearTimeout(timer);
  try {
    const source=input.value;
    const drawing=parseCommands(source);
    if(output.readOnly) output.value=generateTeX(drawing);
    if(save) saveDrawing(source);
    validTex=output.value;
    current=drawing;
    syncLabels();
    plot();
    $('status').textContent='';
    $('mode').disabled=false;
    timer=setTimeout(()=>document.querySelectorAll('iframe').forEach(f=>f.contentWindow.render?.()),300);
  }catch(e){
    $('mode').disabled=true;
    $('status').className='error';$('status').textContent=e.message;
  }
}
for (const [name,template] of Object.entries({
  line:'from=0,0 to=1,1',
  circle:'at=0,0',
  rect:'at=0,0',
  diamond:'at=0,0',
  text:'at=0,0 tex=\\text{Label}'
})) {
  const button=document.createElement('button');
  button.textContent=name;
  button.onclick=()=>{
    const pos=input.selectionStart;
    const start=input.value.slice(0,pos).lastIndexOf('\n')+1;
    const line=input.value.slice(start).split('\n')[0];
    const at=start+line.length;
    const prefix=line.trim()?'\n':'';
    input.setRangeText(`${prefix}${name} ${template}`,at,at,'end');
    input.focus();
    const caret=at+prefix.length+name.length;
    input.setSelectionRange(caret,caret);
    update();
    showOptions();
  };
  $('insert').append(button,' ');
}
function showOptions(){
  if(input.readOnly) return;
  const error=$('status').textContent.match(/^Line (\d+):/);
  input.style.setProperty('--error-y',error?`${(error[1]-1)*20-input.scrollTop}px`:'-100px');
  if (drag || slider) return;
  const panel=$('options'), pos=input.selectionStart;
  const before=input.value.slice(0,pos), start=before.lastIndexOf('\n')+1;
  const line=input.value.slice(start).split('\n')[0];
  const [head]=line.split(/\s+tex=/);
  const type=head.trim().split(/\s/)[0];
  points=[];
  if (!$('status').textContent && Object.hasOwn(commands,type)) {
    for (const m of head.matchAll(/\b(from|to|at)=(\S+)/g)) {
      const [token,key,value]=m, end=start+m.index+token.length;
      const [x,y]=value.split(',').map(Number);
      points.push({key,x,y,from:end-value.length,end});
    }
  }
  canvas.style.touchAction=points.length?'none':'';
  paintCoordinates();
  plot();
  input.style.removeProperty('--highlight');
  const defaults=$('defaults');
  defaults.textContent='';
  if (!Object.hasOwn(commands,type)) {
    panel.textContent='';
    return;
  }
  function highlight(from,value) {
    // Paint behind the value without changing the user's text selection.
    const column=line.slice(0,from-start).replace(/\t/g,'  ').length;
    const row=before.split('\n').length-1;
    input.style.setProperty('--highlight','linear-gradient(#e4eefb,#e4eefb)');
    input.style.setProperty('--width',`${value.length}ch`);
    input.style.setProperty('--position',`calc(${column}ch - ${input.scrollLeft}px) ${row*20-input.scrollTop}px`);
  }
  const text=type==='text' && line.slice(head.length).match(/^\s+tex=(.*)/);
  if (text && pos>start+head.length) {
    highlight(start+line.length-text[1].length,text[1].trimEnd());
  }
  const present=new Set(head.split(/\s+/).map(token=>token.split('=')[0]));
  for (const [key,value] of Object.entries(commands[type])) {
    if (present.has(key)) continue;
    if (value===null) {
      defaults.append(key+' ');
      continue;
    }
    if (!defaults.querySelector('button')) defaults.append('Click to insert default: ');
    const button=document.createElement('button');
    button.textContent=`${key}=${value}`;
    button.onclick=()=>{
      const at=start+input.value.slice(start).split(/\n|\s+tex=/)[0].trimEnd().length;
      input.setRangeText(' '+button.textContent,at,at,'end');
      input.focus();
      update();
      showOptions();
    };
    defaults.append(button,' ');
  }
  if(type==='text' && !text) defaults.append('tex= followed by MathJax source (last argument)');
  for (const match of head.matchAll(/(\S+)=(\S*)/g)) {
    const [token,key,value]=match, end=start+match.index+token.length;
    if (!Object.hasOwn(commands[type],key) || pos<start+match.index || pos>end) continue;
    const from=end-value.length;
    highlight(from,value);
    panel.textContent=key+': ';
    let last=end;
    if (commands[type][key]!==null) {
      const remove=document.createElement('button');
      remove.textContent=`Reset (${commands[type][key]})`;
      remove.onclick=()=>{
        const at=start+head.slice(0,match.index).trimEnd().length;
        input.setRangeText('',at,last,'end');
        input.focus();
        update();
        showOptions();
      };
      panel.append(remove,' ');
    }
    function replace(next){
      input.setRangeText(next,from,last,'end');
      for (const p of points) if (p.from>=last) {
        p.from+=from+next.length-last;
        p.end+=from+next.length-last;
      }
      last=from+next.length;
      input.style.setProperty('--width',`${next.length}ch`);
      update();
    }
    if (['at','from','to'].includes(key)) {
      panel.append('Drag the crosshair on the canvas.');
      return;
    }
    if (!Object.hasOwn(choices,key)) {
      const n=Number(value);
      if (!value || !Number.isFinite(n)) return;
      const range=document.createElement('input'), readout=document.createElement('span');
      range.type='range';
      range.setAttribute('aria-label',key);
      const limit=Math.max(Math.abs(n)*2,key==='thickness'? .3 : type==='frame'?10:2);
      range.min=['gap','baseline'].includes(key)?-limit:.01;
      range.max=limit;range.step=.01;range.value=n;
      readout.textContent=value;
      range.oninput=()=>{
        slider=range;
        replace(range.value);
        readout.textContent=range.value;
      };
      range.onblur=()=>{slider=null};
      range.onchange=()=>{if(document.activeElement!==range) slider=null};
      panel.append(range,readout);
      return;
    }
    for (const option of choices[key]) {
      const button=document.createElement('button');
      button.textContent=option;
      button.disabled=option===value;
      button.onclick=()=>{
        input.setRangeText(option,from,end,'end');
        input.focus();
        update();
        showOptions();
      };
      panel.append(button,' ');
    }
    return;
  }
  panel.textContent='';

}
function setMode(editTex){
  input.readOnly=editTex;
  output.readOnly=!editTex;
  $('mode').textContent=editTex?'Edit commands':'Edit TeX';
  $('texError').textContent='';
  for(const id of ['insert','defaults','options']) $(id).hidden=editTex;
  if(editTex){
    points=[];
    canvas.style.touchAction='';
    input.style.removeProperty('--highlight');
    paintCoordinates();
    plot();
  }
}
$('mode').onclick=()=>{
  if(input.readOnly && output.value!==validTex){
    if(!confirm('Discard invalid TeX edits and return to the last valid drawing?')) return;
    output.value=validTex;
  }
  setMode(output.readOnly);
  (input.readOnly?output:input).focus();
  showOptions();
};
output.oninput=()=>{
  try{
    input.value=texToCommands(output.value);
  }catch(error){
    $('texError').textContent=error.message;
    return;
  }
  $('texError').textContent='';
  paintCoordinates();
  update();
};
input.oninput=()=>{update();showOptions()};
input.onselectionchange=showOptions;
input.onscroll=()=>{paintCoordinates();showOptions()};
new ResizeObserver(paintCoordinates).observe(input);
addEventListener('hashchange',loadDrawing);
loadDrawing();
document.querySelectorAll('iframe').forEach(f=>f.srcdoc=page);
window.MathJax={
  jax:['input/TeX','output/PreviewHTML'],menuSettings:{renderer:'PreviewHTML'},
  messageStyle:'none',skipStartupTypeset:true,showMathMenu:false,
  AuthorInit(){
    MathJax.Hub.Register.StartupHook('End Jax',()=>{MathJax.Hub.setRenderer('PreviewHTML')});
    MathJax.Hub.Register.StartupHook('End',()=>{
      labelHub=MathJax.Hub;
      syncLabels();
    });
  }
};
