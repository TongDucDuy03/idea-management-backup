import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Typography,
  Grid,
  Card,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  CircularProgress,
  ToggleButton,
  ToggleButtonGroup,
  TextField,
  useMediaQuery,
  useTheme,
  Tabs,
  Tab,
  LinearProgress,
} from '@mui/material';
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
import { Bar, Doughnut, Line, getElementAtEvent } from 'react-chartjs-2';
import {
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  CompareArrows as CompareArrowsIcon,
  BarChart as BarChartIcon,
  Assessment as AssessmentIcon,
  AnalyticsOutlined,
  ArrowOutward as ArrowOutwardIcon,
} from '@mui/icons-material';
import api from '../api/config';
import { Idea, IdeaStatus, IdeaStatusLabels, RewardStatus } from '../types';
import AdvancedStatistics from './AdvancedStatistics';
import ReportGenerator from './ReportGenerator';
import {
  VICO_CHART_PALETTE,
  VICO_STATUS_CHART_COLORS,
  createDoughnutOptions,
  createHorizontalBarOptions,
  createLineOptions,
} from '../theme/chartTheme';
import {
  computeSuccessRate,
  filterIdeasByVnCriteria,
  getVietnamTodayStr,
  isApprovedForImplementation,
  isImplementedFinalOutcome,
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

interface StatisticsDashboardProps {
  isViewOnly?: boolean;
}

const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const cardSurfaceSx = {
  borderRadius: '12px',
  border: '1px solid #E2E8F0',
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  bgcolor: '#FFFFFF',
};

const EmptySectionPlaceholder: React.FC<{ message?: string }> = ({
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

const CUMULATIVE_APPROVED_STATUS_QUERY = [
  IdeaStatus.TRIEN_KHAI,
  IdeaStatus.BAO_CAO_A3,
  IdeaStatus.KHEN_THUONG,
  IdeaStatus.DONE,
].join(',');

const StatisticsDashboard: React.FC<StatisticsDashboardProps> = ({ isViewOnly = false }) => {
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const [mobileTab, setMobileTab] = useState(0);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [timeRange, setTimeRange] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [comparisonType, setComparisonType] = useState<'month' | 'quarter' | 'year' | 'none'>('none');
  const [showComparison, setShowComparison] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [activeQuickPreset, setActiveQuickPreset] = useState<string>('');

  const todayVn = getVietnamTodayStr();
  const [currentYearInit, currentMonthInit] = todayVn.split('-').map(Number);
  const currentQuarterInit = Math.floor((currentMonthInit - 1) / 3) + 1;
  const [yearA, setYearA] = useState<number>(currentYearInit);
  const [yearB, setYearB] = useState<number>(
    currentMonthInit === 1 ? currentYearInit - 1 : currentYearInit
  );
  const [quarterA, setQuarterA] = useState<number>(currentQuarterInit);
  const [quarterB, setQuarterB] = useState<number>(
    currentQuarterInit === 1 ? 4 : currentQuarterInit - 1
  );
  const [monthA, setMonthA] = useState<number>(currentMonthInit);
  const [monthB, setMonthB] = useState<number>(
    currentMonthInit === 1 ? 12 : currentMonthInit - 1
  );

  const fetchIdeas = useCallback(async () => {
    try {
      const response = await api.get(isViewOnly ? '/ideas/public' : '/ideas');
      const raw = response.data;
      setIdeas(Array.isArray(raw) ? raw : raw.ideas || raw.data || []);
    } catch (err: any) {
      if (err.response?.status === 401) navigate('/login');
      else setError('Không thể tải dữ liệu ý tưởng');
    } finally {
      setLoading(false);
    }
  }, [isViewOnly, navigate]);

  useEffect(() => {
    fetchIdeas();
  }, [fetchIdeas]);

  const handleNavigateToAdmin = (query?: string) => {
    const target = isViewOnly ? '/admin-view' : '/admin';
    navigate(`${target}${query ? `?${query}` : ''}`);
  };

  const handleTimeRangeChange = (newRange: string) => {
    setTimeRange(newRange);
    setActiveQuickPreset('');
    if (newRange === 'all') {
      setDateFrom('');
      setDateTo('');
      return;
    }
    const to = getVietnamTodayStr();
    let from = to;
    if (newRange === 'week') from = shiftVietnamDateStr(-7);
    else if (newRange === 'month') from = shiftVietnamDateStr(-30);
    else if (newRange === 'quarter') from = shiftVietnamDateStr(-90);
    else if (newRange === 'year') from = shiftVietnamDateStr(-365);
    setDateFrom(from);
    setDateTo(to);
  };

  const handleQuickDateFilter = (type: 'today' | 'week' | 'month' | 'quarter' | 'year') => {
    const todayStr = getVietnamTodayStr();
    const [y, m, d] = todayStr.split('-').map(Number);
    const todayLocal = new Date(y, m - 1, d);
    setTimeRange('all');
    setActiveQuickPreset(type);

    switch (type) {
      case 'today':
        setDateFrom(todayStr);
        setDateTo(todayStr);
        break;
      case 'week': {
        const weekStart = new Date(todayLocal);
        const dayOfWeek = todayLocal.getDay();
        const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        weekStart.setDate(todayLocal.getDate() - daysToMonday);
        setDateFrom(formatLocalDate(weekStart));
        setDateTo(todayStr);
        break;
      }
      case 'month': {
        setDateFrom(`${y}-${String(m).padStart(2, '0')}-01`);
        setDateTo(todayStr);
        break;
      }
      case 'quarter': {
        const quarterStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
        setDateFrom(`${y}-${String(quarterStartMonth).padStart(2, '0')}-01`);
        setDateTo(todayStr);
        break;
      }
      case 'year': {
        setDateFrom(`${y}-01-01`);
        setDateTo(todayStr);
        break;
      }
    }
  };

  const handleClearDateFilter = () => {
    setDateFrom('');
    setDateTo('');
    setTimeRange('all');
    setActiveQuickPreset('');
  };

  const isDateRangeValid = () => {
    if (!dateFrom || !dateTo) return true;
    return dateFrom <= dateTo;
  };

  const filteredIdeas = filterIdeasByVnCriteria(ideas, {
    dateFrom,
    dateTo,
    timeRange,
    departmentFilter,
    dateField: 'submissionDate',
  });

  const applyDepartmentFilter = (list: Idea[]) =>
    departmentFilter !== 'all' ? list.filter(idea => idea.department === departmentFilter) : list;

  const filterByYear = (list: Idea[], y: number) =>
    applyDepartmentFilter(list).filter(i => toVietnamYearMonth(i.submissionDate).startsWith(`${y}-`));

  const filterByQuarter = (list: Idea[], y: number, q: number) =>
    applyDepartmentFilter(list).filter(i => {
      const ym = toVietnamYearMonth(i.submissionDate);
      if (!ym) return false;
      const [iy, im] = ym.split('-').map(Number);
      return iy === y && Math.floor((im - 1) / 3) + 1 === q;
    });

  const filterByMonth = (list: Idea[], y: number, m: number) => {
    const target = `${y}-${String(m).padStart(2, '0')}`;
    return applyDepartmentFilter(list).filter(i => toVietnamYearMonth(i.submissionDate) === target);
  };

  const getComparisonStats = () => {
    let current: Idea[] = [];
    let previous: Idea[] = [];
    let period = '';
    let currentLabel = '';
    let previousLabel = '';

    if (comparisonType === 'month') {
      current = filterByMonth(ideas, yearA, monthA);
      previous = filterByMonth(ideas, yearB, monthB);
      period = 'tháng';
      currentLabel = `Tháng ${monthA}/${yearA}`;
      previousLabel = `Tháng ${monthB}/${yearB}`;
    } else if (comparisonType === 'quarter') {
      current = filterByQuarter(ideas, yearA, quarterA);
      previous = filterByQuarter(ideas, yearB, quarterB);
      period = 'quý';
      currentLabel = `Q${quarterA}/${yearA}`;
      previousLabel = `Q${quarterB}/${yearB}`;
    } else if (comparisonType === 'year') {
      current = filterByYear(ideas, yearA);
      previous = filterByYear(ideas, yearB);
      period = 'năm';
      currentLabel = `Năm ${yearA}`;
      previousLabel = `Năm ${yearB}`;
    } else {
      return null;
    }

    const currentTotal = current.length;
    const previousTotal = previous.length;
    const totalChange = currentTotal - previousTotal;
    const totalChangePercent =
      previousTotal > 0 ? (totalChange / previousTotal) * 100 : currentTotal > 0 ? 100 : 0;

    const currentImplemented = current.filter(isImplementedFinalOutcome).length;
    const previousImplemented = previous.filter(isImplementedFinalOutcome).length;
    const implementedChange = currentImplemented - previousImplemented;
    const implementedChangePercent =
      previousImplemented > 0
        ? (implementedChange / previousImplemented) * 100
        : currentImplemented > 0
          ? 100
          : 0;

    const currentRate = computeSuccessRate(current);
    const prevRate = computeSuccessRate(previous);

    const currentBenefit = current.reduce(
      (sum, idea) => sum + (Number((idea as any).benefitValue) || 0),
      0
    );
    const prevBenefit = previous.reduce(
      (sum, idea) => sum + (Number((idea as any).benefitValue) || 0),
      0
    );

    const currentReward = current.reduce(
      (sum, idea) => sum + (Number((idea as any).rewardAmount) || 0),
      0
    );
    const prevReward = previous.reduce(
      (sum, idea) => sum + (Number((idea as any).rewardAmount) || 0),
      0
    );

    return {
      period,
      currentLabel,
      previousLabel,
      total: {
        current: currentTotal,
        previous: previousTotal,
        change: totalChange,
        changePercent: totalChangePercent,
      },
      implemented: {
        current: currentImplemented,
        previous: previousImplemented,
        change: implementedChange,
        changePercent: implementedChangePercent,
      },
      implSuccessRate: {
        current: currentRate,
        previous: prevRate,
        change: currentRate - prevRate,
      },
      benefitValue: {
        current: currentBenefit,
        previous: prevBenefit,
        change: currentBenefit - prevBenefit,
      },
      rewardAmount: {
        current: currentReward,
        previous: prevReward,
        change: currentReward - prevReward,
      },
    };
  };

  const handleComparisonTypeChange = (
    _: React.MouseEvent<HTMLElement>,
    newType: 'month' | 'quarter' | 'year' | 'none' | null
  ) => {
    if (newType !== null) {
      setComparisonType(newType);
      setShowComparison(newType !== 'none');
      if (newType === 'year' && yearB === yearA) {
        setYearB(yearA - 1);
      } else if (newType === 'month' && monthA > 1 && yearB === yearA - 1) {
        setYearB(yearA);
      }
    }
  };

  /**
   * Build URL query cho drill-down: áp dụng bộ lọc chung trước, sau đó ghi đè bằng `additionalParams`
   * (để click vào 1 tháng cụ thể trên biểu đồ Xu hướng KHÔNG bị ghi đè ngược bởi bộ lọc `Năm nay`).
   */
  const buildDateFilterQuery = (additionalParams?: Record<string, string>) => {
    const params = new URLSearchParams();

    if (departmentFilter && departmentFilter !== 'all') {
      params.set('department', departmentFilter);
    }
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);

    if (!dateFrom && !dateTo && timeRange !== 'all') {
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

  // Core KPI metrics (Unified Single Source of Truth)
  const totalIdeas = filteredIdeas.length;
  const approvedForImplementation = filteredIdeas.filter(isApprovedForImplementation).length;
  const deployingIdeas = filteredIdeas.filter(
    idea => (idea as any).implementationStatus === 'Đang triển khai'
  ).length;
  const a3Ideas = filteredIdeas.filter(
    idea => (idea as any).implementationStatus === 'Lập báo cáo A3'
  ).length;
  const totalBenefitValue = filteredIdeas.reduce(
    (sum, idea) => sum + (Number((idea as any).benefitValue) || 0),
    0
  );
  const waitingDeployIdeas = filteredIdeas.filter(
    idea => (idea as any).implementationStatus === 'Phản hồi phê duyệt'
  ).length;
  const waitingApprovalIdeas = filteredIdeas.filter(idea => {
    const status: any = idea.status;
    return status === 'pending' || status === IdeaStatus.DE_NGHI_MOI;
  }).length;
  const implementationSuccessRate = computeSuccessRate(filteredIdeas).toFixed(1);

  const waitingReward50k = filteredIdeas.filter(idea =>
    ((idea as any).rewardStatuses || []).includes(RewardStatus.CHO_KHEN_THUONG_50K)
  ).length;
  const rewarded50k = filteredIdeas.filter(idea =>
    ((idea as any).rewardStatuses || []).includes(RewardStatus.DA_KHEN_THUONG_50K)
  ).length;
  const waitingRewardKaizen = filteredIdeas.filter(idea =>
    ((idea as any).rewardStatuses || []).includes(RewardStatus.CHO_KHEN_THUONG_20)
  ).length;
  const rewardedKaizen = filteredIdeas.filter(idea =>
    ((idea as any).rewardStatuses || []).includes(RewardStatus.DA_KHEN_THUONG_20)
  ).length;

  // Department & User Leaderboards
  const departmentStats = filteredIdeas.reduce((acc, idea) => {
    acc[idea.department] = (acc[idea.department] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const topDepartments = Object.entries(departmentStats)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10);

  const userStats = filteredIdeas.reduce(
    (acc, idea) => {
      const userName = normalizeProposerName(idea.fullName);
      if (!acc[userName]) {
        acc[userName] = {
          name: userName,
          total: 0,
          department: idea.department,
        };
      }
      acc[userName].total++;
      return acc;
    },
    {} as Record<string, { name: string; total: number; department: string }>
  );

  const topUsers = Object.values(userStats)
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  // Monthly Trend (full history, filtered by department if selected, Vietnam Year-Month)
  const monthlySource = applyDepartmentFilter(ideas);
  const monthlyData = monthlySource.reduce((acc, idea) => {
    const monthKey = toVietnamYearMonth(idea.submissionDate);
    if (!monthKey) return acc;
    acc[monthKey] = (acc[monthKey] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const monthlyLabels = Object.keys(monthlyData).sort();
  const monthlyTotals = monthlyLabels.map(label => monthlyData[label]);

  const countByStatus = (status: IdeaStatus) =>
    filteredIdeas.filter(idea => {
      const ideaStatus: any = idea.status;
      if (!Object.values(IdeaStatus).includes(ideaStatus as IdeaStatus)) {
        if (ideaStatus === 'pending' && status === IdeaStatus.DE_NGHI_MOI) return true;
        if (ideaStatus === 'rejected' && status === IdeaStatus.REJECTED) return true;
        if (ideaStatus === 'noted' && status === IdeaStatus.LUU_Y_TUONG) return true;
        if (ideaStatus === 'approved' && status === IdeaStatus.TRIEN_KHAI) return true;
        return false;
      }
      return ideaStatus === status;
    }).length;

  const allStatuses = [
    IdeaStatus.DE_NGHI_MOI,
    IdeaStatus.XEM_XET,
    IdeaStatus.CHO_PHE_DUYET,
    IdeaStatus.TRIEN_KHAI,
    IdeaStatus.BAO_CAO_A3,
    IdeaStatus.KHEN_THUONG,
    IdeaStatus.DONE,
    IdeaStatus.LUU_Y_TUONG,
    IdeaStatus.KHONG_PHU_HOP,
    IdeaStatus.REJECTED,
  ];

  const statusChartData = {
    labels: allStatuses.map(status => IdeaStatusLabels[status]),
    datasets: [
      {
        data: allStatuses.map(status => countByStatus(status)),
        backgroundColor: allStatuses.map(status => VICO_STATUS_CHART_COLORS[status]),
        borderColor: '#FFFFFF',
        borderWidth: 2,
      },
    ],
  };

  const departmentChartData = {
    labels: topDepartments.map(([dept]) =>
      dept.length > 24 ? dept.substring(0, 24) + '…' : dept
    ),
    datasets: [
      {
        label: 'Số lượng ý tưởng',
        data: topDepartments.map(([, count]) => count),
        backgroundColor: VICO_CHART_PALETTE.primary,
        maxBarThickness: 24,
      },
    ],
  };

  const trendChartData = {
    labels: monthlyLabels.map(label => {
      const [year, month] = label.split('-');
      return `${month}/${year}`;
    }),
    datasets: [
      {
        label: 'Số ý tưởng ghi nhận',
        data: monthlyTotals,
        borderColor: VICO_CHART_PALETTE.primary,
        backgroundColor: VICO_CHART_PALETTE.primarySoft,
        fill: true,
        tension: 0.35,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointHitRadius: 20,
      },
    ],
  };

  const doughnutOptions = createDoughnutOptions();
  const deptBarOptions = createHorizontalBarOptions();
  const lineOptions = createLineOptions();

  const departmentBarRef = useRef<any>(null);
  const statusDoughnutRef = useRef<any>(null);
  const trendLineRef = useRef<any>(null);

  const availableYears = Array.from(
    new Set([
      currentYearInit,
      currentYearInit - 1,
      ...ideas
        .map(i => Number(toVietnamYearMonth(i.submissionDate).slice(0, 4)))
        .filter(y => Number.isFinite(y) && y > 2000),
    ])
  ).sort((a, b) => a - b);

  const maxDeptCount = topDepartments[0]?.[1] || 1;
  const maxUserCount = topUsers[0]?.total || 1;
  const dateRangeInvalid = !isDateRangeValid();

  if (loading) {
    return (
      <Box sx={{ py: 8, display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
        <CircularProgress size={36} />
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pb: 4 }}>
      {/* Quiet Enterprise Header */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          gap: 1.5,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 1.5,
            flexWrap: 'wrap',
            pl: { xs: '52px', md: 0 },
            minHeight: { xs: 40, md: 'auto' },
          }}
        >
          <Typography
            variant="h5"
            component="h1"
            sx={{
              fontWeight: 700,
              color: '#0F172A',
              letterSpacing: '-0.02em',
              fontSize: { xs: '1.25rem', sm: '1.5rem' },
            }}
          >
            Dashboard Thống kê
          </Typography>
          <Chip
            size="small"
            label={`${filteredIdeas.length}/${ideas.length} hồ sơ`}
            sx={{
              height: 22,
              fontSize: '0.75rem',
              fontWeight: 600,
              bgcolor: '#E2E8F0',
              color: '#334155',
              fontVariantNumeric: 'tabular-nums',
            }}
          />
        </Box>

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button
            size="small"
            variant={showAdvanced ? 'contained' : 'outlined'}
            color={showAdvanced ? 'primary' : 'inherit'}
            startIcon={<AnalyticsOutlined fontSize="small" />}
            onClick={() => setShowAdvanced(!showAdvanced)}
            sx={{
              minHeight: { xs: 40, md: 36 },
              px: 1.75,
              ...(showAdvanced
                ? {}
                : { bgcolor: '#FFFFFF', color: '#334155', borderColor: '#CBD5E1' }),
            }}
          >
            {showAdvanced ? 'Ẩn Thống kê Nâng cao' : 'Hiện Thống kê Nâng cao'}
          </Button>
          {!isViewOnly && (
            <ReportGenerator
              ideas={ideas}
              timeRange={timeRange}
              departmentFilter={departmentFilter}
              dateFrom={dateFrom}
              dateTo={dateTo}
            />
          )}
        </Box>
      </Box>

      {/* Mobile View Switcher (Overview vs Charts) */}
      {isMobile && (
        <Card elevation={0} sx={{ ...cardSurfaceSx, px: 1 }}>
          <Tabs
            value={mobileTab}
            onChange={(_, newValue) => setMobileTab(newValue)}
            variant="fullWidth"
            textColor="primary"
            indicatorColor="primary"
            sx={{ minHeight: 44, '& .MuiTab-root': { minHeight: 44, fontSize: '0.8125rem', fontWeight: 600 } }}
          >
            <Tab label="Tổng quan" icon={<BarChartIcon fontSize="small" />} iconPosition="start" />
            <Tab label="Biểu đồ" icon={<AssessmentIcon fontSize="small" />} iconPosition="start" />
          </Tabs>
        </Card>
      )}

      {/* Unified Filter & Comparison Control Card */}
      <Card elevation={0} sx={{ ...cardSurfaceSx, p: 2 }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'flex-start' }}>
          <FormControl size="small" sx={{ minWidth: 155 }}>
            <InputLabel id="stats-time-range-label">Khoảng thời gian</InputLabel>
            <Select
              labelId="stats-time-range-label"
              value={timeRange}
              onChange={e => handleTimeRangeChange(e.target.value)}
              label="Khoảng thời gian"
            >
              <MenuItem value="all">Tất cả thời gian</MenuItem>
              <MenuItem value="week">7 ngày qua</MenuItem>
              <MenuItem value="month">30 ngày qua</MenuItem>
              <MenuItem value="quarter">3 tháng qua</MenuItem>
              <MenuItem value="year">1 năm qua</MenuItem>
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 200 }}>
            <InputLabel id="stats-department-label">Phòng ban</InputLabel>
            <Select
              labelId="stats-department-label"
              value={departmentFilter}
              onChange={e => setDepartmentFilter(e.target.value)}
              label="Phòng ban"
            >
              <MenuItem value="all">Tất cả phòng ban</MenuItem>
              {Array.from(new Set(ideas.map(i => i.department)))
                .filter(Boolean)
                .map(dept => (
                  <MenuItem key={dept} value={dept}>
                    {dept}
                  </MenuItem>
                ))}
            </Select>
          </FormControl>

          <TextField
            label="Từ ngày"
            type="date"
            size="small"
            value={dateFrom}
            onChange={e => {
              setDateFrom(e.target.value);
              setTimeRange('all');
              setActiveQuickPreset('');
            }}
            InputLabelProps={{ shrink: true }}
            error={dateRangeInvalid}
            sx={{ width: 152 }}
          />

          <TextField
            label="Đến ngày"
            type="date"
            size="small"
            value={dateTo}
            onChange={e => {
              setDateTo(e.target.value);
              setTimeRange('all');
              setActiveQuickPreset('');
            }}
            InputLabelProps={{ shrink: true }}
            error={dateRangeInvalid}
            helperText={dateRangeInvalid ? 'Từ ngày phải ≤ Đến ngày' : undefined}
            sx={{ width: 158 }}
          />

          {/* Quick Date Pills */}
          <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'center', pt: 0.25 }}>
            {(
              [
                ['today', 'Hôm nay'],
                ['week', 'Tuần này'],
                ['month', 'Tháng này'],
                ['quarter', 'Quý này'],
                ['year', 'Năm nay'],
              ] as const
            ).map(([key, label]) => {
              const selected = activeQuickPreset === key;
              return (
                <Button
                  key={key}
                  size="small"
                  variant={selected ? 'contained' : 'outlined'}
                  onClick={() => handleQuickDateFilter(key)}
                  sx={{
                    fontSize: '0.75rem',
                    minHeight: { xs: 36, md: 30 },
                    py: { xs: 0.65, md: 0.4 },
                    px: 1.25,
                    minWidth: 0,
                    ...(selected
                      ? {}
                      : { color: '#475569', borderColor: '#CBD5E1', bgcolor: '#F8FAFC' }),
                  }}
                >
                  {label}
                </Button>
              );
            })}
            {(dateFrom || dateTo || timeRange !== 'all' || departmentFilter !== 'all') && (
              <Button
                size="small"
                variant="text"
                color="inherit"
                onClick={() => {
                  handleClearDateFilter();
                  setDepartmentFilter('all');
                }}
                sx={{ fontSize: '0.75rem', minHeight: { xs: 36, md: 30 }, px: 1, color: '#64748B' }}
              >
                Xóa
              </Button>
            )}
          </Box>
        </Box>

        {dateRangeInvalid && (
          <Alert severity="warning" sx={{ mt: 1.5, py: 0.25, borderRadius: '8px', fontSize: '0.8125rem' }}>
            Khoảng ngày không hợp lệ: <strong>Từ ngày</strong> phải nhỏ hơn hoặc bằng <strong>Đến ngày</strong>.
          </Alert>
        )}

        {/* Row 2: Period Comparison Bar */}
        <Box
          sx={{
            mt: 1.5,
            pt: 1.5,
            borderTop: '1px solid #F1F5F9',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748B' }}>
              Chế độ đối chiếu kỳ:
            </Typography>
            <ToggleButtonGroup
              value={comparisonType}
              exclusive
              onChange={handleComparisonTypeChange}
              size="small"
              sx={{
                bgcolor: '#F1F5F9',
                p: '3px',
                borderRadius: '8px',
                '& .MuiToggleButton-root': {
                  border: 'none',
                  borderRadius: '6px !important',
                  px: 1.5,
                  py: 0.4,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: '#475569',
                  textTransform: 'none',
                  '&.Mui-selected': {
                    bgcolor: '#FFFFFF',
                    color: '#1D4ED8',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
                    '&:hover': { bgcolor: '#FFFFFF' },
                  },
                },
              }}
            >
              <ToggleButton value="none">Không so sánh</ToggleButton>
              <ToggleButton value="month">So sánh tháng</ToggleButton>
              <ToggleButton value="quarter">So sánh quý</ToggleButton>
              <ToggleButton value="year">So sánh năm</ToggleButton>
            </ToggleButtonGroup>
          </Box>

          {showComparison && (
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              {comparisonType === 'year' && (
                <>
                  <FormControl size="small" sx={{ minWidth: 105 }}>
                    <InputLabel>Năm A</InputLabel>
                    <Select label="Năm A" value={yearA} onChange={e => setYearA(Number(e.target.value))}>
                      {availableYears.map(y => (
                        <MenuItem key={y} value={y}>{y}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <Typography variant="caption" sx={{ color: '#94A3B8', fontWeight: 600 }}>vs</Typography>
                  <FormControl size="small" sx={{ minWidth: 105 }}>
                    <InputLabel>Năm B</InputLabel>
                    <Select label="Năm B" value={yearB} onChange={e => setYearB(Number(e.target.value))}>
                      {availableYears.map(y => (
                        <MenuItem key={y} value={y}>{y}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </>
              )}

              {comparisonType === 'quarter' && (
                <>
                  <FormControl size="small" sx={{ minWidth: 88 }}>
                    <InputLabel>Quý A</InputLabel>
                    <Select label="Quý A" value={quarterA} onChange={e => setQuarterA(Number(e.target.value))}>
                      {[1, 2, 3, 4].map(q => (
                        <MenuItem key={q} value={q}>{`Q${q}`}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl size="small" sx={{ minWidth: 98 }}>
                    <InputLabel>Năm A</InputLabel>
                    <Select label="Năm A" value={yearA} onChange={e => setYearA(Number(e.target.value))}>
                      {availableYears.map(y => (
                        <MenuItem key={y} value={y}>{y}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <Typography variant="caption" sx={{ color: '#94A3B8', fontWeight: 600 }}>vs</Typography>
                  <FormControl size="small" sx={{ minWidth: 88 }}>
                    <InputLabel>Quý B</InputLabel>
                    <Select label="Quý B" value={quarterB} onChange={e => setQuarterB(Number(e.target.value))}>
                      {[1, 2, 3, 4].map(q => (
                        <MenuItem key={q} value={q}>{`Q${q}`}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl size="small" sx={{ minWidth: 98 }}>
                    <InputLabel>Năm B</InputLabel>
                    <Select label="Năm B" value={yearB} onChange={e => setYearB(Number(e.target.value))}>
                      {availableYears.map(y => (
                        <MenuItem key={y} value={y}>{y}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </>
              )}

              {comparisonType === 'month' && (
                <>
                  <FormControl size="small" sx={{ minWidth: 92 }}>
                    <InputLabel>Tháng A</InputLabel>
                    <Select label="Tháng A" value={monthA} onChange={e => setMonthA(Number(e.target.value))}>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                        <MenuItem key={m} value={m}>{`Thg ${m}`}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl size="small" sx={{ minWidth: 98 }}>
                    <InputLabel>Năm A</InputLabel>
                    <Select label="Năm A" value={yearA} onChange={e => setYearA(Number(e.target.value))}>
                      {availableYears.map(y => (
                        <MenuItem key={y} value={y}>{y}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <Typography variant="caption" sx={{ color: '#94A3B8', fontWeight: 600 }}>vs</Typography>
                  <FormControl size="small" sx={{ minWidth: 92 }}>
                    <InputLabel>Tháng B</InputLabel>
                    <Select label="Tháng B" value={monthB} onChange={e => setMonthB(Number(e.target.value))}>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                        <MenuItem key={m} value={m}>{`Thg ${m}`}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl size="small" sx={{ minWidth: 98 }}>
                    <InputLabel>Năm B</InputLabel>
                    <Select label="Năm B" value={yearB} onChange={e => setYearB(Number(e.target.value))}>
                      {availableYears.map(y => (
                        <MenuItem key={y} value={y}>{y}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </>
              )}
            </Box>
          )}
        </Box>
      </Card>

      {error && (
        <Alert severity="error" sx={{ borderRadius: '8px' }}>
          {error}
        </Alert>
      )}

      {/* Clean VICO Precision Comparison Panel */}
      {showComparison &&
        (() => {
          const stats = getComparisonStats();
          if (!stats) return null;

          const items = [
            {
              label: 'Số lượng ý tưởng kỳ này',
              current: `${stats.total.current}`,
              prev: `${stats.total.previous}`,
              deltaText: `${stats.total.change >= 0 ? '+' : ''}${stats.total.change} (${stats.total.changePercent.toFixed(0)}%)`,
              positive: stats.total.change >= 0,
            },
            {
              label: 'Ý tưởng đã nghiệm thu',
              current: `${stats.implemented.current}`,
              prev: `${stats.implemented.previous}`,
              deltaText: `${stats.implemented.change >= 0 ? '+' : ''}${stats.implemented.change} (${stats.implemented.changePercent.toFixed(0)}%)`,
              positive: stats.implemented.change >= 0,
            },
            {
              label: 'Tỷ lệ thành công',
              current: `${stats.implSuccessRate.current.toFixed(1)}%`,
              prev: `${stats.implSuccessRate.previous.toFixed(1)}%`,
              deltaText: `${stats.implSuccessRate.change >= 0 ? '+' : ''}${stats.implSuccessRate.change.toFixed(1)}%`,
              positive: stats.implSuccessRate.change >= 0,
            },
            ...(isViewOnly ? [] : [
              {
                label: 'Giá trị làm lợi',
                current: `${(stats.benefitValue.current / 1000000).toFixed(1)}M đ`,
                prev: `${(stats.benefitValue.previous / 1000000).toFixed(1)}M đ`,
                deltaText: `${stats.benefitValue.change >= 0 ? '+' : ''}${(stats.benefitValue.change / 1000000).toFixed(1)}M`,
                positive: stats.benefitValue.change >= 0,
              },
              {
                label: 'Kinh phí khen thưởng',
                current: `${(stats.rewardAmount.current / 1000000).toFixed(1)}M đ`,
                prev: `${(stats.rewardAmount.previous / 1000000).toFixed(1)}M đ`,
                deltaText: `${stats.rewardAmount.change >= 0 ? '+' : ''}${(stats.rewardAmount.change / 1000000).toFixed(1)}M`,
                positive: stats.rewardAmount.change >= 0,
              },
            ]),
          ];

          return (
            <Card
              elevation={0}
              sx={{
                ...cardSurfaceSx,
                p: 2.5,
                borderLeft: '4px solid #1D4ED8',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <CompareArrowsIcon sx={{ color: '#1D4ED8', fontSize: 20 }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#0F172A' }}>
                  Đối chiếu {stats.period}: {stats.currentLabel} so với {stats.previousLabel}
                </Typography>
              </Box>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2, 1fr)',
                    lg: isViewOnly ? 'repeat(3, 1fr)' : 'repeat(5, 1fr)',
                  },
                  gap: 1.5,
                }}
              >
                {items.map(item => (
                  <Box
                    key={item.label}
                    sx={{
                      p: 1.75,
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      bgcolor: '#F8FAFC',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 500 }}>
                      {item.label}
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', mt: 0.75, mb: 0.5, gap: 1 }}>
                      <Typography
                        sx={{
                          fontSize: '1.25rem',
                          fontWeight: 700,
                          color: '#0F172A',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {item.current}
                      </Typography>
                      <Box
                        component="span"
                        sx={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 0.25,
                          px: 0.75,
                          py: 0.15,
                          borderRadius: '999px',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          fontVariantNumeric: 'tabular-nums',
                          bgcolor: item.positive ? '#ECFDF5' : '#FEF2F2',
                          color: item.positive ? '#047857' : '#B91C1C',
                        }}
                      >
                        {item.positive ? (
                          <TrendingUpIcon sx={{ fontSize: 13 }} />
                        ) : (
                          <TrendingDownIcon sx={{ fontSize: 13 }} />
                        )}
                        {item.deltaText}
                      </Box>
                    </Box>
                    <Typography variant="caption" sx={{ color: '#64748B', fontVariantNumeric: 'tabular-nums' }}>
                      Kỳ trước: {item.prev}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Card>
          );
        })()}

      {/* OVERVIEW SECTION (Visible on Desktop or Mobile Tab 0) */}
      {(!isMobile || mobileTab === 0) && (
        <>
          {/* Row 1: 4 Equal-Height Executive Hero KPI Cards */}
          <Grid container spacing={2} alignItems="stretch">
            <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
              <Card
                elevation={0}
                onClick={() => handleNavigateToAdmin(buildDateFilterQuery())}
                sx={{
                  ...cardSurfaceSx,
                  p: 2.25,
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  '&:hover': { borderColor: '#93C5FD', bgcolor: '#F8FAFC' },
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, mb: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500, color: '#475569' }}>
                    Tổng số ý tưởng
                  </Typography>
                  <ArrowOutwardIcon sx={{ fontSize: 16, color: '#94A3B8', flexShrink: 0 }} />
                </Box>
                <Box>
                  <Typography
                    sx={{
                      fontSize: '1.75rem',
                      fontWeight: 700,
                      color: '#0F172A',
                      lineHeight: 1.2,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {totalIdeas}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748B', mt: 0.5, display: 'block' }}>
                    Toàn bộ đề xuất trong bộ lọc
                  </Typography>
                </Box>
              </Card>
            </Grid>

            {!isViewOnly && (
              <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
                <Card
                  elevation={0}
                  onClick={() => handleNavigateToAdmin(buildDateFilterQuery())}
                  sx={{
                    ...cardSurfaceSx,
                    p: 2.25,
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    '&:hover': { borderColor: '#6EE7B7', bgcolor: '#F8FAFC' },
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, mb: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500, color: '#475569' }}>
                      Tổng giá trị làm lợi ước tính
                    </Typography>
                    <ArrowOutwardIcon sx={{ fontSize: 16, color: '#94A3B8', flexShrink: 0 }} />
                  </Box>
                  <Box>
                    <Typography
                      sx={{
                        fontSize: 'clamp(1.25rem, 2vw, 1.625rem)',
                        fontWeight: 700,
                        color: '#047857',
                        lineHeight: 1.25,
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {totalBenefitValue.toLocaleString('vi-VN')}&nbsp;đ
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#64748B', mt: 0.5, display: 'block' }}>
                      Hiệu quả tiết kiệm &amp; cải tiến tích lũy
                    </Typography>
                  </Box>
                </Card>
              </Grid>
            )}

            <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
              <Card
                elevation={0}
                onClick={() =>
                  handleNavigateToAdmin(
                    buildDateFilterQuery({ status: CUMULATIVE_APPROVED_STATUS_QUERY })
                  )
                }
                sx={{
                  ...cardSurfaceSx,
                  p: 2.25,
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  '&:hover': { borderColor: '#93C5FD', bgcolor: '#F8FAFC' },
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, mb: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500, color: '#475569' }}>
                    Ý tưởng được duyệt triển khai
                  </Typography>
                  <ArrowOutwardIcon sx={{ fontSize: 16, color: '#94A3B8', flexShrink: 0 }} />
                </Box>
                <Box>
                  <Typography
                    sx={{
                      fontSize: '1.75rem',
                      fontWeight: 700,
                      color: '#1D4ED8',
                      lineHeight: 1.2,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {approvedForImplementation}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748B', mt: 0.5, display: 'block' }}>
                    Lũy kế: Triển khai · A3 · Thưởng · Hoàn thành
                  </Typography>
                </Box>
              </Card>
            </Grid>

            <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
              <Card
                elevation={0}
                onClick={() => handleNavigateToAdmin(buildDateFilterQuery())}
                sx={{
                  ...cardSurfaceSx,
                  p: 2.25,
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  '&:hover': { borderColor: '#93C5FD', bgcolor: '#F8FAFC' },
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, mb: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500, color: '#475569' }}>
                    Tỷ lệ triển khai thành công
                  </Typography>
                  <ArrowOutwardIcon sx={{ fontSize: 16, color: '#94A3B8', flexShrink: 0 }} />
                </Box>
                <Box>
                  <Typography
                    sx={{
                      fontSize: '1.75rem',
                      fontWeight: 700,
                      color: '#0F172A',
                      lineHeight: 1.2,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {implementationSuccessRate}%
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={Math.min(100, Number(implementationSuccessRate) || 0)}
                    sx={{
                      mt: 1,
                      height: 5,
                      borderRadius: 99,
                      bgcolor: '#E2E8F0',
                      '& .MuiLinearProgress-bar': { bgcolor: '#059669', borderRadius: 99 },
                    }}
                  />
                </Box>
              </Card>
            </Grid>
          </Grid>

          {/* Row 2: Operational Pipeline & Reward Telemetry Strips */}
          <Grid container spacing={2}>
            <Grid item xs={12} lg={6}>
              <Card elevation={0} sx={{ ...cardSurfaceSx, p: 2 }}>
                <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748B', display: 'block', mb: 1.25 }}>
                  Tiến độ xử lý &amp; Báo cáo A3
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' }, gap: 1 }}>
                  {[
                    {
                      label: 'Ý tưởng chờ phê duyệt',
                      val: waitingApprovalIdeas,
                      color: '#B45309',
                      query: { status: IdeaStatus.DE_NGHI_MOI } as Record<string, string>,
                    },
                    {
                      label: 'Ý tưởng chờ triển khai',
                      val: waitingDeployIdeas,
                      color: '#0369A1',
                      query: { implementationStatus: 'Phản hồi phê duyệt' } as Record<string, string>,
                    },
                    {
                      label: 'Ý tưởng đang triển khai',
                      val: deployingIdeas,
                      color: '#1D4ED8',
                      query: { implementationStatus: 'Đang triển khai' } as Record<string, string>,
                    },
                    {
                      label: 'Ý tưởng đang lập báo cáo A3',
                      val: a3Ideas,
                      color: '#4F46E5',
                      query: { implementationStatus: 'Lập báo cáo A3' } as Record<string, string>,
                    },
                  ].map(m => (
                    <Box
                      key={m.label}
                      onClick={() => handleNavigateToAdmin(buildDateFilterQuery(m.query))}
                      sx={{
                        p: 1.25,
                        borderRadius: '8px',
                        border: '1px solid #F1F5F9',
                        bgcolor: '#F8FAFC',
                        cursor: 'pointer',
                        '&:hover': { bgcolor: '#EFF6FF', borderColor: '#BFDBFE' },
                      }}
                    >
                      <Typography
                        sx={{
                          fontSize: '1.25rem',
                          fontWeight: 700,
                          color: m.color,
                          fontVariantNumeric: 'tabular-nums',
                          lineHeight: 1.2,
                        }}
                      >
                        {m.val}
                      </Typography>
                      <Typography variant="caption" sx={{ color: '#475569', display: 'block', mt: 0.35, lineHeight: 1.3 }}>
                        {m.label}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Card>
            </Grid>

            <Grid item xs={12} lg={6}>
              <Card elevation={0} sx={{ ...cardSurfaceSx, p: 2 }}>
                <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748B', display: 'block', mb: 1.25 }}>
                  Theo dõi chi thưởng (50.000đ &amp; Kaizen 20%)
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' }, gap: 1 }}>
                  {[
                    {
                      label: 'Ý tưởng chờ thưởng 50k',
                      val: waitingReward50k,
                      color: '#B45309',
                      query: { rewardStatuses: String(RewardStatus.CHO_KHEN_THUONG_50K) },
                    },
                    {
                      label: 'Ý tưởng đã thưởng 50k',
                      val: rewarded50k,
                      color: '#047857',
                      query: { rewardStatuses: String(RewardStatus.DA_KHEN_THUONG_50K) },
                    },
                    {
                      label: 'Ý tưởng chờ thưởng kaizen',
                      val: waitingRewardKaizen,
                      color: '#B45309',
                      query: { rewardStatuses: String(RewardStatus.CHO_KHEN_THUONG_20) },
                    },
                    {
                      label: 'Ý tưởng đã thưởng kaizen',
                      val: rewardedKaizen,
                      color: '#047857',
                      query: { rewardStatuses: String(RewardStatus.DA_KHEN_THUONG_20) },
                    },
                  ].map(m => (
                    <Box
                      key={m.label}
                      onClick={() => handleNavigateToAdmin(buildDateFilterQuery(m.query))}
                      sx={{
                        p: 1.25,
                        borderRadius: '8px',
                        border: '1px solid #F1F5F9',
                        bgcolor: '#F8FAFC',
                        cursor: 'pointer',
                        '&:hover': { bgcolor: '#EFF6FF', borderColor: '#BFDBFE' },
                      }}
                    >
                      <Typography
                        sx={{
                          fontSize: '1.25rem',
                          fontWeight: 700,
                          color: m.color,
                          fontVariantNumeric: 'tabular-nums',
                          lineHeight: 1.2,
                        }}
                      >
                        {m.val}
                      </Typography>
                      <Typography variant="caption" sx={{ color: '#475569', display: 'block', mt: 0.35, lineHeight: 1.3 }}>
                        {m.label}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Card>
            </Grid>
          </Grid>
        </>
      )}

      {/* CHARTS SECTION (Visible on Desktop or Mobile Tab 1) */}
      {(!isMobile || mobileTab === 1) && (
        <>
          <Grid container spacing={2.5}>
            {/* Status Distribution Doughnut */}
            <Grid item xs={12} md={6}>
              <Card elevation={0} sx={{ ...cardSurfaceSx, p: 2.5, height: 370, display: 'flex', flexDirection: 'column' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
                  Phân bố Trạng thái Ý tưởng
                </Typography>
                {filteredIdeas.length === 0 ? (
                  <EmptySectionPlaceholder />
                ) : (
                  <Box sx={{ flex: 1, minHeight: 0, position: 'relative' }}>
                    <Doughnut
                      ref={statusDoughnutRef}
                      data={statusChartData}
                      options={doughnutOptions}
                      onClick={event => {
                        const chart = statusDoughnutRef.current;
                        if (!chart) return;
                        const elements = getElementAtEvent(chart, event);
                        if (!elements || elements.length === 0) return;
                        const index = (elements[0] as any).index as number;
                        const selectedStatus = allStatuses[index];
                        if (selectedStatus) {
                          handleNavigateToAdmin(buildDateFilterQuery({ status: selectedStatus }));
                        }
                      }}
                    />
                  </Box>
                )}
              </Card>
            </Grid>

            {/* Top Departments Horizontal Bar */}
            <Grid item xs={12} md={6}>
              <Card elevation={0} sx={{ ...cardSurfaceSx, p: 2.5, height: 370, display: 'flex', flexDirection: 'column' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.5 }}>
                  Top 10 Phòng ban có nhiều ý tưởng nhất
                </Typography>
                {topDepartments.length === 0 ? (
                  <EmptySectionPlaceholder />
                ) : (
                  <Box sx={{ flex: 1, minHeight: 0 }}>
                    <Bar
                      ref={departmentBarRef}
                      data={departmentChartData}
                      options={deptBarOptions}
                      onClick={event => {
                        const chart = departmentBarRef.current;
                        if (!chart) return;
                        const elements = getElementAtEvent(chart, event);
                        if (!elements || elements.length === 0) return;
                        const index = (elements[0] as any).index as number;
                        const dept = topDepartments[index]?.[0];
                        if (dept) {
                          handleNavigateToAdmin(buildDateFilterQuery({ department: dept }));
                        }
                      }}
                    />
                  </Box>
                )}
              </Card>
            </Grid>

            {/* Monthly Trend Area Line */}
            <Grid item xs={12}>
              <Card elevation={0} sx={{ ...cardSurfaceSx, p: 2.5, height: 350, display: 'flex', flexDirection: 'column' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 1.5 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                    Xu hướng Ý tưởng theo Tháng
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748B' }}>
                    Lịch sử ghi nhận toàn thời gian
                  </Typography>
                </Box>
                {monthlyLabels.length === 0 ? (
                  <EmptySectionPlaceholder />
                ) : (
                  <Box sx={{ flex: 1, minHeight: 0 }}>
                    <Line
                      ref={trendLineRef}
                      data={trendChartData}
                      options={lineOptions}
                      onClick={event => {
                        const chart = trendLineRef.current;
                        if (!chart) return;
                        const elements = getElementAtEvent(chart, event);
                        if (!elements || elements.length === 0) return;
                        const index = (elements[0] as any).index as number;
                        const monthLabel = monthlyLabels[index];
                        if (monthLabel) {
                          const [year, month] = monthLabel.split('-');
                          const startDate = `${year}-${month}-01`;
                          const endDate = formatLocalDate(
                            new Date(parseInt(year, 10), parseInt(month, 10), 0)
                          );
                          handleNavigateToAdmin(
                            buildDateFilterQuery({
                              filterType: 'dateRange',
                              dateFrom: startDate,
                              dateTo: endDate,
                            })
                          );
                        }
                      }}
                    />
                  </Box>
                )}
              </Card>
            </Grid>
          </Grid>

          {/* Ranked Leaderboards */}
          <Grid container spacing={2.5}>
            <Grid item xs={12} md={6}>
              <Card elevation={0} sx={{ ...cardSurfaceSx, p: 2.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.75 }}>
                  Đơn vị dẫn đầu đề xuất
                </Typography>
                {topDepartments.length === 0 ? (
                  <EmptySectionPlaceholder message="Chưa có đơn vị nào có ý tưởng trong bộ lọc hiện tại" />
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {topDepartments.map(([dept, count], index) => (
                      <Box
                        key={dept}
                        onClick={() => handleNavigateToAdmin(buildDateFilterQuery({ department: dept }))}
                        sx={{
                          px: 1.25,
                          py: 0.85,
                          borderRadius: '8px',
                          cursor: 'pointer',
                          '&:hover': { bgcolor: '#F8FAFC' },
                        }}
                      >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                          <Typography variant="body2" sx={{ fontWeight: index < 3 ? 600 : 500, color: '#0F172A' }}>
                            {index + 1}. {dept}
                          </Typography>
                          <Typography
                            variant="body2"
                            sx={{ fontWeight: 700, color: '#1D4ED8', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {count}
                          </Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={(count / maxDeptCount) * 100}
                          sx={{
                            height: 4,
                            borderRadius: 99,
                            bgcolor: '#F1F5F9',
                            '& .MuiLinearProgress-bar': { bgcolor: '#2563EB', borderRadius: 99 },
                          }}
                        />
                      </Box>
                    ))}
                  </Box>
                )}
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card elevation={0} sx={{ ...cardSurfaceSx, p: 2.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 1.75 }}>
                  Top 10 Cá nhân tích cực nhất
                </Typography>
                {topUsers.length === 0 ? (
                  <EmptySectionPlaceholder message="Chưa có cá nhân nào có ý tưởng trong bộ lọc hiện tại" />
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {topUsers.map((user, index) => (
                      <Box
                        key={user.name}
                        onClick={() => handleNavigateToAdmin(buildDateFilterQuery({ fullName: user.name }))}
                        sx={{
                          px: 1.25,
                          py: 0.75,
                          borderRadius: '8px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1.5,
                          bgcolor: index < 3 ? '#F8FAFC' : 'transparent',
                          '&:hover': { bgcolor: '#F1F5F9' },
                        }}
                      >
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: index < 3 ? 600 : 500,
                              color: '#0F172A',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {index + 1}. {user.name}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#64748B' }}>
                            {user.department}
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <LinearProgress
                            variant="determinate"
                            value={(user.total / maxUserCount) * 100}
                            sx={{
                              width: 56,
                              height: 4,
                              borderRadius: 99,
                              bgcolor: '#E2E8F0',
                              '& .MuiLinearProgress-bar': { bgcolor: '#059669', borderRadius: 99 },
                            }}
                          />
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 700,
                              color: '#0F172A',
                              fontVariantNumeric: 'tabular-nums',
                              minWidth: 24,
                              textAlign: 'right',
                            }}
                          >
                            {user.total}
                          </Typography>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                )}
              </Card>
            </Grid>
          </Grid>
        </>
      )}

      {/* Advanced Statistics Expansion */}
      {showAdvanced && (
        <Box sx={{ pt: 1 }}>
          <AdvancedStatistics
            ideas={ideas}
            timeRange={timeRange}
            departmentFilter={departmentFilter}
            dateFrom={dateFrom}
            dateTo={dateTo}
            isViewOnly={isViewOnly}
          />
        </Box>
      )}
    </Box>
  );
};

export default StatisticsDashboard;
