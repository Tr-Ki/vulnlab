import { Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { ActorOption, IssueEntry, LiveResponse } from '../types/lab';
import { INTERESTING_HEADERS, type RouteRequestParams } from '../utils/labRunner';

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith('`') && part.endsWith('`') ? (
      <code
        key={idx}
        className="px-1 py-0.5 text-[12px] font-mono bg-slate-100 text-slate-800 rounded"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

interface RouteWorkbenchProps {
  issues: IssueEntry[];
  selectedIssue: IssueEntry;
  onSelectIssue: (issue: IssueEntry) => void;
  params: RouteRequestParams;
  onChangeParams: (next: Partial<RouteRequestParams>) => void;
  actors: ActorOption[];
  allowedOrigins: string[];
  baselineRes: LiveResponse | null;
  hardenedRes: LiveResponse | null;
  running: boolean;
  onRunComparison: () => void;
  onApplyPreset: (preset: 'attack' | 'benign') => void;
  onOpenGuide: (issueId: string) => void;
}

function StatusLabel({ status, mode }: { status: number; mode: 'baseline' | 'hardened' }) {
  const isError = status >= 400 || status === 0;
  const tone =
    mode === 'hardened'
      ? status >= 200 && status < 300
        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
        : 'text-slate-800 bg-slate-100 border-slate-300'
      : isError
      ? 'text-slate-700 bg-slate-100 border-slate-200'
      : 'text-amber-800 bg-amber-50 border-amber-200';

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-mono font-semibold border rounded ${tone} tabular-nums`}
    >
      HTTP {status || 'ERR'}
    </span>
  );
}

function ResponseCard({
  mode,
  response,
  running,
}: {
  mode: 'baseline' | 'hardened';
  response: LiveResponse | null;
  running: boolean;
}) {
  const isHardened = mode === 'hardened';
  const relevantHeaders = response
    ? INTERESTING_HEADERS.filter((h) => response.headers[h] !== undefined)
    : [];

  return (
    <section
      className="bg-white border border-slate-200 rounded-lg flex flex-col min-w-0"
      aria-label={`${isHardened ? 'Hardened' : 'Baseline'} response`}
      data-testid={`response-${mode}`}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70 rounded-t-lg">
        <div className="flex items-center gap-2 min-w-0">
          {isHardened ? (
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
          )}
          <h3 className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            {isHardened ? 'Hardened Mode' : 'Baseline Mode'}
          </h3>
          <span className="text-xs text-slate-500 whitespace-nowrap hidden sm:inline">
            {isHardened ? 'Fixed control' : 'Intentionally weak'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {response && (
            <>
              <StatusLabel status={response.status} mode={mode} />
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {response.durationMs} ms
              </span>
            </>
          )}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-4 min-w-0">
        {running && !response ? (
          <div className="space-y-2 py-4">
            <div className="h-4 w-1/3 bg-slate-100 rounded animate-pulse" />
            <div className="h-24 w-full bg-slate-100 rounded animate-pulse" />
          </div>
        ) : !response ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            Run comparison to inspect live response headers and JSON payload.
          </p>
        ) : response.error ? (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-3">
            {response.error}
          </p>
        ) : (
          <>
            <div>
              <div className="text-xs font-medium text-slate-500 mb-1.5">Key Response Headers</div>
              <div className="bg-slate-50 border border-slate-200 rounded divide-y divide-slate-200">
                {relevantHeaders.length > 0 ? (
                  relevantHeaders.map((h) => (
                    <div
                      key={h}
                      className="flex items-baseline justify-between gap-3 px-3 py-1.5 text-xs font-mono min-w-0"
                    >
                      <span className="text-slate-600 shrink-0">{h}</span>
                      <span className="text-slate-900 text-right break-words min-w-0">
                        {response.headers[h]}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="px-3 py-2 text-xs text-slate-500">
                    No security headers detected.
                  </div>
                )}
                {isHardened && !response.headers['x-powered-by'] && (
                  <div className="flex items-baseline justify-between gap-3 px-3 py-1.5 text-xs font-mono">
                    <span className="text-slate-500">x-powered-by</span>
                    <span className="text-emerald-700">removed</span>
                  </div>
                )}
                {!isHardened && !response.headers['x-content-type-options'] && (
                  <div className="flex items-baseline justify-between gap-3 px-3 py-1.5 text-xs font-mono">
                    <span className="text-slate-500">x-content-type-options</span>
                    <span className="text-red-700">missing</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 flex flex-col min-w-0">
              <div className="text-xs font-medium text-slate-500 mb-1.5">JSON Body</div>
              <pre className="flex-1 p-3 bg-slate-900 text-slate-100 rounded text-xs font-mono leading-relaxed overflow-x-auto max-h-72 min-h-[168px]">
                {JSON.stringify(response.body, null, 2)}
              </pre>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export function RouteWorkbench({
  issues,
  selectedIssue,
  onSelectIssue,
  params,
  onChangeParams,
  actors,
  allowedOrigins,
  baselineRes,
  hardenedRes,
  running,
  onRunComparison,
  onApplyPreset,
  onOpenGuide,
}: RouteWorkbenchProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[272px_minmax(0,1fr)] gap-6 items-start">
      {/* Sidebar: 11 OWASP Top 10 routes */}
      <aside
        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
        aria-label="OWASP Route Index"
      >
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
          <h2 className="text-sm font-semibold text-slate-900">11 Test Scenarios</h2>
          <p className="text-xs text-slate-500 mt-0.5">Select a route to probe both modes</p>
        </div>
        <nav className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
          {issues.map((issue) => {
            const active = issue.id === selectedIssue.id;
            return (
              <button
                key={issue.id}
                type="button"
                onClick={() => onSelectIssue(issue)}
                className={`w-full text-left px-4 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {issue.number}
                  </span>
                  <span
                    className={`text-[11px] font-mono ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {issue.method}
                  </span>
                </div>
                <div className="text-[13px] font-medium mt-0.5 leading-snug">
                  {issue.title}
                </div>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Inspector */}
      <div className="space-y-6 min-w-0">
        {/* Route Header + Request Controls */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                <span className="font-mono">{selectedIssue.number}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedIssue.owasp}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-700">{selectedIssue.route}</span>
                {selectedIssue.requiredFailInBaseline && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 font-medium">Core baseline check</span>
                  </>
                )}
              </div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight text-balance">
                {selectedIssue.title}
              </h1>
              <p className="text-sm text-slate-600 mt-1">{selectedIssue.titleVi}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onApplyPreset('attack')}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
              >
                Test Case
              </button>
              <button
                type="button"
                onClick={() => onApplyPreset('benign')}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
              >
                Valid Input
              </button>
              <button
                type="button"
                onClick={onRunComparison}
                disabled={running}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                {running ? 'Running…' : 'Send Request'}
              </button>
            </div>
          </div>

          {/* Dynamic Inputs per Route */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
            {selectedIssue.requiresAuth && (
              <div>
                <label
                  htmlFor="lab-actor"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Authenticated Caller (JWT)
                </label>
                <select
                  id="lab-actor"
                  value={params.actor}
                  onChange={(e) =>
                    onChangeParams({ actor: e.target.value as RouteRequestParams['actor'] })
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                >
                  {actors.map((actor) => (
                    <option key={actor.key} value={actor.key}>
                      {actor.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedIssue.id === 'sqli' && (
              <div className="md:col-span-2">
                <label
                  htmlFor="sqli-query"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Search Query Parameter (<span className="font-mono">q</span>)
                </label>
                <input
                  id="sqli-query"
                  type="text"
                  value={params.query}
                  onChange={(e) => onChangeParams({ query: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                />
              </div>
            )}

            {selectedIssue.id === 'idor' && (
              <div>
                <label
                  htmlFor="order-id"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Order ID (<span className="font-mono">101</span> belongs to User B,{' '}
                  <span className="font-mono">102</span> belongs to User A)
                </label>
                <input
                  id="order-id"
                  type="text"
                  value={params.orderId}
                  onChange={(e) => onChangeParams({ orderId: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                />
              </div>
            )}

            {selectedIssue.id === 'xss' && (
              <>
                <div>
                  <label
                    htmlFor="comment-author"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Author
                  </label>
                  <input
                    id="comment-author"
                    type="text"
                    value={params.author}
                    onChange={(e) => onChangeParams({ author: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="comment-body"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Comment Body
                  </label>
                  <input
                    id="comment-body"
                    type="text"
                    value={params.commentBody}
                    onChange={(e) => onChangeParams({ commentBody: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  />
                </div>
              </>
            )}

            {selectedIssue.id === 'upload' && (
              <>
                <div>
                  <label
                    htmlFor="upload-filename"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Filename
                  </label>
                  <input
                    id="upload-filename"
                    type="text"
                    value={params.uploadFilename}
                    onChange={(e) => onChangeParams({ uploadFilename: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="upload-mime"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Content-Type (MIME)
                  </label>
                  <input
                    id="upload-mime"
                    type="text"
                    value={params.uploadMimeType}
                    onChange={(e) => onChangeParams({ uploadMimeType: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  />
                </div>
              </>
            )}

            {selectedIssue.id === 'csrf' && (
              <div className="flex flex-col justify-end">
                <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer py-2">
                  <input
                    type="checkbox"
                    checked={params.includeCsrf}
                    onChange={(e) => onChangeParams({ includeCsrf: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  Include matching CSRF cookie + <span className="font-mono text-xs">X-CSRF-Token</span> header
                </label>
              </div>
            )}

            {selectedIssue.id === 'cors' && (
              <div className="md:col-span-2">
                <label
                  htmlFor="cors-origin"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Request <span className="font-mono">Origin</span> Header (allowed:{' '}
                  <span className="font-mono">{allowedOrigins[0]}</span>)
                </label>
                <input
                  id="cors-origin"
                  type="text"
                  value={params.origin}
                  onChange={(e) => onChangeParams({ origin: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                />
              </div>
            )}

            {selectedIssue.id === 'cmdi' && (
              <div className="md:col-span-2">
                <label
                  htmlFor="domain-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Domain Query Parameter (zero shell commands executed in either mode)
                </label>
                <input
                  id="domain-input"
                  type="text"
                  value={params.domain}
                  onChange={(e) => onChangeParams({ domain: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                />
              </div>
            )}

            {(selectedIssue.id === 'headers' ||
              selectedIssue.id === 'rbac' ||
              selectedIssue.id === 'exposure' ||
              selectedIssue.id === 'jwt') && (
              <div className="flex items-end">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Expected security test: {renderInlineCode(selectedIssue.expectedTest)}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Side-by-Side Responses */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch">
          <ResponseCard mode="baseline" response={baselineRes} running={running} />
          <ResponseCard mode="hardened" response={hardenedRes} running={running} />
        </div>

        {/* Technical Notes */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Baseline Weakness</h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {renderInlineCode(selectedIssue.baselineSummary)}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Hardened Control</h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {renderInlineCode(selectedIssue.hardenedSummary)}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-1.5">OWASP Remediation</h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {renderInlineCode(selectedIssue.owaspFix)}
              </p>
              <button
                type="button"
                onClick={() => onOpenGuide(selectedIssue.id)}
                className="mt-2 text-xs font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-600"
              >
                Open full issue guide
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
