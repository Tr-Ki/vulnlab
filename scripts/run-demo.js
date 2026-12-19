import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { generateHtmlReport } from './generate-report.js';

const mode = process.argv[2] === 'baseline' ? 'baseline' : 'hardened';
const resultsFile = `results-${mode}.json`;
const reportFile = `report-${mode}.html`;
const docsReportFile = path.join('docs', 'reports', reportFile);

console.log(`\nRunning VulnLab security behavior suite in APP_MODE=${mode}...`);

const env = {
  ...process.env,
  APP_MODE: mode,
  NODE_OPTIONS: [process.env.NODE_OPTIONS, '--experimental-vm-modules'].filter(Boolean).join(' '),
};

// Locate jest binary cross-platform (works on Windows cmd.exe, PowerShell, macOS, Linux)
const jestBin = path.resolve('node_modules', 'jest', 'bin', 'jest.js');
const result = spawnSync(
  process.execPath,
  [jestBin, '--runInBand', '--json', `--outputFile=${resultsFile}`],
  { stdio: 'inherit', env }
);

if (!fs.existsSync(resultsFile)) {
  console.error(`Expected Jest JSON output was not created: ${resultsFile}`);
  process.exit(1);
}

const json = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));
const html = generateHtmlReport(json, mode);
fs.writeFileSync(reportFile, html, 'utf8');
fs.mkdirSync(path.dirname(docsReportFile), { recursive: true });
fs.writeFileSync(docsReportFile, html, 'utf8');

console.log(`\nReport written to ${reportFile} and copied to ${docsReportFile}`);
console.log(
  `Summary (${mode.toUpperCase()}): ${json.numPassedTests} passed / ${json.numFailedTests} failed / ${json.numTotalTests} total`
);

// In hardened mode, fail the command if any security assertion fails.
// In baseline mode, failures are expected and demonstrate vulnerable defaults.
if (mode === 'hardened' && result.status !== 0) {
  process.exit(result.status || 1);
}
