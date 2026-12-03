# emailalias-nodejs

Official Node.js client for the [EmailAlias.io](https://emailalias.io) REST API. TypeScript types included.

API access is a **Premium** feature. Generate a key from **Settings → API Keys** in the web dashboard.

## Install

```bash
npm install emailalias
# or
yarn add emailalias
# or
pnpm add emailalias
```

Requires Node.js **18+** (uses the global `fetch`).

## Quick start

```ts
import { Client } from "emailalias";

const client = new Client({
  apiKey: process.env.EMAILALIAS_API_KEY!,
});

// Create an alias
const alias = await client.createAlias({
  alias_type: "random",
  label: "Shopping",
});
console.log(alias.alias_email); // "x7k9m@email91.com"

// List aliases
const aliases = await client.listAliases();
aliases.forEach((a) => console.log(a.alias_email, "→", a.destination_email));

// Forward to a verified additional destination
const workAlias = await client.createAlias({
  alias_type: "custom",
  custom_code: "work-signup",
  label: "Work",
  destination_email: "work@mycompany.com", // must be verified on your account
});

// Reply from an alias on your own custom domain (Premium) to someone who has
// already emailed it. listAliasContacts() returns the allowed recipients.
const [contact] = await client.listAliasContacts(alias.id);
await client.sendEmail({
  alias_id: alias.id,
  to_email: contact.email,
  subject: "Hello",
  body: "Sent from my alias.",
});

// Disable an alias
await client.updateAlias(alias.id, { active: false });
```

## Error handling

```ts
import {
  Client,
  AuthenticationError,
  RateLimitError,
  EmailAliasError,
} from "emailalias";

const client = new Client({ apiKey: "ea_live_xxx" });

try {
  await client.listAliases();
} catch (err) {
  if (err instanceof AuthenticationError) {
    // Invalid key, or account no longer Premium
  } else if (err instanceof RateLimitError) {
    // Too many requests (60 a minute per API key): wait for the Retry-After
    // header (seconds) when present, then retry
  } else if (err instanceof EmailAliasError) {
    console.error(err.status, err.message);
  }
}
```

## Configuration

```ts
const client = new Client({
  apiKey: "ea_live_xxx",
  baseUrl: "https://emailalias.io", // override for staging / self-host
  timeoutMs: 30_000,
  fetchImpl: fetch, // inject a custom fetch (e.g. `undici`)
});
```

## ⚠️ Browser usage

**Never put a live API key in frontend code.** Any user can open devtools and read it. If you're building a browser/React app, call EmailAlias.io from your backend and proxy requests from the client, or use [`emailalias-react`](https://github.com/emailalias/emailalias-react) from a Next.js Route Handler / server action.

## Available methods

| Method | Endpoint |
|---|---|
| `listAliases()` | `GET /api/aliases` |
| `createAlias(opts)` | `POST /api/aliases` |
| `updateAlias(id, opts)` | `PATCH /api/aliases/{id}` |
| `updateAliasDisplayName(id, displayName)` | `PATCH /api/aliases/{id}/display-name` |
| `deleteAlias(id)` | `DELETE /api/aliases/{id}` |
| `listAvailableDomains()` | `GET /api/aliases/domains` |
| `listDestinations()` | `GET /api/destinations` |
| `addDestination(email)` | `POST /api/destinations` |
| `resendDestinationVerification(id)` | `POST /api/destinations/{id}/resend` |
| `deleteDestination(id)` | `DELETE /api/destinations/{id}` |
| `sendEmail({alias_id, to_email, subject, body, html_body?})` | `POST /api/send-email` |
| `listDomains()` | `GET /api/domains` |
| `addDomain(name)` | `POST /api/domains` |
| `verifyDomain(id)` | `POST /api/domains/{id}/verify` |
| `deleteDomain(id)` | `DELETE /api/domains/{id}` |
| `setCatchAll(id, catchAll, destination?)` | `PATCH /api/domains/{id}/catch-all` |
| `disableCatchAllAliases(id)` | `POST /api/domains/{id}/catch-all/disable-aliases` |
| `getDashboardStats()` | `GET /api/analytics/dashboard` |
| `listLogs(page, perPage)` | `GET /api/analytics/logs` |
| `listExposureEvents(page, perPage)` | `GET /api/analytics/exposure` |
| `listDeletedAliases()` | `GET /api/aliases/deleted` |
| `restoreAlias(deletedId)` | `POST /api/aliases/deleted/{id}/restore` |
| `deleteAliasForever(deletedId)` | `DELETE /api/aliases/deleted/{id}` |
| `importAliases({content, default_destination?, dry_run?})` | `POST /api/aliases/import` |
| `listAliasContacts(aliasId, {q?, limit?})` | `GET /api/aliases/{id}/contacts` |
| `listDomainPrefixes(domainId)` | `GET /api/domains/{id}/prefixes` |
| `addDomainPrefix(domainId, {prefix, destination_email?, extra_destinations?})` | `POST /api/domains/{id}/prefixes` |
| `updateDomainPrefix(domainId, prefixId, patch)` | `PATCH /api/domains/{id}/prefixes/{prefix_id}` |
| `deleteDomainPrefix(domainId, prefixId)` | `DELETE /api/domains/{id}/prefixes/{prefix_id}` |
| `listSenderFilters()` | `GET /api/sender-filters` |
| `addSenderFilter({pattern, list_type, alias_id?})` | `POST /api/sender-filters` |
| `deleteSenderFilter(filterId)` | `DELETE /api/sender-filters/{id}` |
| `listRules()` | `GET /api/rules` |
| `createRule(rule)` | `POST /api/rules` |
| `updateRule(ruleId, patch)` | `PATCH /api/rules/{id}` |
| `deleteRule(ruleId)` | `DELETE /api/rules/{id}` |
| `reorderRules(ruleIds)` | `POST /api/rules/reorder` |
| `rotateRuleSecret(ruleId)` | `POST /api/rules/{id}/rotate-secret` |
| `testRuleWebhook(ruleId)` | `POST /api/rules/{id}/test-webhook` |
| `getLog(logId)` | `GET /api/analytics/logs/{id}` |
| `releaseHeldEmail(logId)` | `POST /api/analytics/logs/{id}/release` |
| `resendFailedEmail(logId)` | `POST /api/analytics/logs/{id}/resend` |
| `deleteLog(logId)` | `DELETE /api/analytics/logs/{id}` |
| `deleteLogs(logIds)` | `POST /api/analytics/logs/delete-bulk` |

## Verifying rule webhooks

Mail rules can POST a signed JSON summary (never the email body) to your https URL. Check the signature with the rule's `webhook_secret` and the **raw** request body:

```ts
import { verifyWebhookSignature } from "emailalias";

const ok = await verifyWebhookSignature(
  RULE_WEBHOOK_SECRET,
  req.headers["x-emailalias-timestamp"],
  rawBody, // string or bytes, before JSON parsing
  req.headers["x-emailalias-signature"]
);
```

Timestamps older than 5 minutes are rejected by default (pass `null` as the last argument to turn that off).

Full API reference: <https://emailalias.io/documentation>

## License

MIT
