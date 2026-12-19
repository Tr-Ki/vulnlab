import type { ActorKey, IssueEntry, LabTokens, LiveResponse } from '../types/lab';

export interface RouteRequestParams {
  query: string;
  orderId: string;
  author: string;
  commentBody: string;
  uploadFilename: string;
  uploadMimeType: string;
  uploadContent: string;
  newPassword: string;
  includeCsrf: boolean;
  origin: string;
  domain: string;
  actor: ActorKey;
}

export function getDefaultParamsForIssue(issue: IssueEntry): RouteRequestParams {
  const defaultQuery = issue.defaultQuery
    ? issue.defaultQuery.replace(/^\?(q|domain)=/, '')
    : '';
  return {
    query: issue.id === 'sqli' ? defaultQuery : 'Keyboard',
    orderId: issue.defaultPathParam || '101',
    author: issue.defaultBody?.author || 'alice',
    commentBody: issue.defaultBody?.body || '<script>alert("xss-demo")</script> Nice guide!',
    uploadFilename: issue.defaultUpload?.filename || 'shell.php',
    uploadMimeType: issue.defaultUpload?.mimeType || 'application/x-php',
    uploadContent: issue.defaultUpload?.content || '<?php echo "demo"; ?>',
    newPassword: issue.defaultBody?.newPassword || 'NewStrongPassword!2026',
    includeCsrf: false,
    origin: issue.defaultOrigin || 'https://evil.example',
    domain: issue.id === 'cmdi' ? defaultQuery : 'example.com; whoami',
    actor: issue.defaultActor || 'userA',
  };
}

function headersToObject(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}

export async function executeRouteProbe(
  mode: 'baseline' | 'hardened',
  issue: IssueEntry,
  params: RouteRequestParams,
  tokens: LabTokens
): Promise<LiveResponse> {
  const start = performance.now();
  const base = `/lab/${mode}`;

  try {
    // Route 09 uses a server-side loopback probe because browsers restrict setting Origin header
    if (issue.id === 'cors') {
      const res = await fetch(
        `/api/lab/cors-probe?mode=${encodeURIComponent(mode)}&origin=${encodeURIComponent(params.origin)}`
      );
      const data = await res.json();
      return {
        mode,
        status: data.status ?? res.status,
        durationMs: Math.round(performance.now() - start),
        headers: data.headers ?? {},
        body: data.body ?? data,
      };
    }

    let url = '';
    const init: RequestInit = { method: issue.method, credentials: 'same-origin' };
    const reqHeaders: Record<string, string> = {};

    if (issue.requiresAuth) {
      reqHeaders.Authorization = `Bearer ${tokens[params.actor]}`;
    }

    switch (issue.id) {
      case 'sqli':
        url = `${base}/api/products/search?q=${encodeURIComponent(params.query)}`;
        break;
      case 'idor':
        url = `${base}/api/orders/${encodeURIComponent(params.orderId)}`;
        break;
      case 'xss':
        url = `${base}/api/comments`;
        reqHeaders['Content-Type'] = 'application/json';
        init.body = JSON.stringify({ author: params.author, body: params.commentBody });
        break;
      case 'rbac':
        url = `${base}/api/admin/users`;
        break;
      case 'upload': {
        url = `${base}/api/upload`;
        const fd = new FormData();
        const blob = new Blob([params.uploadContent], { type: params.uploadMimeType });
        fd.append('file', blob, params.uploadFilename);
        init.body = fd;
        break;
      }
      case 'csrf': {
        if (params.includeCsrf) {
          const csrfRes = await fetch(`${base}/api/auth/csrf-token`, {
            credentials: 'same-origin',
          });
          const csrfData = await csrfRes.json();
          if (csrfData?.csrfToken) {
            reqHeaders['X-CSRF-Token'] = csrfData.csrfToken;
          }
        }
        url = `${base}/api/account/password`;
        reqHeaders['Content-Type'] = 'application/json';
        init.body = JSON.stringify({ newPassword: params.newPassword });
        break;
      }
      case 'headers':
        url = `${base}/api/health/headers`;
        break;
      case 'exposure':
        url = `${base}/api/users/profile`;
        break;
      case 'cmdi':
        url = `${base}/api/network/domain-check?domain=${encodeURIComponent(params.domain)}`;
        break;
      case 'jwt':
        url = `${base}/api/auth/whoami`;
        break;
      default:
        url = `${base}/api/health/headers`;
    }

    init.headers = reqHeaders;
    const response = await fetch(url, init);
    const body = await response.json().catch(() => ({}));

    return {
      mode,
      status: response.status,
      durationMs: Math.round(performance.now() - start),
      headers: headersToObject(response.headers),
      body,
    };
  } catch (err) {
    return {
      mode,
      status: 0,
      durationMs: Math.round(performance.now() - start),
      headers: {},
      body: null,
      error: err instanceof Error ? err.message : 'Request failed.',
    };
  }
}

export const INTERESTING_HEADERS = [
  'x-vulnlab-mode',
  'x-powered-by',
  'x-content-type-options',
  'x-frame-options',
  'content-security-policy',
  'strict-transport-security',
  'access-control-allow-origin',
  'access-control-allow-credentials',
  'vary',
];
