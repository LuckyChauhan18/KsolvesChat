const COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
];

function getInitials(name = '?') {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function getColor(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return COLORS[Math.abs(hash) % COLORS.length];
}

export function Avatar({ name, avatarUrl, isOnline, size = 40, isGroup = false }) {
  return (
    <div
      className="avatar-wrapper"
      style={{ width: size, height: size, minWidth: size, minHeight: size }}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className="avatar-img"
          style={{ width: size, height: size }}
        />
      ) : (
        <div
          className="avatar-fallback"
          style={{
            width: size,
            height: size,
            fontSize: Math.max(12, Math.floor(size * 0.38)),
            backgroundColor: isGroup ? '#4f46e5' : getColor(name),
          }}
        >
          {getInitials(name)}
        </div>
      )}
      {typeof isOnline === 'boolean' && !isGroup && (
        <span className={`status-dot ${isOnline ? 'online' : 'offline'}`} />
      )}
    </div>
  );
}

