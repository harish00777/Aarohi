export function HowItWorks() {
  return (
    <section id="how" className="aarohi-section">
      <div className="wrap">
        <div className="sec-head rv">
          <span className="lbl">How Aarohi works</span>
          <h2 className="aarohi-h2">
            Listen. Learn. <em className="accent">Understand.</em>
          </h2>
          <p>
            In Indian classical music, <i>aaroh</i> is the ascending run of a raga. Each check-in
            adds one note to a line that is yours alone.
          </p>
        </div>

        <div className="three-grid">
          <article className="tilt-card glass tilt rv" style={{ '--d': 0 } as React.CSSProperties}>
            <div className="orb" aria-hidden="true">
              <svg
                width="34"
                height="34"
                viewBox="0 0 34 34"
                stroke="#581B32"
                fill="none"
                strokeWidth="1.6"
                strokeLinecap="round"
              >
                <rect x="12" y="4" width="10" height="17" rx="5" />
                <path d="M7 16a10 10 0 0 0 20 0M17 26v4" />
              </svg>
            </div>
            <h3 className="aarohi-h3">Listen</h3>
            <p>
              Speak for 30 seconds about your morning. The waveform draws as you talk, and raw audio
              is discarded immediately after measuring.
            </p>
            <div className="k">30 seconds · acoustic features only</div>
          </article>

          <article className="tilt-card glass tilt rv" style={{ '--d': 120 } as React.CSSProperties}>
            <div className="orb" aria-hidden="true">
              <svg
                width="34"
                height="34"
                viewBox="0 0 34 34"
                stroke="#581B32"
                fill="none"
                strokeWidth="1.6"
                strokeLinecap="round"
              >
                <path d="M5 17v0M10 11v12M15 5v24M20 10v14M25 14v6M29 17v0" />
              </svg>
            </div>
            <h3 className="aarohi-h3">Learn</h3>
            <p>
              Aarohi builds your usual range across 7 valid check-ins. Until it has enough notes, it
              says so clearly and judges nothing.
            </p>
            <div className="k">Your range, not a population average</div>
          </article>

          <article className="tilt-card glass tilt rv" style={{ '--d': 240 } as React.CSSProperties}>
            <div className="orb" aria-hidden="true">
              <svg
                width="34"
                height="34"
                viewBox="0 0 34 34"
                stroke="#581B32"
                fill="none"
                strokeWidth="1.6"
                strokeLinecap="round"
              >
                <path d="M17 4c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11 7-1 10-4 11-11z" />
              </svg>
            </div>
            <h3 className="aarohi-h3">Understand</h3>
            <p>
              Each new check-in is compared with your baseline. You see what shifted, how sure
              Aarohi is, and everyday factors like poor sleep or noise.
            </p>
            <div className="k">Always explained · never a diagnosis</div>
          </article>
        </div>
      </div>
    </section>
  );
}
