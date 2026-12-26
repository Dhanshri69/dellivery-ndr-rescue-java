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
} from './types';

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = (data as { error?: string; message?: string }).error || (data as { message?: string }).message || `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  health: () => request<{ status: string; ai: AiStatus }>('/api/health'),

  login: (email: string, password: string) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<{ user: AuthUser }>('/api/auth/me'),

  getAnalytics: (rtoCost?: number) =>
    request<AnalyticsResponse>(`/api/analytics${rtoCost ? `?rtoCost=${rtoCost}` : ''}`),
  getAuditLogs: (orderId?: string) =>
    request<{ logs: AuditLogItem[] }>(`/api/analytics/audit-logs${orderId ? `?orderId=${encodeURIComponent(orderId)}` : ''}`),

  getNdrCases: (params?: { search?: string; reason?: string; status?: string; language?: string }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.reason && params.reason !== 'all') q.set('reason', params.reason);
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.language && params.language !== 'all') q.set('language', params.language);
    const qs = q.toString();
    return request<{ cases: NdrCaseItem[]; total: number }>(`/api/ndr${qs ? `?${qs}` : ''}`);
  },
  getNdrCaseDetail: (id: string) =>
    request<{
      case: NdrCaseItem;
      deliveryAttempts: DeliveryAttempt[];
      agentActions: AgentAction[];
      messages: ChatMessage[];
      auditLogs: AuditLogItem[];
    }>(`/api/ndr/${encodeURIComponent(id)}`),
  triggerAgent: (orderId: string, language?: Language) =>
    request<{
      success: boolean;
      orderId: string;
      provider: string;
      language: Language;
      messageSent: string;
      stage: string;
    }>('/api/agent/process', {
      method: 'POST',
      body: JSON.stringify({ orderId, language }),
    }),
  retryNdr: (id: string, language?: Language) =>
    request<{ success: boolean; orderId: string; messageSent: string }>(`/api/ndr/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      body: JSON.stringify({ language }),
    }),
  updateNdrStatus: (id: string, status: NdrStatus, note?: string) =>
    request<{ success: boolean }>(`/api/ndr/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    }),
  escalateNdr: (id: string, reason: string) =>
    request<{ success: boolean; message: string }>(`/api/ndr/${encodeURIComponent(id)}/escalate`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  importPilotDataset: (payload: { format: 'csv' | 'json'; content: string }) =>
    request<{
      totalRows: number;
      imported: number;
      duplicates: number;
      failed: number;
      detectedColumns: string[];
      errors: Array<{ row: number; error: string }>;
    }>('/api/ndr/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  simulateWebhook: (payload: Record<string, unknown>) =>
    request<{
      duplicate: boolean;
      orderId: string;
      ndrCaseId: string;
      message: string;
      aiTriggered?: boolean;
    }>('/api/ndr/webhook', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRecentWebhooks: () =>
    request<{ events: Array<{ id: string; idempotency_key: string; event_type: string; order_id: string; status: string; created_at: string }> }>(
      '/api/ndr/webhooks/recent'
    ),

  rescheduleOrder: (orderId: string, date: string) =>
    request<{ success: boolean; message: string }>(`/api/orders/${encodeURIComponent(orderId)}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ date }),
    }),
  updateOrderAddress: (orderId: string, address: string) =>
    request<{ success: boolean; message: string }>(`/api/orders/${encodeURIComponent(orderId)}/address`, {
      method: 'PATCH',
      body: JSON.stringify({ address }),
    }),

  getAgentActivity: () =>
    request<{
      ai: AiStatus;
      totalToolExecutions: number;
      cases: NdrCaseItem[];
      recentActions: AgentAction[];
    }>('/api/agent/activity'),

  getConversations: () => request<{ conversations: ConversationSummary[] }>('/api/chat/conversations'),
  getChat: (orderId: string) =>
    request<{ order: NdrCaseItem; conversation: ConversationSummary; messages: ChatMessage[]; actions: AgentAction[] }>(
      `/api/chat/${encodeURIComponent(orderId)}`
    ),
  sendChatMessage: (payload: {
    orderId: string;
    message: string;
    language?: Language;
    explicitDate?: string;
    explicitAddress?: string;
    explicitAction?: 'confirm_cancel' | 'reject_cancel' | 'request_cancel' | 'human_support' | 'confirm_order';
  }) =>
    request<{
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
    }>('/api/chat/message', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  setChatLanguage: (orderId: string, language: Language) =>
    request<{ success: boolean }>(`/api/chat/${encodeURIComponent(orderId)}/language`, {
      method: 'POST',
      body: JSON.stringify({ language }),
    }),

  getSettings: () =>
    request<{ settings: Record<string, Record<string, unknown>>; aiStatus: AiStatus; integrations: IntegrationItem[] }>('/api/settings'),
  updateSettings: (updates: Record<string, unknown>) =>
    request<{ success: boolean }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),
  testIntegration: (id: string) =>
    request<{ success: boolean; message: string; latencyMs: number }>(`/api/settings/integrations/${encodeURIComponent(id)}/test`, {
      method: 'POST',
    }),

  simulateDemoNdr: (language?: Language, autoTriggerAi = true) =>
    request<{ success: boolean; event: { orderId: string; language: Language; reason: string }; aiResult: { messageSent: string } | null }>(
      '/api/demo/simulate-ndr',
      {
        method: 'POST',
        body: JSON.stringify({ language, autoTriggerAi }),
      }
    ),
  resetDemoData: () =>
    request<{ success: boolean; seededOrders: number; seededCases: number }>('/api/demo/reset', {
      method: 'POST',
    }),
};
