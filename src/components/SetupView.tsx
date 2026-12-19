export function SetupView() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Local Windows, Docker & GitHub Setup
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Every script uses <span className="font-mono text-xs">cross-env</span> and cross-platform Node runners so commands work identically in Windows <span className="font-mono text-xs">cmd.exe</span>, PowerShell, macOS, and Linux.
        </p>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Educational Disclaimer</h2>
        <p className="text-sm text-slate-700 leading-relaxed">
          VulnLab is strictly for learning input validation, secure configuration, and automated regression testing on localhost (<span className="font-mono text-xs">127.0.0.1</span>). Never expose <span className="font-mono text-xs">APP_MODE=baseline</span> publicly or point any test against third-party systems without written permission.
        </p>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">1. Windows / Local Commands</h2>
        <pre className="p-4 bg-slate-900 text-slate-100 rounded text-xs font-mono leading-relaxed overflow-x-auto">
{`# Install dependencies
npm install

# Run Jest suite + generate standalone HTML reports
npm run demo:baseline
npm run demo:hardened

# Start standalone Express servers
npm run start:hardened   # http://127.0.0.1:3000
npm run start:baseline   # http://127.0.0.1:3001 (localhost only)

# Individual test / report commands
npm run test:baseline
npm run test:hardened
npm run report:baseline
npm run report:hardened`}
        </pre>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">2. Docker Compose (Bound to Localhost)</h2>
        <pre className="p-4 bg-slate-900 text-slate-100 rounded text-xs font-mono leading-relaxed overflow-x-auto">
{`# Default: starts hardened mode only on 127.0.0.1:3000
docker compose up --build

# Opt-in: also start baseline mode on 127.0.0.1:3001
docker compose --profile baseline up --build`}
        </pre>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">3. Publish to GitHub from Windows</h2>
        <pre className="p-4 bg-slate-900 text-slate-100 rounded text-xs font-mono leading-relaxed overflow-x-auto">
{`git init -b main
git status
git add .
git commit -m "Initial commit: baseline/hardened demo app + automated test suite"

# With GitHub CLI (gh)
gh repo create vulnlab --public --source=. --remote=origin --push

# Or with a manual GitHub repository URL
git remote add origin https://github.com/<your-user>/vulnlab.git
git push -u origin main`}
        </pre>
      </section>
    </div>
  );
}
