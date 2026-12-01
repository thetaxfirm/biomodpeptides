import { type Product } from '@/lib/catalog';
import { softgelDetails } from '@/lib/softgel-details';
import { sprayDetails, spraySize, isBlend } from '@/lib/spray-details';

const amount = (value: string) => /\d/.test(value) ? value : 'Update in progress';

// The listed contents of one softgel or one spray bottle. Shown on the product
// page itself and reused as the last view of the spray gallery.
export function ProductContents({ product, heading = true }: { product: Product; heading?: boolean }) {
  const softgel = softgelDetails[product.id];
  const spray = sprayDetails[product.id];
  if (softgel) return <section className="product-contents" aria-label="Contents per softgel">{heading && <h2>Contents per softgel</h2>}<dl>{softgel.compounds.map(row => <div key={row.name}><dt>{row.name}</dt><dd>{amount(row.amount)}</dd></div>)}</dl></section>;
  if (!spray) return null;
  const blend = isBlend(spray);
  return <section className="product-contents" aria-label="Contents per bottle">{heading && <h2>Contents</h2>}<p className="product-contents-size">{spraySize}</p><p className="product-contents-label">{blend ? 'Compounds' : 'Compound'}</p><p className="product-contents-compounds">{spray.compounds.join(' + ')}</p><dl><div><dt>{blend ? 'Total blend per bottle' : 'Amount per bottle'}</dt><dd>{spray.perBottle}</dd></div>{spray.perSpray && <div><dt>{blend ? 'Total blend per spray' : 'Amount per spray'}</dt><dd>{spray.perSpray}</dd></div>}</dl>{blend && <p className="product-contents-note">Amounts are for the combined blend.</p>}</section>;
}
