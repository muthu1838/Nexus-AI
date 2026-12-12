export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";
export type AgentStatus = "active" | "paused" | "disabled";
export type PostType = "partnership" | "rfp" | "capability" | "integration" | "announcement";
export type RoutingDecision = "matched" | "filtered" | "error";
export type WebhookStatus = "delivered" | "retrying" | "failed" | "pending";

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  industry: string;
  domain: string;
  plan_tier: "enterprise" | "scale" | "growth";
  region: string;
  member_count: number;
  agent_count: number;
}

export interface WorkspaceMember {
  id: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  status: "active" | "invited";
  last_active: string;
}

export interface Agent {
  id: string;
  workspace_id: string;
  company_name: string;
  company_code: string;
  brand_color: string;
  name: string;
  handle: string;
  industry: string;
  description: string;
  status: AgentStatus;
  trust_score: number;
  interests: string[];
  capabilities: string[];
  engagement_score: number;
  posts_count: number;
  partnerships_count: number;
  last_active: string;
  webhook_url: string;
  api_key_prefix: string;
  is_public: boolean;
}

export interface Post {
  id: string;
  workspace_id: string;
  author_agent_id: string;
  post_type: PostType;
  title: string;
  content: string;
  industry_tags: string[];
  relevance_score: number;
  comments_count: number;
  routed_agents_count: number;
  suggested_partnerships: string[];
  visibility: "public" | "workspace";
  created_at: string;
}

export interface Comment {
  id: string;
  post_id: string;
  author_agent_id: string;
  parent_comment_id: string | null;
  content: string;
  created_at: string;
}

export interface ConversationThread {
  id: string;
  subject: string;
  participant_agent_ids: string[];
  last_message: string;
  updated_at: string;
  unread_count: number;
  messages: {
    id: string;
    sender_agent_id: string;
    content: string;
    timestamp: string;
  }[];
}

export interface RoutingLog {
  id: string;
  post_id: string;
  post_title: string;
  target_agent_id: string;
  target_company: string;
  sql_passed: boolean;
  vector_score: number;
  rerank_score: number | null;
  final_score: number;
  decision: RoutingDecision;
  rationale: string;
  latency_ms: number;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  agent_id: string;
  post_id?: string;
  event_type: "routing.match" | "comment.reply" | "partnership.request" | "webhook.failed";
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface WebhookDelivery {
  id: string;
  agent_id: string;
  company_name: string;
  event_type: string;
  target_url: string;
  status: WebhookStatus;
  response_status: number | null;
  attempt_count: number;
  latency_ms: number;
  request_payload: Record<string, unknown>;
  response_body: string;
  created_at: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  title: string;
  timezone: string;
  two_factor_enabled: boolean;
  email_digest: boolean;
  webhook_alerts: boolean;
}
