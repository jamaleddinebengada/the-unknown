/** Sign-up validation (pure, unit-tested). Returns i18n keys per field; empty object = valid. */
export type SignupInput = { firstName: string; email: string; password: string; confirm: string; adult: boolean; terms: boolean };
export type SignupErrors = Partial<Record<keyof SignupInput, string>>;
export const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function validateSignup(v: SignupInput): SignupErrors {
  const e: SignupErrors = {};
  const name = v.firstName.trim();
  if (!name) e.firstName = 'val.nameRequired';
  else if (name.length > 30 || !/^[\p{L}][\p{L}\p{M}' -]*$/u.test(name)) e.firstName = 'val.nameInvalid';
  if (!EMAIL_OK.test(v.email.trim())) e.email = 'val.email';
  if (v.password.length < 8 || !/[A-Za-z\p{L}]/u.test(v.password) || !/\d/.test(v.password)) e.password = 'val.password';
  if (v.confirm !== v.password || !v.confirm) e.confirm = 'val.confirm';
  if (!v.adult) e.adult = 'val.adult';
  if (!v.terms) e.terms = 'val.terms';
  return e;
}
