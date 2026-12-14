import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AssignmentIcon from '@mui/icons-material/Assignment';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import SendIcon from '@mui/icons-material/Send';
import {
  Alert as MuiAlert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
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
  Typography
} from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import InterventionDialog from '../../components/InterventionDialog';
import PageHeader from '../../components/PageHeader';
import PatientName from '../../components/PatientName';
import { LabPdfResult } from '../LabPdfImport/LabPdfImport';
import { RiskChip, SeverityChip } from '../../components/StatusChip';
import { Alert, Antimicrobial, Culture, Infection, InvasiveProcedure, Isolation, Patient, TimelineEvent, User } from '../../types';

type Detail = {
  patient: Patient;
  antimicrobials: Antimicrobial[];
  cultures: Culture[];
  invasive_procedures: InvasiveProcedure[];
  isolations: Isolation[];
};

type SurgerySuggestion = {
  id: number;
  notice: string;
  attendance?: string | null;
  procedure?: string | null;
  started_at: string;
  principal: boolean;
  unit?: string | null;
  contamination?: string | null;
};

type AttendanceHistory = {
  patient: Patient;
  summary: {
    alerts: number;
    open_alerts: number;
    interventions: number;
    antimicrobial_audits: number;
    invasive_procedures: number;
    antimicrobials: number;
    bed_movements: number;
    infections: number;
  };
};

type PatientHistory = {
  cd_paciente: string;
  attendances: AttendanceHistory[];
};

