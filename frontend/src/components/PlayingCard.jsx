const SUIT_META = {
  spades: { symbol: '♠', color: 'black', label: 'Spades' },
  hearts: { symbol: '♥', color: 'red', label: 'Hearts' },
  diamonds: { symbol: '♦', color: 'red', label: 'Diamonds' },
  clubs: { symbol: '♣', color: 'black', label: 'Clubs' },
};

export function getSuitMeta(suit) {
  return SUIT_META[suit] || { symbol: '?', color: 'black', label: '' };
}

/**
 * Classic double-headed (mirrored) ink-line court figure SVGs
 * inspired by traditional playing card decks.
 */
function MirroredCourtFigure({ rank }) {
  if (rank === 'K') {
    return (
      <svg viewBox="0 0 64 96" className="court-figure-svg" aria-hidden="true">
        {/* Top half King with crown, beard & diagonal scepter */}
        <g>
          <path d="M22 22L24 14L29 18L32 11L35 18L40 14L42 22Z" fill="currentColor" />
          <circle cx="32" cy="28" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M28 29C29 33 35 33 36 29" fill="currentColor" opacity="0.25" />
          <circle cx="30" cy="27" r="0.9" fill="currentColor" />
          <circle cx="34" cy="27" r="0.9" fill="currentColor" />
          <path
            d="M21 48C21 38 25 34 32 34C39 34 43 38 43 48"
            fill="currentColor"
            opacity="0.14"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path d="M26 36L32 45L38 36" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <line x1="14" y1="46" x2="48" y2="18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="49" cy="17" r="2.2" fill="currentColor" />
        </g>
        {/* Mirrored bottom half */}
        <g transform="rotate(180 32 48)">
          <path d="M22 22L24 14L29 18L32 11L35 18L40 14L42 22Z" fill="currentColor" />
          <circle cx="32" cy="28" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M28 29C29 33 35 33 36 29" fill="currentColor" opacity="0.25" />
          <circle cx="30" cy="27" r="0.9" fill="currentColor" />
          <circle cx="34" cy="27" r="0.9" fill="currentColor" />
          <path
            d="M21 48C21 38 25 34 32 34C39 34 43 38 43 48"
            fill="currentColor"
            opacity="0.14"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path d="M26 36L32 45L38 36" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <line x1="14" y1="46" x2="48" y2="18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="49" cy="17" r="2.2" fill="currentColor" />
        </g>
        <line x1="12" y1="48" x2="52" y2="48" stroke="currentColor" strokeWidth="1" opacity="0.3" />
      </svg>
    );
  }

  if (rank === 'Q') {
    return (
      <svg viewBox="0 0 64 96" className="court-figure-svg" aria-hidden="true">
        <g>
          <path d="M24 21C26 14 38 14 40 21Z" fill="currentColor" opacity="0.2" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="32" cy="13" r="2" fill="currentColor" />
          <circle cx="32" cy="27" r="5.2" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M26 24C25 30 25 33 27 35M38 24C39 30 39 33 37 35" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="30" cy="26.5" r="0.85" fill="currentColor" />
          <circle cx="34" cy="26.5" r="0.85" fill="currentColor" />
          <path
            d="M21 48C22 38 26 34 32 34C38 34 42 38 43 48"
            fill="currentColor"
            opacity="0.14"
            stroke="currentColor"
            strokeWidth="2"
          />
          {/* Flower stem */}
          <path d="M44 45L47 26" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="47" cy="24" r="3" fill="currentColor" opacity="0.3" stroke="currentColor" strokeWidth="1.4" />
        </g>
        <g transform="rotate(180 32 48)">
          <path d="M24 21C26 14 38 14 40 21Z" fill="currentColor" opacity="0.2" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="32" cy="13" r="2" fill="currentColor" />
          <circle cx="32" cy="27" r="5.2" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M26 24C25 30 25 33 27 35M38 24C39 30 39 33 37 35" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="30" cy="26.5" r="0.85" fill="currentColor" />
          <circle cx="34" cy="26.5" r="0.85" fill="currentColor" />
          <path
            d="M21 48C22 38 26 34 32 34C38 34 42 38 43 48"
            fill="currentColor"
            opacity="0.14"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path d="M44 45L47 26" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="47" cy="24" r="3" fill="currentColor" opacity="0.3" stroke="currentColor" strokeWidth="1.4" />
        </g>
        <line x1="12" y1="48" x2="52" y2="48" stroke="currentColor" strokeWidth="1" opacity="0.3" />
      </svg>
    );
  }

  // Jack (J) with feathered cap & halberd
  return (
    <svg viewBox="0 0 64 96" className="court-figure-svg" aria-hidden="true">
      <g>
        <path d="M24 21C25 14 39 14 41 20L23 22Z" fill="currentColor" />
        <path d="M38 15C42 12 45 14 46 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="32" cy="27.5" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="30" cy="26.5" r="0.85" fill="currentColor" />
        <circle cx="34" cy="26.5" r="0.85" fill="currentColor" />
        <path
          d="M22 48C22 38 26 34 32 34C38 34 42 38 42 48"
          fill="currentColor"
          opacity="0.14"
          stroke="currentColor"
          strokeWidth="2"
        />
        <line x1="18" y1="46" x2="18" y2="18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M18 18L13 23L18 27Z" fill="currentColor" />
      </g>
      <g transform="rotate(180 32 48)">
        <path d="M24 21C25 14 39 14 41 20L23 22Z" fill="currentColor" />
        <path d="M38 15C42 12 45 14 46 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="32" cy="27.5" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="30" cy="26.5" r="0.85" fill="currentColor" />
        <circle cx="34" cy="26.5" r="0.85" fill="currentColor" />
        <path
          d="M22 48C22 38 26 34 32 34C38 34 42 38 42 48"
          fill="currentColor"
          opacity="0.14"
          stroke="currentColor"
          strokeWidth="2"
        />
        <line x1="18" y1="46" x2="18" y2="18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M18 18L13 23L18 27Z" fill="currentColor" />
      </g>
      <line x1="12" y1="48" x2="52" y2="48" stroke="currentColor" strokeWidth="1" opacity="0.3" />
    </svg>
  );
}

