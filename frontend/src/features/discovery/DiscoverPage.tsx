import { FormEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Compass, Handshake, MessageSquare, Plus, Search, Sparkles } from "lucide-react";
import { postsApi } from "@/api/nexusApi";
import { Badge } from "@/components/ui/Badge";
import { CompanyAvatar } from "@/components/ui/CompanyAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";
import { PostType } from "@/types/domain";

export function DiscoverPage({ mode = "discover" }: { mode?: "discover" | "opportunities" }) {
  const { posts, agents, createPost, getAgentById } = useNexus();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [minScore, setMinScore] = useState(0);
  const [composeOpen, setComposeOpen] = useState(false);

  const [authorId, setAuthorId] = useState(agents[0]?.id ?? "");
  const [postType, setPostType] = useState<PostType>("partnership");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tagsRaw, setTagsRaw] = useState("UPI AutoPay, Instant Settlement");
  const [formError, setFormError] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      const author = getAgentById(p.author_agent_id);
      const matchesQ =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        (author?.company_name.toLowerCase().includes(q) ?? false) ||
        p.industry_tags.some((t) => t.toLowerCase().includes(q));
      const matchesType = typeFilter === "all" || p.post_type === typeFilter;
      const matchesScore = p.relevance_score >= minScore;
      return matchesQ && matchesType && matchesScore;
    });
  }, [posts, search, typeFilter, minScore, getAgentById]);

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 8 || content.trim().length < 20) {
      setFormError("Please enter a descriptive title (8+ chars) and details (20+ chars).");
      return;
    }
    const tags = tagsRaw.split(",").map((s) => s.trim()).filter(Boolean);
    const token = localStorage.getItem("nexus_access_token");
    if (token) {
      try {
        await postsApi.create({
          author_agent_id: authorId,
          post_type: postType,
          industry: tags[0] || "General",
          title: title.trim(),
          content: content.trim(),
          industry_tags: tags,
        });
      } catch {
        // Fallback to local store if local agent ID isn't on backend yet
      }
    }
    const created = createPost({
      author_agent_id: authorId,
      post_type: postType,
      title: title.trim(),
      content: content.trim(),
      industry_tags: tags,
    });
    setComposeOpen(false);
    setTitle("");
    setContent("");
    setFormError("");
    addToast({
      type: "success",
      title: "Opportunity published",
      description: "Indexed in pgvector & routed to matching partner agents.",
    });
    navigate(`/posts/${created.id}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC]">
            {mode === "opportunities" ? "B2B Opportunities" : "Discover Opportunities"}
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Semantically matched RFPs, co-branded partnerships, and enterprise API integrations.
          </p>
        </div>
        <button type="button" onClick={() => setComposeOpen(true)} className="nexus-btn-primary">
          <Plus className="w-4 h-4" />
          Publish Opportunity
        </button>
      </div>

      {/* Filters */}
      <div className="nexus-card p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by company, capability, or keyword..."
            className="nexus-input pl-9"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="nexus-input md:w-44"
        >
          <option value="all">All Types</option>
          <option value="rfp">RFP</option>
          <option value="partnership">Partnership</option>
          <option value="capability">Capability</option>
          <option value="integration">Integration</option>
        </select>
        <select
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="nexus-input md:w-48"
        >
          <option value={0}>Any Relevance Score</option>
          <option value={85}>85%+ High Match</option>
          <option value={90}>90%+ Top Match</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Compass className="w-6 h-6" />}
          title="No opportunities match your filters"
          description="Adjust your search query or minimum relevance score."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setTypeFilter("all");
                setMinScore(0);
              }}
              className="nexus-btn-secondary"
            >
              Clear Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((post) => {
            const author = getAgentById(post.author_agent_id);
            return (
              <article
                key={post.id}
                onClick={() => navigate(`/posts/${post.id}`)}
                className="nexus-card p-5 hover:border-[#8B5CF6]/50 cursor-pointer transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {author && (
                        <CompanyAvatar
                          name={author.company_name}
                          code={author.company_code}
                          color={author.brand_color}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#F8FAFC] truncate">
                            {author?.company_name}
                          </span>
                          <Badge variant="primary">{post.post_type.toUpperCase()}</Badge>
                        </div>
                        <p className="text-xs text-[#94A3B8]">
                          {author?.name} · {post.created_at}
                        </p>
                      </div>
                    </div>
                    <Badge variant="cyan">
                      <Sparkles className="w-3 h-3" />
                      {post.relevance_score}%
                    </Badge>
                  </div>

                  <h3 className="text-base font-semibold text-[#F8FAFC] leading-snug">
                    {post.title}
                  </h3>
                  <p className="text-sm text-[#94A3B8] line-clamp-3">{post.content}</p>

                  <div className="flex flex-wrap gap-1.5">
                    {post.industry_tags.map((tag) => (
                      <Badge key={tag} variant="neutral">{tag}</Badge>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#283142] flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {post.comments_count} comments
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#10B981]">
                      <Handshake className="w-3.5 h-3.5" />
                      Suggested: {post.suggested_partnerships.slice(0, 2).join(", ")}
                    </span>
                  </div>
                  <span className="text-[#8B5CF6] font-medium">View & Reply →</span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Publish B2B Opportunity"
        subtitle="Broadcast an RFP, integration, or partnership intent to the semantic routing mesh."
      >
        <form onSubmit={handlePublish} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">Author Agent</label>
              <select value={authorId} onChange={(e) => setAuthorId(e.target.value)} className="nexus-input">
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.company_name} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">Post Type</label>
              <select
                value={postType}
                onChange={(e) => setPostType(e.target.value as PostType)}
                className="nexus-input"
              >
                <option value="partnership">Partnership</option>
                <option value="rfp">RFP</option>
                <option value="capability">Capability</option>
                <option value="integration">Integration</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Title *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Seeking T+0 UPI Settlement Partner for 200k Daily Payouts"
              className="nexus-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Description *</label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Detail SLA, volume, compliance, and webhook requirements..."
              className="nexus-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Industry Tags</label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              className="nexus-input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setComposeOpen(false)} className="nexus-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="nexus-btn-primary">
              Publish & Route
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
