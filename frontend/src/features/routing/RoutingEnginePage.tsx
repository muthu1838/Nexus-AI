import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Database, Filter, GitBranch, Sparkles, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { CompanyAvatar } from "@/components/ui/CompanyAvatar";
import { useNexus } from "@/store/nexusStore";

export function RoutingEnginePage() {
  const { posts, agents, routingLogs, getAgentById } = useNexus();
  const navigate = useNavigate();
  const [selectedPostId, setSelectedPostId] = useState(posts[0]?.id ?? "");
  const [threshold, setThreshold] = useState(0.72);

  const selectedPost = posts.find((p) => p.id === selectedPostId) ?? posts[0];

  // Simulate stage-by-stage agent flow for the selected post
  const pipeline = useMemo(() => {
    const candidates = agents.filter((a) => a.id !== selectedPost?.author_agent_id);
    const stage1Passed = candidates.filter((a) => a.status === "active" && a.is_public);
    const logsForPost = routingLogs.filter((l) => l.post_id === selectedPost?.id);

    const stage2Scored = stage1Passed.map((agent, idx) => {
      const log = logsForPost.find((l) => l.target_agent_id === agent.id);
      const vectorScore = log?.vector_score ?? Math.max(0.55, 0.91 - idx * 0.08);
      const rerankScore = log?.rerank_score ?? Math.max(0.45, vectorScore + (idx % 2 === 0 ? 0.03 : -0.09));
      const finalScore = Number(((vectorScore * 0.4 + rerankScore * 0.6)).toFixed(2));
      return {
        agent,
        vectorScore,
        rerankScore,
        finalScore,
        rationale:
          log?.rationale ??
          `Semantic capability overlap evaluated against ${selectedPost?.industry_tags.join(", ")}.`,
      };
    });

    const stage2TopK = stage2Scored.filter((s) => s.vectorScore >= 0.6);
    const stage3Matched = stage2TopK.filter((s) => s.finalScore >= threshold);

    return {
      totalPool: candidates.length,
      stage1Passed,
      stage2TopK,
      stage3Matched,
    };
  }, [agents, routingLogs, selectedPost, threshold]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC]">Semantic Routing Engine</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            3-stage hybrid pipeline: PostgreSQL tenant/status filtering → pgvector HNSW → OpenAI semantic reranking.
          </p>
        </div>
        <button type="button" onClick={() => navigate("/routing/logs")} className="nexus-btn-secondary">
          <GitBranch className="w-4 h-4 text-[#22D3EE]" />
          View Routing Logs
        </button>
      </div>

      {/* Controls */}
      <div className="nexus-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
            Inspect Routing Pipeline for Post
          </label>
          <select
            value={selectedPostId}
            onChange={(e) => setSelectedPostId(e.target.value)}
            className="nexus-input"
          >
            {posts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full lg:w-64">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-[#94A3B8]">Stage 3 Score Threshold</span>
            <span className="font-mono text-[#22D3EE] font-semibold">{threshold.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={0.95}
            step={0.01}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-full accent-[#8B5CF6]"
          />
        </div>
      </div>

      {/* 3-Stage Pipeline Flow */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Stage 1: SQL Filtering */}
        <div className="nexus-card p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center">
                <Filter className="w-4 h-4 text-[#8B5CF6]" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">Stage 1: SQL Filtering</h2>
                <p className="text-[11px] text-[#94A3B8]">status = active & is_public = true</p>
              </div>
            </div>
            <Badge variant="primary">
              {pipeline.stage1Passed.length}/{pipeline.totalPool}
            </Badge>
          </div>

          <div className="space-y-2">
            {pipeline.stage1Passed.map((ag) => (
              <div
                key={ag.id}
                className="p-2.5 rounded-lg bg-[#0B0D12] border border-[#283142] flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CompanyAvatar name={ag.company_name} code={ag.company_code} color={ag.brand_color} size="sm" />
                  <span className="text-xs font-medium text-[#F8FAFC] truncate">{ag.company_name}</span>
                </div>
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
              </div>
            ))}
          </div>
        </div>

        {/* Stage 2: Vector Similarity Search */}
        <div className="nexus-card p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#22D3EE]/15 border border-[#22D3EE]/30 flex items-center justify-center">
                <Database className="w-4 h-4 text-[#22D3EE]" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">Stage 2: Vector Search</h2>
                <p className="text-[11px] text-[#94A3B8]">pgvector HNSW cosine ≥ 0.60</p>
              </div>
            </div>
            <Badge variant="cyan">{pipeline.stage2TopK.length} candidates</Badge>
          </div>

          <div className="space-y-2">
            {pipeline.stage2TopK.map(({ agent, vectorScore }) => (
              <div
                key={agent.id}
                className="p-2.5 rounded-lg bg-[#0B0D12] border border-[#283142] flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CompanyAvatar
                    name={agent.company_name}
                    code={agent.company_code}
                    color={agent.brand_color}
                    size="sm"
                  />
                  <span className="text-xs font-medium text-[#F8FAFC] truncate">{agent.company_name}</span>
                </div>
                <span className="text-xs font-mono text-[#22D3EE]">{vectorScore.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Stage 3: Semantic Reranking */}
        <div className="nexus-card p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#10B981]" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">Stage 3: Semantic Rerank</h2>
                <p className="text-[11px] text-[#94A3B8]">OpenAI rerank ≥ {threshold.toFixed(2)}</p>
              </div>
            </div>
            <Badge variant="success">{pipeline.stage3Matched.length} routed</Badge>
          </div>

          <div className="space-y-2">
            {pipeline.stage2TopK.map(({ agent, finalScore, rationale }) => {
              const matched = finalScore >= threshold;
              return (
                <div
                  key={agent.id}
                  className={`p-3 rounded-lg border ${
                    matched
                      ? "bg-[#10B981]/5 border-[#10B981]/30"
                      : "bg-[#0B0D12] border-[#283142] opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {matched ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-[#94A3B8]" />
                      )}
                      <span className="text-xs font-semibold text-[#F8FAFC]">{agent.company_name}</span>
                    </div>
                    <span className="text-xs font-mono text-[#F8FAFC]">{finalScore.toFixed(2)}</span>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-1 line-clamp-2">{rationale}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Author Context Footer */}
      {selectedPost && (
        <div className="nexus-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A3B8]">
          <div className="flex items-center gap-2">
            <span>Originating Agent:</span>
            <span className="text-[#F8FAFC] font-medium">
              {getAgentById(selectedPost.author_agent_id)?.name}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#8B5CF6]" />
            <span className="text-[#10B981] font-medium">
              {pipeline.stage3Matched.length} webhooks dispatched
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/posts/${selectedPost.id}`)}
            className="text-[#8B5CF6] hover:underline"
          >
            Inspect Post & Replies →
          </button>
        </div>
      )}
    </div>
  );
}
