import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../api/config';
import { IdeaStatus, IdeaStatusLabels, RacePrizeTier, RacePublicConfig, RaceScaleTier } from '../types';
import RaceConfigDialog from './RaceConfigDialog';
import './KaizenRacePage.css';

type PeriodMode = 'month' | 'quarter' | 'year';
type UnitCategoryFilter = 'all' | 'Gián tiếp' | 'Trực tiếp';
type UnitSortMode = 'score' | 'need';

interface RaceUnit {
  name: string;
  hc: number;
  target: number;
  sf: number;
  cat: 'Trực tiếp' | 'Gián tiếp';
}

type RaceIdeaTuple = [string, number, string, 0 | 1, 0 | 1];

interface RaceDataPayload {
  updated_at: string;
  updated_label: string;
  max_idea_date: string;
  total_ideas: number;
  source?: 'gsheet' | 'mongodb';
  fallbackUsed?: boolean;
  unmappedCount?: number;
  config?: RacePublicConfig;
  units: RaceUnit[];
  ideas: RaceIdeaTuple[];
  laborCodes?: Array<0 | 1 | 2>;
}

interface UnitStanding extends RaceUnit {
  idx: number;
  kpi: number;
  score: number;
  rank: number;
  isLeader: boolean;
  needBeat: number;
}

interface IndStanding {
  author: string;
  unit: string;
  kpi: number;
  rank: number;
  isLeader: boolean;
  needTie: number;
  needBeat: number;
}

const DEFAULT_PRIZES: Record<PeriodMode, RacePrizeTier & { label: string }> = {
  month: { unit: 1000000, ind: 500000, indMin: 200000, label: 'Tháng' },
  quarter: { unit: 2000000, ind: 1000000, indMin: 400000, label: 'Quý' },
  year: { unit: 4000000, ind: 2000000, indMin: 800000, label: 'Năm' },
};

const DEFAULT_SCALE_TIERS: RaceScaleTier[] = [
  { maxHc: 1, factor: 0.3 },
  { maxHc: 3, factor: 0.4 },
  { maxHc: 5, factor: 0.5 },
  { maxHc: 10, factor: 0.6 },
  { maxHc: 20, factor: 0.7 },
  { maxHc: 30, factor: 0.8 },
  { maxHc: 40, factor: 0.9 },
  { maxHc: null, factor: 1.0 },
];

const fmtNum = (n: number, dec = 0): string => {
  if (dec === 0) return Math.round(n).toLocaleString('vi-VN');
  return Number(n).toLocaleString('vi-VN', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
};

const fmtVnd = (n: number): string => `${Math.round(n).toLocaleString('vi-VN')}đ`;

function formatScaleTiersSummary(tiers: RaceScaleTier[]): string {
  const bounded = tiers
    .filter((t) => t.maxHc !== null && Number.isFinite(Number(t.maxHc)))
    .sort((a, b) => Number(a.maxHc) - Number(b.maxHc));
  const fallback = tiers.find((t) => t.maxHc === null);
  const parts: string[] = [];
  let prev = 0;
  for (const t of bounded) {
    const max = Number(t.maxHc);
    const range = max === prev + 1 ? `${max}` : `${prev + 1}–${max}`;
    parts.push(`${range}→${fmtNum(t.factor, 1)}`);
    prev = max;
  }
  if (fallback) {
    parts.push(`>${prev}→${fmtNum(fallback.factor, 1)}`);
  }
  return parts.join(' | ');
}

function formatExcludedStatusesLabel(statuses: string[]): string {
  if (!statuses || statuses.length === 0) return 'Không có trạng thái nào bị loại';
  return statuses
    .map((s) => IdeaStatusLabels[s as IdeaStatus] || s)
    .join(', ');
}

function getCurrentPeriodFallback(mode: PeriodMode): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  if (mode === 'month') return `${y}-${String(m).padStart(2, '0')}`;
  if (mode === 'quarter') return `${y}-Q${Math.ceil(m / 3)}`;
  return String(y);
}

function getAvailablePeriods(ideas: RaceIdeaTuple[]): Record<PeriodMode, string[]> {
  const months = new Set<string>();
  const quarters = new Set<string>();
  const years = new Set<string>();

  ideas.forEach((it) => {
    const d = it[0];
    if (!d || d.length < 7) return;
    const y = d.slice(0, 4);
    const m = Number(d.slice(5, 7));
    if (!Number.isFinite(m) || m < 1 || m > 12) return;
    const q = Math.ceil(m / 3);
    months.add(`${y}-${String(m).padStart(2, '0')}`);
    quarters.add(`${y}-Q${q}`);
    years.add(y);
  });

  const sortDesc = (set: Set<string>, fallback: string) => {
    const list = Array.from(set).sort().reverse();
    return list.length > 0 ? list : [fallback];
  };

  return {
    month: sortDesc(months, getCurrentPeriodFallback('month')),
    quarter: sortDesc(quarters, getCurrentPeriodFallback('quarter')),
    year: sortDesc(years, getCurrentPeriodFallback('year')),
  };
}

