import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSignup } from '../src/lib/validation.ts';
const ok = { firstName: 'Salma', email: 'salma@example.com', password: 'abc12345', confirm: 'abc12345', adult: true, terms: true };
test('valid input', () => assert.deepEqual(validateSignup(ok), {}));
test('Arabic and accented names are valid', () => { assert.deepEqual(validateSignup({ ...ok, firstName: 'سلمى' }), {}); assert.deepEqual(validateSignup({ ...ok, firstName: 'Léa-Marie' }), {}); });
test('every rule', () => {
  const e = validateSignup({ firstName: ' ', email: 'bad@x', password: 'abcdefgh', confirm: 'nope', adult: false, terms: false });
  assert.deepEqual(Object.keys(e).sort(), ['adult', 'confirm', 'email', 'firstName', 'password', 'terms']);
  assert.equal(validateSignup({ ...ok, password: '12345678', confirm: '12345678' }).password, 'val.password');
  assert.equal(validateSignup({ ...ok, firstName: 'x'.repeat(31) }).firstName, 'val.nameInvalid');
  assert.equal(validateSignup({ ...ok, firstName: '<script>' }).firstName, 'val.nameInvalid');
});
