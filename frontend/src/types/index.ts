export type Role = { id: number; name: string; description?: string };
export type UserHospital = { id: number; hospital_name: string };
export type User = { id: number; email: string; full_name: string; active: boolean; can_view_patient_name: boolean; role: Role; hospitals: UserHospital[] };

export type AntimicrobialProduct = {
  id: number;
  codigo_produto: string;
  descricao: string;
  quantidade: string;
  unidade_medida: string;
  codigo_atc: string;
  criado_em: string;
  atualizado_em: string;
};

export type Patient = {
  cd_atendimento: string;
  cd_paciente: string;
  nm_paciente?: string;
  dt_nascimento: string;
  tp_sexo: string;
  dt_atendimento: string;
  cd_unidade: string;
  ds_unidade: string;
  cd_leito: string;
  ds_leito: string;
  active?: boolean;
  discharged_at?: string;
  cd_prestador: string;
  nm_prestador: string;
  cd_convenio: string;
  nm_convenio: string;
  idade: number;
  dias_internacao: number;
  status_risco: 'baixo' | 'medio' | 'alto';
  risk_reasons: string[];
};

export type Antimicrobial = {
  ds_antimicrobiano: string;
  ds_principio_ativo: string;
  dt_inicio: string;
  dt_aplicacao?: string;
  dt_fim?: string;
  dias_uso: number;
  sn_ativo: string;
  ds_dose: string;
  ds_via: string;
  ds_frequencia: string;
};

export type Culture = {
  ds_exame: string;
  ds_material: string;
  dt_coleta: string;
  dt_resultado?: string;
  ds_resultado: string;
  ds_microorganismo?: string;
  sn_positivo: string;
};

export type InvasiveProcedure = {
  id: number;
  ds_procedimento: string;
  dt_inicio: string;
  dt_fim?: string;
  dias_permanencia: number;
  sn_ativo: string;
  ds_local_instalacao: string;
};

export type Infection = {
  surgery_item_id?: number | null;
  surgery_procedure?: string | null;
  surgery_notice?: string | null;
  surgery_linked_at?: string | null;
  surgery_linked_by?: string | null;
  id: number;
  cd_atendimento: string;
  classificacao: 'IRAS' | 'COMUNITARIA' | 'EM_INVESTIGACAO';
  topografia: string;
  situacao: 'SUSPEITA' | 'CONFIRMADA' | 'DESCARTADA' | 'ENCERRADA';
  data_diagnostico: string;
  tipo_dispositivo?: 'CVC' | 'VM' | 'CVD' | 'OUTRO';
  procedimento_invasivo_id?: number;
  procedimento?: string;
  procedimento_inicio?: string;
  microorganismo?: string;
  observacao?: string;
  registrado_por: string;
  criado_em: string;
  atualizado_em: string;
};

export type Isolation = {
  ds_isolamento: string;
  dt_inicio: string;
  dt_fim?: string;
  sn_ativo: string;
};

export type AlertAction = {
  id: number;
  action: string;
  comment?: string;
  created_at: string;
};

export type Alert = {
  id: number;
  cd_atendimento: string;
  cd_paciente: string;
  unit?: string;
  alert_type: string;
  severity: string;
  title: string;
  description: string;
  recommendation?: string;
  status: string;
  created_at: string;
  actions: AlertAction[];
};

export type AlertActionReport = {
  action_id: number;
  alert_id: number;
  cd_atendimento: string;
  cd_paciente: string;
  unit?: string;
  alert_title: string;
  alert_status: string;
  severity: string;
  user_id?: number;
  user_name?: string;
  user_email?: string;
  action: string;
  comment?: string;
  created_at: string;
};

export type Recipient = { id: number; email: string; full_name: string; role_name: string };

export type Intervention = {
  id: number;
  cd_atendimento: string;
  cd_paciente: string;
  source_type: string;
  source_id?: number;
  reason: string;
  message: string;
  status: string;
  requested_by_name?: string;
  responded_by_name?: string;
  response?: string;
  response_justification?: string;
  created_at: string;
  responded_at?: string;
  recipients: { id: number; user_id: number; email: string; user_name?: string; status: string; created_at: string }[];
};

export type TimelineEvent = {
  id: string;
  type: string;
  title: string;
  description?: string;
  status?: string;
  actor?: string;
  created_at: string;
};

