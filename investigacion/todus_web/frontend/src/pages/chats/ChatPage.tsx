import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  Copy,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  Paperclip,
  Reply,
  RotateCcw,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingState } from '@/components/ui/states';
import { messageForError } from '@/lib/api/errors';
import { messagesApi as receiptsApi } from '@/lib/api/contacts';
import type { OutgoingMessageType } from '@/lib/api/messages';
import { dbEvents } from '@/lib/db/events';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import { draftsRepo } from '@/lib/db/repositories/drafts';
import { outboxRepo } from '@/lib/db/repositories/outbox';
import { outboxWorker } from '@/lib/outbox/worker';
import { messagesRepo } from '@/lib/db/repositories/messages';
import { settingsRepo } from '@/lib/db/repositories/settings';
import type { ContactRecord, MessageRecord } from '@/lib/db/schema';
import { formatPhone } from '@/lib/format/phone';
import { PRESENCE_LABELS } from '@/lib/format/presence';
import { syncProfilesForJids } from '@/lib/profiles/contact-profiles';
import { logger } from '@/lib/logger';
import {
  initNotifications,
  isChatMuted,
  setUnreadCount,
  toggleChatMute,
} from '@/lib/notifications';
import { getMediaUrls, uploadMediaFile, validateMediaFile, formatFileSize, type MediaKind } from '@/lib/media';
import { downloadAndCacheMedia, getMediaDownloadUrl } from '@/lib/media/upload';
import { useRealtime } from '@/lib/realtime/use-realtime';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/ui';

const BACK_PATH = '/chats';
const PAGE_SIZE = 50;

