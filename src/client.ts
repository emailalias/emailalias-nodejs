import {
  AuthenticationError,
  EmailAliasError,
  NotFoundError,
  RateLimitError,
} from "./errors";
import type {
  Alias,
  AliasContact,
  AvailableDomain,
  CatchAllDisableResult,
  ClientOptions,
  CreateAliasOptions,
  DashboardStats,
  DeletedAlias,
  Destination,
  Domain,
  DomainPrefix,
  EmailLog,
  EmailLogDetail,
  ExposureEvent,
  ImportAliasesOptions,
  ImportAliasesResult,
  PaginatedResponse,
  Rule,
  RuleInput,
  SendEmailResponse,
  SenderFilter,
  SenderFilterList,
  UpdateAliasOptions,
  WebhookTestResult,
} from "./types";

const DEFAULT_BASE_URL = "https://emailalias.io";

export class Client {
  private apiKey: string;
  private baseUrl: string;
  private timeoutMs: number;
  private fetchImpl: typeof fetch;

  constructor(opts: ClientOptions) {
    if (!opts.apiKey) throw new Error("apiKey is required");
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.timeoutMs = opts.timeoutMs ?? 30_000;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          Accept: "application/json",
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status === 204) {
      return undefined as T;
    }

    let payload: unknown;
    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      payload = await res.json().catch(() => ({ detail: "" }));
    } else {
      payload = { detail: await res.text() };
    }

    if (!res.ok) {
      const detail =
        payload && typeof payload === "object" && "detail" in payload
          ? (payload as { detail: unknown }).detail
          : JSON.stringify(payload);
      const message =
        typeof detail === "string" ? detail : JSON.stringify(detail);
      switch (res.status) {
        case 401:
          throw new AuthenticationError(message);
        case 404:
          throw new NotFoundError(message);
        case 429:
          throw new RateLimitError(message);
        default:
          throw new EmailAliasError(message, res.status);
      }
    }

    return payload as T;
  }

  // ── Aliases ───────────────────────────────────────────────────────────
  listAliases(): Promise<Alias[]> {
    return this.request("GET", "/api/aliases");
  }

  createAlias(opts: CreateAliasOptions = {}): Promise<Alias> {
    return this.request("POST", "/api/aliases", {
      alias_type: opts.alias_type ?? "random",
      ...opts,
    });
  }

  updateAlias(aliasId: string, opts: UpdateAliasOptions): Promise<Alias> {
    return this.request("PATCH", `/api/aliases/${aliasId}`, opts);
  }

  /**
   * Schedule a display-name change for an alias (Premium-only).
   *
   * Edits go through a 24-hour cooldown — the new value lands in
   * `display_name_pending` and promotes to `display_name` 24h after the
   * most recent edit. Capped at 3 edits per rolling 24h per alias. Pass
   * `null` (or empty string) to clear the name; clearing follows the same
   * cooldown.
   *
   * Brand-impersonation patterns (PayPal, Apple, banks, etc.) are
   * rejected with 400 after homoglyph/leetspeak normalisation.
   */
  updateAliasDisplayName(
    aliasId: string,
    displayName: string | null
  ): Promise<Alias> {
    return this.request("PATCH", `/api/aliases/${aliasId}/display-name`, {
      display_name: displayName,
    });
  }

  /** Delete an alias. It stays in Recently deleted for 30 days (see restoreAlias). */
  deleteAlias(aliasId: string): Promise<void> {
    return this.request("DELETE", `/api/aliases/${aliasId}`);
  }

  listAvailableDomains(): Promise<AvailableDomain[]> {
    return this.request("GET", "/api/aliases/domains");
  }

  // ── Destinations ──────────────────────────────────────────────────────
  listDestinations(): Promise<Destination[]> {
    return this.request("GET", "/api/destinations");
  }

  addDestination(email: string): Promise<Destination> {
    return this.request("POST", "/api/destinations", { email });
  }

  resendDestinationVerification(destinationId: string): Promise<Destination> {
    return this.request(
      "POST",
      `/api/destinations/${destinationId}/resend`
    );
  }

  deleteDestination(destinationId: string): Promise<void> {
    return this.request("DELETE", `/api/destinations/${destinationId}`);
  }

  // ── Send email ────────────────────────────────────────────────────────
  /**
   * Send from an alias on your own custom domain to someone who has already
   * emailed that alias (see listAliasContacts). Needs Premium paid for at
   * least 3 days; new accounts start at 10 emails a day.
   */
  sendEmail(params: {
    alias_id: string;
    to_email: string;
    subject: string;
    body: string;
    html_body?: string;
  }): Promise<SendEmailResponse> {
    return this.request("POST", "/api/send-email", params);
  }

  // ── Custom Domains ────────────────────────────────────────────────────
  listDomains(): Promise<Domain[]> {
    return this.request("GET", "/api/domains");
  }

  addDomain(domainName: string): Promise<Domain> {
    return this.request("POST", "/api/domains", { domain_name: domainName });
  }

  verifyDomain(domainId: string): Promise<Domain> {
    return this.request("POST", `/api/domains/${domainId}/verify`);
  }

  deleteDomain(domainId: string): Promise<void> {
    return this.request("DELETE", `/api/domains/${domainId}`);
  }

  /**
   * Enable or disable catch-all on a verified custom domain (Premium-only).
   *
   * When enabling, `destination` must be the user's primary email or a
   * verified forwarding destination they own — that inbox receives every
   * alias the catch-all auto-creates. It defaults to the account's primary
   * email when omitted. Disabling clears the stored destination (existing
   * auto-created aliases keep forwarding until you disable them).
   */
  setCatchAll(
    domainId: string,
    catchAll: boolean,
    destination?: string
  ): Promise<Domain> {
    return this.request("PATCH", `/api/domains/${domainId}/catch-all`, {
      catch_all: catchAll,
      ...(destination !== undefined ? { destination } : {}),
    });
  }

  /**
   * Bulk-disable every active alias that catch-all auto-created on a domain.
   *
   * Sets them inactive (forwarding stops) without deleting them, and leaves
   * hand-created aliases and the catch-all setting itself untouched.
   * Idempotent — a second call returns `{ disabled: 0 }`.
   */
  disableCatchAllAliases(domainId: string): Promise<CatchAllDisableResult> {
    return this.request(
      "POST",
      `/api/domains/${domainId}/catch-all/disable-aliases`
    );
  }

  // ── Analytics ─────────────────────────────────────────────────────────
  getDashboardStats(): Promise<DashboardStats> {
    return this.request("GET", "/api/analytics/dashboard");
  }

  listLogs(page = 1, perPage = 25): Promise<PaginatedResponse<EmailLog>> {
    return this.request(
      "GET",
      `/api/analytics/logs?page=${page}&per_page=${perPage}`
    );
  }

  listExposureEvents(
    page = 1,
    perPage = 25
  ): Promise<PaginatedResponse<ExposureEvent>> {
    return this.request(
      "GET",
      `/api/analytics/exposure?page=${page}&per_page=${perPage}`
    );
  }

  // ── Recently deleted aliases, import, contacts ─────────────────────────
  /** Recently deleted aliases that can still be restored (30 days). */
  listDeletedAliases(): Promise<DeletedAlias[]> {
    return this.request("GET", "/api/aliases/deleted");
  }

  /** Restore a recently deleted alias with its original address and settings. */
  restoreAlias(deletedId: string): Promise<Alias> {
    return this.request("POST", `/api/aliases/deleted/${deletedId}/restore`);
  }

  /** Delete a recently deleted alias for good, releasing the address now. */
  async deleteAliasForever(deletedId: string): Promise<void> {
    await this.request("DELETE", `/api/aliases/deleted/${deletedId}`);
  }

  /**
   * Import aliases on your own verified custom domains (Premium) from CSV or
   * JSON text. dry_run defaults to true (preview only); up to 500 rows per
   * import and 5 imports a day.
   */
  importAliases(opts: ImportAliasesOptions): Promise<ImportAliasesResult> {
    return this.request("POST", "/api/aliases/import", {
      dry_run: true,
      ...opts,
    });
  }

  /** Addresses this alias can send to (people whose mail to it was forwarded). */
  listAliasContacts(
    aliasId: string,
    opts: { q?: string; limit?: number } = {}
  ): Promise<AliasContact[]> {
    const params = new URLSearchParams({ limit: String(opts.limit ?? 20) });
    if (opts.q) params.set("q", opts.q);
    return this.request("GET", `/api/aliases/${aliasId}/contacts?${params}`);
  }

  // ── Prefix rules (Premium, verified custom domains) ────────────────────
  listDomainPrefixes(domainId: string): Promise<DomainPrefix[]> {
    return this.request("GET", `/api/domains/${domainId}/prefixes`);
  }

  /** Mail to prefix/anything@domain creates an alias on its first email. */
  addDomainPrefix(
    domainId: string,
    params: { prefix: string; destination_email?: string; extra_destinations?: string[] }
  ): Promise<DomainPrefix> {
    return this.request("POST", `/api/domains/${domainId}/prefixes`, params);
  }

  updateDomainPrefix(
    domainId: string,
    prefixId: string,
    patch: { destination_email?: string; extra_destinations?: string[]; active?: boolean }
  ): Promise<DomainPrefix> {
    return this.request("PATCH", `/api/domains/${domainId}/prefixes/${prefixId}`, patch);
  }

  async deleteDomainPrefix(domainId: string, prefixId: string): Promise<void> {
    await this.request("DELETE", `/api/domains/${domainId}/prefixes/${prefixId}`);
  }

  // ── Sender filters (Premium) ───────────────────────────────────────────
  listSenderFilters(): Promise<SenderFilterList> {
    return this.request("GET", "/api/sender-filters");
  }

  /** Allow or block an address or domain; alias_id limits a block to one alias. */
  addSenderFilter(params: {
    pattern: string;
    list_type: "allow" | "block";
    alias_id?: string;
  }): Promise<SenderFilter> {
    return this.request("POST", "/api/sender-filters", params);
  }

  async deleteSenderFilter(filterId: string): Promise<void> {
    await this.request("DELETE", `/api/sender-filters/${filterId}`);
  }

  // ── Mail rules and webhooks (Premium) ──────────────────────────────────
  listRules(): Promise<Rule[]> {
    return this.request("GET", "/api/rules");
  }

  /** Verify rule webhooks with verifyWebhookSignature() in your receiver. */
  createRule(rule: RuleInput): Promise<Rule> {
    return this.request("POST", "/api/rules", rule);
  }

  updateRule(ruleId: string, patch: Partial<RuleInput>): Promise<Rule> {
    return this.request("PATCH", `/api/rules/${ruleId}`, patch);
  }

  async deleteRule(ruleId: string): Promise<void> {
    await this.request("DELETE", `/api/rules/${ruleId}`);
  }

  /** Set the order rules run in; pass every rule id exactly once. */
  reorderRules(ruleIds: string[]): Promise<Rule[]> {
    return this.request("POST", "/api/rules/reorder", { ids: ruleIds });
  }

  rotateRuleSecret(ruleId: string): Promise<Rule> {
    return this.request("POST", `/api/rules/${ruleId}/rotate-secret`);
  }

  testRuleWebhook(ruleId: string): Promise<WebhookTestResult> {
    return this.request("POST", `/api/rules/${ruleId}/test-webhook`);
  }

  // ── Log actions ────────────────────────────────────────────────────────
  getLog(logId: string): Promise<EmailLogDetail> {
    return this.request("GET", `/api/analytics/logs/${logId}`);
  }

  /** Deliver an email blocked as spam that is still held (15 days). */
  releaseHeldEmail(logId: string): Promise<{ released: boolean }> {
    return this.request("POST", `/api/analytics/logs/${logId}/release`);
  }

  /** Resend a failed forward from its kept copy ("Keep a copy" must be on). */
  resendFailedEmail(logId: string): Promise<{ resent: boolean }> {
    return this.request("POST", `/api/analytics/logs/${logId}/resend`);
  }

  async deleteLog(logId: string): Promise<void> {
    await this.request("DELETE", `/api/analytics/logs/${logId}`);
  }

  /** Delete up to 500 log entries. */
  deleteLogs(logIds: string[]): Promise<{ deleted: number }> {
    return this.request("POST", "/api/analytics/logs/delete-bulk", { ids: logIds });
  }
}
