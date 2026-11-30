import type { PageMeta } from '@aftercare/shared';
import { ApiException } from './api-error';

const MAX_PAGE_WINDOW = 10_000;

export interface NormalizedPagination {
  page: number;
  pageSize: number;
  offset: number;
  order: 'asc' | 'desc';
  sort: string;
  search?: string;
}

export interface PaginationInput {
  page?: number;
  pageSize?: number;
  sort?: string;
  order?: 'asc' | 'desc';
  search?: string;
}

export class PageResult<T> {
  constructor(
    public readonly data: T[],
    public readonly meta: PageMeta,
  ) {}
}

export function normalizePagination(
  query: PaginationInput,
  defaultSort: string,
): NormalizedPagination {
  const page = query.page && query.page > 0 ? Math.floor(query.page) : 1;
  const requestedSize = Number(query.pageSize ?? 25);
  // D-04: clamp rather than silently substituting a different size, so the
  // client sees the size it asked for and meta reports the effective value.
  const pageSize = Number.isFinite(requestedSize)
    ? Math.min(100, Math.max(1, Math.floor(requestedSize)))
    : 25;

  const offset = (page - 1) * pageSize;
  if (offset + pageSize > MAX_PAGE_WINDOW) {
    // The contract caps deep pagination; callers should narrow the filter.
    throw new ApiException('VALIDATION_FAILED', 400, 'Page window exceeds 10000 rows', {
      field: 'page',
    });
  }

  return {
    page,
    pageSize,
    offset,
    order: query.order === 'asc' ? 'asc' : 'desc',
    sort: query.sort ?? defaultSort,
    search: query.search?.trim() || undefined,
  };
}

export function pageMeta(page: number, pageSize: number, total: number): PageMeta {
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  return {
    page,
    pageSize,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1 && total > 0,
  };
}

export function pageOf<T>(
  rows: T[],
  total: number,
  pagination: NormalizedPagination,
): PageResult<T> {
  return new PageResult(rows, pageMeta(pagination.page, pagination.pageSize, total));
}

/** Rejects unknown sort fields instead of silently ignoring them. */
export function assertSort(sort: string, allowed: readonly string[]): string {
  if (!allowed.includes(sort)) {
    throw new ApiException('VALIDATION_FAILED', 400, 'Unknown sort field', {
      field: 'sort',
      allowed,
    });
  }
  return sort;
}
