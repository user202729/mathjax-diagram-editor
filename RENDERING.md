# Offline rendering

(AI-generated. AI agents can use this for testing code changes.)

Run from the repo root on Linux with Bash, curl and tar. Screenshots need
Chrome or Chromium (replace `/opt/google/chrome/chrome` with your browser's
executable if needed). Standalone SVG needs Node.js, not Chrome.
`.mathjax-cache` survives reboots but is git-ignored.
On a fresh checkout, populate it once with network access:

```bash
mkdir -p .mathjax-cache
curl -fsSL https://registry.npmjs.org/mathjax/-/mathjax-2.7.9.tgz |
  tar -xz -C .mathjax-cache --strip-components=1 package/MathJax.js \
    package/config package/extensions package/jax package/fonts
for f in tex-svg-full adaptors/liteDOM; do
  curl -fsSL "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/$f.js" \
    -o ".mathjax-cache/${f##*/}.js"
done
```

Prefer `/tmp` for disposable render files and browser profiles. This sandbox
allows writes there. Both the main page and the preview
iframes load MathJax, so rewrite **both** CDN references in temporary copies.
Keep the cached MathJax 2.7.9 directory intact: it loads more files by relative path.

```bash
m=$PWD/.mathjax-cache
d=$(mktemp -d /tmp/mathjax-render.XXXXXX)
mkdir "$d/site"
ln -s "$m" "$d/site/.mathjax-cache"
for f in index.html studio.js; do
  sed 's|https://cdn.jsdelivr.net/npm/mathjax@2.7.9|./.mathjax-cache|g' "$f" > "$d/site/$f"
done
cp diagram.js "$d/site/"
/opt/google/chrome/chrome --headless --disable-gpu --disable-background-networking \
  --user-data-dir="$d/profile" --virtual-time-budget=12000 --window-size=1440,900 \
  --screenshot="$d/check.png" "file://$d/site/index.html"
echo "$d/check.png"
```

Inspect `check.png`: the default drawing should appear in Canvas, SVG,
HTML-CSS and PreviewHTML. Chrome printed Crashpad and D-Bus errors even on
a successful run. No server or `--no-sandbox` needed. Remove the temporary
directory (including the Chrome profile) after inspection.

Firefox Developer Edition: a direct `--headless --screenshot` of the file
captured blank previews. All three rendered when served over loopback HTTP
using `$d/site` as the server root (allow symlinks for the cache).
To delay capture, append `<img hidden src="/wait">` to
`$d/site/index.html` and have the server return HTTP 204 after three seconds
for `/wait`. Use `firefox-developer-edition --headless --no-remote --profile
"$d/ff" --window-size 1440,900 --screenshot "$d/firefox.png" "$url"` after
creating `mkdir "$d/ff"` and setting `$url` to the temporary page's HTTP URL.

Prior art: in [Mozilla bug 1412061 (2017)](https://bugzilla.mozilla.org/show_bug.cgi?id=1412061),
Richard Neill used an iframe whose server response took 1.2 seconds. Our
hidden image uses the same trick: postpone the page's `load` event to give
asynchronous rendering time to finish. Neither approach checks readiness.

For standalone SVG, the Node helper uses MathJax 3 because its lightweight
DOM adaptor (`liteDOM.js`) works without a browser or npm install. MathJax 2
can also produce SVG, but its usual Node wrapper (`mathjax-node`) depends on
`jsdom`, and package installation failed during the original sandbox setup.
Use the browser workflow above to check the editor's actual MathJax 2 output;
MathJax 3 rendering can differ.

```bash
node -e 'const d = require("./diagram.js");
  const src = "frame from=-1,-1 to=6,4 baseline=1.5\nline from=0,0 to=2,3";
  console.log(d.preamble(), d.generateTeX(d.parseCommands(src)))' |
  node render.cjs > diagram.svg
```
