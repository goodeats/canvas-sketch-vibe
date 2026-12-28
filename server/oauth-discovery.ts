import type { Express } from 'express';
import { permissions } from '../shared/mcp-grants.js';

export const resourceMetadataPath = '/.well-known/oauth-protected-resource/mcp';

export function mountOAuthDiscovery(app: Express, issuer: string) {
  const scopes = Object.keys(permissions);
  const resource = `${issuer}/mcp`;
  app.get(resourceMetadataPath, (_request, response) => {
    response.json({
      resource,
      authorization_servers: [issuer],
      bearer_methods_supported: ['header'],
      scopes_supported: scopes
    });
  });

  app.get('/.well-known/oauth-authorization-server', (_request, response) => {
    response.json({
      issuer,
      resource,
      authorization_endpoint: `${issuer}/oauth/authorize`,
      token_endpoint: `${issuer}/oauth/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: scopes
    });
  });
}
