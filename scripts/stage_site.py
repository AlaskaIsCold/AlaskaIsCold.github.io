"""Only deploy static public assets, never source cache or tests."""
from pathlib import Path
import shutil
root=Path(__file__).resolve().parents[1]
dest=root/'_site'
if dest.exists(): shutil.rmtree(dest)
dest.mkdir()
for name in ('index.html','style.css','app.js','orbit.js','weather.js','sstv.js','gallery.js','CNAME','.nojekyll'):
    shutil.copy2(root/name,dest/name)
for name in ('images','weather'):
    shutil.copytree(root/name,dest/name)
