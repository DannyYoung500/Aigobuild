import assert from 'node:assert/strict';
import test from 'node:test';
import { getConnectorConnectionIntent, isConnectorCatalogRequest } from './connectorIntent.ts';

test('routes explicit provider connection requests', () => {
  assert.equal(getConnectorConnectionIntent('Connect GitHub'), 'github');
  assert.equal(getConnectorConnectionIntent('Connect to GitHub'), 'github');
  assert.equal(getConnectorConnectionIntent('Connect my GitHub account'), 'github');
  assert.equal(getConnectorConnectionIntent('Please connect my Supabase account'), 'supabase');
  assert.equal(getConnectorConnectionIntent('Please connect Supabase'), 'supabase');
  assert.equal(getConnectorConnectionIntent('I want to link Google Drive'), 'gdrive');
  assert.equal(getConnectorConnectionIntent('Bring out the Slack connector'), 'slack');
  assert.equal(getConnectorConnectionIntent('Open the Vercel integration'), 'vercel');
  assert.equal(getConnectorConnectionIntent('Show me the GitHub connector'), 'github');
  assert.equal(getConnectorConnectionIntent('Can you connect GitLab?'), 'gitlab');
  assert.equal(getConnectorConnectionIntent('Connect Clerk Auth'), 'auth');
  assert.equal(getConnectorConnectionIntent('Set up Resend Email'), 'email');
  assert.equal(getConnectorConnectionIntent('I need the GitHub connector'), 'github');
  assert.equal(getConnectorConnectionIntent('Connect me to Supabase Storage'), 'storage');
  assert.equal(getConnectorConnectionIntent('Open connector for Google Gemini'), 'gemini');
  assert.equal(getConnectorConnectionIntent('Connect PostHog Analytics'), 'analytics');
  assert.equal(getConnectorConnectionIntent('Bring out Webhooks'), 'automation');
});

test('does not route ordinary coding or information requests', () => {
  assert.equal(getConnectorConnectionIntent('Build a website with a GitHub link'), null);
  assert.equal(getConnectorConnectionIntent('What is GitHub?'), null);
  assert.equal(getConnectorConnectionIntent('Search online for Supabase alternatives'), null);
  assert.equal(getConnectorConnectionIntent('Connect my website form to the database'), null);
});


test('opens the connector catalogue for generic connector requests', () => {
  assert.equal(isConnectorCatalogRequest('Show me the connectors'), true);
  assert.equal(isConnectorCatalogRequest('Bring out available integrations'), true);
  assert.equal(isConnectorCatalogRequest('Connect one of the tools'), true);
  assert.equal(isConnectorCatalogRequest('I need a connector'), true);
  assert.equal(isConnectorCatalogRequest('What are connectors?'), false);
});
