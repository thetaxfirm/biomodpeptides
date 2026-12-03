"use client";
import { useState } from 'react';
import type { Product } from '@/lib/catalog';
import { eligibleDiscovery, orderHomeVials, productHeading } from '@/lib/product-discovery';
import { ProductCard } from './catalog';
const PAGE_SIZE = 16;
// `featured` shows that many reviewed vials as cards and lists the rest of the
// reviewed vials as plain links, so each keeps a home page link without a click.
export function HomeVials({ products, featured }: { products: Product[]; featured?: number }) {
  const vials = orderHomeVials(products);
  const eligible = vials.filter(eligibleDiscovery).length;
  const initialCount = featured ? Math.min(featured, eligible) : eligible;
  // Keep every reviewed vial visible as the catalog changes. Only extra browsing
  // is stateful, so a small reviewed group never fills its first page with holds.
  const [extraVisible, setExtraVisible] = useState(0);
  const shown = Math.min(initialCount + extraVisible, vials.length);
  const listed = vials.slice(shown, eligible);
  return <><div id="home-vial-grid" className="product-grid home-product-grid">{vials.slice(0, shown).map(product => <ProductCard key={product.id} product={product} showVialSizes/>)}</div><div className="home-load-more"><p role="status">Showing {shown} of {vials.length} lyophilized vials</p>{shown < vials.length && <button className="button button-dark" aria-controls="home-vial-grid" onClick={() => setExtraVisible(count => Math.min(count + PAGE_SIZE, vials.length - initialCount))}>Load more lyophilized vials</button>}</div>{listed.length > 0 && <nav className="home-vial-index" aria-label="More research vials"><p>More research vials</p><ul>{listed.map(product => <li key={product.id}><a href={'/product/' + product.slug}>{productHeading(product)}</a></li>)}</ul></nav>}</>;
}

// One row of reviewed products for a format other than vials. Reviewed products past
// `limit` are listed as plain links under `more`, so each keeps a home page link.
export function HomeFormat({ products, limit = 4, more }: { products: Product[]; limit?: number; more?: string }) {
  const eligible = products.filter(eligibleDiscovery);
  const listed = more ? eligible.slice(limit) : [];
  return <><div className="product-grid home-product-grid">{eligible.slice(0, limit).map(product => <ProductCard key={product.id} product={product}/>)}</div>{listed.length > 0 && <nav className="home-vial-index" aria-label={more}><p>{more}</p><ul>{listed.map(product => <li key={product.id}><a href={'/product/' + product.slug}>{productHeading(product)}</a></li>)}</ul></nav>}</>;
}
