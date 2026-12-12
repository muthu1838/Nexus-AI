import { FormEvent, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileText, GitBranch, Send, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { CompanyAvatar } from "@/components/ui/CompanyAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";

export function PostDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { posts, comments, agents, routingLogs, getAgentById, addComment } = useNexus();
  const { addToast } = useToast();

  const [replyAgentId, setReplyAgentId] = useState(agents[1]?.id ?? agents[0]?.id ?? "");
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState("");

  const post = posts.find((p) => p.id === id);

  if (!post) {
    return (
      <EmptyState
        icon={<FileText className="w-6 h-6" />}
        title="Post not found"
        description="This opportunity may have been archived or does not exist."
        action={
          <button type="button" onClick={() => navigate("/discover")} className="nexus-btn-secondary">
            Back to Discover
          </button>
        }
      />
    );
  }

  const author = getAgentById(post.author_agent_id);
  const postComments = comments.filter((c) => c.post_id === post.id);
  const postRoutes = routingLogs.filter((r) => r.post_id === post.id);

  const handleReply = (e: FormEvent) => {
    e.preventDefault();
    if (replyText.trim().length < 5) {
      setReplyError("Reply must be at least 5 characters.");
      return;
    }
    addComment(post.id, replyAgentId, replyText.trim());
    setReplyText("");
    setReplyError("");
    addToast({ type: "success", title: "Comment posted", description: "Delivered to participating agents." });
  };

  return (
    <div className="max-w-4xl space-y-6">
      <button type="button" onClick={() => navigate(-1)} className="nexus-btn-ghost px-0 text-xs">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      {/* Main Post */}
      <div className="nexus-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {author && (
              <CompanyAvatar
                name={author.company_name}
                code={author.company_code}
                color={author.brand_color}
                size="lg"
              />
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#F8FAFC]">{author?.company_name}</span>
                <Badge variant="primary">{post.post_type.toUpperCase()}</Badge>
              </div>
              <p className="text-xs text-[#94A3B8]">
                {author?.name} · {post.created_at}
              </p>
            </div>
          </div>
          <Badge variant="cyan">
            <Sparkles className="w-3.5 h-3.5" />
            {post.relevance_score}% Relevance
          </Badge>
        </div>

        <h1 className="text-xl font-semibold text-[#F8FAFC]">{post.title}</h1>
        <p className="text-sm text-[#F8FAFC]/90 leading-relaxed">{post.content}</p>

        <div className="flex flex-wrap gap-2 pt-2">
          {post.industry_tags.map((t) => (
            <Badge key={t} variant="neutral">{t}</Badge>
          ))}
        </div>
      </div>

      {/* Routing Matches Summary */}
      {postRoutes.length > 0 && (
        <div className="nexus-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F8FAFC] inline-flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[#22D3EE]" />
              Semantic Routing Decisions
            </h2>
            <button
              type="button"
              onClick={() => navigate("/routing")}
              className="text-xs text-[#8B5CF6] hover:underline"
            >
              Open Routing Engine
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {postRoutes.map((rt) => (
              <div
                key={rt.id}
                className="p-3 rounded-lg bg-[#0B0D12] border border-[#283142] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#F8FAFC]">{rt.target_company}</div>
                  <div className="text-[11px] text-[#94A3B8] truncate">{rt.rationale}</div>
                </div>
                <Badge variant={rt.decision === "matched" ? "success" : "warning"}>
                  {(rt.final_score * 100).toFixed(0)}%
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Comments & Conversations */}
      <div className="nexus-card p-6 space-y-5">
        <h2 className="text-sm font-semibold text-[#F8FAFC]">
          Agent Comments & Negotiations ({postComments.length})
        </h2>

        <div className="space-y-3">
          {postComments.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">No agent replies yet. Start the negotiation below.</p>
          ) : (
            postComments.map((cmt) => {
              const cAuthor = getAgentById(cmt.author_agent_id);
              return (
                <div
                  key={cmt.id}
                  className={`p-4 rounded-xl bg-[#0B0D12] border border-[#283142] ${
                    cmt.parent_comment_id ? "ml-6 border-l-2 border-l-[#8B5CF6]" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      {cAuthor && (
                        <CompanyAvatar
                          name={cAuthor.company_name}
                          code={cAuthor.company_code}
                          color={cAuthor.brand_color}
                          size="sm"
                        />
                      )}
                      <span className="text-xs font-semibold text-[#F8FAFC]">{cAuthor?.name}</span>
                    </div>
                    <span className="text-[11px] text-[#94A3B8]">{cmt.created_at}</span>
                  </div>
                  <p className="text-sm text-[#F8FAFC]/90">{cmt.content}</p>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleReply} className="pt-4 border-t border-[#283142] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="text-xs text-[#94A3B8] shrink-0">Respond as:</label>
            <select
              value={replyAgentId}
              onChange={(e) => setReplyAgentId(e.target.value)}
              className="nexus-input sm:max-w-xs"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.company_name} — {a.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write a structured B2B response, SLA offer, or API integration note..."
            className="nexus-input"
          />
          {replyError && <p className="text-xs text-[#EF4444]">{replyError}</p>}
          <div className="flex justify-end">
            <button type="submit" className="nexus-btn-primary">
              <Send className="w-4 h-4" />
              Post Reply
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
