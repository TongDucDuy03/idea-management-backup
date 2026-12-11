import { ChartOptions } from 'chart.js';
import { IdeaStatus } from '../types';

export const CHART_FONT_FAMILY =
  '"Inter Variable", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export const VICO_CHART_PALETTE = {
  primary: '#1D4ED8',
  primarySoft: 'rgba(29, 78, 216, 0.12)',
  blue: '#2563EB',
  sky: '#0284C7',
  teal: '#0D9488',
  emerald: '#059669',
  emeraldSoft: 'rgba(5, 150, 105, 0.12)',
  amber: '#D97706',
  indigo: '#4F46E5',
  slate: '#64748B',
  rose: '#DC2626',
};

export const VICO_STATUS_CHART_COLORS: Record<IdeaStatus, string> = {
  [IdeaStatus.DE_NGHI_MOI]: '#0284C7',     // Sky 600
  [IdeaStatus.XEM_XET]: '#D97706',         // Amber 600
  [IdeaStatus.CHO_PHE_DUYET]: '#EA580C',   // Orange 600
  [IdeaStatus.TRIEN_KHAI]: '#2563EB',      // Blue 600
  [IdeaStatus.BAO_CAO_A3]: '#4F46E5',      // Indigo 600
  [IdeaStatus.KHEN_THUONG]: '#0D9488',     // Teal 600
  [IdeaStatus.DONE]: '#059669',            // Emerald 600
  [IdeaStatus.LUU_Y_TUONG]: '#64748B',     // Slate 500
  [IdeaStatus.KHONG_PHU_HOP]: '#94A3B8',   // Slate 400
  [IdeaStatus.REJECTED]: '#DC2626',        // Red 600
};

const BASE_TOOLTIP = {
  backgroundColor: '#0F172A',
  titleColor: '#F8FAFC',
  bodyColor: '#E2E8F0',
  borderColor: 'rgba(255, 255, 255, 0.1)',
  borderWidth: 1,
  padding: 10,
  cornerRadius: 8,
  boxPadding: 4,
  titleFont: {
    family: CHART_FONT_FAMILY,
    size: 12,
    weight: 600 as const,
  },
  bodyFont: {
    family: CHART_FONT_FAMILY,
    size: 12,
  },
};

export function createVerticalBarOptions(overrides?: {
  ySuffix?: string;
  yMax?: number;
  showLegend?: boolean;
}): ChartOptions<'bar'> {
  const { ySuffix = '', yMax, showLegend = false } = overrides || {};
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: showLegend,
        position: 'top',
        labels: {
          font: { family: CHART_FONT_FAMILY, size: 12, weight: 500 },
          color: '#475569',
          boxWidth: 10,
          usePointStyle: true,
        },
      },
      tooltip: BASE_TOOLTIP,
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: '#475569',
          font: { family: CHART_FONT_FAMILY, size: 11 },
          maxRotation: 25,
          minRotation: 0,
        },
      },
      y: {
        beginAtZero: true,
        ...(yMax !== undefined ? { max: yMax } : {}),
        border: { display: false },
        grid: { color: '#F1F5F9' },
        ticks: {
          color: '#64748B',
          ...(ySuffix ? {} : { precision: 0 }),
          font: { family: CHART_FONT_FAMILY, size: 11 },
          callback: value => `${value}${ySuffix}`,
        },
      },
    },
    elements: {
      bar: {
        borderRadius: 5,
      },
    },
  };
}

export function createHorizontalBarOptions(overrides?: {
  xSuffix?: string;
}): ChartOptions<'bar'> {
  const { xSuffix = '' } = overrides || {};
  return {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    layout: {
      padding: {
        left: 8,
        right: 12,
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: BASE_TOOLTIP,
    },
    scales: {
      x: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: '#F1F5F9' },
        ticks: {
          color: '#64748B',
          precision: 0,
          font: { family: CHART_FONT_FAMILY, size: 11 },
          callback: value => `${value}${xSuffix}`,
        },
      },
      y: {
        border: { display: false },
        grid: { display: false },
        ticks: {
          color: '#334155',
          font: { family: CHART_FONT_FAMILY, size: 11, weight: 500 },
        },
      },
    },
    elements: {
      bar: {
        borderRadius: 5,
      },
    },
  };
}

export function createLineOptions(): ChartOptions<'line'> {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: { display: false },
      tooltip: BASE_TOOLTIP,
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: '#475569',
          font: { family: CHART_FONT_FAMILY, size: 11 },
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: '#F1F5F9' },
        ticks: {
          color: '#64748B',
          precision: 0,
          font: { family: CHART_FONT_FAMILY, size: 11 },
        },
      },
    },
  };
}

export function createDoughnutOptions(): ChartOptions<'doughnut'> {
  return {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '66%',
    plugins: {
      legend: {
        position: 'right',
        labels: {
          color: '#334155',
          font: { family: CHART_FONT_FAMILY, size: 11, weight: 500 },
          boxWidth: 10,
          boxHeight: 10,
          padding: 10,
          usePointStyle: true,
          pointStyle: 'circle',
        },
      },
      tooltip: BASE_TOOLTIP,
    },
  };
}
