import type { IssueEntry } from '../types/lab';

interface GuidesViewProps {
  issues: IssueEntry[];
  selectedIssueId: string;
  onSelectIssueId: (id: string) => void;
}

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

export function GuidesView({ issues, selectedIssueId, onSelectIssueId }: GuidesViewProps) {
  const active = issues.find((i) => i.id === selectedIssueId) || issues[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[272px_minmax(0,1fr)] gap-6 items-start">
      <aside className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
          <h2 className="text-sm font-semibold text-slate-900">Issue Documentation</h2>
          <p className="text-xs text-slate-500 mt-0.5">docs/issues/*.md</p>
        </div>
        <nav className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
          {issues.map((issue) => {
            const isSelected = issue.id === active.id;
            return (
              <button
                key={issue.id}
                type="button"
                onClick={() => onSelectIssueId(issue.id)}
                className={`w-full text-left px-4 py-2.5 transition-colors ${
                  isSelected
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className={`text-xs font-mono ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                  {issue.number} · {issue.keyRisk}
                </div>
                <div className="text-[13px] font-medium mt-0.5">{issue.title}</div>
              </button>
            );
          })}
        </nav>
      </aside>

      <article className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <header className="pb-5 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
            <span className="font-mono">{active.number}</span>
            <span aria-hidden="true">·</span>
            <span>{active.owasp}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{active.docFile}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{active.title}</h1>
          <p className="text-sm text-slate-600 mt-1">{active.titleVi}</p>
        </header>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Route & Test Target</h2>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded font-mono text-xs text-slate-800">
            {active.route}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Root Cause (Baseline Mode)</h2>
          <p className="text-sm text-slate-700 leading-relaxed max-w-[70ch]">
            {renderInlineCode(active.baselineSummary)}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Implemented Fix (Hardened Mode)</h2>
          <p className="text-sm text-slate-700 leading-relaxed max-w-[70ch]">
            {renderInlineCode(active.hardenedSummary)}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">OWASP Remediation Standard</h2>
          <p className="text-sm text-slate-700 leading-relaxed max-w-[70ch]">
            {renderInlineCode(active.owaspFix)}
          </p>
        </section>

        <section className="space-y-2 pt-4 border-t border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Automated Assertion</h2>
          <p className="text-sm text-slate-700 leading-relaxed max-w-[70ch]">
            {renderInlineCode(active.expectedTest)}
          </p>
          <pre className="p-3 bg-slate-900 text-slate-100 rounded text-xs font-mono overflow-x-auto">
{`npm run demo:baseline
npm run demo:hardened`}
          </pre>
        </section>
      </article>
    </div>
  );
}
