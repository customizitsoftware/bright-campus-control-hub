import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { TextField, SelectField } from "@/components/common/form-field";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { rpc, errorText } from "@/lib/rpc";
import { dateTime } from "@/lib/backend-model";
import { useSchool } from "@/components/layout/school-context";

export const Route = createFileRoute("/_console/staff")({
  head: () => ({
    meta: [
      { title: "Staff & Access · SchoolOS" },
      { name: "description", content: "Invite staff to your school's workspace and manage their roles and access." },
      { property: "og:title", content: "Staff & Access · SchoolOS" },
      { property: "og:description", content: "Invite staff and manage roles and access." },
    ],
  }),
  component: StaffPage,
});

const ROLES = [
  { value: "school_admin", label: "School admin" },
  { value: "principal", label: "Principal" },
  { value: "registrar", label: "Registrar" },
  { value: "accountant", label: "Accountant" },
  { value: "teacher", label: "Teacher" },
  { value: "staff", label: "Other staff" },
];
const roleLabel = (r: string) => ROLES.find((x) => x.value === r)?.label ?? r.replace(/_/g, " ");

type Member = { id: string; user_id: string; email: string; full_name: string | null; role: string; status: string; created_at: string; is_you: boolean };
type Invite = { id: string; email: string; role: string; token: string; expires_at: string; created_at: string; expired: boolean };
type Team = { members: Member[]; invitations: Invite[] };

const inviteLink = (token: string) => `${window.location.origin}/accept-invite?token=${token}`;
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toast.success("Link copied."); }
  catch { toast.error("Couldn't copy. Select the link and copy it manually."); }
}
function Head({ children }: { children?: ReactNode }) {
  return <div className="space-y-6"><PageHeader title="Staff & Access" description="Invite your team and control who can do what." breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "Staff" }]} />{children}</div>;
}

function StaffPage() {
  const workspace = useSchool();
  const selected = workspace.selected;
  if (!selected) return <Head><p className="text-sm text-muted-foreground">You aren't a member of a school yet.</p></Head>;
  if (selected.role !== "school_admin") {
    return <Head><p role="alert" className="rounded-lg border border-border bg-card p-4 text-sm">Staff access is managed by your school administrator. Ask them if you need a different role.</p></Head>;
  }
  return <Head><Team schoolId={selected.school_id} /></Head>;
}

function Team({ schoolId }: { schoolId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["team", schoolId], queryFn: () => rpc<Team>("list_school_team", { _school_id: schoolId }) });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("teacher");
  const [busy, setBusy] = useState(false);
  const [newLink, setNewLink] = useState<string | null>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: ["team", schoolId] });
  async function run(done: string, fn: () => Promise<unknown>) {
    setBusy(true);
    try { await fn(); if (done) toast.success(done); await refresh(); return true; }
    catch (e) { toast.error(errorText(e)); return false; }
    finally { setBusy(false); }
  }
  async function invite(e: FormEvent) {
    e.preventDefault();
    setNewLink(null);
    const ok = await run("", async () => {
      const token = await rpc<string>("invite_staff", { _school_id: schoolId, _email: email.trim(), _role: role });
      setNewLink(inviteLink(token));
    });
    if (ok) { setEmail(""); toast.success("Invitation created. Copy the link and send it to them."); }
  }

  if (q.isPending) return <p role="status" className="text-sm text-muted-foreground">Loading your team…</p>;
  if (q.isError) return <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{errorText(q.error)}</p>;
  const { members, invitations } = q.data;

  return (
    <div className="space-y-8">
      <form onSubmit={(e) => void invite(e)} className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="text-lg font-semibold">Invite someone</h2>
        <p className="text-sm text-muted-foreground">We create a private link for the person. Send it to them by WhatsApp, SMS or email. It works only with the email address you enter and expires in 7 days.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Their email" type="email" required value={email} onChange={setEmail} />
          <SelectField label="Role" value={role} onChange={setRole} options={ROLES} />
        </div>
        <Button type="submit" disabled={busy || !email.trim()}>{busy ? "Creating…" : "Create invitation"}</Button>
        {newLink && (
          <div className="space-y-2 rounded-lg border border-success/30 bg-success-soft p-3">
            <p className="text-sm font-medium text-success">Invitation link ready</p>
            <p className="break-all text-xs">{newLink}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void copy(newLink)}><Copy aria-hidden /> Copy link</Button>
          </div>
        )}
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Pending invitations</h2>
        {invitations.length === 0 ? <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No pending invitations.</p> : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
            {invitations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0"><span className="block truncate font-medium">{i.email}</span><span className="block text-xs text-muted-foreground">{roleLabel(i.role)} · {i.expired ? "expired" : `expires ${dateTime(i.expires_at)}`}</span></span>
                <span className="flex items-center gap-2">
                  {i.expired ? <StatusBadge tone="danger">Expired</StatusBadge> : <Button size="sm" variant="outline" onClick={() => void copy(inviteLink(i.token))}><Copy aria-hidden /> Copy link</Button>}
                  <ConfirmDialog trigger={<Button size="sm" variant="ghost" disabled={busy}>Revoke</Button>} title="Revoke this invitation?" description={`The link sent to ${i.email} will stop working.`} confirmLabel="Revoke"
                    onConfirm={() => void run("Invitation revoked.", async () => { const { error } = await supabase.from("school_invitations").delete().eq("id", i.id); if (error) throw new Error(error.message); })} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your team ({members.filter((m) => m.status === "active").length} active)</h2>
        <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
          {members.map((m) => (
            <li key={m.id} className="space-y-3 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0"><span className="block truncate font-medium">{m.full_name || m.email}{m.is_you ? " (you)" : ""}</span>{m.full_name && <span className="block truncate text-xs text-muted-foreground">{m.email}</span>}</span>
                {m.status !== "active" && <StatusBadge tone="warning">{m.status}</StatusBadge>}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="w-44">
                  <Label className="sr-only" htmlFor={`role-${m.id}`}>Role for {m.email}</Label>
                  <Select value={m.role} disabled={m.is_you || busy} onValueChange={(v) => void run("Role updated.", () => rpc("set_member_access", { _member_id: m.id, _role: v, _status: m.status }))}>
                    <SelectTrigger id={`role-${m.id}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id={`active-${m.id}`} checked={m.status === "active"} disabled={m.is_you || busy}
                    onCheckedChange={(on) => void run(on ? "Access restored." : "Access removed.", () => rpc("set_member_access", { _member_id: m.id, _role: m.role, _status: on ? "active" : "disabled" }))} />
                  <Label htmlFor={`active-${m.id}`}>Has access</Label>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
