import Link from 'next/link';

export function MadeWithBadge() {
  return (
    <Link href='/' className='inline-flex items-center gap-1.5 hover:text-foreground transition-colors'>
      <span className='size-1.5 rounded-full bg-brand' aria-hidden />
      Made with Monolenz
    </Link>
  );
}
