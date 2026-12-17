#!/bin/bash
# Gives every page a new ?v= tag on engine.js / content.js / scenes.js / engine.css,
# so browsers fetch the new code after a push instead of using a cached copy.
# Run from the repo root:  bash tools/bump-version.sh
V=$(date +%Y%m%d-%H%M)
for f in index.html 404.html */index.html; do
  [ -f "$f" ] && sed -i.bak -E "s#assets/(engine\.js|content\.js|scenes\.js|engine\.css)(\?v=[^\"]*)?\"#assets/\1?v=$V\"#g" "$f" && rm -f "$f.bak"
done
echo "version $V"
