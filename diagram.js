const fontSizes = {tiny:.5,scriptsize:.7,small:.85,normalsize:1,large:1.2,Large:1.44,LARGE:1.73,huge:2.07,Huge:2.49};
// null marks required arguments; other values are defaults.
const commands = {
  frame: {from:null, to:null, baseline:0},
  line: {from:null, to:null, thickness:.05},
  circle: {at:null, fontsize:'normalsize'},
  rect: {at:null, width:.2, height:.2},
  diamond: {at:null, size:.28},
  text: {at:null, horizontal:'center', vertical:'above', fontsize:'normalsize', gap:.3}
};
const choices = {horizontal:['left','center','right'], vertical:['above','below','baseline'], fontsize:Object.keys(fontSizes)};

function number(n) {
  if (!Number.isFinite(n)) throw new Error('Expected a finite coordinate');
  return String(+n.toFixed(5));
}

function positiveLength(n) {
  if (!(n > 0)) throw new Error('Expected a positive length');
  return n;
}

function preamble() {
  // A zero-width rule sets an explicit HTML baseline instead of guessing font metrics.
  // MathJax SVG uses an upward y axis and rotates around the local (0,0).
  const base = String.raw`\bbox[display:inline-block;transform-origin:0 2em;transform:rotate(-#1deg)]{\rule{0em}{2em}#2}`;
  // Inline HTML spans ignore transforms; SVG groups still apply them.
  const turn = String.raw`\bbox[display:inline;transform:rotate(calc(2 * #1deg))]{${base}}`;
  return String.raw`\def\dgput#1#2#3{\rlap{\kern#1cm\raise#2cm{#3}}}
\def\dgrect#1#2#3{\rule[-#1cm]{#2cm}{#3cm}}
\def\dgturn#1#2{${turn}}
\def\dgcenter#1{\bbox[display:inline-block;transform-box:fill-box;translate:-50%]{#1}}
\def\dgpoint#1{{#1\lower.25em{\bbox[display:inline;transform-box:fill-box;translate:50%;text-anchor:middle]{\dgcenter{\mathord{●}}}}}}
\def\dgline#1#2#3#4#5#6{\rule[#5cm]{0em}{#6cm}\dgturn{#4}{\dgrect{#1}{#2}{#3}}}
\def\dgframe#1#2#3#4{{\smash{#4}\phantom{\rule[#1cm]{#2cm}{#3cm}}}}`;
}

function textOffset(horizontal, vertical, gap=commands.text.gap) {
  return [gap*({left:-1,center:0,right:1}[horizontal]), gap*({below:-1,baseline:0,above:1}[vertical])];
}

// Dimensions and coordinates are in cm, with positive y pointing up.
function generateTeX({frame: [left, bottom, width, height], baseline = commands.frame.baseline, items}) {
  const args = (...values) => values.map(n => `{${number(n)}}`).join('');
  const output = [`\\dgframe${args(bottom-baseline,positiveLength(width),positiveLength(height))}{`];
  function place(x, y, body) {
    output.push(`\\dgput${args(x-left,y-baseline)}{${body}}`);
  }
  function bar(x, y, w, h, radians = 0) {
    const rule = args(h/2,positiveLength(w),positiveLength(h));
    // HTML-CSS clips the unrotated box unless we reserve vertical room.
    if (radians) place(x,y,`\\dgline${rule}${args(radians*180/Math.PI,bottom-y,height)}`);
    else place(x,y,`\\dgrect${rule}`);
  }
  for (const item of items) {
    const {type, at} = item;
    if (type === 'line') {
      const thickness = item.thickness ?? commands.line.thickness;
      const [x, y] = item.from, [u, v] = item.to;
      const dx = u-x, dy = v-y;
      if (!dx && !dy) continue;
      if (!dx) bar(x-thickness/2, (y+v)/2, thickness, Math.abs(dy));
      else if (!dy) bar(Math.min(x,u), y, Math.abs(dx), thickness);
      else if (dy > 0) bar(x, y, Math.hypot(dx,dy), thickness, Math.atan2(dy,dx));
      else bar(u, v, Math.hypot(dx,dy), thickness, Math.atan2(-dy,-dx));
    } else if (type === 'rect') {
      const {width=commands.rect.width,height=commands.rect.height}=item;
      bar(at[0]-width/2, at[1], width, height);
    } else if (type === 'diamond') {
      const size = item.size ?? commands.diamond.size;
      const side = size / Math.SQRT2;
      bar(at[0]-size/4, at[1]-size/4, side, side, Math.PI/4);
    } else if (type === 'circle') {
      const fontsize = item.fontsize ?? commands.circle.fontsize;
      if (!Object.hasOwn(fontSizes,fontsize)) throw new Error('Invalid font size');
      place(...at,`\\dgpoint{\\${fontsize}}`);
    } else if (type === 'text') {
      const {horizontal = commands.text.horizontal, vertical = commands.text.vertical, fontsize = commands.text.fontsize} = item;
      if (!Object.hasOwn(fontSizes,fontsize)) throw new Error('Invalid font size');
      const body = `{\\${fontsize}${vertical === 'below' ? '\\lower1em' : ''}{${item.tex}}}`;
      const aligned = horizontal === 'left' ? String.raw`\llap{${body}}` : horizontal === 'right' ? body :
        String.raw`\dgcenter{${body}}`;
      const [dx,dy] = textOffset(horizontal,vertical,item.gap);
      place(at[0]+dx,at[1]+dy,aligned);
    } else throw new Error(`Unknown item: ${type}`);
  }
  output.push('}');
  return output.join('\n');
}

