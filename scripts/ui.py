#!/usr/bin/env python3
"""Tiny adb UI driver for the CI emulator test: tap by visible text / content-desc, type, screenshot, assert."""
import re, subprocess, sys, time, xml.etree.ElementTree as ET

def sh(*a, check=True):
    return subprocess.run(['adb', *a], capture_output=True, text=True, check=check).stdout

def dump():
    sh('shell', 'uiautomator', 'dump', '/sdcard/ui.xml', check=False)
    return ET.fromstring(sh('shell', 'cat', '/sdcard/ui.xml') or '<x/>')

def find(text, exact=False, last=False):
    hits = []
    for n in dump().iter('node'):
        for attr in ('text', 'content-desc'):
            v = n.get(attr) or ''
            if (v == text) if exact else (text.lower() in v.lower()):
                x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
                hits.append(((x1 + x2) // 2, (y1 + y2) // 2))
                if not last: return hits[0]
    return hits[-1] if hits else None

def wait_for(text, timeout=30, exact=False, last=False):
    end = time.time() + timeout
    while time.time() < end:
        p = find(text, exact, last)
        if p: return p
        time.sleep(1.5)
    return None

def edits():
    out = []
    for n in dump().iter('node'):
        if n.get('class') == 'android.widget.EditText':
            x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds'))); out.append(((x1 + x2) // 2, (y1 + y2) // 2))
    return out

cmd, *args = sys.argv[1:]
if cmd == 'tap':
    p = wait_for(args[0], exact='exact' in args[1:], last='last' in args[1:])
    if not p: print(f'NOT FOUND: {args[0]}'); sys.exit(1)
    sh('shell', 'input', 'tap', str(p[0]), str(p[1])); print(f'tapped {args[0]} at {p}')
elif cmd == 'tapif':
    p = find(args[0], exact=True)
    if p: sh('shell', 'input', 'tap', str(p[0]), str(p[1])); print('dismissed')
elif cmd == 'type':  # type <field-index> <text>
    e = edits(); i = int(args[0])
    if len(e) <= i: print(f'no EditText #{i} (found {len(e)})'); sys.exit(1)
    sh('shell', 'input', 'tap', str(e[i][0]), str(e[i][1])); time.sleep(0.5)
    sh('shell', 'input', 'text', args[1].replace(' ', '%s')); print(f'typed into field {i}')
elif cmd == 'expect':
    p = wait_for(args[0], timeout=int(args[1]) if len(args) > 1 else 30)
    print(('OK   ' if p else 'FAIL ') + f'expect "{args[0]}"'); sys.exit(0 if p else 1)
elif cmd == 'shot':
    with open(args[0], 'wb') as f: f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
    print('screenshot', args[0])
