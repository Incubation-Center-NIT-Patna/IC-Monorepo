'use client';

import React, { useState, useMemo } from 'react';
import { Search, ChevronLeft, ChevronRight } from '@/components/icons';

/**
 * Reusable DataTable component
 *
 * @param {Array} data - Array of data objects
 * @param {Array} columns - Array of column configs: { key, header, render?, sortable?, className? }
 * @param {string} searchPlaceholder - Placeholder for search bar
 * @param {Array} searchKeys - Array of string keys to search in each object
 * @param {number} defaultPageSize - Initial rows per page (default 10)
 * @param {Array} pageSizeOptions - Array of page size numbers
 * @param {React.ReactNode} actions - Optional right-side header controls / action buttons
 * @param {string} emptyMessage - Message to display when no records are found
 */
export default function DataTable({
  data = [],
  columns = [],
  searchPlaceholder = 'Search records...',
  searchKeys = [],
  defaultPageSize = 10,
  pageSizeOptions = [10, 25, 50, 100],
  actions = null,
  filterControl = null,
  onRowClick = null,
  emptyMessage = 'No records found matching your criteria.',
  className = '',
  serverSide = null,
}) {
  const isServer = Boolean(serverSide);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  const activeSearch = isServer ? (serverSide.search ?? '') : search;
  const activePage = isServer ? (serverSide.page ?? 1) : currentPage;
  const activePageSize = isServer ? (serverSide.limit ?? defaultPageSize) : pageSize;
  const activeSortConfig = isServer
    ? { key: serverSide.sortBy ?? null, direction: serverSide.sortOrder ?? 'asc' }
    : sortConfig;

  // 1. Search Filtering (client-side only)
  const filteredData = useMemo(() => {
    if (isServer || !search.trim()) return data;
    const query = search.toLowerCase().trim();

    return data.filter((item) => {
      if (searchKeys.length > 0) {
        return searchKeys.some((key) => {
          const val = item[key];
          return val !== undefined && val !== null && String(val).toLowerCase().includes(query);
        });
      }
      return Object.values(item).some(
        (val) => val !== undefined && val !== null && String(val).toLowerCase().includes(query)
      );
    });
  }, [isServer, data, search, searchKeys]);

  // 2. Column Sorting (client-side only)
  const sortedData = useMemo(() => {
    if (isServer || !sortConfig.key) return filteredData;

    return [...filteredData].sort((a, b) => {
      const aVal = a[sortConfig.key];
      const bVal = b[sortConfig.key];

      if (aVal === bVal) return 0;
      if (aVal === undefined || aVal === null) return 1;
      if (bVal === undefined || bVal === null) return -1;

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal;
      }

      const strA = String(aVal).toLowerCase();
      const strB = String(bVal).toLowerCase();
      return sortConfig.direction === 'asc'
        ? strA.localeCompare(strB)
        : strB.localeCompare(strA);
    });
  }, [isServer, filteredData, sortConfig]);

  // 3. Pagination
  const totalItems = isServer ? (serverSide.total ?? data.length) : sortedData.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / activePageSize));

  const paginatedData = useMemo(() => {
    if (isServer) return data;
    const start = (activePage - 1) * activePageSize;
    return sortedData.slice(start, start + activePageSize);
  }, [isServer, data, sortedData, activePage, activePageSize]);

  const handleSort = (key, sortable) => {
    if (sortable === false) return;
    const nextDirection =
      activeSortConfig.key === key && activeSortConfig.direction === 'asc' ? 'desc' : 'asc';
    if (isServer) {
      serverSide.onSortChange?.({ key, direction: nextDirection });
      return;
    }
    setSortConfig({ key, direction: nextDirection });
  };

  const goToPage = (page) => {
    const pageNum = Math.max(1, Math.min(page, totalPages));
    if (isServer) {
      serverSide.onPageChange?.(pageNum);
      return;
    }
    setCurrentPage(pageNum);
  };

  const startIndex = totalItems === 0 ? 0 : (activePage - 1) * activePageSize + 1;
  const endIndex = Math.min(activePage * activePageSize, totalItems);

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Top Toolbar: Search + Inline Filter (Left) + Show & Actions (Right) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Search Box + Inline Filter (Left) */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={activeSearch}
              onChange={(e) => {
                const nextVal = e.target.value;
                if (isServer) {
                  serverSide.onSearchChange?.(nextVal);
                } else {
                  setSearch(nextVal);
                  setCurrentPage(1);
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full pl-8 pr-3 py-2 text-xs rounded-md border border-slate-200 dark:border-[#263047] bg-white dark:bg-[#0B0D13] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500 focus:ring-1 focus:ring-[#1E40AF]/30 dark:focus:ring-blue-500/30 transition-all"
            />
          </div>
          {filterControl}
        </div>

        {/* Right Side: Show rows + Optional Actions */}
        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 shrink-0">
            <span>Show:</span>
            <select
              value={activePageSize}
              onChange={(e) => {
                const nextSize = Number(e.target.value);
                if (isServer) {
                  serverSide.onLimitChange?.(nextSize);
                } else {
                  setPageSize(nextSize);
                  setCurrentPage(1);
                }
              }}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-200 dark:border-[#263047] bg-white dark:bg-[#0B0D13] text-slate-800 dark:text-white focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500 cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt} className="bg-white dark:bg-[#0B0D13]">
                  {opt} rows
                </option>
              ))}
            </select>
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      </div>

      {/* Table Surface */}
      <div className="rounded-lg border border-slate-200/90 dark:border-[#1B202C] bg-white dark:bg-[#0B0D13] shadow-xs overflow-hidden">
        <div className="overflow-x-auto lg:overflow-visible">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50/90 dark:bg-[#07090E] text-slate-500 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-[#1B202C]">
              <tr>
                {columns.map((col) => {
                  const isSorted = activeSortConfig.key === col.key;
                  const isSortable = col.sortable !== false;

                  return (
                    <th
                      key={col.key}
                      onClick={() => isSortable && handleSort(col.key, col.sortable)}
                      className={`py-3 px-4 select-none whitespace-nowrap ${col.className || ''} ${
                        isSortable ? 'cursor-pointer hover:text-slate-900 dark:hover:text-slate-200 transition-colors' : ''
                      }`}
                    >
                      <div
                        className={`flex items-center gap-1.5 ${
                          col.className?.includes('text-center')
                            ? 'justify-center'
                            : col.className?.includes('text-right')
                              ? 'justify-end'
                              : ''
                        }`}
                      >
                        <span>{col.header}</span>
                        {isSortable && isSorted && (
                          <span className="text-[#1E40AF] dark:text-blue-400">
                            {activeSortConfig.direction === 'asc' ? '↑' : '↓'}
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-[#1B202C] text-slate-800 dark:text-white">
              {paginatedData.length > 0 ? (
                paginatedData.map((item, idx) => (
                  <tr
                    key={item.id || idx}
                    onClick={onRowClick ? () => onRowClick(item) : undefined}
                    className={`hover:bg-slate-50/80 dark:hover:bg-[#121622] transition-colors ${onRowClick ? 'cursor-pointer' : ''}`}
                  >
                    {columns.map((col) => (
                      <td key={col.key} className={`py-3 px-4 ${col.className || ''}`}>
                        {col.render ? col.render(item, idx) : item[col.key]}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="py-12 px-4 text-center text-slate-500 dark:text-slate-400"
                  >
                    <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">{emptyMessage}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">Try adjusting your search or filters.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer: Summary + Pagination Controls */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-[#1B202C] bg-slate-50/80 dark:bg-[#07090E] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="text-slate-500 dark:text-slate-300">
            Showing <strong className="text-slate-900 dark:text-white font-semibold">{startIndex}</strong> to{' '}
            <strong className="text-slate-900 dark:text-white font-semibold">{endIndex}</strong> of{' '}
            <strong className="text-slate-900 dark:text-white font-semibold">{totalItems}</strong> records
          </div>

          {/* Pagination Navigation Buttons */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => goToPage(activePage - 1)}
              disabled={activePage === 1}
              className="p-1.5 rounded-md border border-slate-200 dark:border-[#263047] bg-white dark:bg-[#121622] text-slate-700 dark:text-white hover:bg-slate-100 dark:hover:bg-[#192033] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {/* Page Numbers */}
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => {
                  return (
                    p === 1 ||
                    p === totalPages ||
                    (p >= activePage - 1 && p <= activePage + 1)
                  );
                })
                .map((pageNum, index, arr) => {
                  const prev = arr[index - 1];
                  const hasGap = prev && pageNum - prev > 1;

                  return (
                    <React.Fragment key={pageNum}>
                      {hasGap && <span className="px-1 text-slate-400 dark:text-slate-500">...</span>}
                      <button
                        onClick={() => goToPage(pageNum)}
                        className={`min-w-[28px] h-7 px-2 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                          activePage === pageNum
                            ? 'bg-[#1E40AF] dark:bg-blue-600 dark:shadow-[0_0_12px_rgba(37,99,235,0.35)] text-white shadow-2xs'
                            : 'bg-white dark:bg-[#121622] border border-slate-200 dark:border-[#263047] text-slate-700 dark:text-white hover:bg-slate-100 dark:hover:bg-[#192033]'
                        }`}
                      >
                        {pageNum}
                      </button>
                    </React.Fragment>
                  );
                })}
            </div>

            <button
              onClick={() => goToPage(activePage + 1)}
              disabled={activePage === totalPages || totalPages === 0}
              className="p-1.5 rounded-md border border-slate-200 dark:border-[#263047] bg-white dark:bg-[#121622] text-slate-700 dark:text-white hover:bg-slate-100 dark:hover:bg-[#192033] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
