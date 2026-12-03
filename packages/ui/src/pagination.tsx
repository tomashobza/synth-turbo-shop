import { cx } from "./cx.js";

export type PageItem = number | "ellipsis";

/** Page numbers to show: always first and last, plus a window around the current page. */
export function paginationRange(current: number, total: number, siblings = 1): PageItem[] {
  if (total <= 1) return [1];
  const page = Math.min(Math.max(current, 1), total);
  const start = Math.max(2, page - siblings);
  const end = Math.min(total - 1, page + siblings);
  const items: PageItem[] = [1];
  if (start > 2) items.push(start === 3 ? 2 : "ellipsis");
  for (let p = start; p <= end; p++) items.push(p);
  if (end < total - 1) items.push(end === total - 2 ? total - 1 : "ellipsis");
  items.push(total);
  return items;
}

export interface PaginationProps {
  page: number;
  pageCount: number;
  hrefForPage: (page: number) => string;
  label?: string;
}

export function Pagination({
  page,
  pageCount,
  hrefForPage,
  label = "Pagination",
}: PaginationProps) {
  if (pageCount <= 1) return null;
  const items = paginationRange(page, pageCount);
  return (
    <nav className="ts-pagination" aria-label={label}>
      {page > 1 ? (
        <a className="ts-pagination__link" href={hrefForPage(page - 1)} rel="prev">
          Previous
        </a>
      ) : (
        <span className="ts-pagination__link ts-pagination__link--disabled" aria-disabled="true">
          Previous
        </span>
      )}
      <ul className="ts-pagination__pages">
        {items.map((item, i) =>
          item === "ellipsis" ? (
            <li key={`e${i}`} aria-hidden="true">
              …
            </li>
          ) : (
            <li key={item}>
              <a
                className={cx(
                  "ts-pagination__link",
                  item === page && "ts-pagination__link--current",
                )}
                href={hrefForPage(item)}
                aria-current={item === page ? "page" : undefined}
              >
                {item}
              </a>
            </li>
          ),
        )}
      </ul>
      {page < pageCount ? (
        <a className="ts-pagination__link" href={hrefForPage(page + 1)} rel="next">
          Next
        </a>
      ) : (
        <span className="ts-pagination__link ts-pagination__link--disabled" aria-disabled="true">
          Next
        </span>
      )}
    </nav>
  );
}
