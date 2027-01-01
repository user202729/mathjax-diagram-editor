const fs = require('node:fs');

// Only the bundle's browser detection needs these; typeset with liteDOM.
global.document = {getElementById: () => null, getElementsByTagName: () => [], documentElement: {querySelectorAll: () => []}};
global.window = {document};
global.MathJax = {
  startup: {typeset: false, handler: 'none', ready() {
    require('./.mathjax-cache/liteDOM.js');
    const s = MathJax.startup;
    s.getComponents();
    const handler = new s.constructors.HTMLHandler(s.adaptor);
    const doc = handler.create('<html></html>', {InputJax: s.input, OutputJax: s.output});
    render(doc);
    process.exit(0);
  }},
  options: {enableMenu: false},
  svg: {fontCache: 'none'}
};
require('./.mathjax-cache/tex-svg-full.js');
function render(doc) {
  const src = fs.readFileSync(0, 'utf8');
  const { adaptor } = MathJax.startup;
  const container = doc.convert(src);
  const error = adaptor.tags(container, 'g').find(
    node => adaptor.getAttribute(node, 'data-mml-node') === 'merror'
  );
  if (error) throw Error(adaptor.getAttribute(error, 'data-mjx-error') || 'MathJax error');
  const [svg] = adaptor.tags(container, 'svg');
  if (!svg) throw Error('MathJax produced no SVG');
  fs.writeFileSync(1, adaptor.outerHTML(svg));
}
