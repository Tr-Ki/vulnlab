import { useState } from 'react';
import { ExternalLink, FileCode2 } from 'lucide-react';
import type { ReportSummary } from '../types/lab';

interface ReportsViewProps {
  baseline: ReportSummary | null;
  hardened: ReportSummary | null;
}

function StatusBadge({ status }: { status: string }) {
  const isPass = status === 'passed';
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[11px] font-mono font-semibold rounded border ${
        isPass
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-red-50 text-red-700 border-red-200'
      }`}
    >
      {isPass ? 'PASS' : 'FAIL'}
    </span>
  );
}

export function ReportsView({ baseline, hardened }: ReportsViewProps) {
  const [previewMode, setPreviewMode] = useState<'baseline' | 'hardened' | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [loadingPreview, setLoadingPreview] = useState(false);

  const openPreview = async (mode: 'baseline' | 'hardened') => {
    setPreviewMode(mode);
    setLoadingPreview(true);
    try {
      const res = await fetch(`/api/lab/report-html/${mode}`);
      const text = await res.text();
      setPreviewHtml(text);
    } finally {
      setLoadingPreview(false);
    }
  };

  // Merge groups by describe block name
  const groupNames = Array.from(
    new Set([
      ...(baseline?.groups.map((g) => g.name) || []),
      ...(hardened?.groups.map((g) => g.name) || []),
    ])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Automated Jest Verification Reports
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Generated from <span className="font-mono text-xs">tests/security-behavior.test.js</span>{' '}
            via <span className="font-mono text-xs">scripts/generate-report.js</span> (zero external dependencies).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openPreview('baseline')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
            Baseline HTML
          </button>
          <button
            type="button"
            onClick={() => openPreview('hardened')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            Hardened HTML
          </button>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Baseline Mode (APP_MODE=baseline)</h2>
            <span className="text-xs text-amber-700 font-medium">Expected failures</span>
          </div>
          {baseline ? (
            <div className="grid grid-cols-3 gap-4 tabular-nums">
              <div>
                <div className="text-xs text-slate-500">Total</div>
                <div className="text-2xl font-bold font-mono text-slate-900">{baseline.total}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Passed</div>
                <div className="text-2xl font-bold font-mono text-emerald-700">{baseline.passed}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Failed</div>
                <div className="text-2xl font-bold font-mono text-red-700">{baseline.failed}</div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Run npm run demo:baseline to generate results.</p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Hardened Mode (APP_MODE=hardened)</h2>
            <span className="text-xs text-emerald-700 font-medium">All controls passing</span>
          </div>
          {hardened ? (
            <div className="grid grid-cols-3 gap-4 tabular-nums">
              <div>
                <div className="text-xs text-slate-500">Total</div>
                <div className="text-2xl font-bold font-mono text-slate-900">{hardened.total}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Passed</div>
                <div className="text-2xl font-bold font-mono text-emerald-700">{hardened.passed}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Failed</div>
                <div className="text-2xl font-bold font-mono text-slate-900">{hardened.failed}</div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Run npm run demo:hardened to generate results.</p>
          )}
        </div>
      </div>

      {/* Sandboxed HTML Report Preview */}
      {previewMode && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
            <span className="text-xs font-mono font-semibold text-slate-800">
              docs/reports/report-{previewMode}.html
            </span>
            <button
              type="button"
              onClick={() => setPreviewMode(null)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Close preview
            </button>
          </div>
          {loadingPreview ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading HTML report…</div>
          ) : (
            <iframe
              title={`VulnLab ${previewMode} standalone report`}
              srcDoc={previewHtml}
              sandbox=""
              className="w-full h-[540px] border-0 bg-white"
            />
          )}
        </section>
      )}

      {/* Side-by-Side Assertion Matrix */}
      <div className="space-y-4">
        {groupNames.map((groupName) => {
          const baseGroup = baseline?.groups.find((g) => g.name === groupName);
          const hardGroup = hardened?.groups.find((g) => g.name === groupName);
          const rows = hardGroup?.tests || baseGroup?.tests || [];

          return (
            <section
              key={groupName}
              className="bg-white border border-slate-200 rounded-lg overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
                <h3 className="text-sm font-semibold text-slate-900">{groupName}</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="text-left font-medium px-4 py-2.5">Assertion</th>
                      <th className="text-left font-medium px-4 py-2.5 w-28">Baseline</th>
                      <th className="text-left font-medium px-4 py-2.5 w-28">Hardened</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => {
                      const baseMatch = baseGroup?.tests.find((t) => t.title === row.title);
                      const hardMatch = hardGroup?.tests.find((t) => t.title === row.title);
                      return (
                        <tr key={row.title} className="hover:bg-slate-50/60">
                          <td className="px-4 py-2.5 text-slate-800">{row.title}</td>
                          <td className="px-4 py-2.5">
                            {baseMatch ? <StatusBadge status={baseMatch.status} /> : '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            {hardMatch ? <StatusBadge status={hardMatch.status} /> : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
