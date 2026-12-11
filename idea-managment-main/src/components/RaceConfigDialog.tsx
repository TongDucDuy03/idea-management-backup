import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  FormGroup,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Select,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  Close as CloseIcon,
  DeleteOutline as DeleteIcon,
  EmojiEvents as EmojiEventsIcon,
  RestartAlt as ResetIcon,
  Save as SaveIcon,
  WarningAmber as WarningIcon,
} from '@mui/icons-material';
import api from '../api/config';
import {
  IdeaStatus,
  IdeaStatusLabels,
  RaceConfigData,
  RaceConfigDiagnostics,
  RaceScaleTier,
  RaceUnitCategory,
  RaceUnitConfig,
} from '../types';

interface RaceConfigDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

function computePreviewScaleFactor(hc: number, tiers: RaceScaleTier[]): number {
  const bounded = tiers
    .filter((t) => t.maxHc !== null && Number.isFinite(Number(t.maxHc)))
    .sort((a, b) => Number(a.maxHc) - Number(b.maxHc));
  for (const tier of bounded) {
    if (hc <= Number(tier.maxHc)) return Number(tier.factor);
  }
  const fallback = tiers.find((t) => t.maxHc === null) || tiers[tiers.length - 1];
  return fallback ? Number(fallback.factor) : 1;
}

const fmtVnd = (n: number) => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')} đ`;

