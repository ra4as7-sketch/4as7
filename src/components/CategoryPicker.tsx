import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { CategoryGroupId, CustomCategory, Language } from '../types';
import {
  CATEGORY_GROUPS,
  getCategoryDef,
  getCategoryGroupLabel,
  getCategoryLabel,
  searchCategoriesList,
} from '../utils/categories';
import { CategoryIcon } from './CategoryIcon';

interface CategoryPickerProps {
  value: string;
  onChange: (categoryId: string) => void;
  customCategories: CustomCategory[];
  onCreateCustomCategory?: (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
  }) => string;
  lang: Language;
  disabled?: boolean;
  label?: string;
}

export const CategoryPicker: React.FC<CategoryPickerProps> = ({
  value,
  onChange,
  customCategories,
  onCreateCustomCategory,
  lang,
  disabled = false,
  label,
}) => {
  const isEn = lang === 'en';
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [customBn, setCustomBn] = useState('');
  const [customEn, setCustomEn] = useState('');
  const [customGroup, setCustomGroup] = useState<CategoryGroupId>('others');
  const [customErr, setCustomErr] = useState('');

  const selectedDef = getCategoryDef(value, customCategories);

  const groupedResults = useMemo(() => {
    const matches = searchCategoriesList(search, customCategories, false);
    const map = new Map<CategoryGroupId, typeof matches>();
    for (const c of matches) {
      const arr = map.get(c.groupId) || [];
      arr.push(c);
      map.set(c.groupId, arr);
    }
    return CATEGORY_GROUPS.filter((g) => g.id !== 'system' && map.has(g.id)).map((g) => ({
      group: g,
      items: map.get(g.id) || [],
    }));
  }, [search, customCategories]);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const bn = customBn.trim();
    const en = customEn.trim();
    if (!bn && !en) {
      setCustomErr(
        isEn ? 'Enter at least one category name' : 'কমপক্ষে একটি নাম লিখুন'
      );
      return;
    }
    if (!onCreateCustomCategory) return;
    const newId = onCreateCustomCategory({
      nameBn: bn || en,
      nameEn: en || bn,
      groupId: customGroup,
    });
    onChange(newId);
    setCustomBn('');
    setCustomEn('');
    setCustomErr('');
    setShowCreateForm(false);
    setOpen(false);
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
          {label}
        </span>
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] flex items-center justify-between gap-2 text-left disabled:opacity-60 hover:border-[#E2136E]/60 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <CategoryIcon categoryId={value} customCategories={customCategories} className="w-4 h-4" />
          <div className="min-w-0">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate block">
              {getCategoryLabel(value, lang, customCategories)}
            </span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
            · {getCategoryGroupLabel(selectedDef.groupId, lang)}
          </span>
        </div>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div
          className="fixed modal-above-nav z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Choose Category' : 'ক্যাটাগরি নির্বাচন করুন'}
        >
          <div className="w-full sm:max-w-md max-h-full flex flex-col rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] shadow-2xl overflow-hidden animate-wallet-in">
            <div className="p-4 pb-3 border-b border-[#ECECF1] dark:border-[#2A2536] space-y-3">
              <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Select Category' : 'ক্যাটাগরি বাছাই করুন'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setShowCreateForm(false);
                  }}
                  className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search in English or Bengali (e.g. bus / বাস)...'
                      : 'বাংলা বা ইংরেজিতে খুঁজুন (যেমন: বাস / bus)...'
                  }
                  className="w-full min-h-[44px] pl-9 pr-9 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label={isEn ? 'Clear search' : 'মুছুন'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {onCreateCustomCategory && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm((v) => !v);
                    setCustomErr('');
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-dashed border-[#E2136E]/50 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] flex items-center justify-center gap-1.5 hover:bg-[#E2136E]/8"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {showCreateForm
                      ? isEn
                        ? 'Hide custom category form'
                        : 'ফর্ম লুকান'
                      : isEn
                        ? 'Add Custom Category'
                        : 'নতুন কাস্টম ক্যাটাগরি যোগ করুন'}
                  </span>
                </button>
              )}

              {showCreateForm && (
                <form
                  onSubmit={handleAddCustom}
                  className="rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                        {isEn ? 'Bengali Name' : 'বাংলা নাম'}
                      </label>
                      <input
                        type="text"
                        value={customBn}
                        onChange={(e) => {
                          setCustomBn(e.target.value);
                          setCustomErr('');
                        }}
                        placeholder={isEn ? 'যেমন: জিম' : 'যেমন: জিম ফি'}
                        className="w-full min-h-[40px] px-2.5 rounded-lg bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-xs text-[#1F2430] dark:text-[#F1EEF5]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                        {isEn ? 'English Name (Optional)' : 'ইংরেজি নাম (ঐচ্ছিক)'}
                      </label>
                      <input
                        type="text"
                        value={customEn}
                        onChange={(e) => {
                          setCustomEn(e.target.value);
                          setCustomErr('');
                        }}
                        placeholder="e.g. Gym Fee"
                        className="w-full min-h-[40px] px-2.5 rounded-lg bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-xs text-[#1F2430] dark:text-[#F1EEF5]"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={customGroup}
                      onChange={(e) => setCustomGroup(e.target.value as CategoryGroupId)}
                      className="flex-1 min-h-[40px] px-2.5 rounded-lg bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-xs text-[#1F2430] dark:text-[#F1EEF5]"
                    >
                      {CATEGORY_GROUPS.filter((g) => g.id !== 'system').map((g) => (
                        <option key={g.id} value={g.id}>
                          {isEn ? g.nameEn : g.nameBn}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-lg bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-xs font-bold text-white hover:brightness-105 whitespace-nowrap"
                    >
                      {isEn ? 'Create' : 'যোগ করুন'}
                    </button>
                  </div>
                  {customErr && <p className="text-xs text-red-600 dark:text-red-400">{customErr}</p>}
                </form>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {groupedResults.length === 0 ? (
                <p className="text-sm text-center text-slate-500 dark:text-slate-400 py-8">
                  {isEn ? 'No matching category found' : 'কোনো ক্যাটাগরি পাওয়া যায়নি'}
                </p>
              ) : (
                groupedResults.map(({ group, items }) => (
                  <div key={group.id} className="space-y-1.5">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 px-1">
                      {isEn ? group.nameEn : group.nameBn}
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {items.map((cat) => {
                        const active = selectedDef.id === cat.id;
                        const mainLabel = isEn ? cat.nameEn : cat.nameBn;
                        const subLabel = isEn ? cat.nameBn : cat.nameEn;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              onChange(cat.id);
                              setOpen(false);
                              setSearch('');
                            }}
                            className={`min-h-[46px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                              active
                                ? 'bg-pink-50 dark:bg-[#E2136E]/18 border-[#E2136E] text-[#E2136E] dark:text-[#FF4D94] font-bold'
                                : 'bg-[#F6F6F8] dark:bg-[#121018] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5] hover:bg-pink-50/40 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <CategoryIcon
                                categoryId={cat.id}
                                customCategories={customCategories}
                                className="w-4 h-4"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{mainLabel}</p>
                                {subLabel !== mainLabel && (
                                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                    {subLabel}
                                  </p>
                                )}
                              </div>
                            </div>
                            {active && <Check className="w-3.5 h-3.5 text-[#E2136E] dark:text-[#FF4D94] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
