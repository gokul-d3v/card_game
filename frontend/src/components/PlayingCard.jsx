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
}) {
  const { symbol, color } = getSuitMeta(card.suit);

  return (
    <div className={`card-wrapper ${compact ? 'compact' : ''}`}>
      <button
        type="button"
        className={[
          'playing-card',
          color,
          compact ? 'compact' : '',
          playable ? 'playable' : '',
          disabled ? 'disabled' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={playable && onClick ? () => onClick(card.id) : undefined}
        disabled={!playable}
        title={hintTitle}
        aria-label={`${card.rank} of ${card.suit}`}
      >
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
      {playedBy && <span className="played-by-tag">{playedBy}</span>}
    </div>
  );
}
