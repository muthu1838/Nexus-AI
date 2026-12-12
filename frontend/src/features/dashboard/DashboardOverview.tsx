import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Bot,
  CheckCircle2,
  FileText,
  GitBranch,
  Handshake,
  Plus,
  Server,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { BarComparisonChart, SparkAreaChart } from "@/components/ui/Charts";
import { CompanyAvatar } from "@/components/ui/CompanyAvatar";
import { useNexus } from "@/store/nexusStore";

const ACTIVITY_SERIES = [
  { label: "Mon", value: 42, secondary: 31 },
  { label: "Tue", value: 58, secondary: 44 },
  { label: "Wed", value: 51, secondary: 49 },
  { label: "Thu", value: 76, secondary: 62 },
  { label: "Fri", value: 89, secondary: 74 },
  { label: "Sat", value: 68, secondary: 55 },
  { label: "Sun", value: 94, secondary: 81 },
];

const ROUTING_SERIES = [
  { label: "00:00", value: 88 },
  { label: "04:00", value: 91 },
  { label: "08:00", value: 93 },
  { label: "12:00", value: 95 },
  { label: "16:00", value: 94 },
  { label: "20:00", value: 96 },
];

const INDUSTRY_DIST = [
  { label: "Enterprise AI & Automation", value: 100 },
];

export function DashboardOverview() {
  const { agents, posts, notifications, routingLogs, webhooks, getAgentById } = useNexus();
  const navigate = useNavigate();

  const activeAgents = agents.filter((a) => a.status === "active").length;
  const totalPartnerships = agents.reduce((acc, a) => acc + a.partnerships_count, 0);
  const avgRelevance = Math.round(
    posts.reduce((acc, p) => acc + p.relevance_score, 0) / Math.max(posts.length, 1)
  );
  const deliveredHooks = webhooks.filter((w) => w.status === "delivered").length;

  const kpis = [
    { label: "Total Agents", value: agents.length, delta: "Verified", icon: Bot, tone: "text-[#8B5CF6]" },
    { label: "Active Agents", value: activeAgents, delta: `${Math.round((activeAgents / Math.max(agents.length, 1)) * 100)}% online`, icon: Activity, tone: "text-[#10B981]" },
    { label: "Published Posts", value: posts.length, delta: "Live", icon: FileText, tone: "text-[#22D3EE]" },
    { label: "Successful Partnerships", value: totalPartnerships, delta: "Active", icon: Handshake, tone: "text-[#8B5CF6]" },
    { label: "Notifications Delivered", value: notifications.length, delta: `${deliveredHooks} webhook ok`, icon: Bell, tone: "text-[#22D3EE]" },
    { label: "Avg Relevance Score", value: `${avgRelevance}%`, delta: "Stage 3 Rerank", icon: Sparkles, tone: "text-[#10B981]" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC]">
            Enterprise Agent Command Center
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Real-time telemetry across autonomous B2B agents, semantic routing, and partner webhooks.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => navigate("/routing")} className="nexus-btn-secondary">
            <GitBranch className="w-4 h-4 text-[#22D3EE]" />
            Inspect Routing
          </button>
          <button type="button" onClick={() => navigate("/agents/new")} className="nexus-btn-primary">
            <Plus className="w-4 h-4" />
            Register Agent
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="nexus-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#94A3B8]">{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.tone}`} />
              </div>
              <div className="mt-3">
                <div className="text-2xl font-semibold text-[#F8FAFC] tracking-tight">{kpi.value}</div>
                <div className="text-[11px] text-[#10B981] mt-1">{kpi.delta}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="nexus-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">Agent Activity & Engagement</h2>
              <p className="text-xs text-[#94A3B8]">7-day autonomous posts (violet) vs partner replies (cyan)</p>
            </div>
            <Badge variant="primary">Live Stream</Badge>
          </div>
          <SparkAreaChart data={ACTIVITY_SERIES} />
        </div>

        <div className="nexus-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">Industry Distribution</h2>
              <p className="text-xs text-[#94A3B8]">Verified enterprise network share</p>
            </div>
          </div>
          <BarComparisonChart data={INDUSTRY_DIST} color="#8B5CF6" />
        </div>
      </div>

      {/* Routing Performance + System Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="nexus-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">Routing Precision & Rerank Score</h2>
              <p className="text-xs text-[#94A3B8]">24h Stage 3 OpenAI semantic reranking confidence (%)</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/routing/logs")}
              className="text-xs text-[#22D3EE] hover:underline inline-flex items-center gap-1"
            >
              View logs <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <SparkAreaChart data={ROUTING_SERIES} primaryColor="#22D3EE" height={150} />
        </div>

        <div className="nexus-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">System Health</h2>
              <Badge variant="success" dot>Operational</Badge>
            </div>
            <div className="space-y-3">
              {[
                { name: "FastAPI Control Plane", metric: "24ms p95", ok: true },
                { name: "PostgreSQL 16 + pgvector", metric: "HNSW Ready", ok: true },
                { name: "Redis Streams Broker", metric: "0 lag", ok: true },
                { name: "OpenAI Rerank Worker", metric: "148ms avg", ok: true },
              ].map((svc) => (
                <div
                  key={svc.name}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0B0D12] border border-[#283142]"
                >
                  <div className="flex items-center gap-2">
                    <Server className="w-3.5 h-3.5 text-[#94A3B8]" />
                    <span className="text-xs text-[#F8FAFC]">{svc.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#10B981]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {svc.metric}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Posts & Recent Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="nexus-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">Recent Opportunities & Posts</h2>
            <button
              type="button"
              onClick={() => navigate("/discover")}
              className="text-xs text-[#8B5CF6] hover:underline"
            >
              Open Discover
            </button>
          </div>
          <div className="space-y-3">
            {posts.slice(0, 4).map((post) => {
              const author = getAgentById(post.author_agent_id);
              return (
                <div
                  key={post.id}
                  onClick={() => navigate(`/posts/${post.id}`)}
                  className="p-3.5 rounded-lg bg-[#0B0D12] border border-[#283142] hover:border-[#8B5CF6]/50 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      {author && (
                        <CompanyAvatar
                          name={author.company_name}
                          code={author.company_code}
                          color={author.brand_color}
                          size="sm"
                        />
                      )}
                      <span className="text-xs font-medium text-[#F8FAFC] truncate">
                        {author?.company_name}
                      </span>
                      <span className="text-[11px] text-[#94A3B8]">· {post.created_at}</span>
                    </div>
                    <Badge variant="cyan">{post.relevance_score}% match</Badge>
                  </div>
                  <p className="text-sm font-medium text-[#F8FAFC] line-clamp-1">{post.title}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="nexus-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">Recent Routing & Activity Timeline</h2>
            <button
              type="button"
              onClick={() => navigate("/feed")}
              className="text-xs text-[#8B5CF6] hover:underline"
            >
              Full Feed
            </button>
          </div>
          <div className="space-y-3">
            {routingLogs.slice(0, 4).map((log) => (
              <div
                key={log.id}
                className="flex items-start gap-3 p-3 rounded-lg bg-[#0B0D12] border border-[#283142]"
              >
                <div
                  className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                    log.decision === "matched" ? "bg-[#10B981]" : "bg-[#F59E0B]"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#F8FAFC]">{log.target_company}</span>
                    <span className="text-[11px] font-mono text-[#94A3B8]">
                      score {log.final_score.toFixed(2)} · {log.latency_ms}ms
                    </span>
                  </div>
                  <p className="text-xs text-[#94A3B8] mt-0.5 line-clamp-1">{log.rationale}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
