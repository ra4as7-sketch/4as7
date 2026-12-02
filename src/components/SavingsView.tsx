import React from 'react';
import { PiggyBank } from 'lucide-react';
import { HisabData, SavingsGoal, SavingsTransaction } from '../types';
import { SavingsGoalsSection } from './SavingsGoalsSection';

interface SavingsViewProps {
  data: HisabData;
  onSaveGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt'>, editId?: string) => void;
  onDeleteGoal: (goalId: string) => void;
  onAddSavingsTransaction: (tx: Omit<SavingsTransaction, 'id' | 'createdAt'>) => void;
  onDeleteSavingsTransaction: (txId: string) => void;
}

export const SavingsView: React.FC<SavingsViewProps> = ({
  data,
  onSaveGoal,
  onDeleteGoal,
  onAddSavingsTransaction,
  onDeleteSavingsTransaction,
}) => {
  const isEn = data.settings.language === 'en';

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <PiggyBank className="w-5 h-5 text-teal-700 dark:text-teal-400" />
        <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          {isEn ? 'Savings Goals' : 'সঞ্চয় লক্ষ্য'}
        </h1>
      </div>

      <SavingsGoalsSection
        data={data}
        variant="full"
        onSaveGoal={onSaveGoal}
        onDeleteGoal={onDeleteGoal}
        onAddSavingsTransaction={onAddSavingsTransaction}
        onDeleteSavingsTransaction={onDeleteSavingsTransaction}
      />
    </div>
  );
};
