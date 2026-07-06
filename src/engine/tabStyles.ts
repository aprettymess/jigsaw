import { Rng, randRange, randSign } from './rng';
import type { CubicSegment, TabStyle } from './types';

/**
 * Edge shape builders. Every builder returns a chain of cubic bezier
 * segments in normalized edge space: start (0,0), end (1,0), with the bump
 * randomly flipped to either side (tab vs blank is decided per edge, and
 * both neighboring pieces reuse the exact same shape so they interlock).
 *
 * Parameters are randomized within bounded "families" so tabs remain
 * recognizably puzzle-like rather than arbitrary blobs (CLAUDE.md §4.1).
 */

class EdgeBuilder {
  private segments: CubicSegment[] = [];
  private px = 0;
  private py = 0;

  curveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void {
    this.segments.push({ c1: { x: c1x, y: c1y }, c2: { x: c2x, y: c2y }, to: { x, y } });
    this.px = x;
    this.py = y;
  }

  /** Straight run encoded as a cubic so every segment has a uniform type. */
  lineTo(x: number, y: number): void {
    const { px, py } = this;
    this.curveTo(px + (x - px) / 3, py + (y - py) / 3, px + (2 * (x - px)) / 3, py + (2 * (y - py)) / 3, x, y);
  }

  build(flip: boolean): CubicSegment[] {
    if (!flip) return this.segments;
    return this.segments.map((s) => ({
      c1: { x: s.c1.x, y: -s.c1.y },
      c2: { x: s.c2.x, y: -s.c2.y },
      to: { x: s.to.x, y: -s.to.y },
    }));
  }
}

/** Classic wavy jigsaw tab: pinched neck flaring into a round head. */
function classicEdge(rng: Rng): CubicSegment[] {
  const b = new EdgeBuilder();
  const mid = randRange(rng, 0.42, 0.58); // tab center along the edge
  const r = randRange(rng, 0.09, 0.12); // head radius
  const neck = r * randRange(rng, 0.5, 0.65); // neck half-width (< r => interlock)
  const headTop = randRange(rng, 0.2, 0.25); // total tab height
  const cy = headTop - r; // head circle center height
  const k = 0.5523 * r; // circle-to-bezier constant
  const kNeck = Math.min(k, cy * 0.8);
  const wave = randRange(rng, -0.015, 0.015); // gentle baseline waviness
  const a = mid - neck;
  const e = mid + neck;

  b.curveTo(a * 0.4, wave, a * 0.8, wave * 0.5, a, 0);
  // Neck rises vertically, flares outward into the head's leftmost point.
  b.curveTo(a, cy * 0.9, mid - r, cy - kNeck, mid - r, cy);
  // Two quarter-circle arcs over the head.
  b.curveTo(mid - r, cy + k, mid - k, headTop, mid, headTop);
  b.curveTo(mid + k, headTop, mid + r, cy + k, mid + r, cy);
  b.curveTo(mid + r, cy - kNeck, e, cy * 0.9, e, 0);
  b.curveTo(e + (1 - e) * 0.2, -wave * 0.5, e + (1 - e) * 0.6, -wave, 1, 0);
  return b.build(randSign(rng) < 0);
}

/** Angular dovetail: straight segments, wider at the top so pieces interlock. */
function geometricEdge(rng: Rng): CubicSegment[] {
  const b = new EdgeBuilder();
  const mid = randRange(rng, 0.45, 0.55);
  const baseW = randRange(rng, 0.06, 0.08);
  const topW = baseW * randRange(rng, 1.7, 2.1);
  const h = randRange(rng, 0.16, 0.2);

  b.lineTo(mid - baseW, 0);
  b.lineTo(mid - topW, h);
  b.lineTo(mid + topW, h);
  b.lineTo(mid + baseW, 0);
  b.lineTo(1, 0);
  return b.build(randSign(rng) < 0);
}

/** Minimal: a smooth, shallow half-ellipse bump with no pinch. */
function minimalEdge(rng: Rng): CubicSegment[] {
  const b = new EdgeBuilder();
  const mid = randRange(rng, 0.46, 0.54);
  const w = randRange(rng, 0.12, 0.15);
  const h = randRange(rng, 0.12, 0.16);
  const kw = 0.5523 * w;
  const kh = 0.5523 * h;

  b.lineTo(mid - w, 0);
  b.curveTo(mid - w, kh, mid - kw, h, mid, h);
  b.curveTo(mid + kw, h, mid + w, kh, mid + w, 0);
  b.lineTo(1, 0);
  return b.build(randSign(rng) < 0);
}

export function buildEdgeSegments(style: TabStyle, rng: Rng): CubicSegment[] {
  switch (style) {
    case 'geometric':
      return geometricEdge(rng);
    case 'minimal':
      return minimalEdge(rng);
    case 'classic':
    default:
      return classicEdge(rng);
  }
}
