// Spray contents, matching biomodpro.com (lib/product-amounts.ts there) and the
// supplied bottle label files. Totals describe the whole bottle. Blends have no
// verified split by compound, so only the combined amount is listed. The NOCTIS
// label prints no per-spray amount, so none is shown.
export type SprayDetails = { compounds: string[]; perBottle: string; perSpray?: string };
export const spraySize = '15 ml · 200 sprays';

export const sprayDetails: Record<number, SprayDetails> = {
  770: { compounds: ['Semax'], perBottle: '60 mg', perSpray: '0.3 mg' },
  771: { compounds: ['Selank'], perBottle: '60 mg', perSpray: '0.3 mg' },
  769: { compounds: ['Semax', 'Selank'], perBottle: '100 mg', perSpray: '0.5 mg' },
  772: { compounds: ['NAD+'], perBottle: '1000 mg', perSpray: '5 mg' },
  4357: { compounds: ['GHK-Cu'], perBottle: '100 mg', perSpray: '0.5 mg' },
  768: { compounds: ['GHK-Cu', 'BPC-157', 'KPV'], perBottle: '140 mg', perSpray: '0.7 mg' },
  773: { compounds: ['BPC-157'], perBottle: '50 mg', perSpray: '0.25 mg' },
  775: { compounds: ['Pinealon', 'Selank', 'DSIP', 'Oxytocin', 'Melatonin'], perBottle: '111 mg' },
  774: { compounds: ['Melanotan II'], perBottle: '20 mg', perSpray: '0.1 mg' },
  767: { compounds: ['PT-141', 'Oxytocin'], perBottle: '35 mg', perSpray: '175 mcg' },
};

export const isBlend = (details: SprayDetails) => details.compounds.length > 1;
export const sprayBottlesImage = (product: { slug: string }) => `/products/${product.slug}-bottles-v2.webp`;
export const sprayLabelImage = (product: { slug: string }) => `/products/${product.slug}-label-v2.png`;
