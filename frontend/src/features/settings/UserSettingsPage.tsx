import { FormEvent, useState } from "react";
import { NavLink } from "react-router-dom";
import { ShieldCheck, User } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { useNexus } from "@/store/nexusStore";

export function UserSettingsPage() {
  const { userProfile, updateUserProfile } = useNexus();
  const { addToast } = useToast();

  const [fullName, setFullName] = useState(userProfile.full_name);
  const [title, setTitle] = useState(userProfile.title);
  const [timezone, setTimezone] = useState(userProfile.timezone);
  const [twoFactor, setTwoFactor] = useState(userProfile.two_factor_enabled);
  const [emailDigest, setEmailDigest] = useState(userProfile.email_digest);
  const [webhookAlerts, setWebhookAlerts] = useState(userProfile.webhook_alerts);
  const [error, setError] = useState("");

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    setError("");
    updateUserProfile({
      full_name: fullName.trim(),
      title: title.trim(),
      timezone,
      two_factor_enabled: twoFactor,
      email_digest: emailDigest,
      webhook_alerts: webhookAlerts,
    });
    addToast({ type: "success", title: "User profile updated" });
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC]">User Settings</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Operator profile, MFA security, and alert preferences.
          </p>
        </div>
        <div className="flex gap-2 bg-[#151A24] p-1 rounded-lg border border-[#283142] text-xs">
          <NavLink
            to="/settings/workspace"
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-md font-medium ${
                isActive ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8]"
              }`
            }
          >
            Workspace
          </NavLink>
          <NavLink
            to="/settings/user"
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-md font-medium ${
                isActive ? "bg-[#1A2130] text-[#F8FAFC]" : "text-[#94A3B8]"
              }`
            }
          >
            User Profile
          </NavLink>
        </div>
      </div>

      <form onSubmit={handleSave} className="nexus-card p-6 space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
          <User className="w-4 h-4 text-[#8B5CF6]" />
          Operator Identity
        </div>
        {error && <p className="text-xs text-[#EF4444]">{error}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Full Name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="nexus-input" />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Corporate Email</label>
            <input value={userProfile.email} disabled className="nexus-input opacity-60 cursor-not-allowed" />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Role / Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="nexus-input" />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Timezone</label>
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="nexus-input">
              <option>Asia/Kolkata (IST)</option>
              <option>UTC</option>
              <option>America/New_York (EST)</option>
              <option>Europe/London (GMT)</option>
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-[#283142] space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
            <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            Security & Alert Preferences
          </div>
          {[
            { label: "Enforce hardware/TOTP Two-Factor Authentication", checked: twoFactor, set: setTwoFactor },
            { label: "Daily executive routing & partnership digest", checked: emailDigest, set: setEmailDigest },
            { label: "Immediate alerts on webhook delivery failures", checked: webhookAlerts, set: setWebhookAlerts },
          ].map((item) => (
            <label key={item.label} className="flex items-center gap-2.5 text-sm text-[#F8FAFC] cursor-pointer">
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.set(e.target.checked)}
                className="rounded border-[#283142] bg-[#0B0D12] text-[#8B5CF6] focus:ring-[#8B5CF6]"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" className="nexus-btn-primary">Save Preferences</button>
        </div>
      </form>
    </div>
  );
}
