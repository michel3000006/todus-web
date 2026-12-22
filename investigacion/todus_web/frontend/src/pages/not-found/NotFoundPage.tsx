import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { es } from '@/locales/es';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-[56px] font-bold leading-none text-[var(--muted)]">404</p>
      <h1 className="text-[20px] font-semibold">{es.pages.notFoundTitle}</h1>
      <p className="max-w-sm text-[13px] text-[var(--muted)]">{es.pages.notFoundBody}</p>
      <Link to="/">
        <Button>{es.pages.goHome}</Button>
      </Link>
    </div>
  );
}
