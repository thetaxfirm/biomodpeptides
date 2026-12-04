import Link from 'next/link';
import { products as catalogProducts, type Product } from '@/lib/catalog';
import { eligibleDiscovery, otherVialSizes, productHeading, sizedVial } from '@/lib/product-discovery';
import { packContents, packUnitLimit } from '@/lib/packs';
import { batchFor, batchPath } from '@/lib/testing';
import { CoaPopup } from './batch-record';
import { productQuestions } from '@/lib/product-questions';
import { compoundAt, compoundForProduct, comparisonsFor, publishedCompound, pubchemUrl, referenceDataFor, referenceListFor, sameCompoundProducts } from '@/lib/compound-reference';
import { productLabel } from '@/lib/product-questions';
import { collectionsFor } from '@/lib/collections';
import styles from './product-research-details.module.css';

// Literature context is deliberately limited to these reviewed molecule/size
// pairs. It does not add specifications or test results to any product or lot.
type ResearchStudy = {
  heading: string;
  identity: string;
  models: string;
  materialLabel?: string;
  focus: string;
  citation: string;
  url: string;
  doi: string;
  materialNote?: string;
};
const studies = {
  semax: {
    heading: 'Semax research context',
    identity: 'Semax is described in the literature as a synthetic seven-amino-acid compound. Medvedeva and colleagues studied its effects on gene expression in rat brain cortex.',
    models: 'Rats following experimental focal ischemia, with analysis of frontoparietal cortex.',
    focus: 'Transcript levels and the immune and vascular processes associated with the affected genes.',
    citation: 'Medvedeva et al. (2014), BMC Genomics',
    url: 'https://link.springer.com/article/10.1186/1471-2164-15-228',
    doi: '10.1186/1471-2164-15-228',
  },
  selank: {
    heading: 'Selank research context',
    identity: 'Selank is described as a synthetic seven-amino-acid compound related to tuftsin. Volkova and colleagues compared gene expression after exposure to Selank or GABA.',
    models: 'Rat frontal cortex, with samples pooled by experimental group and time point.',
    focus: 'Expression of neurotransmission-associated genes, measured using a targeted real-time PCR panel.',
    citation: 'Volkova et al. (2016), Frontiers in Pharmacology',
    url: 'https://www.frontiersin.org/journals/pharmacology/articles/10.3389/fphar.2016.00031/full',
    doi: '10.3389/fphar.2016.00031',
    materialNote: 'Gene-expression measurements alone do not establish direct receptor binding.',
  },
  aod9604: {
    heading: 'AOD-9604 research context',
    identity: 'Cox and colleagues describe AOD9604 as a modified C-terminal fragment of human growth hormone: residues 177–191 with an added N-terminal tyrosine.',
    materialLabel: 'Study material',
    models: 'Urine for analytical detection, with serum and urine used for in-vitro metabolism experiments.',
    focus: 'Analytical detection, assay performance and identification of metabolites.',
    citation: 'Cox et al. (2015), Drug Testing and Analysis',
    url: 'https://pubmed.ncbi.nlm.nih.gov/25208511/',
    doi: '10.1002/dta.1715',
    materialNote: 'The paper describes its own analytical method, not the method used for the BIOMOD certificate.',
  },
  tesamorelin: {
    heading: 'Tesamorelin research context',
    identity: 'Ferdinandi and colleagues studied tesamorelin as TH9507, a modified 44-residue growth hormone-releasing factor analogue.',
    models: 'Rat, dog and human plasma, alongside animal experiments in pigs, rats and dogs.',
    focus: 'Degradation, plasma stability, GH and IGF-1 biomarkers, pharmacokinetics and toxicity.',
    citation: 'Ferdinandi et al. (2007), Basic & Clinical Pharmacology & Toxicology',
    url: 'https://pubmed.ncbi.nlm.nih.gov/17214611/',
    doi: '10.1111/j.1742-7843.2007.00008.x',
    materialNote: 'The report also describes adverse findings in dogs under its experimental conditions.',
  },
  nad: {
    heading: 'NAD+ research context',
    identity: 'NAD+ and NADH are the oxidized and reduced forms of nicotinamide adenine dinucleotide. Lu and colleagues examined how sample extraction affects measurement of these redox cofactors.',
    materialLabel: 'Study material',
    models: 'Cultured mammalian cells and mouse tissues.',
    focus: 'LC-MS measurement of NAD+, NADH and related cofactors, including changes between oxidized and reduced forms during extraction.',
    citation: 'Lu et al. (2018), Antioxidants & Redox Signaling',
    url: 'https://pubmed.ncbi.nlm.nih.gov/28497978/',
    doi: '10.1089/ars.2017.7014',
    materialNote: 'The analytical method in this paper does not establish the test method used for a BIOMOD lot.',
  },
  kisspeptin10: {
    heading: 'Kisspeptin-10 research context',
    identity: 'Kisspeptin-10 is the compound name in this catalog; 10 mg is the listed vial content. Pampillo and colleagues used kisspeptin-10 to study regulation of the GPR54 receptor.',
    models: 'HEK 293 and genetically modified MDA-MB-231 cell cultures.',
    focus: 'Receptor internalization and desensitization, with GRK2, beta-arrestin and ERK1/2 signaling.',
    citation: 'Pampillo et al. (2009), Molecular Endocrinology',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5419131/',
    doi: '10.1210/me.2009-0013',
  },
  pt141: {
    heading: 'PT-141 research context',
    identity: 'Pfaus and colleagues examined PT-141, a synthetic alpha-MSH analogue, in experimental melanocortin research.',
    models: 'Female rats under defined estrogen and progesterone conditions.',
    focus: 'Distinct behavioral endpoints, including solicitation, lordosis and pacing, compared with locomotor activity and conditioned place preference.',
    citation: 'Pfaus et al. (2004), Proceedings of the National Academy of Sciences',
    url: 'https://pubmed.ncbi.nlm.nih.gov/15226502/',
    doi: '10.1073/pnas.0400491101',
  },
  kpv: {
    heading: 'KPV research context',
    identity: 'KPV is the three-amino-acid sequence Lys-Pro-Val. Dalmasso and colleagues examined its uptake and signaling in cell cultures and experimental mouse models.',
    models: 'Intestinal epithelial cell cultures, Jurkat T cells and mouse models of intestinal inflammation.',
    focus: 'PepT1-mediated uptake, NF-κB and MAPK signaling, and inflammatory readouts.',
    citation: 'Dalmasso et al. (2008), Gastroenterology',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2431115/',
    doi: '10.1053/j.gastro.2007.10.026',
  },

  epitalon: {
    heading: 'Epitalon research context',
    identity: 'Khavinson and colleagues examined Epithalon in a 2003 cell-culture study.',
    models: 'Cultured human fetal fibroblasts.',
    focus: 'Telomerase activity, expression of its catalytic subunit, and telomere length.',
    citation: 'Khavinson et al. (2003), Bulletin of Experimental Biology and Medicine',
    url: 'https://pubmed.ncbi.nlm.nih.gov/12937682/',
    doi: '10.1023/a:1025493705728',
    materialNote: 'This cell-culture study was not a clinical trial.',
  },
  dsip: {
    heading: 'DSIP research context',
    identity: 'DSIP is described in research literature as a nine-amino-acid compound.',
    models: 'Rabbits, with comparisons of synthetic DSIP and related compounds.',
    focus: 'Characterization and comparison of delta and spindle electroencephalogram (EEG) patterns.',
    citation: 'Schoenenberger and Monnier (1977), Proceedings of the National Academy of Sciences',
    url: 'https://pubmed.ncbi.nlm.nih.gov/265572/',
    doi: '10.1073/pnas.74.3.1282',
  },
  glutathione: {
    heading: 'Reduced glutathione research context',
    identity: 'Reduced glutathione (GSH) and oxidized glutathione (GSSG) are distinct forms. Camera and colleagues developed an assay that distinguishes and measures both in the same analysis.',
    materialLabel: 'Study material',
    models: 'Collected human blood-cell samples: peripheral blood mononuclear cells.',
    focus: 'Simultaneous measurement of GSH and GSSG by liquid chromatography coupled with mass spectrometry (LC-MS).',
    citation: 'Camera et al. (2001), Journal of Chromatography B',
    url: 'https://pubmed.ncbi.nlm.nih.gov/11419750/',
    doi: '10.1016/s0378-4347(01)00081-0',
    materialNote: "The paper's analytical method is separate from the method reported on the product certificate.",
  },
  thymosinAlpha1: {
    heading: 'Thymosin Alpha-1 research context',
    identity: 'Goldstein and colleagues described thymosin alpha-1 as a 28-amino-acid compound in their 1977 sequence study.',
    materialLabel: 'Study material',
    models: 'Material isolated from calf thymus for the authors’ study.',
    focus: 'Isolation and amino-acid sequence analysis.',
    citation: 'Goldstein et al. (1977), Proceedings of the National Academy of Sciences',
    url: 'https://pubmed.ncbi.nlm.nih.gov/265536/',
    doi: '10.1073/pnas.74.2.725',
    materialNote: "The study's calf-thymus source does not establish this product's manufacturing origin.",
  },
  bpc157: {
    heading: 'BPC-157 research context',
    identity: 'BPC-157 is described in research literature as a 15-amino-acid compound.',
    models: 'Tendon fibroblasts cultured from rat Achilles tendon.',
    focus: 'Growth-hormone-receptor expression and related cell signaling.',
    citation: 'Chang et al. (2014), Molecules',
    url: 'https://pubmed.ncbi.nlm.nih.gov/25415472/',
    doi: '10.3390/molecules191119066',
  },
  mots: {
    heading: 'MOTS-c research context',
    identity: 'MOTS-c is a 16-amino-acid, mitochondrial-derived compound described by Lee and colleagues in 2015.',
    models: 'Cultured cells and mice.',
    focus: 'Folate and purine metabolism, with a focus on AMPK-related signaling.',
    citation: 'Lee et al. (2015), Cell Metabolism',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4350682/',
    doi: '10.1016/j.cmet.2015.02.009',
  },
  ss31: {
    heading: 'SS-31 research context',
    identity: 'SS-31 is a four-amino-acid compound. Birk and colleagues examined its interactions with mitochondrial membranes in their 2014 paper.',
    models: 'Artificial lipid membranes and mitochondria isolated from rat kidneys.',
    focus: 'Interaction with cardiolipin, a membrane lipid, alongside electron transfer, oxygen consumption and ATP synthesis.',
    citation: 'Birk et al. (2014), British Journal of Pharmacology',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3976619/',
    doi: '10.1111/bph.12468',
  },
} satisfies Record<string, ResearchStudy>;
const researchBySlug: Partial<Record<string, ResearchStudy>> = {
  'semax': studies.semax,
  'selank': studies.selank,
  'aod-9604-10mg': studies.aod9604,
  'tesamorelin-10mg': studies.tesamorelin,
  'nad-500mg': studies.nad,
  'kisspeptin-10mg': studies.kisspeptin10,
  'pt-141-10mg': studies.pt141,
  'kpv-10mg': studies.kpv,

  'epitalon-50mg': studies.epitalon,
  'dsip-10mg': studies.dsip,
  'glutathione-reduced-l-glutathione': studies.glutathione,
  'thymosin-alpha-1-10mg': studies.thymosinAlpha1,
  'bpc-157-10mg': studies.bpc157,
  'mots-c-10mg': studies.mots,
  'mots-c-40mg': studies.mots,
  'ss-31-10mg': studies.ss31,
  'ss-31-50mg': studies.ss31,
};

