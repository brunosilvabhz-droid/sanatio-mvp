import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import { Alert, Box, Button, Chip, LinearProgress, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField } from '@mui/material';
import axios from 'axios';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import PageHeader from '../../components/PageHeader';

type Surgery = {
  id: number;
  notice: string;
  patient: string;
  attendance: string | null;
  procedure: string | null;
  started_at: string;
  principal: boolean;
  unit: string | null;
  contamination: string | null;
  infections: { id: number; status: string; diagnosis: string; attendance: string }[];
};

const potentials: Record<string, string> = {
  LIMPA: 'Limpa', CONTAMINADA: 'Contaminada', INFECTADA: 'Infectada',
  POTENCIALMENTE_CONTAMINADA: 'Potencialmente contaminada',
  NAO_CLASSIFICADA: 'Não classificada', SEM_REGISTRO: 'Sem registro'
};
const statuses: Record<string, string> = {
  CONFIRMADA: 'Confirmada', SUSPEITA: 'Suspeita', DESCARTADA: 'Descartada', ENCERRADA: 'Encerrada'
};
const formatDate = (value: string) => new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

export default function SurgerySurveillance() {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const [inicio, setInicio] = useState(today.slice(0, 8) + '01');
  const [fim, setFim] = useState(today);
  const [setor, setSetor] = useState('');
  const [potencial, setPotencial] = useState('');
  const [units, setUnits] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ items: Surgery[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [unitsError, setUnitsError] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [exporting, setExporting] = useState(false);
  const valid = Boolean(inicio && fim && inicio <= fim);

  useEffect(() => {
    const controller = new AbortController();
    api.get<string[]>('/surgery-items/units', { signal: controller.signal })
      .then(({ data }) => setUnits(data))
      .catch(() => { if (!controller.signal.aborted) setUnitsError(true); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setResult(null);
    setError('');
    setPdfError('');
    if (!valid) return;
    const controller = new AbortController();
    api.get('/surgery-items', { params: { inicio, fim, setor, potencial, offset: page * 25 }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setResult(data); })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(axios.isAxiosError(err) && err.response?.status === 403
          ? 'Seu perfil não tem acesso ao acompanhamento cirúrgico.' : 'Não foi possível carregar as cirurgias.');
      });
    return () => controller.abort();
  }, [inicio, fim, setor, potencial, page, valid]);

  async function exportPdf() {
    setExporting(true);
    setPdfError('');
    try {
      const { data } = await api.get<Blob>('/surgery-items/report.pdf', {
        params: { inicio, fim, setor, potencial }, responseType: 'blob'
      });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sanatio-cirurgias-${inicio}-${fim}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setPdfError(axios.isAxiosError(err) && err.response?.status === 422
        ? 'Use um período menor ou filtre por setor para gerar o PDF.' : 'Não foi possível gerar o PDF.');
    } finally {
      setExporting(false);
    }
  }

  return <Stack spacing={2}>
    <PageHeader eyebrow="Análise e controle" title="Acompanhamento cirúrgico" subtitle="Procedimentos realizados e infecções de sítio cirúrgico vinculadas pelo SCIH." />
    <Paper sx={{ p: 2 }}>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr)) auto' } }}>
        <TextField label="De" type="date" size="small" value={inicio} InputLabelProps={{ shrink: true }} onChange={(e) => { setInicio(e.target.value); setPage(0); }} />
        <TextField label="Até" type="date" size="small" value={fim} InputLabelProps={{ shrink: true }} onChange={(e) => { setFim(e.target.value); setPage(0); }} />
        <TextField select label="Setor" size="small" value={setor} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}
          onChange={(e) => { setSetor(e.target.value); setPage(0); }}>
          <MenuItem value="">Todos os setores</MenuItem>
          {units.map((unit) => <MenuItem value={unit} key={unit}>{unit}</MenuItem>)}
        </TextField>
        <TextField select label="Potencial de contaminação" size="small" value={potencial} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}
          onChange={(e) => { setPotencial(e.target.value); setPage(0); }}>
          <MenuItem value="">Todos</MenuItem>
          {Object.entries(potentials).map(([code, label]) => <MenuItem value={code} key={code}>{label}</MenuItem>)}
        </TextField>
        <Button variant="outlined" startIcon={<PictureAsPdfIcon />} disabled={!result || exporting || !valid} onClick={exportPdf}>Exportar PDF</Button>
      </Box>
    </Paper>
    {!valid && <Alert severity="warning">Informe um período válido.</Alert>}
    {error && <Alert severity="error">{error}</Alert>}
    {unitsError && !error && <Alert severity="warning">Não foi possível carregar os setores.</Alert>}
    {pdfError && <Alert severity="error">{pdfError}</Alert>}
    {valid && !result && !error && <LinearProgress aria-label="Carregando cirurgias" />}
    {result && <Paper>
      <TableContainer>
        <Table size="small" sx={{ minWidth: 940 }} aria-label="Procedimentos cirúrgicos">
          <TableHead><TableRow>
            {['Data', 'Aviso', 'Paciente', 'Atendimento', 'Procedimento', 'Setor', 'Potencial', 'ISC vinculada'].map((label) => <TableCell key={label}>{label}</TableCell>)}
          </TableRow></TableHead>
          <TableBody>
            {result.items.map((item) => <TableRow key={item.id}>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(item.started_at)}</TableCell>
              <TableCell>{item.notice}</TableCell><TableCell>{item.patient}</TableCell><TableCell>{item.attendance || '-'}</TableCell>
              <TableCell>{item.procedure || 'Sem descrição'}{item.principal && <Box sx={{ mt: 0.5 }}><Chip size="small" label="Principal" /></Box>}</TableCell>
              <TableCell>{item.unit || '-'}</TableCell>
              <TableCell>{potentials[item.contamination || 'SEM_REGISTRO'] || item.contamination}</TableCell>
              <TableCell>{item.infections.length ? <Stack spacing={0.5}>
                {item.infections.map((link) => <Button key={link.id} component={Link} to={`/patients/${encodeURIComponent(link.attendance)}?tab=infections`}
                  size="small" color={link.status === 'CONFIRMADA' ? 'error' : 'inherit'} sx={{ justifyContent: 'flex-start' }}>
                  {statuses[link.status] || link.status} · {formatDate(link.diagnosis)}
                </Button>)}
              </Stack> : 'Sem vínculo'}</TableCell>
            </TableRow>)}
            {!result.items.length && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 3 }}>Nenhuma cirurgia encontrada.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination component="div" count={result.total} rowsPerPage={25} rowsPerPageOptions={[25]} page={page}
        labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count} procedimentos`}
        getItemAriaLabel={(type) => type === 'next' ? 'Próxima página' : 'Página anterior'} onPageChange={(_, next) => setPage(next)} />
    </Paper>}
  </Stack>;
}
