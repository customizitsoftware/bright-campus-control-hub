import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { TextField, SelectField } from "@/components/common/form-field";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { rpc, errorText } from "@/lib/rpc";
import { formatMinor, dateTime } from "@/lib/backend-model";
import { useSchool } from "@/components/layout/school-context";

export const Route = createFileRoute("/_console/platform-admin")({
  head: () => ({
    meta: [
      { title: "Platform Admin · SchoolOS" },
      { name: "description", content: "Manage schools, subscription plans, payments and announcements. Platform administrators only." },
      { property: "og:title", content: "Platform Admin · SchoolOS" },
      { property: "og:description", content: "Manage schools, subscription plans, payments and announcements." },
    ],
  }),
  component: Page,
});

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */
type Tone = "neutral" | "success" | "warning" | "info" | "danger" | "pending";
const PAGE = 20;
const subTone = (s?: string | null): Tone => (s === "active" ? "success" : s === "trialing" ? "info" : s === "past_due" ? "warning" : s === "expired" || s === "cancelled" ? "danger" : "neutral");
const schoolTone = (s?: string | null): Tone => (s === "active" ? "success" : s === "pending_verification" ? "warning" : s === "suspended" ? "danger" : "neutral");
const payTone = (s?: string | null): Tone => (s === "succeeded" ? "success" : s === "failed" ? "danger" : s === "pending" ? "warning" : "neutral");
const label = (s?: string | null) => (s ? s.replace(/_/g, " ") : "—");
const toInt = (v: string, fallback = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : fallback; };
const naira0 = (minor: number) => `₦${Math.round(minor / 100).toLocaleString("en-NG")}`;

