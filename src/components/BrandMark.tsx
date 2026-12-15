/** A folded arch and its suspended seed, also used in the studio sculpture. */
export default function BrandMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 242 46" fill="none" className="brand-mark">
      <g className="brand-signet">
        <path fill="currentColor" d="M2 42 17.5 6.8Q19.5 2 24 2Q28.5 2 30.5 6.8L46 42H35L24 15.7 13 42Z" />
        <circle cx="24" cy="35.8" r="5.7" fill="var(--seed)" />
      </g>
      <g stroke="currentColor" strokeWidth="5.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M60 36 71 10l11 26M64 28h14M90 8v28" />
        <circle cx="99.5" cy="26" r="9.6" />
        <circle cx="126.3" cy="26" r="9.6" />
        <path d="M159 19.4a9.6 9.6 0 1 0 0 13.2" />
        <circle cx="174.8" cy="26" r="9.6" />
        <path d="M184.4 16.6V36M211 8v28" />
        <circle cx="201.4" cy="26" r="9.6" />
        <circle cx="228.2" cy="26" r="9.6" />
      </g>
    </svg>
  );
}
