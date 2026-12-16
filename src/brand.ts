// Tokens oficiais da marca — espelho numérico do brandkit do site
// (website/src/brand/ace-brand.css, primitivas --ace-*), cuja fonte é
// assets/brand/03-cores/ace-colors.json. Mudar a marca: mude lá e aqui.
export const brand = Object.freeze({
  primary: 0x648de5,
  primaryDeep: 0x2d4780,
  primaryLight: 0x9eb7e5,
  eyes: 0xf1f1f1,
  background: 0x171717,
  online: 0x34b878,
  onlineText: 0x1f9e60,
  error: 0xe53e3e,
  unstable: 0x8c919a,
  canary: 0xf5841f,
} as const);

export type BrandPalette = typeof brand;