export default function PlayingCard({
  card,
  playable = false,
  disabled = false,
  compact = false,
  onClick,
  playedBy,
  hintTitle,
  throwFrom = '',
  throwingOut = false,
  isStrikeCard = false,
}) {
  const { symbol, color } = getSuitMeta(card.suit);
  const isCourt = !compact && ['K', 'Q', 'J'].includes(card.rank);
  const isAce = !compact && card.rank === 'A';

  return (
    <div
      className={[
        'card-wrapper',
        compact ? 'compact' : '',
        throwFrom ? `throw-from-${throwFrom}` : '',
        isStrikeCard ? 'strike-card-highlight' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <button
        type="button"
        className={[
          'playing-card',
          color,
          compact ? 'compact' : 'art-card',
          playable ? 'playable' : '',
          disabled ? 'disabled' : '',
          throwingOut ? 'throwing-out' : '',
          isStrikeCard ? 'strike-card' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={playable && onClick ? () => onClick(card.id) : undefined}
        disabled={!playable}
        title={hintTitle}
        aria-label={`${card.rank} of ${card.suit}`}
      >
        {isStrikeCard && <span className="strike-badge">STRIKE</span>}
        <span className="card-corner top-left">
          <span className="card-rank">{card.rank}</span>
          <span className="card-suit-sm">{symbol}</span>
        </span>

        {compact ? (
          <span className="card-center">{symbol}</span>
        ) : isCourt ? (
          <div className="card-inner-frame court-frame">
            <MirroredCourtFigure rank={card.rank} />
          </div>
        ) : isAce ? (
          <div className="card-inner-frame">
            <div className={`ace-art-box ${card.suit === 'spades' ? 'ace-spades' : ''}`}>
              <svg viewBox="0 0 48 48" className="ace-wreath-svg" aria-hidden="true">
                <circle
                  cx="24"
                  cy="24"
                  r="19"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="3 2.5"
                  opacity="0.45"
                />
              </svg>
              <span className="ace-center-suit">{symbol}</span>
            </div>
          </div>
        ) : (
          <div className="number-card-center">
            <span className="number-card-rank">{card.rank}</span>
            <span className="number-card-suit">{symbol}</span>
          </div>
        )}

        <span className="card-corner bottom-right">
          <span className="card-rank">{card.rank}</span>
          <span className="card-suit-sm">{symbol}</span>
        </span>
      </button>
      {playedBy && (
        <span
          className={`played-by-tag ${
            playedBy === 'You' ? 'you' : ''
          } ${isStrikeCard ? 'strike' : ''}`}
        >
          {playedBy}
        </span>
      )}
    </div>
  );
}
