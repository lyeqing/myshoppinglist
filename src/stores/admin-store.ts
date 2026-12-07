import { create } from "zustand";
import { api, ApiError } from "@/lib/api-client";

export type AdminAccount = { id: number; email: string | null; displayName: string; isPaid: boolean; isActive: boolean;
  contributionBlocked: boolean; contributionEnabled: boolean; restrictionReason: string | null; updatedDate: string;
  isTrial?: boolean; createdDate?: string; expiresDate?: string | null; lastSessionContact?: string | null; lastItemSave?: string | null;
  listCount: number; savedItemCount: number };
export type Review = { observations: { id: number; source: string; url: string; outcome: string; receivedAt: string; extensionVersion: string }[];
  actions: { id: number; administratorId: number; reason: string; beforeJson: string; afterJson: string; createdAt: string }[] };
export type AdminQuery = { search: string; state: string; sort: string; direction: string; page: number; pageSize: number };
type AccountPage = { items: AdminAccount[]; total: number; page: number; pageSize: number; totalPages: number };
export type AccountUsage = { accountId: number; checkedAt: string; currentLists: number; archivedLists: number; savedItemRecords: number;
  lastSessionContact: string | null; activeSessions: number; linkedExtensionDevices: number;
  windows: { days: number; from: string; savedItemRecords: number; importsQueued: number; importsProcessing: number;
    importsCompleted: number; importsPartial: number; importsFailed: number; importsCancelled: number }[] };
export const defaultAdminQuery: AdminQuery = { search: "", state: "", sort: "created", direction: "desc", page: 1, pageSize: 25 };
type State = { accounts: AdminAccount[]; review: Review | null; selected: number | null; busy: boolean; error: string;
  openedAccountId: number | null; saving: boolean; openAccount: (id: number | null) => void;
  query: AdminQuery; total: number; totalPages: number;
  usageId: number | null; usage: AccountUsage | null; usageBusy: boolean; usageError: string;
  clear: () => void; load: (options?: Partial<AdminQuery>) => Promise<void>; inspect: (id: number) => Promise<void>;
  loadUsage: (id: number | null) => Promise<void>; save: (account: AdminAccount, reason: string) => Promise<void> };
let generation = 0, usageGeneration = 0;
const emptyUsage = { usageId: null, usage: null, usageBusy: false, usageError: "" };
export const useAdminStore = create<State>((set, get) => ({
  accounts: [], review: null, selected: null, busy: false, error: "", openedAccountId: null, saving: false, query: { ...defaultAdminQuery }, total: 0, totalPages: 1, ...emptyUsage,
  clear: () => { generation++; usageGeneration++; set({ accounts: [], review: null, selected: null, busy: false, error: "",
    query: { ...defaultAdminQuery }, total: 0, totalPages: 1, openedAccountId: null, saving: false, ...emptyUsage }); },
  openAccount: id => {
    if (get().saving || id !== null && !get().accounts.some(account => account.id === id)) return;
    generation++; usageGeneration++;
    set({ openedAccountId: id, selected: null, review: null, busy: false, error: "", ...emptyUsage });
  },
  load: async (options = {}) => {
    const current = ++generation; usageGeneration++;
    const query = { ...get().query, ...options };
    set({ query, accounts: [], total: 0, busy: true, saving: false, error: "", review: null, selected: null, openedAccountId: null, ...emptyUsage });
    const params = new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]));
    try {
      const result = await api<AccountPage>(`/admin/accounts/query?${params}`);
      if (current === generation) set({ accounts: result.items, total: result.total, totalPages: result.totalPages,
        query: { ...query, page: result.page, pageSize: result.pageSize } });
    } catch (e) { if (current === generation) set({ accounts: [], error: e instanceof Error ? e.message : "Unable to load accounts." }); }
    finally { if (current === generation) set({ busy: false }); }
  },
  inspect: async id => {
    const current = ++generation;
    usageGeneration++;
    set({ busy: true, error: "", selected: id, review: null, ...emptyUsage });
    try { const review = await api<Review>(`/admin/accounts/${id}/review`); if (current === generation) set({ review }); }
    catch (e) { if (current === generation) {
      if (e instanceof ApiError && [401, 403].includes(e.status)) get().clear();
      set({ error: e instanceof Error ? e.message : "Unable to load review." });
    } }
    finally { if (current === generation) set({ busy: false }); }
  },
  loadUsage: async id => {
    const current = ++usageGeneration, accountGeneration = generation;
    set({ usageId: id, usage: null, usageBusy: id !== null, usageError: "" });
    if (id === null) return;
    try {
      const usage = await api<AccountUsage>(`/admin/accounts/${id}/usage`);
      if (current === usageGeneration && accountGeneration === generation) set({ usage });
    } catch (e) { if (current === usageGeneration && accountGeneration === generation) {
      if (e instanceof ApiError && [401, 403].includes(e.status)) { get().clear(); set({ error: e.message }); }
      else set({ usageError: e instanceof Error ? e.message : "Unable to load usage details." });
    } }
    finally { if (current === usageGeneration && accountGeneration === generation) set({ usageBusy: false }); }
  },
  save: async (account, reason) => {
    const current = ++generation;
    usageGeneration++;
    set({ busy: true, saving: true, error: "", ...emptyUsage });
    try {
      await api(`/admin/accounts/${account.id}`, { method: "PUT", body: JSON.stringify({ isPaid: account.isPaid,
        contributionBlocked: account.contributionBlocked, isActive: account.isActive, reason, expectedUpdatedDate: account.updatedDate }) });
      if (current === generation) await get().load();
    } catch (e) { if (current === generation) {
      if (e instanceof ApiError && [401, 403].includes(e.status)) get().clear();
      set({ error: e instanceof Error ? e.message : "Unable to update account." });
    } }
    finally { if (current === generation) set({ busy: false, saving: false }); }
  },
}));
