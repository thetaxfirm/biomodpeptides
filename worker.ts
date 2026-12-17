import { withAuditDb } from './lib/change-history';
import { runCheckoutRecovery } from './lib/checkout-recovery';
import { runCheckoutExpiry } from './lib/checkout-expiry';
import { runAnnouncements } from './lib/announcements';
import storefront from 'vinext/server/fetch-handler';
import { cleanupTraffic } from './lib/traffic-metrics-server';
import { type CoaEnvironment } from './lib/coa-outbox';
import { runScheduledCoaOutbox } from './lib/coa-scheduler';
import { runTrackingSweep } from './lib/tracking-sweep';
import { runAutoLabels } from './lib/auto-label';
import { runParcelAlerts } from './lib/parcel-alerts';
import { runPaymentVerification } from './lib/payment-verify';
import { keepRequestAlive } from './lib/request-lifetime';
import { publishOnSchedule } from './lib/shared-crm';
import { contactList } from './lib/contacts';
import { syncRuntimeHistory } from './lib/change-history-sync';
import { syncProviderHistory, PROVIDER_HISTORY_CRON } from './lib/provider-history-sync';
import { runStaffReplyDelivery } from './lib/request-delivery';
import { runMailboxReader } from './lib/mailbox-reader';

type TrafficWorkerEnvironment = CoaEnvironment;

// The framework's HTTP handler, kept alive until each render settles (see lib/request-lifetime.ts).
// Retention also runs without visits.
export default {
  ...storefront,
  fetch: keepRequestAlive(storefront.fetch.bind(storefront)),
  async scheduled(controller: ScheduledController, env: TrafficWorkerEnvironment) {
    if (controller.cron === PROVIDER_HISTORY_CRON) { await syncProviderHistory(env); return; }
    // Await the sweep so failure reaches the platform's scheduled-event status.
    // The helper records nonidentifying cleanup health without logging request data.
    if (controller.cron === '0 9 * * *') await cleanupTraffic(withAuditDb(env.DB, { source: 'system', actor: 'Traffic retention scheduler', actorType: 'system' }), Date.now());
    if (controller.cron === '*/5 * * * *') {
      // Each operation gets its own transactional attribution; never replace env.DB globally.
      const coaEnv = { ...env, DB: withAuditDb(env.DB, { source: 'system', actor: 'COA email scheduler', actorType: 'system' }) } as TrafficWorkerEnvironment;
      const recoveryEnv = { ...env, DB: withAuditDb(env.DB, { source: 'system', actor: 'Unpaid checkout recovery scheduler', actorType: 'system' }) } as TrafficWorkerEnvironment;
      // Carrier tracking fail-safe: the webhook is the fast path, this catches whatever it missed.
      const trackingEnv = { ...env, DB: withAuditDb(env.DB, { source: 'system', actor: 'Carrier tracking sweep', actorType: 'system' }) } as TrafficWorkerEnvironment;
      // Buys postage for paid orders after the grace period, and recovers purchases whose outcome was lost.
      const labelEnv = { ...env, DB: withAuditDb(env.DB, { source: 'system', actor: 'Automatic label purchase', actorType: 'system' }) } as TrafficWorkerEnvironment;
      // Releases checkouts that were never paid, so their stock goes back on sale and their owner
      // is not locked out of ordering. Only ever acts on a provider-verified absence of payment.
      const expiryEnv = { ...env, DB: withAuditDb(env.DB, { source: 'system', actor: 'Unpaid checkout release', actorType: 'system' }) } as TrafficWorkerEnvironment;
      // Once a day: the second and last alert the owner gets. One message naming orders that have not
      // moved in four days, and parcels the carrier is bringing back. The first is a paid order.
      const parcelEnv = { ...env, DB: withAuditDb(env.DB, { source: 'system', actor: 'Parcel alert digest', actorType: 'system' }) } as TrafficWorkerEnvironment;
      // Asks the provider again about orders already marked paid, and insists on a capture for the
      // exact order total that has not been reversed. Writes one field; changes no status.
      const verifyEnv = { ...env, DB: withAuditDb(env.DB, { source: 'system', actor: 'Payment verification', actorType: 'system' }) } as TrafficWorkerEnvironment;
      const results=await Promise.allSettled([runScheduledCoaOutbox(coaEnv, controller.scheduledTime),runCheckoutRecovery(recoveryEnv),runTrackingSweep(trackingEnv as never),runAutoLabels(labelEnv as never),runCheckoutExpiry(expiryEnv as never),runParcelAlerts(parcelEnv as never),runPaymentVerification(verifyEnv as never),
        // Hourly copy of the contact list into the CRM shared with Biomod Pro. Never throws.
        publishOnSchedule(env as never, 'trybiomod', contactList), syncRuntimeHistory(env),
        // Safety net for staff replies the store sends itself: finishes a reply still waiting or a send whose answer
        // never came back. Does nothing unless the store is set to send replies. Attributes its own writes. Never throws.
        runStaffReplyDelivery(env),
        // The store reads its own contact mailbox, so a customer email reaches the reply desk with no computer on. It only
        // reads, does nothing unless settings.mailbox_read_v1.mode is 'store', and attributes its own writes. Never throws.
        runMailboxReader(env),
        // The rewards launch email. Sends nothing until an owner approves it in Admin > Rewards, then a few each run.
        runAnnouncements({ ...env, DB: withAuditDb(env.DB, { source: 'system', actor: 'Announcement email sender', actorType: 'system' }) } as never).catch(() => null)]);
      if(results.some(result=>result.status==='rejected'))throw new Error('One or more scheduled correspondence tasks failed.');
    }
  },
};
