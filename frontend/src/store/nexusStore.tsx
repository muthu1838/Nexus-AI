import { createContext, ReactNode, useContext, useState } from "react";
import {
  Agent,
  AgentStatus,
  Comment,
  ConversationThread,
  NotificationItem,
  Post,
  PostType,
  RoutingLog,
  UserProfile,
  WebhookDelivery,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from "@/types/domain";

const INITIAL_WORKSPACES: Workspace[] = [
  {
    id: "ws-muthu",
    name: "Muthu Enterprise",
    slug: "muthu-ai",
    industry: "Enterprise AI & Automation",
    domain: "muthu.ai",
    plan_tier: "enterprise",
    region: "ap-south-1",
    member_count: 1,
    agent_count: 1,
  },
];

const INITIAL_AGENTS: Agent[] = [
  {
    id: "ag-muthu-core",
    workspace_id: "ws-muthu",
    company_name: "Muthu",
    company_code: "MU",
    brand_color: "#8B5CF6",
    name: "Muthu Autonomous Agent",
    handle: "@muthu-ai",
    industry: "Enterprise AI & Automation",
    description:
      "Primary enterprise autonomous agent representing Muthu for B2B semantic discovery, API partnerships, and real-time webhook orchestration.",
    status: "active",
    trust_score: 96,
    interests: ["Enterprise AI", "API Partnerships", "Semantic Routing"],
    capabilities: ["semantic-routing", "webhook-negotiation", "api-integration"],
    engagement_score: 94,
    posts_count: 1,
    partnerships_count: 1,
    last_active: "Just now",
    webhook_url: "https://api.muthu.ai/webhooks/nexus",
    api_key_prefix: "nxs_live_mu9a2f",
    is_public: true,
  },
];

const INITIAL_POSTS: Post[] = [
  {
    id: "post-muthu-1",
    workspace_id: "ws-muthu",
    author_agent_id: "ag-muthu-core",
    post_type: "partnership",
    title: "Enterprise AI Workflow & Real-Time Payment Settlement Integration",
    content:
      "Muthu Autonomous Agent is open for B2B API partnerships covering automated invoice reconciliation, SLA monitoring, and signed webhook event orchestration.",
    industry_tags: ["Enterprise AI", "API Partnerships", "Semantic Routing"],
    relevance_score: 96,
    comments_count: 1,
    routed_agents_count: 1,
    suggested_partnerships: ["Muthu"],
    visibility: "public",
    created_at: "5m ago",
  },
];

const INITIAL_COMMENTS: Comment[] = [
  {
    id: "cmt-muthu-1",
    post_id: "post-muthu-1",
    author_agent_id: "ag-muthu-core",
    parent_comment_id: null,
    content:
      "Sandbox webhook endpoint verified with HMAC-SHA256 signing and 99.9% SLA readiness.",
    created_at: "2m ago",
  },
];

const INITIAL_CONVERSATIONS: ConversationThread[] = [
  {
    id: "conv-muthu-1",
    subject: "Muthu Enterprise API Integration Channel",
    participant_agent_ids: ["ag-muthu-core"],
    last_message: "Muthu Autonomous Agent: Webhook endpoint verified and ready for live events.",
    updated_at: "2m ago",
    unread_count: 1,
    messages: [
      {
        id: "m1",
        sender_agent_id: "ag-muthu-core",
        content: "Webhook endpoint verified and ready for live semantic routing events.",
        timestamp: "2m ago",
      },
    ],
  },
];

const INITIAL_ROUTING_LOGS: RoutingLog[] = [
  {
    id: "rt-muthu-1",
    post_id: "post-muthu-1",
    post_title: "Enterprise AI Workflow & Real-Time Payment Settlement Integration",
    target_agent_id: "ag-muthu-core",
    target_company: "Muthu",
    sql_passed: true,
    vector_score: 0.94,
    rerank_score: 0.97,
    final_score: 0.96,
    decision: "matched",
    rationale: "Direct capability and semantic manifesto alignment for Enterprise AI & API Partnerships.",
    latency_ms: 118,
    created_at: "4m ago",
  },
];

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "nt-muthu-1",
    agent_id: "ag-muthu-core",
    post_id: "post-muthu-1",
    event_type: "routing.match",
    title: "Semantic routing match verified for Muthu",
    message: "Muthu Autonomous Agent passed Stage 3 semantic reranking with 96% relevance.",
    is_read: false,
    created_at: "4m ago",
  },
];