export default function PatientDetail() {
  const { cdAtendimento } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(() => searchParams.get('tab') === 'infections' ? 5 : 0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [history, setHistory] = useState<PatientHistory | null>(null);
  const [selectedAttendance, setSelectedAttendance] = useState('');
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [labResults, setLabResults] = useState<LabPdfResult[]>([]);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const [interventionOpen, setInterventionOpen] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [infections, setInfections] = useState<Infection[]>([]);
  const [infectionOpen, setInfectionOpen] = useState(false);
  const [editingInfection, setEditingInfection] = useState<Infection | null>(null);
  const [infectionError, setInfectionError] = useState('');
  const [infectionForm, setInfectionForm] = useState(emptyInfectionForm());
  const [surgeryId, setSurgeryId] = useState('');
  const [surgeryOptions, setSurgeryOptions] = useState<SurgerySuggestion[]>([]);
  const [surgeryState, setSurgeryState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const currentUser = useMemo(() => {
    try { return JSON.parse(localStorage.getItem('sanatio_user') || 'null') as User | null; } catch { return null; }
  }, []);
  const canEditInfections = ['ADMIN', 'SCIH', 'INFECTO'].includes(currentUser?.role?.name || '');
  const infectionAttendance = detail?.patient.cd_atendimento;

  useEffect(() => {
    setSurgeryOptions([]);
    setSurgeryState('idle');
    if (!infectionOpen || infectionForm.topografia !== 'ISC' || !infectionAttendance || !infectionForm.data_diagnostico) return;
    const controller = new AbortController();
    setSurgeryState('loading');
    api.get<SurgerySuggestion[]>(`/patients/${infectionAttendance}/surgery-suggestions`, {
      params: { diagnosis: new Date(infectionForm.data_diagnostico).toISOString() },
      signal: controller.signal
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      setSurgeryOptions(data);
      setSurgeryState('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setSurgeryState('error');
    });
    return () => controller.abort();
  }, [infectionOpen, infectionAttendance, infectionForm.topografia, infectionForm.data_diagnostico]);

  async function loadHistory() {
    if (!cdAtendimento) return;
    setLoadError('');
    setDetail(null);
    setHistory(null);
    setSelectedAttendance('');
    try {
      const { data } = await api.get(`/patients/${cdAtendimento}/history`);
      setHistory(data);
      const requestedAttendance = data.attendances?.find((item: AttendanceHistory) => item.patient.cd_atendimento === cdAtendimento)?.patient?.cd_atendimento;
      const firstAttendance = data.attendances?.[0]?.patient?.cd_atendimento || '';
      setSelectedAttendance(requestedAttendance || firstAttendance);
      if (!firstAttendance) setDetail(null);
    } catch {
      try {
        const { data } = await api.get(`/patients/${cdAtendimento}`);
        setHistory({
          cd_paciente: data.patient.cd_paciente,
          attendances: [{
            patient: data.patient,
            summary: {
              alerts: 0,
              open_alerts: 0,
              interventions: 0,
              antimicrobial_audits: 0,
              invasive_procedures: data.invasive_procedures?.length || 0,
              antimicrobials: data.antimicrobials?.length || 0,
              bed_movements: 0,
              infections: 0
            }
          }]
        });
        setSelectedAttendance(data.patient.cd_atendimento);
        setDetail(data);
      } catch {
        setLoadError('Nao foi possivel carregar o detalhe do paciente.');
      }
    }
  }

  async function loadAttendance(attendance: string) {
    if (!attendance || !history) return;
    const selected = history.attendances.find((item) => item.patient.cd_atendimento === attendance);
    if (!selected) return;

    setDetail({ patient: selected.patient, antimicrobials: [], cultures: [], invasive_procedures: [], isolations: [] });

    const [antimicrobials, cultures, invasiveProcedures, isolations, alertsResponse, timelineResponse, labResponse, infectionsResponse] = await Promise.allSettled([
      api.get(`/patients/${attendance}/antimicrobials`),
      api.get(`/patients/${attendance}/cultures`),
      api.get(`/patients/${attendance}/invasive-procedures`),
      api.get(`/patients/${attendance}/isolations`),
      api.get(`/patients/${attendance}/alerts`),
      api.get(`/patients/${attendance}/timeline`),
      api.get(`/lab-pdf/patients/${attendance}/results`),
      api.get(`/patients/${attendance}/infections`)
    ]);

    setDetail({
      patient: selected.patient,
      antimicrobials: antimicrobials.status === 'fulfilled' ? antimicrobials.value.data : [],
      cultures: cultures.status === 'fulfilled' ? cultures.value.data : [],
      invasive_procedures: invasiveProcedures.status === 'fulfilled' ? invasiveProcedures.value.data : [],
      isolations: isolations.status === 'fulfilled' ? isolations.value.data : []
    });
    setAlerts(alertsResponse.status === 'fulfilled' ? alertsResponse.value.data : []);
    setTimeline(timelineResponse.status === 'fulfilled' ? timelineResponse.value.data : []);
    setLabResults(labResponse.status === 'fulfilled' ? labResponse.value.data : []);
    setInfections(infectionsResponse.status === 'fulfilled' ? infectionsResponse.value.data : []);
  }

  useEffect(() => {
    loadHistory();
  }, [cdAtendimento]);

  useEffect(() => {
    if (selectedAttendance) loadAttendance(selectedAttendance);
  }, [selectedAttendance, history]);

  async function saveNote() {
    if (!detail || !note.trim()) return;
    await api.post(`/patients/${detail.patient.cd_atendimento}/timeline-notes`, { cd_paciente: detail.patient.cd_paciente, note, note_type: 'EVOLUCAO' });
    setNote('');
    setNoteOpen(false);
    await loadAttendance(detail.patient.cd_atendimento);
  }

  function openInfection(item?: Infection) {
    setSurgeryId(item?.surgery_item_id ? String(item.surgery_item_id) : '');
    setEditingInfection(item || null);
    setInfectionError('');
    setInfectionForm(item ? {
      classificacao: item.classificacao,
      topografia: item.topografia,
      situacao: item.situacao,
      data_diagnostico: toLocalInput(item.data_diagnostico),
      tipo_dispositivo: item.tipo_dispositivo || '',
      procedimento_invasivo_id: item.procedimento_invasivo_id ? String(item.procedimento_invasivo_id) : '',
      microorganismo: item.microorganismo || '',
      observacao: item.observacao || ''
    } : emptyInfectionForm());
    setInfectionOpen(true);
  }

  async function saveInfection() {
    if (!detail) return;
    setInfectionError('');
    const payload = {
      ...infectionForm,
      surgery_item_id: infectionForm.topografia === 'ISC' && surgeryId ? Number(surgeryId) : null,
      data_diagnostico: new Date(infectionForm.data_diagnostico).toISOString(),
      tipo_dispositivo: infectionForm.tipo_dispositivo || null,
      procedimento_invasivo_id: infectionForm.procedimento_invasivo_id ? Number(infectionForm.procedimento_invasivo_id) : null,
      microorganismo: infectionForm.microorganismo.trim() || null,
      observacao: infectionForm.observacao.trim() || null
    };
    try {
      if (editingInfection) await api.patch(`/patients/${p.cd_atendimento}/infections/${editingInfection.id}`, payload);
      else await api.post(`/patients/${p.cd_atendimento}/infections`, payload);
      setInfectionOpen(false);
      await loadHistory();
    } catch (error: any) {
      const detail = error?.response?.data?.detail;
      setInfectionError(typeof detail === 'string' ? detail : 'Não foi possível salvar o registro.');
    }
  }

  const selectedSummary = useMemo(() => {
    if (!detail) return null;
    return history?.attendances.find((item) => item.patient.cd_atendimento === detail.patient.cd_atendimento)?.summary || null;
  }, [detail, history]);
  const microorganisms = useMemo(
    () => Array.from(new Set((detail?.cultures || []).map((item) => item.ds_microorganismo?.trim()).filter(Boolean))) as string[],
    [detail]
  );

  if (!detail) return <Typography>{loadError || 'Carregando...'}</Typography>;

  const p = detail.patient;
  const riskReason = p.risk_reasons?.length ? p.risk_reasons.join(', ') : `Risco ${p.status_risco}`;

  return (
    <Stack spacing={2.5}>
      <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/patients')} sx={{ alignSelf: 'flex-start' }}>
        Voltar
      </Button>

      <PageHeader
        eyebrow="Detalhe assistencial"
        title=""
        subtitle={`Paciente ${p.cd_paciente} · Atendimento ${p.cd_atendimento}`}
        chips={
          <>
            <RiskChip value={p.status_risco} />
            <Chip size="small" label={p.active === false ? 'Internação inativa' : 'Internação ativa'} color={p.active === false ? 'default' : 'success'} />
            <Chip size="small" label={`${p.dias_internacao} dias`} />
          </>
        }
        actions={
          <>
            <Button startIcon={<AssignmentIcon />} variant="outlined" onClick={() => setNoteOpen(true)}>
              Evoluir
            </Button>
            <Button startIcon={<SendIcon />} variant="contained" onClick={() => setInterventionOpen(true)}>
              Solicitar intervenção
            </Button>
          </>
        }
      />

      <Paper sx={{ p: 2.5 }}>
        <Stack direction={{ xs: 'column', lg: 'row' }} justifyContent="space-between" gap={2.5}>
          <Box>
            <Box sx={{ '& .MuiTypography-body1': { fontSize: '2rem', fontWeight: 800, lineHeight: 1.15 } }}>
              <PatientName cdPaciente={p.cd_paciente} cdAtendimento={p.cd_atendimento} fallbackName={p.nm_paciente} />
            </Box>
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              Motivo do risco: <Box component="span" sx={{ color: p.status_risco === 'alto' ? 'error.main' : 'text.secondary', fontWeight: 700 }}>{riskReason}</Box>
            </Typography>
          </Box>
          <Grid container spacing={1.25} sx={{ maxWidth: { lg: 640 } }}>
            <SummaryChip label="Alertas" value={selectedSummary?.alerts || 0} />
            <SummaryChip label="Abertos" value={selectedSummary?.open_alerts || 0} color={(selectedSummary?.open_alerts || 0) > 0 ? 'warning' : 'default'} />
            <SummaryChip label="Intervenções" value={selectedSummary?.interventions || 0} />
            <SummaryChip label="Auditorias ATB" value={selectedSummary?.antimicrobial_audits || 0} />
            <SummaryChip label="Antimicrobianos" value={selectedSummary?.antimicrobials || 0} />
            <SummaryChip label="Infecções" value={selectedSummary?.infections || 0} />
            <SummaryChip label="Mov. leito" value={selectedSummary?.bed_movements || 0} />
          </Grid>
        </Stack>
      </Paper>

      {history && history.attendances.length > 1 && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
            Atendimentos do paciente
          </Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {history.attendances.map((item) => (
              <Button
                key={item.patient.cd_atendimento}
                variant={item.patient.cd_atendimento === p.cd_atendimento ? 'contained' : 'outlined'}
                onClick={() => setSelectedAttendance(item.patient.cd_atendimento)}
              >
                {item.patient.cd_atendimento} · {item.patient.active === false ? 'Inativo' : 'Ativo'}
              </Button>
            ))}
          </Stack>
        </Paper>
      )}

      <Paper>
        <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable">
          <Tab label="Resumo" />
          <Tab label="Antimicrobianos" />
          <Tab label="Culturas" />
          <Tab label="Procedimentos invasivos" />
          <Tab label="Isolamentos" />
          <Tab label="Infecções" />
          <Tab label="Alertas" />
          <Tab label="Linha do tempo" />
        </Tabs>
        <Box sx={{ p: 2 }}>
          {tab === 0 && (
            <Grid container spacing={2}>
              <Info label="Idade" value={`${p.idade} anos`} />
              <Info label="Sexo" value={p.tp_sexo} />
              <Info label="Internação" value={new Date(p.dt_atendimento).toLocaleDateString()} />
              <Info label="Alta/encerramento" value={p.discharged_at ? new Date(p.discharged_at).toLocaleDateString() : '-'} />
              <Info label="Unidade atual" value={p.ds_unidade} />
              <Info label="Leito" value={p.ds_leito} />
              <Info label="Médico responsável" value={p.nm_prestador} />
              <Info label="Convênio" value={p.nm_convenio} />
            </Grid>
          )}
          {tab === 1 && <SimpleRows rows={detail.antimicrobials} columns={['ds_antimicrobiano', 'ds_principio_ativo', 'dt_aplicacao', 'dt_inicio', 'dt_fim', 'dias_uso', 'sn_ativo', 'ds_dose', 'ds_via', 'ds_frequencia']} />}
          {tab === 2 && <Stack spacing={2}>
            <Typography variant="subtitle2">Culturas recebidas do SOUL</Typography>
            <SimpleRows rows={detail.cultures} columns={['ds_exame', 'ds_material', 'dt_coleta', 'dt_resultado', 'ds_resultado', 'ds_microorganismo', 'sn_positivo']} />
            <Typography variant="subtitle2">Resultados do PDF do laboratório</Typography>
            <SimpleRows rows={labResults} columns={['os_pedido', 'data_coleta', 'data_resultado', 'exame_amostra', 'resultado', 'situacao']} />
          </Stack>}
          {tab === 3 && <SimpleRows rows={detail.invasive_procedures} columns={['ds_procedimento', 'dt_inicio', 'dt_fim', 'dias_permanencia', 'sn_ativo', 'ds_local_instalacao']} />}
          {tab === 4 && <SimpleRows rows={detail.isolations} columns={['ds_isolamento', 'dt_inicio', 'dt_fim', 'sn_ativo']} />}
          {tab === 5 && <InfectionsPanel items={infections} canEdit={canEditInfections} onAdd={() => openInfection()} onEdit={openInfection} />}
          {tab === 6 && <AlertsTable alerts={alerts} />}
          {tab === 7 && <Timeline events={timeline} />}
        </Box>
      </Paper>

      <Dialog open={noteOpen} onClose={() => setNoteOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Evoluir paciente</DialogTitle>
        <DialogContent>
          <TextField sx={{ mt: 1 }} label="Evolução SCIH" value={note} onChange={(event) => setNote(event.target.value)} multiline minRows={5} fullWidth />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNoteOpen(false)}>Cancelar</Button>
          <Button variant="contained" onClick={saveNote}>Salvar evolução</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={infectionOpen} onClose={() => setInfectionOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editingInfection ? 'Editar infecção' : 'Registrar infecção'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            {infectionError && <Grid item xs={12}><MuiAlert severity="error">{infectionError}</MuiAlert></Grid>}
            <Grid item xs={12} md={4}><TextField select fullWidth label="Classificação" value={infectionForm.classificacao} onChange={(e) => setInfectionForm({ ...infectionForm, classificacao: e.target.value })}>{classificationOptions.map(option)}</TextField></Grid>
            <Grid item xs={12} md={4}><TextField select fullWidth label="Topografia" value={infectionForm.topografia} onChange={(e) => {
              const topografia = e.target.value;
              setInfectionForm({ ...infectionForm, topografia, tipo_dispositivo: deviceByTopography[topografia] || infectionForm.tipo_dispositivo });
            }}>{topographyOptions.map(option)}</TextField></Grid>
            <Grid item xs={12} md={4}><TextField select fullWidth label="Situação" value={infectionForm.situacao} onChange={(e) => setInfectionForm({ ...infectionForm, situacao: e.target.value })}>{statusOptions.map(option)}</TextField></Grid>
            <Grid item xs={12} md={4}><TextField fullWidth type="datetime-local" label="Data do diagnóstico" InputLabelProps={{ shrink: true }} value={infectionForm.data_diagnostico} onChange={(e) => setInfectionForm({ ...infectionForm, data_diagnostico: e.target.value })} /></Grid>
            <Grid item xs={12} md={4}><TextField select fullWidth label="Dispositivo associado" value={infectionForm.tipo_dispositivo} onChange={(e) => setInfectionForm({ ...infectionForm, tipo_dispositivo: e.target.value })} disabled={Boolean(deviceByTopography[infectionForm.topografia])}><MenuItem value="">Não se aplica</MenuItem>{deviceOptions.map(option)}</TextField></Grid>
            <Grid item xs={12} md={4}><TextField select fullWidth label="Procedimento invasivo" value={infectionForm.procedimento_invasivo_id} onChange={(e) => setInfectionForm({ ...infectionForm, procedimento_invasivo_id: e.target.value })}><MenuItem value="">Nenhum vínculo</MenuItem>{detail.invasive_procedures.map((item) => <MenuItem key={item.id} value={item.id}>{item.ds_procedimento} - {new Date(item.dt_inicio).toLocaleDateString()}</MenuItem>)}</TextField></Grid>
            <Grid item xs={12} md={6}><TextField fullWidth label="Microrganismo" value={infectionForm.microorganismo} onChange={(e) => setInfectionForm({ ...infectionForm, microorganismo: e.target.value })} helperText="Pode ser selecionado a partir das culturas ou informado manualmente" select={microorganisms.length > 0}><MenuItem value="">Não informado</MenuItem>{microorganisms.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}</TextField></Grid>
            <Grid item xs={12}><TextField fullWidth multiline minRows={3} label="Observação clínica" value={infectionForm.observacao} onChange={(e) => setInfectionForm({ ...infectionForm, observacao: e.target.value })} /></Grid>
            {infectionForm.topografia === 'ISC' && <Grid item xs={12}>
              <TextField select fullWidth label="Cirurgia associada" value={surgeryId}
                onChange={(event) => setSurgeryId(event.target.value)}
                helperText={surgeryState === 'loading' ? 'Buscando cirurgias...' : surgeryState === 'error' ? 'Não foi possível buscar as cirurgias.' : surgeryState === 'ready' && !surgeryOptions.length ? 'Nenhuma cirurgia anterior encontrada nos últimos 365 dias.' : undefined}>
                <MenuItem value="">Sem associação</MenuItem>
                {surgeryId && !surgeryOptions.some((item) => String(item.id) === surgeryId) &&
                  <MenuItem value={surgeryId}>{editingInfection?.surgery_procedure || 'Cirurgia selecionada'}</MenuItem>}
                {surgeryOptions.map((item) => <MenuItem key={item.id} value={String(item.id)} sx={{ whiteSpace: 'normal' }}>
                  {item.procedure || 'Procedimento sem descrição'} · {new Date(item.started_at).toLocaleDateString('pt-BR')} · Aviso {item.notice}
                  {item.attendance ? ` · Atendimento ${item.attendance}` : ''}
                  {` · ${Math.max(0, Math.floor((new Date(infectionForm.data_diagnostico).getTime() - new Date(item.started_at).getTime()) / 86_400_000))} d antes`}
                  {item.principal ? ' · Principal' : ''}{item.unit ? ` · ${item.unit}` : ''}
                  {item.contamination ? ` · ${item.contamination.replace(/_/g, ' ').toLowerCase()}` : ''}
                </MenuItem>)}
              </TextField>
              {editingInfection?.surgery_item_id && editingInfection.surgery_linked_at && <Typography variant="caption" color="text.secondary">
                Vínculo confirmado por {editingInfection.surgery_linked_by} em {new Date(editingInfection.surgery_linked_at).toLocaleString('pt-BR')}
              </Typography>}
            </Grid>}
          </Grid>
        </DialogContent>
        <DialogActions><Button onClick={() => setInfectionOpen(false)}>Cancelar</Button><Button variant="contained" onClick={saveInfection} disabled={!infectionForm.data_diagnostico}>Salvar</Button></DialogActions>
      </Dialog>

      <InterventionDialog
        open={interventionOpen}
        onClose={() => setInterventionOpen(false)}
        cdAtendimento={p.cd_atendimento}
        cdPaciente={p.cd_paciente}
        sourceType="PATIENT"
        defaultReason={riskReason}
        onSaved={() => loadAttendance(p.cd_atendimento)}
      />
    </Stack>
  );
}

function SummaryChip({ label, value, color = 'default' }: { label: string; value: number; color?: 'default' | 'warning' }) {
  return (
    <Grid item xs={6} md={4}>
      <Paper variant="outlined" sx={{ p: 1.25 }}>
        <Typography variant="caption" color="text.secondary">{label}</Typography>
        <Typography fontWeight={800} color={color === 'warning' ? 'warning.main' : 'text.primary'}>{value}</Typography>
      </Paper>
    </Grid>
  );
}

function InfectionsPanel({ items, canEdit, onAdd, onEdit }: { items: Infection[]; canEdit: boolean; onAdd: () => void; onEdit: (item: Infection) => void }) {
  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1}>
        <Box><Typography variant="subtitle1" fontWeight={800}>Infecções do atendimento</Typography><Typography variant="body2" color="text.secondary">Registros clínicos estruturados pela equipe assistencial.</Typography></Box>
        {canEdit && <Button variant="contained" startIcon={<AddIcon />} onClick={onAdd}>Registrar infecção</Button>}
      </Stack>
      <TableContainer className="clinical-table">
        <Table size="small">
          <TableHead><TableRow><TableCell>Data</TableCell><TableCell>Classificação</TableCell><TableCell>Topografia</TableCell><TableCell>Situação</TableCell><TableCell>Dispositivo</TableCell><TableCell>Procedimento</TableCell><TableCell>Microrganismo</TableCell><TableCell>Responsável</TableCell>{canEdit && <TableCell align="right">Ação</TableCell>}</TableRow></TableHead>
          <TableBody>
            {items.map((item) => <TableRow key={item.id}><TableCell>{new Date(item.data_diagnostico).toLocaleString()}</TableCell><TableCell>{labelFor(classificationOptions, item.classificacao)}</TableCell><TableCell>{labelFor(topographyOptions, item.topografia)}</TableCell><TableCell><Chip size="small" label={labelFor(statusOptions, item.situacao)} color={item.situacao === 'CONFIRMADA' ? 'error' : item.situacao === 'DESCARTADA' || item.situacao === 'ENCERRADA' ? 'default' : 'warning'} /></TableCell><TableCell>{item.tipo_dispositivo || '-'}</TableCell><TableCell>{item.surgery_item_id ? `Aviso ${item.surgery_notice} · ${item.surgery_procedure || 'Cirurgia'}` : item.procedimento || '-'}</TableCell><TableCell>{item.microorganismo || '-'}</TableCell><TableCell>{item.registrado_por}</TableCell>{canEdit && <TableCell align="right"><Tooltip title="Editar registro"><IconButton size="small" onClick={() => onEdit(item)}><EditIcon fontSize="small" /></IconButton></Tooltip></TableCell>}</TableRow>)}
            {!items.length && <TableRow><TableCell colSpan={canEdit ? 9 : 8} align="center" sx={{ py: 3, color: 'text.secondary' }}>Nenhuma infecção registrada para este atendimento.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}

type SelectOption = { value: string; label: string };
const option = ({ value, label }: SelectOption) => <MenuItem key={value} value={value}>{label}</MenuItem>;
const classificationOptions: SelectOption[] = [{ value: 'IRAS', label: 'IRAS' }, { value: 'COMUNITARIA', label: 'Comunitária' }, { value: 'EM_INVESTIGACAO', label: 'Em investigação' }];
const topographyOptions: SelectOption[] = [
  { value: 'IPCSL', label: 'IPCSL associada a CVC' }, { value: 'PAV', label: 'PAV associada à VM' }, { value: 'ITU_ASSOCIADA_CVD', label: 'ITU associada a CVD' },
  { value: 'ISC', label: 'Infecção de sítio cirúrgico' }, { value: 'ITU', label: 'Infecção do trato urinário' }, { value: 'PNEUMONIA', label: 'Pneumonia' },
  { value: 'TRATO_RESPIRATORIO', label: 'Trato respiratório' }, { value: 'CORRENTE_SANGUINEA', label: 'Corrente sanguínea' }, { value: 'PELE_PARTES_MOLES', label: 'Pele e partes moles' },
  { value: 'TRATO_GASTROINTESTINAL', label: 'Trato gastrointestinal' }, { value: 'OUTRA', label: 'Outra' }
];
const statusOptions: SelectOption[] = [{ value: 'SUSPEITA', label: 'Suspeita' }, { value: 'CONFIRMADA', label: 'Confirmada' }, { value: 'DESCARTADA', label: 'Descartada' }, { value: 'ENCERRADA', label: 'Encerrada' }];
const deviceOptions: SelectOption[] = [{ value: 'CVC', label: 'CVC' }, { value: 'VM', label: 'Ventilação mecânica' }, { value: 'CVD', label: 'Cateter vesical de demora' }, { value: 'OUTRO', label: 'Outro' }];
const deviceByTopography: Record<string, string> = { IPCSL: 'CVC', PAV: 'VM', ITU_ASSOCIADA_CVD: 'CVD' };
const labelFor = (options: SelectOption[], value: string) => options.find((item) => item.value === value)?.label || value;
function emptyInfectionForm() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return { classificacao: 'EM_INVESTIGACAO', topografia: 'OUTRA', situacao: 'SUSPEITA', data_diagnostico: now.toISOString().slice(0, 16), tipo_dispositivo: '', procedimento_invasivo_id: '', microorganismo: '', observacao: '' };
}
function toLocalInput(value: string) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <Grid item xs={12} md={3}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography fontWeight={700}>{value}</Typography>
    </Grid>
  );
}

