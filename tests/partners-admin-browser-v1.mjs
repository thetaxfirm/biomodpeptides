// The owner's Partners page in real Chrome against the built Worker. Local D1, synthetic people at
// example.invalid, a stubbed mail provider. Nothing live is reached and no real email is sent.
// Build first (BIOMOD_DEPLOY=true npm run build). PLAYWRIGHT_MODULE points to an externally installed
// Playwright index.mjs; BIOMOD_BROWSER_SCREENSHOTS chooses where the pictures go.
// Example: PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/partners-admin-browser-v1.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { shippingWorkerFixture } from './shipping-worker-fixture-v1.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(path.resolve(process.env.PLAYWRIGHT_MODULE)).href : 'playwright');
const shots = process.env.BIOMOD_BROWSER_SCREENSHOTS || path.join(os.tmpdir(), 'trybiomod-partners-admin');
await fs.mkdir(shots, { recursive: true });
const mail = [];
const f = await shippingWorkerFixture({
    extraBindings: { AFFILIATE_VAULT_KEY: Buffer.alloc(32, 9).toString('base64'), RESEND_API_KEY: 're_fixture_only' },
    extraOutbound: async req => { if (req.url !== 'https://api.resend.com/emails' || req.method !== 'POST') return null; mail.push(await req.json()); return Response.json({ id: 'fixture-' + mail.length }); },
});
const origin = 'https://trybiomod.com', headers = { origin, 'content-type': 'application/json', cookie: `bm_access=fixture-only; bm_session=${f.sessionId}`, 'cf-connecting-ip': '192.0.2.44' };
const call = async (route, body, admin = false) => { const r = await f.mf.dispatchFetch(origin + route + (admin ? '?admin=1' : ''), { headers, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) }); const text = await r.text(); let parsed; try { parsed = JSON.parse(text); } catch { parsed = text; } assert(r.status < 400, route + ' ' + r.status + ' ' + text.slice(0, 200)); return parsed; };
const as = (id, email) => { f.authUser.id = id; f.authUser.email = email; };
const owner = () => as(f.owner, f.email);
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
// A drawn signature for the fixture: the same generated image the Worker suite signs with.
function png(w,h){const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0;}const crc=b=>{let c=0xffffffff;for(const x of b)c=t[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0;};const chunk=(k,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const kd=Buffer.concat([Buffer.from(k),d]);const r=Buffer.alloc(4);r.writeUInt32BE(crc(kd));return Buffer.concat([l,kd,r]);};const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=2;const raw=Buffer.concat(Array.from({length:h},(_,y)=>Buffer.concat([Buffer.from([0]),Buffer.from(Array.from({length:w*3},(_,i)=>(i*7+y*13)%251))])));return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw,{level:0})),chunk('IEND',Buffer.alloc(0))]);}
const person = n => ({ id: '00000001-0000-4000-8000-0000000001' + String(n).padStart(2, '0'), email: 'partner' + n + '@example.invalid' });
let browser, failed = 0;
const step = async (name, fn) => { try { await fn(); console.log('PASS ' + name); } catch (e) { failed++; console.error('FAIL ' + name + ': ' + e.message); } };
try {
    const agreement = (await call('/api/affiliates', null, true)).agreement; assert(agreement, 'the fixture carries a published agreement');
    // Two invitations saved the old way, with no terms: what production holds today.
    for (const n of [1, 2]) await call('/api/affiliates', { action: 'invite', email: person(n).email, active: true });
    // One further along: invited with terms, signed up, tax form in, waiting for the owner's check.
    const talking = (await call('/api/affiliates/onboarding', null, true)).defaultTalkingPoints;
    const signUp = async (n, name, code, sign) => {
        const p = person(n);
        try {
        owner(); await call('/api/affiliates', { action: 'inviteTerms', email: p.email, name, code, discountPercent: 10, commissionBps: 1500, holdDays: 30, payoutMethods: 'Check or ACH', channels: ['online', 'in_person'] });
        as(p.id, p.email); await call('/api/affiliates', { action: 'apply', agreementId: agreement.id, accepted: true, guidelinesAccepted: true, name: name + ' Sample', website: 'https://example.invalid', audience: 'Synthetic audience for isolated testing.' });
        await call('/api/affiliates/onboarding', { action: 'tax', tax: { legalName: name + ' Q Sample', businessName: '', classification: 'individual', tinType: 'ssn', tin: '123-45-67' + (80 + n), phone: '7755550100', address: { line1: '1 Test Way', line2: '', city: 'Reno', state: 'NV', zip: '89501' } } });
        await call('/api/affiliates/onboarding', { action: 'id', side: 'front', dataUrl: 'data:image/jpeg;base64,' + jpeg.toString('base64') });
        if (sign) { const packet = (await call('/api/affiliates/onboarding')).packet; assert(packet.ready, 'packet ready: ' + JSON.stringify(packet.missing)); await call('/api/affiliates/onboarding', { action: 'sign', scheduleId: packet.packet.offer.scheduleId, packetSha256: packet.sha256, typedName: name + ' Q Sample', signature: 'data:image/png;base64,' + png(60, 20).toString('base64'), consent: true, certify: true }); }
        } finally { owner(); }
        return p;
    };

    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
    await context.addCookies(['bm_access', 'bm_session'].map(name => ({ name, value: name === 'bm_access' ? 'fixture-only' : f.sessionId, domain: 'trybiomod.com', path: '/', secure: true, httpOnly: true })));
    const apiFailures = [], pageErrors = [];
    await context.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin) return route.abort('blockedbyclient');
        const response = await f.mf.dispatchFetch(req.url(), { method: req.method(), headers: await req.allHeaders(), ...(req.postDataBuffer() ? { body: req.postDataBuffer() } : {}) });
        if (url.pathname.startsWith('/api/affiliates') && response.status >= 400) apiFailures.push(url.pathname + ' ' + response.status);
        await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) });
    });
    const page = await context.newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', e => pageErrors.push(e.message));
    page.on('dialog', d => d.accept());
    const shot = async name => { const target = page.locator('.affiliate-program'); await target.screenshot({ path: path.join(shots, name + '.png') }); };
    const open = async () => { await page.goto(origin + '/admin?tab=affiliates'); await page.getByRole('heading', { name: 'Partners', exact: true }).waitFor(); };
    const row = name => page.getByRole('article', { name });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    await step('the page as production stands today: two people with no terms, one approval open', async () => {
        await open();
        const ready = page.getByRole('group', { name: 'Is the program ready for someone to sign?' });
        await ready.getByText('Agreement published').waitFor();
        await ready.getByText('The “What you can say” page is not approved').waitFor();
        for (const n of [1, 2]) { await row(person(n).email).getByText('No name, discount or commission yet.').waitFor(); await row(person(n).email).getByRole('button', { name: 'Set terms' }).waitFor(); }
        await page.getByText('Nobody is earning yet.').waitFor();
        const chart = page.locator('table').first(); assert.equal(await chart.locator('tbody tr').count(), 2, 'both people are on the chart');
        await chart.getByText('You: set terms').first().waitFor();
        assert.equal(await overflow(), 0, 'no sideways scroll at desktop width');
        await shot('1-today');
    });

    await step('the save button answers instead of sitting grey', async () => {
        const save = page.getByRole('button', { name: 'Save and preview the email' });
        assert.equal(await save.isDisabled(), false, 'the button can always be pressed');
        await save.click();
        assert.equal(await page.locator('input[name=email]').evaluate(el => el.validity.valueMissing), true, 'the browser points at the first empty field');
    });

    await step('approving the “What you can say” page clears the last ready-check line', async () => {
        await page.getByRole('button', { name: 'Read and approve' }).click();
        const body = page.getByLabel('The page'); await body.waitFor();
        assert.match(await body.inputValue(), /YOU MAY NOT SAY OR DO/);
        await page.getByLabel('I have read this and approve it for partners.').check();
        await page.getByRole('button', { name: 'Approve this page' }).click();
        await page.getByText('“What you can say” page approved').waitFor();
    });

    await step('Set terms fills the form for that person, saves, and opens the email to read', async () => {
        const p = person(1);
        await row(p.email).getByRole('button', { name: 'Set terms' }).click();
        assert.equal(await page.locator('input[name=email]').inputValue(), p.email);
        await page.locator('input[name=name]').fill('Lupe'); await page.locator('input[name=discount]').fill('10'); await page.locator('input[name=commission]').fill('15');
        assert.equal(await page.locator('input[name=code]').inputValue(), 'LUPE10', 'the code writes itself');
        await page.getByText('LUPE10 gives Lupe’s customers 10% off.').waitFor();
        await page.getByRole('button', { name: 'Save and preview the email' }).click();
        const lupe = row('Lupe'); await lupe.getByText('Subject:').waitFor();
        await lupe.getByText('Terms saved. The invitation has not been sent.').waitFor();
        assert.match(await lupe.locator('pre').innerText(), /LUPE10/);
        await shot('2-email-preview');
        assert.equal(mail.length, 0, 'nothing is sent until the owner presses send');
        await lupe.getByRole('button', { name: 'Send this email' }).click();
        await lupe.getByText(/Invitation emailed .* Waiting for them to sign up\./).waitFor();
        assert.equal(mail.length, 1); assert.deepEqual(mail[0].to, [p.email]);
        await lupe.getByText('Their move').waitFor();
    });

    await step('a partner whose tax form is in shows “Check tax form”; checking it leads to Approve', async () => {
        await signUp(3, 'Dana', 'DANA10', true);
        await open();
        const dana = row('Dana Sample');
        await dana.getByText('Their tax form is in. Check it against the license photo.').waitFor();
        await dana.getByRole('button', { name: 'Check tax form' }).click();
        await dana.getByText('Dana Q Sample').waitFor(); await dana.getByText('•••••6783').waitFor();
        assert(!(await page.content()).includes('123456783'), 'the full tax number is not in the page');
        await shot('3-check-tax-form');
        await dana.getByRole('button', { name: 'Save', exact: true }).click();
        await dana.getByText('Everything is signed and checked.').waitFor();
        await dana.getByRole('button', { name: 'Approve', exact: true }).click();
        await dana.getByRole('button', { name: 'Approve Dana Sample' }).click();
        await dana.getByText('Approved. New orders with their code earn commission.').waitFor();
        assert.equal(await dana.locator('ol li[data-state=done]').count(), 5, 'all five steps are done');
    });

    await step('an approved partner appears under Pay and taxes; a payout feeds the 1099 line', async () => {
        const dana = row('Dana Sample');
        await dana.getByRole('button', { name: 'More' }).click();
        await dana.getByText('Record a payout').click();
        await dana.getByLabel('Amount paid (USD)').fill('2500'); await dana.getByLabel('Check number or transfer reference').fill('Check 1001');
        await dana.getByRole('button', { name: 'Record payout' }).click();
        await page.locator('table').first().locator('tbody tr', { hasText: 'Dana Sample' }).getByText('Nobody. Earning.').waitFor();
        const pay = page.locator('table').nth(1).locator('tbody tr', { hasText: 'Dana Sample' });
        await pay.getByText('Checked · SSN ending 6783').waitFor(); await pay.getByText('$2,500.00').waitFor(); await pay.getByText('Yes, file one').waitFor();
        await page.getByRole('link', { name: /Download the \d{4} 1099 file for your accountant/ }).waitFor();
        await shot('4-earning-and-taxes');
    });

    await step('someone waiting on their own paperwork reads as their move, with what is missing', async () => {
        const p = person(4);
        await call('/api/affiliates', { action: 'inviteTerms', email: p.email, name: 'Remy', code: 'REMY10', discountPercent: 10, commissionBps: 1000, holdDays: 30, payoutMethods: 'Check or ACH', channels: ['online'] });
        as(p.id, p.email); try { await call('/api/affiliates', { action: 'apply', agreementId: agreement.id, accepted: true, guidelinesAccepted: true, name: 'Remy Sample', website: 'https://example.invalid', audience: 'Synthetic audience for isolated testing.' }); } finally { owner(); }
        await open();
        await row('Remy Sample').getByText('Waiting on them: tax form, license photo, signature.').waitFor();
        await row('Remy Sample').getByText('Their move').waitFor();
    });

    await step('removing an invitation moves it out of the list and switches nothing else', async () => {
        const p = person(2);
        await row(p.email).getByRole('button', { name: 'More' }).click();
        await row(p.email).getByRole('button', { name: 'Remove' }).click();
        await page.getByText('Removed and turned down (1)').waitFor();
        assert.equal(await page.locator('article[aria-label="' + p.email + '"]:visible').count(), 0);
        await shot('5-full-page');
    });

    await step('phone width and night mode: nothing runs off the screen', async () => {
        await page.setViewportSize({ width: 375, height: 800 }); await open();
        assert.equal(await overflow(), 0, 'no sideways scroll at phone width');
        await shot('6-phone');
        await page.setViewportSize({ width: 1280, height: 1000 });
        await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
        await shot('7-night');
    });

    assert.deepEqual(pageErrors, [], 'no page errors'); assert.deepEqual(apiFailures, [], 'no refused partner requests');
    assert.equal(mail.length, 1, 'one stubbed email, sent by the owner pressing send');
} catch (e) { failed++; console.error(e); }
finally { await browser?.close(); await f.close(); }
if (failed) { console.error(failed + ' step(s) failed'); process.exitCode = 1; } else console.log('PASS: Partners page, ' + shots);
