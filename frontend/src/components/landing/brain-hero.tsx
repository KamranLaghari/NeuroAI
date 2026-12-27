import { Activity, Brain, Clock3, Sparkles, Target } from "lucide-react";

/**
 * Decorative animated "neural constellation" brain used in the landing hero.
 * Pure SVG + CSS so it renders on the server and needs no JS.
 */
// Nodes 0–14 form the left hemisphere (10 outer + 5 medial), 15–19 sit on the midline
// (corpus callosum) and 20–34 are the mirrored right hemisphere. LINKS below relies on these indices.
const LEFT_NODES: [number, number, number][] = [
  [96, 112, 4.2],
  [74, 166, 3.2],
  [132, 148, 5],
  [66, 222, 3.4],
  [118, 214, 4.4],
  [104, 276, 3.2],
  [158, 124, 3.6],
  [164, 186, 5.2],
  [154, 252, 3.8],
  [176, 302, 3],
  [178, 118, 3.4],
  [172, 156, 4],
  [176, 200, 3.8],
  [180, 242, 3.4],
  [182, 282, 3.6],
];
const RIGHT_NODES: [number, number, number][] = LEFT_NODES.map(([x, y, r]) => [400 - x, y, r] as [number, number, number]);
const MID_NODES: [number, number, number][] = [
  [200, 96, 4],
  [200, 150, 3.4],
  [200, 204, 5.4],
  [200, 256, 3.6],
  [200, 304, 3.2],
];
const ALL_NODES = [...LEFT_NODES, ...MID_NODES, ...RIGHT_NODES];

const LINKS: [number, number][] = [
  // left hemisphere
  [0, 1], [0, 2], [0, 6], [0, 10], [1, 2], [1, 3], [1, 4], [1, 10], [2, 4], [2, 6], [2, 7], [2, 11],
  [3, 4], [3, 5], [4, 5], [4, 7], [4, 8], [4, 12], [5, 8], [5, 9], [6, 7], [6, 10], [6, 11], [7, 8],
  [7, 11], [7, 12], [7, 13], [8, 9], [8, 13], [8, 14], [9, 14], [10, 11], [11, 12], [12, 13], [13, 14],
  // right hemisphere (mirror)
  [20, 21], [20, 22], [20, 26], [20, 30], [21, 22], [21, 23], [21, 24], [21, 30], [22, 24], [22, 26], [22, 27], [22, 31],
  [23, 24], [23, 25], [24, 25], [24, 27], [24, 28], [24, 32], [25, 28], [25, 29], [26, 27], [26, 30], [26, 31], [27, 28],
  [27, 31], [27, 32], [27, 33], [28, 29], [28, 33], [28, 34], [29, 34], [30, 31], [31, 32], [32, 33], [33, 34],
  // callosum bridges
  [15, 16], [16, 17], [17, 18], [18, 19], [10, 16], [11, 17], [12, 17], [13, 18], [14, 18], [30, 16], [31, 17], [32, 17], [33, 18], [34, 18],
  [6, 15], [26, 15], [9, 19], [29, 19], [2, 16], [22, 16], [7, 17], [27, 17],
];

const ACCENTS = ["#a78bfa", "#818cf8", "#60a5fa", "#67e8f9", "#c4b5fd"];

function Node({ x, y, r, index }: { x: number; y: number; r: number; index: number }) {
  const color = ACCENTS[index % ACCENTS.length];
  const pulse = index % 5 === 0 || index === 17;
  return (
    <g>
      {pulse ? (
        <circle
          cx={x}
          cy={y}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="1.2"
          className="animate-signal"
          style={{ animationDelay: `${(index % 7) * 0.35}s`, transformOrigin: `${x}px ${y}px` }}
        />
      ) : null}
      <circle cx={x} cy={y} r={r + 4} fill={color} opacity="0.14" />
      <circle
        cx={x}
        cy={y}
        r={r}
        fill={color}
        className={pulse ? "animate-signal" : undefined}
        style={{ animationDelay: `${(index % 6) * 0.4}s` }}
      />
      <circle cx={x - r * 0.25} cy={y - r * 0.25} r={Math.max(0.8, r * 0.3)} fill="#ffffff" opacity="0.75" />
    </g>
  );
}

