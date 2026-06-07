/**
 * 每月新闻 store —— 存「上个月度」生成的头条，供 MonthSummary 展示。
 *
 * 生成逻辑在 systems/news（纯函数）；orchestrator.advanceMonth 末尾调用后 setMonthlyNews。
 * 不 import 业务 store（守跨 store 铁律）。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { NewsItem } from '@/types';

export const useNewsStore = defineStore('news', () => {
  /** 上个月度生成的本月头条（月度结算面板展示） */
  const lastMonthNews = ref<NewsItem[]>([]);

  function setMonthlyNews(items: NewsItem[]): void {
    lastMonthNews.value = items;
  }
  function reset(): void {
    lastMonthNews.value = [];
  }

  return { lastMonthNews, setMonthlyNews, reset };
});
