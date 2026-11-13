import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../../i18n';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  totalCount,
  pageSize = 10,
  onPageChange,
  isLoading = false,
}) => {
  const { t } = useTranslation('common');
  if (totalCount === 0) return null;

  const startRecord = Math.min((currentPage - 1) * pageSize + 1, totalCount);
  const endRecord = Math.min(currentPage * pageSize, totalCount);

  // Generate page numbers with ellipsis
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisible = 5;

    if (totalPages <= maxVisible + 2) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);

      if (start > 2) {
        pages.push('...');
      }

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (end < totalPages - 1) {
        pages.push('...');
      }

      pages.push(totalPages);
    }

    return pages;
  };

  const pages = getPageNumbers();

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 bg-surface border-t border-border-theme transition-colors">
      <div className="text-xs text-secondary-text font-medium">
        {t('showing')} <span className="font-bold text-primary-text">{formatNumber(startRecord)}</span> {t('to')}{' '}
        <span className="font-bold text-primary-text">{formatNumber(endRecord)}</span> {t('of')}{' '}
        <span className="font-bold text-primary-text">{formatNumber(totalCount)}</span> {t('entries')}
      </div>

      <div className="flex items-center space-x-1.5">
        {/* Previous Button */}
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1 || isLoading}
          className={`inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
            currentPage <= 1 || isLoading
              ? 'border-border-theme text-secondary-text/40 bg-subtle/40 cursor-not-allowed'
              : 'border-border-theme text-primary-text bg-surface hover:bg-subtle cursor-pointer shadow-xs'
          }`}
          aria-label={t('previous')}
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          {t('previous')}
        </button>

        {/* Page Number Buttons */}
        <div className="hidden sm:flex items-center space-x-1">
          {pages.map((p, idx) => {
            if (p === '...') {
              return (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-2.5 py-1.5 text-xs text-secondary-text select-none"
                >
                  …
                </span>
              );
            }

            const pageNum = p as number;
            const isActive = pageNum === currentPage;

            return (
              <button
                key={pageNum}
                onClick={() => onPageChange(pageNum)}
                disabled={isLoading}
                className={`min-w-8 h-8 flex items-center justify-center text-xs font-bold rounded-xl transition cursor-pointer ${
                  isActive
                    ? 'bg-accent-primary text-white shadow-xs'
                    : 'bg-surface border border-border-theme text-primary-text hover:bg-subtle'
                }`}
              >
                {formatNumber(pageNum)}
              </button>
            );
          })}
        </div>

        {/* Next Button */}
        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages || isLoading}
          className={`inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
            currentPage >= totalPages || isLoading
              ? 'border-border-theme text-secondary-text/40 bg-subtle/40 cursor-not-allowed'
              : 'border-border-theme text-primary-text bg-surface hover:bg-subtle cursor-pointer shadow-xs'
          }`}
          aria-label={t('next')}
        >
          {t('next')}
          <ChevronRight className="h-4 w-4 ml-1" />
        </button>
      </div>
    </div>
  );
};
