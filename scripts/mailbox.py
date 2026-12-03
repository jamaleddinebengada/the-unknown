#!/usr/bin/env python3
"""Disposable inbox for the CI auth test (mail.tm public API). Usage:
  mailbox.py new <file.json>                 -> creates an inbox, prints the address
  mailbox.py wait <file.json> <kind> [secs]  -> waits for a Supabase email, prints its action link
  mailbox.py follow <url>                    -> GET the link without following redirects, prints where Supabase sends the user"""
import json, re, sys, time, urllib.request, urllib.error, secrets, html

API = 'https://api.mail.tm'
def call(method, path, body=None, token=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body else None,
                                 headers={'Content-Type': 'application/json', 'Accept': 'application/json', **({'Authorization': f'Bearer {token}'} if token else {})})
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read() or b'{}')

def items(x): return x if isinstance(x, list) else x.get('hydra:member', [])

cmd = sys.argv[1]
if cmd == 'new':
    dom = [d for d in items(call('GET', '/domains')) if d.get('isActive', True)][0]['domain']
    addr, pw = f'wif-e2e-{secrets.token_hex(4)}@{dom}', secrets.token_urlsafe(14)
    call('POST', '/accounts', {'address': addr, 'password': pw})
    tok = call('POST', '/token', {'address': addr, 'password': pw})['token']
    json.dump({'address': addr, 'token': tok}, open(sys.argv[2], 'w')); print(addr)
elif cmd == 'wait':
    box = json.load(open(sys.argv[2])); kind = sys.argv[3]; end = time.time() + int(sys.argv[4] if len(sys.argv) > 4 else 240)
    seen = set(json.load(open(sys.argv[2] + '.seen')) if __import__('os').path.exists(sys.argv[2] + '.seen') else [])
    while time.time() < end:
        for m in items(call('GET', '/messages', token=box['token'])):
            if m['id'] in seen: continue
            full = call('GET', f"/messages/{m['id']}", token=box['token'])
            body = ' '.join(full.get('html') or []) + ' ' + (full.get('text') or '')
            links = [html.unescape(u) for u in re.findall(r'https?://[^\s"\'<>]+/auth/v1/verify[^\s"\'<>]*', body)]
            links = [u for u in links if f'type={kind}' in u] or links
            if links:
                seen.add(m['id']); json.dump(list(seen), open(sys.argv[2] + '.seen', 'w'))
                print(f"# subject: {m.get('subject')} | from: {m.get('from', {}).get('address')}", file=sys.stderr)
                print(links[0]); sys.exit(0)
        time.sleep(8)
    print('NO EMAIL', file=sys.stderr); sys.exit(1)
elif cmd == 'follow':
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k): return None
    try: urllib.request.build_opener(NoRedirect).open(sys.argv[2], timeout=30); print('NO REDIRECT')
    except urllib.error.HTTPError as e: print(e.headers.get('Location', f'HTTP {e.code}'))