const RaceConfigDialog: React.FC<RaceConfigDialogProps> = ({ open, onClose, onSaved }) => {
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [config, setConfig] = useState<RaceConfigData | null>(null);
  const [diagnostics, setDiagnostics] = useState<RaceConfigDiagnostics | null>(null);
  const [mergeTargetByDept, setMergeTargetByDept] = useState<Record<string, string>>({});

  const fetchConfig = useCallback(async () => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.get<{ config: RaceConfigData; diagnostics: RaceConfigDiagnostics }>(
        '/ideas/race-config'
      );
      setConfig(res.data.config);
      setDiagnostics(res.data.diagnostics);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải cấu hình đường đua';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setActiveTab(0);
      fetchConfig();
    }
  }, [open, fetchConfig]);

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.put<{
        config: RaceConfigData;
        diagnostics: RaceConfigDiagnostics;
        message?: string;
      }>('/ideas/race-config', config);
      setConfig(res.data.config);
      setDiagnostics(res.data.diagnostics);
      setSuccess(res.data.message || 'Đã lưu cấu hình Đường đua Kaizen');
      if (onSaved) onSaved();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể lưu cấu hình';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const ok = window.confirm(
      'Bạn có chắc muốn khôi phục toàn bộ thông số Đường đua Kaizen về mặc định theo CT.QĐ.01?'
    );
    if (!ok) return;
    setResetting(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.post<{
        config: RaceConfigData;
        diagnostics: RaceConfigDiagnostics;
        message?: string;
      }>('/ideas/race-config/reset');
      setConfig(res.data.config);
      setDiagnostics(res.data.diagnostics);
      setSuccess(res.data.message || 'Đã khôi phục cấu hình mặc định CT.QĐ.01');
      if (onSaved) onSaved();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể khôi phục mặc định';
      setError(msg);
    } finally {
      setResetting(false);
    }
  };

  const updateUnitField = (idx: number, patch: Partial<RaceUnitConfig>) => {
    if (!config) return;
    const nextUnits = config.units.map((u, i) => (i === idx ? { ...u, ...patch } : u));
    setConfig({ ...config, units: nextUnits });
  };

  const handleAddUnit = (presetName = '') => {
    if (!config) return;
    const newUnit: RaceUnitConfig = {
      name: presetName,
      hc: 10,
      target: 10,
      cat: 'Gián tiếp',
      aliases: [],
      active: true,
    };
    setConfig({ ...config, units: [...config.units, newUnit] });
    if (presetName && diagnostics) {
      setDiagnostics({
        ...diagnostics,
        unmappedDepartments: diagnostics.unmappedDepartments.filter((d) => d.name !== presetName),
      });
    }
  };

  const handleDeleteUnit = (idx: number) => {
    if (!config) return;
    setConfig({
      ...config,
      units: config.units.filter((_, i) => i !== idx),
    });
  };

  const handleMergeUnmappedDept = (deptName: string) => {
    if (!config) return;
    const targetName = mergeTargetByDept[deptName];
    if (!targetName) return;
    const nextUnits = config.units.map((u) => {
      if (u.name !== targetName) return u;
      if (u.aliases.some((a) => a.toLowerCase() === deptName.toLowerCase())) return u;
      return { ...u, aliases: [...u.aliases, deptName] };
    });
    setConfig({ ...config, units: nextUnits });
    if (diagnostics) {
      setDiagnostics({
        ...diagnostics,
        unmappedDepartments: diagnostics.unmappedDepartments.filter((d) => d.name !== deptName),
      });
    }
  };

  const toggleExcludedStatus = (statusKey: string) => {
    if (!config) return;
    const exists = config.excludedKpiStatuses.includes(statusKey);
    const next = exists
      ? config.excludedKpiStatuses.filter((s) => s !== statusKey)
      : [...config.excludedKpiStatuses, statusKey];
    setConfig({ ...config, excludedKpiStatuses: next });
  };

  const updatePrize = (
    period: 'month' | 'quarter' | 'year',
    field: 'unit' | 'ind' | 'indMin',
    rawVal: string
  ) => {
    if (!config) return;
    const num = Math.max(0, Number(rawVal) || 0);
    setConfig({
      ...config,
      prizes: {
        ...config.prizes,
        [period]: {
          ...config.prizes[period],
          [field]: num,
        },
      },
    });
  };

  const boundedTiers = (config?.scaleTiers || [])
    .map((t, originalIndex) => ({ ...t, originalIndex }))
    .filter((t) => t.maxHc !== null);
  const fallbackTierEntry = (config?.scaleTiers || [])
    .map((t, originalIndex) => ({ ...t, originalIndex }))
    .find((t) => t.maxHc === null);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
        },
      }}
    >
      <DialogTitle
        sx={{
          px: 3,
          py: 2,
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <EmojiEventsIcon sx={{ color: '#D97706' }} />
          <Box>
            <Typography variant="subtitle1" fontWeight={700} color="#0F172A">
              Cấu hình Đường đua Kaizen
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Chỉnh trực tiếp quân số, đơn vị gộp, quy định KPI, giải thưởng và nguồn dữ liệu không cần sửa code
            </Typography>
          </Box>
        </Box>
        <IconButton onClick={onClose} size="small" aria-label="Đóng hộp thoại cấu hình">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 0, display: 'flex', flexDirection: 'column', minHeight: 460, maxHeight: '78vh' }}>
        {error && (
          <Alert severity="error" sx={{ mx: 3, mt: 2, borderRadius: '8px' }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert severity="success" sx={{ mx: 3, mt: 2, borderRadius: '8px' }} onClose={() => setSuccess('')}>
            {success}
          </Alert>
        )}

        <Box sx={{ borderBottom: '1px solid #E2E8F0', bgcolor: '#F8FAFC', px: 2 }}>
          <Tabs
            value={activeTab}
            onChange={(_, val) => setActiveTab(val)}
            variant="scrollable"
            scrollButtons="auto"
          >
            <Tab label={`Đơn vị & Quân số (${config?.units.length || 0})`} sx={{ textTransform: 'none', fontWeight: 600 }} />
            <Tab label="Quy định & Giải thưởng" sx={{ textTransform: 'none', fontWeight: 600 }} />
            <Tab label={`Gộp tên tác giả (${config?.authorAliases.length || 0})`} sx={{ textTransform: 'none', fontWeight: 600 }} />
            <Tab label="Nguồn dữ liệu" sx={{ textTransform: 'none', fontWeight: 600 }} />
          </Tabs>
        </Box>

        <Box sx={{ flex: 1, overflowY: 'auto', p: 3 }}>
          {loading || !config ? (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 8 }}>
              <CircularProgress size={32} />
            </Box>
          ) : (
            <>
              {/* TAB 0: ĐƠN VỊ & QUÂN SỐ */}
              {activeTab === 0 && (
                <Box>
                  {diagnostics && diagnostics.unmappedDepartments.length > 0 && (
                    <Alert
                      severity="warning"
                      icon={<WarningIcon />}
                      sx={{ mb: 2.5, borderRadius: '10px' }}
                    >
                      <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                        Phát hiện {diagnostics.unmappedDepartments.length} tên đơn vị trong DB chưa ghép vào đơn vị KPI:
                      </Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 1 }}>
                        {diagnostics.unmappedDepartments.map((dept) => (
                          <Box
                            key={dept.name}
                            sx={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              gap: 1,
                              bgcolor: 'rgba(255,255,255,0.75)',
                              px: 1.5,
                              py: 0.75,
                              borderRadius: '8px',
                            }}
                          >
                            <Chip
                              size="small"
                              color="warning"
                              variant="outlined"
                              label={`${dept.name} (${dept.count} bài)`}
                            />
                            <FormControl size="small" sx={{ minWidth: 210 }}>
                              <Select
                                displayEmpty
                                value={mergeTargetByDept[dept.name] || ''}
                                onChange={(e) =>
                                  setMergeTargetByDept({
                                    ...mergeTargetByDept,
                                    [dept.name]: String(e.target.value),
                                  })
                                }
                              >
                                <MenuItem value="">-- Chọn đơn vị để gộp vào --</MenuItem>
                                {config.units.map((u) => (
                                  <MenuItem key={u.name} value={u.name}>
                                    {u.name}
                                  </MenuItem>
                                ))}
                              </Select>
                            </FormControl>
                            <Button
                              size="small"
                              variant="outlined"
                              disabled={!mergeTargetByDept[dept.name]}
                              onClick={() => handleMergeUnmappedDept(dept.name)}
                            >
                              Gộp thành tên cũ
                            </Button>
                            <Button
                              size="small"
                              variant="text"
                              onClick={() => handleAddUnit(dept.name)}
                            >
                              + Tạo đơn vị mới
                            </Button>
                          </Box>
                        ))}
                      </Box>
                    </Alert>
                  )}

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5, gap: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                      Hệ số quy mô được tính tự động theo Quân số (QS) và bảng bậc ở tab Quy định. Các tên cũ/viết tắt ngăn cách bằng dấu phẩy.
                    </Typography>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={<AddIcon />}
                      onClick={() => handleAddUnit('')}
                      sx={{ whiteSpace: 'nowrap' }}
                    >
                      Thêm đơn vị
                    </Button>
                  </Box>

                  <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: '10px' }}>
                    <Table size="small">
                      <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                        <TableRow>
                          <TableCell width={64}>Bật</TableCell>
                          <TableCell>Tên đơn vị KPI</TableCell>
                          <TableCell width={135}>Khối</TableCell>
                          <TableCell width={95}>Quân số</TableCell>
                          <TableCell width={95}>Chỉ tiêu</TableCell>
                          <TableCell width={75} align="center">Hệ số</TableCell>
                          <TableCell>Tên cũ / Viết tắt gộp vào (dấu phẩy)</TableCell>
                          <TableCell width={52} align="center">Xóa</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {config.units.map((unit, idx) => {
                          const sf = computePreviewScaleFactor(unit.hc || 1, config.scaleTiers);
                          return (
                            <TableRow key={idx} hover>
                              <TableCell>
                                <Switch
                                  size="small"
                                  checked={unit.active}
                                  onChange={(e) => updateUnitField(idx, { active: e.target.checked })}
                                />
                              </TableCell>
                              <TableCell>
                                <TextField
                                  size="small"
                                  fullWidth
                                  value={unit.name}
                                  placeholder="VD: PX Hoàn thiện"
                                  onChange={(e) => updateUnitField(idx, { name: e.target.value })}
                                />
                              </TableCell>
                              <TableCell>
                                <Select
                                  size="small"
                                  fullWidth
                                  value={unit.cat}
                                  onChange={(e) =>
                                    updateUnitField(idx, { cat: e.target.value as RaceUnitCategory })
                                  }
                                >
                                  <MenuItem value="Trực tiếp">Trực tiếp</MenuItem>
                                  <MenuItem value="Gián tiếp">Gián tiếp</MenuItem>
                                </Select>
                              </TableCell>
                              <TableCell>
                                <TextField
                                  size="small"
                                  type="number"
                                  inputProps={{ min: 1 }}
                                  value={unit.hc}
                                  onChange={(e) =>
                                    updateUnitField(idx, { hc: Math.max(1, Number(e.target.value) || 1) })
                                  }
                                />
                              </TableCell>
                              <TableCell>
                                <TextField
                                  size="small"
                                  type="number"
                                  inputProps={{ min: 0 }}
                                  value={unit.target}
                                  onChange={(e) =>
                                    updateUnitField(idx, { target: Math.max(0, Number(e.target.value) || 0) })
                                  }
                                />
                              </TableCell>
                              <TableCell align="center">
                                <Chip
                                  size="small"
                                  label={sf.toFixed(1)}
                                  color={unit.active ? 'primary' : 'default'}
                                  variant="outlined"
                                />
                              </TableCell>
                              <TableCell>
                                <TextField
                                  size="small"
                                  fullWidth
                                  value={unit.aliases.join(', ')}
                                  placeholder="VD: Phân xưởng Hoàn thiện, PX HT"
                                  onChange={(e) =>
                                    updateUnitField(idx, {
                                      aliases: e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    })
                                  }
                                />
                              </TableCell>
                              <TableCell align="center">
                                <Tooltip title="Xóa đơn vị">
                                  <span>
                                    <IconButton
                                      size="small"
                                      color="error"
                                      disabled={config.units.length <= 1}
                                      onClick={() => handleDeleteUnit(idx)}
                                    >
                                      <DeleteIcon fontSize="small" />
                                    </IconButton>
                                  </span>
                                </Tooltip>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}

              {/* TAB 1: QUY ĐỊNH & GIẢI THƯỞNG */}
              {activeTab === 1 && (
                <Grid container spacing={3}>
                  <Grid item xs={12} md={6}>
                    <Paper variant="outlined" sx={{ p: 2.25, borderRadius: '10px', height: '100%' }}>
                      <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                        Thông số chung & Chu kỳ làm mới
                      </Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1.5 }}>
                        <TextField
                          size="small"
                          label="Tên quy định hiển thị"
                          value={config.regulationName}
                          onChange={(e) => setConfig({ ...config, regulationName: e.target.value })}
                          fullWidth
                        />
                        <Grid container spacing={2}>
                          <Grid item xs={6}>
                            <TextField
                              size="small"
                              type="number"
                              label="Ngày chốt hàng tháng"
                              inputProps={{ min: 1, max: 28 }}
                              value={config.cutoffDay}
                              onChange={(e) =>
                                setConfig({
                                  ...config,
                                  cutoffDay: Math.min(28, Math.max(1, Number(e.target.value) || 6)),
                                })
                              }
                              helperText="Từ ngày 1 đến 28"
                              fullWidth
                            />
                          </Grid>
                          <Grid item xs={6}>
                            <FormControl size="small" fullWidth>
                              <InputLabel>Tự động làm mới (giây)</InputLabel>
                              <Select
                                label="Tự động làm mới (giây)"
                                value={config.refreshIntervalSeconds}
                                onChange={(e) =>
                                  setConfig({
                                    ...config,
                                    refreshIntervalSeconds: Number(e.target.value) || 60,
                                  })
                                }
                              >
                                <MenuItem value={30}>30 giây (Rất nhanh)</MenuItem>
                                <MenuItem value={60}>60 giây (Khuyên dùng)</MenuItem>
                                <MenuItem value={120}>120 giây (2 phút)</MenuItem>
                                <MenuItem value={300}>300 giây (5 phút)</MenuItem>
                              </Select>
                            </FormControl>
                          </Grid>
                        </Grid>

                        <Divider />

                        <Box>
                          <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                            Trạng thái KHÔNG tính KPI đường đua
                          </Typography>
                          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                            Mọi ý tưởng không nằm trong các trạng thái được tích dưới đây sẽ được tính là 1 bài đạt KPI.
                          </Typography>
                          <FormGroup row>
                            {Object.values(IdeaStatus).map((st) => (
                              <FormControlLabel
                                key={st}
                                sx={{ width: '48%' }}
                                control={
                                  <Checkbox
                                    size="small"
                                    checked={config.excludedKpiStatuses.includes(st)}
                                    onChange={() => toggleExcludedStatus(st)}
                                  />
                                }
                                label={
                                  <Typography variant="body2">
                                    {IdeaStatusLabels[st]}
                                  </Typography>
                                }
                              />
                            ))}
                          </FormGroup>
                        </Box>
                      </Box>
                    </Paper>
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                      <Paper variant="outlined" sx={{ p: 2.25, borderRadius: '10px' }}>
                        <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                          Cơ cấu tiền thưởng (VNĐ)
                        </Typography>
                        <Grid container spacing={1.5} sx={{ mt: 0.5 }}>
                          {(['month', 'quarter', 'year'] as const).map((period) => {
                            const label =
                              period === 'month' ? 'Tháng' : period === 'quarter' ? 'Quý' : 'Năm';
                            return (
                              <Grid item xs={12} key={period}>
                                <Typography variant="caption" fontWeight={700} color="primary">
                                  Đường đua {label}
                                </Typography>
                                <Grid container spacing={1} sx={{ mt: 0.25 }}>
                                  <Grid item xs={4}>
                                    <TextField
                                      size="small"
                                      type="number"
                                      label="Giải Tập thể"
                                      value={config.prizes[period].unit}
                                      onChange={(e) => updatePrize(period, 'unit', e.target.value)}
                                      helperText={fmtVnd(config.prizes[period].unit)}
                                      fullWidth
                                    />
                                  </Grid>
                                  <Grid item xs={4}>
                                    <TextField
                                      size="small"
                                      type="number"
                                      label="Giải Cá nhân"
                                      value={config.prizes[period].ind}
                                      onChange={(e) => updatePrize(period, 'ind', e.target.value)}
                                      helperText={fmtVnd(config.prizes[period].ind)}
                                      fullWidth
                                    />
                                  </Grid>
                                  <Grid item xs={4}>
                                    <TextField
                                      size="small"
                                      type="number"
                                      label="Sàn đồng hạng"
                                      value={config.prizes[period].indMin}
                                      onChange={(e) => updatePrize(period, 'indMin', e.target.value)}
                                      helperText={fmtVnd(config.prizes[period].indMin)}
                                      fullWidth
                                    />
                                  </Grid>
                                </Grid>
                              </Grid>
                            );
                          })}
                        </Grid>
                      </Paper>

                      <Paper variant="outlined" sx={{ p: 2.25, borderRadius: '10px' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                          <Typography variant="subtitle2" fontWeight={700}>
                            Bậc Hệ số quy mô theo Quân số
                          </Typography>
                          <Button
                            size="small"
                            startIcon={<AddIcon />}
                            onClick={() => {
                              const nextMax =
                                boundedTiers.length > 0
                                  ? Number(boundedTiers[boundedTiers.length - 1].maxHc || 0) + 10
                                  : 10;
                              const withoutNull = config.scaleTiers.filter((t) => t.maxHc !== null);
                              const fallback = config.scaleTiers.find((t) => t.maxHc === null) || {
                                maxHc: null,
                                factor: 1.0,
                              };
                              setConfig({
                                ...config,
                                scaleTiers: [...withoutNull, { maxHc: nextMax, factor: 0.95 }, fallback],
                              });
                            }}
                          >
                            Thêm bậc
                          </Button>
                        </Box>
                        <Table size="small">
                          <TableHead>
                            <TableRow>
                              <TableCell>Quân số tối đa (≤)</TableCell>
                              <TableCell>Hệ số</TableCell>
                              <TableCell width={48} />
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {boundedTiers.map((tier) => (
                              <TableRow key={tier.originalIndex}>
                                <TableCell>
                                  <TextField
                                    size="small"
                                    type="number"
                                    inputProps={{ min: 1 }}
                                    value={tier.maxHc ?? ''}
                                    onChange={(e) => {
                                      const val = Math.max(1, Number(e.target.value) || 1);
                                      const next = config.scaleTiers.map((t, i) =>
                                        i === tier.originalIndex ? { ...t, maxHc: val } : t
                                      );
                                      setConfig({ ...config, scaleTiers: next });
                                    }}
                                  />
                                </TableCell>
                                <TableCell>
                                  <TextField
                                    size="small"
                                    type="number"
                                    inputProps={{ step: 0.1, min: 0.1, max: 10 }}
                                    value={tier.factor}
                                    onChange={(e) => {
                                      const val = Math.max(0.01, Number(e.target.value) || 0.1);
                                      const next = config.scaleTiers.map((t, i) =>
                                        i === tier.originalIndex ? { ...t, factor: val } : t
                                      );
                                      setConfig({ ...config, scaleTiers: next });
                                    }}
                                  />
                                </TableCell>
                                <TableCell>
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() =>
                                      setConfig({
                                        ...config,
                                        scaleTiers: config.scaleTiers.filter(
                                          (_, i) => i !== tier.originalIndex
                                        ),
                                      })
                                    }
                                  >
                                    <DeleteIcon fontSize="small" />
                                  </IconButton>
                                </TableCell>
                              </TableRow>
                            ))}
                            {fallbackTierEntry && (
                              <TableRow>
                                <TableCell>
                                  <Typography variant="body2" color="text.secondary" fontWeight={600}>
                                    Trên tất cả bậc trên (mặc định)
                                  </Typography>
                                </TableCell>
                                <TableCell>
                                  <TextField
                                    size="small"
                                    type="number"
                                    inputProps={{ step: 0.1, min: 0.1, max: 10 }}
                                    value={fallbackTierEntry.factor}
                                    onChange={(e) => {
                                      const val = Math.max(0.01, Number(e.target.value) || 1.0);
                                      const next = config.scaleTiers.map((t, i) =>
                                        i === fallbackTierEntry.originalIndex ? { ...t, factor: val } : t
                                      );
                                      setConfig({ ...config, scaleTiers: next });
                                    }}
                                  />
                                </TableCell>
                                <TableCell />
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </Paper>
                    </Box>
                  </Grid>
                </Grid>
              )}

              {/* TAB 2: GỘP TÊN TÁC GIẢ */}
              {activeTab === 2 && (
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Typography variant="body2" color="text.secondary">
                      Khi cùng một cá nhân nộp bài dưới nhiều tên khác nhau (ví dụ viết tắt không có họ), hãy khai báo quy tắc gộp để hệ thống cộng dồn đúng điểm cá nhân.
                    </Typography>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={<AddIcon />}
                      onClick={() =>
                        setConfig({
                          ...config,
                          authorAliases: [...config.authorAliases, { from: '', to: '' }],
                        })
                      }
                      sx={{ whiteSpace: 'nowrap' }}
                    >
                      Thêm quy tắc gộp
                    </Button>
                  </Box>
                  <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: '10px' }}>
                    <Table size="small">
                      <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                        <TableRow>
                          <TableCell>Tên ghi lệch / viết tắt</TableCell>
                          <TableCell>Gộp thành tên chuẩn</TableCell>
                          <TableCell width={56} align="center">Xóa</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {config.authorAliases.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={3} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                              Chưa có quy tắc gộp tên tác giả nào
                            </TableCell>
                          </TableRow>
                        ) : (
                          config.authorAliases.map((alias, idx) => (
                            <TableRow key={idx}>
                              <TableCell>
                                <TextField
                                  size="small"
                                  fullWidth
                                  placeholder="VD: Tuấn Tú"
                                  value={alias.from}
                                  onChange={(e) => {
                                    const next = config.authorAliases.map((a, i) =>
                                      i === idx ? { ...a, from: e.target.value } : a
                                    );
                                    setConfig({ ...config, authorAliases: next });
                                  }}
                                />
                              </TableCell>
                              <TableCell>
                                <TextField
                                  size="small"
                                  fullWidth
                                  placeholder="VD: Nguyễn Tuấn Tú"
                                  value={alias.to}
                                  onChange={(e) => {
                                    const next = config.authorAliases.map((a, i) =>
                                      i === idx ? { ...a, to: e.target.value } : a
                                    );
                                    setConfig({ ...config, authorAliases: next });
                                  }}
                                />
                              </TableCell>
                              <TableCell align="center">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() =>
                                    setConfig({
                                      ...config,
                                      authorAliases: config.authorAliases.filter((_, i) => i !== idx),
                                    })
                                  }
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}

              {/* TAB 3: NGUỒN DỮ LIỆU */}
              {activeTab === 3 && (
                <Grid container spacing={2.5}>
                  <Grid item xs={12} md={7}>
                    <Paper variant="outlined" sx={{ p: 2.25, borderRadius: '10px' }}>
                      <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                        Chế độ lấy dữ liệu cho Đường đua (/race-view)
                      </Typography>
                      <RadioGroup
                        value={config.dataSource}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            dataSource: e.target.value as RaceConfigData['dataSource'],
                          })
                        }
                      >
                        <FormControlLabel
                          value="mongodb"
                          control={<Radio size="small" />}
                          label={
                            <Box>
                              <Typography variant="body2" fontWeight={600}>
                                MongoDB trực tiếp (Khuyên dùng)
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                Lấy dữ liệu trực tiếp từ Web, có bài mới hoặc duyệt trạng thái là lên Đường đua ngay.
                              </Typography>
                            </Box>
                          }
                          sx={{ mb: 1, alignItems: 'flex-start' }}
                        />
                        <FormControlLabel
                          value="auto"
                          control={<Radio size="small" />}
                          label={
                            <Box>
                              <Typography variant="body2" fontWeight={600}>
                                Tự động (Ưu tiên Google Sheet nếu có link, lỗi tự chuyển về MongoDB)
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                Phù hợp khi môi trường Production không cấu hình Sheet (sẽ dùng MongoDB), còn local có thể test qua link Sheet.
                              </Typography>
                            </Box>
                          }
                          sx={{ mb: 1, alignItems: 'flex-start' }}
                        />
                        <FormControlLabel
                          value="gsheet"
                          control={<Radio size="small" />}
                          label={
                            <Box>
                              <Typography variant="body2" fontWeight={600}>
                                Google Sheet CSV (Có tự động dự phòng MongoDB)
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                Đọc từ Google Sheet công khai; nếu Google Sheet lỗi kết nối, backend vẫn tự chuyển sang MongoDB.
                              </Typography>
                            </Box>
                          }
                          sx={{ alignItems: 'flex-start' }}
                        />
                      </RadioGroup>

                      {(config.dataSource === 'auto' || config.dataSource === 'gsheet') && (
                        <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                          <TextField
                            size="small"
                            label="Link Google Sheet CSV công khai (tùy chọn, ghi đè .env)"
                            placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?gid=...&single=true&output=csv"
                            value={config.gsheetCsvUrl}
                            onChange={(e) => setConfig({ ...config, gsheetCsvUrl: e.target.value })}
                            helperText="Để trống sẽ dùng biến RACE_GSHEET_CSV_URL trong .env (nếu có). Chỉ chấp nhận link https://docs.google.com/..."
                            fullWidth
                          />
                          <TextField
                            size="small"
                            type="number"
                            label="Thời gian cache Google Sheet trên RAM (giây)"
                            inputProps={{ min: 10, max: 3600 }}
                            value={config.gsheetCacheTtlSeconds}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                gsheetCacheTtlSeconds: Math.min(
                                  3600,
                                  Math.max(10, Number(e.target.value) || 120)
                                ),
                              })
                            }
                            sx={{ maxWidth: 280 }}
                          />
                        </Box>
                      )}
                    </Paper>
                  </Grid>

                  <Grid item xs={12} md={5}>
                    <Paper variant="outlined" sx={{ p: 2.25, borderRadius: '10px', bgcolor: '#F8FAFC' }}>
                      <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                        Chẩn đoán dữ liệu hiện tại
                      </Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 1 }}>
                        <Typography variant="body2">
                          Tổng ý tưởng trong MongoDB:{' '}
                          <strong>{diagnostics?.totalMongoIdeas ?? 0} bài</strong>
                        </Typography>
                        <Typography variant="body2">
                          Biến môi trường Sheet (.env):{' '}
                          <strong>
                            {diagnostics?.envGsheetConfigured ? 'Đang cấu hình link' : 'Chưa cấu hình (dùng MongoDB)'}
                          </strong>
                        </Typography>
                        <Typography variant="body2">
                          Đơn vị chưa gộp KPI:{' '}
                          <strong>{diagnostics?.unmappedDepartments.length ?? 0} đơn vị</strong>
                        </Typography>
                        {config.updatedAt && (
                          <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
                            Lần lưu gần nhất: {new Date(config.updatedAt).toLocaleString('vi-VN')}
                            {config.updatedBy ? ` bởi ${config.updatedBy}` : ''}
                          </Typography>
                        )}
                      </Box>
                    </Paper>
                  </Grid>
                </Grid>
              )}
            </>
          )}
        </Box>
      </DialogContent>

      <DialogActions
        sx={{
          px: 3,
          py: 2,
          borderTop: '1px solid #E2E8F0',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Button
          variant="outlined"
          color="warning"
          startIcon={<ResetIcon />}
          onClick={handleReset}
          disabled={loading || saving || resetting}
        >
          {resetting ? 'Đang khôi phục...' : 'Khôi phục mặc định CT.QĐ.01'}
        </Button>

        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="outlined" onClick={onClose} disabled={saving || resetting}>
            Đóng
          </Button>
          <Button
            variant="contained"
            startIcon={<SaveIcon />}
            onClick={handleSave}
            disabled={loading || !config || saving || resetting}
          >
            {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
          </Button>
        </Box>
      </DialogActions>
    </Dialog>
  );
};

export default RaceConfigDialog;
