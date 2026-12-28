export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiEndpointSpec {
  id: string;
  method: HttpMethod;
  path: string;
  summary: string;
  authRequired: boolean;
  requestSample?: string;
  responseSample: string;
}

export function validateEndpointSpec(spec: {
  method: HttpMethod;
  path: string;
  summary: string;
}): string | null {
  const cleanPath = spec.path.trim();
  if (!cleanPath.startsWith('/')) return 'Endpoint path must start with "/".';
  if (/\s/.test(cleanPath)) return 'Endpoint path cannot contain spaces.';
  if (!spec.summary.trim()) return 'Provide a brief endpoint summary.';
  return null;
}

export function generateOpenApiSpec(
  title: string,
  endpoints: ApiEndpointSpec[]
): string {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const ep of endpoints) {
    const cleanPath = ep.path.trim();
    if (!paths[cleanPath]) paths[cleanPath] = {};
    let responseExample: unknown = {};
    try {
      responseExample = JSON.parse(ep.responseSample || '{}');
    } catch {
      responseExample = { ok: true };
    }
    const op: Record<string, unknown> = {
      summary: ep.summary,
      responses: {
        '200': {
          description: 'Successful response',
          content: {
            'application/json': {
              example: responseExample,
            },
          },
        },
      },
    };
    if (ep.authRequired) {
      op.security = [{ bearerAuth: [] }];
    }
    if (ep.method !== 'GET' && ep.method !== 'DELETE' && ep.requestSample?.trim()) {
      try {
        op.requestBody = {
          required: true,
          content: {
            'application/json': {
              example: JSON.parse(ep.requestSample),
            },
          },
        };
      } catch {
        // leave requestBody omitted if sample JSON is invalid
      }
    }
    paths[cleanPath][ep.method.toLowerCase()] = op;
  }

  return JSON.stringify(
    {
      openapi: '3.1.0',
      info: {
        title: title.trim() || 'AigoBuild API',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
          },
        },
      },
      paths,
    },
    null,
    2
  );
}

export function generateExpressRouterCode(endpoints: ApiEndpointSpec[]): string {
  const handlers = endpoints.map((ep) => {
    const method = ep.method.toLowerCase();
    const safeSample = (() => {
      try {
        return JSON.stringify(JSON.parse(ep.responseSample || '{}'), null, 2);
      } catch {
        return JSON.stringify({ ok: true });
      }
    })();
    const authGuard = ep.authRequired
      ? `  if (!req.headers.authorization?.startsWith('Bearer ')) {\n    res.status(401).json({ error: 'Authentication required.' });\n    return;\n  }\n`
      : '';
    return `// ${ep.summary}\nrouter.${method}('${ep.path}', async (req, res) => {\n${authGuard}  res.json(${safeSample.replace(/\n/g, '\n  ')});\n});`;
  });

  return `import { Router } from 'express';\n\nexport const router = Router();\n\n${handlers.join('\n\n')}\n`;
}

export function generateFetchClientCode(endpoints: ApiEndpointSpec[]): string {
  const fns = endpoints.map((ep) => {
    const safeName =
      `${ep.method.toLowerCase()}${ep.path
        .replace(/[^a-zA-Z0-9]+/g, ' ')
        .trim()
        .split(' ')
        .filter(Boolean)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join('')}` || 'callEndpoint';
    const hasBody = ep.method !== 'GET' && ep.method !== 'DELETE';
    const params = [
      hasBody ? 'body: unknown' : '',
      ep.authRequired ? 'token: string' : '',
    ]
      .filter(Boolean)
      .join(', ');
    const headers = [
      hasBody ? `'Content-Type': 'application/json'` : '',
      ep.authRequired ? `Authorization: \`Bearer \${token}\`` : '',
    ]
      .filter(Boolean)
      .join(', ');
    return `export async function ${safeName}(${params}) {\n  const res = await fetch('${ep.path}', {\n    method: '${ep.method}',${headers ? `\n    headers: { ${headers} },` : ''}${hasBody ? `\n    body: JSON.stringify(body),` : ''}\n  });\n  if (!res.ok) throw new Error(\`HTTP \${res.status}\`);\n  return res.json();\n}`;
  });
  return fns.join('\n\n') + '\n';
}
