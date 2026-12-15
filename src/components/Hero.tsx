export interface HeroLayerSummary {
  number: number;
  name: string;
  lit: boolean;
  status: string;
}

interface HeroProps {
  demoRibbonOn: boolean;
  onToggleDemoRibbon: () => void;
  layers: HeroLayerSummary[];
}

export function Hero({ demoRibbonOn, onToggleDemoRibbon, layers }: HeroProps) {
  return (
    <div className="wrap hero-sec" id="top">
      <div className="grid items-start gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <span className="hero-tag in" style={{ '--d': 0 } as React.CSSProperties}>
            <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true">
              <g stroke="#581B32" strokeWidth="1.6" strokeLinecap="round">
                <path d="M2 4v4M6 2v8M10 0v12M14 3v6M17 5v2" />
              </g>
            </svg>
            Voice as a Vital Sign
          </span>

          <h1 className="aarohi-h1 in max-w-[11.5ch]" style={{ '--d': 120 } as React.CSSProperties}>
            Your voice tells a story. <em className="accent">Let’s listen.</em>
          </h1>

          <p
            className="in mt-6 max-w-[30rem] text-[1.2rem] text-[#80505D]"
            style={{ '--d': 260 } as React.CSSProperties}
          >
            Aarohi notices how your voice changes from your own usual, and explains what it found.
          </p>

          <div className="in mt-8 flex flex-wrap gap-3" style={{ '--d': 380 } as React.CSSProperties}>
            <button
              type="button"
              className="btn-pill mag"
              aria-pressed={demoRibbonOn}
              onClick={onToggleDemoRibbon}
            >
              <span className="live-dot" aria-hidden="true" />
              <span>{demoRibbonOn ? 'Listening (demo)' : 'Hear the ribbon'}</span>
            </button>
            <a className="btn-pill ghost mag" href="#layers">
              Explore the layers <span className="ar" aria-hidden="true">→</span>
            </a>
          </div>

          <p
            className="in mt-5 text-[0.82rem] text-[#80505D]"
            style={{ '--d': 480 } as React.CSSProperties}
          >
            Move your pointer across the ribbon, or scroll down for a real 30-second check-in. A
            wellbeing tool, not a medical diagnosis.
          </p>
        </div>

        <aside
          className="glass in rounded-[28px] p-5 lg:col-span-4"
          style={{ '--d': 420 } as React.CSSProperties}
          aria-label="Layer stack progress"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="lbl">Aarohi layer stack</span>
            <span className="tabular-nums text-xs font-medium text-[#581B32]">
              {layers.filter((l) => l.lit).length} / {layers.length} lit
            </span>
          </div>
          <div className="space-y-2">
            {layers.map((layer) => (
              <a
                key={layer.number}
                href={`#layer-${layer.number}`}
                className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs transition ${
                  layer.lit
                    ? 'border-[#581B32]/30 bg-[#581B32] text-[#FFF8E7] shadow-sm'
                    : 'border-[#581B32]/12 bg-white/55 text-[#391220] hover:bg-white/80'
                }`}
              >
                <span className="font-semibold">
                  L{String(layer.number).padStart(2, '0')} · {layer.name}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    layer.lit
                      ? 'bg-[#FFF8E7]/20 text-[#FFF8E7]'
                      : 'bg-[#581B32]/8 text-[#80505D]'
                  }`}
                >
                  {layer.status}
                </span>
              </a>
            ))}
          </div>
        </aside>
      </div>

      <div className="hero-strip glass in" style={{ '--d': 600 } as React.CSSProperties}>
        <div>
          <b>Personal baseline</b>
          <span>Compared with you</span>
        </div>
        <div>
          <b>Explained changes</b>
          <span>Plain words, with doubts</span>
        </div>
        <div>
          <b>Adaptive questions</b>
          <span>One at a time</span>
        </div>
        <div>
          <b>You stay in control</b>
          <span>Skip or stop anytime</span>
        </div>
      </div>
    </div>
  );
}
