import { FAQ } from '@/components/store/content';
import { ArrowUpRight } from 'lucide-react';
import { PackOffers } from '@/components/store/catalog';
import { products } from '@/lib/catalog';
import { orderHomeVials, eligibleDiscovery } from '@/lib/product-discovery';
import { HomeVials, HomeFormat } from '@/components/store/home-vials';
import { routeMetadata, requestSEO, routeStructuredData, jsonLd } from '@/lib/seo';
const homeCollections = [
  { id: 'vials', name: 'Lyophilized vials', category: 'research-compounds', description: 'Freeze-dried compounds for laboratory research.', href: '/shop', link: 'View research vials', products: ['bpc-157-10mg', 'tb500-10mg', 'ghk-cu-50mg', 'mots-c-10mg', 'mots-c-40mg', 'aod-9604-10mg', 'ss-31-10mg', 'ss-31-50mg'] },
];
const inFormat = (category: string, first: string) => products.filter(p => p.categories.some(c => c.slug === category) && eligibleDiscovery(p)).sort((a, b) => Number(b.slug === first) - Number(a.slug === first));
const homeFormats = [
  { id: 'softgels', name: 'Softgels', description: 'Softgel products for laboratory research.', href: '/softgels', link: 'View all softgels', more: 'More softgels', products: inFormat('softgels', 'softgel-bionic-bpc-157-arginate-kpv-vitamin-e') },
  { id: 'sprays', name: 'Sprays', description: 'Spray products for laboratory research.', href: '/collections/research-sprays', link: 'View all sprays', more: 'More sprays', products: inFormat('spray-products', 'forge-bpc-157-spray') },
];
export const dynamic = 'force-dynamic';
type Props = { searchParams: Promise<Record<string, string | string[]>> };
const queryParams = (query: Record<string, string | string[]>) => new URLSearchParams(Object.entries(query).flatMap(([key, value]) => (Array.isArray(value) ? value : [value]).map(v => [key, v])));
export async function generateMetadata({searchParams}: Props){return routeMetadata('/',queryParams(await searchParams),await requestSEO());}
export default async function Home({searchParams}: Props){const data=queryParams(await searchParams).size?null:await routeStructuredData('/',await requestSEO());return <main id="main-content" data-traffic-path="/">{data&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd(data)}}/>}
  <section className="home-hero" aria-labelledby="home-hero-title">
    <div className="home-hero-stage"><div className="home-hero-canvas">
      <img src="/brand/biomod-research-by-design-plum-v40.webp" alt="Biomod. Research, by design. An AZURE softgel bottle, a BPC-157 10 mg vial and a FORGE spray bottle on a plum surface." width={2172} height={724} fetchPriority="high"/>
      <a className="home-hero-spot spot-softgels" href="/softgels" aria-label="Softgels"><span>Softgels</span></a>
      <a className="home-hero-spot spot-vials" href="/shop" aria-label="Vials"><span>Vials</span></a>
      <a className="home-hero-spot spot-sprays" href="/collections/research-sprays" aria-label="Sprays"><span>Sprays</span></a>
    </div></div>
    <div className="home-hero-bar wrap"><div><h1 id="home-hero-title">Buy research compounds.</h1><p>Biomod Research Supply Company: lyophilized vials for laboratory research. Not for human or animal use.</p></div><a className="button button-gold" href="/shop">Shop research compounds <ArrowUpRight size={18}/></a></div>
  </section>
  <div className="brand-principles wrap"><span>U.S. Marine Corps veteran owned</span><span>1, 3, 5 & 10 packs</span><a href="/testing">Open batch documentation <ArrowUpRight size={16}/></a></div>
  {homeCollections.map(collection => <section className="home-product-section wrap" id={'home-' + collection.id} data-category={collection.category} key={collection.id} aria-labelledby={'home-' + collection.id + '-title'}><header className="home-collection-heading"><div><h2 id={'home-' + collection.id + '-title'}>{collection.name}</h2><p>{collection.description}</p></div><a className="editorial-link" href={collection.href}>{collection.link}<ArrowUpRight size={18}/></a></header><PackOffers/><HomeVials featured={8} products={orderHomeVials([...collection.products.map(slug => products.find(p => p.slug === slug)).filter((p): p is NonNullable<typeof p> => !!p), ...products.filter(p => p.categories.some(c => c.slug === collection.category) && !collection.products.includes(p.slug))])}/></section>)}
  <div className="home-formats wrap">{homeFormats.map(format => <section className="home-format" id={'home-' + format.id} key={format.id} aria-labelledby={'home-' + format.id + '-title'}><header className="home-collection-heading"><div><h2 id={'home-' + format.id + '-title'}>{format.name}</h2><p>{format.description}</p></div><a className="editorial-link" href={format.href}>{format.link}<ArrowUpRight size={18}/></a></header><HomeFormat products={format.products} limit={2} more={format.more}/></section>)}</div>
  <section className="documentation-story"><div className="wrap documentation-layout"><div><h2>Check the batch.</h2><p>Find the listed lot, compare it with the certificate and read the original report. Missing documents and lot mismatches are marked in the library.</p><a className="editorial-link" href="/testing">Explore batch records <ArrowUpRight size={20}/></a></div><div className="document-route"><a href="/testing"><div><strong>Find the product</strong><p>Search a compound, product, or lot.</p></div><ArrowUpRight size={19}/></a><a href="/quality-standard"><div><strong>Understand the record</strong><p>Identity, purity, and measured content.</p></div><ArrowUpRight size={19}/></a><a href="/contact?subject=Batch%20documentation"><div><strong>Ask about a batch</strong><p>Contact us about missing or mismatched records.</p></div><ArrowUpRight size={19}/></a></div></div></section>
  <section className="pack-story wrap"><div className="pack-story-title"><h2>Save your pack.</h2><p>Choose 1, 3, 5 or 10 research vials. Save the product list for your next order.</p><a className="button button-dark" href="/multi-pack">Build and save a pack <ArrowUpRight size={18}/></a></div><div className="pack-size-display" aria-label="Available pack sizes">{[1,3,5,10].map(n=><a href={'/multi-pack?size='+n} key={n}><span>{n.toString().padStart(2,'0')}</span><small>{n===1?'One product':'Products per pack'}</small><ArrowUpRight size={18}/></a>)}</div></section>
  <section className="home-faq wrap"><div className="section-intro"><h2>Ordering questions</h2><a className="editorial-link" href="/contact">Ask Biomod <ArrowUpRight size={18}/></a></div><FAQ/></section>
  <div className="research-footer-note wrap">For laboratory research only. Not for human or animal use. Age 21+.</div>
 </main>}
