import type { LayerStatus } from './LayerCard';

export interface RailLayerItem {
  number: number;
  name: string;
  targetId: string;
  status: LayerStatus;
  lit: boolean;
}

interface LayerRailProps {
  items: RailLayerItem[];
  activeLayer: number;
}

export function LayerRail({ items, activeLayer }: LayerRailProps) {
  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <nav
        aria-label="Layer stack navigation"
        className="no-print fixed left-4 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-2 rounded-full border border-white/75 bg-[#FFF8E7]/78 p-2 shadow-lg backdrop-blur-md min-[1380px]:flex"
      >
        {items.map((item) => {
          const isCurrent = activeLayer === item.number;
          return (
            <button
              key={item.number}
              type="button"
              onClick={() => scrollTo(item.targetId)}
              aria-label={`Layer ${String(item.number).padStart(2, '0')} ${item.name} (${item.status})`}
              title={`L${item.number} · ${item.name} (${item.status})`}
              className={`tabular-nums grid h-9 w-9 place-items-center rounded-full text-xs font-semibold transition ${
                isCurrent
                  ? 'bg-[#581B32] text-[#FFF8E7] shadow-sm'
                  : item.lit
                    ? 'bg-[#E9C4C0]/80 text-[#391220] hover:bg-[#581B32]/20'
                    : 'bg-white/60 text-[#80505D] hover:bg-white'
              }`}
            >
              {String(item.number).padStart(2, '0')}
            </button>
          );
        })}
      </nav>

      <nav
        aria-label="Mobile layer switcher"
        className="no-print fixed inset-x-3 bottom-2 z-20 flex items-center justify-between gap-1.5 overflow-x-auto rounded-full border border-white/80 bg-[#FFF8E7]/90 px-2.5 py-1.5 shadow-lg backdrop-blur-md min-[1380px]:hidden"
      >
        {items.map((item) => {
          const isCurrent = activeLayer === item.number;
          return (
            <button
              key={item.number}
              type="button"
              onClick={() => scrollTo(item.targetId)}
              aria-label={`Layer ${item.number} ${item.name}`}
              className={`tabular-nums shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                isCurrent
                  ? 'bg-[#581B32] text-[#FFF8E7]'
                  : item.lit
                    ? 'bg-[#E9C4C0]/75 text-[#391220]'
                    : 'text-[#80505D]'
              }`}
            >
              L{item.number}
            </button>
          );
        })}
      </nav>
    </>
  );
}
