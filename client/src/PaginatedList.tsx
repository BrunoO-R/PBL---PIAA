import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { ReactNode } from 'react';

export type PageResult<T> = { items: T[]; total: number; page: number; pageSize: number; totalPages: number };
type Props = {
  search: string; onSearch: (value: string) => void; searchPlaceholder: string;
  filters?: ReactNode; page: number; total: number; totalPages: number; onPage: (page: number) => void;
  children: ReactNode; empty: ReactNode; loading?: boolean;
};

export default function PaginatedList({ search, onSearch, searchPlaceholder, filters, page, total, totalPages, onPage, children, empty, loading }: Props) {
  return <>
    <div className="paginated-list-toolbar">
      <label className="paginated-search"><Search size={17}/><input value={search} onChange={event => onSearch(event.target.value)} placeholder={searchPlaceholder}/></label>
      {filters && <div className="paginated-filters">{filters}</div>}
      <span className="paginated-total">{total} registro(s)</span>
    </div>
    <div className={`paginated-list-content ${loading ? 'is-loading' : ''}`}>{total ? children : empty}</div>
    {totalPages > 1 && <nav className="pagination" aria-label="Paginação">
      <span>Página {page} de {totalPages} · até 10 itens</span>
      <div><button type="button" className="secondary" onClick={() => onPage(page - 1)} disabled={page <= 1 || loading} aria-label="Página anterior"><ChevronLeft size={16}/> Anterior</button><button type="button" className="secondary" onClick={() => onPage(page + 1)} disabled={page >= totalPages || loading} aria-label="Próxima página">Próxima <ChevronRight size={16}/></button></div>
    </nav>}
  </>;
}