function periodLabel(mode: PeriodMode, key: string): string {
  if (!key) return '';
  if (mode === 'month') {
    const [y, m] = key.split('-');
    return `Tháng ${Number(m)}/${y}`;
  }
  if (mode === 'quarter') {
    const [y, q] = key.split('-Q');
    const rom = ['', 'I', 'II', 'III', 'IV'][Number(q)] || q;
    return `Quý ${rom}/${y}`;
  }
  return `Cả năm ${key}`;
}

function filterIdeas(ideas: RaceIdeaTuple[], mode: PeriodMode, key: string): RaceIdeaTuple[] {
  if (!key) return [];
  return ideas.filter((it) => {
    const d = it[0];
    if (!d) return false;
    if (mode === 'month') return d.slice(0, 7) === key;
    if (mode === 'quarter') {
      const [y, q] = key.split('-Q');
      const m = Number(d.slice(5, 7));
      return d.slice(0, 4) === y && Math.ceil(m / 3) === Number(q);
    }
    return d.slice(0, 4) === key;
  });
}

function needToBeatScore(kpi: number, hc: number, sf: number, targetScore: number): number {
  const curScore = (kpi / hc) * sf;
  if (curScore > targetScore + 1e-12) return 0;
  const reqTotal = Math.floor((targetScore * hc) / sf + 1e-12) + 1;
  let delta = Math.max(1, reqTotal - kpi);
  while (((kpi + delta) / hc) * sf <= targetScore + 1e-12) {
    delta += 1;
  }
  return delta;
}

