const SUIT_META = {
  spades: { symbol: '♠', color: 'black', label: 'Spades' },
  hearts: { symbol: '♥', color: 'red', label: 'Hearts' },
  diamonds: { symbol: '♦', color: 'red', label: 'Diamonds' },
  clubs: { symbol: '♣', color: 'black', label: 'Clubs' },
};

export function getSuitMeta(suit) {
  return SUIT_META[suit] || { symbol: '?', color: 'black', label: '' };
}

// Traditional pip coordinates [x%, y%, flipped?] inside the inner card art box
const PIP_LAYOUTS = {
  '2': [[50, 18], [50, 82, true]],
  '3': [[50, 16], [50, 50], [50, 84, true]],
  '4': [[28, 18], [72, 18], [28, 82, true], [72, 82, true]],
  '5': [[28, 18], [72, 18], [50, 50], [28, 82, true], [72, 82, true]],
  '6': [[28, 16], [72, 16], [28, 50], [72, 50], [28, 84, true], [72, 84, true]],
  '7': [[28, 16], [72, 16], [50, 33], [28, 50], [72, 50], [28, 84, true], [72, 84, true]],
  '8': [[28, 16], [72, 16], [50, 33], [28, 50], [72, 50], [50, 67, true], [28, 84, true], [72, 84, true]],
  '9': [[28, 14], [72, 14], [28, 38], [72, 38], [50, 50], [28, 62, true], [72, 62, true], [28, 86, true], [72, 86, true]],
  '10': [[28, 14], [72, 14], [50, 26], [28, 38], [72, 38], [28, 62, true], [72, 62, true], [50, 74, true], [28, 86, true], [72, 86, true]],
};

function CourtArt({ rank, suit, symbol }) {
  if (rank === 'K') {
    return (
      <div className="court-art-box king">
        <svg viewBox="0 0 48 48" className="court-svg" aria-hidden="true">
          <path
            d="M8 34L11 16L19 23L24 12L29 23L37 16L40 34H8Z"
            fill="currentColor"
            opacity="0.16"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="9" y="36" width="30" height="4" rx="2" fill="currentColor" />
          <circle cx="24" cy="10" r="2.2" fill="currentColor" />
          <circle cx="10.5" cy="14" r="1.8" fill="currentColor" />
          <circle cx="37.5" cy="14" r="1.8" fill="currentColor" />
        </svg>
        <span className="court-suit-badge">{symbol}</span>
      </div>
    );
  }

  if (rank === 'Q') {
    return (
      <div className="court-art-box queen">
        <svg viewBox="0 0 48 48" className="court-svg" aria-hidden="true">
          <path
            d="M10 34C10 24 15 16 24 12C33 16 38 24 38 34H10Z"
            fill="currentColor"
            opacity="0.14"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M16 34L20 20L24 27L28 20L32 34"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="10" r="2.4" fill="currentColor" />
          <rect x="10" y="36" width="28" height="3.5" rx="1.75" fill="currentColor" />
        </svg>
        <span className="court-suit-badge">{symbol}</span>
      </div>
    );
  }

  if (rank === 'J') {
    return (
      <div className="court-art-box jack">
        <svg viewBox="0 0 48 48" className="court-svg" aria-hidden="true">
          <path
            d="M24 10L36 16V26C36 33 30.5 38 24 40C17.5 38 12 33 12 26V16L24 10Z"
            fill="currentColor"
            opacity="0.14"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M24 15V34M17 24H31"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <span className="court-suit-badge">{symbol}</span>
      </div>
    );
  }

  // Ace ornate medallion
  return (
    <div className={`ace-art-box ${suit === 'spades' ? 'ace-spades' : ''}`}>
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
        <circle
          cx="24"
          cy="24"
          r="14.5"
          fill="currentColor"
          opacity="0.06"
        />
      </svg>
      <span className="ace-center-suit">{symbol}</span>
    </div>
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
  const pips = !compact ? PIP_LAYOUTS[card.rank] : null;
  const isCourtOrAce = !compact && ['A', 'K', 'Q', 'J'].includes(card.rank);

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
        ) : isCourtOrAce ? (
          <div className="card-inner-frame">
            <CourtArt rank={card.rank} suit={card.suit} symbol={symbol} />
          </div>
        ) : (
          <div className="card-inner-frame pip-field">
            {pips?.map(([x, y, flipped], idx) => (
              <span
                key={idx}
                className={`card-pip ${flipped ? 'flipped' : ''}`}
                style={{ left: `${x}%`, top: `${y}%` }}
              >
                {symbol}
              </span>
            ))}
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
