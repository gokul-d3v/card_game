const SUIT_META = {
  spades: { symbol: '♠', color: 'black', label: 'Spades' },
  hearts: { symbol: '♥', color: 'red', label: 'Hearts' },
  diamonds: { symbol: '♦', color: 'red', label: 'Diamonds' },
  clubs: { symbol: '♣', color: 'black', label: 'Clubs' },
};

export function getSuitMeta(suit) {
  return SUIT_META[suit] || { symbol: '?', color: 'black', label: '' };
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
          compact ? 'compact' : '',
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
        <span className="card-center">{symbol}</span>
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
