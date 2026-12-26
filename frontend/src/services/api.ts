import axios, { AxiosError } from 'axios';
import type {
  AgentAction,
  AiStatus,
  AnalyticsResponse,
  AuditLogItem,
  AuthUser,
  ChatMessage,
  ConversationSummary,
  DeliveryAttempt,
  IntegrationItem,
  Language,
  NdrCaseItem,
  NdrStatus,
} from '../types';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'dellivery_ndr_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage restrictions
  }
}

export const http = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

http.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function extractError(err: unknown): Error {
  if (err instanceof AxiosError) {
    const payload = err.response?.data as { error?: string; message?: string } | undefined;
    const msg = payload?.error || payload?.message || err.message || `Request failed (${err.response?.status || 500})`;
    return new Error(msg);
  }
  return err instanceof Error ? err : new Error('Unexpected API error.');
}

async function call<T>(promise: Promise<{ data: T }>): Promise<T> {
  try {
    const { data } = await promise;
    return data;
  } catch (err) {
    if (err instanceof AxiosError && err.response?.status === 401) {
      const url = err.config?.url || '';
      if (!url.includes('/api/auth/login') && !url.includes('/api/health')) {
        setStoredToken(null);
      }
    }
    throw extractError(err);
  }
}

export const api = {
  health: () => call(http.get<{ status: string; ai: AiStatus }>('/api/health')),

  login: (email: string, password: string) =>
    call(http.post<{ token: string; user: AuthUser }>('/api/auth/login', { email, password })),
  logout: () => call(http.post<{ success: boolean }>('/api/auth/logout')),
  me: () => call(http.get<{ user: AuthUser }>('/api/auth/me')),

  getAnalytics: (rtoCost?: number) =>
    call(http.get<AnalyticsResponse>('/api/analytics', { params: rtoCost ? { rtoCost } : undefined })),
  getAuditLogs: (orderId?: string) =>
    call(http.get<{ logs: AuditLogItem[] }>('/api/analytics/audit-logs', { params: orderId ? { orderId } : undefined })),

  getNdrCases: (params?: { search?: string; reason?: string; status?: string; language?: string }) =>
    call(
      http.get<{ cases: NdrCaseItem[]; total: number }>('/api/ndr', {
        params: {
          ...(params?.search ? { search: params.search } : {}),
          ...(params?.reason && params.reason !== 'all' ? { reason: params.reason } : {}),
          ...(params?.status && params.status !== 'all' ? { status: params.status } : {}),
          ...(params?.language && params.language !== 'all' ? { language: params.language } : {}),
        },
      })
    ),
  getNdrCaseDetail: (id: string) =>
    call(
      http.get<{
        case: NdrCaseItem;
        deliveryAttempts: DeliveryAttempt[];
        agentActions: AgentAction[];
        messages: ChatMessage[];
        auditLogs: AuditLogItem[];
      }>(`/api/ndr/${encodeURIComponent(id)}`)
    ),
  triggerAgent: (orderId: string, language?: Language) =>
    call(
      http.post<{
        success: boolean;
        orderId: string;
        provider: string;
        language: Language;
        messageSent: string;
        stage: string;
      }>('/api/agent/process', { orderId, language })
    ),
  retryNdr: (id: string, language?: Language) =>
    call(http.post<{ success: boolean; orderId: string; messageSent: string }>(`/api/ndr/${encodeURIComponent(id)}/retry`, { language })),
  updateNdrStatus: (id: string, status: NdrStatus, note?: string) =>
    call(http.patch<{ success: boolean }>(`/api/ndr/${encodeURIComponent(id)}/status`, { status, note })),
  escalateNdr: (id: string, reason: string) =>
    call(http.post<{ success: boolean; message: string }>(`/api/ndr/${encodeURIComponent(id)}/escalate`, { reason })),
  importPilotDataset: (payload: { format: 'csv' | 'json'; content: string }) =>
    call(
      http.post<{
        totalRows: number;
        imported: number;
        duplicates: number;
        failed: number;
        detectedColumns: string[];
        errors: Array<{ row: number; error: string }>;
      }>('/api/ndr/import', payload)
    ),
  simulateWebhook: (payload: Record<string, unknown>) =>
    call(
      http.post<{
        duplicate: boolean;
        orderId: string;
        ndrCaseId: string;
        message: string;
        aiTriggered?: boolean;
      }>('/api/ndr/webhook', payload)
    ),
  getRecentWebhooks: () =>
    call(
      http.get<{ events: Array<{ id: string; idempotency_key: string; event_type: string; order_id: string; status: string; created_at: string }> }>(
        '/api/ndr/webhooks/recent'
      )
    ),

  rescheduleOrder: (orderId: string, date: string) =>
    call(http.post<{ success: boolean; message: string }>(`/api/orders/${encodeURIComponent(orderId)}/reschedule`, { date })),
  updateOrderAddress: (orderId: string, address: string) =>
    call(http.patch<{ success: boolean; message: string }>(`/api/orders/${encodeURIComponent(orderId)}/address`, { address })),

  getAgentActivity: () =>
    call(
      http.get<{
        ai: AiStatus;
        totalToolExecutions: number;
        cases: NdrCaseItem[];
        recentActions: AgentAction[];
      }>('/api/agent/activity')
    ),

  getConversations: () => call(http.get<{ conversations: ConversationSummary[] }>('/api/chat/conversations')),
  getChat: (orderId: string) =>
    call(
      http.get<{ order: NdrCaseItem; conversation: ConversationSummary; messages: ChatMessage[]; actions: AgentAction[] }>(
        `/api/chat/${encodeURIComponent(orderId)}`
      )
    ),
  sendChatMessage: (payload: {
    orderId: string;
    message: string;
    language?: Language;
    explicitDate?: string;
    explicitAddress?: string;
    explicitAction?: 'confirm_cancel' | 'reject_cancel' | 'request_cancel' | 'human_support' | 'confirm_order';
  }) =>
    call(
      http.post<{
        success: boolean;
        provider: string;
        detectedLanguage: Language;
        intent: string;
        confidence: number;
        aiReply: string;
        awaitingConfirmation: boolean;
        caseStatus: string;
        tmsStatus: string;
        toolsExecuted: Array<{ toolName: string; success: boolean; message: string }>;
      }>('/api/chat/message', payload)
    ),
  setChatLanguage: (orderId: string, language: Language) =>
    call(http.post<{ success: boolean }>(`/api/chat/${encodeURIComponent(orderId)}/language`, { language })),

  getSettings: () =>
    call(http.get<{ settings: Record<string, Record<string, unknown>>; aiStatus: AiStatus; integrations: IntegrationItem[] }>('/api/settings')),
  updateSettings: (updates: Record<string, unknown>) =>
    call(http.patch<{ success: boolean }>('/api/settings', updates)),
  testIntegration: (id: string) =>
    call(http.post<{ success: boolean; message: string; latencyMs: number }>(`/api/settings/integrations/${encodeURIComponent(id)}/test`)),

  simulateDemoNdr: (language?: Language, autoTriggerAi = true) =>
    call(
      http.post<{ success: boolean; event: { orderId: string; language: Language; reason: string }; aiResult: { messageSent: string } | null }>(
        '/api/demo/simulate-ndr',
        { language, autoTriggerAi }
      )
    ),
  resetDemoData: () =>
    call(http.post<{ success: boolean; seededOrders: number; seededCases: number }>('/api/demo/reset')),
};
