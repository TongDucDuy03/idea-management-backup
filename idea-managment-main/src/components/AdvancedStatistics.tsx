import React, { useState, useRef } from 'react';
import {
  Box,
  Typography,
  Grid,
  Card,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  LinearProgress,
  TableSortLabel,
  Button,
  IconButton,
} from '@mui/material';
import { NavigateBefore, NavigateNext } from '@mui/icons-material';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement,
  Filler,
} from 'chart.js';
import { Bar, getElementAtEvent } from 'react-chartjs-2';
import { useNavigate } from 'react-router-dom';
import { Idea } from '../types';
import {
  CHART_FONT_FAMILY,
  VICO_CHART_PALETTE,
  createHorizontalBarOptions,
  createVerticalBarOptions,
} from '../theme/chartTheme';
import {
  computeCompletionOnApprovedRate,
  filterIdeasByVnCriteria,
  getVietnamTodayStr,
  isApprovedForImplementation,
  isImplementedFinalOutcome,
  isSuccessfulOutcome,
  normalizeProposerName,
  shiftVietnamDateStr,
  toVietnamYearMonth,
} from '../utils/statisticsMetrics';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement,
  Filler
);

interface AdvancedStatisticsProps {
  ideas: Idea[];
  timeRange: string;
  departmentFilter: string;
  dateFrom?: string;
  dateTo?: string;
  isViewOnly?: boolean;
}

type ImplStats = {
  total: number;
  approved: number;
  deploying: number;
  implemented: number;
  implementedFinal: number;
  successful: number;
};

type DeptSortKey =
  | 'department'
  | 'total'
  | 'approved'
  | 'deploying'
  | 'implemented'
  | 'successful'
  | 'rate';

type UserSortKey =
  | 'name'
  | 'total'
  | 'approved'
  | 'deploying'
  | 'implemented'
  | 'successful'
  | 'rate';

const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const cardSurfaceSx = {
  p: 2.5,
  borderRadius: '12px',
  border: '1px solid #E2E8F0',
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  bgcolor: '#FFFFFF',
};

const EmptyChartPlaceholder: React.FC<{ message?: string }> = ({
  message = 'Chưa có dữ liệu trong bộ lọc hiện tại',
}) => (
  <Box
    sx={{
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: '8px',
      bgcolor: '#F8FAFC',
      border: '1px dashed #CBD5E1',
      px: 2,
      py: 4,
      textAlign: 'center',
    }}
  >
    <Typography variant="body2" sx={{ color: '#64748B' }}>
      {message}
    </Typography>
  </Box>
);

