# Fabrique comparatif/roulade-avant-apres.html (un seul fichier, s'ouvre sans serveur)
npx --yes esbuild comparatif/page.mjs --bundle --format=iife --minify --charset=utf8 --outfile=comparatif/_p.js --log-level=warning
python -c "
import io
h=io.open('comparatif/page.html',encoding='utf-8').read();j=io.open('comparatif/_p.js',encoding='utf-8').read().replace('</script','<\\\\/script')
io.open('comparatif/roulade-avant-apres.html','w',encoding='utf-8').write(h.replace('<script type=\"module\" src=\"./page.mjs\"></script>','<script>'+j+'</script>'))"
rm comparatif/_p.js
