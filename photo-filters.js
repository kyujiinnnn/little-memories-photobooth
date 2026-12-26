export const photoFilters = {
  natural: 'none',
  warm: 'sepia(.18) saturate(1.12) hue-rotate(-8deg)',
  'soft-pink': 'sepia(.13) saturate(1.12) hue-rotate(325deg) brightness(1.04)',
  mono: 'grayscale(1) contrast(1.08)',
  vintage: 'sepia(.3) saturate(.82) contrast(.94)',
  cool: 'saturate(.92) hue-rotate(8deg)'
};

export function getPhotoFilterCss(name) {
  return photoFilters[name] || photoFilters.natural;
}
