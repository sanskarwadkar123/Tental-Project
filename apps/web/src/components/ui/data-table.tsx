
"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface DataTableColumn<T> {
  key: keyof T;
  label: string;
  render?: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  pageSize?: number;
  emptyMessage?: string;
  searchPlaceholder?: string;
}

export default function DataTable<T extends { id: string | number }>({
  columns,
  data,
  pageSize = 5,
  emptyMessage = "No records found.",
}: DataTableProps<T>) {
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const visibleData = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return data.slice(startIndex, startIndex + pageSize);
  }, [data, currentPage, pageSize]);

  const startIndex = (currentPage - 1) * pageSize;

  return (
    <div className="ui-data-table">
      <div className="ui-data-table-toolbar">
        <span className="ui-data-table-count">
          {data.length} records
        </span>
      </div>

      <div className="ui-data-table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={String(column.key)}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {visibleData.length > 0 ? (
              visibleData.map((row) => (
                <tr key={row.id}>
                  {columns.map((column) => (
                    <td key={String(column.key)}>
                      {column.render
                        ? column.render(row)
                        : String(row[column.key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="ui-data-table-empty"
                >
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="ui-data-table-footer">
        <span>
          Showing {data.length === 0 ? 0 : startIndex + 1}–
          {Math.min(startIndex + pageSize, data.length)} of {data.length}
        </span>

        <div className="ui-data-table-pagination">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((previous) => previous - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={16} />
          </button>

          <span>
            {currentPage} / {totalPages}
          </span>

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setPage((previous) => previous + 1)}
            aria-label="Next page"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
