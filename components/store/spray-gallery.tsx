'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Expand, ChevronLeft, ChevronRight } from 'lucide-react';
import { type Product } from '@/lib/catalog';
import { sprayBottlesImage, sprayLabelImage } from '@/lib/spray-details';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ProductContents } from './product-contents';

// Bottle views focus existing pixels of the supplied 1984 x 2114 front-and-back
// bottle picture. The label view is the supplied flat label file (769 x 591).
const views = [
  { id: 'front', label: 'Bottle front', source: 'bottles', bounds: [330, 230, 620, 1780] },
  { id: 'back', label: 'Bottle back', source: 'bottles', bounds: [1030, 230, 620, 1780] },
  { id: 'front-label', label: 'Front label', source: 'bottles', bounds: [420, 1170, 420, 700] },
  { id: 'back-label', label: 'Back label', source: 'bottles', bounds: [1118, 1170, 420, 700] },
  { id: 'label', label: 'Full label', source: 'label', bounds: [0, 0, 769, 591] },
  { id: 'contents', label: 'Contents', source: null, bounds: null },
] as const;
type View = typeof views[number];

function SprayView({ product, view, thumbnail = false }: { product: Product; view: View; thumbnail?: boolean }) {
  const titleId = useId();
  const clipId = useId();
  if (!view.bounds) return <span className="ingredient-thumbnail" aria-hidden="true">Contents<br/><small>View details</small></span>;
  const label = view.source === 'label';
  return <svg className="packaging-viewport" viewBox={view.bounds.join(' ')} preserveAspectRatio="xMidYMid meet" role={thumbnail ? undefined : 'img'} aria-hidden={thumbnail || undefined} aria-labelledby={thumbnail ? undefined : titleId}>
    {!thumbnail && <title id={titleId}>{`${product.name} spray · ${view.label}`}</title>}
    <defs><clipPath id={clipId}><rect x={view.bounds[0]} y={view.bounds[1]} width={view.bounds[2]} height={view.bounds[3]}/></clipPath></defs>
    <image href={label ? sprayLabelImage(product) : sprayBottlesImage(product)} width={label ? 769 : 1984} height={label ? 591 : 2114} clipPath={`url(#${clipId})`}/>
  </svg>;
}

export function SprayGallery({ product }: { product: Product }) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const enlargeButton = useRef<HTMLButtonElement>(null);
  const contentsButton = useRef<HTMLButtonElement>(null);
  const current = views[index];
  const contents = current.id === 'contents';
  const move = (direction: number) => setIndex(value => (value + direction + views.length) % views.length);
  return <div className="product-gallery softgel-product-gallery spray-product-gallery">
    <div className="softgel-gallery-stage">
      {contents ? <div className="softgel-ingredient-panel spray-contents-panel"><div className="ingredient-panel-heading"><h2>{product.name}</h2><p>Contents</p></div><ProductContents product={product} heading={false}/><a href={'/contact?subject=' + encodeURIComponent('Current label: ' + product.name)}>Request the current full label</a></div> : <button disabled={!ready} ref={enlargeButton} className="softgel-view-enlarge" onClick={() => setExpanded(true)} aria-label={'View larger: ' + product.name + ' ' + current.label.toLowerCase()}><SprayView product={product} view={current}/><span><Expand size={16}/> View larger</span></button>}
    </div>
    <div className="softgel-gallery-controls"><button disabled={!ready} aria-label="Previous product view" onClick={() => move(-1)}><ChevronLeft size={19}/></button><p aria-live="polite">{current.label} <span>{index + 1} / {views.length}</span></p><button disabled={!ready} aria-label="Next product view" onClick={() => move(1)}><ChevronRight size={19}/></button></div>
    <div className="softgel-gallery-thumbnails" aria-label="Bottle views, label and contents">{views.map((view, i) => <button disabled={!ready} key={view.id} ref={view.id === 'contents' ? contentsButton : undefined} onClick={() => setIndex(i)} aria-pressed={index === i} aria-label={'Show ' + view.label.toLowerCase()}><span className="softgel-thumbnail-image"><SprayView product={product} view={view} thumbnail/></span><span className="softgel-thumbnail-label">{view.label}</span></button>)}</div>
    {!contents && <p className="gallery-caption">Views show the supplied label artwork on the bottle. The lot and dates printed on your bottle may differ.</p>}
    <Dialog open={expanded} onOpenChange={setExpanded}><DialogContent className="product-image-dialog softgel-image-dialog" onCloseAutoFocus={event => { event.preventDefault(); (contents ? contentsButton : enlargeButton).current?.focus(); }}><DialogTitle>{product.name} · {current.label}</DialogTitle><DialogDescription>Enlarged view of the supplied label artwork. For the listed amounts, select Contents below.</DialogDescription><div className="expanded-packaging-view"><SprayView product={product} view={current}/></div><button className="button button-dark" onClick={() => { setIndex(views.findIndex(view => view.id === 'contents')); setExpanded(false); }}>View contents</button></DialogContent></Dialog>
  </div>;
}
