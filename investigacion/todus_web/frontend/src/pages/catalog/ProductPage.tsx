import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Store, Tag, User, Image, Mail } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { catalogApi } from '@/lib/api/catalog';
import { logger } from '@/lib/logger';
import { Button } from '@/components/ui/button';
import { messageForError } from '@/lib/api/errors';
import type { ProductDTO } from '@/lib/api/catalog';

export default function ProductPage() {
  const { todusId, productId } = useParams<{ todusId: string; productId: string }>();
  const [product, setProduct] = useState<ProductDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!todusId || !productId) {
      setError('Faltan identificadores del producto');
      setLoading(false);
      return;
    }

    let cancelled = false;
    const findProduct = async () => {
      setLoading(true);
      setError(null);
      try {
        // El backend no expone detalle por ID; se busca paginando con límite acotado.
        const limit = 100;
        let offset = 0;
        for (let page = 0; page < 10; page += 1) {
          const res = await catalogApi.list(limit, offset);
          const p = res.items.find(i => i.id === productId || i.todus_id === todusId);
          if (p) {
            if (!cancelled) setProduct(p);
            return;
          }
          if (res.next_offset == null || res.items.length === 0) break;
          offset = res.next_offset;
        }
        if (!cancelled) setError('Producto no encontrado. Puede estar fuera de las primeras páginas del catálogo.');
      } catch (err) {
        logger.error('Error cargando producto', { error: String(err) });
        if (!cancelled) setError(messageForError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void findProduct();
    return () => {
      cancelled = true;
    };
  }, [todusId, productId]);

  if (loading) {
    return (
      <>
        <PageHeader title="Producto" description={productId ?? ''} />
        <PageBody>
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-3">
              <Store className="h-8 w-8 animate-pulse text-[var(--muted)]" aria-hidden="true" />
              <p className="text-[13px] text-[var(--muted)]">Cargando producto…</p>
            </div>
          </div>
        </PageBody>
      </>
    );
  }

  if (error || !product) {
    return (
      <>
        <PageHeader title="Producto" description={productId ?? ''} />
        <PageBody>
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Store className="h-12 w-12 text-[var(--muted)]" aria-hidden="true" />
            <h3 className="mt-4 text-[15px] font-medium">{error || 'Producto no encontrado'}</h3>
            <Button
              type="button"
              onClick={() => window.history.back()}
              className="mt-4"
            >
              Volver al catálogo
            </Button>
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={product.title}
        description={product.description ?? 'Sin descripción'}
      />
      <PageBody>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <div className="aspect-square rounded-lg border border-[var(--border)] bg-[var(--surface-2)] overflow-hidden">
              {product.image_url ? (
                <img
                  src={product.image_url}
                  alt={product.title}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <Image className="w-full h-full text-[var(--muted)]" />
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {product.tags.map((tag: string) => (
                <span
                  key={tag}
                  className="text-[11px] text-[var(--muted)] bg-[var(--surface-2)] px-2 py-1 rounded"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-col">
            <h1 className="text-[20px] font-bold text-[var(--text)] mb-2">{product.title}</h1>
            {product.description && (
              <div className="mb-4">
                <p className="text-[14px] text-[var(--text)] leading-relaxed">
                  {product.description}
                </p>
              </div>
            )}
            <div className="mb-6">
              <span className="text-[20px] font-bold">
                {product.price !== null ? `${product.price} ${product.currency ?? ''}` : 'Precio no indicado'}
              </span>
            </div>
            <div className="space-y-3 text-[13px] text-[var(--muted)]">
              <div className="flex items-center gap-2">
                <Tag size={16} />
                <span>Producto</span>
              </div>
              {product.owner_jid && (
                <div className="flex items-center gap-2">
                  <User size={16} />
                  <span>{product.owner_jid}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Mail size={16} />
                <span>Publicado en ToDus</span>
              </div>
            </div>
            <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[12px] text-[var(--muted)]">
              La compra/carrito no está disponible: este cliente solo soporta lectura del catálogo.
            </p>
            <Button
              type="button"
              variant="secondary"
              className="w-full mt-3"
              onClick={() => window.history.back()}
            >
              Volver al catálogo
            </Button>
          </div>
        </div>
      </PageBody>
    </>
  );
}