export function VialSizeLinks({ product, products }: { product: Product; products: Product[] }) {
  const sizes = otherVialSizes(product, products);
  if (sizes.length < 2) return null;
  return <nav className={styles.sizes} aria-labelledby="other-vial-sizes-heading">
    <div className={styles.sizeLabel}><h2 id="other-vial-sizes-heading">Vial size</h2><span>Contents per vial</span></div>
    <ul className={styles.sizeList}>{sizes.map(size => {
      const current = size.id === product.id;
      const availability = size.availabilityLabel || (!size.purchasable ? 'Unavailable' : !size.inStock ? 'Out of stock' : packUnitLimit(size) < 1 ? 'Unavailable' : 'In stock');
      const label = packContents(size).replace(/(\d)\s*mg\b/gi, '$1 mg');
      return <li key={size.id}>
        <a className={styles.sizeOption} href={'/product/' + size.slug} aria-current={current ? 'page' : undefined}>
          <span className={styles.optionHeading}><strong>{label}</strong>{current && <span aria-hidden="true">✓</span>}</span>
          <span className={styles.availability}>{availability}</span>
        </a>
      </li>;
    })}</ul>
  </nav>;
}

export function ProductResearchDetails({ product }: { product: Product }) {
  if (!eligibleDiscovery(product)) return null;
  const record = batchFor(product.id,product);
  const study = researchBySlug[product.slug];
  const compound = compoundForProduct(product.slug);
  const reference = referenceDataFor(product);
  const listedCompounds = referenceListFor(product);
  const alsoListing = sameCompoundProducts(product.slug).map(x => ({ compound: x.compound,
    products: x.products.map(slug => catalogProducts.find(p => p.slug === slug)).filter((p): p is Product => Boolean(p && eligibleDiscovery(p))) })).filter(x => x.products.length > 0);
  return <><section className={styles.questions} aria-labelledby="product-questions-heading">
    <h2 id="product-questions-heading">Product questions</h2>
    <div className={styles.answers}>
      {productQuestions(product).map(item => <article key={item.id}>
        <h3>{item.question}</h3>
        {item.answer.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        {item.id === 'buy' && <p><Link href="/shop">Browse all research compounds</Link>{collectionsFor(product.slug).map(c => <span key={c.slug}>, or the <Link href={'/collections/' + c.slug}>{c.name.toLowerCase()} collection</Link></span>)}.</p>}
        {item.id === 'buy' && alsoListing.map(x => <p key={x.compound.slug} data-same-compound={x.compound.slug}>Other Biomod products that list {x.compound.name}: {x.products.map((p, i) => <span key={p.slug}>{i > 0 && ', '}<Link href={'/product/' + p.slug}>{productHeading(p)}{sizedVial(p) ? ' vial' : ''}</Link></span>)}. Each is a separate product with its own contents and batch record.</p>)}
        {item.id === 'documentation' && compound && publishedCompound(compound) && <p><Link href={'/compounds/' + compound.slug}>{compound.name} reference data: CAS, formula, molecular weight{compound.sequence ? ' and sequence' : ''}</Link>.</p>}
        {item.id === 'documentation' && compound && publishedCompound(compound) && comparisonsFor(compound.slug).map(x => <p key={x.slug}><Link href={'/compare/' + x.slug}>{compoundAt(x.a)!.name} vs {compoundAt(x.b)!.name}: sequence and reference data side by side</Link>.</p>)}
        {item.id === 'documentation' && <p><CoaPopup product={product} label="Read this product's batch record and COA" className={styles.inlineCoa}/>. <Link href="/quality-standard#read-the-results">Understand purity and measured content</Link>.</p>}
      </article>)}
    </div>
  </section>
    {reference && <section className={styles.reference} aria-labelledby="product-reference-heading">
      <h2 id="product-reference-heading">{reference.name} reference data</h2>
      <p>{productLabel(product)} lists one compound, {reference.name}, under CAS {reference.cas}. These are the published reference values for that compound.</p>
      <dl className={styles.referenceFacts}>
        <div><dt>Molecular formula</dt><dd>{reference.formula}</dd></div>
        <div><dt>Molecular weight</dt><dd>{reference.weight} g/mol</dd></div>
        {reference.sequence && <div className={styles.wide}><dt>Sequence{reference.residues ? ` (${reference.residues} residues)` : ''}</dt><dd>{reference.sequence}</dd></div>}
        {reference.aliases.length > 0 && <div className={styles.wide}><dt>Also listed as</dt><dd>{reference.aliases.join(', ')}</dd></div>}
        <div><dt>CAS number</dt><dd>{reference.cas}</dd></div>
        <div><dt>PubChem record</dt><dd><a href={pubchemUrl(reference)} rel="noopener" target="_blank">CID {reference.cid}</a></dd></div>
      </dl>
      <p className={styles.referenceNote}>Formula{reference.sequence ? ', molecular weight and sequence' : ' and molecular weight'} come from PubChem CID {reference.cid}. Molecular weight is the computed average mass of the neutral structure; a salt form such as an acetate weighs more. These values describe the compound, not a lot: the purity and measured content reported for this product are in <a href={record ? batchPath(record) : '/testing?product=' + product.id}>its batch record</a>. <Link href={'/compounds/' + reference.slug}>Open the full {reference.name} reference page</Link>.</p>
    </section>}
    {listedCompounds.length > 0 && <section className={styles.reference} aria-labelledby="product-compounds-heading">
      <h2 id="product-compounds-heading">Reference data for each compound in {productLabel(product)}</h2>
      <p>{productLabel(product)} lists {listedCompounds.length === 2 ? 'two' : listedCompounds.length === 3 ? 'three' : listedCompounds.length} compounds: {listedCompounds.map(c => c.name).join(', ')}. These are the published reference values for each one.</p>
      <div className={styles.compoundTableWrap}><table className={styles.compoundTable}>
        <thead><tr><th scope="col">Compound</th><th scope="col">CAS number</th><th scope="col">Molecular formula</th><th scope="col">Molecular weight</th><th scope="col">PubChem record</th></tr></thead>
        <tbody>{listedCompounds.map(c => <tr key={c.slug}>
          <th scope="row"><Link href={'/compounds/' + c.slug}>{c.name}</Link></th><td>{c.cas}</td><td>{c.formula}</td><td>{c.weight} g/mol</td>
          <td><a href={pubchemUrl(c)} rel="noopener" target="_blank">CID {c.cid}</a></td>
        </tr>)}</tbody>
      </table></div>
      <p className={styles.referenceNote}>Formula and molecular weight come from each PubChem record. Molecular weight is the computed average mass of the neutral structure; a salt form such as an acetate weighs more. These values describe each compound, not a lot and not the amount of each compound in this product: the purity and measured content reported for this product are in <a href={record ? batchPath(record) : '/testing?product=' + product.id}>its batch record</a>.</p>
    </section>}
    {study && <section className={styles.research} aria-labelledby="product-research-heading">
      <h2 id="product-research-heading">{study.heading}</h2>
      <p>{study.identity}</p>
      <dl className={styles.studyFacts}>
        <div><dt>{study.materialLabel || 'Models studied'}</dt><dd>{study.models}</dd></div>
        <div><dt>Study focus</dt><dd>{study.focus}</dd></div>
      </dl>
      <p className={styles.citation}>Read the original study: <a href={study.url}>{study.citation}</a>.<span>DOI: {study.doi}</span></p>
      <p className={styles.studyLimits}>The study describes the authors&apos; materials and experimental setting. It does not verify a BIOMOD batch or establish suitability for human use. {study.materialNote && <>{study.materialNote} </>}<a href={record ? batchPath(record) : '/testing?product=' + product.id}>Review this product&apos;s batch record</a>.</p>
    </section>}
  </>;
}
