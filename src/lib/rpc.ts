import { supabase } from "@/integrations/supabase/client";

type RpcResult = { data: unknown; error: { message: string; code?: string } | null };
type RpcClient = { rpc: (fn: string, args?: Record<string, unknown>) => Promise<RpcResult> };

/**
 * Calls a database function by name. Permissions are enforced by the database itself
 * (row-level security and checks inside each function), never by this wrapper.
 */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (supabase as unknown as RpcClient).rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}

const MESSAGES: [string, string][] = [
  ["forbidden", "You don't have permission to do that."],
  ["not_authenticated", "Please sign in first."],
  ["limit_reached", "This would go over your plan's limit. Upgrade the plan to continue."],
  ["subscription_inactive", "The subscription isn't active, so changes are paused."],
  ["invalid_email", "Enter a valid email address."],
  ["already_member", "That person is already on your team."],
  ["wrong_account", "This invitation was sent to a different email address. Sign in with the invited email."],
  ["invitation_used", "This invitation has already been used."],
  ["invitation_expired", "This invitation has expired. Ask for a new one."],
  ["invalid_invitation", "This invitation link isn't valid."],
  ["cannot_change_own_access", "You can't change your own role or access."],
  ["last_admin", "Every school needs at least one active administrator."],
  ["user_not_found", "No account uses that email yet. They need to register first."],
  ["cannot_remove_self", "You can't remove yourself."],
  ["invalid_days", "Enter a valid number of days."],
  ["no_trial_found", "This school has no trial to extend."],
  ["invalid_plan", "That plan isn't available."],
  ["invalid_price", "That plan has no price for the chosen billing interval."],
  ["not_found", "We couldn't find that record."],
];

/** Turns a database or network error into a message a person can act on. */
export function errorText(err: unknown): string {
  const message = err instanceof Error ? err.message : typeof err === "string" ? err : "Something went wrong. Please try again.";
  const hit = MESSAGES.find(([code]) => message.includes(code));
  return hit ? hit[1] : message;
}
