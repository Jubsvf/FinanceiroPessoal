import { buildDemoSeed } from '../data/demoData';
import {
  Account,
  Category,
  RecurrenceRule,
  Transaction,
} from '../types/finance';

const STORAGE_KEY = 'finplan_demo_workspace_v2';

export interface LocalWorkspaceData {
  accounts: Account[];
  categories: Category[];
  recurrence_rules: RecurrenceRule[];
  transactions: Transaction[];
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function readLocalWorkspace(): LocalWorkspaceData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalWorkspaceData>;
      if (
        Array.isArray(parsed.accounts) &&
        Array.isArray(parsed.categories) &&
        Array.isArray(parsed.transactions) &&
        Array.isArray(parsed.recurrence_rules)
      ) {
        return {
          accounts: parsed.accounts,
          categories: parsed.categories,
          recurrence_rules: parsed.recurrence_rules,
          transactions: parsed.transactions,
        };
      }
    }
  } catch {
    // Recria seed se storage estiver corrompido
  }

  const seed = buildDemoSeed();
  writeLocalWorkspace(seed);
  return seed;
}

export function writeLocalWorkspace(data: LocalWorkspaceData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignora falha de quota do navegador
  }
}

export function resetLocalWorkspace(): LocalWorkspaceData {
  const seed = buildDemoSeed();
  writeLocalWorkspace(seed);
  return seed;
}
