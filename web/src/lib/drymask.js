// Punch #106 (Matthew 11-18): the map photo is a summer (full pool) photo, so with "Today" picked only the depth lines
// moved. This paints the lake bottom that is DRY at today's level over the photo, so the lake shows its real size.
// Input = web/public/depth/bottom.png (tools/build_contours.py: gray = (elevation − offset) × scale inside the lake,
// alpha 0 outside) + bottom.json (bounds, offset, scale).
export const DRY_RGBA = [172, 138, 96, 205];   // exposed mud / rock bank

/** RGBA pixels for the overlay: dry lake bottom (elevation above `level`) tinted, everything else transparent.
 *  src = {data: RGBA bytes of bottom.png, width, height}. Returns {data, dry} (dry = count of dry pixels). */
export function dryMask(src, meta, level, color = DRY_RGBA) {
  const n = src.width * src.height, out = new Uint8ClampedArray(n * 4);
  // pixels at or below this gray value are under water
  const cut = (level - meta.offset) * meta.scale;
  let dry = 0;
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    if (src.data[k + 3] < 128) continue;             // outside the lake
    if (src.data[k] <= cut) continue;                // under water today
    out[k] = color[0]; out[k + 1] = color[1]; out[k + 2] = color[2]; out[k + 3] = color[3]; dry++;
  }
  return { data: out, dry };
}
