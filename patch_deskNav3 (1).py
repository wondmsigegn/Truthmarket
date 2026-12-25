import os, sys
ROOT = os.environ.get('TM_ROOT', '/workspaces/Truthmarket')
F = os.path.join(ROOT, 'client/src/components/Header.tsx')
def stop(m):
    print('STOP: ' + m + ' (nothing was changed)'); sys.exit(1)
if not os.path.isfile(F): stop('missing Header.tsx')
s = open(F, encoding='utf-8').read()
dash = '<Link to="/dashboard" className="rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-black/5">{t(\'Dashboard\')}</Link>'
if s.count(dash) != 1: stop('Dashboard link not found exactly once')
if 'tm-desk-nav' not in s: stop('desktop nav block not found')
_a = s.index('tm-desk-nav'); _b = s.find('</nav>', _a)
if _b < 0 or "{t('Market')}" in s[_a:_b]: stop('Market link already in the desktop nav (or block not found)')
market = '<Link to="/" className="rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-black/5">{t(\'Market\')}</Link>\n            '
open(F, 'w', encoding='utf-8').write(s.replace(dash, market + dash))
print('OK: Market link added to the desktop header')
