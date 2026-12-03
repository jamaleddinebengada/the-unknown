#!/usr/bin/env python3
"""Tiny adb UI driver for the CI emulator test: tap by visible text / content-desc, type, screenshot, assert."""
import re, subprocess, sys, time, xml.etree.ElementTree as ET

def sh(*a, check=True):
    return subprocess.run(['adb', *a], capture_output=True, text=True, check=check).stdout

def dump():
    # never read a stale file: delete it, then retry the dump (it can fail while something on screen keeps changing)
    for _ in range(4):
        sh('shell', 'rm', '-f', '/sdcard/ui.xml', check=False)
        sh('shell', 'uiautomator', 'dump', '--compressed', '/sdcard/ui.xml', check=False)
        xml = sh('shell', 'cat', '/sdcard/ui.xml', check=False)
        if xml.strip().startswith('<?xml'):
            try: return ET.fromstring(xml)
            except ET.ParseError: pass
        time.sleep(0.7)
    return ET.fromstring('<x/>')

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

def by_id(rid):
    for n in dump().iter('node'):
        if n.get('resource-id') == rid:
            x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
            if y2 > y1: return (x1 + x2) // 2, (y1 + y2) // 2
    return None

def hide_kb():
    if 'mInputShown=true' in sh('shell', 'dumpsys', 'input_method', check=False): sh('shell', 'input', 'keyevent', '4'); time.sleep(0.8)

def find_id(rid, tries=5):
    # scroll the element into view (keyboard hidden first) before using it
    for k in range(tries):
        p = by_id(rid)
        if p and p[1] < 1850: return p
        hide_kb(); sh('shell', 'input', 'swipe', '540', '1500', '540', '900', '300'); time.sleep(0.8)
    return by_id(rid)

cmd, *args = sys.argv[1:]
if cmd == 'tap':
    p = wait_for(args[0], exact='exact' in args[1:], last='last' in args[1:])
    if not p: print(f'NOT FOUND: {args[0]}'); sys.exit(1)
    sh('shell', 'input', 'tap', str(p[0]), str(p[1])); print(f'tapped {args[0]} at {p}')
elif cmd == 'tapid':
    p = find_id(args[0])
    if not p: print(f'NO ID {args[0]}'); sys.exit(1)
    sh('shell', 'input', 'tap', str(p[0]), str(p[1])); print(f'tapped #{args[0]}')
elif cmd == 'typeid':
    p = find_id(args[0])
    if not p: print(f'NO ID {args[0]}'); sys.exit(1)
    sh('shell', 'input', 'tap', str(p[0]), str(p[1])); time.sleep(0.6)
    sh('shell', 'input', 'text', args[1].replace(' ', '%s')); hide_kb(); print(f'typed #{args[0]}')
elif cmd == 'hidekb':
    hide_kb()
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
