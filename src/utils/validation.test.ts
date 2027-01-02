import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapAuthError,
  getAuthErrorMessage,
  validateEmail,
  validateLoginForm,
  validatePassword,
  validatePrompt,
  validateSignUpForm,
} from './validation';
import { filterTemplates } from './templates';
import type { TemplateItem } from '../types';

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

test('authentication errors stay provider-neutral in user-facing messages', () => {
  assert.doesNotMatch(mapAuthError('email_provider_disabled'), /supabase/i);
  assert.match(mapAuthError('email_provider_disabled'), /temporarily unavailable/i);
  assert.match(mapAuthError('signup_disabled'), /temporarily unavailable/i);
  assert.ok(mapAuthError('email_not_confirmed').includes('confirm your email'));
  assert.match(getAuthErrorMessage({ message: 'Invalid login credentials' }), /Invalid login credentials/i);
  assert.doesNotMatch(getAuthErrorMessage({ message: 'Supabase is not configured.' }), /supabase/i);
});

test('filterTemplates filters by category and search query', () => {
  const sample: TemplateItem[] = [
    {
      id: 't-saas',
      name: 'Team Billing Console',
      category: 'SaaS',
      stack: 'HTML / CSS / JS',
      description: 'Subscription manager',
      promptHint: '',
      schematic: 'split',
      files: [{ path: 'index.html', content: '<h1>Billing</h1>' }],
    },
    {
      id: 't-json',
      name: 'JSON Formatter',
      category: 'Developer Tools',
      stack: 'HTML / CSS / JS',
      description: 'Format and inspect JSON payloads',
      promptHint: '',
      schematic: 'console',
      files: [{ path: 'index.html', content: '<h1>JSON</h1>' }],
    },
  ];

  const all = filterTemplates(sample, '', 'All');
  assert.equal(all.length, 2);

  const saas = filterTemplates(sample, '', 'SaaS');
  assert.equal(saas.length, 1);
  assert.equal(saas[0].id, 't-saas');

  const json = filterTemplates(sample, 'json', 'All');
  assert.equal(json.length, 1);
  assert.equal(json[0].id, 't-json');
});
