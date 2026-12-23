import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Store, ShoppingCart, Tag, User, Image } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { catalogApi } from '@/lib/api/catalog';
import { logger } from '@/lib/logger';
import { Button } from '@/components/ui/button';
import { messageForError } from '@/lib/api/errors';
import type { ProductDTO } from '@/lib/api/catalog';

export default function CatalogPage() {
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await catalogApi.list(50, 0);
      setProducts(res.items);
    } catch (err) {
      logger.error('Error cargando catálogo', { error: String(err) });
      setError(messageForError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) {
    return (
      <>
        <PageHeader title="Catálogo" description="Productos publicados en ToDus." />
        <PageBody>
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-3">
              <Store className="h-8 w-8 animate-pulse text-[var(--muted)]" aria-hidden="true" />
              <p className="text-[13px] text-[var(--muted)]">Cargando catálogo…</p>
            </div>
          </div>
        </PageBody>
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageHeader title="Catálogo" description="Productos publicados en ToDus." />
        <PageBody>
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Store className="h-12 w-12 text-[var(--muted)]" aria-hidden="true" />
            <h3 className="mt-4 text-[15px] font-medium">No se pudo cargar el catálogo</h3>
            <p className="mt-2 text-[13px] text-[var(--muted)]">{error}</p>
            <Button type="button" onClick={() => void load()} className="mt-4">
              Reintentar
            </Button>
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Catálogo" description="Productos publicados en ToDus." />
      <PageBody>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.length === 0 ? (
            <div className="col-span-3 flex flex-col items-center justify-center py-20 text-center">
              <Store className="h-12 w-12 text-[var(--muted)]" aria-hidden="true" />
              <h3 className="mt-4 text-[15px] font-medium">Sin productos</h3>
              <p className="mt-2 text-[13px] text-[var(--muted)]">
                El catálogo está vacío o no hay productos publicados.
              </p>
            </div>
          ) : (
            products.map((product) => (
              <article
                key={product.id || product.todus_id}
                className="flex flex-col rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 hover:border-[var(--primary)] transition-colors"
              >
                <div className="aspect-square rounded-md border border-[var(--border)] bg-[var(--surface-2)] mb-3 overflow-hidden">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--muted)]">
                      <Image className="w-8 h-8" />
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <h3 className="text-[14px] font-medium text-[var(--text)] line-clamp-2">
                    {product.title}
                  </h3>
                  {product.description && (
                    <p className="mt-1 text-[12px] text-[var(--muted)] line-clamp-2">
                      {product.description}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium">
                      {product.price !== null ? `${product.price} ${product.currency ?? ''}` : 'Precio no indicado'}
                    </span>
                    {product.tags.length > 0 && (
                      <span className="text-[11px] text-[var(--muted)] bg-[var(--surface-2)] px-2 py-1 rounded">
                        {product.tags[0]}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Link
                      to={`/catalog/${product.todus_id}/${product.id}`}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-[12px] bg-[var(--surface-2)] border border-[var(--border)] rounded-lg hover:bg-[var(--border)] text-[var(--text)] transition-colors"
                    >
                      <ShoppingCart size={14} className="mr-1" /> Ver producto
                    </Link>
                    <span className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[var(--border)] text-[var(--muted)]" aria-hidden="true">
                      <Tag size={14} />
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-1 text-[10px] text-[var(--muted)]">
                    <User size={12} />
                    <span>{product.owner_jid?.split('@')[0] ?? 'Desconocido'}</span>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </PageBody>
    </>
  );
}
