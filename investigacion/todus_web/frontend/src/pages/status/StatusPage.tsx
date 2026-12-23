import { useState } from 'react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { UnavailableState } from '@/components/status/UnavailableState';
import { useStatus } from '@/hooks/use-status';
import { useSessionStore } from '@/stores/session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader } from '@/components/ui/card';
import { messageForError } from '@/lib/api/errors';
import { toast } from '@/stores/ui';

export default function StatusPage() {
  const features = useSessionStore(state => state.features);
  const account = useSessionStore(state => state.account);
  const { publish, deleteStatus, getStatus, followGet, follow, unfollow } = useStatus();
  const [publishing, setPublishing] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [content, setContent] = useState('');
  const [targetUid, setTargetUid] = useState(account?.username ?? '');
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
    if (!content.trim() || !features.status_publish) return;
    setPublishing(true);
    try {
      const res = await publish(content.trim());
      if (!res) {
        toast('error', 'No se pudo publicar el estado.');
        return;
      }
      toast('success', 'Estado publicado.');
      setContent('');
    } catch (error) {
      toast('error', messageForError(error));
    } finally {
      setPublishing(false);
    }
  };

  const handleLoadStatus = async () => {
    const uid = (targetUid || account?.username || '').trim();
    if (!uid) {
      toast('error', 'Indica un usuario para consultar el estado.');
      return;
    }
    if (!features.status_read) return;
    setLoadingStatus(true);
    try {
      const s = await getStatus(uid);
      if (s) setStatus(s);
      else toast('error', 'No se pudo obtener el estado.');
    } catch (error) {
      toast('error', messageForError(error));
    } finally {
      setLoadingStatus(false);
    }
  };

  const handleFollowToggle = async () => {
    const uid = targetUid.trim();
    if (!uid) {
      toast('error', 'Indica un usuario para seguir/dejar de seguir.');
      return;
    }
    setFollowLoading(true);
    try {
      const current = followInfo?.uid === uid ? followInfo : await followGet(uid);
      if (!current) {
        toast('error', 'No se pudo consultar el seguimiento.');
        return;
      }
      const ok =
        current.state === 'not_following' ? await follow(uid) : await unfollow(uid);
      if (!ok) {
        toast('error', 'No se pudo actualizar el seguimiento.');
        return;
      }
      const updated = await followGet(uid);
      if (updated) setFollowInfo(updated);
      toast('success', current.state === 'not_following' ? 'Ahora sigues al usuario.' : 'Dejaste de seguir al usuario.');
    } catch (error) {
      toast('error', messageForError(error));
    } finally {
      setFollowLoading(false);
    }
  };

  const handleFollowInfo = async () => {
    const uid = targetUid.trim();
    if (!uid) {
      toast('error', 'Indica un usuario para consultar seguimiento.');
      return;
    }
    setFollowLoading(true);
    try {
      const f = await followGet(uid);
      if (f) setFollowInfo(f);
      else toast('error', 'No se pudo obtener el seguimiento.');
    } catch (error) {
      toast('error', messageForError(error));
    } finally {
      setFollowLoading(false);
    }
  };

  const isFollowing = followInfo?.uid === targetUid.trim() && followInfo?.state === 'following';

  return (
    <>
      <PageHeader
        title="Estados"
        description="Estados y seguimiento (solo funciones validadas por la API)."
      />
      <PageBody>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader title="Publicar estado" />
            {features.status_publish ? (
              <form onSubmit={handlePublish} className="space-y-3">
                <Input
                  label="¿Qué estás pensando?"
                  placeholder="Escribe tu estado…"
                  value={content}
                  onChange={e => setContent(e.target.value)}
                />
                <Button
                  type="submit"
                  disabled={publishing || !content.trim()}
                  className="w-full"
                >
                  {publishing ? 'Publicando…' : 'Publicar'}
                </Button>
                <p className="text-[12px] text-[var(--muted)]">
                  Esta función depende de soporte real de ToDus. Si falla, se mostrará el error.
                </p>
              </form>
            ) : (
              <UnavailableState
                title="Publicar estados no disponible"
                description="ToDus no expone la publicación de estados para esta cuenta (flag status_publish=false)."
                feature="status_publish"
              />
            )}
          </Card>

          <Card>
            <CardHeader title="Consultar estado" />
            {features.status_read ? (
              <div className="space-y-3">
                <Input
                  label="Usuario (UID o teléfono)"
                  placeholder="Ej: 5350000000"
                  value={targetUid}
                  onChange={e => setTargetUid(e.target.value)}
                />
                <Button
                  type="button"
                  onClick={() => void handleLoadStatus()}
                  disabled={loadingStatus || !targetUid.trim()}
                  variant="secondary"
                  className="w-full"
                >
                  {loadingStatus ? 'Cargando…' : 'Cargar estado'}
                </Button>
                {status && (
                  <div className="pt-3 border-t border-[var(--border)] space-y-2">
                    <p className="text-[13px] text-[var(--text)]">
                      <span className="font-medium">Usuario:</span> {status.uid}
                    </p>
                    <p className="text-[13px] text-[var(--text)] whitespace-pre-wrap break-words">
                      {typeof status.status?.text === 'string' && status.status.text.trim()
                        ? status.status.text
                        : Object.keys(status.status || {}).length > 0
                          ? `Estado recibido (${Object.keys(status.status).length} campos).`
                          : 'Sin contenido de estado.'}
                    </p>
                    <p className="text-[11px] text-[var(--muted)]">
                      Actualizado: {status.updated_at ?? '—'}
                    </p>
                    {features.status_publish ? (
                      <Button
                        type="button"
                        onClick={() => {
                          const id = typeof status.status?.id === 'string' ? status.status.id : status.uid;
                          void deleteStatus(id).then(ok => {
                            if (ok) {
                              setStatus(null);
                              toast('success', 'Estado borrado.');
                            } else {
                              toast('error', 'No se pudo borrar el estado.');
                            }
                          });
                        }}
                        variant="danger"
                        size="sm"
                      >
                        Borrar estado
                      </Button>
                    ) : null}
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

          <Card>
            <CardHeader title="Seguimiento" />
            <div className="space-y-3">
              <Input
                label="Usuario (UID o teléfono)"
                placeholder="Ej: 5350000000"
                value={targetUid}
                onChange={e => setTargetUid(e.target.value)}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void handleFollowInfo()}
                  disabled={followLoading || !targetUid.trim()}
                >
                  Consultar
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleFollowToggle()}
                  disabled={followLoading || !targetUid.trim()}
                >
                  {followLoading ? 'Procesando…' : isFollowing ? 'Dejar de seguir' : 'Seguir'}
                </Button>
              </div>
              {followInfo && followInfo.uid === targetUid.trim() && (
                <p className="text-[12px] text-[var(--muted)]">
                  Estado: {followInfo.state === 'following' ? 'siguiendo' : 'no siguiendo'} · Total siguiendo: {followInfo.follows_count}
                </p>
              )}
              <p className="text-[12px] text-[var(--muted)]">
                Esta acción usa la API real de seguimiento. No uses “me”; indica un usuario real.
              </p>
            </div>
          </Card>
        </div>
      </PageBody>
    </>
  );
}
