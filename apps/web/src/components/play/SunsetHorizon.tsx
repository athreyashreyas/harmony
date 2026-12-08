import { useId, type CSSProperties } from 'react';
import {
  BRIDGE,
  CLOUDS_HIGH,
  CLOUDS_LOW,
  FAR,
  GLINTS,
  GULLS,
  H,
  HOTEL_ART,
  LAMPS,
  LIFEGUARD,
  PALMS,
  RAILING,
  SAILBOAT,
  SHORE,
  SPEEDBOAT,
  STARS,
  SUN_R,
  SUN_X,
  W,
  WALL,
} from './horizonArt';

// The bottom of the Open World card: the bay at sunset, painted like a travel
// poster. The scene runs back to front in depth: sky and sun, the far shore
// and causeway in the haze, the deco hotels, the bay with its reflections and
// the sun's path, then the promenade with its railing, lamps, lifeguard tower
// and palms. Shapes live in horizonArt.ts; every colour here is a theme token
// (--hz-* in tokens.css), so the same scene is golden hour by day and the
// minute after sunset in Neon Nights, windows and neon coming on.
//
// A worn paint job keeps only the silhouettes, in shadow tones over the paint.

/** CSS custom properties can drive opacity, but React types it as a number. */
const op = (name: string) => ({ opacity: `var(${name})` }) as unknown as CSSProperties;
const fill = (v: string): CSSProperties => ({ fill: v });

/** Shadow tones for a worn paint job, so the scene never fights the paint. */
const PLAIN = {
  '--hz-far': 'rgb(0 0 0 / 0.16)',
  '--hz-far-lit': 'transparent',
  '--hz-bridge': 'rgb(0 0 0 / 0.22)',
  '--hz-mid': 'rgb(0 0 0 / 0.32)',
  '--hz-mid-lit': 'transparent',
  '--hz-mid-face': 'transparent',
  '--hz-ledge': 'rgb(0 0 0 / 0.1)',
  '--hz-near': 'rgb(0 0 0 / 0.55)',
  '--hz-near-lit': 'transparent',
  '--hz-ring': 'transparent',
  '--hz-lit': '0',
  '--hz-neon': '0',
  '--hz-lamp': '0',
  '--hz-globe': 'rgb(0 0 0 / 0.55)',
  '--hz-flag': 'rgb(0 0 0 / 0.55)',
} as CSSProperties;

