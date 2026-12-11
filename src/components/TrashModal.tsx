import React from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import { Language, TrashEntry } from '../types';
import { formatDate } from '../utils/bengali';

interface TrashModalProps {
  isOpen: boolean;
  trash: TrashEntry[];
  lang: Language;
  onRestore: (trashId: string) => void;
  onDeletePermanent: (trashId: string) => void;
  onEmptyTrash: () => void;
  onClose: () => void;
}

export const TrashModal: React.FC<TrashModalProps> = ({
  isOpen,
  trash,
  lang,
  onRestore,
  onDeletePermanent,
  onEmptyTrash,
  onClose,
}) => {
  const isEn = lang === 'en';
  if (!isOpen) return null;

  const validItems = [...trash].sort((a, b) => b.deletedAt - a.deletedAt);

  return (
    <div
      className="fixed modal-above-nav z-[90] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Trash' : 'ট্র্যাশ'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[28px] sm:rounded-[24px] bg-white dark:bg-[#211421] border-t sm:border border-[rgba(226,19,110,0.12)] p-4 sm:p-5 shadow-2xl animate-wallet-in space-y-4">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[#FEF6E9] dark:bg-[#F5A524]/20 text-[#D97706] flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#1F2430] dark:text-[#F5EFF4]">
                {isEn ? 'Trash' : 'ট্র্যাশ'}
              </h2>
              <p className="text-xs text-[#7A8190] dark:text-[#A496A4]">
                {isEn ? 'Deleted items are kept for 30 days' : 'মুছে ফেলা হিসাব ৩০ দিন পর্যন্ত এখানে থাকে'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#7A8190] hover:bg-pink-50 dark:hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {validItems.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF4F9] dark:bg-white/5 text-[#E2136E]/60 mx-auto flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4]">
              {isEn ? 'Trash is empty' : 'ট্র্যাশ খালি আছে'}
            </p>
            <p className="text-xs text-[#7A8190] dark:text-[#A496A4]">
              {isEn
                ? 'Deleted errands or records will appear here so you can restore them.'
                : 'কোনো কাজ বা হিসাব মুছে ফেললে ফেরত আনার জন্য এখানে দেখা যাবে।'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {validItems.map((entry) => {
              const deletedDateISO = new Date(entry.deletedAt).toISOString().slice(0, 10);
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-[rgba(226,19,110,0.10)] bg-[#FFF4F9]/50 dark:bg-[#150B14] p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4] truncate">
                      {isEn ? entry.labelEn : entry.labelBn}
                    </p>
                    <p className="text-[11px] text-[#7A8190] dark:text-[#A496A4]">
                      {isEn ? 'Deleted on ' : 'মুছে ফেলা: '}
                      {formatDate(deletedDateISO, lang)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestore(entry.id)}
                      className="min-h-[36px] px-3 rounded-xl bg-[#E8F7F0] dark:bg-[#1FA971]/20 text-[#1FA971] text-xs font-bold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Restore' : 'ফেরত আনুন'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePermanent(entry.id)}
                      aria-label={isEn ? 'Delete permanently' : 'স্থায়ীভাবে মুছুন'}
                      className="min-h-[36px] min-w-[36px] rounded-xl text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={onEmptyTrash}
              className="w-full min-h-[42px] rounded-xl border border-red-200 dark:border-red-900/40 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              {isEn ? 'Empty Trash' : 'সব স্থায়ীভাবে মুছুন'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
