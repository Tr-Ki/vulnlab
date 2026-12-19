export interface IssueEntry {
  id: string;
  number: string;
  owasp: string;
  title: string;
  titleVi: string;
  route: string;
  method: 'GET' | 'POST';
  defaultQuery?: string;
  benignQuery?: string;
  defaultPathParam?: string;
  defaultBody?: Record<string, string>;
  defaultUpload?: { filename: string; mimeType: string; content: string };
  defaultOrigin?: string;
  docFile: string;
  requiresAuth: boolean;
  defaultActor?: ActorKey;
  baselineSummary: string;
  hardenedSummary: string;
  owaspFix: string;
  expectedTest: string;
  keyRisk: string;
  requiredFailInBaseline: boolean;
}

export type ActorKey = 'userA' | 'userB' | 'admin' | 'forgedAdmin' | 'unsignedAdmin';

export interface LabTokens {
  userA: string;
  userB: string;
  admin: string;
  forgedAdmin: string;
  unsignedAdmin: string;
}

export interface ActorOption {
  key: ActorKey;
  label: string;
}

export interface TestAssertion {
  title: string;
  status: string;
  duration: number;
  failureMessage: string;
}

export interface TestGroup {
  name: string;
  tests: TestAssertion[];
}

export interface ReportSummary {
  total: number;
  passed: number;
  failed: number;
  pending: number;
  startTime: number;
  groups: TestGroup[];
}

export interface BootstrapPayload {
  issues: IssueEntry[];
  tokens: LabTokens;
  actors: ActorOption[];
  reports: {
    baseline: ReportSummary | null;
    hardened: ReportSummary | null;
  };
  allowedOrigins: string[];
}

export interface LiveResponse {
  mode: 'baseline' | 'hardened';
  status: number;
  durationMs: number;
  headers: Record<string, string>;
  body: unknown;
  error?: string;
}

export type WorkbenchTab = 'workbench' | 'reports' | 'guides' | 'setup';
