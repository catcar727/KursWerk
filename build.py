import base64, subprocess, pathlib
r = pathlib.Path(__file__).resolve().parent
subprocess.run(["npx","esbuild","src/main.jsx","--bundle","--minify","--jsx=automatic","--define:process.env.NODE_ENV=\"production\"","--target=es2019","--outfile=dist/app.js"],cwd=r,check=True)
subprocess.run(["npx","@tailwindcss/cli","-i","src/styles.css","-o","dist/app.css","--minify"],cwd=r,check=True)
f = lambda p: base64.b64encode((r/p).read_bytes()).decode()
fonts = f"""@font-face{{font-family:"Geist Variable";font-style:normal;font-display:swap;font-weight:100 900;src:url(data:font/woff2;base64,{f('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')}) format("woff2-variations")}}
@font-face{{font-family:"Geist Mono Variable";font-style:normal;font-display:swap;font-weight:100 900;src:url(data:font/woff2;base64,{f('node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2')}) format("woff2-variations")}}"""
css = (r/"dist/app.css").read_text(); js = (r/"dist/app.js").read_text().replace("</script","<\\/script")
html = f"""<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#141415">
<meta name="color-scheme" content="dark">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="description" content="KursWerk – Aktien, ETFs und Kryptowährungen verständlich analysiert">
<title>KursWerk</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Crect width='20' height='20' rx='5' fill='%23ededed'/%3E%3Cpath d='M4 13.5 8 9.5l3 2.5 5-6' fill='none' stroke='%23141415' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
<!-- KursWerk 1.3 · vorkompiliert, alle Ressourcen eingebettet; Kursdaten live von Finnhub, Twelve Data, Alpha Vantage, CoinGecko. Quellcode: kurswerk-1.3-quellcode.zip -->
<style>{fonts}
{css}</style>
</head>
<body>
<div id="root"></div>
<noscript>Für KursWerk muss JavaScript aktiviert sein.</noscript>
<script>{js}</script>
</body>
</html>"""
(r/"dist/kurswerk-1.3.html").write_text(html)
import shutil; import zipfile
with zipfile.ZipFile(r/"dist/kurswerk-1.3-quellcode.zip","w",zipfile.ZIP_DEFLATED) as z:
    for f in ["src/app.jsx","src/data.js","src/demo.js","src/main.jsx","src/styles.css","build.py","package.json"]: z.write(r/f, f)
print(len(html)//1024, "KB")
