export interface Alias {
  id: string;
  alias_code: string;
  alias_email: string;
  destination_email: string;
  active: boolean;
  label: string | null;
  display_name: string | null;
  display_name_pending: string | null;
  display_name_pending_since: string | null;
  created_at: string;
}

export interface AvailableDomain {
  domain: string;
  type: "system" | "custom";
  is_default: boolean;
}

export interface Destination {
  id: string | null;
  email: string;
  verified: boolean;
  is_primary: boolean;
  created_at: string | null;
}

export interface SendEmailResponse {
  success: boolean;
  message_id?: string;
  message: string;
}

export interface Domain {
  id: string;
  domain_name: string;
  verified: boolean;
  verification_token: string;
  txt_verified: boolean;
  mx_verified: boolean;
  spf_verified: boolean;
  dkim_verified: boolean;
  dmarc_verified: boolean;
  mail_from_verified: boolean;
  /** Whether catch-all is enabled: any address at this domain auto-creates an
   * alias on first inbound email. Premium + verified domains only. */
  catch_all: boolean;
  /** The inbox catch-all aliases forward to (null when catch-all is off). */
  catch_all_destination: string | null;
  alias_count: number;
  /** Of alias_count, how many were auto-created by catch-all. */
  auto_created_alias_count: number;
  created_at: string;
  required_dns_records: DnsRecord[];
}

export interface CatchAllDisableResult {
  /** Number of active, auto-created aliases that were disabled. */
  disabled: number;
}

export interface DnsRecord {
  type: string;
  name: string;
  value: string;
  priority?: number;
}

export interface DashboardStats {
  total_aliases: number;
  active_aliases: number;
  emails_forwarded: number;
  emails_blocked: number;
  exposure_alerts: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  per_page: number;
  pages: number;
}

export interface EmailLog {
  id: string;
  alias_id: string;
  alias_email?: string;
  sender_email: string;
  recipient_email?: string;
  subject: string | null;
  received_at: string;
  direction: "inbound" | "outbound";
  status: string;
  block_reason: string | null;
}

export interface ExposureEvent {
  id: string;
  alias_id: string;
  alias_email?: string;
  sender_domain: string;
  risk_score: number;
  detected_at: string;
}

export interface CreateAliasOptions {
  alias_type?: "random" | "custom" | "tagged";
  label?: string;
  domain?: string;
  destination_email?: string;
  custom_code?: string;
  tag?: string;
  /** Premium-only. Sender label on outbound mail ("Name <addr>"). Set on
   * creation activates immediately; subsequent edits go through the
   * dedicated /display-name endpoint with a 24h cooldown. */
  display_name?: string;
}

export interface UpdateAliasOptions {
  active?: boolean;
  label?: string;
}

export interface ClientOptions {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface DeletedAlias {
  id: string;
  alias_email: string;
  label: string | null;
  deleted_at: string;
  expires_at: string;
}

export interface ImportAliasesOptions {
  /** Text of a CSV or JSON file (e.g. a SimpleLogin or addy.io export). */
  content: string;
  /** Inbox for rows without a valid destination. Defaults to the account email. */
  default_destination?: string;
  /** true (default): preview only. false: create the aliases. */
  dry_run?: boolean;
}

export interface ImportAliasesResult {
  rows: number;
  to_create: number;
  skipped: number;
  created: number;
  dry_run: boolean;
  items: Array<{
    address: string;
    action: "create" | "skip";
    reason: string | null;
    destination?: string;
    note?: string | null;
  }>;
}

export interface AliasContact {
  email: string;
  last_received_at: string | null;
}

export interface DomainPrefix {
  id: string;
  domain_id: string;
  prefix: string;
  destination_email: string;
  extra_destinations: string[] | null;
  active: boolean;
  created_at: string | null;
}

export interface SenderFilter {
  id: string;
  pattern: string;
  list_type: "allow" | "block";
  alias_id: string | null;
  alias_email: string | null;
  created_at: string;
}

export interface SenderFilterList {
  allow: SenderFilter[];
  block: SenderFilter[];
}

export interface RuleCondition {
  field: "sender" | "subject" | "alias";
  op: "contains" | "equals" | "starts_with" | "ends_with";
  value: string;
}

export interface RuleAction {
  type: "block" | "forward_to" | "subject_prefix" | "webhook";
  value?: string;
}

export interface RuleInput {
  name: string;
  active?: boolean;
  match_mode?: "all" | "any";
  conditions: RuleCondition[];
  actions: RuleAction[];
}

export interface Rule {
  id: string;
  name: string;
  active: boolean;
  position: number;
  match_mode: "all" | "any";
  conditions: RuleCondition[];
  actions: RuleAction[];
  webhook_secret: string;
  applied_count: number;
  last_applied_at: string | null;
  last_webhook_status: string | null;
  last_webhook_at: string | null;
}

export interface WebhookTestResult {
  results: Array<{ url: string; result: string }>;
}

export interface EmailLogDetail extends EmailLog {
  held_until?: string | null;
  failure_reason?: string | null;
  copy_until?: string | null;
  trackers_removed?: Record<string, unknown> | null;
}

