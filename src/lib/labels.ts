// Portuguese labels for the controlled values produced by the discovery agent.
// Unknown values fall back to a humanized version of the raw key.

export function humanize(value: string): string {
  const text = value.replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function lookup(map: Record<string, string>, value: string | null | undefined): string | null {
  if (!value) return null;
  return map[value] ?? humanize(value);
}

export const CATEGORY_LABELS: Record<string, string> = {
  ai: "Inteligência artificial",
  software: "Software e DevOps",
  data: "Dados, HPC e quântica",
  cloud_infra: "Nuvem, redes e telecom",
  security: "Cibersegurança e privacidade",
  hardware: "Hardware, robótica e IoT",
  startups: "Startups e empreendedorismo",
  govtech: "Governo digital e cidades inteligentes",
  academic: "Universidades e pesquisa",
  community: "Código aberto e comunidades",
  verticals: "Tecnologias setoriais e Indústria 4.0",
  careers: "Carreiras, formação e inclusão",
};

export const CATEGORY_COLORS: Record<string, string> = {
  ai: "#6D28D9",
  software: "#0D72C7",
  data: "#0E7490",
  cloud_infra: "#2563EB",
  security: "#B91C1C",
  hardware: "#C2410C",
  startups: "#2EA343",
  govtech: "#07306F",
  academic: "#7C3AED",
  community: "#15803D",
  verticals: "#A16207",
  careers: "#DB2777",
};

export const categoryLabel = (value: string | null | undefined) => lookup(CATEGORY_LABELS, value);
export const categoryColor = (value: string | null | undefined) =>
  (value && CATEGORY_COLORS[value]) || "#0047A0";

// Several raw values intentionally share a label so near-duplicates group together.
const EVENT_TYPE_LABELS: Record<string, string> = {
  conference: "Conferência",
  congress: "Congresso",
  symposium: "Simpósio",
  summit: "Summit",
  forum: "Fórum",
  academic_event: "Evento acadêmico",
  research_presentation: "Apresentação de pesquisa",
  expo: "Feira e exposição",
  fair: "Feira e exposição",
  festival: "Festival",
  meetup: "Meetup e comunidade",
  lecture: "Palestra e painel",
  panel: "Palestra e painel",
  seminar: "Seminário",
  workshop: "Workshop",
  course: "Curso e formação",
  bootcamp: "Curso e formação",
  hackathon: "Hackathon",
  competition: "Competição e desafio",
  challenge: "Competição e desafio",
  demo_day: "Demo day e pitch",
  pitch: "Demo day e pitch",
  launch: "Lançamento",
  webinar: "Webinar",
  call_for_papers: "Chamada de trabalhos",
  call_for_speakers: "Chamada de palestrantes",
  call_for_startups: "Chamada para startups",
  call_for_projects: "Chamada de projetos",
  call_for_participants: "Chamada de participantes",
  government_program: "Programa público",
  public_consultation: "Consulta pública",
};
export const eventTypeLabel = (value: string) => lookup(EVENT_TYPE_LABELS, value) as string;

const FORMAT_LABELS: Record<string, string> = {
  physical: "Presencial",
  online: "Online",
  hybrid: "Híbrido",
  unknown: "Formato a confirmar",
};
export const formatLabel = (value: string | null | undefined) => lookup(FORMAT_LABELS, value);

const STATUS_LABELS: Record<string, string> = {
  scheduled: "Agendado",
  ongoing: "Em andamento",
  call_open: "Chamada aberta",
  canceled: "Cancelado",
  cancelled: "Cancelado",
  postponed: "Adiado",
  rescheduled: "Remarcado",
  under_review: "Em revisão",
  ended: "Encerrado",
};
export const statusLabel = (value: string | null | undefined) => lookup(STATUS_LABELS, value);
export const isDisruptedStatus = (value: string) =>
  ["canceled", "cancelled", "postponed", "under_review"].includes(value);

const CHANGE_STATUS_LABELS: Record<string, string> = {
  new: "Novo nesta atualização",
  updated: "Atualizado",
  unchanged: "Sem alterações",
  rescheduled: "Remarcado",
  canceled: "Cancelado",
  postponed: "Adiado",
};
export const changeStatusLabel = (value: string | null | undefined) => lookup(CHANGE_STATUS_LABELS, value);

const REGION_LABELS: Record<string, string> = {
  North: "Norte",
  Northeast: "Nordeste",
  "Central-West": "Centro-Oeste",
  Southeast: "Sudeste",
  South: "Sul",
  National: "Nacional / online",
};
export const REGION_ORDER = ["North", "Northeast", "Central-West", "Southeast", "South", "National"];
export const regionLabel = (value: string | null | undefined) => lookup(REGION_LABELS, value);

const PRICE_LABELS: Record<string, string> = {
  free: "Gratuito",
  paid: "Pago",
  mixed: "Gratuito e pago",
};
export const priceLabel = (value: string | null | undefined) => lookup(PRICE_LABELS, value);

// The agent writes availability as free Portuguese text; only capitalize it.
export const availabilityLabel = (value: string | null | undefined) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : null;

const CONFIDENCE_LABELS: Record<string, string> = {
  high: "Confiança alta",
  medium: "Confiança média",
  low: "Confiança baixa",
};
export const confidenceLabel = (value: string | null | undefined) => lookup(CONFIDENCE_LABELS, value);

const ORGANIZER_TYPE_LABELS: Record<string, string> = {
  company: "Empresa",
  association: "Associação",
  university: "Universidade",
  government: "Governo",
  community: "Comunidade",
  s_system: "Sistema S",
  research_institute: "Instituto de pesquisa",
  nonprofit: "Organização sem fins lucrativos",
  innovation_hub: "Hub de inovação",
  tech_park: "Parque tecnológico",
  cooperative: "Cooperativa",
  media: "Veículo de mídia",
  other: "Outro",
};
export const organizerTypeLabel = (value: string | null | undefined) => lookup(ORGANIZER_TYPE_LABELS, value);

const SOURCE_TYPE_LABELS: Record<string, string> = {
  official_event_site: "Site oficial do evento",
  organizer_site: "Site do organizador",
  registration_platform: "Plataforma de inscrição",
  event_platform: "Plataforma de eventos",
  government: "Site governamental",
  university: "Site de universidade",
  research_institution: "Instituição de pesquisa",
  association: "Site de associação",
  tech_park: "Parque tecnológico",
  social_media: "Rede social oficial",
  news: "Cobertura jornalística",
};
export const sourceTypeLabel = (value: string | null | undefined) => lookup(SOURCE_TYPE_LABELS, value);

const FACT_LABELS: Record<string, string> = {
  name: "nome",
  dates: "datas",
  times: "horários",
  venue: "local",
  address: "endereço",
  city: "cidade",
  organizer: "organização",
  price: "preço",
  edition: "edição",
  registration: "inscrição",
  deadline: "prazo",
  speakers: "palestrantes",
  format: "formato",
};
export const factLabel = (value: string) => FACT_LABELS[value] ?? value.replace(/_/g, " ");

const AUDIENCE_LABELS: Record<string, string> = {
  professionals: "Profissionais",
  students: "Estudantes",
  researchers: "Pesquisadores",
  entrepreneurs: "Empreendedores",
  public_sector: "Setor público",
  executives: "Executivos",
  industry: "Indústria",
  developers: "Desenvolvedores",
  general_public: "Público geral",
  educators: "Educadores",
  investors: "Investidores",
  youth: "Jovens",
  women_in_tech: "Mulheres na tecnologia",
  producers_agribusiness: "Produtores e agronegócio",
};
export const audienceLabel = (value: string) => lookup(AUDIENCE_LABELS, value) as string;

const RECURRENCE_LABELS: Record<string, string> = {
  annual: "Anual",
  biannual: "Semestral",
  one_time: "Edição única",
  weekly: "Semanal",
  monthly: "Mensal",
};
export const recurrenceLabel = (value: string | null | undefined) => lookup(RECURRENCE_LABELS, value);

const LANGUAGE_LABELS: Record<string, string> = {
  "pt-BR": "Português",
  pt: "Português",
  en: "Inglês",
  es: "Espanhol",
};
export const languageLabel = (value: string) => LANGUAGE_LABELS[value] ?? value;

const MISSING_FIELD_LABELS: Record<string, string> = {
  start_date: "Data de início",
  end_date: "Data de término",
  start_time: "Horário de início",
  end_time: "Horário de término",
  registration_opens: "Abertura das inscrições",
  registration_closes: "Encerramento das inscrições",
  submission_deadline: "Prazo de submissão",
  venue_name: "Local",
  full_address: "Endereço completo",
  neighborhood: "Bairro",
  city: "Cidade",
  state_abbreviation: "Estado",
  postal_code: "CEP",
  latitude: "Latitude",
  longitude: "Longitude",
  format: "Formato",
  online_event_url: "Link online",
  streaming_url: "Transmissão",
  official_website: "Site oficial",
  registration_url: "Link de inscrição",
  organizer_name: "Organizador",
  organizer_type: "Tipo de organizador",
  organizer_website: "Site do organizador",
  contact_email: "E-mail de contato",
  contact_phone: "Telefone de contato",
  pricing_status: "Gratuito ou pago",
  price_min: "Preço mínimo",
  price_max: "Preço máximo",
  currency: "Moeda",
  discounts: "Descontos",
  accessibility: "Acessibilidade",
  availability_status: "Disponibilidade",
  official_logo_url: "Logo oficial",
  primary_image_url: "Imagem do evento",
  image_source_page: "Fonte da imagem",
  image_type: "Tipo de imagem",
  image_width: "Largura da imagem",
  image_height: "Altura da imagem",
  image_alt_text: "Texto alternativo da imagem",
  speakers: "Palestrantes",
  sponsors: "Patrocinadores",
};
export const missingFieldLabel = (value: string) => lookup(MISSING_FIELD_LABELS, value) as string;

const QUALITY_CHECK_LABELS: Record<string, string> = {
  all_five_regions_searched: "As cinco regiões foram pesquisadas",
  all_27_ufs_searched: "Os 26 estados e o DF foram pesquisados",
  south_extra_coverage: "O Sul recebeu cobertura adicional",
  parana_city_coverage: "Paraná pesquisado por cidade",
  campos_gerais_dedicated: "Busca dedicada aos Campos Gerais",
  ponta_grossa_dedicated: "Busca dedicada a Ponta Grossa",
  all_12_themes_at_national_regional_state_level: "Os 12 temas pesquisados nos níveis nacional, regional e estadual",
  pt_and_en_queries: "Buscas em português e inglês",
  every_event_has_source: "Todo evento publicado tem fonte",
  every_event_active_or_future: "Todo evento publicado está ativo ou é futuro",
  duplicates_merged: "Registros duplicados foram unificados",
  low_confidence_excluded: "Candidatos de confiança baixa foram excluídos",
  no_empty_strings: "Nenhum campo com texto vazio",
};
export const qualityCheckLabel = (value: string) => lookup(QUALITY_CHECK_LABELS, value) as string;

const REJECTION_REASON_LABELS: Record<string, string> = {
  review: "Em análise",
  ended: "Já encerrado",
  not_tech: "Fora do tema tecnologia",
  no_date: "Sem data confirmada",
  old_edition: "Edição antiga",
  unverifiable: "Não verificável",
  generic_course: "Curso sem turma definida",
  duplicate: "Duplicado",
  out_of_scope: "Fora do escopo",
  low_confidence: "Confiança baixa",
};
export const rejectionReasonLabel = (value: string) => lookup(REJECTION_REASON_LABELS, value) as string;

const INFERRED_LABELS: Record<string, string> = {
  sd_to_regopen: "Data de início trocada por abertura de inscrições",
  sd_null: "Datas de início não confirmadas",
  format: "Formato",
  tz: "Fuso horário",
  recur: "Recorrência",
  price: "Preço",
  org: "Organizador",
  lang: "Idioma",
  city: "Cidade",
  edition: "Edição",
};
export const inferredValueLabel = (value: string) => lookup(INFERRED_LABELS, value) as string;

const IMAGE_TYPE_LABELS: Record<string, string> = {
  event_logo: "Logo do evento",
  banner: "Banner",
  poster: "Cartaz",
  venue_photo: "Foto do local",
  organizer_logo: "Logo do organizador",
  promotional_image: "Imagem de divulgação (página do evento)",
};
export const imageTypeLabel = (value: string | null | undefined) => lookup(IMAGE_TYPE_LABELS, value);

const LEVEL_LABELS: Record<string, string> = {
  national: "Brasil",
  region: "Regiões",
  state: "Estados e Distrito Federal",
  microregion: "Microrregiões",
  city: "Cidades",
};
export const LEVEL_ORDER = ["national", "region", "state", "microregion", "city"];
export const levelLabel = (value: string) => lookup(LEVEL_LABELS, value) as string;