function getCountdownText(cutoffDay = 6): string {
  const safeDay = Math.min(28, Math.max(1, Number(cutoffDay) || 6));
  const now = new Date();
  const targetYear = now.getFullYear();
  let targetMonth = now.getMonth();
  if (now.getDate() >= safeDay) targetMonth += 1;
  const cutoff = new Date(targetYear, targetMonth, safeDay, 0, 0, 0);
  const diffMs = Math.max(0, cutoff.getTime() - now.getTime());
  const days = Math.floor(diffMs / 86400000);
  const hrs = Math.floor((diffMs % 86400000) / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  const dd = String(cutoff.getDate()).padStart(2, '0');
  const mm = String(cutoff.getMonth() + 1).padStart(2, '0');
  return `⏳ Hạn chốt ${dd}/${mm}: còn ${days} ngày ${hrs}h ${mins}p`;
}

const KaizenRacePage: React.FC = () => {
  const [raw, setRaw] = useState<RaceDataPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [mode, setMode] = useState<PeriodMode>('quarter');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [catFilter, setCatFilter] = useState<UnitCategoryFilter>('all');
  const [indLaborFilter, setIndLaborFilter] = useState<UnitCategoryFilter>('all');
  const [unitSort, setUnitSort] = useState<UnitSortMode>('score');
  const [simUnitName, setSimUnitName] = useState<string>('Phòng Kế hoạch');
  const [simLeaderExtra, setSimLeaderExtra] = useState<number>(0);
  const [showAllInd, setShowAllInd] = useState<boolean>(false);
  const [indQuery, setIndQuery] = useState<string>('');
  const [tvMode, setTvMode] = useState<boolean>(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [configOpen, setConfigOpen] = useState<boolean>(false);
  const lastFetchedAtRef = useRef<number>(0);
  const cutoffDay = raw?.config?.cutoffDay ?? 6;
  const [countdownText, setCountdownText] = useState<string>(() => getCountdownText(6));

  const loadData = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await api.get<RaceDataPayload>('/ideas/race-data', {
        params: manual ? { t: Date.now(), refresh: '1' } : { t: Date.now() },
      });
      setRaw(res.data);
      lastFetchedAtRef.current = Date.now();
      setErrorMsg('');
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Lỗi kết nối máy chủ';
      setErrorMsg(`Không tải được dữ liệu đường đua Kaizen (${msg}).`);
    } finally {
      setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
    api
      .get('/auth/session')
      .then((res) => {
        setIsAdmin(res.data?.user?.role === 'admin');
      })
      .catch(() => {
        setIsAdmin(false);
      });
  }, [loadData]);

  const refreshIntervalMs = Math.max(15000, (raw?.config?.refreshIntervalSeconds ?? 60) * 1000);

  useEffect(() => {
    const refreshTimer = window.setInterval(() => {
      loadData(false);
    }, refreshIntervalMs);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchedAtRef.current >= 15000) {
        loadData(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(refreshTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadData, refreshIntervalMs]);

  useEffect(() => {
    setCountdownText(getCountdownText(cutoffDay));
    const countdownTimer = window.setInterval(() => {
      setCountdownText(getCountdownText(cutoffDay));
    }, 60000);

    return () => {
      window.clearInterval(countdownTimer);
    };
  }, [cutoffDay]);

  useEffect(() => {
    if (tvMode) {
      document.body.classList.add('kaizen-race-tv-mode');
    } else {
      document.body.classList.remove('kaizen-race-tv-mode');
    }
  }, [tvMode]);

  useEffect(() => {
    return () => {
      document.body.classList.remove('kaizen-race-tv-mode');
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  const periods = useMemo(() => {
    return getAvailablePeriods(raw?.ideas || []);
  }, [raw]);

  const activeKey = useMemo(() => {
    const list = periods[mode];
    if (selectedKey && list.includes(selectedKey)) return selectedKey;
    return list[0] || '';
  }, [periods, mode, selectedKey]);

  const tabCounts = useMemo(() => {
    const ideas = raw?.ideas || [];
    const countLatest = (m: PeriodMode) => {
      const latest = periods[m][0];
      if (!latest) return 0;
      return filterIdeas(ideas, m, latest).filter((x) => x[3] === 1).length;
    };
    return {
      month: countLatest('month'),
      quarter: countLatest('quarter'),
      year: countLatest('year'),
    };
  }, [raw, periods]);

  const standings = useMemo(() => {
    const units = raw?.units || [];
    const ideas = raw?.ideas || [];
    const laborCodes = raw?.laborCodes || [];
    const indexedIdeas = ideas.map((it, idx) => ({ it, laborCode: laborCodes[idx] ?? 0 }));
    const periodEntries = indexedIdeas.filter(({ it }) => filterIdeas([it], mode, activeKey).length > 0);
    const periodIdeas = periodEntries.map((e) => e.it);
    const kpiEntries = periodEntries.filter(({ it }) => it[3] === 1);
    const kpiIdeas = kpiEntries.map((e) => e.it);

    const uCounts = new Array<number>(units.length).fill(0);
    kpiIdeas.forEach((it) => {
      if (it[1] >= 0 && it[1] < units.length) {
        uCounts[it[1]] += 1;
      }
    });

    const sortedUnits = units
      .map((u, idx) => {
        const kpi = uCounts[idx];
        const score = (kpi / u.hc) * u.sf;
        return { ...u, idx, kpi, score };
      })
      .sort((a, b) => b.score - a.score || b.kpi - a.kpi || a.name.localeCompare(b.name, 'vi'));

    const topUnitScore = sortedUnits.length ? sortedUnits[0].score : 0;
    let curRank = 0;
    let prevScore = -1;
    const unitRows: UnitStanding[] = sortedUnits.map((r, i) => {
      if (Math.abs(r.score - prevScore) > 1e-12) {
        curRank = i + 1;
        prevScore = r.score;
      }
      const isLeader = r.score > 0 && Math.abs(r.score - topUnitScore) <= 1e-12;
      const needBeat = isLeader ? 0 : needToBeatScore(r.kpi, r.hc, r.sf, topUnitScore);
      return { ...r, rank: curRank, isLeader, needBeat };
    });

    const indMap = new Map<string, { author: string; kpi: number; unitCounts: Record<string, number> }>();
    const indKpiIdeas =
      indLaborFilter === 'all'
        ? kpiEntries
        : kpiEntries.filter(({ it, laborCode }) => {
            const ideaCat: 'Trực tiếp' | 'Gián tiếp' =
              laborCode === 1
                ? 'Trực tiếp'
                : laborCode === 2
                ? 'Gián tiếp'
                : units[it[1]]?.cat || 'Trực tiếp';
            return ideaCat === indLaborFilter;
          });

    indKpiIdeas.forEach(({ it }) => {
      const author = it[2];
      if (!author) return;
      const unitName = units[it[1]] ? units[it[1]].name : '';
      let rec = indMap.get(author);
      if (!rec) {
        rec = { author, kpi: 0, unitCounts: {} };
        indMap.set(author, rec);
      }
      rec.kpi += 1;
      rec.unitCounts[unitName] = (rec.unitCounts[unitName] || 0) + 1;
    });

    const sortedInd = Array.from(indMap.values())
      .map((rec) => {
        const topU = Object.entries(rec.unitCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
        return { author: rec.author, unit: topU, kpi: rec.kpi };
      })
      .sort((a, b) => b.kpi - a.kpi || a.author.localeCompare(b.author, 'vi'));

    const topIndKpi = sortedInd.length ? sortedInd[0].kpi : 0;
    let iRank = 0;
    let prevKpi = -1;
    const indRows: IndStanding[] = sortedInd.map((r, i) => {
      if (r.kpi !== prevKpi) {
        iRank = i + 1;
        prevKpi = r.kpi;
      }
      const isLeader = r.kpi > 0 && r.kpi === topIndKpi;
      return {
        ...r,
        rank: iRank,
        isLeader,
        needTie: Math.max(0, topIndKpi - r.kpi),
        needBeat: Math.max(0, topIndKpi + 1 - r.kpi),
      };
    });

    return { periodIdeas, kpiIdeas, unitRows, indRows, topUnitScore, topIndKpi };
  }, [raw, mode, activeKey, indLaborFilter]);

  const effectiveSimUnitName = useMemo(() => {
    if (standings.unitRows.some((u) => u.name === simUnitName)) return simUnitName;
    return standings.unitRows[1]?.name || standings.unitRows[0]?.name || '';
  }, [standings.unitRows, simUnitName]);

  const handleToggleTvMode = () => {
    const next = !tvMode;
    setTvMode(next);
    if (next && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!next && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleModeChange = (nextMode: PeriodMode) => {
    setMode(nextMode);
    setSelectedKey('');
    setShowAllInd(false);
  };

  const activePrizes = raw?.config?.prizesK
    ? {
        month: {
          unit: raw.config.prizesK.month.unit * 1000,
          ind: raw.config.prizesK.month.ind * 1000,
          indMin: raw.config.prizesK.month.indMin * 1000,
        },
        quarter: {
          unit: raw.config.prizesK.quarter.unit * 1000,
          ind: raw.config.prizesK.quarter.ind * 1000,
          indMin: raw.config.prizesK.quarter.indMin * 1000,
        },
        year: {
          unit: raw.config.prizesK.year.unit * 1000,
          ind: raw.config.prizesK.year.ind * 1000,
          indMin: raw.config.prizesK.year.indMin * 1000,
        },
      }
    : DEFAULT_PRIZES;
  const prize = {
    ...activePrizes[mode],
    label: DEFAULT_PRIZES[mode].label,
  };
  const regulationName = raw?.config?.regulationName || 'CT.QĐ.01 (hiệu lực 05/11/2026)';
  const scaleTiersSummary = formatScaleTiersSummary(raw?.config?.scaleTiers || DEFAULT_SCALE_TIERS);
  const excludedStatusesText = formatExcludedStatusesLabel(
    raw?.config?.excludedKpiStatuses || [IdeaStatus.KHONG_PHU_HOP]
  );
  const pName = periodLabel(mode, activeKey);
  const { kpiIdeas, unitRows, indRows, topUnitScore, topIndKpi } = standings;

  const uLeaders = unitRows.filter((u) => u.isLeader);
  const uSecond = unitRows.find((u) => !u.isLeader);

  const iLeaders = indRows.filter((r) => r.isLeader);
  const iNext = indRows.find((r) => !r.isLeader);

  // Simulator calculation
  const simLeader = unitRows[0];
  const simTarget = unitRows.find((u) => u.name === effectiveSimUnitName) || unitRows[1] || simLeader;
  const leaderProjScore = simLeader
    ? ((simLeader.kpi + simLeaderExtra) / simLeader.hc) * simLeader.sf
    : 0;

  // Unit table rows
  const displayUnits = useMemo(() => {
    const filtered = unitRows.filter((u) => catFilter === 'all' || u.cat === catFilter);
    if (unitSort === 'need') {
      return [...filtered].sort((a, b) => a.needBeat - b.needBeat || b.score - a.score);
    }
    return filtered;
  }, [unitRows, catFilter, unitSort]);

  // Individual table rows
  const normalizedQuery = indQuery.trim().toLowerCase();
  const filteredInd = useMemo(() => {
    if (!normalizedQuery) return indRows;
    return indRows.filter(
      (r) =>
        r.author.toLowerCase().includes(normalizedQuery) ||
        r.unit.toLowerCase().includes(normalizedQuery)
    );
  }, [indRows, normalizedQuery]);

  const sliceLimit = showAllInd || normalizedQuery ? filteredInd.length : 15;
  const sliceInd = filteredInd.slice(0, sliceLimit);

  return (
    <div className="kaizen-race-page">
      <header className="kr-hero">
        <div className="kr-container">
          <div className="kr-hero-top">
            <div className="kr-brand">
              <div className="kr-brand-badge">VICO</div>
              <div>
                <h1 className="kr-brand-title">ĐƯỜNG ĐUA CẢI TIẾN VICO — LIVE</h1>
                <div className="kr-brand-sub">
                  Công ty TNHH Đúc Thắng Lợi · Xếp hạng Tập thể &amp; Cá nhân theo Quy định CT.QĐ.01
                </div>
              </div>
            </div>
            <div className="kr-hero-meta">
              <span className="kr-live-pill">
                <span className="kr-live-dot" />
                <span>
                  {raw
                    ? `Cập nhật: ${raw.updated_label} (${raw.total_ideas} bài · ${
                        raw.fallbackUsed
                          ? 'Dự phòng DB'
                          : raw.source === 'gsheet'
                          ? 'Google Sheet'
                          : 'DB trực tiếp'
                      })`
                    : 'Đang tải dữ liệu...'}
                </span>
              </span>
              {isAdmin && (
                <button
                  type="button"
                  className="kr-btn"
                  onClick={() => setConfigOpen(true)}
                >
                  ⚙ Cấu hình
                </button>
              )}
              <button
                type="button"
                className="kr-btn"
                onClick={() => loadData(true)}
                disabled={refreshing}
              >
                {refreshing ? '↻ Đang tải...' : '↻ Làm mới'}
              </button>
              <button type="button" className="kr-btn kr-btn-gold" onClick={handleToggleTvMode}>
                {tvMode ? '✖ Thoát chế độ TV' : '📺 Chế độ TV'}
              </button>
            </div>
          </div>

          <div className="kr-controls-bar">
            <div className="kr-period-tabs" role="tablist" aria-label="Chế độ đường đua">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'month'}
                className={`kr-tab-btn${mode === 'month' ? ' active' : ''}`}
                onClick={() => handleModeChange('month')}
              >
                Đường đua Tháng <span className="kr-tab-cnt num">{raw ? `${tabCounts.month} KPI` : '–'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'quarter'}
                className={`kr-tab-btn${mode === 'quarter' ? ' active' : ''}`}
                onClick={() => handleModeChange('quarter')}
              >
                Đường đua Quý <span className="kr-tab-cnt num">{raw ? `${tabCounts.quarter} KPI` : '–'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'year'}
                className={`kr-tab-btn${mode === 'year' ? ' active' : ''}`}
                onClick={() => handleModeChange('year')}
              >
                Đường đua Cả năm <span className="kr-tab-cnt num">{raw ? `${tabCounts.year} KPI` : '–'}</span>
              </button>
            </div>

            <div className="kr-sub-controls">
              <select
                className="kr-period-select"
                aria-label="Chọn kỳ thống kê"
                value={activeKey}
                onChange={(e) => {
                  setSelectedKey(e.target.value);
                  setShowAllInd(false);
                }}
              >
                {periods[mode].map((k) => (
                  <option key={k} value={k}>
                    {periodLabel(mode, k)}
                  </option>
                ))}
              </select>
              <div className="kr-countdown-box num">{countdownText}</div>
            </div>
          </div>
        </div>
      </header>

      <main className="kr-main">
        <div className="kr-container">
          {errorMsg && <div className="kr-status-banner err">{errorMsg}</div>}
          {loading && !raw && !errorMsg && (
            <div className="kr-status-banner info">Đang tải dữ liệu Đường đua Cải tiến trực tiếp...</div>
          )}

          {/* Hero Podiums */}
          <section className="kr-podium-grid">
            <div className="kr-podium-card">
              <div className="kr-podium-head">
                <span className="kr-pill kr-pill-gold">
                  🏆 DẪN ĐẦU TẬP THỂ{pName ? ` · ${pName.toUpperCase()}` : ''}
                </span>
                <span className="kr-pill kr-pill-emerald num">
                  Thưởng {prize.label}: {fmtVnd(prize.unit)}
                </span>
              </div>
              <div className="kr-podium-winner">
                {uLeaders.length
                  ? uLeaders.map((u) => u.name).join(' & ')
                  : loading
                  ? 'Đang tải...'
                  : 'Chưa có dữ liệu kỳ này'}
              </div>
              <div className="kr-podium-stats">
                <div className="kr-stat-mini">
                  <div className="kr-stat-mini-val num" style={{ color: 'var(--kr-gold)' }}>
                    {uLeaders.length ? fmtNum(uLeaders[0].score, 4) : '–'}
                  </div>
                  <div className="kr-stat-mini-lbl">Điểm CT.QĐ.01</div>
                </div>
                <div className="kr-stat-mini">
                  <div className="kr-stat-mini-val num" style={{ color: 'var(--kr-indigo)' }}>
                    {uLeaders.length ? `${uLeaders[0].kpi} / ${uLeaders[0].hc} NS` : '–'}
                  </div>
                  <div className="kr-stat-mini-lbl">Bài đạt KPI / Quân số</div>
                </div>
                <div className="kr-stat-mini">
                  <div className="kr-stat-mini-val num" style={{ color: 'var(--kr-emerald)' }}>
                    {uLeaders.length && uSecond ? `+${uSecond.needBeat} bài` : '–'}
                  </div>
                  <div className="kr-stat-mini-lbl">
                    {uLeaders.length && uSecond
                      ? `${uSecond.name} cần để vượt`
                      : uLeaders.length
                      ? 'Chưa có đối thủ'
                      : 'Hạng 2 bám sát'}
                  </div>
                </div>
              </div>
              <div className="kr-podium-foot">
                {uLeaders.length ? (
                  <>
                    <span>
                      Công thức:{' '}
                      <strong>
                        ({uLeaders[0].kpi} / {uLeaders[0].hc}) × {fmtNum(uLeaders[0].sf, 1)} ={' '}
                        {fmtNum(uLeaders[0].score, 4)}đ
                      </strong>
                    </span>
                    <span>
                      {uSecond ? (
                        <>
                          Hạng 2: <strong>{uSecond.name}</strong> ({fmtNum(uSecond.score, 4)}đ)
                        </>
                      ) : null}
                    </span>
                  </>
                ) : (
                  <span>–</span>
                )}
              </div>
            </div>

            <div className="kr-podium-card ind">
              <div className="kr-podium-head">
                <span className="kr-pill kr-pill-indigo">
                  {iLeaders.length > 1
                    ? `🥇 ĐỒNG HẠNG TOP 1 CÁ NHÂN (${iLeaders.length} NGƯỜI) · ${pName.toUpperCase()}`
                    : `🥇 DẪN ĐẦU CÁ NHÂN${pName ? ` · ${pName.toUpperCase()}` : ''}`}
                </span>
                <span className="kr-pill kr-pill-emerald num">
                  {iLeaders.length > 1
                    ? `Chia đều: ${fmtVnd(Math.max(prize.ind / iLeaders.length, prize.indMin))} / người`
                    : `Thưởng ${prize.label}: ${fmtVnd(prize.ind)}`}
                </span>
              </div>
              <div className="kr-podium-winner">
                {iLeaders.length
                  ? iLeaders.map((r) => r.author).join(' · ')
                  : loading
                  ? 'Đang tải...'
                  : 'Chưa có dữ liệu kỳ này'}
              </div>
              <div className="kr-podium-stats">
                <div className="kr-stat-mini">
                  <div className="kr-stat-mini-val num" style={{ color: 'var(--kr-indigo)' }}>
                    {iLeaders.length ? `${topIndKpi} bài` : '–'}
                  </div>
                  <div className="kr-stat-mini-lbl">Ý tưởng đạt KPI</div>
                </div>
                <div className="kr-stat-mini">
                  <div className="kr-stat-mini-val num" style={{ color: 'var(--kr-emerald)' }}>
                    {iLeaders.length ? `${iLeaders.length} người` : '–'}
                  </div>
                  <div className="kr-stat-mini-lbl">Số người TOP 1</div>
                </div>
                <div className="kr-stat-mini">
                  <div className="kr-stat-mini-val num" style={{ color: 'var(--kr-gold)' }}>
                    {iLeaders.length && iNext
                      ? `+${topIndKpi - iNext.kpi} hòa / +${topIndKpi - iNext.kpi + 1} vượt`
                      : '–'}
                  </div>
                  <div className="kr-stat-mini-lbl">
                    {iLeaders.length && iNext
                      ? `${iNext.author} (${iNext.kpi} bài)`
                      : 'Khoảng cách kế tiếp'}
                  </div>
                </div>
              </div>
              <div className="kr-podium-foot">
                {iLeaders.length ? (
                  <>
                    <span>
                      Đơn vị:{' '}
                      <strong>
                        {Array.from(new Set(iLeaders.map((r) => r.unit))).join(', ')}
                      </strong>
                    </span>
                    <span>
                      {iNext ? (
                        <>
                          Bám sát: <strong>{iNext.author}</strong> ({iNext.unit})
                        </>
                      ) : null}
                    </span>
                  </>
                ) : (
                  <span>–</span>
                )}
              </div>
            </div>
          </section>

          {/* Interactive What-if Simulator */}
          <section className="kr-sim-card">
            <div className="kr-sim-row">
              <div className="kr-sim-inputs">
                <span className="kr-sim-label">🎯 Tính nhanh khoảng cách vượt TOP 1:</span>
                <select
                  className="kr-sim-select"
                  aria-label="Chọn đơn vị của bạn"
                  value={effectiveSimUnitName}
                  onChange={(e) => setSimUnitName(e.target.value)}
                >
                  {unitRows.map((u) => (
                    <option key={u.name} value={u.name}>
                      {u.name} ({u.hc} NS · HS {fmtNum(u.sf, 1)})
                    </option>
                  ))}
                </select>
                <label
                  style={{
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--kr-ink-2)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  Nếu TOP 1 nộp thêm
                  <select
                    className="kr-sim-extra"
                    value={simLeaderExtra}
                    onChange={(e) => setSimLeaderExtra(Number(e.target.value) || 0)}
                  >
                    <option value={0}>0 bài (giữ nguyên)</option>
                    <option value={2}>+2 bài</option>
                    <option value={5}>+5 bài</option>
                    <option value={10}>+10 bài</option>
                    <option value={15}>+15 bài</option>
                  </select>
                </label>
              </div>
              <div className="kr-sim-result">
                {simLeader && simTarget ? (
                  simTarget.name === simLeader.name ? (
                    <>
                      <div>
                        <div style={{ fontSize: '12px', color: 'var(--kr-muted)', fontWeight: 600 }}>
                          {simTarget.name} đang giữ{' '}
                          <strong style={{ color: 'var(--kr-emerald)' }}>TOP 1</strong> (
                          {fmtNum(simTarget.score, 4)}đ)
                        </div>
                        <div style={{ fontSize: '12.5px', color: 'var(--kr-ink-2)', marginTop: '2px' }}>
                          {simLeaderExtra > 0 ? (
                            <>
                              Nếu nộp thêm <strong>+{simLeaderExtra} bài</strong> → điểm tăng lên{' '}
                              <strong>{fmtNum(leaderProjScore, 4)}đ</strong>.
                            </>
                          ) : (
                            <>
                              Đang dẫn đầu bảng với <strong>{simTarget.kpi} bài đạt KPI</strong>.
                            </>
                          )}
                          {unitRows[1] ? (
                            <>
                              {' '}
                              Hạng 2 ({unitRows[1].name}) cần thêm{' '}
                              <strong>
                                +
                                {needToBeatScore(
                                  unitRows[1].kpi,
                                  unitRows[1].hc,
                                  unitRows[1].sf,
                                  leaderProjScore
                                )}{' '}
                                bài
                              </strong>{' '}
                              để vượt.
                            </>
                          ) : null}
                        </div>
                      </div>
                      <span
                        className="kr-pill kr-pill-emerald"
                        style={{ fontSize: '12px', padding: '6px 12px' }}
                      >
                        🏆 ĐANG DẪN ĐẦU
                      </span>
                    </>
                  ) : (
                    (() => {
                      const need = needToBeatScore(
                        simTarget.kpi,
                        simTarget.hc,
                        simTarget.sf,
                        leaderProjScore
                      );
                      const newScore = ((simTarget.kpi + need) / simTarget.hc) * simTarget.sf;
                      return (
                        <>
                          <div>
                            <div
                              style={{ fontSize: '12px', color: 'var(--kr-muted)', fontWeight: 600 }}
                            >
                              <strong>{simTarget.name}</strong> · Hạng{' '}
                              <strong>#{simTarget.rank}</strong> · Hiện có{' '}
                              <strong>{simTarget.kpi} bài</strong> ({fmtNum(simTarget.score, 4)}đ)
                            </div>
                            <div
                              style={{
                                fontSize: '12px',
                                color: 'var(--kr-ink-2)',
                                marginTop: '2px',
                              }}
                            >
                              Mốc cần vượt ({simLeader.name}
                              {simLeaderExtra > 0 ? ` +${simLeaderExtra} bài` : ''}):{' '}
                              <strong>{fmtNum(leaderProjScore, 4)}đ</strong> → Đạt{' '}
                              {simTarget.kpi + need} bài sẽ lên{' '}
                              <strong>{fmtNum(newScore, 4)}đ</strong>
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div className="kr-sim-big num">+{need} bài KPI</div>
                            <div
                              style={{ fontSize: '11px', color: 'var(--kr-muted)', fontWeight: 600 }}
                            >
                              để vươn lên TOP 1
                            </div>
                          </div>
                        </>
                      );
                    })()
                  )
                ) : (
                  <span>–</span>
                )}
              </div>
            </div>
          </section>

          {/* Two Leaderboards */}
          <section className="kr-boards-grid">
            {/* Unit Leaderboard */}
            <div className="kr-card">
              <div className="kr-card-head">
                <div className="kr-card-title">
                  <span>🏢 ĐƯỜNG ĐUA TẬP THỂ ({unitRows.length || 18} ĐƠN VỊ)</span>
                  <span className="kr-pill kr-pill-slate num">{kpiIdeas.length} bài KPI</span>
                </div>
                <div className="kr-filter-bar">
                  {(['all', 'Gián tiếp', 'Trực tiếp'] as UnitCategoryFilter[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`kr-chip-btn${catFilter === cat ? ' active' : ''}`}
                      onClick={() => setCatFilter(cat)}
                    >
                      {cat === 'all' ? 'Tất cả' : cat}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="kr-chip-btn"
                    title="Đổi cách sắp xếp"
                    onClick={() => setUnitSort((prev) => (prev === 'score' ? 'need' : 'score'))}
                  >
                    {unitSort === 'score' ? 'Sắp theo: Điểm ▼' : 'Sắp theo: Gần vượt ▲'}
                  </button>
                </div>
              </div>
              <div className="kr-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: '44px', textAlign: 'center' }}>#</th>
                      <th>Đơn vị (bấm để mô phỏng)</th>
                      <th style={{ textAlign: 'center' }}>KPI / QS</th>
                      <th className="hide-xs" style={{ textAlign: 'center' }}>
                        Hệ số
                      </th>
                      <th style={{ width: '140px' }}>Điểm CT.QĐ.01</th>
                      <th style={{ textAlign: 'right' }}>Cần thêm để vượt*</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayUnits.map((u) => {
                      const pctBar =
                        topUnitScore > 0 ? Math.min(100, (u.score / topUnitScore) * 100) : 0;
                      const barColor = u.isLeader
                        ? '#059669'
                        : pctBar >= 60
                        ? '#4338CA'
                        : pctBar >= 30
                        ? '#F59E0B'
                        : '#94A3B8';
                      const rowCls = ['clickable'];
                      if (u.isLeader) rowCls.push('row-leader');
                      else if (u.needBeat <= 10 && topUnitScore > 0) rowCls.push('row-hot');
                      if (u.name === effectiveSimUnitName) rowCls.push('row-selected');
                      const rankCls =
                        u.rank === 1
                          ? 'kr-rank-1'
                          : u.rank === 2
                          ? 'kr-rank-2'
                          : u.rank === 3
                          ? 'kr-rank-3'
                          : '';

                      return (
                        <tr
                          key={u.name}
                          className={rowCls.join(' ')}
                          onClick={() => setSimUnitName(u.name)}
                        >
                          <td style={{ textAlign: 'center' }}>
                            <span className={`kr-rank-badge ${rankCls} num`}>{u.rank}</span>
                          </td>
                          <td>
                            <div style={{ fontWeight: 700, color: 'var(--kr-ink)' }}>{u.name}</div>
                            <div style={{ fontSize: '10.5px', color: 'var(--kr-muted)' }}>{u.cat}</div>
                          </td>
                          <td className="num" style={{ textAlign: 'center' }}>
                            <strong>{u.kpi}</strong>{' '}
                            <span style={{ color: 'var(--kr-muted)' }}>/ {u.hc}</span>
                          </td>
                          <td
                            className="num hide-xs"
                            style={{ textAlign: 'center', color: 'var(--kr-muted)' }}
                          >
                            {fmtNum(u.sf, 1)}
                          </td>
                          <td>
                            <div
                              className="num"
                              style={{
                                fontWeight: 800,
                                color: u.isLeader ? '#047857' : 'var(--kr-ink)',
                              }}
                            >
                              {fmtNum(u.score, 4)}
                            </div>
                            <div className="kr-bar-track">
                              <div
                                className="kr-bar-fill"
                                style={{ width: `${pctBar.toFixed(1)}%`, background: barColor }}
                              />
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {u.isLeader ? (
                              <span className="kr-pill kr-pill-emerald">🏆 Đang TOP 1</span>
                            ) : (
                              <strong
                                className="num"
                                style={{
                                  color: u.needBeat <= 10 ? '#B45309' : 'var(--kr-indigo)',
                                }}
                              >
                                +{u.needBeat} bài
                              </strong>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="kr-card-foot">
                <span>*Số bài đạt KPI tối thiểu cần thêm để điểm vượt TOP 1 hiện tại</span>
                <span className="num">{pName || '–'}</span>
              </div>
            </div>

            {/* Individual Leaderboard */}
            <div className="kr-card">
              <div className="kr-card-head">
                <div className="kr-card-title">
                  <span>🏃 ĐƯỜNG ĐUA CÁ NHÂN</span>
                  <span className="kr-pill kr-pill-slate num">{indRows.length} cá nhân</span>
                </div>
                <div className="kr-filter-bar">
                  {(['all', 'Gián tiếp', 'Trực tiếp'] as UnitCategoryFilter[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`kr-chip-btn${indLaborFilter === cat ? ' active' : ''}`}
                      onClick={() => setIndLaborFilter(cat)}
                    >
                      {cat === 'all' ? 'Tất cả' : cat}
                    </button>
                  ))}
                  <input
                    className="kr-search-input"
                    type="search"
                    placeholder="Tìm họ tên hoặc đơn vị..."
                    value={indQuery}
                    onChange={(e) => setIndQuery(e.target.value)}
                  />
                </div>
              </div>
              <div className="kr-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: '44px', textAlign: 'center' }}>#</th>
                      <th>Họ và tên · Đơn vị</th>
                      <th style={{ textAlign: 'center' }}>Bài KPI</th>
                      <th style={{ textAlign: 'right' }}>Tới TOP 1</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sliceInd.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          style={{ textAlign: 'center', padding: '24px', color: 'var(--kr-muted)' }}
                        >
                          Không có kết quả phù hợp
                        </td>
                      </tr>
                    ) : (
                      sliceInd.map((r) => {
                        const rankCls =
                          r.rank === 1
                            ? 'kr-rank-1'
                            : r.rank === 2
                            ? 'kr-rank-2'
                            : r.rank === 3
                            ? 'kr-rank-3'
                            : '';
                        const rowCls = r.isLeader
                          ? 'row-leader'
                          : r.needTie <= 3 && topIndKpi > 0
                          ? 'row-hot'
                          : '';
                        return (
                          <tr key={`${r.author}-${r.unit}`} className={rowCls}>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`kr-rank-badge ${rankCls} num`}>{r.rank}</span>
                            </td>
                            <td>
                              <div style={{ fontWeight: 700, color: 'var(--kr-ink)' }}>
                                {r.author}
                              </div>
                              <div style={{ fontSize: '11px', color: 'var(--kr-muted)' }}>
                                {r.unit}
                              </div>
                            </td>
                            <td
                              className="num"
                              style={{
                                textAlign: 'center',
                                fontSize: '14px',
                                fontWeight: 800,
                                color: r.isLeader ? '#047857' : 'var(--kr-ink)',
                              }}
                            >
                              {r.kpi}
                            </td>
                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {r.isLeader ? (
                                <span className="kr-pill kr-pill-emerald">🥇 TOP 1</span>
                              ) : (
                                <span
                                  className="num"
                                  style={{
                                    fontWeight: 700,
                                    color: r.needTie <= 2 ? '#B45309' : 'var(--kr-indigo)',
                                  }}
                                >
                                  +{r.needTie} hòa · +{r.needBeat} vượt
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="kr-card-foot">
                <span>
                  {normalizedQuery
                    ? `Tìm thấy ${filteredInd.length} cá nhân`
                    : `Đang hiển thị ${sliceInd.length} / ${indRows.length} cá nhân`}
                </span>
                {!normalizedQuery && indRows.length > 15 && (
                  <button
                    type="button"
                    className="kr-link-btn"
                    onClick={() => setShowAllInd((prev) => !prev)}
                  >
                    {showAllInd ? 'Thu gọn Top 15' : `Xem tất cả (${indRows.length})`}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Rules Footer */}
          <footer className="kr-rules-foot">
            <div>
              <strong>Quy định {regulationName}:</strong> Điểm Tập thể ={' '}
              <code>(Bài đạt KPI / Quân số) × Hệ số quy mô</code> · Hệ số bậc:{' '}
              <code>{scaleTiersSummary}</code> · Loại khỏi KPI:{' '}
              <code>{excludedStatusesText}</code>.
            </div>
            <div>
              <strong>Đồng hạng Cá nhân:</strong> Không dùng tie-breaker; nhiều cá nhân cùng số bài
              cao nhất đều đạt TOP 1, thưởng chia đều (tối thiểu{' '}
              {Math.round(activePrizes.month.indMin / 1000)}k/
              {Math.round(activePrizes.quarter.indMin / 1000)}k/
              {Math.round(activePrizes.year.indMin / 1000)}k).
            </div>
          </footer>
        </div>
      </main>
      {isAdmin && (
        <RaceConfigDialog
          open={configOpen}
          onClose={() => setConfigOpen(false)}
          onSaved={() => loadData(true)}
        />
      )}
    </div>
  );
};

export default KaizenRacePage;
