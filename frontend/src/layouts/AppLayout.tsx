import DashboardIcon from '@mui/icons-material/Dashboard';
import DomainIcon from '@mui/icons-material/Domain';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import GroupIcon from '@mui/icons-material/Group';
import LocalHospitalIcon from '@mui/icons-material/LocalHospital';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import ManageHistoryIcon from '@mui/icons-material/ManageHistory';
import MedicationIcon from '@mui/icons-material/Medication';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import QueryStatsIcon from '@mui/icons-material/QueryStats';
import ReplyIcon from '@mui/icons-material/Reply';
import RuleIcon from '@mui/icons-material/Rule';
import SettingsIcon from '@mui/icons-material/Settings';
import SickIcon from '@mui/icons-material/Sick';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import HistoryIcon from '@mui/icons-material/History';
import {
  AppBar,
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme
} from '@mui/material';
import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import BrandLogo from '../components/BrandLogo';

const drawerWidth = 248;

const groups = [
  {
    title: 'Operação clínica',
    items: [
      { label: 'Dashboard', path: '/dashboard', icon: <DashboardIcon /> },
      { label: 'Pacientes', path: '/patients', icon: <SickIcon /> },
      { label: 'Alertas', path: '/alerts', icon: <NotificationsActiveIcon /> },
      { label: 'Intervenções', path: '/interventions', icon: <ReplyIcon /> },
      { label: 'Antimicrobianos', path: '/antimicrobial-audits', icon: <MedicationIcon /> },
      { label: 'Cadastro de produtos', path: '/antimicrobial-products', icon: <Inventory2Icon />, roles: ['ADMIN', 'FARMACIA'] },
      { label: 'Resultados do laboratório', path: '/lab-pdf', icon: <UploadFileIcon /> },
      { label: 'Histórico de cargas', path: '/lab-pdf/logs', icon: <HistoryIcon /> }
    ]
  },
  {
    title: 'Análise e controle',
    items: [
      { label: 'Epidemiologia', path: '/epidemiology-reports', icon: <QueryStatsIcon /> },
      { label: 'Acompanhamento cirúrgico', path: '/surgery-surveillance', icon: <LocalHospitalIcon />, roles: ['ADMIN', 'SCIH', 'INFECTO'] },
      { label: 'Benchmark Epidemiológico', path: '/epidemiology-benchmark', icon: <TravelExploreIcon /> },
      { label: 'Fechamento Anvisa', path: '/anvisa-closure', icon: <FactCheckIcon /> },
      { label: 'Config. alertas', path: '/alert-rules', icon: <RuleIcon /> },
      { label: 'Execuções', path: '/monitoring-runs', icon: <ManageHistoryIcon /> },
      { label: 'Relatórios', path: '/reports', icon: <FactCheckIcon /> },
      { label: 'Auditoria de alertas', path: '/alert-audit', icon: <ManageHistoryIcon /> }
    ]
  },
  {
    title: 'Ajuda',
    items: [
      { label: 'Central de ajuda', path: '/help', icon: <HelpOutlineIcon /> },
      { label: 'Chamados', path: '/support', icon: <SupportAgentIcon /> }
    ]
  },
  {
    title: 'Administração',
    items: [
      { label: 'Usuários', path: '/users', icon: <GroupIcon />, roles: ['ADMIN', 'SUPORTE_TI'] },
      { label: 'Referências Epidemiológicas', path: '/epidemiology-references', icon: <UploadFileIcon />, roles: ['ADMIN'] },
      { label: 'Perfil do Estabelecimento', path: '/establishment-profile', icon: <DomainIcon />, roles: ['ADMIN'] },
      { label: 'Configurações', path: '/settings', icon: <SettingsIcon />, roles: ['ADMIN'] }
    ]
  }
];

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleName, setRoleName] = useState(() => {
    const stored = localStorage.getItem('sanatio_user');
    return stored ? JSON.parse(stored)?.role?.name || '' : '';
  });
  const [hospitalLabel, setHospitalLabel] = useState('Hospital');

  const logout = () => {
    localStorage.removeItem('sanatio_token');
    localStorage.removeItem('sanatio_user');
    localStorage.removeItem('sanatio_can_view_patient_name');
    navigate('/login');
  };

  useEffect(() => {
    api.get('/auth/me').then(({ data }) => {
      localStorage.setItem('sanatio_user', JSON.stringify(data));
      localStorage.setItem('sanatio_can_view_patient_name', String(Boolean(data.can_view_patient_name)));
      setRoleName(data.role?.name || '');
      setHospitalLabel(data.role?.name === 'ADMIN' ? 'Administração geral' : (data.hospitals || []).map((hospital: { hospital_name: string }) => hospital.hospital_name).join(', ') || 'Sem hospital vinculado');
    });
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const navigation = (
    <Box sx={{ overflowY: 'auto', px: 1.25, py: 1.5 }}>
      {groups.map((group, index) => (
        <Box key={group.title} sx={{ mb: 1.25 }}>
          {index > 0 && <Divider sx={{ my: 1.25 }} />}
          <Typography
            variant="caption"
            sx={{ display: 'block', px: 1.5, py: 0.75, color: 'text.secondary', fontWeight: 800, textTransform: 'uppercase' }}
          >
            {group.title}
          </Typography>
          <List disablePadding>
            {group.items.filter((item) => !item.roles || item.roles.includes(roleName)).map((item) => {
              const selected = location.pathname.startsWith(item.path);
              return (
                <ListItemButton
                  key={item.path}
                  selected={selected}
                  onClick={() => {
                    navigate(item.path);
                    setMobileMenuOpen(false);
                  }}
                  sx={{
                    minHeight: 44,
                    borderRadius: 1.5,
                    mb: 0.25,
                    '&.Mui-selected': {
                      bgcolor: 'primary.light',
                      color: 'primary.dark',
                      '& .MuiListItemIcon-root': { color: 'primary.main' }
                    }
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 36, color: selected ? 'primary.main' : 'text.secondary' }}>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.label} primaryTypographyProps={{ fontWeight: selected ? 800 : 600, fontSize: 14 }} />
                </ListItemButton>
              );
            })}
          </List>
        </Box>
      ))}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          zIndex: (theme) => theme.zIndex.drawer + 1,
          bgcolor: '#ffffff',
          color: 'text.primary',
          borderBottom: '1px solid',
          borderColor: 'divider'
        }}
      >
        <Toolbar sx={{ minHeight: { xs: '56px !important', md: '64px !important' }, px: { xs: 1, sm: 2.5 }, gap: 0.5 }}>
          <Tooltip title="Abrir menu">
            <IconButton
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              sx={{ display: { xs: 'inline-flex', md: 'none' }, color: 'text.secondary' }}
            >
              <MenuIcon />
            </IconButton>
          </Tooltip>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <BrandLogo compact />
          </Box>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Chip
              icon={<LocalHospitalIcon />}
              label={hospitalLabel}
              variant="outlined"
              sx={{ display: { xs: 'none', sm: 'inline-flex' }, maxWidth: { sm: 260, lg: 420 }, borderColor: '#c9dce2', color: 'text.secondary', bgcolor: '#f8fbfc', '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis' } }}
            />
            <Tooltip title="Sair do SANATIO">
              <IconButton onClick={logout} aria-label="Sair" sx={{ color: 'text.secondary' }}>
                <LogoutIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Toolbar>
      </AppBar>

      <Drawer
        variant="permanent"
        sx={{
          display: { xs: 'none', md: 'block' },
          width: drawerWidth,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: drawerWidth,
            boxSizing: 'border-box',
            borderRight: '1px solid',
            borderColor: 'divider',
            bgcolor: '#fbfdfd'
          }
        }}
      >
        <Toolbar />
        {navigation}
      </Drawer>

      <Drawer
        variant="temporary"
        open={mobile && mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': {
            width: 'min(86vw, 320px)',
            boxSizing: 'border-box',
            bgcolor: '#fbfdfd'
          }
        }}
      >
        <Toolbar sx={{ minHeight: '56px !important' }} />
        {navigation}
      </Drawer>

      <Box component="main" sx={{ flexGrow: 1, width: { xs: '100%', md: `calc(100% - ${drawerWidth}px)` }, p: { xs: 1.5, sm: 2, md: 3 }, minWidth: 0, overflow: 'hidden' }}>
        <Toolbar sx={{ minHeight: { xs: '56px !important', md: '64px !important' } }} />
        <Outlet />
      </Box>
    </Box>
  );
}
