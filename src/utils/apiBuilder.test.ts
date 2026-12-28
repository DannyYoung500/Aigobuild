import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateExpressRouterCode,
  generateFetchClientCode,
  generateOpenApiSpec,
  validateEndpointSpec,
} from './apiBuilder';

test('validateEndpointSpec validates path prefix, whitespace, and summary', () => {
  assert.ok(validateEndpointSpec({ method: 'GET', path: 'users', summary: 'List users' }));
  assert.ok(validateEndpointSpec({ method: 'GET', path: '/my users', summary: 'List users' }));
  assert.equal(validateEndpointSpec({ method: 'GET', path: '/api/users', summary: 'List users' }), null);
});

test('API Builder generators emit valid OpenAPI 3.1 JSON, Express router, and fetch client', () => {
  const specs = [
    {
      id: 'ep1',
      method: 'POST' as const,
      path: '/api/items',
      summary: 'Create item',
      authRequired: true,
      requestSample: '{"name":"Desk"}',
      responseSample: '{"id":"1","name":"Desk"}',
    },
  ];
  const oas = JSON.parse(generateOpenApiSpec('Catalog API', specs));
  assert.equal(oas.openapi, '3.1.0');
  assert.ok(oas.paths['/api/items'].post.security);

  const routerCode = generateExpressRouterCode(specs);
  assert.match(routerCode, /router\.post\('\/api\/items'/);
  assert.match(routerCode, /req\.headers\.authorization/);

  const clientCode = generateFetchClientCode(specs);
  assert.match(clientCode, /export async function postApiItems/);
});
