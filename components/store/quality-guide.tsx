'use client';
import { useStore } from './provider';
import { batchFor, batchPath, matchingCertificateFor } from '@/lib/testing';
import { RelatedNews } from './newsroom';
import styles from './quality-guide.module.css';

const checks = [
  ['Identity', 'Check the stated compound and the method used to identify it. A product name in the heading alone does not establish an amino-acid sequence or chemical form.'],
  ['Purity and assay', 'Read these separately. Chromatographic purity describes a method-specific result; the assay reports measured content with its own units. A purity percentage alone does not tell you the milligrams in a vial.'],
  ['Elemental impurities', 'Read each analyte, result, unit and reporting limit. Keep qualifiers such as ND (non-detect) with the result; do not turn them into a claim of zero impurities.'],
  ['Microbiological tests', 'Look for the actual methods and results for endotoxins or sterility, if tested. A purity result does not answer these questions. Read the laboratory’s limits and sample qualifications.'],
];

export function QualityGuide() {
  const { store, ready, loadError } = useStore();
  const candidate = store.products.find(p => p.id === 753);
  const product = candidate?.resolvedBatch || (ready && !loadError) ? candidate : undefined;
  const example = product ? batchFor(product.id, product) : undefined;
  const certificate = matchingCertificateFor(example);
  return <article className={styles.guide}>
    <header className="page-heading">
      <h1>How to read a COA</h1>
      <p>A Certificate of Analysis records laboratory results for a submitted sample. Start with the lot number, then read the methods, values and limitations in the original report.</p>
      <a className="button button-dark" href="/testing">Find a product or lot</a>
    </header>

    <section aria-labelledby="match-the-lot" className={styles.section}>
      <h2 id="match-the-lot">Match the report to the lot</h2>
      <p>Compare the product name, stated amount and lot number on the certificate with the product record and the label on the supplied vial. Check the laboratory name, report reference, report date and any retest or expiry date.</p>
      <p>If the numbers differ, ask Biomod to confirm the documentation for the lot being supplied. A report for another lot does not establish results for yours.</p>
      {example && certificate && example.lot_match === 'matches' && <div role="group" className={styles.example} aria-label="Example from the batch library">
        <h3>Example from the batch library: {example.product_name}</h3>
        <dl>
          <div><dt>Listed lot</dt><dd>{example.product_lot}</dd></div>
          <div><dt>Laboratory</dt><dd>{certificate.laboratory_name}</dd></div>
          <div><dt>Report reference</dt><dd>{certificate.report_id}</dd></div>
        </dl>
        <a className="editorial-link" href={batchPath(example)}>Open this batch record</a>
        <p>This is a listed record, not a promise of the lot that will ship. Confirm the supplied lot before relying on its report.</p>
      </div>}
    </section>

    <section aria-labelledby="read-the-results" className={styles.section}>
      <h2 id="read-the-results">Read each test on its own terms</h2>
      <dl className={styles.checks}>{checks.map(([title, description]) => <div key={title}><dt>{title}</dt><dd>{description}</dd></div>)}</dl>
      <p>Keep the laboratory’s units, inequality signs and qualifications intact. The original PDF takes precedence over a storefront summary.</p>
    </section>

    <section aria-labelledby="document-status" className={styles.section}>
      <h2 id="document-status">What the library status means</h2>
      <dl className={styles.checks}>
        <div><dt>Lab report available</dt><dd>The laboratory's original report for the lot printed on the vial label. Open it for the full methods and results.</dd></div>
        <div><dt>Printed COA included with order</dt><dd>The original COA for the lot ships in the box with your order.</dd></div>
        <div><dt>Update in progress</dt><dd>The lab report for the current lot is being added. Ask us anytime for the latest documentation.</dd></div>
      </dl>
    </section>

    <section aria-labelledby="report-limitations" className={styles.section}>
      <h2 id="report-limitations">Read the laboratory’s limitations</h2>
      <p>Check whether the report limits its results to the portion of the sample tested, and whether the laboratory selected the sample or verified that it represents the batch. A matching lot number does not remove the laboratory’s stated limitations.</p>
      <p>A COA does not establish regulatory approval, clinical effectiveness or suitability for human or animal use. Biomod research products are supplied for laboratory research only.</p>
      <p>Use the <a href="/choosing-a-research-supplier">research supplier checklist</a> to compare identity, lot documentation, handling records and complete order costs.</p>
      <a className="editorial-link" href="/contact?subject=Product%20lot%20and%20COA%20question">Ask about a product lot or report</a>
    </section>

    <RelatedNews path="/quality-standard"/>

    <footer className={styles.sources}>
      <h2>Source documents</h2>
      <p><a href="https://www.fda.gov/regulatory-information/search-fda-guidance-documents/q7a-good-manufacturing-practice-guidance-active-pharmaceutical-ingredients">FDA Q7A guidance, section 11.4: Certificates of Analysis</a>. This reference explains certificate contents in its API manufacturing context; it does not certify Biomod or its products.</p>
      {example && certificate && <p><a href={batchPath(example)}>Original laboratory report and record for {example.product_name}</a>.</p>}
    </footer>
  </article>;
}
