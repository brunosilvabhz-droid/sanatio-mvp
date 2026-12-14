import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from '../layouts/AppLayout';
import AlertAudit from '../pages/AlertAudit/AlertAudit';
import AlertRules from '../pages/AlertRules/AlertRules';
import Alerts from '../pages/Alerts/Alerts';
import AntimicrobialAudits from '../pages/AntimicrobialAudits/AntimicrobialAudits';
import AntimicrobialProducts from '../pages/AntimicrobialProducts/AntimicrobialProducts';
import AnvisaClosure from '../pages/AnvisaClosure/AnvisaClosure';
import Dashboard from '../pages/Dashboard/Dashboard';
import EpidemiologyBenchmark from '../pages/EpidemiologyBenchmark/EpidemiologyBenchmark';
import SurgerySurveillance from '../pages/SurgerySurveillance/SurgerySurveillance';
import EpidemiologyReferences from '../pages/EpidemiologyReferences/EpidemiologyReferences';
import EpidemiologyReports from '../pages/EpidemiologyReports/EpidemiologyReports';
import EstablishmentProfile from '../pages/EstablishmentProfile/EstablishmentProfile';
import Login from '../pages/Login/Login';
import ForgotPassword from '../pages/Login/ForgotPassword';
import ResetPassword from '../pages/Login/ResetPassword';
import Interventions from '../pages/Interventions/Interventions';
import LabPdfImport from '../pages/LabPdfImport/LabPdfImport';
import LabImportLogs from '../pages/LabPdfImport/LabImportLogs';
import Reports from '../pages/Reports/Reports';
import Help from '../pages/Help/Help';
import MonitoringRuns from '../pages/MonitoringRuns/MonitoringRuns';
import PatientDetail from '../pages/PatientDetail/PatientDetail';
import Patients from '../pages/Patients/Patients';
import Settings from '../pages/Settings/Settings';
import SupportTickets from '../pages/SupportTickets/SupportTickets';
import Users from '../pages/Users/Users';

function Protected({ children }: { children: JSX.Element }) {
  return localStorage.getItem('sanatio_token') ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route
          path="/"
          element={
            <Protected>
              <AppLayout />
            </Protected>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="patients" element={<Patients />} />
          <Route path="patients/:cdAtendimento" element={<PatientDetail />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="interventions" element={<Interventions />} />
          <Route path="lab-pdf" element={<LabPdfImport />} />
          <Route path="lab-pdf/logs" element={<LabImportLogs />} />
          <Route path="antimicrobial-audits" element={<AntimicrobialAudits />} />
          <Route path="antimicrobial-products" element={<AntimicrobialProducts />} />
          <Route path="epidemiology-reports" element={<EpidemiologyReports />} />
          <Route path="epidemiology-benchmark" element={<EpidemiologyBenchmark />} />
          <Route path="surgery-surveillance" element={<SurgerySurveillance />} />
          <Route path="anvisa-closure" element={<AnvisaClosure />} />
          <Route path="epidemiology-references" element={<EpidemiologyReferences />} />
          <Route path="establishment-profile" element={<EstablishmentProfile />} />
          <Route path="alert-rules" element={<AlertRules />} />
          <Route path="monitoring-runs" element={<MonitoringRuns />} />
          <Route path="alert-audit" element={<AlertAudit />} />
          <Route path="reports" element={<Reports />} />
          <Route path="help" element={<Help />} />
          <Route path="support" element={<SupportTickets />} />
          <Route path="users" element={<Users />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