export function BrainHero() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[560px]">
      {/* ambient glows */}
      <div className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle_at_50%_45%,rgba(124,58,237,0.42),transparent_62%)] blur-2xl animate-glow" aria-hidden />
      <div className="absolute inset-[18%] rounded-full bg-[radial-gradient(circle_at_60%_60%,rgba(34,211,238,0.28),transparent_60%)] blur-2xl animate-glow" style={{ animationDelay: "1.6s" }} aria-hidden />

      {/* orbit rings */}
      <svg viewBox="0 0 560 560" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.55" />
            <stop offset="50%" stopColor="#60a5fa" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#67e8f9" stopOpacity="0.5" />
          </linearGradient>
          <linearGradient id="ringGrad2" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#818cf8" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <g className="animate-spin-slow" style={{ transformOrigin: "280px 280px" }}>
          <circle cx="280" cy="280" r="262" fill="none" stroke="url(#ringGrad)" strokeWidth="1" strokeDasharray="3 10" />
          <circle cx="280" cy="18" r="3.5" fill="#a78bfa" />
          <circle cx="542" cy="280" r="2.5" fill="#67e8f9" />
        </g>
        <g className="animate-spin-reverse" style={{ transformOrigin: "280px 280px" }}>
          <circle cx="280" cy="280" r="228" fill="none" stroke="url(#ringGrad2)" strokeWidth="1" strokeDasharray="60 22 8 22" />
          <circle cx="52" cy="280" r="3" fill="#60a5fa" />
        </g>
        <circle cx="280" cy="280" r="196" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
      </svg>

      {/* brain */}
      <svg viewBox="0 0 400 400" className="absolute inset-[13%] h-[74%] w-[74%] overflow-visible" role="img" aria-label="Illustration of an illuminated neural network shaped like a brain">
        <defs>
          <linearGradient id="brainStroke" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c4b5fd" />
            <stop offset="45%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#67e8f9" />
          </linearGradient>
          <radialGradient id="brainFill" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.22" />
            <stop offset="60%" stopColor="#7c3aed" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.02" />
          </radialGradient>
          <filter id="brainGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* hemisphere silhouettes */}
        <g filter="url(#brainGlow)">
          <path
            d="M200 64 C158 34 96 42 70 88 C32 106 18 156 36 194 C16 228 34 278 76 292 C92 328 142 346 200 324 Z"
            fill="url(#brainFill)"
            stroke="url(#brainStroke)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M200 64 C242 34 304 42 330 88 C368 106 382 156 364 194 C384 228 366 278 324 292 C308 328 258 346 200 324 Z"
            fill="url(#brainFill)"
            stroke="url(#brainStroke)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>
        {/* cortical folds */}
        <g fill="none" stroke="rgba(165,180,252,0.28)" strokeWidth="1.5" strokeLinecap="round">
          <path d="M92 112 C112 122 108 144 94 152" />
          <path d="M58 190 C80 186 92 200 88 220" />
          <path d="M96 262 C112 252 128 262 126 280" />
          <path d="M308 112 C288 122 292 144 306 152" />
          <path d="M342 190 C320 186 308 200 312 220" />
          <path d="M304 262 C288 252 272 262 274 280" />
        </g>
        <line x1="200" y1="68" x2="200" y2="322" stroke="rgba(196,181,253,0.35)" strokeWidth="1.4" strokeDasharray="4 6" />

        {/* synapse links */}
        <g strokeLinecap="round">
          {LINKS.map(([a, b], i) => {
            const [x1, y1] = ALL_NODES[a];
            const [x2, y2] = ALL_NODES[b];
            const active = i % 4 === 0;
            return (
              <line
                key={`${a}-${b}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={active ? "#a5b4fc" : "rgba(148,163,184,0.22)"}
                strokeWidth={active ? 1.3 : 0.9}
                strokeDasharray={active ? "5 7" : undefined}
                className={active ? "animate-signal" : undefined}
                style={{ animationDelay: `${(i % 9) * 0.3}s` }}
              />
            );
          })}
        </g>

        {/* nodes */}
        <g>
          {ALL_NODES.map(([x, y, r], index) => (
            <Node key={index} x={x} y={y} r={r} index={index} />
          ))}
        </g>
      </svg>

      {/* floating glass chips */}
      <div className="animate-float absolute left-0 top-[12%] hidden sm:block">
        <div className="glass flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 shadow-xl">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/20 text-violet-200">
            <Brain className="h-4 w-4" aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="text-[11px] text-slate-400">Memory exercises</p>
            <p className="text-[13px] font-semibold text-white">Numbers · Words · Patterns</p>
          </div>
        </div>
      </div>

      <div className="animate-float-slow absolute right-0 top-[26%] hidden sm:block">
        <div className="glass flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 shadow-xl">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-200">
            <Sparkles className="h-4 w-4" aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="text-[11px] text-slate-400">Gemini-powered</p>
            <p className="text-[13px] font-semibold text-white">Quizzes &amp; explanations</p>
          </div>
        </div>
      </div>

      <div className="animate-float absolute bottom-[11%] left-[4%] hidden sm:block" style={{ animationDelay: "1.2s" }}>
        <div className="glass flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 shadow-xl">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-200">
            <Clock3 className="h-4 w-4" aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="text-[11px] text-slate-400">Spaced repetition</p>
            <p className="text-[13px] font-semibold text-white">SM-2 style scheduling</p>
          </div>
        </div>
      </div>

      <div className="animate-float-slow absolute bottom-[6%] right-[3%] hidden sm:block" style={{ animationDelay: "0.6s" }}>
        <div className="glass flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 shadow-xl">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/20 text-blue-200">
            <Activity className="h-4 w-4" aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="text-[11px] text-slate-400">Your own data</p>
            <p className="text-[13px] font-semibold text-white">Stored &amp; charted</p>
          </div>
        </div>
      </div>

      <div className="animate-float absolute left-1/2 top-[2%] hidden -translate-x-1/2 md:block" style={{ animationDelay: "0.9s" }}>
        <div className="glass flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-cyan-100">
          <Target className="h-3.5 w-3.5" aria-hidden />
          Focus · Recall · Retain
        </div>
      </div>
    </div>
  );
}
