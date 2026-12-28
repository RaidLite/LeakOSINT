from json import loads
from re import DOTALL, search, IGNORECASE
from sys import setrecursionlimit
from pathlib import Path

_escapes = {
    '\\': '\\\\',
    "'": "\\'",
    '\n': '\\n',
    '\r': '\\r',
    '\t': '\\t'
}

_patterns = [
    r'<script[^>]*\bid\s*=\s*[\'"]object-data[\'"][^>]*\btype\s*=\s*[\'"]application/json[\'"][^>]*>('
    r'.*?)</script\s*>',
    r'<script[^>]*\btype\s*=\s*[\'"]application/json[\'"][^>]*\bid\s*=\s*[\'"]object-data[\'"][^>]*>('
    r'.*?)</script\s*>',
]

setrecursionlimit(1_000_000)


def _extract_json(_html):
    for _pattern in _patterns:
        _match = search(_pattern, _html, DOTALL | IGNORECASE)
        if _match:
            return _match.group(1).strip()

    raise SystemExit('[!] Не найден <script id=\'object-data\' type=\'application/json\'>')


def _js_str(s):
    buf = []
    for ch in s:
        if ch in _escapes:
            buf.append(_escapes[ch])
        elif ord(ch) < 0x20:
            buf.append('\\u%04x' % ord(ch))
        else:
            buf.append(ch)

    return "'" + ''.join(buf) + "'"


def _to_js(v, indent=0):
    pad = '  ' * indent
    pad2 = '  ' * (indent + 1)

    if isinstance(v, dict):
        if not v:
            return '{}'

        body = ',\n'.join(
            f'{pad2}{_js_str(str(k))}: {_to_js(val, indent + 1)}'
            for k, val in v.items()
        )

        return '{\n' + body + '\n' + pad + '}'

    if isinstance(v, list):
        if not v:
            return '[]'

        body = ',\n'.join(f'{pad2}{_to_js(x, indent + 1)}' for x in v)
        return '[\n' + body + '\n' + pad + ']'

    if isinstance(v, str):
        return _js_str(v)

    if v is True:
        return 'true'

    if v is False:
        return 'false'

    if v is None:
        return 'null'

    if isinstance(v, (int, float)):
        return repr(v)

    return _js_str(str(v))


_html = Path('database_list.html').read_text(encoding='utf-8')
_raw = _extract_json(_html)
_data = loads(_raw)
_leak_osint_js = Path('leakosint.js').write_text(f'window.LEAKOSINT_DATA = {_to_js(_data)};\n', 'utf-8')
