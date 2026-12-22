import { useEffect, useState } from 'react';

interface AvatarProps {
  name: string | null;
  jid?: string | null;
  url?: string | null;
  size?: number;
  className?: string;
}

/** Color estable derivado del JID para el avatar por defecto. */
function colorFromSeed(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 360;
  }
  return `hsl(${hash} 45% 42%)`;
}

function initials(name: string | null, jid?: string | null): string {
  const source = name?.trim() || jid?.split('@')[0] || '?';
  const words = source.split(/[\s._-]+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}

export function Avatar({ name, jid, url, size = 40, className }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const seed = jid ?? name ?? 'todus';

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (url && !failed) {
    return (
      // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
      <img
        src={url}
        alt={name ? `Avatar de ${name}` : 'Avatar'}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`shrink-0 cursor-zoom-in rounded-full object-cover ${className ?? ''}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${className ?? ''}`}
      style={{ width: size, height: size, backgroundColor: colorFromSeed(seed), fontSize: size * 0.36 }}
    >
      {initials(name, jid)}
    </span>
  );
}
