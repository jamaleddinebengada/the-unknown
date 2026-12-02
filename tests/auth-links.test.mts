import { test } from 'node:test';
import assert from 'node:assert/strict';
// linkParams is pure; import the file's function source without RN deps
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../src/lib/authFlows.ts', import.meta.url), 'utf8');
const fnSrc = src.slice(src.indexOf('export function linkParams'), src.indexOf('/** Handles whoisfree'));
const linkParams = new Function(`${fnSrc.replace('export function', 'function').replace(/: string\)/, ')').replace(/: Record<string, string>/g, '')}; return linkParams;`)();

test('PKCE code', () => assert.equal(linkParams('whoisfree://auth-callback?code=abc-123').code, 'abc-123'));
test('error in fragment (expired link)', () => {
  const p = linkParams('whoisfree://auth-callback#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  assert.equal(p.error_code, 'otp_expired'); assert.equal(p.error_description, 'Email link is invalid or has expired');
});
test('token hash', () => { const p = linkParams('whoisfree://auth-callback?token_hash=h1&type=signup'); assert.deepEqual([p.token_hash, p.type], ['h1', 'signup']); });
test('recovery + implicit tokens', () => { const p = linkParams('whoisfree://auth-callback?type=recovery#access_token=a&refresh_token=r'); assert.deepEqual([p.type, p.access_token, p.refresh_token], ['recovery', 'a', 'r']); });