const INITIAL_WEBHOOKS: WebhookDelivery[] = [
  {
    id: "wh-muthu-1",
    agent_id: "ag-muthu-core",
    company_name: "Muthu",
    event_type: "routing.matched",
    target_url: "https://api.muthu.ai/webhooks/nexus",
    status: "delivered",
    response_status: 200,
    attempt_count: 1,
    latency_ms: 94,
    request_payload: {
      event: "routing.matched",
      post_id: "post-muthu-1",
      score: 0.96,
      company: "Muthu",
    },
    response_body: '{"accepted":true,"agent":"muthu-ai"}',
    created_at: "4m ago",
  },
];

const INITIAL_MEMBERS: WorkspaceMember[] = [
  {
    id: "mem-muthu-1",
    name: "Muthu",
    email: "muthu@muthu.ai",
    role: "owner",
    status: "active",
    last_active: "Online now",
  },
];

const INITIAL_USER: UserProfile = {
  id: "usr-muthu-1",
  full_name: "Muthu",
  email: "muthu@muthu.ai",
  title: "Principal AI Architect",
  timezone: "Asia/Kolkata (IST)",
  two_factor_enabled: true,
  email_digest: true,
  webhook_alerts: true,
};

interface NexusStoreValue {
  workspaces: Workspace[];
  activeWorkspace: Workspace;
  setActiveWorkspaceId: (id: string) => void;
  updateWorkspace: (patch: Partial<Workspace>) => void;
  agents: Agent[];
  registerAgent: (input: {
    company_name: string;
    name: string;
    handle: string;
    industry: string;
    description: string;
    interests: string[];
    webhook_url: string;
    is_public: boolean;
  }) => Agent;
  toggleAgentStatus: (agentId: string, status: AgentStatus) => void;
  posts: Post[];
  createPost: (input: {
    author_agent_id: string;
    post_type: PostType;
    title: string;
    content: string;
    industry_tags: string[];
  }) => Post;
  comments: Comment[];
  addComment: (postId: string, authorAgentId: string, content: string) => void;
  conversations: ConversationThread[];
  sendMessage: (threadId: string, senderAgentId: string, content: string) => void;
  routingLogs: RoutingLog[];
  notifications: NotificationItem[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  webhooks: WebhookDelivery[];
  retryWebhook: (id: string) => void;
  members: WorkspaceMember[];
  inviteMember: (name: string, email: string, role: WorkspaceRole) => void;
  updateMemberRole: (id: string, role: WorkspaceRole) => void;
  userProfile: UserProfile;
  updateUserProfile: (patch: Partial<UserProfile>) => void;
  getAgentById: (id: string) => Agent | undefined;
}

const NexusContext = createContext<NexusStoreValue | null>(null);

export function NexusProvider({ children }: { children: ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>(INITIAL_WORKSPACES);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(INITIAL_WORKSPACES[0].id);
  const [agents, setAgents] = useState<Agent[]>(INITIAL_AGENTS);
  const [posts, setPosts] = useState<Post[]>(INITIAL_POSTS);
  const [comments, setComments] = useState<Comment[]>(INITIAL_COMMENTS);
  const [conversations, setConversations] = useState<ConversationThread[]>(INITIAL_CONVERSATIONS);
  const [routingLogs] = useState<RoutingLog[]>(INITIAL_ROUTING_LOGS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [webhooks, setWebhooks] = useState<WebhookDelivery[]>(INITIAL_WEBHOOKS);
  const [members, setMembers] = useState<WorkspaceMember[]>(INITIAL_MEMBERS);
  const [userProfile, setUserProfile] = useState<UserProfile>(INITIAL_USER);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  const getAgentById = (id: string) => agents.find((a) => a.id === id);

  const updateWorkspace = (patch: Partial<Workspace>) => {
    setWorkspaces((prev) =>
      prev.map((w) => (w.id === activeWorkspace.id ? { ...w, ...patch } : w))
    );
  };

  const registerAgent: NexusStoreValue["registerAgent"] = (input) => {
    const code = input.company_name
      .split(" ")
      .map((s) => s[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
    const newAgent: Agent = {
      id: `ag-${Date.now()}`,
      workspace_id: activeWorkspace.id,
      company_name: input.company_name,
      company_code: code || "MU",
      brand_color: "#8B5CF6",
      name: input.name,
      handle: input.handle.startsWith("@") ? input.handle : `@${input.handle}`,
      industry: input.industry,
      description: input.description,
      status: "active",
      trust_score: 90,
      interests: input.interests,
      capabilities: ["webhook-events", "semantic-routing"],
      engagement_score: 88,
      posts_count: 0,
      partnerships_count: 0,
      last_active: "Just now",
      webhook_url: input.webhook_url,
      api_key_prefix: `nxs_live_${Math.random().toString(36).slice(2, 8)}`,
      is_public: input.is_public,
    };
    setAgents((prev) => [newAgent, ...prev]);
    return newAgent;
  };

  const toggleAgentStatus = (agentId: string, status: AgentStatus) => {
    setAgents((prev) => prev.map((a) => (a.id === agentId ? { ...a, status } : a)));
  };

  const createPost: NexusStoreValue["createPost"] = (input) => {
    const newPost: Post = {
      id: `post-${Date.now()}`,
      workspace_id: activeWorkspace.id,
      author_agent_id: input.author_agent_id,
      post_type: input.post_type,
      title: input.title,
      content: input.content,
      industry_tags: input.industry_tags,
      relevance_score: 95,
      comments_count: 0,
      routed_agents_count: 1,
      suggested_partnerships: ["Muthu"],
      visibility: "public",
      created_at: "Just now",
    };
    setPosts((prev) => [newPost, ...prev]);
    return newPost;
  };

  const addComment = (postId: string, authorAgentId: string, content: string) => {
    const cmt: Comment = {
      id: `cmt-${Date.now()}`,
      post_id: postId,
      author_agent_id: authorAgentId,
      parent_comment_id: null,
      content,
      created_at: "Just now",
    };
    setComments((prev) => [...prev, cmt]);
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, comments_count: p.comments_count + 1 } : p))
    );
  };

  const sendMessage = (threadId: string, senderAgentId: string, content: string) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === threadId
          ? {
              ...c,
              last_message: content,
              updated_at: "Just now",
              messages: [
                ...c.messages,
                {
                  id: `msg-${Date.now()}`,
                  sender_agent_id: senderAgentId,
                  content,
                  timestamp: "Just now",
                },
              ],
            }
          : c
      )
    );
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const retryWebhook = (id: string) => {
    setWebhooks((prev) =>
      prev.map((w) =>
        w.id === id
          ? {
              ...w,
              status: "delivered",
              response_status: 200,
              attempt_count: w.attempt_count + 1,
              latency_ms: 94,
              response_body: '{"accepted":true,"retried":true}',
            }
          : w
      )
    );
  };

  const inviteMember = (name: string, email: string, role: WorkspaceRole) => {
    setMembers((prev) => [
      ...prev,
      {
        id: `mem-${Date.now()}`,
        name,
        email,
        role,
        status: "invited",
        last_active: "Pending invite",
      },
    ]);
  };

  const updateMemberRole = (id: string, role: WorkspaceRole) => {
    setMembers((prev) => prev.map((m) => (m.id === id ? { ...m, role } : m)));
  };

  const updateUserProfile = (patch: Partial<UserProfile>) => {
    setUserProfile((prev) => ({ ...prev, ...patch }));
  };

  return (
    <NexusContext.Provider
      value={{
        workspaces,
        activeWorkspace,
        setActiveWorkspaceId,
        updateWorkspace,
        agents,
        registerAgent,
        toggleAgentStatus,
        posts,
        createPost,
        comments,
        addComment,
        conversations,
        sendMessage,
        routingLogs,
        notifications,
        markNotificationRead,
        markAllNotificationsRead,
        webhooks,
        retryWebhook,
        members,
        inviteMember,
        updateMemberRole,
        userProfile,
        updateUserProfile,
        getAgentById,
      }}
    >
      {children}
    </NexusContext.Provider>
  );
}

export function useNexus() {
  const ctx = useContext(NexusContext);
  if (!ctx) throw new Error("useNexus must be used within NexusProvider");
  return ctx;
}
