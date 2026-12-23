"""Rebuild the extension after editing the shared web UI or local portal scripts."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
base=Path(__file__).resolve().parent
docs=base/'docs'
ext=base/'connector'
src=base/'shared'
portal=(src/'portal.js').read_text()
layout=(src/'layout.js').read_text()
for diag,name in [(True,'report.js'),(False,'inspect.js')]:
 head="""(()=>{
  const frameOptions={child:window!==window.top,diagnostic:%s};
  if(!frameOptions.child&&location.pathname.startsWith('/oneportal/app/')&&!location.pathname.replace(/\\/+$/,'').endsWith('/marks-entry'))
    return {report:'OnePortal container. Checking embedded frames only.'};
  const probe="""%str(diag).lower()
 tail=""";if(!probe.rows)return probe;
  globalThis.marksScanKey=crypto.randomUUID();
  return {...probe,key:globalThis.marksScanKey};
})()"""
 if diag:tail=';return ('+layout+');})()'
 (ext/name).write_text(head+portal+tail)
for name in ('index.html','style.css','workbook.js','ui.js','icon.svg'):
 (ext/name).write_bytes((docs/name).read_bytes())
with ZipFile(docs/'UPES-Connector.zip','w',compression=ZIP_DEFLATED) as z:
 for file in sorted(ext.iterdir()):
  if file.suffix in ('.js','.html','.svg','.json','.css'):z.write(file,'UPES-Connector/'+file.name)
