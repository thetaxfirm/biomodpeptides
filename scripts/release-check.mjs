// Explicit, maintained release gate. No live HTTP tests or provider operations.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error("Release checks require Node 22.13 or later (isolated SQLite fixtures).");
  process.exit(1);
}
const tests = [
  "campaign-attribution-v1.cjs", "campaign-conversions-v1.cjs", "campaign-report-v1.cjs", "campaign-routes-v1.cjs",
  "heat-image-captions-v1.cjs",
  "admin-fulfillment-safety-v1.cjs", "admin-contact-integrity-v1.cjs", "admin-customer-ledger-v1.cjs", "admin-request-queue-v1.cjs", "change-history-sync-v1.cjs", "provider-history-sync-v1.cjs", "admin-section-reads-v1.cjs", "store-api-dispatch-v1.cjs", "admin-finance-v1.cjs",
  "report-window-v1.cjs", "report-cohorts-v1.cjs", "traffic-calendar-report-v1.cjs", "traffic-calendar-storage-v1.cjs", "traffic-calendar-worker-v1.mjs",
  "affiliate-program-v1.cjs", "affiliate-route-v1.cjs", "affiliate-onboarding-v1.cjs", "affiliate-invitation-terms-v1.cjs",
  "product-batch-v1.cjs", "label-lot-reports-v1.cjs", "ingredient-reports-v1.cjs", "product-batch-admin-v1.cjs", "product-batch-history-v1.cjs", "product-batch-order-v1.cjs", "public-batch-consumers-v1.cjs",
  "pack-price-admin-v1.cjs",
  "product-availability-v1.cjs", "admin-products-ui-v1.cjs", "sale-display-v1.cjs",
  "change-history-v1.cjs", "change-history-system-v1.cjs", "change-history-route-v1.cjs", "change-history-ui-v1.cjs", "change-history-shipping-v1.cjs", "change-history-import-v1.mjs", "label-pdf-v1.cjs", "label-filename-v1.cjs", "label-archive-v1.cjs", "order-internal-test-v1.cjs", "order-reship-v1.cjs", "order-tracking-v1.cjs",
  "checkout-recovery-v1.cjs", "checkout-expiry-v1.cjs", "preorder-pricing-v1.cjs", "preorder-order-v1.cjs", "collection-preorder-notice-v1.cjs",
  "admin-shipping-services-ui-v1.cjs", "shipping-services-v1.cjs", "coa-shipping-v1.cjs", "admin-overview-v1.cjs", "shipping-settings-route-v1.cjs", "shipping-options-v1.cjs",
  "shipping-policy-history-v1.cjs", "merchant-policies-v1.cjs", "shipping-minimum-service-v1.cjs",
  "packing-v1.cjs", "fulfillment-v1.cjs", "orders-queue-v1.cjs", "no-peptide-wording-v2.cjs", "both-stores-rule-v1.cjs", "registered-mark-v1.cjs", "order-label-v1.cjs", "parcel-sheet-v1.cjs", "order-messages-v1.cjs", "pick-list-v1.cjs", "label-sheet-v1.cjs", "tracking-sweep-v1.cjs", "auto-label-v1.cjs", "orders-dropped-off-v1.cjs", "shipping-protection-v1.cjs", "order-alerts-v1.cjs", "telegram-alerts-v1.cjs", "easypost-v1.mjs", "easypost-admin-ui-v1.cjs", "sales-v24.cjs", "address-normalization-v1.cjs",
  "promo-checkout-v1.cjs", "promo-ui-v1.cjs",
  "rewards-program-v2.cjs", "announcements-v1.cjs",
  "cart-save-recovery-v1.cjs", "checkout-owner-recovery-v1.cjs", "unpaid-checkout-failed-release-v1.cjs",
  "store-load-recovery-v1.cjs", "store-first-read-quiet-v1.cjs", "store-background-refresh-quiet-v1.cjs", "account-load-recovery-v1.cjs",
  "presale-campaigns-v1.cjs", "settings-version-v1.cjs", "admin-read-recovery-v1.cjs", "admin-password-setup-v1.cjs", "admin-landing-v1.cjs", "staff-access-v1.cjs", "catalog-role-v1.cjs",
  "admin-request-status-v1.cjs", "request-alerts-v1.cjs", "request-snapshot-v1.cjs", "request-desk-v1.cjs", "request-forward-v1.cjs", "request-referral-v1.cjs", "request-cases-v1.cjs", "request-vial-lot-v1.cjs", "reply-overdue-v1.cjs",
  "auth-return-v1.cjs", "payment-return-v1.cjs",
  "payments-authorizenet-v1.mjs", "payment-lookup-completeness-v1.cjs", "payment-check-v1.cjs", "payment-verify-v1.cjs",
  "product-discovery-v1.cjs", "store-locations-schema-v1.cjs", "guest-checkout-v1.cjs", "text-offer-v1.cjs", "email-offer-v1.cjs", "checkout-contact-v1.cjs", "storefront-search-v2.cjs", "catalog-cas-v1.cjs",
  "product-schema-identifiers-v1.cjs", "search-readable-facts-v1.cjs", "canonical-host-redirect-v1.cjs", "request-lifetime-v1.cjs", "offer-bar-v1.cjs", "legal-accessibility-v1.cjs", "ship-cutoff-v1.cjs", "vial-artwork-weight-v1.cjs", "spray-gallery-v1.cjs", "search-buy-intent-v1.cjs", "social-preview-v1.cjs", "newsroom-v1.cjs", "news-backlinks-v1.cjs", "sitemap-lastmod-v1.cjs", "sitemap-images-v1.cjs", "robots-noindex-crawlable-v1.cjs", "legacy-domain-routes-v1.cjs", "editorial-vial-links-v1.cjs", "product-description-v1.cjs", "shop-item-list-v1.cjs", "softgels-item-list-v1.cjs", "indexnow-changed-only-v1.cjs", "visible-label-names-v1.cjs", "lcp-image-priority-v1.cjs", "certificate-hold-noindex-v1.cjs", "redirect-no-noindex-v1.cjs", "footer-heading-order-v1.cjs", "compound-reference-v1.cjs", "catalog-payload-legacy-urls-v1.cjs", "collections-v1.cjs", "reference-cross-links-v1.cjs", "product-reference-data-v1.cjs", "product-compound-table-v1.cjs", "same-compound-links-v1.cjs", "container-wording-v1.cjs", "testing-compound-links-v1.cjs", "description-aliases-v1.cjs",
  "promo-analytics-v1.cjs", "promo-analytics-export-v1.cjs", "promo-codes-v1.cjs", "admin-night-mode-v1.cjs", "restaurant-partners-v1.cjs", "restaurant-partners-route-v1.cjs", "restaurant-slug-reserved-v1.cjs",
  "sales-diagnostics-v1.cjs", "sales-diagnostics-export-v1.cjs", "report-period-ui-v1.cjs",
  "shopping-measurement-client-v1.cjs", "traffic-measurement-v1.cjs",
  "traffic-metrics-v1.cjs", "coa-delivery-v1.cjs",
  "coa-label-lot-v1.cjs", "request-mailbox-v1.cjs", "mailbox-reader-v1.cjs", "request-attachments-v1.cjs", "shared-crm-v1.cjs", "request-replies-v1.cjs", "request-delivery-v1.cjs", "reply-care-name-route-v1.cjs", "reply-gate-v1.cjs", "request-followups-v1.cjs", "reply-composer-v1.cjs", "customer-context-v1.cjs", "reply-simple-v1.cjs", "email-voice-v1.cjs", "request-reply-route-v1.cjs", "coa-routes-v1.cjs", "coa-scheduler-v1.cjs", "coa-automation-ui-v1.cjs",
];
// Do not pass ambient provider credentials, NODE_OPTIONS or .env files to tests.
const env = Object.fromEntries(
  ["PATH", "SystemRoot", "TMPDIR", "TEMP", "TMP", "HOME", "CI"]
    .filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]]),
);
env.NO_COLOR = "1";
function run(label, executable, args) {
  console.log(`\nChecking ${label}`);
  const result = spawnSync(executable, args, { cwd: root, env, stdio: "inherit", timeout: 120_000 });
  if (result.error || result.signal || result.status !== 0) {
    console.error(`Release stopped: ${label} failed${result.signal ? ` (${result.signal})` : ""}${result.error ? ` [${result.error.code || result.error.message}]` : ""} status ${result.status}.`);
    process.exit(result.status || 1);
  }
}
run("working diff", "git", ["diff", "--check"]);
run("staged diff", "git", ["diff", "--cached", "--check"]);
run("TypeScript", process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit", "--incremental", "false"]);
for (const test of tests) run(test, process.execPath, [`tests/${test}`]);
console.log(`\nRelease checks passed: TypeScript and ${tests.length} isolated suites. Live verification is still required.`);