function parseCommands(text) {
  const drawing = {items:[]};
  for (const [index, row] of text.split('\n').entries()) {
    const line = row.trim();
    if (!line || line.startsWith('//')) continue;
    const fail = message => {throw Error(`Line ${index+1}: ${message}`)};
    const [head, tex] = line.split(/\s+tex=(.*)/);
    const [type, ...args] = head.split(/\s+/);
    if (!Object.hasOwn(commands,type)) fail(`Unknown command: ${type}`);
    const item = {type, ...commands[type]};
    for (const arg of args) {
      const [key, value, extra] = arg.split('=');
      if (!value || extra !== undefined || !Object.hasOwn(commands[type],key)) fail(`Invalid argument: ${arg}`);
      if (Object.hasOwn(choices,key)) {
        if (!choices[key].includes(value)) fail(`Invalid ${key}: ${value}`);
        item[key] = value;
      } else {
        const pair = ['at','from','to'].includes(key);
        const parts = value.split(',');
        if (parts.length !== (pair ? 2 : 1) || parts.some(n=>!n || !Number.isFinite(Number(n)))) fail(`Invalid ${arg}`);
        item[key] = pair ? parts.map(Number) : Number(value);
        if (['width','height','size','thickness'].includes(key) && item[key]<=0) fail(`${key} must be positive`);
      }
    }
    for (const key in item) if (item[key] === null) fail(`Missing ${key}`);
    if (type === 'text') {
      if (!tex) fail('Expected tex= followed by MathJax source');
      item.tex = tex;
    } else if (tex !== undefined) fail('Only text commands accept tex=');
    if (type === 'frame') {
      if (drawing.frame) fail('Only one frame is allowed');
      const [left,bottom]=item.from, [right,top]=item.to;
      if (right<=left || top<=bottom) fail('Frame: to must be above and right of from');
      drawing.frameRow = index;
      drawing.frame = [left,bottom,right-left,top-bottom];
      drawing.baseline = item.baseline;
    } else drawing.items.push({...item,row:index});
  }
  if (!drawing.frame) throw Error('Add a frame: from=left,bottom to=right,top');
  return drawing;
}

// Read the generator's one-placement-per-line format, not arbitrary TeX.
function texToCommands(tex) {
  const rows = tex.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const frame = rows.shift()?.match(/^\\dgframe\{([^{}]+)\}\{([^{}]+)\}\{([^{}]+)\}\{$/);
  if (!frame || rows.pop() !== '}') throw Error('Expected diagram TeX without the preamble.');
  const [bottom,width,height] = frame.slice(1).map(Number);
  const xy = (x,y) => `${number(x)},${number(y-bottom)}`;
  const result = [`frame from=0,0 to=${number(width)},${number(height)} baseline=${number(-bottom)}`];
  const option = (key,value,standard) => value===standard ? '' : ` ${key}=${value}`;
  function line(x,y,u,v,t) {
    result.push(`line from=${xy(x,y)} to=${xy(u,v)}`+option('thickness',t,commands.line.thickness));
  }
  for (const row of rows) {
    const put = row.match(/^\\dgput\{([^{}]+)\}\{([^{}]+)\}\{(.*)\}$/);
    const fail = () => {throw Error(`Unsupported placement: ${row.slice(0,70)}`)};
    if (!put) fail();
    const x = Number(put[1]), y = Number(put[2]), body = put[3];
    const point = body.match(/^\\dgpoint\{\\([a-zA-Z]+)\}$/);
    const bar = body.match(/^\\dg(rect|line)((?:\{[^{}]+\})+)$/);
    if (point) {
      result.push(`circle at=${xy(x,y)}`+option('fontsize',point[1],commands.circle.fontsize));
    } else if (bar) {
      const args = bar[2].slice(1,-1).split('}{').map(Number);
      const [half,w,h,angle,depth,room] = args;
      if (args.length!==(bar[1]==='rect'?3:6) || !args.every(Number.isFinite) ||
          w<=0 || h<=0 || Math.abs(half-h/2)>.00001) fail();
      if (angle!==undefined) {
        if (Math.abs(depth+y-bottom)>.00002 || room!==height) fail();
        if (angle===45 && w===h) {
          const size = w*Math.SQRT2;
          result.push(`diamond at=${xy(x+size/4,y+size/4)}`+option('size',+number(size),commands.diamond.size));
        } else {
          const a = angle*Math.PI/180;
          line(x,y,x+w*Math.cos(a),y+w*Math.sin(a),h);
        }
      // Axis-aligned lines and rectangles share the same macro.
      } else if (w>=4*h) line(x,y,x+w,y,h);
      else if (h>=4*w) line(x+w/2,y-h/2,x+w/2,y+h/2,w);
      else result.push(`rect at=${xy(x+w/2,y)}`+option('width',w,commands.rect.width)+option('height',h,commands.rect.height));
    } else {
      const wrapper = body.match(/^\\(dgcenter|llap)\{(.*)\}$/);
      const text = (wrapper ? wrapper[2] : body).match(/^\{\\([a-zA-Z]+)(\\lower1em)?\{(.*)\}\}$/);
      if (!text) fail();
      const horizontal = !wrapper?'right':wrapper[1]==='llap'?'left':'center';
      const [dx,dy] = textOffset(horizontal,text[2]?'below':'above');
      result.push(`text at=${xy(x-dx,y-dy)}`+option('horizontal',horizontal,commands.text.horizontal)+
        (text[2]?' vertical=below':'')+option('fontsize',text[1],commands.text.fontsize)+` tex=${text[3]}`);
    }
  }
  const source = result.join('\n')+'\n';
  generateTeX(parseCommands(source));
  return source;
}

if (typeof module !== 'undefined') {
  module.exports = { generateTeX, preamble, parseCommands, texToCommands };
}
