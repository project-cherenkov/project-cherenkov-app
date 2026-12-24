// How tall each engine is once loaded, so its placeholder holds that height and
// nothing below jumps when the chunk arrives. The `lg:` figures were measured
// in a browser at 1280 px (projectile and binary search 596 px, eccentric
// orbit 599, blackbody 827, sidereal day 1190); the smaller-screen floors are
// estimates, since a phone has not been measured. Full class names, so
// Tailwind can see them. Engines not listed keep the generic placeholder.
export const VIZ_PLACEHOLDER_HEIGHT: Record<string, string> = {
  "graph-array-stepper": "min-h-[24rem] lg:min-h-[37.25rem]",
  "trajectory-sandbox": "min-h-[24rem] lg:min-h-[37.25rem]",
  "orbital-sandbox": "min-h-[24rem] lg:min-h-[37.5rem]",
  "blackbody-spectrum-comparison": "min-h-[28rem] lg:min-h-[51.75rem]",
  "relative-period-sandbox": "min-h-[32rem] lg:min-h-[74.5rem]",
  "earth-precession-sandbox": "min-h-[32rem] lg:min-h-[51rem]",
};
export const VIZ_PLACEHOLDER_DEFAULT = "min-h-64";