function decodeParam(value: string | undefined): string {
  if (!value) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function bareJid(value: string): string {
  return value.split('/')[0]?.trim().toLowerCase() ?? '';
}

function DeliveryIcon({ state }: { state: MessageRecord['state'] }) {
  if (state === 'queued' || state === 'sending') {
    return <Clock size={12} aria-label="Enviando" />;
  }
  if (state === 'failed') {
    return <AlertCircle size={12} aria-label="Error al enviar" />;
  }
  if (state === 'cancelled') {
    return <XCircle size={12} aria-label="Cancelado" />;
  }
  if (state === 'read') {
    return <CheckCheck size={12} aria-label="Leído" />;
  }
  if (state === 'delivered') {
    return <CheckCheck size={12} aria-label="Entregado" />;
  }
  return <Check size={12} aria-label="Enviado" />;
}

function inferMessageType(kind: MediaKind, mime: string | null): OutgoingMessageType {
  if (kind === 'image') return 'image';
  if (kind === 'video') return 'video';
  if (kind === 'sticker') return 'sticker';
  if (kind === 'voice') return 'voice';
  if (kind === 'audio') return 'audio';
  if (mime?.startsWith('image/')) return 'image';
  if (mime?.startsWith('video/')) return 'video';
  if (mime?.startsWith('audio/')) return 'audio';
  return 'file';
}

function mediaLabel(type: MessageRecord['type']): string {
  const labels: Partial<Record<MessageRecord['type'], string>> = {
    image: 'Imagen',
    file: 'Archivo',
    audio: 'Audio',
    voice: 'Nota de voz',
    video: 'Video',
    sticker: 'Sticker',
  };
  return labels[type] ?? 'Archivo';
}

function MessageBubble({
  message,
  isOwn,
  autoDownloadMedia,
  replyPreview,
  onReply,
  onRetry,
  onDeleteLocal,
  onCopy,
}: {
  message: MessageRecord;
  isOwn: boolean;
  autoDownloadMedia: boolean;
  replyPreview?: string | null;
  onReply?: (message: MessageRecord) => void;
  onRetry?: (message: MessageRecord) => void;
  onDeleteLocal?: (message: MessageRecord) => void;
  onCopy?: (message: MessageRecord) => void;
}) {
  const date = new Date(message.timestamp);
  const time = Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [resolvingMedia, setResolvingMedia] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);

  const meta = (message.metadata ?? {}) as Record<string, unknown>;
  const mediaDu = typeof meta.media_du === 'string' ? meta.media_du : (typeof meta.du === 'string' ? meta.du : null);
  const mediaRef = typeof meta.media_url === 'string' ? meta.media_url : (typeof meta.url === 'string' ? meta.url : null);
  const resolvedFromMeta = typeof meta.resolved_get_url === 'string' ? meta.resolved_get_url : null;
  const fileName = typeof meta.name === 'string' ? meta.name : null;
  const fileSize = typeof meta.size === 'number' ? meta.size : null;
  const mime = typeof meta.mime === 'string' ? meta.mime : null;
  const isMedia = ['image', 'file', 'audio', 'voice', 'video', 'sticker'].includes(message.type);
  const canResolve = Boolean(mediaDu && mediaRef);
  const isImage = message.type === 'image' || message.type === 'sticker' || Boolean(mime?.startsWith('image/'));
  const isAudio = message.type === 'audio' || message.type === 'voice' || Boolean(mime?.startsWith('audio/'));
  const isVideo = message.type === 'video' || Boolean(mime?.startsWith('video/'));

  useEffect(() => {
    if (resolvedFromMeta && !mediaUrl) setMediaUrl(resolvedFromMeta);
  }, [resolvedFromMeta, mediaUrl]);

  const resolveMedia = async (openAfter = true) => {
    if (!mediaDu || !mediaRef || resolvingMedia) return;
    setResolvingMedia(true);
    setResolveError(null);
    try {
      const url = await getMediaDownloadUrl(mediaDu, mediaRef);
      setMediaUrl(url);
      // Cache opportunistically (no cookies).
      void downloadAndCacheMedia(url).catch(() => undefined);
      if (openAfter) window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      const msg = messageForError(error);
      setResolveError(msg);
      toast('error', msg);
    } finally {
      setResolvingMedia(false);
    }
  };

  useEffect(() => {
    // Solo auto-resolver si el usuario lo activó; evita descargar sin intención.
    if (!autoDownloadMedia || !isMedia || !canResolve || mediaUrl || resolvingMedia) return;
    // Para imágenes/audio/video intentamos resolver URL para preview; para otros, no.
    if (!(isImage || isAudio || isVideo)) return;
    void resolveMedia(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDownloadMedia, isMedia, canResolve, mediaUrl, isImage, isAudio, isVideo]);

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[82%] rounded-2xl px-3 py-2 ${
          isOwn
            ? 'rounded-br-md bg-[var(--primary)] text-white'
            : 'rounded-bl-md bg-[var(--surface-2)] text-[var(--text)]'
        }`}
      >
        {replyPreview ? (
          <div className={`mb-2 rounded-md px-2 py-1 text-[11px] border-l-2 ${isOwn ? 'bg-white/10 border-white/50 text-white/85' : 'bg-black/5 border-[var(--primary)] text-[var(--muted)]'}`}>
            <p className="truncate">{replyPreview}</p>
          </div>
        ) : null}
        {isMedia ? (
          <div className="space-y-2">
            <div className={`flex items-center gap-2 text-[13px] ${isOwn ? 'text-white' : 'text-[var(--text)]'}`}>
              {isImage ? <ImageIcon size={14} /> : <FileText size={14} />}
              <span className="font-medium">{mediaLabel(message.type)}</span>
            </div>

            {isImage && mediaUrl ? (
              <button
                type="button"
                onClick={() => window.open(mediaUrl, '_blank', 'noopener,noreferrer')}
                className="block"
                aria-label="Abrir imagen"
              >
                <img
                  src={mediaUrl}
                  alt={fileName || 'Imagen'}
                  className="max-h-72 w-auto rounded-lg border border-[var(--border)] object-contain bg-black/5"
                  loading="lazy"
                />
              </button>
            ) : null}

            {isAudio && mediaUrl ? (
              <audio controls preload="metadata" src={mediaUrl} className="w-full max-w-[280px]" />
            ) : null}

            {isVideo && mediaUrl ? (
              <video controls preload="metadata" src={mediaUrl} className="max-h-72 w-full rounded-lg border border-[var(--border)]" />
            ) : null}

            {fileName ? <p className={`text-[12px] break-all ${isOwn ? 'text-white/85' : 'text-[var(--muted)]'}`}>{fileName}</p> : null}
            {fileSize ? <p className={`text-[11px] ${isOwn ? 'text-white/75' : 'text-[var(--muted)]'}`}>{formatFileSize(fileSize)}</p> : null}
            {message.body ? (
              <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">{message.body}</p>
            ) : null}

            {canResolve ? (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void resolveMedia(true)}
                  disabled={resolvingMedia}
                  className={`text-[12px] underline underline-offset-2 ${isOwn ? 'text-white/90' : 'text-[var(--primary)]'} disabled:opacity-60`}
                >
                  {resolvingMedia ? 'Resolviendo…' : mediaUrl ? 'Abrir/descargar' : 'Cargar archivo'}
                </button>
                {!autoDownloadMedia && !mediaUrl ? (
                  <span className={`text-[11px] ${isOwn ? 'text-white/70' : 'text-[var(--muted)]'}`}>Descarga automática desactivada</span>
                ) : null}
              </div>
            ) : (
              <p className={`text-[11px] ${isOwn ? 'text-white/75' : 'text-[var(--muted)]'}`}>
                Sin URL de descarga disponible.
              </p>
            )}
            {resolveError ? <p className="text-[11px] text-[var(--danger)]">{resolveError}</p> : null}
          </div>
        ) : message.body ? (
          <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
            {message.body}
          </p>
        ) : (
          <p className={`text-[13px] italic ${isOwn ? 'text-white/75' : 'text-[var(--muted)]'}`}>
            Mensaje {message.type}
          </p>
        )}
        {message.errorMessage ? (
          <p className="mt-1 text-[11px] text-[var(--danger)]">{message.errorMessage}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {onReply ? (
            <button type="button" onClick={() => onReply(message)} className={`inline-flex items-center gap-1 text-[11px] underline underline-offset-2 ${isOwn ? 'text-white/80' : 'text-[var(--muted)]'}`}>
              <Reply size={11} /> Responder
            </button>
          ) : null}
          {onCopy && message.body ? (
            <button type="button" onClick={() => onCopy(message)} className={`inline-flex items-center gap-1 text-[11px] underline underline-offset-2 ${isOwn ? 'text-white/80' : 'text-[var(--muted)]'}`}>
              <Copy size={11} /> Copiar
            </button>
          ) : null}
          {isOwn && message.state === 'failed' && onRetry ? (
            <button type="button" onClick={() => onRetry(message)} className={`inline-flex items-center gap-1 text-[11px] underline underline-offset-2 ${isOwn ? 'text-white/90' : 'text-[var(--primary)]'}`}>
              <RotateCcw size={11} /> Reintentar
            </button>
          ) : null}
          {onDeleteLocal ? (
            <button type="button" onClick={() => onDeleteLocal(message)} className={`inline-flex items-center gap-1 text-[11px] underline underline-offset-2 ${isOwn ? 'text-white/80' : 'text-[var(--muted)]'}`}>
              <Trash2 size={11} /> Quitar local
            </button>
          ) : null}
        </div>
        <div
          className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
            isOwn ? 'text-white/75' : 'text-[var(--muted)]'
          }`}
        >
          <span>{time}</span>
          {isOwn ? <DeliveryIcon state={message.state} /> : null}
        </div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { jid: jidParam } = useParams<{ jid: string }>();
  const navigate = useNavigate();
  const contactJid = useMemo(() => bareJid(decodeParam(jidParam)), [jidParam]);
  const username = contactJid.split('@')[0] ?? '';
  const account = useSessionStore(state => state.account);

  const { isConnected } = useRealtime();
  const [localContact, setLocalContact] = useState<ContactRecord | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<MessageRecord | null>(null);
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [muted, setMuted] = useState(false);
  const [autoDownloadMedia, setAutoDownloadMedia] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const acknowledgedRef = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    void initNotifications();
  }, []);

  useEffect(() => {
    void settingsRepo.get('autoDownloadMedia').then(setAutoDownloadMedia).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!contactJid) return;
    let alive = true;
    const loadLocal = async () => {
      try {
        const contact = await contactsRepo.get(contactJid);
        if (alive) setLocalContact(contact ?? null);
      } catch (error) {
        logger.warn('No se pudo leer el contacto local', {
          jid: contactJid,
          error: String(error),
        });
      }
    };
    void loadLocal();
    const unsub = dbEvents.on('contacts:changed', () => {
      void loadLocal();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [contactJid]);

  useEffect(() => {
    if (!contactJid) return;
    void syncProfilesForJids([contactJid]).catch(error => {
      logger.warn('No se pudo cargar el perfil del contacto', {
        jid: contactJid,
        error: String(error),
      });
    });
  }, [contactJid]);

  useEffect(() => {
    if (contactJid) setMuted(isChatMuted(contactJid));
  }, [contactJid]);

  useEffect(() => {
    acknowledgedRef.current = new Set();
    setVisibleCount(PAGE_SIZE);
    setHasMore(false);
  }, [contactJid]);

  useEffect(() => {
    if (!contactJid) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    let alive = true;
    setLoadingMessages(true);
    const loadMessages = async () => {
      try {
        const items = await messagesRepo.getByConversation(contactJid, visibleCount + 1, 0);
        if (!alive) return;
        const more = items.length > visibleCount;
        const visible = more ? items.slice(items.length - visibleCount) : items;
        setHasMore(more);
        setMessages(visible);
      } catch (error) {
        logger.warn('No se pudo cargar el historial del chat', {
          jid: contactJid,
          error: String(error),
        });
        if (alive) setMessages([]);
      } finally {
        if (alive) {
          setLoadingMessages(false);
          setLoadingOlder(false);
        }
      }
    };

    void loadMessages();
    const unsub = dbEvents.on(`messages:${contactJid}`, () => {
      void loadMessages();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [contactJid, visibleCount]);

  useEffect(() => {
    if (!contactJid) return;
    void draftsRepo.get(contactJid).then(draftRecord => {
      setDraft(draftRecord?.text ?? '');
    }).catch(() => undefined);
  }, [contactJid]);

  useEffect(() => {
    if (!contactJid) return;
    const timer = setTimeout(() => {
      const text = draft.trim();
      if (text) {
        void draftsRepo.save({ conversationJid: contactJid, text: draft }).catch(() => undefined);
      } else {
        void draftsRepo.delete(contactJid).catch(() => undefined);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [contactJid, draft]);

  useEffect(() => {
    if (!contactJid) return;
    setUnreadCount(0);
    const unread = messages.filter(message => {
      if (
        message.conversationJid !== contactJid ||
        message.direction !== 'incoming' ||
        message.state === 'read'
      ) {
        return false;
      }
      const id = message.stanzaId || message.id;
      return !acknowledgedRef.current.has(id);
    });
    if (unread.length === 0) return;

    const ids = unread.map(message => message.stanzaId || message.id);
    for (const id of ids) acknowledgedRef.current.add(id);

    const acknowledge = async () => {
      try {
        await receiptsApi.sendReceipts(ids, 'read', contactJid);
        await messagesRepo.markRead(contactJid);
      } catch (error) {
        for (const id of ids) acknowledgedRef.current.delete(id);
        logger.warn('No se pudieron enviar los acuses de lectura', {
          jid: contactJid,
          error: String(error),
        });
      }
    };
    void acknowledge();
  }, [contactJid, messages]);

  useEffect(() => {
    if (stickToBottomRef.current) {
      bottomRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
    };
  }, [selectedPreviewUrl]);

  const onMessagesScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceToBottom < 120;
  };

  const loadOlder = () => {
    if (loadingOlder || !hasMore) return;
    stickToBottomRef.current = false;
    setLoadingOlder(true);
    setVisibleCount(count => count + PAGE_SIZE);
  };

  const clearSelectedFile = () => {
    if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
    setSelectedPreviewUrl(null);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePickFile = (file: File | null) => {
    if (!file) return;
    const validation = validateMediaFile(file);
    if (!validation.valid) {
      toast('error', validation.error ?? 'Archivo no válido.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
    setSelectedFile(file);
    setSelectedPreviewUrl(file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
  };

  const phone = /^53\d{8}$/.test(username) ? formatPhone(username) : null;
  const displayName = localContact?.name || localContact?.alias || phone || username || 'Chat';
  const alias = localContact?.alias || null;
  const avatarUrl = localContact?.avatarUrl || localContact?.avatarThumbUrl || null;
  const todusId = localContact?.todusId || null;
  const presence = localContact?.presence ?? 'unknown';
  const presenceText = localContact?.presenceText ?? null;
  const bio = localContact?.bio || null;
  const official = localContact?.official === true;
  const exists = localContact?.exists !== false;
  const infoLine = [username ? `@${username}` : null, contactJid || null, phone].filter(Boolean).join(' · ');

  const handleRetry = async (message: MessageRecord) => {
    if (!contactJid || message.direction !== 'outgoing') return;
    try {
      const meta = (message.metadata ?? {}) as Record<string, unknown>;
      const mediaDu = typeof meta.media_du === 'string' ? meta.media_du : null;
      const mediaUrl = typeof meta.media_url === 'string' ? meta.media_url : null;
      const isMedia = ['image', 'file', 'audio', 'voice', 'video', 'sticker'].includes(message.type);

      if (message.type === 'text') {
        await messagesRepo.save({ ...message, state: 'queued', errorCode: null, errorMessage: null });
        await outboxRepo.save({
          clientId: message.clientId || message.id,
          conversationJid: contactJid,
          payload: { kind: 'text', body: message.body ?? '', replyToId: message.replyToId ?? undefined },
        });
      } else if (isMedia && mediaDu && mediaUrl) {
        await messagesRepo.save({ ...message, state: 'queued', errorCode: null, errorMessage: null });
        await outboxRepo.save({
          clientId: message.clientId || message.id,
          conversationJid: contactJid,
          payload: {
            kind: message.type as 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker',
            body: message.body ?? null,
            mediaDu,
            mediaUrl,
            caption: message.body ?? null,
            replyToId: message.replyToId ?? undefined,
          },
        });
      } else {
        toast('error', 'Este mensaje no se puede reintentar automáticamente. Vuelve a adjuntarlo.');
        return;
      }

      await outboxWorker.kick();
      toast('info', 'Mensaje reencolado para reintento.');
    } catch (error) {
      toast('error', messageForError(error));
    }
  };

  const handleReply = (message: MessageRecord) => {
    setReplyTo(message);
  };

  const handleDeleteLocal = async (message: MessageRecord) => {
    try {
      await outboxRepo.delete(message.clientId || message.id).catch(() => undefined);
      await messagesRepo.delete(message.id);
    } catch (error) {
      toast('error', messageForError(error));
    }
  };

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = draft.trim();
    if ((!body && !selectedFile) || !contactJid || sending || uploadingMedia) return;

    const clientId = crypto.randomUUID();
    const now = new Date().toISOString();
    stickToBottomRef.current = true;

    if (selectedFile) {
      const validation = validateMediaFile(selectedFile);
      if (!validation.valid || !validation.kind) {
        toast('error', validation.error ?? 'Archivo no válido.');
        return;
      }
      const kind = validation.kind;
      const type = inferMessageType(kind, validation.mime);
      const du = account?.username ?? account?.jid?.split('@')[0] ?? '';
      if (!du) {
        toast('error', 'No se pudo determinar el usuario para subir el archivo.');
        return;
      }

      const mediaName = `${Date.now()}-${selectedFile.name}`.replace(/\s+/g, '_');
      const mediaPath = `media/${du}/${mediaName}`;
      const message: MessageRecord = {
        id: clientId,
        clientId,
        stanzaId: null,
        conversationJid: contactJid,
        senderJid: null,
        senderUsername: null,
        direction: 'outgoing',
        type,
        body: body || null,
        timestamp: now,
        receivedAt: now,
        state: 'sending',
        errorCode: null,
        errorMessage: null,
        replyToId: replyTo?.stanzaId ?? replyTo?.id ?? null,
        forwardedFrom: null,
        editedAt: null,
        deletedAt: null,
        reactions: [],
        mentions: [],
        metadata: {
          name: selectedFile.name,
          size: selectedFile.size,
          mime: selectedFile.type || undefined,
          media_du: du,
          media_url: mediaPath,
        },
        rawExtension: null,
        createdAt: now,
        updatedAt: now,
      };

      setDraft('');
      void draftsRepo.delete(contactJid).catch(() => undefined);
      setSending(true);
      setUploadingMedia(true);
      setUploadProgress(0);
      const abort = new AbortController();
      uploadAbortRef.current = abort;
      try {
        await messagesRepo.save(message);
        const urls = await getMediaUrls(du, mediaPath, selectedFile.size, contactJid, type, true, 's3');
        await uploadMediaFile(urls.putUrl, selectedFile, {
          headers: urls.headers ?? {},
          signal: abort.signal,
          onProgress: (percent) => setUploadProgress(percent),
        });

        await messagesRepo.save({
          ...message,
          state: 'queued',
          metadata: {
            ...message.metadata,
            media_du: du,
            media_url: mediaPath,
            resolved_get_url: urls.getUrl ?? null,
          },
        });
        await outboxRepo.save({
          clientId,
          conversationJid: contactJid,
          payload: {
            kind: type as 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker',
            body: body || null,
            mediaDu: du,
            mediaUrl: mediaPath,
            caption: body || null,
            replyToId: replyTo?.stanzaId ?? replyTo?.id ?? undefined,
          },
        });
        setReplyTo(null);
        clearSelectedFile();
        await outboxWorker.kick();
      } catch (error) {
        const cancelled = error instanceof DOMException && error.name === 'AbortError';
        const errorText = cancelled ? 'Subida cancelada.' : messageForError(error);
        logger.error('Error enviando multimedia', { error: String(error) });
        try {
          await messagesRepo.save({
            ...message,
            state: 'failed',
            errorCode: cancelled ? 'UPLOAD_CANCELLED' : 'SEND_FAILED',
            errorMessage: errorText,
          });
        } catch (saveError) {
          logger.warn('No se pudo guardar el mensaje multimedia fallido', {
            error: String(saveError),
          });
        }
        toast(cancelled ? 'info' : 'error', cancelled ? errorText : `No se pudo enviar el archivo: ${errorText}`);
      } finally {
        uploadAbortRef.current = null;
        setUploadProgress(null);
        setUploadingMedia(false);
        setSending(false);
      }
      return;
    }

    const message: MessageRecord = {
      id: clientId,
      clientId,
      stanzaId: null,
      conversationJid: contactJid,
      senderJid: null,
      senderUsername: null,
      direction: 'outgoing',
      type: 'text',
      body,
      timestamp: now,
      receivedAt: now,
      state: 'queued',
      errorCode: null,
      errorMessage: null,
      replyToId: replyTo?.stanzaId ?? replyTo?.id ?? null,
      forwardedFrom: null,
      editedAt: null,
      deletedAt: null,
      reactions: [],
      mentions: [],
      metadata: {},
      rawExtension: null,
      createdAt: now,
      updatedAt: now,
    };

    setDraft('');
    void draftsRepo.delete(contactJid).catch(() => undefined);
    setSending(true);
    try {
      await messagesRepo.save(message);
      await outboxRepo.save({
        clientId,
        conversationJid: contactJid,
        payload: { kind: 'text', body, replyToId: replyTo?.stanzaId ?? replyTo?.id ?? undefined },
      });
      setReplyTo(null);
      await outboxWorker.kick();
    } catch (error) {
      logger.error('Error encolando mensaje', { error: String(error) });
      const errorText = messageForError(error);
      try {
        await messagesRepo.save({
          ...message,
          state: 'failed',
          errorCode: 'QUEUE_FAILED',
          errorMessage: errorText,
        });
      } catch (saveError) {
        logger.warn('No se pudo guardar el mensaje fallido', { error: String(saveError) });
      }
      toast('error', `No se pudo enviar el mensaje: ${errorText}`);
    } finally {
      setSending(false);
    }
  };

  const handleToggleMute = () => {
    if (!contactJid) return;
    setMuted(toggleChatMute(contactJid));
  };

  return (
    <>
      <PageHeader
        title={displayName}
        description={`Chat directo · ${isConnected ? 'Conectado' : 'Desconectado'}`}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowLeft size={16} />}
              onClick={() => navigate(BACK_PATH)}
            >
              Volver
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              aria-label={muted ? 'Activar notificaciones del chat' : 'Silenciar chat'}
              title={muted ? 'Activar notificaciones del chat' : 'Silenciar chat'}
              onClick={handleToggleMute}
              className="px-2"
            >
              {muted ? <BellOff size={16} /> : <Bell size={16} />}
            </Button>
          </>
        }
      />
      <PageBody>
        <div className="flex h-[calc(100vh-220px)] min-h-[420px] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-start gap-3 border-b border-[var(--border)] p-3">
            <Avatar url={avatarUrl} name={displayName} jid={contactJid} size={44} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <p className="truncate text-[14px] font-medium">{displayName}</p>
                {alias && alias !== displayName ? (
                  <span className="text-[12px] text-[var(--muted)]">({alias})</span>
                ) : null}
                {official ? <Badge tone="primary" className="text-[10px]">Oficial</Badge> : null}
              </div>
              <p className="truncate text-[12px] text-[var(--muted)]">{infoLine}</p>
              <p className="truncate text-[12px] text-[var(--muted)]">
                {presenceText || PRESENCE_LABELS[presence]}
                {todusId ? ` · toDus ID: ${todusId}` : ''}
              </p>
              {!exists ? (
                <p className="mt-0.5 text-[12px] text-[var(--warning)]">
                  Esta cuenta no existe en ToDus.
                </p>
              ) : bio ? (
                <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--muted)]">{bio}</p>
              ) : null}
            </div>
          </div>

          <div ref={messagesContainerRef} onScroll={onMessagesScroll} className="flex-1 overflow-y-auto p-4">
            {loadingMessages ? (
              <LoadingState label="Cargando mensajes…" />
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <MessageCircle size={26} className="text-[var(--muted)]" />
                <p className="text-[14px] font-medium">Aún no hay mensajes</p>
                <p className="text-[13px] text-[var(--muted)]">
                  Escribe abajo para iniciar la conversación con {displayName}.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {hasMore ? (
                  <div className="flex justify-center pb-2">
                    <Button type="button" variant="secondary" size="sm" onClick={loadOlder} disabled={loadingOlder}>
                      {loadingOlder ? 'Cargando…' : 'Cargar mensajes anteriores'}
                    </Button>
                  </div>
                ) : null}
                {messages.map(message => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    isOwn={message.direction === 'outgoing'}
                    autoDownloadMedia={autoDownloadMedia}
                    replyPreview={message.replyToId ? (messages.find(m => m.id === message.replyToId || m.stanzaId === message.replyToId)?.body ?? 'Mensaje original') : null}
                    onReply={handleReply}
                    onRetry={(m) => void handleRetry(m)}
                    onDeleteLocal={(m) => void handleDeleteLocal(m)}
                    onCopy={(m) => { void navigator.clipboard?.writeText(m.body ?? '').then(() => toast('success', 'Mensaje copiado.')).catch(() => {}); }}
                  />
                ))}
                <div ref={bottomRef} />
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border)] bg-[var(--surface)] p-3">
                {replyTo ? (
              <div className="mb-3 flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-[var(--primary)]">Respondiendo</p>
                  <p className="truncate text-[12px] text-[var(--muted)]">{replyTo.body || `[${replyTo.type}]`}</p>
                </div>
                <button type="button" className="text-[var(--muted)] hover:text-[var(--text)]" onClick={() => setReplyTo(null)} aria-label="Cancelar respuesta">
                  <X size={14} />
                </button>
              </div>
            ) : null}
        {selectedFile ? (
              <div className="mb-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2">
                <div className="flex items-center gap-3">
                  {selectedPreviewUrl ? (
                    <img src={selectedPreviewUrl} alt={selectedFile.name} className="h-14 w-14 rounded object-cover border border-[var(--border)]" />
                  ) : (
                    <div className="h-14 w-14 rounded border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--muted)]">
                      <FileText size={20} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{selectedFile.name}</p>
                    <p className="text-[12px] text-[var(--muted)]">{formatFileSize(selectedFile.size)}</p>
                  </div>
                  {uploadingMedia ? (
                    <Button type="button" variant="ghost" size="sm" onClick={() => uploadAbortRef.current?.abort()} aria-label="Cancelar subida">Cancelar</Button>
                  ) : (
                    <Button type="button" variant="ghost" size="sm" onClick={clearSelectedFile} aria-label="Quitar archivo">
                      <X size={16} />
                    </Button>
                  )}
                </div>
                {uploadProgress !== null ? (
                  <div className="mt-2">
                    <div className="h-1.5 overflow-hidden rounded bg-[var(--border)]">
                      <div className="h-full bg-[var(--primary)]" style={{ width: `${uploadProgress}%` }} />
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--muted)]">Subiendo: {uploadProgress}%</p>
                  </div>
                ) : null}
              </div>
            ) : null}
            <form onSubmit={handleSend} className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={event => {
                  handlePickFile(event.target.files?.[0] ?? null);
                }}
                accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
                disabled={sending || uploadingMedia || !contactJid}
                aria-label="Adjuntar archivo"
                title="Adjuntar archivo"
                className="px-3"
              >
                <Paperclip size={16} />
              </Button>
              <div className="min-w-0 flex-1">
                <Input
                  label="Mensaje"
                  hideLabel
                  value={draft}
                  onChange={event => setDraft(event.target.value)}
                  placeholder={selectedFile ? 'Añade un pie de foto/texto (opcional)…' : 'Escribe un mensaje…'}
                  autoComplete="off"
                  maxLength={4096}
                  disabled={sending || uploadingMedia}
                />
              </div>
              <Button
                type="submit"
                disabled={(!draft.trim() && !selectedFile) || !contactJid || sending || uploadingMedia}
                loading={sending || uploadingMedia}
                icon={<Send size={18} />}
                aria-label="Enviar mensaje"
              >
                {uploadingMedia ? 'Subiendo…' : 'Enviar'}
              </Button>
            </form>
            <p className="mt-2 text-[11px] text-[var(--muted)]">
              Multimedia: subida por URL prefirmada y envío por ToDus. La descarga automática solo se intenta si la activaste en Ajustes.
            </p>
          </div>
        </div>
      </PageBody>
    </>
  );
}
