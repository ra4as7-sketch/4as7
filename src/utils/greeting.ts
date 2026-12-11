import { HisabData, Language } from '../types';
import {
  formatCurrency,
  getCurrentMonthKey,
  getTodayISO,
} from './bengali';
import { computeAccountBalances } from './bengali';
import { computeOpenCreditBreakdown } from './creditRecords';

export interface HomeGreetingResult {
  line1: string;
  emoji: string;
  line2: string;
  tone: 'warning' | 'info' | 'neutral';
}

export function getTimeGreetingWindow(date: Date, lang: Language): { greeting: string; emoji: string } {
  const hour = date.getHours();
  if (hour >= 4 && hour < 6) {
    return { greeting: lang === 'en' ? 'Early Morning' : 'শুভ ভোর', emoji: '🌅' };
  }
  if (hour >= 6 && hour < 12) {
    return { greeting: lang === 'en' ? 'Good Morning' : 'শুভ সকাল', emoji: '☀️' };
  }
  if (hour >= 12 && hour < 15) {
    return { greeting: lang === 'en' ? 'Good Afternoon' : 'শুভ দুপুর', emoji: '🌤️' };
  }
  if (hour >= 15 && hour < 18) {
    return { greeting: lang === 'en' ? 'Good Afternoon' : 'শুভ বিকাল', emoji: '🌇' };
  }
  if (hour >= 18 && hour < 20) {
    return { greeting: lang === 'en' ? 'Good Evening' : 'শুভ সন্ধ্যা', emoji: '🌆' };
  }
  return { greeting: lang === 'en' ? 'Good Night' : 'শুভ রাত্রি', emoji: '🌙' };
}

export function buildHomeGreeting(
  data: HisabData,
  lang: Language,
  hideBalances = false,
  now = new Date()
): HomeGreetingResult {
  const { greeting, emoji } = getTimeGreetingWindow(now, lang);
  const name = data.settings.userName?.trim() || '';
  const line1 = name ? `${greeting}, ${name}` : greeting;

  const todayISO = getTodayISO();
  const overdueUpcomingCount = (data.upcoming || []).filter(
    (u) => !u.completed && u.expectedDate < todayISO
  ).length;
  const overdueCreditCount = (data.debtTransactions || []).filter(
    (t) =>
      t.isLoanExpense &&
      !t.settledDate &&
      !t.cancelledDate &&
      t.dueDate &&
      t.dueDate < todayISO
  ).length;
  const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
  const staleErrandCount = (data.errands || []).filter(
    (e) =>
      e.status === 'active' &&
      now.getTime() - new Date(e.date + 'T00:00:00').getTime() >= threeDaysMs
  ).length;

  const totalOverdue = overdueUpcomingCount + overdueCreditCount + staleErrandCount;
  if (totalOverdue > 0) {
    return {
      line1,
      emoji,
      tone: 'warning',
      line2:
        lang === 'en'
          ? `${totalOverdue} due or ongoing item${totalOverdue > 1 ? 's' : ''} need attention`
          : `${totalOverdue}টি বকেয়া বা চলমান কাজ মনোযোগ দাবি করছে`,
    };
  }

  if (hideBalances) {
    return {
      line1,
      emoji,
      tone: 'neutral',
      line2: lang === 'en' ? "Amounts hidden • Ready to log today's expenses" : 'পরিমাণ লুকানো আছে • আজকের হিসাব রাখতে প্রস্তুত',
    };
  }

  const currentMonth = getCurrentMonthKey();
  const monthRecord = data.months?.[currentMonth];
  const monthBudget = monthRecord?.budget || 0;
  if (monthBudget > 0) {
    const monthSpent = (data.expenses || [])
      .filter((e) => e.date.startsWith(currentMonth) && !e.isBazarWriteoff && !e.isErrandWriteoff)
      .reduce((sum, e) => sum + e.amount, 0);
    const remaining = monthBudget - monthSpent;
    if (remaining < 0) {
      return {
        line1,
        emoji,
        tone: 'warning',
        line2:
          lang === 'en'
            ? `Over this month's budget by ${formatCurrency(Math.abs(remaining), lang)}`
            : `এই মাসের বাজেট ${formatCurrency(Math.abs(remaining), lang)} ছাড়িয়েছে`,
      };
    }
    return {
      line1,
      emoji,
      tone: 'info',
      line2:
        lang === 'en'
          ? `${formatCurrency(remaining, lang)} left in this month's budget`
          : `এই মাসের বাজেট বাকি ${formatCurrency(remaining, lang)}`,
    };
  }

  const balances = computeAccountBalances(data);
  const openCredit = computeOpenCreditBreakdown(data.debtTransactions || [], data.friends || []);
  if (openCredit.totalAmount > 0) {
    return {
      line1,
      emoji,
      tone: 'neutral',
      line2:
        lang === 'en'
          ? `Open credit & loans: ${formatCurrency(openCredit.totalAmount, lang)}`
          : `বাকি ও ঋণ বকেয়া: ${formatCurrency(openCredit.totalAmount, lang)}`,
    };
  }

  const totalAvailable = (balances.bkash || 0) + (balances.bank || 0) + (balances.cash || 0);

  return {
    line1,
    emoji,
    tone: 'neutral',
    line2:
      lang === 'en'
        ? `Available balance: ${formatCurrency(totalAvailable, lang)}`
        : `আজকের মোট ব্যালেন্স: ${formatCurrency(totalAvailable, lang)}`,
  };
}
