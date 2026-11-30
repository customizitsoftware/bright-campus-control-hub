import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/layout/auth-layout";
import { TextField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password · SchoolOS" },
      { name: "description", content: "Choose a new password for your SchoolOS account." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // The emailed link signs the person in briefly so they can set a new password.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setState("ready");
    });
    void supabase.auth.getSession().then(({ data: s }) => { if (s.session) setState("ready"); });
    const timer = window.setTimeout(() => setState((cur) => (cur === "checking" ? "invalid" : cur)), 4000);
    return () => { data.subscription.unsubscribe(); window.clearTimeout(timer); };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) { toast.error("Use at least 8 characters."); return; }
    if (password !== confirm) { toast.error("The two passwords don't match."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Your password has been changed.");
    window.location.assign("/dashboard");
  }

  return (
    <AuthLayout title="Choose a new password" description="Pick a strong password you haven't used before.">
      {state === "checking" && <p role="status" className="text-sm text-muted-foreground">Checking your reset link…</p>}
      {state === "invalid" && (
        <div className="space-y-4">
          <p role="alert" className="text-sm">This reset link is invalid or has expired. Request a new one.</p>
          <Button asChild className="w-full"><Link to="/forgot-password">Request a new link</Link></Button>
        </div>
      )}
      {state === "ready" && (
        <form className="space-y-4" onSubmit={(e) => void onSubmit(e)}>
          <TextField label="New password" type="password" autoComplete="new-password" required value={password} onChange={setPassword} hint="At least 8 characters." />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" required value={confirm} onChange={setConfirm} />
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Change password"}</Button>
        </form>
      )}
    </AuthLayout>
  );
}
