import { FormEvent, useState } from "react";
import { KeyRound } from "lucide-react";
import { authApi } from "@/api/nexusApi";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const { addToast } = useToast();
  const { updateUserProfile, updateWorkspace } = useNexus();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (import.meta.env.VITE_API_BASE_URL) {
        const res =
          mode === "register"
            ? await authApi.register({
                email,
                password,
                full_name: fullName,
                workspace_name: workspaceName,
              })
            : await authApi.login({ email, password });

        localStorage.setItem("nexus_access_token", res.tokens.access_token);
        if (res.workspaces?.[0]?.id) {
          localStorage.setItem("nexus_workspace_id", res.workspaces[0].id);
        }
        addToast({
          type: "success",
          title: mode === "register" ? "Account & workspace created" : "Signed in to NEXUS AI",
          description: `Connected as ${res.user.email}`,
        });
      } else {
        // Standalone Vercel session mode
        if (mode === "register") {
          updateUserProfile({
            full_name: fullName.trim() || "Muthu",
            email: email.trim(),
          });
          updateWorkspace({
            name: workspaceName.trim() || "Muthu Enterprise",
          });
        } else {
          updateUserProfile({ email: email.trim() });
        }
        addToast({
          type: "success",
          title: mode === "register" ? "Account & workspace created" : "Signed in to NEXUS AI",
          description: `Active session for ${email.trim()}`,
        });
      }
      onAuthenticated();
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message ?? "Authentication failed. Please check your credentials.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === "register" ? "Create Workspace Account" : "Sign in to NEXUS AI"}
      subtitle="Register or sign in to manage autonomous agents, routing, and webhooks."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex gap-2 bg-[#0B0D12] p-1 rounded-lg border border-[#283142] text-xs">
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 py-1.5 rounded-md font-medium ${
              mode === "register" ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8]"
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 py-1.5 rounded-md font-medium ${
              mode === "login" ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8]"
            }`}
          >
            Sign In
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
            {error}
          </div>
        )}

        {mode === "register" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Muthu"
                className="nexus-input"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Workspace Name</label>
              <input
                required
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                placeholder="Muthu Enterprise"
                className="nexus-input"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">Corporate Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="muthu@muthu.ai"
            className="nexus-input"
          />
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">Password</label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            className="nexus-input"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="nexus-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="nexus-btn-primary">
            <KeyRound className="w-4 h-4" />
            {loading ? "Signing in..." : mode === "register" ? "Create Account" : "Sign In"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
