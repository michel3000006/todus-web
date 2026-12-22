import { Eye, EyeOff, MessageCircle, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useLogin } from '@/hooks/use-auth';
import { usePasswordToggle } from '@/hooks/use-password-toggle';
import { usePhoneHint } from '@/hooks/use-phone-hint';
import { isApiError, messageForError } from '@/lib/api/errors';
import { normalizePhone, phoneSchema } from '@/lib/format/phone';
import { es } from '@/locales/es';

const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, es.login.invalidPassword),
});

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  return raw;
}

function rateLimitMessage(error: unknown): string | null {
  if (!isApiError(error) || error.code !== 'RATE_LIMITED') return null;
  const retry = error.details.retry_after;
  const seconds = typeof retry === 'number' ? retry : null;
  return seconds
    ? `Demasiados intentos. Espera ${seconds} s.`
    : 'Demasiados intentos. Espera unos segundos.';
}

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const next = useMemo(() => safeNext(searchParams.get('next')), [searchParams]);
  const navigate = useNavigate();
  const { login, pending } = useLogin();
  const password = usePasswordToggle();
  const phoneHint = usePhoneHint();

  const [phone, setPhone] = useState('');
  const [secret, setSecret] = useState('');
  const [remember, setRemember] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  // Prellena el teléfono recordado (5355555555 → 55555555) sin pisar lo que el usuario ya escribió.
  useEffect(() => {
    if (!phoneHint) return;
    const digits = phoneHint.replace(/\D/g, '');
    const local = digits.startsWith('53') && digits.length === 10 ? digits.slice(2) : digits;
    if (local.length !== 8) return;
    setPhone(current => (current ? current : local));
  }, [phoneHint]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const parsed = loginSchema.safeParse({ phone, password: secret });
    if (!parsed.success) {
      const errors: { phone?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'phone' || key === 'password') errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    try {
      await login({
        phone: normalizePhone(parsed.data.phone) ?? parsed.data.phone,
        password: parsed.data.password,
        remember,
      });
      navigate(next, { replace: true });
    } catch (error) {
      setFormError(rateLimitMessage(error) ?? messageForError(error));
      if (isApiError(error) && error.code === 'INVALID_CREDENTIALS') {
        setFieldErrors({ password: es.login.invalidPassword });
      }
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span
            aria-hidden="true"
            className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary)] text-white shadow-sm"
          >
            <MessageCircle size={28} />
          </span>
          <h1 className="text-[24px] font-semibold tracking-tight">{es.login.title}</h1>
          <p className="mt-1 text-[13px] text-[var(--muted)]">{es.login.subtitle}</p>
        </div>

        <form
          noValidate
          onSubmit={onSubmit}
          className="td-card flex flex-col gap-4 p-5"
          aria-describedby={formError ? 'login-error' : undefined}
        >
          <Input
            label={es.login.phone}
            hint={es.login.phoneHint}
            error={fieldErrors.phone}
            value={phone}
            onChange={event => setPhone(event.target.value)}
            inputMode="numeric"
            autoComplete="tel"
            leading={<span className="text-[13px]">+53</span>}
            placeholder="5555 5555"
            maxLength={12}
            disabled={pending}
          />

          <Input
            label={es.login.password}
            error={fieldErrors.password}
            type={password.type}
            value={secret}
            onChange={event => setSecret(event.target.value)}
            autoComplete="current-password"
            disabled={pending}
            trailing={
              <button
                type="button"
                onClick={password.toggle}
                aria-label={password.visible ? es.login.hidePassword : es.login.showPassword}
                className="rounded p-1.5 text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                {password.visible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          <label className="flex items-center gap-2 text-[13px] text-[var(--text)]">
            <input
              type="checkbox"
              checked={remember}
              onChange={event => setRemember(event.target.checked)}
              className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary)]"
              disabled={pending}
            />
            {es.login.remember}
          </label>

          {formError ? (
            <p id="login-error" role="alert" className="text-[13px] text-[var(--danger)]">
              {formError}
            </p>
          ) : null}

          <Button type="submit" size="lg" loading={pending}>
            {pending ? es.login.submitting : es.login.submit}
          </Button>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="text-center text-[13px] text-[var(--primary)] underline-offset-2 hover:underline"
          >
            {es.login.help}
          </button>
        </form>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-[12px] text-[var(--muted)]">
          <ShieldCheck size={14} aria-hidden="true" />
          El token de ToDus nunca sale del servidor.
        </p>
      </div>

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={es.login.help}
        footer={<Button onClick={() => setHelpOpen(false)}>{es.app.close}</Button>}
      >
        <p>{es.login.helpBody}</p>
      </Modal>
    </main>
  );
}
