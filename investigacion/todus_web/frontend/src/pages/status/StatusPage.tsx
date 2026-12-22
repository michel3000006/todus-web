import { useState } from 'react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { UnavailableState } from '@/components/status/UnavailableState';
import { useStatus } from '@/hooks/use-status';
import { useSessionStore } from '@/stores/session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader } from '@/components/ui/card';

export default function StatusPage() {
  const features = useSessionStore(state => state.features);
  const { publish, deleteStatus, getStatus, followGet, follow, unfollow } = useStatus();
  const [publishing, setPublishing] = useState(false);
  const [content, setContent] = useState('');
  const [status, setStatus] = useState<{
    uid: string;
    status: Record<string, unknown>;
    raw: Record<string, unknown>;
    updated_at?: string | null;
  } | null>(null);
  const [followInfo, setFollowInfo] = useState<{
    uid: string;
    state: 'following' | 'not_following';
    follows_count: number;
  } | null>(null);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setPublishing(true);
    try {
      await publish(content);
      setContent('');
    } finally {
      setPublishing(false);
    }
  };

  const handleLoadStatus = async () => {
    const s = await getStatus('me');
    if (s) setStatus(s);
  };

  const handleFollow = async () => {
    const f = await followGet('me');
    if (!f) return;
    if (f.state === 'not_following') {
      await follow('me');
    } else {
      await unfollow('me');
    }
    const updated = await followGet('me');
    if (updated) setFollowInfo(updated);
  };

  const isFollowing = followInfo?.state === 'following';

  return (
    <>
      <PageHeader
        title="Estados"
        description="Estados de tus contactos."
      />
      <PageBody>
        <div className="grid gap-4 md:grid-cols-2">
          {/* Publicar estado */}
          <Card>
            <CardHeader title="Publicar estado" />
            {features.status_publish ? (
              <form onSubmit={handlePublish} className="space-y-3">
                <Input
                  label="¿Qué estás pensando?"
                  placeholder="Escribe tu estado…"
                  value={content}
                  onChange={e => setContent(e.target.value)}
                  className="min-h-[100px]"
                />
                <Button
                  type="submit"
                  disabled={publishing || !content.trim()}
                  className="w-full"
                >
                  {publishing ? 'Publicando…' : 'Publicar'}
                </Button>
              </form>
            ) : (
              <UnavailableState
                title="Publicar estados no disponible"
                description="ToDus no expone la publicación de estados para esta cuenta (flag status_publish=false)."
                feature="status_publish"
              />
            )}
          </Card>

          {/* Leer estado */}
          <Card>
            <CardHeader title="Mi estado" />
            {features.status_read ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleLoadStatus}
                  className="w-full text-left px-3 py-2 text-[13px] text-[var(--primary)] hover:bg-[var(--surface-2)] rounded-lg"
                >
                  Cargar estado actual
                </button>
                {status && (
                  <div className="pt-3 border-t border-[var(--border)]">
                    <p className="text-[13px] text-[var(--text)]">{JSON.stringify(status.status)}</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      Actualizado: {status.updated_at ?? '—'}
                    </p>
                    <Button
                      type="button"
                      onClick={() => deleteStatus(status.uid).then(() => setStatus(null))}
                      variant="danger"
                      size="sm"
                      className="mt-2"
                    >
                      Borrar estado
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <UnavailableState
                title="Leer estados no disponible"
                description="ToDus no expone la lectura de estados para esta cuenta (flag status_read=false)."
                feature="status_read"
              />
            )}
          </Card>

          {/* Seguir/dejar de seguir */}
          <Card>
            <CardHeader title="Seguir contactos" />
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleFollow}
                className="w-full text-left px-3 py-2 text-[13px] text-[var(--primary)] hover:bg-[var(--surface-2)] rounded-lg"
              >
                {isFollowing ? 'Dejar de seguir' : 'Seguir'}
              </button>
              {followInfo && (
                <p className="text-[12px] text-[var(--muted)]">
                  Estado: {followInfo.state} · Siguiendo: {followInfo.follows_count}
                </p>
              )}
            </div>
          </Card>
        </div>
      </PageBody>
    </>
  );
}