export default function SunsetHorizon({ sky = true }: { sky?: boolean }) {
  const id = useId().replace(/:/g, '');
  const ref = (name: string) => `hz-${name}-${id}`;
  const url = (name: string) => `url(#${ref(name)})`;

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 block h-[140px] overflow-hidden"
      style={sky ? undefined : PLAIN}
    >
      <svg
        className="absolute bottom-0 left-1/2 h-full w-[max(100%,600px)] -translate-x-1/2"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMax slice"
      >
        <defs>
          {/* A wide, flat halo for the whole sky, and a tight one for the sun. */}
          <radialGradient
            id={ref('halo')}
            gradientUnits="userSpaceOnUse"
            cx={SUN_X}
            cy={SHORE - 6}
            r="170"
            gradientTransform={`translate(0 ${(SHORE - 6) * 0.62}) scale(1 0.38)`}
          >
            <stop offset="0" style={{ stopColor: 'var(--hz-halo)', stopOpacity: 0.7 }} />
            <stop offset="0.25" style={{ stopColor: 'var(--hz-halo)', stopOpacity: 0.4 }} />
            <stop offset="0.6" style={{ stopColor: 'var(--hz-halo)', stopOpacity: 0.1 }} />
            <stop offset="1" style={{ stopColor: 'var(--hz-halo)', stopOpacity: 0 }} />
          </radialGradient>
          <radialGradient id={ref('corona')}>
            <stop offset="0.4" style={{ stopColor: 'var(--hz-sun-rim)', stopOpacity: 0.45 }} />
            <stop offset="1" style={{ stopColor: 'var(--hz-sun-rim)', stopOpacity: 0 }} />
          </radialGradient>
          <radialGradient id={ref('sun')} cx="0.5" cy="0.38" r="0.62">
            <stop offset="0.45" style={{ stopColor: 'var(--hz-sun)' }} />
            <stop offset="1" style={{ stopColor: 'var(--hz-sun-rim)' }} />
          </radialGradient>
          <linearGradient id={ref('water')} gradientUnits="userSpaceOnUse" x1="0" y1={SHORE} x2="0" y2={WALL}>
            <stop offset="0" style={{ stopColor: 'var(--hz-water-top)' }} />
            <stop offset="1" style={{ stopColor: 'var(--hz-water-bottom)' }} />
          </linearGradient>
          <linearGradient id={ref('haze')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--hz-haze)', stopOpacity: 0 }} />
            <stop offset="0.75" style={{ stopColor: 'var(--hz-haze)', stopOpacity: 0.75 }} />
            <stop offset="1" style={{ stopColor: 'var(--hz-haze)', stopOpacity: 0 }} />
          </linearGradient>
          <radialGradient id={ref('lamp')}>
            <stop offset="0" style={{ stopColor: 'var(--hz-globe)', stopOpacity: 0.75 }} />
            <stop offset="1" style={{ stopColor: 'var(--hz-globe)', stopOpacity: 0 }} />
          </radialGradient>
          {/* Ripples: reflections are seen through thin horizontal slats. */}
          <pattern id={ref('slats')} patternUnits="userSpaceOnUse" width="7" height="2.3">
            <rect width="5.6" height="1.4" fill="#fff" />
          </pattern>
          <mask id={ref('ripple')}>
            <rect x="0" y={SHORE} width={W} height={WALL - SHORE} fill={url('slats')} />
          </mask>
          <filter id={ref('glow')} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="0.9" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={ref('grain')} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
            <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.6 0" />
          </filter>
        </defs>

        {sky && (
          <g>
            {/* Night sky: stars, a few of them twinkling. */}
            <g style={{ fill: '#fff', ...op('--hz-stars') }}>
              {STARS.filter((s) => !s[3]).map(([x, y, r], i) => (
                <circle key={i} cx={x} cy={y} r={r} />
              ))}
              <g className="hz-twinkle">
                {STARS.filter((s) => s[3]).map(([x, y, r], i) => (
                  <circle key={i} cx={x} cy={y} r={r} />
                ))}
              </g>
            </g>

            {/* High cloud banks, lit from underneath, drifting. */}
            <g className="hz-drift">
              <path d={CLOUDS_HIGH} transform="translate(0 1.3)" style={fill('var(--hz-cloud-lit)')} />
              <path d={CLOUDS_HIGH} style={fill('var(--hz-cloud-high)')} />
            </g>

            {/* The light, then the sun inside it. */}
            <rect x="0" y="0" width={W} height={SHORE} fill={url('halo')} />
            <g style={{ transform: 'translateY(var(--hz-sun-drop))', ...op('--hz-sun-opacity') }}>
              <circle cx={SUN_X} cy={SHORE - 4} r={SUN_R * 1.9} fill={url('corona')} />
              <circle cx={SUN_X} cy={SHORE - 4} r={SUN_R} fill={url('sun')} />
            </g>

            {/* Low strata drawn across the sun. */}
            <path d={CLOUDS_LOW} transform="translate(0 0.7)" style={fill('var(--hz-cloud-lit)')} />
            <path d={CLOUDS_LOW} style={fill('var(--hz-cloud)')} />

            <path d={GULLS} className="hz-birds" fill="none" strokeWidth="0.55" strokeLinecap="round" style={{ stroke: 'var(--hz-gull)' }} />
          </g>
        )}

        {/* Far shore: glass towers in the haze, each with a sunlit edge. */}
        <path d={FAR.body} style={fill('var(--hz-far)')} />
        <path d={FAR.lit} style={fill('var(--hz-far-lit)')} />
        {FAR.lights.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="0.55" style={{ fill: '#ff4d6d', ...op('--hz-lit') }} />
        ))}

        {/* The causeway, crossing under the sun, its lamps on after dark. */}
        <path d={BRIDGE.deck} style={fill('var(--hz-bridge)')} />
        <g filter={url('glow')} style={{ fill: 'var(--hz-window)', ...op('--hz-lit') }}>
          {BRIDGE.lamps.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="0.5" />
          ))}
        </g>

        {/* Haze where the far shore meets the water. */}
        {sky && <rect x="0" y={SHORE - 9} width={W} height="11" fill={url('haze')} />}

        {/* The deco hotels: ledges, windows, a sunlit edge, neon after dark. */}
        <path d={HOTEL_ART.body} style={fill('var(--hz-mid)')} />
        <path d={HOTEL_ART.face} style={fill('var(--hz-mid-face)')} />
        <path d={HOTEL_ART.lit} style={fill('var(--hz-mid-lit)')} />
        <path d={HOTEL_ART.ledges} style={fill('var(--hz-ledge)')} />
        <path d={HOTEL_ART.windows} style={{ fill: 'var(--hz-window)', ...op('--hz-lit') }} />
        <g filter={url('glow')} fill="none" strokeLinecap="round" style={op('--hz-neon')}>
          <path d={HOTEL_ART.neonPink} strokeWidth="0.6" style={{ stroke: 'var(--hz-neon-pink)' }} />
          <path d={HOTEL_ART.neonPeach} strokeWidth="0.7" style={{ stroke: 'var(--hz-neon-peach)', fill: 'var(--hz-neon-peach)' }} />
        </g>
        {HOTEL_ART.lights.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="0.7" style={{ fill: '#ff4d6d', ...op('--hz-lit') }} />
        ))}

        {/* The bay: colour, mirrored skyline through ripples, the sun's path. */}
        <rect x="0" y={SHORE} width={W} height={WALL - SHORE} style={fill(sky ? url('water') : 'rgb(0 0 0 / 0.24)')} />
        {sky && (
          <>
            <g mask={url('ripple')} style={op('--hz-reflect')}>
              <g transform={`translate(0 ${SHORE * 2}) scale(1 -1)`}>
                <path d={FAR.body} style={fill('var(--hz-far)')} />
                <path d={BRIDGE.deck} style={fill('var(--hz-bridge)')} />
                <path d={HOTEL_ART.body} style={fill('var(--hz-mid)')} />
              </g>
            </g>
            <g style={fill('var(--hz-glint)')}>
              {GLINTS.map((g, i) => (
                <path key={i} d={g.d} opacity={g.o} className={i % 2 ? 'hz-shimmer-a' : 'hz-shimmer-b'} />
              ))}
            </g>
            <path d={SAILBOAT.hull} style={fill('var(--hz-mid)')} />
            <path d={SAILBOAT.sails} style={fill('var(--hz-sail)')} />
            <g className="hz-boat">
              <g transform={`translate(0 ${SHORE + 12})`}>
                <path d={SPEEDBOAT.wake} fill="none" strokeWidth="0.5" strokeLinecap="round" style={{ stroke: 'var(--hz-glint)', opacity: 0.7 }} />
                <path d={SPEEDBOAT.spray} style={{ fill: 'var(--hz-glint)', opacity: 0.8 }} />
                <path d={SPEEDBOAT.cabin} style={fill('var(--hz-mid)')} />
                <path d={SPEEDBOAT.hull} style={fill('var(--hz-near)')} />
                <path d={SPEEDBOAT.stripe} strokeWidth="0.45" style={{ stroke: 'var(--hz-neon-pink)' }} />
              </g>
            </g>
          </>
        )}

        {/* The promenade: sea wall, railing and ground, nearest and darkest. */}
        <path d={RAILING} style={fill('var(--hz-near)')} />
        <rect x="0" y={WALL} width={W} height={H - WALL} style={fill('var(--hz-near)')} />
        <rect x="0" y={WALL} width={W} height="0.6" style={fill('var(--hz-near-lit)')} />

        {/* Lamps, with a pool of light once they come on. */}
        {LAMPS.map((l, i) => (
          <g key={i}>
            <circle cx={l.glow[0]} cy={l.glow[1]} r="9" fill={url('lamp')} style={op('--hz-lamp')} />
            <path d={l.post} style={fill('var(--hz-near)')} />
            <path d={l.globes} style={fill('var(--hz-globe)')} />
          </g>
        ))}

        {/* The lifeguard tower. */}
        <path d={LIFEGUARD.structure} style={fill('var(--hz-near)')} />
        <path d={LIFEGUARD.braces} fill="none" strokeWidth="0.55" style={{ stroke: 'var(--hz-near)' }} />
        <path d={LIFEGUARD.window} style={{ fill: 'var(--hz-window)', ...op('--hz-lit') }} />
        <path d={LIFEGUARD.flag} style={fill('var(--hz-flag)')} />

        {/* Palms: trunk with rings and a sunlit edge, then the crown. */}
        {PALMS.map((p, i) => (
          <g key={i} strokeLinecap="round">
            <path d={p.trunk} style={fill('var(--hz-near)')} />
            <path d={p.rings} fill="none" strokeWidth={0.32 * p.s} style={{ stroke: 'var(--hz-ring)' }} />
            <path d={p.rim} fill="none" strokeWidth={0.45 * p.s} style={{ stroke: 'var(--hz-near-lit)' }} />
            <path d={p.spines} fill="none" strokeWidth={0.9 * p.s} style={{ stroke: 'var(--hz-near)' }} />
            <path d={p.leaves} style={fill('var(--hz-near)')} />
            <path d={p.nuts} style={fill('var(--hz-near)')} />
          </g>
        ))}

        {/* A whisper of print grain, so it reads as a poster. */}
        {sky && <rect x="0" y="0" width={W} height={H} filter={url('grain')} opacity="0.08" />}
      </svg>
    </span>
  );
}
