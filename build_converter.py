#!/usr/bin/env python3
"""Makes radiofoundry-converter.html: the RadioFoundry converter in one file, to open by double-clicking.

  py build_converter.py

From converter.html, css/converter.css and js/converter.js with the modules it imports (bundled by build.py).
"""
import build

OUT = build.ROOT / 'radiofoundry-converter.html'
LINK = '<link rel="stylesheet" href="css/converter.css">'
SCRIPT = '<script type="module" src="js/converter.js"></script>'


def page():
    html = (build.ROOT / 'converter.html').read_text(encoding='utf-8')
    css = (build.ROOT / 'css' / 'converter.css').read_text(encoding='utf-8')
    js = build.bundle(build.ROOT / 'js' / 'converter.js').replace('</script', '<\\/script')
    assert html.count(LINK) == 1 and html.count(SCRIPT) == 1
    html = html.replace('<head>', '<head>\n<!-- made by build_converter.py from converter.html, css/ and js/: edit those -->', 1)
    return html.replace(LINK, f'<style>\n{css}</style>').replace(SCRIPT, f'<script type="module">\n{js}</script>')


if __name__ == '__main__':
    OUT.write_text(page(), encoding='utf-8', newline='\n')
    print(f'{OUT.name}: {OUT.stat().st_size // 1024} KB')
