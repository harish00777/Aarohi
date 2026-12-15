import { useEffect, useRef, useState } from 'react';

const NAV_ITEMS = [
  { id: 'layers', label: 'Layers' },
  { id: 'interviewer', label: 'Assistant' },
  { id: 'privacy', label: 'Trust' },
] as const;

export function Nav() {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; opacity: number }>({
    left: 0,
    width: 0,
    opacity: 0,
  });
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  useEffect(() => {
    const updateActive = () => {
      const mid = window.innerHeight * 0.4;
      let found: number | null = null;
      NAV_ITEMS.forEach((item, idx) => {
        const el = document.getElementById(item.id);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top < mid && rect.bottom > mid) {
          found = idx;
        }
      });
      setActiveIdx(found);
    };

    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    window.addEventListener('resize', updateActive);
    return () => {
      window.removeEventListener('scroll', updateActive);
      window.removeEventListener('resize', updateActive);
    };
  }, []);

  useEffect(() => {
    if (activeIdx === null) {
      setPillStyle((prev) => ({ ...prev, opacity: 0 }));
      return;
    }
    const el = linkRefs.current[activeIdx];
    if (el) {
      setPillStyle({ left: el.offsetLeft, width: el.offsetWidth, opacity: 1 });
    }
  }, [activeIdx]);

  return (
    <header className="aarohi-header">
      <div className="wrap">
        <nav className="nav-shell" aria-label="Main navigation">
          <a className="brand-link" href="#top" aria-label="Aarohi home">
            <svg width="30" height="22" viewBox="0 0 30 22" aria-hidden="true">
              <g stroke="#581B32" strokeWidth="2" strokeLinecap="round">
                <path d="M3 9v4M8 5v12M13 1v20M18 5v12M23 8v6M27.5 10v2" />
              </g>
            </svg>
            Aarohi
          </a>

          <div className="nav-links">
            <span
              className="nav-pill"
              aria-hidden="true"
              style={{
                left: `${pillStyle.left}px`,
                width: `${pillStyle.width}px`,
                opacity: pillStyle.opacity,
              }}
            />
            {NAV_ITEMS.map((item, idx) => (
              <a
                key={item.id}
                ref={(el) => {
                  linkRefs.current[idx] = el;
                }}
                href={`#${item.id}`}
                className={activeIdx === idx ? 'on' : ''}
              >
                {item.label}
              </a>
            ))}
          </div>

          <a className="btn-pill sm mag" href="#begin">
            Start a check-in
          </a>
        </nav>
      </div>
    </header>
  );
}
