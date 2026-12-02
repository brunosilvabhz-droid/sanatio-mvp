import AirlineSeatFlatIcon from '@mui/icons-material/AirlineSeatFlat';
import BiotechIcon from '@mui/icons-material/Biotech';
import MedicationIcon from '@mui/icons-material/Medication';
import MasksIcon from '@mui/icons-material/Masks';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import PriorityHighIcon from '@mui/icons-material/PriorityHigh';
import SickIcon from '@mui/icons-material/Sick';
import { Alert as MuiAlert, Box, Button, Chip, Grid, LinearProgress, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import MetricCard from '../../components/MetricCard';
import PageHeader from '../../components/PageHeader';
import { Alert, Patient } from '../../types';

const metrics = [
  { key: 'monitored_patients', label: 'Pacientes monitorados', color: '#007f89', icon: <SickIcon /> },
  { key: 'open_alerts', label: 'Alertas abertos', color: '#0b79a4', icon: <NotificationsActiveIcon /> },
  { key: 'critical_alerts', label: 'Alertas críticos', color: '#b42318', icon: <PriorityHighIcon /> },
  { key: 'high_risk_patients', label: 'Pacientes alto risco', color: '#c2410c', icon: <AirlineSeatFlatIcon /> },
  { key: 'positive_cultures', label: 'Culturas positivas', color: '#6f42c1', icon: <BiotechIcon /> },
  { key: 'prolonged_antimicrobials', label: 'Antimicrobianos prolongados', color: '#027a48', icon: <MedicationIcon /> },
  { key: 'active_isolations', label: 'Pacientes em isolamento', color: '#7c3aed', icon: <MasksIcon /> }
];

type IsolationMapItem = {
  cd_atendimento: string;
  cd_paciente: string;
  unidade?: string;
  leito?: string;
  isolamento: string;
  inicio: string;
};

type DeviceUsage = {
  periodo: string;
  totais: { cvc_dia: number; vm_dia: number; svd_dia: number };
  por_unidade: { unidade: string; cvc_dia: number; vm_dia: number; svd_dia: number }[];
};

const riskColors = {
  baixo: '#027a48',
  medio: '#b54708',
  alto: '#b42318'
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [patients, setPatients] = useState<Patient[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loadError, setLoadError] = useState('');
  const [isolationMap, setIsolationMap] = useState<IsolationMapItem[]>([]);
  const [deviceUsage, setDeviceUsage] = useState<DeviceUsage | null>(null);

  async function load() {
    setLoadError('');
    const [summaryResponse, patientsResponse, alertsResponse, isolationResponse, deviceResponse] = await Promise.allSettled([
      api.get('/dashboard/summary'),
      api.get('/patients'),
      api.get('/alerts', { params: { internados: true } }),
      api.get('/dashboard/isolation-map'),
      api.get('/epidemiology/device-usage')
    ]);

    if (summaryResponse.status === 'fulfilled') setSummary(summaryResponse.value.data);
    if (patientsResponse.status === 'fulfilled') setPatients(patientsResponse.value.data);
    if (alertsResponse.status === 'fulfilled') setAlerts(alertsResponse.value.data);
    if (isolationResponse.status === 'fulfilled') setIsolationMap(isolationResponse.value.data);
    if (deviceResponse.status === 'fulfilled') setDeviceUsage(deviceResponse.value.data);
    if ([summaryResponse, patientsResponse, alertsResponse, isolationResponse, deviceResponse].some((response) => response.status === 'rejected')) {
      setLoadError('Alguns indicadores não foram carregados. Verifique se o backend está ativo e se o token de login ainda é válido.');
    }
  }

  useEffect(() => {
    load();
    const controller = new AbortController();
    let refreshing = false;
    const interval = window.setInterval(async () => {
      if (refreshing || document.hidden) return;
      refreshing = true;
      try {
        const { data } = await api.get<IsolationMapItem[]>('/dashboard/isolation-map', { signal: controller.signal });
        if (!controller.signal.aborted) setIsolationMap(data);
      } catch {
        // Keep the last successful map until the next refresh.
      } finally {
        refreshing = false;
      }
    }, 60_000);
    return () => {
      window.clearInterval(interval);
      controller.abort();
    };
  }, []);

  const riskData = useMemo(() => {
    const total = patients.length || 1;
    return (['alto', 'medio', 'baixo'] as const).map((risk) => {
      const value = patients.filter((patient) => patient.status_risco === risk).length;
      return { label: risk, value, percent: Math.round((value / total) * 100), color: riskColors[risk] };
    });
  }, [patients]);

  const alertStatusData = useMemo(() => {
    const statuses = ['ABERTO', 'EM_ANALISE', 'RESOLVIDO', 'IGNORADO'];
    return statuses.map((status) => ({ label: status, value: alerts.filter((alert) => alert.status === status).length }));
  }, [alerts]);

  const alertSeverityData = useMemo(() => {
    const high = alerts.filter((alert) => alert.severity === 'ALTA').length;
    const medium = alerts.filter((alert) => alert.severity === 'MEDIA').length;
    return [
      { label: 'ALTA', value: high, color: '#b42318' },
      { label: 'MÉDIA', value: medium, color: '#b54708' }
    ];
  }, [alerts]);

  const unitData = useMemo(() => {
    const counts = patients.reduce<Record<string, number>>((acc, patient) => {
      acc[patient.ds_unidade] = (acc[patient.ds_unidade] || 0) + 1;
      return acc;
    }, {});
    return Object.entries(counts)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [patients]);

  return (
    <Stack spacing={3}>
      <PageHeader
        eyebrow="Visão operacional"
        title="Dashboard"
        subtitle="Indicadores assistenciais atualizados a partir dos dados enviados pelo servidor do hospital ao SANATIO."
      />

      {loadError && <MuiAlert severity="warning">{loadError}</MuiAlert>}

      <Grid container spacing={2}>
        {metrics.map((metric) => (
          <Grid item xs={12} sm={6} lg={4} key={metric.key}>
            <MetricCard label={metric.label} value={summary[metric.key] ?? 0} color={metric.color} icon={metric.icon} />
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12}>
          <Paper sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={1} sx={{ mb: 2 }}>
              <Box>
                <Typography variant="h6" fontWeight={800}>Mapa de isolamentos ativos</Typography>
                <Typography variant="body2" color="text.secondary">Pacientes que exigem atenção imediata da equipe assistencial.</Typography>
              </Box>
              <Chip icon={<MasksIcon />} label={`${isolationMap.length} precaução(ões) ativa(s)`} color={isolationMap.length ? 'warning' : 'default'} />
            </Stack>
            {isolationMap.length ? (
              <Table size="small">
                <TableHead><TableRow><TableCell>Unidade</TableCell><TableCell>Leito</TableCell><TableCell>Paciente</TableCell><TableCell>Precaução</TableCell><TableCell>Início</TableCell><TableCell /></TableRow></TableHead>
                <TableBody>
                  {isolationMap.map((item) => (
                    <TableRow key={`${item.cd_atendimento}-${item.isolamento}`} hover>
                      <TableCell>{item.unidade || '-'}</TableCell><TableCell>{item.leito || '-'}</TableCell>
                      <TableCell>ID {item.cd_paciente}</TableCell><TableCell>{item.isolamento}</TableCell>
                      <TableCell>{new Date(item.inicio).toLocaleDateString('pt-BR')}</TableCell>
                      <TableCell align="right"><Button size="small" onClick={() => navigate(`/patients/${item.cd_atendimento}`)}>Abrir</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <Typography color="text.secondary">Nenhum isolamento ativo recebido na integração.</Typography>}
          </Paper>
        </Grid>

        <Grid item xs={12}>
          <Paper sx={{ p: 2.5 }}>
            <Typography variant="h6" fontWeight={800}>Uso de dispositivos invasivos no mês</Typography>
            <Typography variant="body2" color="text.secondary">Consolidado automático para substituir a contagem manual de CVC, ventilação mecânica e sonda vesical.</Typography>
            <Grid container spacing={2} sx={{ mt: 0.5 }}>
              {[['CVC-dia', deviceUsage?.totais.cvc_dia || 0], ['VM-dia', deviceUsage?.totais.vm_dia || 0], ['SVD-dia', deviceUsage?.totais.svd_dia || 0]].map(([label, value]) => (
                <Grid item xs={12} sm={4} key={String(label)}><Paper variant="outlined" sx={{ p: 2 }}><Typography color="text.secondary">{label}</Typography><Typography variant="h4" fontWeight={800}>{value}</Typography></Paper></Grid>
              ))}
            </Grid>
          </Paper>
        </Grid>

        <Grid item xs={12} lg={5}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Typography variant="h6" fontWeight={800}>
              Distribuição de risco
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Priorização clínica dos pacientes recebidos na integração.
            </Typography>
            <Stack spacing={2.25} sx={{ mt: 2.5 }}>
              {riskData.map((item) => (
                <Box key={item.label}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                    <Typography sx={{ textTransform: 'capitalize', fontWeight: 700 }}>{item.label}</Typography>
                    <Typography color="text.secondary">
                      {item.value} pacientes · {item.percent}%
                    </Typography>
                  </Stack>
                  <LinearProgress
                    variant="determinate"
                    value={item.percent}
                    sx={{
                      height: 10,
                      borderRadius: 5,
                      bgcolor: '#e7ecef',
                      '& .MuiLinearProgress-bar': { bgcolor: item.color, borderRadius: 5 }
                    }}
                  />
                </Box>
              ))}
            </Stack>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6} lg={3.5}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Typography variant="h6" fontWeight={800}>
              Severidade dos alertas
            </Typography>
            <DonutChart data={alertSeverityData} totalLabel={`${alerts.length} alertas`} />
          </Paper>
        </Grid>

        <Grid item xs={12} md={6} lg={3.5}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Typography variant="h6" fontWeight={800}>
              Status dos alertas
            </Typography>
            <Stack spacing={1.5} sx={{ mt: 2 }}>
              {alertStatusData.map((item) => (
                <MetricBar key={item.label} label={item.label} value={item.value} max={Math.max(...alertStatusData.map((status) => status.value), 1)} />
              ))}
            </Stack>
          </Paper>
        </Grid>

        <Grid item xs={12}>
          <Paper sx={{ p: 2.5 }}>
            <Typography variant="h6" fontWeight={800}>
              Pacientes por unidade
            </Typography>
            <Stack spacing={1.5} sx={{ mt: 2 }}>
              {unitData.length ? (
                unitData.map((item) => <MetricBar key={item.label} label={item.label} value={item.value} max={Math.max(...unitData.map((unit) => unit.value), 1)} />)
              ) : (
                <Typography color="text.secondary">Nenhum paciente recebido na integração até o momento.</Typography>
              )}
            </Stack>
          </Paper>
        </Grid>
      </Grid>
    </Stack>
  );
}

function MetricBar({ label, value, max }: { label: string; value: number; max: number }) {
  const percent = max ? Math.round((value / max) * 100) : 0;

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.75 }}>
        <Typography fontWeight={700}>{label}</Typography>
        <Typography color="text.secondary">{value}</Typography>
      </Stack>
      <Box sx={{ height: 10, bgcolor: '#e7ecef', borderRadius: 5, overflow: 'hidden' }}>
        <Box sx={{ width: `${percent}%`, height: '100%', bgcolor: 'primary.main', borderRadius: 5 }} />
      </Box>
    </Box>
  );
}

function DonutChart({ data, totalLabel }: { data: { label: string; value: number; color: string }[]; totalLabel: string }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  let offset = 25;

  return (
    <Stack direction="row" alignItems="center" spacing={2} sx={{ mt: 2 }}>
      <Box sx={{ position: 'relative', width: 144, height: 144, flex: '0 0 auto' }}>
        <svg viewBox="0 0 42 42" width="144" height="144" aria-label="Severidade dos alertas">
          <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e7ecef" strokeWidth="7" />
          {total > 0 &&
            data.map((item) => {
              const length = (item.value / total) * 100;
              const segment = (
                <circle
                  key={item.label}
                  cx="21"
                  cy="21"
                  r="15.915"
                  fill="transparent"
                  stroke={item.color}
                  strokeWidth="7"
                  strokeDasharray={`${length} ${100 - length}`}
                  strokeDashoffset={offset}
                  strokeLinecap="round"
                />
              );
              offset -= length;
              return segment;
            })}
        </svg>
        <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <Typography fontWeight={800}>{total}</Typography>
        </Box>
      </Box>
      <Stack spacing={1}>
        <Typography color="text.secondary">{totalLabel}</Typography>
        {data.map((item) => (
          <Stack key={item.label} direction="row" spacing={1} alignItems="center">
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: item.color }} />
            <Typography>
              {item.label}: {item.value}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}
