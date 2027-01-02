/** Where the Warper takes you: along your aim, and never through anything. */
import { BODY_R, STEP_UP, isFree, type Box, type V3 } from "./arena";

/** How far apart the spots it tries are. Thinner than any wall, so none is ever skipped. */
const STRIDE = 0.12;
/** The most it lifts you, so that it isn't a way onto every roof. */
export const WARP_RISE = 4.5;
/** It stops this far in front of an enemy, near enough to hit them. */
const ARM = 1.25;

export function warpSpot(
  boxes: Box[],
  edge: { halfX: number; halfZ: number },
  from: V3,
  dir: V3,
  metres: number,
  tall: number,
  foes: V3[],
): V3 {
  const at = { ...from };
  for (let gone = 0; gone < metres; gone += STRIDE) {
    const x = at.x + dir.x * STRIDE;
    const z = at.z + dir.z * STRIDE;
    if (Math.abs(x) > edge.halfX - BODY_R || Math.abs(z) > edge.halfZ - BODY_R) break;
    const y = Math.max(0, Math.min(from.y + WARP_RISE, at.y + dir.y * STRIDE));
    // straight there, or level along a floor or a ceiling, or up a small step
    const next = [y, at.y, at.y + STEP_UP].find((h) => isFree(boxes, x, h, z, BODY_R, tall));
    if (next === undefined) break;
    const met = foes.some((p) => {
      const near = Math.hypot(p.x - x, p.z - z);
      const closer = near < Math.hypot(p.x - at.x, p.z - at.z);
      return near < ARM && closer && Math.abs(p.y - next) < 1.6;
    });
    if (met) break;
    at.x = x;
    at.y = next;
    at.z = z;
  }
  return at;
}
