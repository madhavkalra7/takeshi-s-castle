// Graphics tiers. Within a tier the internal resolution also adapts so the
// game holds its frame rate; if even the floor is too slow it steps down a tier.
export const TIERS = {
  low: {
    pbr: false,
    dpr: 0.85,
    floor: 0.6,
    shadow: 0,
    chars: "low",
    trees: 0.45,
    crowd: 0.45,
    normals: false,
    post: false,
    msaa: false,
    tex: 512,
    terrain: 0.5,
  },
  medium: {
    pbr: false,
    dpr: 1,
    floor: 0.65,
    shadow: 1024,
    chars: "low",
    trees: 0.75,
    crowd: 0.75,
    normals: true,
    post: false,
    msaa: false,
    tex: 1024,
    terrain: 0.75,
  },
  high: {
    pbr: true,
    dpr: 1.35,
    floor: 0.7,
    shadow: 2048,
    chars: "high",
    trees: 1,
    crowd: 1,
    normals: true,
    post: false,
    msaa: true,
    tex: 1024,
    terrain: 1,
  },
  ultra: {
    pbr: true,
    dpr: 2,
    floor: 0.8,
    shadow: 3072,
    chars: "high",
    trees: 1.4,
    crowd: 1,
    normals: true,
    post: true,
    msaa: true,
    tex: 1024,
    terrain: 1,
  },
};
// Frames a second to choose from. More than the screen shows is never drawn.
export const RATES = [30, 60, 90, 120];
export const rateFor = (saved, tier, touch) =>
  RATES.includes(+saved) ? +saved : tier.pbr && !touch ? 120 : 60;
// How often a screen refreshes, from the time between its last frames.
export function refresh(gaps) {
  if (gaps.length < 20) return 60;
  const mid = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
  return [60, 72, 75, 90, 100, 120, 144, 165, 240].reduce((a, b) =>
    Math.abs(1000 / b - mid) < Math.abs(1000 / a - mid) ? b : a,
  );
}
export const ORDER = ["low", "medium", "high", "ultra"];
export function detect() {
  const saved = localStorage.getItem("hl-quality");
  if (TIERS[saved]) return saved;
  const phone = matchMedia("(pointer: coarse)").matches;
  let gpu = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    gpu = String(
      gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
    );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {}
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return "low";
  if (phone) return (navigator.deviceMemory || 4) >= 6 ? "medium" : "low";
  if (/RTX|RX [6-9]\d{3}|Apple M[2-9]|Arc/i.test(gpu)) return "ultra";
  if (/GTX|Radeon|Apple/i.test(gpu)) return "high";
  if (/HD Graphics|UHD|Mali|Adreno/i.test(gpu)) return "low";
  return "medium";
}