function Loading() { return <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading…</p>; }
function Failure({ error }: { error: unknown }) {
  return <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{errorText(error)}</p>;
}
function Empty({ children }: { children: ReactNode }) { return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{children}</p>; }
function Info({ label: l, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-xs text-muted-foreground">{l}</dt><dd className="break-words text-sm font-medium">{children}</dd></div>;
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-3"><h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>{children}</section>;
}
function Pager({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  const last = Math.max(0, Math.ceil(total / PAGE) - 1);
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
      <span>{total.toLocaleString("en-NG")} total</span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 0} onClick={() => onPage(page - 1)}>Previous</Button>
        <span>Page {page + 1} of {last + 1}</span>
        <Button variant="outline" size="sm" disabled={page >= last} onClick={() => onPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

function usePlans() {
  return useQuery({ queryKey: ["admin", "plans"], queryFn: async () => { const { data, error } = await supabase.from("plans").select("*").order("sort_order"); if (error) throw new Error(error.message); return data ?? []; } });
}
function usePrices() {
  return useQuery({ queryKey: ["admin", "prices"], queryFn: async () => { const { data, error } = await supabase.from("plan_prices").select("*"); if (error) throw new Error(error.message); return data ?? []; } });
}
function useFeatures() {
  return useQuery({ queryKey: ["admin", "features"], queryFn: async () => { const { data, error } = await supabase.from("features").select("*").order("sort_order"); if (error) throw new Error(error.message); return data ?? []; } });
}
function useEntitlements() {
  return useQuery({ queryKey: ["admin", "entitlements"], queryFn: async () => { const { data, error } = await supabase.from("plan_entitlements").select("*"); if (error) throw new Error(error.message); return data ?? []; } });
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */
type Metrics = {
  total_schools: number; pending_verification: number; active_subscribed: number; complimentary: number;
  on_trial: number; expired: number;
  mrr_minor_by_currency: Record<string, number>; arr_minor_by_currency: Record<string, number>;
  renewals_30d: number; churned_30d: number; churn_rate_30d: number; failed_payments_30d: number;
  revenue_by_plan_30d: { plan: string; currency: string; revenue_minor: number }[];
  trial_conversion_rate: number; feature_usage_this_month: Record<string, number>;
};
type RevenuePoint = { month: string; currency: string; revenue_minor: number; payments: number };

function Overview() {
  const metrics = useQuery({ queryKey: ["admin", "metrics"], queryFn: () => rpc<Metrics>("get_platform_metrics") });
  const revenue = useQuery({ queryKey: ["admin", "revenue"], queryFn: () => rpc<RevenuePoint[]>("admin_revenue_series", { _months: 6 }), retry: false });
  if (metrics.isPending) return <Loading />;
  if (metrics.isError) return <Failure error={metrics.error} />;
  const d = metrics.data;
  const ngn = (o: Record<string, number>) => formatMinor(o["NGN"] ?? 0);
  const pct = (v: number) => `${(Number(v) * 100).toFixed(1)}%`;
  const points = (revenue.data ?? []).filter((p) => p.currency === "NGN");
  const maxRev = Math.max(1, ...points.map((p) => p.revenue_minor));
  const usage = Object.entries(d.feature_usage_this_month ?? {});

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Registered schools" value={d.total_schools} hint={`${d.pending_verification} awaiting verification`} />
        <StatCard label="Paying schools" value={d.active_subscribed} hint={`${d.complimentary} on complimentary access`} />
        <StatCard label="On free trial" value={d.on_trial} />
        <StatCard label="Expired" value={d.expired} />
        <StatCard label="Monthly recurring revenue" value={ngn(d.mrr_minor_by_currency)} hint="Paying schools only" />
        <StatCard label="Annual recurring revenue" value={ngn(d.arr_minor_by_currency)} />
        <StatCard label="Trial conversion" value={pct(d.trial_conversion_rate)} hint="Trials that became paid" />
        <StatCard label="Churn (30 days)" value={pct(d.churn_rate_30d)} hint={`${d.churned_30d} lapsed or cancelled`} />
        <StatCard label="Renewals (30 days)" value={d.renewals_30d} />
        <StatCard label="Failed payments (30 days)" value={d.failed_payments_30d} />
      </div>

      <Section title="Revenue by month (NGN)">
        {revenue.isError ? <Empty>Revenue history is available to billing administrators.</Empty>
          : points.length === 0 ? <Empty>No payments have been recorded yet.</Empty>
          : (
            <div className="flex h-48 items-end gap-3 rounded-xl border border-border bg-card p-4 shadow-card" role="img" aria-label="Monthly revenue bar chart">
              {points.map((p) => (
                <div key={p.month} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1 text-center">
                  <span className="truncate text-[10px] text-muted-foreground">{naira0(p.revenue_minor)}</span>
                  <div className="rounded-t bg-primary/80" style={{ height: `${Math.max(4, Math.round((p.revenue_minor / maxRev) * 75))}%` }} />
                  <span className="text-[10px] text-muted-foreground">{p.month}</span>
                </div>
              ))}
            </div>
          )}
      </Section>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="Revenue by plan (30 days)">
          {d.revenue_by_plan_30d.length === 0 ? <Empty>No paid revenue in the last 30 days.</Empty> : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
              {d.revenue_by_plan_30d.map((r) => (
                <li key={`${r.plan}-${r.currency}`} className="flex items-center justify-between px-4 py-3 text-sm"><span>{r.plan}</span><span className="font-medium tabular-nums">{formatMinor(r.revenue_minor, r.currency)}</span></li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Feature usage this month">
          {usage.length === 0 ? <Empty>No usage has been recorded yet.</Empty> : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
              {usage.map(([k, v]) => <li key={k} className="flex items-center justify-between px-4 py-3 text-sm"><span>{label(k)}</span><span className="font-medium tabular-nums">{Number(v).toLocaleString("en-NG")}</span></li>)}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Schools                                                             */
/* ------------------------------------------------------------------ */
type SubSummary = {
  status: string; interval: string | null; current_period_end: string | null; trial_ends_at: string | null;
  grace_ends_at: string | null; cancel_at_period_end: boolean; provider: string | null; plan_code: string; plan_name: string;
};
type SchoolRow = {
  id: string; name: string; slug: string; status: string; country: string; contact_email: string; created_at: string;
  onboarding_completed: boolean; owner_email: string | null; members: number; subscription: SubSummary | null;
};
const periodInfo = (s: SubSummary | null) =>
  !s ? "No subscription"
    : s.status === "trialing" ? `Trial ends ${dateTime(s.trial_ends_at)}`
    : s.status === "active" ? `${s.provider === "complimentary" ? "Complimentary until" : "Renews"} ${dateTime(s.current_period_end)}`
    : s.status === "past_due" ? `Grace ends ${dateTime(s.grace_ends_at)}`
    : label(s.status);

function Schools() {
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["admin", "schools", applied, status, page],
    queryFn: () => rpc<{ total: number; rows: SchoolRow[] }>("admin_list_schools", { _search: applied || null, _status: status === "all" ? null : status, _limit: PAGE, _offset: page * PAGE }),
  });
  function submit(e: FormEvent) { e.preventDefault(); setPage(0); setApplied(search.trim()); }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1"><TextField label="Search schools" value={search} onChange={setSearch} placeholder="Name, address or email" /></div>
        <div className="sm:w-56"><SelectField label="Status" value={status} onChange={(v) => { setStatus(v); setPage(0); }} options={[
          { value: "all", label: "All schools" }, { value: "pending_verification", label: "Awaiting verification" },
          { value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }, { value: "closed", label: "Closed" },
        ]} /></div>
        <Button type="submit">Search</Button>
      </form>

      {q.isPending ? <Loading /> : q.isError ? <Failure error={q.error} /> : q.data.rows.length === 0 ? <Empty>No schools match.</Empty> : (
        <>
          <ul className="space-y-3">
            {q.data.rows.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => setOpenId(s.id)} className="w-full rounded-xl border border-border bg-card p-4 text-left shadow-card transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{s.name}</span>
                    <span className="flex flex-wrap gap-2">
                      <StatusBadge tone={schoolTone(s.status)}>{label(s.status)}</StatusBadge>
                      {s.subscription && <StatusBadge tone={subTone(s.subscription.status)}>{s.subscription.plan_name} · {label(s.subscription.status)}</StatusBadge>}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{s.slug} · {s.owner_email ?? s.contact_email} · {s.members} {s.members === 1 ? "member" : "members"} · registered {dateTime(s.created_at)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{periodInfo(s.subscription)}</p>
                </button>
              </li>
            ))}
          </ul>
          <Pager page={page} total={q.data.total} onPage={setPage} />
        </>
      )}

      <Sheet open={!!openId} onOpenChange={(o) => { if (!o) setOpenId(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>School details</SheetTitle>
            <SheetDescription>Review the school and manage its access.</SheetDescription>
          </SheetHeader>
          {openId && <SchoolDetail id={openId} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

type Detail = {
  school: { id: string; name: string; slug: string; status: string; contact_email: string; contact_phone: string | null; country: string; state: string | null; created_at: string; verified_at: string | null; onboarding_completed: boolean };
  access_mode: string; owner_email: string | null; campuses: number;
  subscriptions: { id: string; status: string; interval: string | null; current_period_end: string | null; trial_ends_at: string | null; grace_ends_at: string | null; cancel_at_period_end: boolean; provider: string | null; plan_code: string; plan_name: string }[];
  invoices: { id: string; number: string; status: string; currency: string; total_minor: number; due_at: string | null; paid_at: string | null; created_at: string }[];
  payments: { id: string; provider: string; provider_reference: string; status: string; amount_minor: number; currency: string; receipt_number: string | null; failure_reason: string | null; created_at: string }[];
  events: { event_type: string; from_status: string | null; to_status: string | null; created_at: string }[];
  members: { role: string; status: string; email: string; created_at: string }[];
  overrides: { feature_key: string; enabled: boolean; limit_value: number | null; is_unlimited: boolean; expires_at: string | null; reason: string | null }[];
};

function SchoolDetail({ id }: { id: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin", "school", id], queryFn: () => rpc<Detail>("admin_school_detail", { _school_id: id }) });
  const plans = usePlans();
  const features = useFeatures();
  const [busy, setBusy] = useState(false);
  const [grantPlan, setGrantPlan] = useState("");
  const [grantInterval, setGrantInterval] = useState("annual");
  const [grantDays, setGrantDays] = useState("365");
  const [grantReason, setGrantReason] = useState("");
  const [trialDays, setTrialDays] = useState("14");
  const [ovFeature, setOvFeature] = useState("");
  const [ovEnabled, setOvEnabled] = useState(true);
  const [ovUnlimited, setOvUnlimited] = useState(false);
  const [ovLimit, setOvLimit] = useState("");
  const [ovReason, setOvReason] = useState("");

  async function run(done: string, fn: () => Promise<unknown>) {
    setBusy(true);
    try { await fn(); toast.success(done); await qc.invalidateQueries({ queryKey: ["admin"] }); }
    catch (e) { toast.error(errorText(e)); }
    finally { setBusy(false); }
  }
  const setStatus = (status: string, done: string) => run(done, () => rpc("admin_set_school_status", { _school_id: id, _status: status, _note: null }));

  if (q.isPending) return <Loading />;
  if (q.isError) return <Failure error={q.error} />;
  const d = q.data;
  const s = d.school;
  const sub = d.subscriptions[0];
  const featureOptions = (features.data ?? []).map((f) => ({ value: f.key, label: f.name }));
  const selectedFeature = (features.data ?? []).find((f) => f.key === ovFeature);

  return (
    <div className="mt-6 space-y-8 pb-8">
      <div>
        <h2 className="text-xl font-semibold">{s.name}</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <StatusBadge tone={schoolTone(s.status)}>{label(s.status)}</StatusBadge>
          <StatusBadge tone={d.access_mode === "full" ? "success" : "warning"}>Access: {label(d.access_mode)}</StatusBadge>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4">
        <Info label="Address">{s.slug}</Info>
        <Info label="Owner">{d.owner_email ?? "—"}</Info>
        <Info label="School email">{s.contact_email}</Info>
        <Info label="Phone">{s.contact_phone ?? "—"}</Info>
        <Info label="Location">{[s.state, s.country].filter(Boolean).join(", ")}</Info>
        <Info label="Registered">{dateTime(s.created_at)}</Info>
        <Info label="Verified">{s.verified_at ? dateTime(s.verified_at) : "Not yet"}</Info>
        <Info label="Setup completed">{s.onboarding_completed ? "Yes" : "No"}</Info>
        <Info label="Campuses">{d.campuses}</Info>
        <Info label="Team members">{d.members.length}</Info>
      </dl>

      <Section title="Subscription">
        {!sub ? <Empty>No subscription yet.</Empty> : (
          <div className="space-y-2 rounded-xl border border-border bg-card p-4 text-sm shadow-card">
            <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{sub.plan_name}</span><StatusBadge tone={subTone(sub.status)}>{label(sub.status)}</StatusBadge>{sub.provider === "complimentary" && <StatusBadge tone="info">Complimentary</StatusBadge>}</div>
            <p className="text-muted-foreground">{label(sub.interval)} · {periodInfo(sub)}{sub.cancel_at_period_end ? " · cancels at period end" : ""}</p>
          </div>
        )}
      </Section>

      <Section title="Admin actions">
        <div className="flex flex-wrap gap-2">
          {s.status === "pending_verification" && <Button disabled={busy} onClick={() => void setStatus("active", "School verified and activated.")}>Verify and activate</Button>}
          {s.status === "active" && (
            <ConfirmDialog trigger={<Button variant="outline" disabled={busy}>Suspend school</Button>} title="Suspend this school?" description="The school's team will be blocked from the workspace until you reactivate it. Their data is kept." confirmLabel="Suspend" onConfirm={() => void setStatus("suspended", "School suspended.")} />
          )}
          {(s.status === "suspended" || s.status === "closed") && <Button disabled={busy} onClick={() => void setStatus("active", "School reactivated.")}>Reactivate school</Button>}
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-card">
          <p className="text-sm font-medium">Grant complimentary access</p>
          <p className="text-xs text-muted-foreground">Gives the school a free, fully active plan for a set number of days. It does not count as revenue.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label="Plan" value={grantPlan} onChange={setGrantPlan} options={(plans.data ?? []).map((p) => ({ value: p.code, label: p.name }))} />
            <SelectField label="Billing interval" value={grantInterval} onChange={setGrantInterval} options={[{ value: "monthly", label: "Monthly" }, { value: "annual", label: "Annual" }]} />
            <TextField label="Days" type="number" value={grantDays} onChange={setGrantDays} />
            <TextField label="Reason (optional)" value={grantReason} onChange={setGrantReason} placeholder="e.g. Pilot school" />
          </div>
          <Button disabled={busy || !grantPlan} onClick={() => void run("Complimentary access granted.", () => rpc("admin_grant_subscription", { _school_id: id, _plan_code: grantPlan, _interval: grantInterval, _days: toInt(grantDays, 0), _reason: grantReason.trim() || null }))}>Grant access</Button>
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-card">
          <p className="text-sm font-medium">Extend trial</p>
          <div className="flex items-end gap-3">
            <div className="w-28"><TextField label="Days" type="number" value={trialDays} onChange={setTrialDays} /></div>
            <Button variant="outline" disabled={busy} onClick={() => void run("Trial extended.", () => rpc("admin_extend_trial", { _school_id: id, _days: toInt(trialDays, 0), _reason: null }))}>Extend trial</Button>
          </div>
        </div>
      </Section>

      <Section title="Feature overrides">
        <p className="text-xs text-muted-foreground">Overrides replace the plan's setting for this school only.</p>
        {d.overrides.length === 0 ? <Empty>No overrides.</Empty> : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
            {d.overrides.map((o) => (
              <li key={o.feature_key} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>{(features.data ?? []).find((f) => f.key === o.feature_key)?.name ?? label(o.feature_key)} — {o.enabled ? (o.is_unlimited ? "Unlimited" : o.limit_value != null ? o.limit_value.toLocaleString("en-NG") : "Included") : "Off"}</span>
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run("Override removed.", async () => { const { error } = await supabase.from("school_entitlement_overrides").delete().eq("school_id", id).eq("feature_key", o.feature_key); if (error) throw new Error(error.message); })}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-card">
          <SelectField label="Feature" value={ovFeature} onChange={setOvFeature} options={featureOptions} />
          <div className="flex items-center gap-2"><Switch id="ov-enabled" checked={ovEnabled} onCheckedChange={setOvEnabled} /><Label htmlFor="ov-enabled">Feature is on</Label></div>
          {selectedFeature && selectedFeature.kind !== "boolean" && (
            <>
              <div className="flex items-center gap-2"><Switch id="ov-unl" checked={ovUnlimited} onCheckedChange={setOvUnlimited} /><Label htmlFor="ov-unl">Unlimited</Label></div>
              {!ovUnlimited && <TextField label={`Limit${selectedFeature.unit ? ` (${selectedFeature.unit})` : ""}`} type="number" value={ovLimit} onChange={setOvLimit} />}
            </>
          )}
          <TextField label="Reason (optional)" value={ovReason} onChange={setOvReason} />
          <Button disabled={busy || !ovFeature} onClick={() => void run("Override saved.", async () => {
            const boolean = selectedFeature?.kind === "boolean";
            const unlimited = !boolean && ovUnlimited;
            const limit = boolean || unlimited || ovLimit.trim() === "" ? null : Math.max(0, toInt(ovLimit, 0));
            const { error } = await supabase.from("school_entitlement_overrides").upsert({ school_id: id, feature_key: ovFeature, enabled: ovEnabled, is_unlimited: unlimited, limit_value: limit, reason: ovReason.trim() || null }, { onConflict: "school_id,feature_key" });
            if (error) throw new Error(error.message);
          })}>Save override</Button>
        </div>
      </Section>

      <Section title="Invoices">
        {d.invoices.length === 0 ? <Empty>No invoices.</Empty> : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
            {d.invoices.map((i) => <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span>{i.number}<span className="block text-xs text-muted-foreground">{dateTime(i.created_at)}</span></span><span className="flex items-center gap-2"><span className="tabular-nums">{formatMinor(i.total_minor, i.currency)}</span><StatusBadge tone={i.status === "paid" ? "success" : i.status === "open" ? "warning" : "neutral"}>{label(i.status)}</StatusBadge></span></li>)}
          </ul>
        )}
      </Section>

      <Section title="Payments">
        {d.payments.length === 0 ? <Empty>No payments.</Empty> : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
            {d.payments.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="min-w-0"><span className="block truncate">{p.provider_reference}</span><span className="block text-xs text-muted-foreground">{dateTime(p.created_at)}{p.failure_reason ? ` · ${p.failure_reason}` : ""}</span></span><span className="flex items-center gap-2"><span className="tabular-nums">{formatMinor(p.amount_minor, p.currency)}</span><StatusBadge tone={payTone(p.status)}>{label(p.status)}</StatusBadge></span></li>)}
          </ul>
        )}
      </Section>

      <Section title="Recent activity">
        {d.events.length === 0 ? <Empty>No activity yet.</Empty> : (
          <ul className="space-y-2 text-sm">
            {d.events.map((e, i) => <li key={`${e.created_at}-${i}`} className="flex justify-between gap-3"><span>{label(e.event_type)}</span><span className="text-xs text-muted-foreground">{dateTime(e.created_at)}</span></li>)}
          </ul>
        )}
      </Section>

      <Section title="Team">
        <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
          {d.members.map((m) => <li key={m.email} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="min-w-0 truncate">{m.email}</span><span className="flex gap-2"><StatusBadge>{label(m.role)}</StatusBadge>{m.status !== "active" && <StatusBadge tone="warning">{label(m.status)}</StatusBadge>}</span></li>)}
        </ul>
      </Section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Plans, prices, feature limits and lifecycle policy                  */
/* ------------------------------------------------------------------ */
function Plans() {
  const plans = usePlans();
  const prices = usePrices();
  const features = useFeatures();
  const ents = useEntitlements();
  const [editing, setEditing] = useState<Tables<"plans"> | "new" | null>(null);
  if (plans.isPending || prices.isPending || features.isPending || ents.isPending) return <Loading />;
  const err = plans.error ?? prices.error ?? features.error ?? ents.error;
  if (err) return <Failure error={err} />;
  const priceOf = (planId: string, interval: string) => (prices.data ?? []).find((p) => p.plan_id === planId && p.interval === interval && p.currency === "NGN");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">Prices are in naira. Changes apply to new invoices; current subscribers keep their paid period. Limits take effect immediately.</p>
        <Button onClick={() => setEditing("new")}>New plan</Button>
      </div>
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(plans.data ?? []).map((p) => {
          const m = priceOf(p.id, "monthly");
          const a = priceOf(p.id, "annual");
          return (
            <li key={p.id} className="rounded-xl border border-border bg-card p-5 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-semibold">{p.name}</h3>
                <span className="flex gap-1">{!p.is_active && <StatusBadge tone="danger">Inactive</StatusBadge>}{!p.is_public && <StatusBadge>Private</StatusBadge>}</span>
              </div>
              <p className="text-xs text-muted-foreground">{p.code} · tier {p.tier_rank} · {p.trial_days}-day trial</p>
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between"><dt>Monthly</dt><dd className="tabular-nums">{m ? formatMinor(m.amount_minor) : "Not set"}</dd></div>
                <div className="flex justify-between"><dt>Annual</dt><dd className="tabular-nums">{a ? formatMinor(a.amount_minor) : "Not set"}</dd></div>
              </dl>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => setEditing(p)}>Edit</Button>
            </li>
          );
        })}
      </ul>
      <PolicyCard />
      <Sheet open={editing !== null} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{editing === "new" ? "New plan" : "Edit plan"}</SheetTitle>
            <SheetDescription>Details, prices and feature limits.</SheetDescription>
          </SheetHeader>
          {editing !== null && (
            <PlanEditor key={editing === "new" ? "new" : editing.id} plan={editing === "new" ? null : editing}
              prices={prices.data ?? []} features={features.data ?? []} ents={ents.data ?? []} onDone={() => setEditing(null)} />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

type EntState = { enabled: boolean; unlimited: boolean; limit: string };

function PlanEditor({ plan, prices, features, ents, onDone }: {
  plan: Tables<"plans"> | null; prices: Tables<"plan_prices">[]; features: Tables<"features">[]; ents: Tables<"plan_entitlements">[]; onDone: () => void;
}) {
  const qc = useQueryClient();
  const toNaira = (p?: Tables<"plan_prices">) => (p ? String(p.amount_minor / 100) : "");
  const priceFor = (interval: string) => prices.find((p) => p.plan_id === plan?.id && p.interval === interval && p.currency === "NGN");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState(plan?.code ?? "");
  const [name, setName] = useState(plan?.name ?? "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [tier, setTier] = useState(String(plan?.tier_rank ?? 1));
  const [trial, setTrial] = useState(String(plan?.trial_days ?? 14));
  const [sort, setSort] = useState(String(plan?.sort_order ?? 0));
  const [isPublic, setIsPublic] = useState(plan?.is_public ?? true);
  const [isActive, setIsActive] = useState(plan?.is_active ?? true);
  const [monthly, setMonthly] = useState(toNaira(priceFor("monthly")));
  const [annual, setAnnual] = useState(toNaira(priceFor("annual")));
  const [st, setSt] = useState<Record<string, EntState>>(() =>
    Object.fromEntries(features.map((f) => {
      const e = ents.find((x) => x.plan_id === plan?.id && x.feature_key === f.key);
      return [f.key, { enabled: e?.enabled ?? false, unlimited: e?.is_unlimited ?? false, limit: e?.limit_value != null ? String(e.limit_value) : "" }] as const;
    })),
  );
  const ent = (key: string): EntState => st[key] ?? { enabled: false, unlimited: false, limit: "" };
  const patch = (key: string, change: Partial<EntState>) => setSt((s) => ({ ...s, [key]: { ...ent(key), ...change } }));

  async function save() {
    setBusy(true);
    try {
      const row = { name: name.trim(), description: description.trim() || null, tier_rank: toInt(tier, 0), trial_days: Math.max(0, toInt(trial, 0)), sort_order: toInt(sort, 0), is_public: isPublic, is_active: isActive };
      if (!row.name) throw new Error("Enter a plan name.");
      let planId = plan?.id;
      if (!planId) {
        if (!/^[a-z0-9_]+$/.test(code)) throw new Error("The plan code can only use lowercase letters, numbers and underscores.");
        const { data, error } = await supabase.from("plans").insert({ code, ...row }).select("id").single();
        if (error) throw new Error(error.message);
        planId = data.id;
      } else {
        const { error } = await supabase.from("plans").update(row).eq("id", planId);
        if (error) throw new Error(error.message);
      }
      for (const [interval, value] of [["monthly", monthly], ["annual", annual]] as const) {
        if (value.trim() === "") continue;
        const amount = Math.round(Number(value) * 100);
        if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter valid prices in naira.");
        const { error } = await supabase.from("plan_prices").upsert({ plan_id: planId, interval, currency: "NGN", amount_minor: amount, is_active: true }, { onConflict: "plan_id,interval,currency" });
        if (error) throw new Error(error.message);
      }
      const rows = features.map((f) => {
        const s = ent(f.key);
        const unlimited = f.kind !== "boolean" && s.unlimited;
        const limit = f.kind === "boolean" || unlimited || s.limit.trim() === "" ? null : Math.max(0, toInt(s.limit, 0));
        return { plan_id: planId as string, feature_key: f.key, enabled: s.enabled, is_unlimited: unlimited, limit_value: limit };
      });
      if (rows.length > 0) {
        const { error } = await supabase.from("plan_entitlements").upsert(rows, { onConflict: "plan_id,feature_key" });
        if (error) throw new Error(error.message);
      }
      toast.success("Plan saved.");
      await qc.invalidateQueries({ queryKey: ["admin"] });
      await qc.invalidateQueries({ queryKey: ["catalog"] });
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 space-y-8 pb-8">
      <Section title="Details">
        {!plan && <TextField label="Plan code" required value={code} onChange={setCode} hint="Lowercase letters, numbers and underscores. It cannot be changed later." />}
        <TextField label="Plan name" required value={name} onChange={setName} />
        <TextField label="Description" value={description} onChange={setDescription} />
        <div className="grid grid-cols-3 gap-3">
          <TextField label="Tier" type="number" value={tier} onChange={setTier} hint="Higher = bigger plan" />
          <TextField label="Trial days" type="number" value={trial} onChange={setTrial} />
          <TextField label="Sort order" type="number" value={sort} onChange={setSort} />
        </div>
        <div className="flex items-center gap-2"><Switch id="plan-public" checked={isPublic} onCheckedChange={setIsPublic} /><Label htmlFor="plan-public">Show on the public pricing page</Label></div>
        <div className="flex items-center gap-2"><Switch id="plan-active" checked={isActive} onCheckedChange={setIsActive} /><Label htmlFor="plan-active">Plan can be chosen</Label></div>
      </Section>

      <Section title="Prices (₦)">
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Monthly" type="number" value={monthly} onChange={setMonthly} placeholder="15000" />
          <TextField label="Annual" type="number" value={annual} onChange={setAnnual} placeholder="150000" />
        </div>
      </Section>

      <Section title="Features and limits">
        <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
          {features.map((f) => {
            const s = ent(f.key);
            return (
              <li key={f.key} className="space-y-2 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor={`ent-${f.key}`} className="font-medium">{f.name}</Label>
                  <Switch id={`ent-${f.key}`} checked={s.enabled} onCheckedChange={(v) => patch(f.key, { enabled: v })} />
                </div>
                {s.enabled && f.kind !== "boolean" && (
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2"><Switch id={`unl-${f.key}`} checked={s.unlimited} onCheckedChange={(v) => patch(f.key, { unlimited: v })} /><Label htmlFor={`unl-${f.key}`} className="text-sm">Unlimited</Label></div>
                    {!s.unlimited && <div className="w-40"><TextField label={f.unit ? `Limit (${f.unit})` : "Limit"} type="number" value={s.limit} onChange={(v) => patch(f.key, { limit: v })} /></div>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Section>

      <div className="flex gap-3">
        <Button disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save plan"}</Button>
        <Button variant="outline" disabled={busy} onClick={onDone}>Cancel</Button>
      </div>
    </div>
  );
}

function PolicyCard() {
  const q = useQuery({
    queryKey: ["admin", "policy"],
    queryFn: async () => { const { data, error } = await supabase.from("subscription_policy").select("*").maybeSingle(); if (error) throw new Error(error.message); return data; },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <Failure error={q.error} />;
  if (!q.data) return null;
  return <PolicyForm policy={q.data} />;
}

function PolicyForm({ policy }: { policy: Tables<"subscription_policy"> }) {
  const qc = useQueryClient();
  const [grace, setGrace] = useState(String(policy.grace_period_days));
  const [mode, setMode] = useState(policy.expired_access_mode);
  const [auto, setAuto] = useState(policy.trial_auto_approve);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const { error } = await supabase.from("subscription_policy").update({ grace_period_days: Math.max(0, toInt(grace, 7)), expired_access_mode: mode, trial_auto_approve: auto, updated_at: new Date().toISOString() }).eq("id", true);
      if (error) throw new Error(error.message);
      toast.success("Policy saved.");
      await qc.invalidateQueries({ queryKey: ["admin", "policy"] });
    } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <Section title="Subscription lifecycle policy">
      <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Grace period (days)" type="number" value={grace} onChange={setGrace} hint="Full access continues this long after a renewal is missed." />
          <SelectField label="After the grace period" value={mode} onChange={setMode} options={[{ value: "read_only", label: "View-only access" }, { value: "billing_only", label: "Billing page only" }]} />
        </div>
        <div className="flex items-center gap-2"><Switch id="auto-trial" checked={auto} onCheckedChange={setAuto} /><Label htmlFor="auto-trial">Approve free trials automatically</Label></div>
        <Button disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save policy"}</Button>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Payments                                                            */
/* ------------------------------------------------------------------ */
type PaymentRow = {
  id: string; provider: string; provider_reference: string; status: string; amount_minor: number; currency: string;
  receipt_number: string | null; failure_reason: string | null; created_at: string; school_id: string; school_name: string; invoice_number: string | null;
};

function Payments() {
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ["admin", "payments", status, page],
    queryFn: () => rpc<{ total: number; rows: PaymentRow[] }>("admin_list_payments", { _status: status === "all" ? null : status, _limit: PAGE, _offset: page * PAGE }),
  });
  return (
    <div className="space-y-4">
      <div className="sm:w-56"><SelectField label="Status" value={status} onChange={(v) => { setStatus(v); setPage(0); }} options={[
        { value: "all", label: "All payments" }, { value: "succeeded", label: "Succeeded" }, { value: "failed", label: "Failed" }, { value: "pending", label: "Pending" }, { value: "refunded", label: "Refunded" },
      ]} /></div>
      {q.isPending ? <Loading /> : q.isError ? <Failure error={q.error} /> : q.data.rows.length === 0 ? <Empty>No payments yet.</Empty> : (
        <>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
            {q.data.rows.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium">{p.school_name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{p.invoice_number ?? "No invoice"} · {p.provider} · {dateTime(p.created_at)}{p.failure_reason ? ` · ${p.failure_reason}` : ""}</span>
                </span>
                <span className="flex items-center gap-2"><span className="tabular-nums">{formatMinor(p.amount_minor, p.currency)}</span><StatusBadge tone={payTone(p.status)}>{label(p.status)}</StatusBadge></span>
              </li>
            ))}
          </ul>
          <Pager page={page} total={q.data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Announcements                                                       */
/* ------------------------------------------------------------------ */
function Announcements() {
  const workspace = useSchool();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin", "announcements"],
    queryFn: async () => { const { data, error } = await supabase.from("platform_announcements").select("*").order("created_at", { ascending: false }); if (error) throw new Error(error.message); return data ?? []; },
  });
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [severity, setSeverity] = useState("info");
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);

  async function run(done: string, fn: () => Promise<{ error: { message: string } | null }>) {
    setBusy(true);
    try { const { error } = await fn(); if (error) throw new Error(error.message); toast.success(done); await qc.invalidateQueries({ queryKey: ["admin", "announcements"] }); await qc.invalidateQueries({ queryKey: ["announcements"] }); return true; }
    catch (e) { toast.error(errorText(e)); return false; }
    finally { setBusy(false); }
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    const ok = await run("Announcement saved.", async () => supabase.from("platform_announcements").insert({ title: title.trim(), body: body.trim(), severity, is_published: publish, created_by: workspace.userId }));
    if (ok) { setTitle(""); setBody(""); }
  }

  return (
    <div className="space-y-8">
      <form onSubmit={(e) => void create(e)} className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card">
        <h3 className="font-semibold">New announcement</h3>
        <TextField label="Title" required value={title} onChange={setTitle} />
        <div className="space-y-1.5"><Label htmlFor="ann-body">Message</Label><Textarea id="ann-body" required value={body} onChange={(e) => setBody(e.target.value)} rows={3} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Importance" value={severity} onChange={setSeverity} options={[{ value: "info", label: "Information" }, { value: "warning", label: "Warning" }, { value: "critical", label: "Critical" }]} />
          <div className="flex items-end gap-2 pb-2"><Switch id="ann-pub" checked={publish} onCheckedChange={setPublish} /><Label htmlFor="ann-pub">Publish now (visible to every school)</Label></div>
        </div>
        <Button type="submit" disabled={busy || !title.trim() || !body.trim()}>Save announcement</Button>
      </form>

      {q.isPending ? <Loading /> : q.isError ? <Failure error={q.error} /> : (q.data ?? []).length === 0 ? <Empty>No announcements yet.</Empty> : (
        <ul className="space-y-3">
          {(q.data ?? []).map((a) => (
            <li key={a.id} className="rounded-xl border border-border bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-medium">{a.title}</p><p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{a.body}</p></div>
                <span className="flex gap-2"><StatusBadge tone={a.severity === "critical" ? "danger" : a.severity === "warning" ? "warning" : "info"}>{label(a.severity)}</StatusBadge><StatusBadge tone={a.is_published ? "success" : "neutral"}>{a.is_published ? "Published" : "Draft"}</StatusBadge></span>
              </div>
              <div className="mt-3 flex gap-2">
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(a.is_published ? "Announcement unpublished." : "Announcement published.", async () => supabase.from("platform_announcements").update({ is_published: !a.is_published }).eq("id", a.id))}>{a.is_published ? "Unpublish" : "Publish"}</Button>
                <ConfirmDialog trigger={<Button variant="ghost" size="sm" disabled={busy}>Delete</Button>} title="Delete this announcement?" description="It will disappear for every school and cannot be recovered." confirmLabel="Delete" onConfirm={() => void run("Announcement deleted.", async () => supabase.from("platform_announcements").delete().eq("id", a.id))} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Platform administrators                                             */
/* ------------------------------------------------------------------ */
type AdminRow = { user_id: string; role: string; email: string; created_at: string };

function Admins() {
  const workspace = useSchool();
  const qc = useQueryClient();
  const isSuper = useQuery({ queryKey: ["admin", "is-super"], queryFn: () => rpc<boolean>("is_super_admin") });
  const list = useQuery({ queryKey: ["admin", "admins"], queryFn: () => rpc<AdminRow[]>("admin_list_platform_admins"), enabled: isSuper.data === true });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("support");
  const [busy, setBusy] = useState(false);

  async function run(done: string, fn: () => Promise<unknown>) {
    setBusy(true);
    try { await fn(); toast.success(done); await qc.invalidateQueries({ queryKey: ["admin", "admins"] }); return true; }
    catch (e) { toast.error(errorText(e)); return false; }
    finally { setBusy(false); }
  }

  if (isSuper.isPending) return <Loading />;
  if (isSuper.isError) return <Failure error={isSuper.error} />;
  if (!isSuper.data) return <Empty>Only a super administrator can manage platform administrators.</Empty>;

  return (
    <div className="space-y-6">
      <form className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card" onSubmit={(e) => { e.preventDefault(); void run("Administrator saved.", () => rpc("admin_add_platform_admin", { _email: email.trim(), _role: role })).then((ok) => { if (ok) setEmail(""); }); }}>
        <h3 className="font-semibold">Add a platform administrator</h3>
        <p className="text-xs text-muted-foreground">The person must already have registered an account with this email.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Email" type="email" required value={email} onChange={setEmail} />
          <SelectField label="Role" value={role} onChange={setRole} options={[
            { value: "support", label: "Support (view only)" }, { value: "billing", label: "Billing (plans, payments, grants)" }, { value: "super_admin", label: "Super admin (everything)" },
          ]} />
        </div>
        <Button type="submit" disabled={busy || !email.trim()}>Save administrator</Button>
      </form>
      {list.isPending ? <Loading /> : list.isError ? <Failure error={list.error} /> : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
          {(list.data ?? []).map((a) => (
            <li key={a.user_id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 truncate">{a.email}</span>
              <span className="flex items-center gap-2">
                <StatusBadge tone={a.role === "super_admin" ? "info" : "neutral"}>{label(a.role)}</StatusBadge>
                {a.user_id !== workspace.userId && (
                  <ConfirmDialog trigger={<Button variant="ghost" size="sm" disabled={busy}>Remove</Button>} title="Remove this administrator?" description={`${a.email} will lose access to the platform console.`} confirmLabel="Remove" onConfirm={() => void run("Administrator removed.", () => rpc("admin_remove_platform_admin", { _user_id: a.user_id }))} />
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Audit log                                                           */
/* ------------------------------------------------------------------ */
function Audit() {
  const q = useQuery({
    queryKey: ["admin", "audit"],
    queryFn: async () => { const { data, error } = await supabase.from("platform_audit_log").select("*").order("created_at", { ascending: false }).limit(50); if (error) throw new Error(error.message); return data ?? []; },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <Failure error={q.error} />;
  if ((q.data ?? []).length === 0) return <Empty>No administrator actions have been recorded yet.</Empty>;
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
      {(q.data ?? []).map((a) => (
        <li key={a.id} className="px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{label(a.action)}</span><span className="text-xs text-muted-foreground">{dateTime(a.created_at)}</span></div>
          <p className="break-all text-xs text-muted-foreground">{a.target_type ?? "—"} {a.target_id ?? ""} {Object.keys(a.metadata ?? {}).length ? JSON.stringify(a.metadata) : ""}</p>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
function Page() {
  const workspace = useSchool();
  if (!workspace.isPlatformAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Platform Admin" description="Manage schools, plans, payments and announcements." breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "Platform Admin" }]} />
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">You don't have access to the platform console. Only SchoolOS platform administrators can open it.</p>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader title="Platform Admin" description="Run the SchoolOS business: schools, plans, payments and announcements." breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "Platform Admin" }]} />
      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="schools">Schools</TabsTrigger>
          <TabsTrigger value="plans">Plans</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="announcements">Announcements</TabsTrigger>
          <TabsTrigger value="admins">Admins</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>
        <TabsContent value="overview"><Overview /></TabsContent>
        <TabsContent value="schools"><Schools /></TabsContent>
        <TabsContent value="plans"><Plans /></TabsContent>
        <TabsContent value="payments"><Payments /></TabsContent>
        <TabsContent value="announcements"><Announcements /></TabsContent>
        <TabsContent value="admins"><Admins /></TabsContent>
        <TabsContent value="audit"><Audit /></TabsContent>
      </Tabs>
    </div>
  );
}