export type MonitoringRule = {
  id: number;
  name: string;
  description?: string;
  rule_type: string;
  parameter_key: string;
  parameter_value: string;
  severity: string;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type MonitoringRun = {
  source_key?: string;
  source_type?: string;
  id: number;
  triggered_by_user_id?: number;
  triggered_by_name?: string;
  triggered_by_email?: string;
  status: 'RUNNING' | 'SUCCESS' | 'FAILED' | string;
  patients_processed: number;
  alerts_created: number;
  duration_ms?: number;
  error_message?: string;
  started_at: string;
  finished_at?: string;
};

export type MonitoringSchedule = {
  enabled: boolean;
  interval_minutes: number;
  daily_time: string;
  timezone: string;
};

export type AntimicrobialAuditAction = {
  id: number;
  audit_id: number;
  user_id?: number;
  user_name?: string;
  action: string;
  status?: string;
  decision?: string;
  comment?: string;
  created_at: string;
};

export type AntimicrobialAudit = {
  id: number;
  cd_atendimento: string;
  cd_paciente: string;
  unit?: string;
  cd_prescricao: string;
  cd_item_prescricao: string;
  cd_produto?: string;
  antimicrobial_name: string;
  started_at: string;
  ended_at?: string;
  days_in_use: number;
  active: boolean;
  dose?: string;
  route?: string;
  frequency?: string;
  status: string;
  priority: string;
  decision?: string;
  justification?: string;
  reviewed_by_user_id?: number;
  reviewed_by_name?: string;
  reviewed_at?: string;
  created_at: string;
  updated_at: string;
  actions: AntimicrobialAuditAction[];
};

export type SupportTicket = {
  id: number;
  category: 'ERRO' | 'DUVIDA' | 'SOLICITACAO' | string;
  title: string;
  description: string;
  status: 'ABERTO' | 'EM_ANALISE' | 'RESPONDIDO' | 'RESOLVIDO' | 'CANCELADO' | string;
  requester_user_id: number;
  requester_name?: string;
  requester_email?: string;
  responder_user_id?: number;
  responder_name?: string;
  admin_response?: string;
  created_at: string;
  updated_at: string;
  responded_at?: string;
};

export type EpidemiologyReference = {
  id: number;
  codigo_indicador: string;
  nome_indicador: string;
  tipo_unidade: string;
  populacao_referencia: string;
  regiao?: string;
  uf?: string;
  ano_referencia: number;
  periodo_referencia?: string;
  p10?: number;
  p25?: number;
  p50?: number;
  p75?: number;
  p90?: number;
  unidade_medida: string;
  fonte: string;
  descricao_fonte?: string;
  url_fonte?: string;
  versao_referencia: string;
  data_publicacao?: string;
  data_importacao: string;
  ativo: boolean;
  data_criacao: string;
  data_atualizacao: string;
};

export type EpidemiologyReferenceImport = {
  id: number;
  nome_arquivo: string;
  fonte: string;
  ano_referencia?: number;
  quantidade_registros: number;
  quantidade_erros: number;
  status: string;
  usuario_id?: number;
  data_hora_inicio: string;
  data_hora_fim?: string;
  mensagem_erro?: string;
};

export type EpidemiologyBenchmarkHistory = {
  mes: string;
  valor: number;
  p50?: number;
  p75?: number;
};

export type EpidemiologyBenchmarkComparison = {
  indicador: string;
  codigo_indicador: string;
  valor_hospital: number;
  numerador: number;
  denominador: number;
  unidade_medida: string;
  benchmark_utilizado?: number;
  p10?: number;
  p25?: number;
  p50?: number;
  p75?: number;
  p90?: number;
  faixa_estatistica: string;
  periodo_referencia: string;
  ano_referencia: number;
  uf_referencia?: string;
  regiao_referencia?: string;
  url_fonte?: string;
  historico: EpidemiologyBenchmarkHistory[];
  fonte?: string;
};

export type EstablishmentProfile = {
  id: number;
  cnes: string;
  nome_estabelecimento?: string;
  municipio?: string;
  uf?: string;
  quantidade_leitos?: number;
  quantidade_leitos_uti?: number;
  data_ultima_atualizacao_cnes?: string;
  fonte?: string;
  erro_ultima_atualizacao?: string;
};

export type AnvisaClosure = {
  id: number;
  tipo_unidade: string;
  periodo: string;
  paciente_dia: number;
  cvc_dia: number;
  vm_dia: number;
  cvd_dia: number;
  casos_ipcsl: number;
  casos_pav: number;
  casos_itu_cvd: number;
  densidade_ipcsl: number;
  densidade_pav: number;
  densidade_itu_cvd: number;
  status: string;
  validado_por?: number;
  data_hora_validacao?: string;
};
