interface CymalLogoProps {
  /** Height of the wavy A/V mark in px (default 20). */
  markHeight?: number;
  /** Font size of the CYMAL wordmark in px (default 20). */
  fontSize?: number;
  /** Render the CYMAL wordmark next to the mark (default true). */
  showWordmark?: boolean;
}

/**
 * CYMAL brand mark: a single continuous 2-cycle wavy stroke spelling A / V
 * (crossbar-less A peak -> diagonal slash / -> V valley), evoking Audio/Visual & cymatics.
 */
export function CymalLogo({ markHeight = 20, fontSize = 20, showWordmark = true }: CymalLogoProps) {
  const markWidth = Math.round((markHeight * 32) / 20);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg
        width={markWidth}
        height={markHeight}
        viewBox="0 0 32 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{
          display: 'block',
          overflow: 'visible',
          filter: 'drop-shadow(0 0 6px rgba(204, 255, 0, 0.95)) drop-shadow(0 0 14px rgba(204, 255, 0, 0.6))',
        }}
      >
        {/* Continuous wavy A (peak) + V (valley) sound-wave monogram */}
        <path
          d="M 2 16.5 C 5.8 16.5, 7.6 3.5, 11 3.5 C 14.4 3.5, 17.6 16.5, 21 16.5 C 24.4 16.5, 26.2 3.5, 30 3.5"
          stroke="#CCFF00"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span
          style={{
            fontFamily: "'Syne', ui-sans-serif, system-ui, sans-serif",
            fontWeight: 800,
            fontSize,
            letterSpacing: '0.14em',
            lineHeight: 1,
            color: '#f4f4f6',
          }}
        >
          CYMAL
        </span>
      )}
    </span>
  );
}
