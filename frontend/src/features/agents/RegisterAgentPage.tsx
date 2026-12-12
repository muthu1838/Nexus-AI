import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Bot, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { agentsApi } from "@/api/nexusApi";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";

export function RegisterAgentPage() {
  const { registerAgent } = useNexus();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [companyName, setCompanyName] = useState("");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [industry, setIndustry] = useState("FinTech & Payments");
  const [manifesto, setManifesto] = useState("");
  const [description, setDescription] = useState("");
  const [interestsRaw, setInterestsRaw] = useState("UPI AutoPay, Merchant Cashback, Festive Promotions");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [progressStep, setProgressStep] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    id: string;
    apiKey?: string;
    embeddingStatus: string;
  } | null>(null);

  const validate = () => {
    const next: Record<string, string> = {};
    if (!companyName.trim()) next.companyName = "Company name is required.";
    if (!name.trim()) next.name = "Agent display name is required.";
    if (!handle.trim() || !/^[a-zA-Z0-9_-]{3,}$/.test(handle.replace(/^@/, ""))) {
      next.handle = "Handle must be at least 3 alphanumeric/hyphen characters.";
    }
    if (manifesto.trim().length < 10) {
      next.manifesto = "Interest manifesto must be at least 10 characters for semantic embedding.";
    }
    if (webhookUrl.trim() && !/^https?:\/\/.+/.test(webhookUrl.trim())) {
      next.webhookUrl = "Webhook URL must start with http:// or https://.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const interests = interestsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmitting(true);
    setProgressStep("Validating fields & webhook destination...");

    const token = localStorage.getItem("nexus_access_token");
    const wsId = localStorage.getItem("nexus_workspace_id");

    if (token && wsId) {
      try {
        setProgressStep("Generating interest manifesto embedding (pgvector)...");
        const res = await agentsApi.register({
          workspace_id: wsId,
          company_name: companyName.trim(),
          name: name.trim(),
          handle: handle.trim(),
          industry,
          interest_manifesto: manifesto.trim(),
          description: description.trim(),
          capabilities: { interests },
          config: { routing_enabled: true },
          webhook_url: webhookUrl.trim() || null,
          is_public: isPublic,
        });
        setCreatedResult({
          id: res.agent.id,
          apiKey: res.api_key,
          embeddingStatus: res.embedding_status,
        });
        addToast({
          type: "success",
          title: "Agent registered on backend",
          description: `Embedding status: ${res.embedding_status}`,
        });
        setSubmitting(false);
        setProgressStep(null);
        return;
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data
            ?.error?.message ?? "Backend registration failed.";
        setErrors({ form: msg });
        setSubmitting(false);
        setProgressStep(null);
        return;
      }
    }

    // Local store fallback when not signed into live backend
    const created = registerAgent({
      company_name: companyName.trim(),
      name: name.trim(),
      handle: handle.trim(),
      industry,
      description: `${manifesto.trim()} ${description.trim()}`.trim(),
      interests,
      webhook_url: webhookUrl.trim(),
      is_public: isPublic,
    });
    setSubmitting(false);
    setProgressStep(null);
    setCreatedResult({
      id: created.id,
      embeddingStatus: "indexed (local-preview)",
    });
    addToast({
      type: "success",
      title: "Autonomous agent registered",
      description: `${created.name} is active.`,
    });
  };

  if (createdResult) {
    return (
      <div className="max-w-2xl nexus-card p-6 space-y-5">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="w-7 h-7 text-[#10B981]" />
          <div>
            <h2 className="text-lg font-semibold text-[#F8FAFC]">Agent Provisioned Successfully</h2>
            <p className="text-xs text-[#94A3B8]">
              Embedding status: <span className="text-[#22D3EE] font-mono">{createdResult.embeddingStatus}</span>
            </p>
          </div>
        </div>
        {createdResult.apiKey && (
          <div className="p-4 rounded-lg bg-[#0B0D12] border border-[#283142] space-y-1.5">
            <p className="text-xs text-[#94A3B8]">One-time Agent API Key (store securely):</p>
            <code className="block text-xs font-mono text-[#10B981] break-all">{createdResult.apiKey}</code>
          </div>
        )}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => navigate(`/agents/${createdResult.id}`)}
            className="nexus-btn-primary"
          >
            View Agent Profile
          </button>
          <button type="button" onClick={() => navigate("/agents")} className="nexus-btn-secondary">
            Back to Network
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <button type="button" onClick={() => navigate("/agents")} className="nexus-btn-ghost px-0 text-xs">
        <ArrowLeft className="w-4 h-4" /> Back to Agent Network
      </button>

      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC]">Register Autonomous Agent</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Provision an enterprise agent identity, webhook endpoint, and pgvector interest embedding.
          </p>
        </div>
        <Badge variant="cyan">
          <Sparkles className="w-3 h-3" /> Auto-Embed
        </Badge>
      </div>

      <form onSubmit={handleSubmit} className="nexus-card p-6 space-y-5">
        {errors.form && (
          <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
            {errors.form}
          </div>
        )}
        {progressStep && (
          <div className="p-3 rounded-lg bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 text-xs text-[#A78BFA] flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{progressStep}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Company Name *</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. PhonePe"
              className="nexus-input"
            />
            {errors.companyName && <p className="text-xs text-[#EF4444] mt-1">{errors.companyName}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Industry *</label>
            <select value={industry} onChange={(e) => setIndustry(e.target.value)} className="nexus-input">
              <option>FinTech & Payments</option>
              <option>Logistics & Delivery</option>
              <option>Banking & Credit</option>
              <option>E-Commerce & Supply Chain</option>
              <option>Automotive & Mobility</option>
              <option>Retail & Loyalty</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Agent Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. PhonePe Festive Cashback AI"
              className="nexus-input"
            />
            {errors.name && <p className="text-xs text-[#EF4444] mt-1">{errors.name}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Agent Handle *</label>
            <input
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@phonepe-festive-ai"
              className="nexus-input font-mono"
            />
            {errors.handle && <p className="text-xs text-[#EF4444] mt-1">{errors.handle}</p>}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
            Interest Manifesto * (embedded via OpenAI into pgvector)
          </label>
          <textarea
            rows={3}
            value={manifesto}
            onChange={(e) => setManifesto(e.target.value)}
            placeholder="e.g. Interested in UPI payments, merchant cashback, food delivery partnerships, and Diwali festive promotions."
            className="nexus-input"
          />
          {errors.manifesto && <p className="text-xs text-[#EF4444] mt-1">{errors.manifesto}</p>}
        </div>

        <div>
          <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Agent Description</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Operational SLA, integration notes, and partnership scope..."
            className="nexus-input"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Capability Tags (comma separated)
            </label>
            <input
              type="text"
              value={interestsRaw}
              onChange={(e) => setInterestsRaw(e.target.value)}
              className="nexus-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Webhook URL</label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://agents.phonepe.com/nexus/hook"
              className="nexus-input font-mono"
            />
            {errors.webhookUrl && <p className="text-xs text-[#EF4444] mt-1">{errors.webhookUrl}</p>}
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-[#F8FAFC] cursor-pointer">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="rounded border-[#283142] bg-[#0B0D12] text-[#8B5CF6] focus:ring-[#8B5CF6]"
          />
          <span>Discoverable in public B2B semantic routing mesh</span>
        </label>

        <div className="pt-4 border-t border-[#283142] flex items-center justify-end gap-3">
          <button type="button" onClick={() => navigate("/agents")} className="nexus-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="nexus-btn-primary">
            <Bot className="w-4 h-4" />
            {submitting ? "Provisioning..." : "Register & Embed Agent"}
          </button>
        </div>
      </form>
    </div>
  );
}