const AdvancedStatistics: React.FC<AdvancedStatisticsProps> = ({
  ideas,
  timeRange,
  departmentFilter,
  dateFrom,
  dateTo,
  isViewOnly = false,
}) => {
  const navigate = useNavigate();

  const navigateToAdmin = (query?: string) => {
    const basePath = isViewOnly ? '/admin-view' : '/admin';
    navigate(`${basePath}${query ? `?${query}` : ''}`);
  };

  const buildQuery = (additionalParams?: Record<string, string>) => {
    const params = new URLSearchParams();

    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    if (dateFrom || dateTo) params.set('filterType', 'dateRange');

    if (departmentFilter && departmentFilter !== 'all') {
      params.set('department', departmentFilter);
    }

    if (!dateFrom && !dateTo && timeRange && timeRange !== 'all') {
      const to = getVietnamTodayStr();
      let from: string | null = null;
      if (timeRange === 'week') from = shiftVietnamDateStr(-7);
      else if (timeRange === 'month') from = shiftVietnamDateStr(-30);
      else if (timeRange === 'quarter') from = shiftVietnamDateStr(-90);
      else if (timeRange === 'year') from = shiftVietnamDateStr(-365);

      if (from) params.set('dateFrom', from);
      params.set('dateTo', to);
    }

    if (additionalParams) {
      Object.entries(additionalParams).forEach(([key, value]) => {
        params.set(key, value);
      });
    }

    return params.toString();
  };

  const monthlyCountBarRef = useRef<any>(null);
  const departmentTotalCountRef = useRef<any>(null);
  const departmentBenefitRef = useRef<any>(null);
  const departmentRewardRef = useRef<any>(null);
  const userRewardRef = useRef<any>(null);
  const monthlyRewardRef = useRef<any>(null);
  const departmentApprovalRateRef = useRef<any>(null);
  const departmentImplementedPerApprovedRef = useRef<any>(null);
  const departmentIdeaShareRef = useRef<any>(null);

  const filteredIdeas = filterIdeasByVnCriteria(ideas, {
    dateFrom,
    dateTo,
    timeRange,
    departmentFilter,
    dateField: 'submissionDate',
  });
  const totalIdeas = filteredIdeas.length;

  const isDeploying = (status?: string) => status === 'Đang triển khai';

  const deptImplStatsFiltered: Record<string, ImplStats> = filteredIdeas.reduce(
    (acc, idea) => {
      const key = idea.department || 'Khác';
      if (!acc[key]) {
        acc[key] = {
          total: 0,
          approved: 0,
          deploying: 0,
          implemented: 0,
          implementedFinal: 0,
          successful: 0,
        };
      }
      acc[key].total += 1;
      if (isApprovedForImplementation(idea)) acc[key].approved += 1;
      if (isDeploying((idea as any).implementationStatus)) acc[key].deploying += 1;
      if (isImplementedFinalOutcome(idea)) {
        acc[key].implemented += 1;
        acc[key].implementedFinal += 1;
      }
      if (isSuccessfulOutcome(idea)) acc[key].successful += 1;
      return acc;
    },
    {} as Record<string, ImplStats>
  );

  const userImplStats: Record<string, ImplStats> = filteredIdeas.reduce(
    (acc, idea) => {
      const key = normalizeProposerName(idea.fullName);
      if (!acc[key]) {
        acc[key] = {
          total: 0,
          approved: 0,
          deploying: 0,
          implemented: 0,
          implementedFinal: 0,
          successful: 0,
        };
      }
      acc[key].total += 1;
      if (isApprovedForImplementation(idea)) acc[key].approved += 1;
      if (isDeploying((idea as any).implementationStatus)) acc[key].deploying += 1;
      if (isImplementedFinalOutcome(idea)) {
        acc[key].implemented += 1;
        acc[key].implementedFinal += 1;
      }
      if (isSuccessfulOutcome(idea)) acc[key].successful += 1;
      return acc;
    },
    {} as Record<string, ImplStats>
  );

  const departmentsForApprovalRate = Object.entries(deptImplStatsFiltered)
    .sort(([, a], [, b]) => {
      const rateA = a.total > 0 ? a.approved / a.total : 0;
      const rateB = b.total > 0 ? b.approved / b.total : 0;
      return rateB - rateA;
    })
    .slice(0, 8);

  const departmentApprovalRateData = {
    labels: departmentsForApprovalRate.map(([dept]) =>
      dept.length > 22 ? dept.substring(0, 22) + '…' : dept
    ),
    datasets: [
      {
        label: 'Tỷ lệ duyệt triển khai (%)',
        data: departmentsForApprovalRate.map(([, d]) =>
          d.total > 0 ? Number(((d.approved / d.total) * 100).toFixed(1)) : 0
        ),
        backgroundColor: VICO_CHART_PALETTE.primary,
        maxBarThickness: 24,
      },
    ],
  };

  const departmentsForImplPerApproved = Object.entries(deptImplStatsFiltered)
    .sort(([, a], [, b]) => {
      const rateA = computeCompletionOnApprovedRate(a.implementedFinal, a.approved);
      const rateB = computeCompletionOnApprovedRate(b.implementedFinal, b.approved);
      return rateB - rateA;
    })
    .slice(0, 8);

  const departmentImplementedPerApprovedRateData = {
    labels: departmentsForImplPerApproved.map(([dept]) =>
      dept.length > 22 ? dept.substring(0, 22) + '…' : dept
    ),
    datasets: [
      {
        label: 'Tỷ lệ hoàn tất trên số duyệt (%)',
        data: departmentsForImplPerApproved.map(([, d]) =>
          Number(computeCompletionOnApprovedRate(d.implementedFinal, d.approved).toFixed(1))
        ),
        backgroundColor: VICO_CHART_PALETTE.teal,
        maxBarThickness: 24,
      },
    ],
  };

  const sortedDepartmentsByTotal = Object.entries(deptImplStatsFiltered)
    .sort(([, a], [, b]) => b.total - a.total)
    .slice(0, 8);

  const departmentTotalCountData = {
    labels: sortedDepartmentsByTotal.map(([dept]) =>
      dept.length > 22 ? dept.substring(0, 22) + '…' : dept
    ),
    datasets: [
      {
        label: 'Tổng số ý tưởng',
        data: sortedDepartmentsByTotal.map(([, data]) => data.total),
        backgroundColor: VICO_CHART_PALETTE.blue,
        maxBarThickness: 24,
      },
    ],
  };

  const departmentsByIdeaShare = Object.entries(deptImplStatsFiltered)
    .map(([dept, data]) => ({
      dept,
      share: totalIdeas > 0 ? (data.total / totalIdeas) * 100 : 0,
    }))
    .sort((a, b) => b.share - a.share)
    .slice(0, 8);

  const departmentIdeaShareData = {
    labels: departmentsByIdeaShare.map(({ dept }) =>
      dept.length > 22 ? dept.substring(0, 22) + '…' : dept
    ),
    datasets: [
      {
        label: 'Tỷ trọng đóng góp (%)',
        data: departmentsByIdeaShare.map(({ share }) => Number(share.toFixed(1))),
        backgroundColor: VICO_CHART_PALETTE.indigo,
        maxBarThickness: 24,
      },
    ],
  };

  // Monthly counts with 12-month sliding window (grouped by Vietnam Year-Month)
  const [monthChartOffset, setMonthChartOffset] = useState(0);

  const { allMonths, allMonthlyCounts } = React.useMemo(() => {
    if (ideas.length === 0) {
      return { allMonths: [] as string[], allMonthlyCounts: [] as number[] };
    }

    const countsMap: Record<string, number> = {};
    const ymList: string[] = [];
    ideas.forEach(i => {
      const ym = toVietnamYearMonth(i.submissionDate);
      if (!ym) return;
      ymList.push(ym);
      const [y, m] = ym.split('-');
      const key = `${m}/${y}`;
      countsMap[key] = (countsMap[key] || 0) + 1;
    });

    if (ymList.length === 0) {
      return { allMonths: [] as string[], allMonthlyCounts: [] as number[] };
    }

    ymList.sort();
    const [minY, minM] = ymList[0].split('-').map(Number);
    const todayYm = toVietnamYearMonth(new Date());
    const [endY, endM] = todayYm.split('-').map(Number);

    const months: string[] = [];
    let current = new Date(minY, minM - 1, 1);
    const end = new Date(endY, endM - 1, 1);
    if (current > end) current = new Date(endY, endM - 1, 1);

    while (current <= end) {
      const m = String(current.getMonth() + 1).padStart(2, '0');
      const y = current.getFullYear();
      months.push(`${m}/${y}`);
      current.setMonth(current.getMonth() + 1);
    }

    return { allMonths: months, allMonthlyCounts: months.map(m => countsMap[m] || 0) };
  }, [ideas]);

  const monthsToShow = 12;
  const maxOffset = Math.max(0, allMonths.length - monthsToShow);
  const effectiveOffset = Math.min(monthChartOffset, maxOffset);
  const startIndex = Math.max(0, allMonths.length - monthsToShow - effectiveOffset);
  const endIndex = Math.min(allMonths.length, startIndex + monthsToShow);

  const visibleMonthLabels = allMonths.slice(startIndex, endIndex);
  const visibleMonthlyCounts = allMonthlyCounts.slice(startIndex, endIndex);

  const monthlyCountBarData = {
    labels: visibleMonthLabels,
    datasets: [
      {
        label: 'Số ý tưởng theo tháng',
        data: visibleMonthlyCounts,
        backgroundColor: VICO_CHART_PALETTE.primary,
        maxBarThickness: 28,
      },
    ],
  };

  // Value-based statistics
  const departmentBenefitValue = filteredIdeas.reduce((acc, idea) => {
    const dept = idea.department || 'Khác';
    acc[dept] = (acc[dept] || 0) + (Number((idea as any).benefitValue) || 0);
    return acc;
  }, {} as Record<string, number>);

  const departmentRewardAmount = filteredIdeas.reduce((acc, idea) => {
    const dept = idea.department || 'Khác';
    acc[dept] = (acc[dept] || 0) + (Number((idea as any).rewardAmount) || 0);
    return acc;
  }, {} as Record<string, number>);

  const userRewardAmount = filteredIdeas.reduce(
    (acc, idea) => {
      const user = normalizeProposerName(idea.fullName);
      if (!acc[user]) {
        acc[user] = {
          name: user,
          department: idea.department || 'Khác',
          totalReward: 0,
          totalBenefit: 0,
        };
      }
      acc[user].totalReward += Number((idea as any).rewardAmount) || 0;
      acc[user].totalBenefit += Number((idea as any).benefitValue) || 0;
      return acc;
    },
    {} as Record<string, { name: string; department: string; totalReward: number; totalBenefit: number }>
  );

  const topDeptByBenefit = Object.entries(departmentBenefitValue)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 8);

  const topDeptByReward = Object.entries(departmentRewardAmount)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 8);

  const topUsersByReward = Object.values(userRewardAmount)
    .sort((a, b) => b.totalReward - a.totalReward)
    .slice(0, 10);

  const monthlyRewardData = filteredIdeas.reduce((acc, idea) => {
    const monthKey = toVietnamYearMonth(idea.submissionDate);
    if (!monthKey) return acc;
    acc[monthKey] = (acc[monthKey] || 0) + (Number((idea as any).rewardAmount) || 0);
    return acc;
  }, {} as Record<string, number>);

  const monthlyRewardLabels = Object.keys(monthlyRewardData).sort();
  const monthlyRewardAmounts = monthlyRewardLabels.map(label => monthlyRewardData[label]);

  const departmentBenefitChartData = {
    labels: topDeptByBenefit.map(([dept]) =>
      dept.length > 22 ? dept.substring(0, 22) + '…' : dept
    ),
    datasets: [
      {
        label: 'Giá trị làm lợi (Triệu đ)',
        data: topDeptByBenefit.map(([, value]) => Number((value / 1000000).toFixed(2))),
        backgroundColor: VICO_CHART_PALETTE.emerald,
        maxBarThickness: 24,
      },
    ],
  };

  const departmentRewardChartData = {
    labels: topDeptByReward.map(([dept]) =>
      dept.length > 22 ? dept.substring(0, 22) + '…' : dept
    ),
    datasets: [
      {
        label: 'Tiền thưởng (Triệu đ)',
        data: topDeptByReward.map(([, value]) => Number((value / 1000000).toFixed(2))),
        backgroundColor: VICO_CHART_PALETTE.amber,
        maxBarThickness: 24,
      },
    ],
  };

  const userRewardChartData = {
    labels: topUsersByReward.map(user =>
      user.name.length > 22 ? user.name.substring(0, 22) + '…' : user.name
    ),
    datasets: [
      {
        label: 'Tiền thưởng (Triệu đ)',
        data: topUsersByReward.map(user => Number((user.totalReward / 1000000).toFixed(2))),
        backgroundColor: VICO_CHART_PALETTE.primary,
        maxBarThickness: 22,
      },
    ],
  };

  const monthlyRewardChartData = {
    labels: monthlyRewardLabels.map(label => {
      const [year, month] = label.split('-');
      return `${month}/${year}`;
    }),
    datasets: [
      {
        label: 'Tổng tiền thưởng (Triệu đ)',
        data: monthlyRewardAmounts.map(amount => Number((amount / 1000000).toFixed(2))),
        backgroundColor: VICO_CHART_PALETTE.sky,
        maxBarThickness: 28,
      },
    ],
  };

  const moneyVerticalOptions = createVerticalBarOptions({ ySuffix: 'M' });
  const moneyHorizontalOptions = createHorizontalBarOptions({ xSuffix: 'M' });
  const countVerticalOptions = createVerticalBarOptions();
  const countHorizontalOptions = createHorizontalBarOptions();
  const percentHorizontalOptions = createHorizontalBarOptions({ xSuffix: '%' });

  const [deptOrderBy, setDeptOrderBy] = useState<DeptSortKey>('total');
  const [deptOrder, setDeptOrder] = useState<'asc' | 'desc'>('desc');

  const handleDeptSort = (key: DeptSortKey) => {
    if (deptOrderBy === key) {
      setDeptOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setDeptOrderBy(key);
      setDeptOrder('desc');
    }
  };

  const getDeptComparator = (key: DeptSortKey) => (a: [string, ImplStats], b: [string, ImplStats]) => {
    const [deptA, dataA] = a;
    const [deptB, dataB] = b;
    switch (key) {
      case 'department':
        return deptA.localeCompare(deptB);
      case 'total':
        return dataA.total - dataB.total;
      case 'approved':
        return dataA.approved - dataB.approved;
      case 'deploying':
        return dataA.deploying - dataB.deploying;
      case 'implemented':
        return dataA.implemented - dataB.implemented;
      case 'successful':
        return dataA.successful - dataB.successful;
      case 'rate': {
        const rateA = dataA.total > 0 ? dataA.successful / dataA.total : 0;
        const rateB = dataB.total > 0 ? dataB.successful / dataB.total : 0;
        return rateA - rateB;
      }
    }
  };

  const [userOrderBy, setUserOrderBy] = useState<UserSortKey>('total');
  const [userOrder, setUserOrder] = useState<'asc' | 'desc'>('desc');
  const [showAllUsers, setShowAllUsers] = useState(false);

  const handleUserSort = (key: UserSortKey) => {
    if (userOrderBy === key) {
      setUserOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setUserOrderBy(key);
      setUserOrder('desc');
    }
  };

  const getUserComparator = (key: UserSortKey) => (a: [string, ImplStats], b: [string, ImplStats]) => {
    const [nameA, dataA] = a;
    const [nameB, dataB] = b;
    switch (key) {
      case 'name':
        return nameA.localeCompare(nameB);
      case 'total':
        return dataA.total - dataB.total;
      case 'approved':
        return dataA.approved - dataB.approved;
      case 'deploying':
        return dataA.deploying - dataB.deploying;
      case 'implemented':
        return dataA.implemented - dataB.implemented;
      case 'successful':
        return dataA.successful - dataB.successful;
      case 'rate': {
        const rateA = computeCompletionOnApprovedRate(dataA.implementedFinal, dataA.approved);
        const rateB = computeCompletionOnApprovedRate(dataB.implementedFinal, dataB.approved);
        return rateA - rateB;
      }
    }
  };

  const renderRankBadge = (index: number) => (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 24,
        height: 24,
        borderRadius: '6px',
        fontSize: '0.75rem',
        fontWeight: 700,
        fontVariantNumeric: 'tabular-nums',
        bgcolor: index < 3 ? '#EFF6FF' : '#F1F5F9',
        color: index < 3 ? '#1D4ED8' : '#64748B',
        border: index < 3 ? '1px solid #BFDBFE' : '1px solid #E2E8F0',
      }}
    >
      {index + 1}
    </Box>
  );

  const tableHeadCellSx = {
    bgcolor: '#F8FAFC',
    color: '#475569',
    fontWeight: 600,
    fontSize: '0.75rem',
    borderBottom: '1px solid #E2E8F0',
    py: 1.25,
    whiteSpace: 'nowrap',
    fontFamily: CHART_FONT_FAMILY,
  };

  const numericCellSx = {
    fontVariantNumeric: 'tabular-nums',
    fontSize: '0.8125rem',
    color: '#334155',
    py: 1.15,
    borderBottom: '1px solid #F1F5F9',
  };

  const sortedDeptEntries = Object.entries(deptImplStatsFiltered).sort((a, b) => {
    const cmp = getDeptComparator(deptOrderBy)(a, b);
    return deptOrder === 'asc' ? cmp : -cmp;
  });

  const sortedUsersEntries = Object.entries(userImplStats).sort((a, b) => {
    const cmp = getUserComparator(userOrderBy)(a, b);
    return userOrder === 'asc' ? cmp : -cmp;
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* SECTION 1: Sản lượng & Bảng xếp hạng */}
      <Box>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#0F172A', mb: 0.25 }}>
          Phân tích chuyên sâu: Sản lượng &amp; Bảng xếp hạng triển khai
        </Typography>
        <Typography variant="caption" sx={{ color: '#64748B' }}>
          Nhấp vào cột biểu đồ hoặc từng dòng xếp hạng để mở danh sách chi tiết tương ứng
        </Typography>
      </Box>

      <Grid container spacing={2.5}>
        {/* Monthly Counts (Bar) */}
        <Grid item xs={12} md={6}>
          <Card elevation={0} sx={{ ...cardSurfaceSx, height: 370, display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                Số ý tưởng theo từng tháng (12 tháng)
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <IconButton
                  onClick={() => setMonthChartOffset(prev => Math.min(maxOffset, prev + 1))}
                  disabled={effectiveOffset >= maxOffset}
                  size="small"
                  aria-label="Các tháng trước"
                >
                  <NavigateBefore fontSize="small" />
                </IconButton>
                <IconButton
                  onClick={() => setMonthChartOffset(prev => Math.max(0, prev - 1))}
                  disabled={effectiveOffset <= 0}
                  size="small"
                  aria-label="Các tháng sau"
                >
                  <NavigateNext fontSize="small" />
                </IconButton>
              </Box>
            </Box>
            {visibleMonthLabels.length === 0 ? (
              <EmptyChartPlaceholder />
            ) : (
              <Box sx={{ flex: 1, minHeight: 0 }}>
                <Bar
                  ref={monthlyCountBarRef}
                  data={monthlyCountBarData}
                  options={countVerticalOptions}
                  onClick={event => {
                    const chart = monthlyCountBarRef.current;
                    if (!chart) return;
                    const elements = getElementAtEvent(chart, event);
                    if (!elements || elements.length === 0) return;
                    const index = (elements[0] as any).index as number;
                    const monthLabel = visibleMonthLabels[index];
                    if (monthLabel) {
                      const [month, year] = monthLabel.split('/');
                      const startDate = `${year}-${month}-01`;
                      const endDate = formatLocalDate(
                        new Date(parseInt(year, 10), parseInt(month, 10), 0)
                      );
                      navigateToAdmin(buildQuery({ dateFrom: startDate, dateTo: endDate }));
                    }
                  }}
                />
              </Box>
            )}
          </Card>
        </Grid>

        {/* Department Total Counts (Horizontal Bar) */}
        <Grid item xs={12} md={6}>
          <Card elevation={0} sx={{ ...cardSurfaceSx, height: 370, display: 'flex', flexDirection: 'column' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
              Sản lượng ý tưởng theo Phòng ban (Top 8)
            </Typography>
            {sortedDepartmentsByTotal.length === 0 ? (
              <EmptyChartPlaceholder />
            ) : (
              <Box sx={{ flex: 1, minHeight: 0 }}>
                <Bar
                  ref={departmentTotalCountRef}
                  data={departmentTotalCountData}
                  options={countHorizontalOptions}
                  onClick={event => {
                    const chart = departmentTotalCountRef.current;
                    if (!chart) return;
                    const elements = getElementAtEvent(chart, event);
                    if (!elements || elements.length === 0) return;
                    const index = (elements[0] as any).index as number;
                    const dept = sortedDepartmentsByTotal[index]?.[0];
                    if (dept) {
                      navigateToAdmin(buildQuery({ department: dept }));
                    }
                  }}
                />
              </Box>
            )}
          </Card>
        </Grid>

        {/* Department Performance Table */}
        <Grid item xs={12}>
          <Card elevation={0} sx={{ ...cardSurfaceSx, p: 0, overflow: 'hidden' }}>
            <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid #E2E8F0' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                Bảng Xếp hạng Phòng ban
              </Typography>
            </Box>
            {sortedDeptEntries.length === 0 ? (
              <Box sx={{ p: 2.5 }}>
                <EmptyChartPlaceholder message="Chưa có dữ liệu phòng ban trong bộ lọc hiện tại" />
              </Box>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ ...tableHeadCellSx, width: 68 }}>Hạng</TableCell>
                      <TableCell
                        sx={tableHeadCellSx}
                        sortDirection={deptOrderBy === 'department' ? deptOrder : false}
                      >
                        <TableSortLabel
                          active={deptOrderBy === 'department'}
                          direction={deptOrderBy === 'department' ? deptOrder : 'asc'}
                          onClick={() => handleDeptSort('department')}
                        >
                          Phòng ban / Phân xưởng
                        </TableSortLabel>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={tableHeadCellSx}
                        sortDirection={deptOrderBy === 'total' ? deptOrder : false}
                      >
                        <TableSortLabel
                          active={deptOrderBy === 'total'}
                          direction={deptOrderBy === 'total' ? deptOrder : 'asc'}
                          onClick={() => handleDeptSort('total')}
                        >
                          Tổng ý tưởng
                        </TableSortLabel>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={tableHeadCellSx}
                        sortDirection={deptOrderBy === 'approved' ? deptOrder : false}
                      >
                        <TableSortLabel
                          active={deptOrderBy === 'approved'}
                          direction={deptOrderBy === 'approved' ? deptOrder : 'asc'}
                          onClick={() => handleDeptSort('approved')}
                        >
                          Duyệt triển khai
                        </TableSortLabel>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={tableHeadCellSx}
                        sortDirection={deptOrderBy === 'deploying' ? deptOrder : false}
                      >
                        <TableSortLabel
                          active={deptOrderBy === 'deploying'}
                          direction={deptOrderBy === 'deploying' ? deptOrder : 'asc'}
                          onClick={() => handleDeptSort('deploying')}
                        >
                          Đang triển khai
                        </TableSortLabel>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={tableHeadCellSx}
                        sortDirection={deptOrderBy === 'implemented' ? deptOrder : false}
                      >
                        <TableSortLabel
                          active={deptOrderBy === 'implemented'}
                          direction={deptOrderBy === 'implemented' ? deptOrder : 'asc'}
                          onClick={() => handleDeptSort('implemented')}
                        >
                          Đã nghiệm thu
                        </TableSortLabel>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ ...tableHeadCellSx, minWidth: 160 }}
                        sortDirection={deptOrderBy === 'successful' ? deptOrder : false}
                      >
                        <TableSortLabel
                          active={deptOrderBy === 'successful'}
                          direction={deptOrderBy === 'successful' ? deptOrder : 'asc'}
                          onClick={() => handleDeptSort('successful')}
                        >
                          Thành công (A3)
                        </TableSortLabel>
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {sortedDeptEntries.map(([dept, data], index) => {
                      const successPct =
                        data.total > 0 ? Math.min(100, (data.successful / data.total) * 100) : 0;
                      return (
                        <TableRow
                          key={dept}
                          hover
                          sx={{ cursor: 'pointer', '&:hover': { bgcolor: '#F8FAFC' } }}
                          onClick={() => navigateToAdmin(buildQuery({ department: dept }))}
                        >
                          <TableCell sx={numericCellSx}>{renderRankBadge(index)}</TableCell>
                          <TableCell sx={{ ...numericCellSx, fontWeight: 600, color: '#0F172A' }}>
                            {dept}
                          </TableCell>
                          <TableCell align="right" sx={{ ...numericCellSx, fontWeight: 700, color: '#0F172A' }}>
                            {data.total}
                          </TableCell>
                          <TableCell align="right" sx={numericCellSx}>
                            {data.approved}
                          </TableCell>
                          <TableCell align="right" sx={numericCellSx}>
                            {data.deploying}
                          </TableCell>
                          <TableCell align="right" sx={numericCellSx}>
                            {data.implemented}
                          </TableCell>
                          <TableCell align="right" sx={numericCellSx}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1 }}>
                              <Typography
                                component="span"
                                sx={{ fontSize: '0.8125rem', fontWeight: 600, color: '#047857', minWidth: 24 }}
                              >
                                {data.successful}
                              </Typography>
                              <LinearProgress
                                variant="determinate"
                                value={successPct}
                                sx={{
                                  width: 64,
                                  height: 5,
                                  borderRadius: 99,
                                  bgcolor: '#E2E8F0',
                                  '& .MuiLinearProgress-bar': { bgcolor: '#059669', borderRadius: 99 },
                                }}
                              />
                            </Box>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        </Grid>

        {/* Individual Performance Table */}
        <Grid item xs={12}>
          <Card elevation={0} sx={{ ...cardSurfaceSx, p: 0, overflow: 'hidden' }}>
            <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid #E2E8F0' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                Xếp hạng Cá nhân theo triển khai
              </Typography>
            </Box>
            {sortedUsersEntries.length === 0 ? (
              <Box sx={{ p: 2.5 }}>
                <EmptyChartPlaceholder message="Chưa có dữ liệu cá nhân trong bộ lọc hiện tại" />
              </Box>
            ) : (
              <>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ ...tableHeadCellSx, width: 68 }}>Hạng</TableCell>
                        <TableCell sx={tableHeadCellSx} sortDirection={userOrderBy === 'name' ? userOrder : false}>
                          <TableSortLabel
                            active={userOrderBy === 'name'}
                            direction={userOrderBy === 'name' ? userOrder : 'asc'}
                            onClick={() => handleUserSort('name')}
                          >
                            Họ và tên
                          </TableSortLabel>
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={tableHeadCellSx}
                          sortDirection={userOrderBy === 'total' ? userOrder : false}
                        >
                          <TableSortLabel
                            active={userOrderBy === 'total'}
                            direction={userOrderBy === 'total' ? userOrder : 'asc'}
                            onClick={() => handleUserSort('total')}
                          >
                            Tổng ý tưởng
                          </TableSortLabel>
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={tableHeadCellSx}
                          sortDirection={userOrderBy === 'approved' ? userOrder : false}
                        >
                          <TableSortLabel
                            active={userOrderBy === 'approved'}
                            direction={userOrderBy === 'approved' ? userOrder : 'asc'}
                            onClick={() => handleUserSort('approved')}
                          >
                            Duyệt triển khai
                          </TableSortLabel>
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={tableHeadCellSx}
                          sortDirection={userOrderBy === 'deploying' ? userOrder : false}
                        >
                          <TableSortLabel
                            active={userOrderBy === 'deploying'}
                            direction={userOrderBy === 'deploying' ? userOrder : 'asc'}
                            onClick={() => handleUserSort('deploying')}
                          >
                            Đang triển khai
                          </TableSortLabel>
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={tableHeadCellSx}
                          sortDirection={userOrderBy === 'successful' ? userOrder : false}
                        >
                          <TableSortLabel
                            active={userOrderBy === 'successful'}
                            direction={userOrderBy === 'successful' ? userOrder : 'asc'}
                            onClick={() => handleUserSort('successful')}
                          >
                            Thành công
                          </TableSortLabel>
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ ...tableHeadCellSx, minWidth: 150 }}
                          sortDirection={userOrderBy === 'rate' ? userOrder : false}
                        >
                          <TableSortLabel
                            active={userOrderBy === 'rate'}
                            direction={userOrderBy === 'rate' ? userOrder : 'asc'}
                            onClick={() => handleUserSort('rate')}
                          >
                            Tỷ lệ hoàn tất
                          </TableSortLabel>
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sortedUsersEntries
                        .slice(0, showAllUsers ? undefined : 15)
                        .map(([name, data], index) => {
                          const rate = computeCompletionOnApprovedRate(
                            data.implementedFinal,
                            data.approved
                          );
                          return (
                            <TableRow
                              key={name}
                              hover
                              sx={{ cursor: 'pointer', '&:hover': { bgcolor: '#F8FAFC' } }}
                              onClick={() => navigateToAdmin(buildQuery({ fullName: name }))}
                            >
                              <TableCell sx={numericCellSx}>{renderRankBadge(index)}</TableCell>
                              <TableCell sx={{ ...numericCellSx, fontWeight: 600, color: '#0F172A' }}>
                                {name}
                              </TableCell>
                              <TableCell align="right" sx={{ ...numericCellSx, fontWeight: 700, color: '#0F172A' }}>
                                {data.total}
                              </TableCell>
                              <TableCell align="right" sx={numericCellSx}>
                                {data.approved}
                              </TableCell>
                              <TableCell align="right" sx={numericCellSx}>
                                {data.deploying}
                              </TableCell>
                              <TableCell align="right" sx={{ ...numericCellSx, color: '#047857', fontWeight: 600 }}>
                                {data.successful}
                              </TableCell>
                              <TableCell align="right" sx={numericCellSx}>
                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1 }}>
                                  <Typography
                                    component="span"
                                    sx={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', minWidth: 40 }}
                                  >
                                    {rate.toFixed(0)}%
                                  </Typography>
                                  <LinearProgress
                                    variant="determinate"
                                    value={rate}
                                    sx={{
                                      width: 56,
                                      height: 5,
                                      borderRadius: 99,
                                      bgcolor: '#E2E8F0',
                                      '& .MuiLinearProgress-bar': { bgcolor: '#1D4ED8', borderRadius: 99 },
                                    }}
                                  />
                                </Box>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                    </TableBody>
                  </Table>
                </TableContainer>
                {sortedUsersEntries.length > 15 && (
                  <Box sx={{ display: 'flex', justifyContent: 'center', py: 1.5, borderTop: '1px solid #F1F5F9' }}>
                    <Button size="small" variant="outlined" onClick={() => setShowAllUsers(prev => !prev)}>
                      {showAllUsers ? 'Thu gọn' : `Xem tất cả (${sortedUsersEntries.length} cá nhân)`}
                    </Button>
                  </Box>
                )}
              </>
            )}
          </Card>
        </Grid>
      </Grid>

      {/* SECTION 2: Giá trị làm lợi & Tiền thưởng (chỉ admin) */}
      {!isViewOnly && (
        <>
        <Box sx={{ pt: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#0F172A', mb: 0.25 }}>
            Phân tích Giá trị làm lợi &amp; Kinh phí khen thưởng
          </Typography>
          <Typography variant="caption" sx={{ color: '#64748B' }}>
            Đơn vị tính trên trục biểu đồ: Triệu VNĐ (M)
          </Typography>
        </Box>

        <Grid container spacing={2.5}>
          <Grid item xs={12} md={6}>
            <Card elevation={0} sx={{ ...cardSurfaceSx, height: 360, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
                Top Phòng ban có Giá trị Làm lợi Cao nhất
              </Typography>
              {topDeptByBenefit.length === 0 ? (
                <EmptyChartPlaceholder />
              ) : (
                <Box sx={{ flex: 1, minHeight: 0 }}>
                  <Bar
                    ref={departmentBenefitRef}
                    data={departmentBenefitChartData}
                    options={moneyHorizontalOptions}
                    onClick={event => {
                      const chart = departmentBenefitRef.current;
                      if (!chart) return;
                      const elements = getElementAtEvent(chart, event);
                      if (!elements || elements.length === 0) return;
                      const index = (elements[0] as any).index as number;
                      const dept = topDeptByBenefit[index]?.[0];
                      if (dept) navigateToAdmin(buildQuery({ department: dept }));
                    }}
                  />
                </Box>
              )}
            </Card>
          </Grid>

          <Grid item xs={12} md={6}>
            <Card elevation={0} sx={{ ...cardSurfaceSx, height: 360, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
                Top Phòng ban có Tiền thưởng Cao nhất
              </Typography>
              {topDeptByReward.length === 0 ? (
                <EmptyChartPlaceholder />
              ) : (
                <Box sx={{ flex: 1, minHeight: 0 }}>
                  <Bar
                    ref={departmentRewardRef}
                    data={departmentRewardChartData}
                    options={moneyHorizontalOptions}
                    onClick={event => {
                      const chart = departmentRewardRef.current;
                      if (!chart) return;
                      const elements = getElementAtEvent(chart, event);
                      if (!elements || elements.length === 0) return;
                      const index = (elements[0] as any).index as number;
                      const dept = topDeptByReward[index]?.[0];
                      if (dept) navigateToAdmin(buildQuery({ department: dept }));
                    }}
                  />
                </Box>
              )}
            </Card>
          </Grid>

          <Grid item xs={12} md={6}>
            <Card elevation={0} sx={{ ...cardSurfaceSx, height: 360, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
                Top Cá nhân có Tiền thưởng Cao nhất
              </Typography>
              {topUsersByReward.length === 0 ? (
                <EmptyChartPlaceholder />
              ) : (
                <Box sx={{ flex: 1, minHeight: 0 }}>
                  <Bar
                    ref={userRewardRef}
                    data={userRewardChartData}
                    options={moneyHorizontalOptions}
                    onClick={event => {
                      const chart = userRewardRef.current;
                      if (!chart) return;
                      const elements = getElementAtEvent(chart, event);
                      if (!elements || elements.length === 0) return;
                      const index = (elements[0] as any).index as number;
                      const user = topUsersByReward[index];
                      if (user) navigateToAdmin(buildQuery({ fullName: user.name }));
                    }}
                  />
                </Box>
              )}
            </Card>
          </Grid>

          <Grid item xs={12} md={6}>
            <Card elevation={0} sx={{ ...cardSurfaceSx, height: 360, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
                Kinh phí thưởng theo từng tháng
              </Typography>
              {monthlyRewardLabels.length === 0 ? (
                <EmptyChartPlaceholder />
              ) : (
                <Box sx={{ flex: 1, minHeight: 0 }}>
                  <Bar
                    ref={monthlyRewardRef}
                    data={monthlyRewardChartData}
                    options={moneyVerticalOptions}
                    onClick={event => {
                      const chart = monthlyRewardRef.current;
                      if (!chart) return;
                      const elements = getElementAtEvent(chart, event);
                      if (!elements || elements.length === 0) return;
                      const index = (elements[0] as any).index as number;
                      const monthLabel = monthlyRewardLabels[index];
                      if (monthLabel) {
                        const [year, month] = monthLabel.split('-');
                        const startDate = `${year}-${month}-01`;
                        const endDate = formatLocalDate(
                          new Date(parseInt(year, 10), parseInt(month, 10), 0)
                        );
                        navigateToAdmin(buildQuery({ dateFrom: startDate, dateTo: endDate }));
                      }
                    }}
                  />
                </Box>
              )}
            </Card>
          </Grid>
        </Grid>
        </>
      )}

      {/* SECTION 3: Chất lượng & Tỷ trọng đóng góp */}
      <Box sx={{ pt: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#0F172A', mb: 0.25 }}>
          Chất lượng đề xuất &amp; Tỷ trọng đóng góp
        </Typography>
        <Typography variant="caption" sx={{ color: '#64748B' }}>
          Đánh giá tỷ lệ chuyển đổi từ đề xuất sang triển khai thực tế của các đơn vị
        </Typography>
      </Box>

      <Grid container spacing={2.5}>
        <Grid item xs={12} md={4}>
          <Card elevation={0} sx={{ ...cardSurfaceSx, height: 350, display: 'flex', flexDirection: 'column' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
              Tỷ lệ duyệt triển khai (Top 8)
            </Typography>
            {departmentsForApprovalRate.length === 0 ? (
              <EmptyChartPlaceholder />
            ) : (
              <Box sx={{ flex: 1, minHeight: 0 }}>
                <Bar
                  ref={departmentApprovalRateRef}
                  data={departmentApprovalRateData}
                  options={percentHorizontalOptions}
                  onClick={event => {
                    const chart = departmentApprovalRateRef.current;
                    if (!chart) return;
                    const elements = getElementAtEvent(chart, event);
                    if (!elements || elements.length === 0) return;
                    const index = (elements[0] as any).index as number;
                    const dept = departmentsForApprovalRate[index]?.[0];
                    if (dept) navigateToAdmin(buildQuery({ department: dept }));
                  }}
                />
              </Box>
            )}
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card elevation={0} sx={{ ...cardSurfaceSx, height: 350, display: 'flex', flexDirection: 'column' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
              Tỷ lệ hoàn tất trên số duyệt (Top 8)
            </Typography>
            {departmentsForImplPerApproved.length === 0 ? (
              <EmptyChartPlaceholder />
            ) : (
              <Box sx={{ flex: 1, minHeight: 0 }}>
                <Bar
                  ref={departmentImplementedPerApprovedRef}
                  data={departmentImplementedPerApprovedRateData}
                  options={percentHorizontalOptions}
                  onClick={event => {
                    const chart = departmentImplementedPerApprovedRef.current;
                    if (!chart) return;
                    const elements = getElementAtEvent(chart, event);
                    if (!elements || elements.length === 0) return;
                    const index = (elements[0] as any).index as number;
                    const dept = departmentsForImplPerApproved[index]?.[0];
                    if (dept) navigateToAdmin(buildQuery({ department: dept }));
                  }}
                />
              </Box>
            )}
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card elevation={0} sx={{ ...cardSurfaceSx, height: 350, display: 'flex', flexDirection: 'column' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
              Tỷ trọng đóng góp toàn công ty (%)
            </Typography>
            {departmentsByIdeaShare.length === 0 ? (
              <EmptyChartPlaceholder />
            ) : (
              <Box sx={{ flex: 1, minHeight: 0 }}>
                <Bar
                  ref={departmentIdeaShareRef}
                  data={departmentIdeaShareData}
                  options={percentHorizontalOptions}
                  onClick={event => {
                    const chart = departmentIdeaShareRef.current;
                    if (!chart) return;
                    const elements = getElementAtEvent(chart, event);
                    if (!elements || elements.length === 0) return;
                    const index = (elements[0] as any).index as number;
                    const dept = departmentsByIdeaShare[index]?.dept;
                    if (dept) navigateToAdmin(buildQuery({ department: dept }));
                  }}
                />
              </Box>
            )}
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default AdvancedStatistics;
