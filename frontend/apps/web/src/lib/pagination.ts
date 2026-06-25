export type Paginated<T> = {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  page: number;
  totalPages: number;
  hasMore: boolean;
};

export function paginatedQuery(page: number, limit = 50) {
  return `page=${page}&limit=${limit}`;
}
