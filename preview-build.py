#!/usr/bin/env python3
"""Build a read-only, standalone preview from the current app and content."""
import base64
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parent
html = (root / 'public/index.html').read_text()
css = (root / 'public/style.css').read_text()
app = (root / 'public/app.js').read_text()
for asset in (root / 'public/assets').glob('*.svg'):
    source = '/assets/' + asset.name
    embedded = 'data:image/svg+xml;base64,' + base64.b64encode(asset.read_bytes()).decode()
    html = html.replace(source, embedded)
    app = app.replace(source, embedded)
content = json.loads((root / 'data/content.json').read_text())
# Prevent content from terminating the inline script when embedded in HTML.
payload = json.dumps(content, ensure_ascii=False).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
shim = '''
const previewContent = __CONTENT__;
window.fetch = async function(input, options = {}) {
  const path = typeof input === 'string' ? input : input.url;
  const method = (options.method || 'GET').toUpperCase();
  if (method === 'GET' && path === '/api/data') return new Response(JSON.stringify(previewContent), {status: 200, headers: {'Content-Type':'application/json'}});
  if (method === 'GET' && path === '/api/session') return new Response(JSON.stringify({authenticated:false}), {status:200, headers: {'Content-Type':'application/json'}});
  return new Response(JSON.stringify({error:'Static preview: run npm start for admin editing'}), {status:403, headers: {'Content-Type':'application/json'}});
};
'''.replace('__CONTENT__', payload)
html = html.replace('<link rel="stylesheet" href="/style.css">', '<style>' + css + '\n.static-preview-banner{background:#fff2c5;color:#4b4529;padding:9px 16px;text-align:center;font:11px Arial,sans-serif;border-bottom:1px solid #e9db9c}.static-preview-banner code{font-weight:bold}\n</style>')
html = html.replace('<body>', '<body><div class="static-preview-banner" role="note">Static preview · admin saving requires local server. Run <code>npm start</code> in the project folder.</div>')
motion_bundle = root / 'public/motion.js'
motion_tag = '<script defer src="/motion.js"></script>'
inline_motion = '<script>' + motion_bundle.read_text().replace('</script', '<\\/script') + '</script>' if motion_bundle.exists() else ''
html = html.replace(motion_tag, inline_motion)
html = html.replace('<script defer src="/app.js"></script>',  '<script>' + (shim + '\n' + app).replace('</script', '<\\/script') + '</script>')
(root / 'preview.html').write_text(html)
# Retain just the generated script in memory and validate through Node stdin.
import subprocess
check = subprocess.run(['node', '--check', '--input-type=commonjs'], input=shim + '\n' + app, text=True, capture_output=True)
if check.returncode:
    raise SystemExit(check.stderr)
print(f'Built {root / "preview.html"}; embedded JavaScript syntax verified.')
