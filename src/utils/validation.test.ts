import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAuthErrorMessage,
  mapAuthError,
  validateEmail,
  validateLoginForm,
  validatePassword,
  validatePrompt,
  validateSignUpForm,
} from './validation';
import { filterTemplates, TEMPLATES } from './templates';

test('email and password validators enforce clear rules', () => {
  assert.equal(validateEmail('dev@aigobuild.com'), null);
  assert.ok(validateEmail('not-an-email'));
  assert.ok(validateEmail(''));
  assert.equal(validatePassword('secret123'), null);
  assert.ok(validatePassword('123'));
});

test('validateSignUpForm checks password confirmation', () => {
  const errs = validateSignUpForm({
    displayName: 'Alex',
    email: 'alex@example.com',
    password: 'password1',
    confirmPassword: 'password2',
  });
  assert.equal(errs.confirmPassword, 'Passwords do not match.');
  assert.equal(Object.keys(errs).length, 1);
});

test('validateLoginForm and validatePrompt catch empty inputs', () => {
  const loginErrs = validateLoginForm({ email: '', password: '' });
  assert.ok(loginErrs.email);
  assert.ok(loginErrs.password);
  assert.ok(validatePrompt('   '));
  assert.equal(validatePrompt('Build an invoice tracker'), null);
});

test('mapAuthError returns Supabase-specific guidance for disabled providers', () => {
  assert.ok(mapAuthError('provider_disabled').includes('Supabase'));
  assert.ok(mapAuthError('invalid_credentials').includes('Incorrect email or password'));
});

test('mapAuthError explains Supabase email provider and signup settings', () => {
  assert.match(mapAuthError('email_provider_disabled'), /Supabase Auth.*Email/i);
  assert.match(mapAuthError('signup_disabled'), /sign-up is disabled/i);
  assert.match(mapAuthError('email_not_confirmed'), /confirm your email/i);
  assert.match(getAuthErrorMessage({ code: 'email_provider_disabled', message: 'Email provider is disabled' }), /Supabase Auth/i);
  assert.match(getAuthErrorMessage({ message: 'A network request failed' }), /network request failed/i);
});

test('filterTemplates filters by category and search query', () => {
  const all = filterTemplates(TEMPLATES, '', 'All');
  assert.equal(all.length, TEMPLATES.length);

  const saas = filterTemplates(TEMPLATES, '', 'SaaS');
  assert.ok(saas.length >= 1);
  assert.ok(saas.every((t) => t.category === 'SaaS'));

  const json = filterTemplates(TEMPLATES, 'json', 'All');
  assert.equal(json.length, 1);
  assert.equal(json[0].id, 'api-inspector-tool');
});
