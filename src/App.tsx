import { useCallback, useEffect, useState } from 'react';
import { GuidesView } from './components/GuidesView';
import { ReportsView } from './components/ReportsView';
import { RouteWorkbench } from './components/RouteWorkbench';
import { SetupView } from './components/SetupView';
import type { BootstrapPayload, IssueEntry, LiveResponse, WorkbenchTab } from './types/lab';
import {
  executeRouteProbe,
  getDefaultParamsForIssue,
  type RouteRequestParams,
} from './utils/labRunner';

export default function App() {
  const [tab, setTab] = useState<WorkbenchTab>('workbench');
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>('sqli');
  const [params, setParams] = useState<RouteRequestParams | null>(null);
  const [baselineRes, setBaselineRes] = useState<LiveResponse | null>(null);
  const [hardenedRes, setHardenedRes] = useState<LiveResponse | null>(null);
  const [running, setRunning] = useState(false);

  const runComparison = useCallback(
    async (
      payload: BootstrapPayload,
      issue: IssueEntry,
      reqParams: RouteRequestParams
    ) => {
      setRunning(true);
      try {
        const [bRes, hRes] = await Promise.all([
          executeRouteProbe('baseline', issue, reqParams, payload.tokens),
          executeRouteProbe('hardened', issue, reqParams, payload.tokens),
        ]);
        setBaselineRes(bRes);
        setHardenedRes(hRes);
      } finally {
        setRunning(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    fetch('/api/lab/bootstrap')
      .then((res) => {
        if (!res.ok) throw new Error(`Bootstrap failed (HTTP ${res.status})`);
        return res.json() as Promise<BootstrapPayload>;
      })
      .then((payload) => {
        if (!active) return;
        setData(payload);
        const first = payload.issues[0];
        if (first) {
          const initialParams = getDefaultParamsForIssue(first);
          setSelectedId(first.id);
          setParams(initialParams);
          void runComparison(payload, first, initialParams);
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load VulnLab data.');
      });
    return () => {
      active = false;
    };
  }, [runComparison]);

  const selectedIssue =
    data?.issues.find((i) => i.id === selectedId) || data?.issues[0] || null;

  const handleSelectIssue = (issue: IssueEntry) => {
    if (!data) return;
    const nextParams = getDefaultParamsForIssue(issue);
    setSelectedId(issue.id);
    setParams(nextParams);
    setBaselineRes(null);
    setHardenedRes(null);
    void runComparison(data, issue, nextParams);
  };

  const handleChangeParams = (patch: Partial<RouteRequestParams>) => {
    setParams((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleApplyPreset = (preset: 'attack' | 'benign') => {
    if (!data || !selectedIssue) return;
    let next = getDefaultParamsForIssue(selectedIssue);
    if (preset === 'benign') {
      if (selectedIssue.id === 'sqli') next = { ...next, query: 'Keyboard' };
      if (selectedIssue.id === 'idor') next = { ...next, orderId: '101', actor: 'userB' };
      if (selectedIssue.id === 'xss') next = { ...next, commentBody: 'Clear security checklist!' };
      if (selectedIssue.id === 'rbac') next = { ...next, actor: 'admin' };
      if (selectedIssue.id === 'upload') {
        next = {
          ...next,
          uploadFilename: 'notes.txt',
          uploadMimeType: 'text/plain',
          uploadContent: 'Safe sample text file',
        };
      }
      if (selectedIssue.id === 'csrf') next = { ...next, includeCsrf: true };
      if (selectedIssue.id === 'cors') next = { ...next, origin: data.allowedOrigins[0] };
      if (selectedIssue.id === 'cmdi') next = { ...next, domain: 'example.com' };
      if (selectedIssue.id === 'jwt') next = { ...next, actor: 'userA' };
    }
    setParams(next);
    void runComparison(data, selectedIssue, next);
  };

  const handleRunCurrent = () => {
    if (!data || !selectedIssue || !params) return;
    setTab('workbench');
    void runComparison(data, selectedIssue, params);
  };

  const handleOpenGuide = (issueId: string) => {
    setSelectedId(issueId);
    setTab('guides');
  };

  const navItems: Array<{ id: WorkbenchTab; label: string }> = [
    { id: 'workbench', label: 'Workbench' },
    { id: 'reports', label: 'Test Reports' },
    { id: 'guides', label: 'Issue Guides' },
    { id: 'setup', label: 'Setup' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 1-line Brand | 4 concise links | 1 primary action */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#workbench"
            onClick={(e) => {
              e.preventDefault();
              setTab('workbench');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            VulnLab
          </a>

          <nav className="hidden sm:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-slate-900 border-slate-900'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleRunCurrent}
            disabled={!data || running}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {running ? 'Running…' : 'Compare Modes'}
          </button>
        </div>

        {/* Mobile navigation strip */}
        <nav
          className="sm:hidden flex items-center gap-4 px-4 py-2 border-t border-slate-100 overflow-x-auto"
          aria-label="Mobile navigation"
        >
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`text-xs font-medium whitespace-nowrap shrink-0 pb-1 border-b-2 ${
                  active
                    ? 'text-slate-900 border-slate-900'
                    : 'text-slate-600 border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {loadError ? (
          <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
            Failed to initialize VulnLab workbench: {loadError}
          </div>
        ) : !data || !selectedIssue || !params ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Loading VulnLab routes and verification reports…
          </div>
        ) : tab === 'workbench' ? (
          <RouteWorkbench
            issues={data.issues}
            selectedIssue={selectedIssue}
            onSelectIssue={handleSelectIssue}
            params={params}
            onChangeParams={handleChangeParams}
            actors={data.actors}
            allowedOrigins={data.allowedOrigins}
            baselineRes={baselineRes}
            hardenedRes={hardenedRes}
            running={running}
            onRunComparison={handleRunCurrent}
            onApplyPreset={handleApplyPreset}
            onOpenGuide={handleOpenGuide}
          />
        ) : tab === 'reports' ? (
          <ReportsView
            baseline={data.reports.baseline}
            hardened={data.reports.hardened}
          />
        ) : tab === 'guides' ? (
          <GuidesView
            issues={data.issues}
            selectedIssueId={selectedIssue.id}
            onSelectIssueId={setSelectedId}
          />
        ) : (
          <SetupView />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>VulnLab · Educational OWASP Top 10 security testing demo (localhost only)</span>
          <span>MIT License · Dual-mode Express + Jest + Supertest</span>
        </div>
      </footer>
    </div>
  );
}
