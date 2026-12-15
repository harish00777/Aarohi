import type { ReactNode } from 'react';

export type LayerStatus = 'Ready' | 'Needs 7 check-ins' | 'Active' | 'Locked';

interface LayerCardProps {
  number: number;
  name: string;
  subtitle: string;
  status: LayerStatus;
  depth?: number;
  children: ReactNode;
}

const STATUS_STYLE: Record<LayerStatus, string> = {
  Ready: 'border-[#581B32]/25 bg-[#E8D8C3]/85 text-[#391220]',
  Active: 'border-[#581B32] bg-[#581B32] text-[#FFF8E7]',
  'Needs 7 check-ins': 'border-[#581B32]/25 bg-[#F8E9E1]/90 text-[#581B32]',
  Locked: 'border-[#581B32]/15 bg-white/65 text-[#80505D]',
};

export function LayerCard({
  number,
  name,
  subtitle,
  status,
  depth = 0,
  children,
}: LayerCardProps) {
  const code = String(number).padStart(2, '0');
  const shadowY = 18 + depth * 3;
  const ringOffset = 6 + depth * 1;

  return (
    <section
      id={`layer-${number}`}
      className="layer-shell rv"
      data-layer={number}
      data-status={status}
      style={
        {
          boxShadow: `0 ${ringOffset}px 0 -2px rgba(255, 248, 231, 0.52), 0 ${ringOffset + 2}px 0 -2px rgba(88, 27, 50, 0.1), 0 ${shadowY}px 46px -28px rgba(88, 27, 50, 0.42)`,
        } as React.CSSProperties
      }
    >
      <div className="glass rounded-[32px] p-5 sm:p-8">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-[#581B32]/12 pb-4">
          <div>
            <div className="lbl">
              LAYER {code} · {name}
            </div>
            <p className="mt-1 text-sm text-[#80505D]">{subtitle}</p>
          </div>
          <span
            className={`shrink-0 rounded-full border px-3.5 py-1 text-xs font-semibold tracking-wide ${STATUS_STYLE[status]}`}
          >
            {status}
          </span>
        </header>

        {children}
      </div>
    </section>
  );
}
