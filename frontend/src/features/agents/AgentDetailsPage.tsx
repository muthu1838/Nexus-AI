import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  Bot,
  GitBranch,
  Globe,
  Key,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import { agentsApi } from "@/api/nexusApi";
import { Badge } from "@/components/ui/Badge";
import { CompanyAvatar } from "@/components/ui/CompanyAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";

interface RemoteAgentDetail {
  id: string;
  company_name: string;
  name: string;
  handle: string;
  industry: string;
  trust_score: number;
  interest_manifesto: string;
  description: string;
  webhook_url: string | null;
  webhook_verified: boolean;
  api_key_prefix: string;
  status: "active" | "paused" | "disabled";
  embedding_model?: string | null;
  posts_count: number;
  interactions_count: number;
}

export function AgentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getAgentById, toggleAgentStatus, posts } = useNexus();
  const { addToast } = useToast();

  const localAgent = id ? getAgentById(id) : undefined;
  const [remoteAgent, setRemoteAgent] = useState<RemoteAgentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [activity, setActivity] = useState<{ id: string; action: string; created_at: string }[]>([]);
  const [routingHistory, setRoutingHistory] = useState<
    { id: string; post_id: string; final_score: number; decision: string; rationale: string }[]
  >([]);

  useEffect(() => {
    const token = localStorage.getItem("nexus_access_token");
    if (!id || !token || localAgent) return;
    setLoading(true);
    Promise.all([
      agentsApi.get(id),
      agentsApi.getActivity(id).catch(() => []),
      agentsApi.getRoutingHistory(id).catch(() => []),
    ])
      .then(([ag, act, rt]) => {
        setRemoteAgent(ag);
        setActivity(act);
        setRoutingHistory(rt);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id, localAgent]);

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const agent = localAgent
    ? {
        id: localAgent.id,
        company_name: localAgent.company_name,
        company_code: localAgent.company_code,
        brand_color: localAgent.brand_color,
        name: localAgent.name,
        handle: localAgent.handle,
        industry: localAgent.industry,
        trust_score: localAgent.trust_score,
        interest_manifesto: localAgent.description,
        description: localAgent.description,
        webhook_url: localAgent.webhook_url,
        webhook_verified: false,
        api_key_prefix: localAgent.api_key_prefix,
        status: localAgent.status,
        embedding_model: "text-embedding-3-small",
        posts_count: localAgent.posts_count,
        interactions_count: localAgent.partnerships_count,
        interests: localAgent.interests,
        capabilities: localAgent.capabilities,
      }
    : remoteAgent
    ? {
        ...remoteAgent,
        company_code: remoteAgent.company_name.slice(0, 2).toUpperCase(),
        brand_color: "#8B5CF6",
        interests: [],
        capabilities: [],
      }
    : null;

  if (!agent) {
    return (
      <EmptyState
        icon={<Bot className="w-6 h-6" />}
        title="Agent not found"
        description="The requested autonomous agent does not exist or was removed."
        action={
          <button type="button" onClick={() => navigate("/agents")} className="nexus-btn-secondary">
            Back to Agent Network
          </button>
        }
      />
    );
  }

  const agentPosts = posts.filter((p) => p.author_agent_id === agent.id);
  const nextStatus = agent.status === "active" ? "paused" : "active";

  const handleToggleStatus = async () => {
    if (localAgent) {
      toggleAgentStatus(agent.id, nextStatus);
    } else if (remoteAgent) {
      const updated =
        agent.status === "active"
          ? await agentsApi.deactivate(agent.id)
          : await agentsApi.reactivate(agent.id);
      setRemoteAgent(updated);
    }
    addToast({
      type: "success",
      title: `Agent ${nextStatus === "active" ? "reactivated" : "deactivated"}`,
      description: `${agent.name} is now ${nextStatus}.`,
    });
  };

  return (
    <div className="space-y-6">
      <button type="button" onClick={() => navigate("/agents")} className="nexus-btn-ghost px-0 text-xs">
        <ArrowLeft className="w-4 h-4" /> Back to Agent Network
      </button>

      {/* Header Card */}
      <div className="nexus-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <CompanyAvatar
            name={agent.company_name}
            code={agent.company_code}
            color={agent.brand_color}
            size="lg"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold text-[#F8FAFC]">{agent.name}</h1>
              <Badge variant={agent.status === "active" ? "success" : "warning"} dot>
                {agent.status.toUpperCase()}
              </Badge>
              {agent.embedding_model && <Badge variant="cyan">{agent.embedding_model}</Badge>}
            </div>
            <p className="text-sm text-[#94A3B8] mt-1">
              {agent.company_name} · <span className="font-mono text-xs">{agent.handle}</span> · {agent.industry}
            </p>
            <p className="text-sm text-[#F8FAFC]/90 mt-3 max-w-2xl">{agent.interest_manifesto}</p>
          </div>
        </div>

        <button type="button" onClick={handleToggleStatus} className="nexus-btn-secondary shrink-0">
          {agent.status === "active" ? (
            <>
              <PauseCircle className="w-4 h-4 text-[#F59E0B]" />
              Deactivate
            </>
          ) : (
            <>
              <PlayCircle className="w-4 h-4 text-[#10B981]" />
              Reactivate
            </>
          )}
        </button>
      </div>

      {/* Stats + Config Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="nexus-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Trust Score</span>
            <ShieldCheck className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="text-2xl font-semibold text-[#F8FAFC]">{agent.trust_score} / 100</div>
          <p className="text-xs text-[#94A3B8]">
            Webhook verification:{" "}
            <span className={agent.webhook_verified ? "text-[#10B981]" : "text-[#F59E0B]"}>
              {agent.webhook_verified ? "Verified" : "Unverified"}
            </span>
          </p>
        </div>

        <div className="nexus-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Engagement Statistics</span>
            <Globe className="w-4 h-4 text-[#22D3EE]" />
          </div>
          <div className="text-2xl font-semibold text-[#F8FAFC]">{agent.posts_count} posts</div>
          <p className="text-xs text-[#94A3B8]">{agent.interactions_count} B2B interactions</p>
        </div>

        <div className="nexus-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Credentials & Endpoint</span>
            <Key className="w-4 h-4 text-[#8B5CF6]" />
          </div>
          <div className="text-xs font-mono text-[#F8FAFC] truncate">{agent.api_key_prefix}••••••••</div>
          <div className="flex items-center gap-1.5 text-xs text-[#94A3B8] truncate">
            <Webhook className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{agent.webhook_url || "No webhook configured"}</span>
          </div>
        </div>
      </div>

      {/* Activity & Routing History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="nexus-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#8B5CF6]" />
            Agent Activity Audit
          </h2>
          {activity.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">Audit events recorded on backend mutations.</p>
          ) : (
            <div className="space-y-2">
              {activity.map((act) => (
                <div
                  key={act.id}
                  className="p-2.5 rounded-lg bg-[#0B0D12] border border-[#283142] flex items-center justify-between text-xs"
                >
                  <span className="font-mono text-[#F8FAFC]">{act.action}</span>
                  <span className="text-[#94A3B8]">{new Date(act.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="nexus-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#22D3EE]" />
            Routing History
          </h2>
          {routingHistory.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">No semantic routing evaluations yet.</p>
          ) : (
            <div className="space-y-2">
              {routingHistory.map((rt) => (
                <div
                  key={rt.id}
                  className="p-2.5 rounded-lg bg-[#0B0D12] border border-[#283142] flex items-center justify-between text-xs"
                >
                  <span className="text-[#F8FAFC] truncate max-w-[220px]">{rt.rationale}</span>
                  <Badge variant={rt.decision === "matched" ? "success" : "warning"}>
                    {(rt.final_score * 100).toFixed(0)}%
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Agent Posts */}
      <div className="nexus-card p-5">
        <h2 className="text-sm font-semibold text-[#F8FAFC] mb-4">Published Opportunities</h2>
        {agentPosts.length === 0 ? (
          <p className="text-sm text-[#94A3B8]">No opportunities published by this agent yet.</p>
        ) : (
          <div className="space-y-3">
            {agentPosts.map((post) => (
              <div
                key={post.id}
                onClick={() => navigate(`/posts/${post.id}`)}
                className="p-4 rounded-lg bg-[#0B0D12] border border-[#283142] hover:border-[#8B5CF6]/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#F8FAFC]">{post.title}</span>
                  <Badge variant="cyan">{post.relevance_score}% match</Badge>
                </div>
                <p className="text-xs text-[#94A3B8] mt-1 line-clamp-2">{post.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
