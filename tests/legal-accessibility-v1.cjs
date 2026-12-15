/* Legal and accessibility pass (owner request, December 14, 2026). Source checks only: no network, no records. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const content = read('components/store/content.tsx'), account = read('components/store/account.tsx');
const contact = read('components/store/checkout-contact.tsx'), textForm = read('components/store/text-offer.tsx');
const wording = read('lib/text-offer-wording.ts'), header = read('components/store/header.tsx');
const home = read('app/page.tsx'), css = read('app/storefront-v40.css'), layout = read('app/layout.tsx');

// Privacy policy: who runs the store, what the forms collect, no selling, how changes are announced.
const privacy = content.slice(content.indexOf("'privacy-policy'"), content.indexOf("'international-partners'"));
assert.match(privacy, /the online store of BIOMOD, \$\{sellerAddress\}\. Updated [A-Z][a-z]+ \d{1,2}, 20\d\d\./);
for (const part of ['name, phone number, business name and type of business', 'Continue with Google', 'customer contact list shared with Biomod’s other store', 'text-message provider', 'Message frequency varies', 'Form W-9', 'stored encrypted', 'sets no cookies', 'We do not sell your personal information', 'do-not-sell request', 'adults age 21 and older', 'posted on this page with a new date'])
  assert(privacy.includes(part), 'privacy policy: ' + part);
// The seller line uses the same published address as the Locations page, never a second copy.
assert.match(content, /const sellerAddress = \(store => \[store\.street, store\.suite, storeLocality\(store\)\]\.filter\(Boolean\)\.join\(', '\)\)\(storeLocations\[0\]\);/);
assert.match(content, /`Sold by BIOMOD, \$\{sellerAddress\}\. Questions: contact@trybiomod\.com\.`/);
assert(!/\d{3,5} [SNEW] [A-Z][a-z]+ [A-Z][a-z]+ Blvd/.test(content), 'no street address typed into the policy text');
// Terms of sale link the other policies.
assert.match(content, /path === 'terms-of-sale' && <p>Read the <a href="\/shipping-policy">shipping policy<\/a>, the <a href="\/returns-refunds">returns &amp; refunds policy<\/a> and the <a href="\/privacy-policy">privacy policy<\/a>\.<\/p>/);

// Every form that takes personal details links the privacy policy; checkout shows refunds and shipping before payment.
const pay = account.indexOf('Continue to secure payment'), policies = account.indexOf('Before you pay, read the <a href="/returns-refunds">returns &amp; refunds</a>, <a href="/shipping-policy">shipping</a> and <a href="/privacy-policy">privacy</a> policies.');
assert(policies > 0 && policies < pay, 'policy links sit before the payment button');
assert.match(account, /\{register && <p className="muted">How we use your details: <a href="\/privacy-policy">privacy policy<\/a>\.<\/p>\}/);
assert.match(contact, /How we use your details: <a href="\/privacy-policy">privacy policy<\/a>\./);
assert.match(content, /We use these details to answer you\. <a href="\/privacy-policy">Privacy policy<\/a>/);
assert.match(read('components/store/affiliate-onboarding.tsx'), /last four digits\. <a href="\/privacy-policy">Privacy policy<\/a>/);

// Text sign-up: frequency, rates, STOP and HELP, with terms and privacy links beside the button.
for (const part of ['automated marketing texts', 'not a condition of purchase', 'Message frequency varies', 'Message and data rates may apply', 'Reply STOP', 'HELP']) assert(wording.includes(part), 'text consent: ' + part);
assert.match(wording, /TEXT_CONSENT_VERSION = 'text-offer-v2'/);
assert.match(textForm, /\{TEXT_CONSENT_TEXT\} <a href="\/terms-of-sale">Terms<\/a> · <a href="\/privacy-policy">Privacy policy<\/a>/);

// Keyboard and screen-reader access.
for (const name of ['Softgels', 'Vials', 'Sprays']) assert(home.includes(`aria-label="${name}"><span>${name}</span>`), 'hero link is named: ' + name);
assert.equal((account.match(/<h1 className="sr-only">Checkout<\/h1>/g) || []).length, 2, 'empty checkout states keep a page heading');
assert.match(css, /\.site-search:has\(input:focus-visible\)\{outline:3px solid #4a2a55;outline-offset:2px\}/);
assert.match(css, /\.product-grid a\.product-image:focus-visible,\.product-gallery \.detail-image:focus-visible\{outline:3px solid #4a2a55;outline-offset:2px\}/);
assert.match(layout, /import "\.\/storefront-v40\.css";/);
// Collection pages keep the heading order (h1, h2, product h3), and the quality guide's example is not a landmark inside main.
assert.match(read('components/store/collections.tsx'), /\{items\.length \? <><h2 className="sr-only">Products<\/h2><div className="product-grid">/);
assert.match(read('components/store/quality-guide.tsx'), /<div role="group" className=\{styles\.example\} aria-label="Example from the batch library">/);
// The policy links read as links: underlined, never colour alone.
assert.match(css, /\.order-summary p a:not\(\.button\),\.prose p a:not\(\.button\),\.page-heading p a:not\(\.button\),\.affiliate-onboarding>p a,\.auth-page form p\.muted a\{text-decoration:underline;text-underline-offset:3px\}/);
assert.match(read('components/store/checkout-contact.module.css'), /\.help a \{ text-decoration: underline; text-underline-offset: 3px; \}/);
assert.match(read('components/store/promo-code.module.css'), /\.message a \{ text-decoration: underline; text-underline-offset: 3px; \}/);
// The moving offer bar has a real pause control that works by touch and keyboard.
assert.match(header, /<button type="button" className="offer-pause" aria-label=\{paused \? 'Play moving offers' : 'Pause moving offers'\} onClick=\{toggle\}>/);
assert.match(css, /\.offer-bar\.offer-paused \.offer-track\{animation-play-state:paused\}/);
assert.match(css, /prefers-reduced-motion:reduce\)\{\.offer-pause\{display:none\}\}/);

console.log('PASS: privacy policy names the seller, the forms, no selling and changes; checkout, sign-up, contact, affiliate and text forms link the policies; hero links, focus rings, checkout heading and the offer-bar pause button are in place');
