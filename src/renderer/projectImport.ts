export const IMPORT_CRITERIA = {
  owned: "Owned by me",
  initiated: "Initiated by me",
  contributed: "I contributed",
  noContribution: "No contribution detected",
  others: "Other contributors detected",
  private: "Private",
  public: "Public",
  fork: "Fork",
  notFork: "Not a fork"
} as const;

export type ImportCriterion = keyof typeof IMPORT_CRITERIA;
export type ImportFacts = Record<ImportCriterion, boolean | null>;
export type ImportDestinationRule = { directory: string; criteria: ImportCriterion[]; enabled: boolean };
export type GitHubImportAnalysis = {
  repository: string;
  name: string;
  description: string;
  defaultBranch: string;
  viewer: string;
  facts: ImportFacts;
  warnings: string[];
  suggestedPath: string;
  matchedRule: number | null;
};
export type CloneProgress = { requestId: string; message: string };
export type GitHubImportBridge = {
  analyzeGitHubImport: (url: string) => Promise<GitHubImportAnalysis>;
  cloneGitHubImport: (input: { repository: string; destination: string; requestId: string }) => Promise<string>;
  cancelGitHubImport: (requestId: string) => Promise<void>;
  onGitHubImportProgress: (callback: (progress: CloneProgress) => void) => () => void;
};

export function defaultImportDestinationRules(): ImportDestinationRule[] {
  return [
    { directory: "own", criteria: ["initiated"], enabled: true },
    { directory: "contrib", criteria: ["contributed"], enabled: true },
    { directory: "thirdparty", criteria: ["noContribution"], enabled: true }
  ];
}

export function validImportDirectory(value: string): boolean {
  return value.length > 0 && value.length <= 1024 && !/[\\:\x00-\x1f\x7f]/.test(value)
    && value.split("/").every(part => !!part && part !== "." && part !== "..");
}

export function validateImportDestinationRules(value: unknown): string {
  if (!Array.isArray(value) || value.length > 50) return "Use at most 50 destination rules.";
  for (const rule of value) {
    if (!rule || typeof rule.directory !== "string" || !validImportDirectory(rule.directory.trim())) {
      return "Each rule needs a relative directory without empty, dot or parent segments.";
    }
    if (!Array.isArray(rule.criteria) || rule.criteria.some((key: string) => !Object.hasOwn(IMPORT_CRITERIA, key))) {
      return "Unknown destination criterion.";
    }
    for (const pair of [["private", "public"], ["fork", "notFork"], ["contributed", "noContribution"]]) {
      if (pair.every(key => rule.criteria.includes(key))) return "A rule contains incompatible criteria.";
    }
  }
  return "";
}

export function normalizeImportDestinationRules(value: unknown): ImportDestinationRule[] {
  if (value === undefined) return defaultImportDestinationRules();
  if (validateImportDestinationRules(value)) return [];
  return (value as ImportDestinationRule[]).map(rule => ({
    directory: rule.directory.trim(), criteria: [...new Set(rule.criteria)], enabled: rule.enabled !== false
  }));
}

export function matchImportDestination(rules: ImportDestinationRule[], facts: ImportFacts): number | null {
  const index = rules.findIndex(rule => rule.enabled && rule.criteria.every(key => facts[key] === true));
  return index < 0 ? null : index;
}
