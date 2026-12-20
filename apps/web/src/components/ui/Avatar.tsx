import * as AvatarPrimitive from '@radix-ui/react-avatar';
import { cn } from './cn';

export type AvatarSize = 24 | 32 | 52;

export interface AvatarProps {
  name: string;
  src?: string | null;
  size?: AvatarSize;
  className?: string;
}

const sizeMap: Record<AvatarSize, string> = {
  24: 'h-6 w-6 text-[11px]',
  32: 'h-8 w-8 text-[12px]',
  52: 'h-[52px] w-[52px] text-[18px]',
};

/**
 * First letters of the first two words (docs/07 §5.3).
 */
export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * CMP-Avatar (docs/07 §5.3).
 * Radix Avatar circle, black background with white initials, sizes 24 / 32 / 52 px.
 */
export function Avatar({ name, src, size = 32, className }: AvatarProps) {
  return (
    <AvatarPrimitive.Root
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-black font-semibold leading-none text-white',
        sizeMap[size],
        className,
      )}
    >
      {src && (
        <AvatarPrimitive.Image
          src={src}
          alt={name}
          className="h-full w-full object-cover"
        />
      )}
      <AvatarPrimitive.Fallback role="img" aria-label={name}>
        {getInitials(name)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
