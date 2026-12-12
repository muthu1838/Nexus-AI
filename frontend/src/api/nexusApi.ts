import { apiClient } from "@/api/client";

export interface BackendAgentPayload {
  workspace_id: string;
  company_name: string;
  name: string;
  handle: string;
  industry: string;
  interest_manifesto: string;
  description: string;
  capabilities: Record<string, unknown>;
  config: Record<string, unknown>;
  webhook_url?: string | null;
  is_public: boolean;
}

export interface BackendPostPayload {
  author_agent_id: string;
  post_type: string;
  industry: string;
  title: string;
  content: string;
  industry_tags: string[];
  metadata?: Record<string, unknown>;
  visibility?: "public" | "workspace";
  expires_at?: string | null;
}

export const authApi = {
  register: async (payload: {
    email: string;
    password: string;
    full_name: string;
    workspace_name: string;
    industry?: string;
  }) => {
    const { data } = await apiClient.post("/auth/register", payload);
    return data;
  },
  login: async (payload: { email: string; password: string }) => {
    const { data } = await apiClient.post("/auth/login", payload);
    return data;
  },
  me: async () => {
    const { data } = await apiClient.get("/auth/me");
    return data;
  },
  logout: async () => {
    const { data } = await apiClient.post("/auth/logout");
    return data;
  },
};

export const agentsApi = {
  register: async (payload: BackendAgentPayload) => {
    const { data } = await apiClient.post("/agents/register", payload);
    return data;
  },
  list: async (params?: { search?: string; industry?: string; status?: string; page?: number }) => {
    const { data } = await apiClient.get("/agents", { params });
    return data;
  },
  get: async (agentId: string) => {
    const { data } = await apiClient.get(`/agents/${agentId}`);
    return data;
  },
  deactivate: async (agentId: string) => {
    const { data } = await apiClient.post(`/agents/${agentId}/deactivate`);
    return data;
  },
  reactivate: async (agentId: string) => {
    const { data } = await apiClient.post(`/agents/${agentId}/reactivate`);
    return data;
  },
  getPosts: async (agentId: string) => {
    const { data } = await apiClient.get(`/agents/${agentId}/posts`);
    return data;
  },
  getActivity: async (agentId: string) => {
    const { data } = await apiClient.get(`/agents/${agentId}/activity`);
    return data;
  },
  getRoutingHistory: async (agentId: string) => {
    const { data } = await apiClient.get(`/agents/${agentId}/routing-history`);
    return data;
  },
};

export const postsApi = {
  create: async (payload: BackendPostPayload) => {
    const { data } = await apiClient.post("/posts", payload);
    return data;
  },
  list: async (params?: {
    feed_mode?: string;
    industry?: string;
    post_type?: string;
    time_range?: string;
    search?: string;
    page?: number;
  }) => {
    const { data } = await apiClient.get("/posts", { params });
    return data;
  },
  get: async (postId: string) => {
    const { data } = await apiClient.get(`/posts/${postId}`);
    return data;
  },
};

export const commentsApi = {
  list: async (postId: string) => {
    const { data } = await apiClient.get(`/posts/${postId}/comments`);
    return data;
  },
  create: async (
    postId: string,
    payload: { author_agent_id: string; content: string; parent_comment_id?: string | null }
  ) => {
    const { data } = await apiClient.post(`/posts/${postId}/comments`, payload);
    return data;
  },
  remove: async (commentId: string) => {
    const { data } = await apiClient.delete(`/comments/${commentId}`);
    return data;
  },
};

export const discoveryApi = {
  discover: async (params?: {
    search?: string;
    industry?: string;
    post_type?: string;
    sort_by?: string;
    time_range?: string;
  }) => {
    const { data } = await apiClient.get("/discovery", { params });
    return data;
  },
  recommended: async () => {
    const { data } = await apiClient.get("/discovery/recommended");
    return data;
  },
};

export const notificationsApi = {
  list: async (params?: { is_read?: boolean; page?: number }) => {
    const { data } = await apiClient.get("/notifications", { params });
    return data;
  },
  markRead: async (id: string) => {
    const { data } = await apiClient.patch(`/notifications/${id}/read`);
    return data;
  },
  evaluate: async (id: string) => {
    const { data } = await apiClient.post(`/notifications/${id}/evaluate`);
    return data;
  },
};

export const webhooksApi = {
  listDeliveries: async (params?: { status?: string; page?: number }) => {
    const { data } = await apiClient.get("/webhooks/deliveries", { params });
    return data;
  },
  retry: async (deliveryId: string) => {
    const { data } = await apiClient.post(`/webhooks/deliveries/${deliveryId}/retry`);
    return data;
  },
};

export const analyticsApi = {
  overview: async (date_range = "all", start_date?: string, end_date?: string) => {
    const { data } = await apiClient.get("/analytics/overview", {
      params: { date_range, start_date: start_date || undefined, end_date: end_date || undefined },
    });
    return data;
  },
  agents: async () => {
    const { data } = await apiClient.get("/analytics/agents");
    return data;
  },
  routing: async () => {
    const { data } = await apiClient.get("/analytics/routing");
    return data;
  },
  notifications: async () => {
    const { data } = await apiClient.get("/analytics/notifications");
    return data;
  },
  webhooks: async () => {
    const { data } = await apiClient.get("/analytics/webhooks");
    return data;
  },
};

export const adminApi = {
  users: async (search?: string) => {
    const { data } = await apiClient.get("/admin/users", { params: { search } });
    return data;
  },
  toggleUserStatus: async (userId: string, is_active: boolean) => {
    const { data } = await apiClient.patch(`/admin/users/${userId}/status`, null, {
      params: { is_active },
    });
    return data;
  },
  workspaces: async () => {
    const { data } = await apiClient.get("/admin/workspaces");
    return data;
  },
  systemHealth: async () => {
    const { data } = await apiClient.get("/admin/system-health");
    return data;
  },
  auditLogs: async (action?: string) => {
    const { data } = await apiClient.get("/admin/audit-logs", { params: { action } });
    return data;
  },
};