function YesNo({ value }: { value: string }) {
  return <Chip size="small" color={value === 'S' || value === 'true' ? 'success' : 'default'} label={value === 'S' || value === 'true' ? 'Ativo' : 'Inativo'} />;
}

function SimpleRows({ rows, columns }: { rows: Record<string, unknown>[]; columns: string[] }) {
  return (
    <TableContainer className="clinical-table">
      <Table size="small">
        <TableHead>
          <TableRow>{columns.map((c) => <TableCell key={c}>{formatColumn(c)}</TableCell>)}</TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={index}>
              {columns.map((c) => (
                <TableCell key={c}>{c === 'sn_ativo' || c === 'sn_positivo' ? <YesNo value={String(row[c])} /> : String(row[c] ?? '-')}</TableCell>
              ))}
            </TableRow>
          ))}
          {!rows.length && (
            <TableRow>
              <TableCell colSpan={columns.length} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                Sem registros recebidos para este atendimento.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function AlertsTable({ alerts }: { alerts: Alert[] }) {
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Título</TableCell>
          <TableCell>Severidade</TableCell>
          <TableCell>Status</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {alerts.map((a) => (
          <TableRow key={a.id}>
            <TableCell>{a.title}</TableCell>
            <TableCell><SeverityChip value={a.severity} /></TableCell>
            <TableCell>{a.status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Timeline({ events }: { events: TimelineEvent[] }) {
  return (
    <Stack spacing={1.25}>
      {!events.length && (
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Typography color="text.secondary">Linha do tempo ainda não disponível para este atendimento.</Typography>
        </Paper>
      )}
      {events.map((event) => (
        <Paper key={event.id} variant="outlined" sx={{ p: 1.5, borderLeft: '4px solid #007f89' }}>
          <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" gap={2}>
            <Box>
              <Typography fontWeight={800}>{event.title}</Typography>
              <Typography variant="body2" color="text.secondary">{event.description || '-'}</Typography>
              <Typography variant="caption" color="text.secondary">{event.type} {event.actor ? `por ${event.actor}` : ''}</Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">{new Date(event.created_at).toLocaleString()}</Typography>
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
}

function formatColumn(value: string) {
  if (value === 'dias_uso') return 'Duração da prescrição (dias)';
  return value.replace(/_/g, ' ');
}
