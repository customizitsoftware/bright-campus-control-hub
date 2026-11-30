import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/layout/auth-layout";
import { TextField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { rpc, errorText } from "@/lib/rpc";

export const Route = createFileRoute("/accept-invite")({
  validateSearch: (s: Record<string, unknown>): { token?: string } =>
    typeof s["token"] === "string" && /^[0-9a-f-]{36}$/i.test(s["token"]) ? { token: s["token"] } : {},
  head: () => ({
    meta: [
      { title: "Join your school · SchoolOS" },
      { name: "description", content: "Accept your invitation to join a school on SchoolOS." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AcceptInvite,
});

type Preview = { invalid?: boolean; school_name?: string; role?: string; email?: string; expired?: boolean; used?: boolean };
const roleLabel = (r?: string) => (r ? r.replace(/_/g, " ") : "team member");

function AcceptInvite() {
  const { token } = Route.useSearch();
  const preview = useQuery({
    queryKey: ["invite-preview", token],
    enabled: !!token,
    queryFn: () => rpc<Preview>("get_invitation_preview", { _token: token }),
  });
  const [sessionEmail, setSessionEmail] = useState<string | null | undefined>(undefined);
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSessionEmail(data.session?.user.email ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSessionEmail(session?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  async function accept() {
    await rpc("accept_school_invitation", { _token: token });
    toast.success("Welcome! You've joined the school.");
    window.location.assign("/dashboard");
  }

  async function onAuth(e: FormEvent) {
    e.preventDefault();
    const invited = preview.data?.email;
    if (!invited) return;
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: invited, password, options: { data: { full_name: fullName.trim() } } });
        if (error) throw new Error(error.message);
        if (!data.session) { setNotice("We sent a confirmation link to your email. Confirm your account, then open this invitation link again."); return; }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: invited, password });
        if (error) throw new Error(error.message);
      }
      await accept();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const wrap = (children: ReactNode, title = "Join your school", description = "You've been invited to a SchoolOS workspace.") => (
    <AuthLayout title={title} description={description}>{children}</AuthLayout>
  );

  if (!token) return wrap(<p role="alert" className="text-sm">This invitation link is incomplete. Open the full link you were sent.</p>);
  if (preview.isPending || sessionEmail === undefined) return wrap(<p role="status" className="text-sm text-muted-foreground">Checking your invitation…</p>);
  if (preview.isError) return wrap(<p role="alert" className="text-sm text-destructive">{errorText(preview.error)}</p>);

  const p = preview.data;
  if (p.invalid) return wrap(<p role="alert" className="text-sm">This invitation link isn't valid. Ask your school administrator to send a new one.</p>);
  if (p.used) return wrap(<p role="alert" className="text-sm">This invitation has already been used. If that was you, sign in to open your school.</p>, "Invitation already used");
  if (p.expired) return wrap(<p role="alert" className="text-sm">This invitation has expired. Ask your school administrator to send a new one.</p>, "Invitation expired");

  const heading = `Join ${p.school_name ?? "the school"}`;
  const sub = `You've been invited as ${roleLabel(p.role)}.`;

  if (sessionEmail) {
    const matches = sessionEmail.toLowerCase() === (p.email ?? "").toLowerCase();
    return wrap(
      matches ? (
        <div className="space-y-4">
          <p className="text-sm">You're signed in as <strong>{sessionEmail}</strong>.</p>
          <Button className="w-full" disabled={busy} onClick={() => { setBusy(true); accept().catch((err) => { toast.error(errorText(err)); setBusy(false); }); }}>{busy ? "Joining…" : `Join ${p.school_name ?? "school"}`}</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p role="alert" className="text-sm">This invitation was sent to <strong>{p.email}</strong>, but you're signed in as <strong>{sessionEmail}</strong>.</p>
          <Button variant="outline" className="w-full" onClick={() => void supabase.auth.signOut()}>Sign out and continue</Button>
        </div>
      ),
      heading, sub,
    );
  }

  return wrap(
    <form className="space-y-4" onSubmit={(e) => void onAuth(e)}>
      <p className="text-sm">Invitation for <strong>{p.email}</strong></p>
      {mode === "signup" && <TextField label="Your full name" autoComplete="name" required value={fullName} onChange={setFullName} />}
      <TextField label={mode === "signup" ? "Choose a password" : "Password"} type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required value={password} onChange={setPassword} hint={mode === "signup" ? "At least 8 characters." : undefined} />
      {notice && <p role="status" className="rounded-lg border border-border bg-card p-3 text-sm">{notice}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account and join" : "Sign in and join"}</Button>
      <p className="text-center text-sm text-muted-foreground">
        {mode === "signup" ? "Already have a SchoolOS account? " : "New to SchoolOS? "}
        <button type="button" className="text-primary hover:underline" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setNotice(null); }}>{mode === "signup" ? "Sign in instead" : "Create an account"}</button>
      </p>
    </form>,
    heading, sub,
  );
}
