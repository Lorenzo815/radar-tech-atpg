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
  ai_ml_responsible_ai: "Inteligência artificial",
  software_development_devops: "Software e DevOps",
  data_analytics_hpc_quantum: "Dados, HPC e quântica",
  cloud_networks_telecom_infrastructure: "Nuvem, redes e telecom",
  cybersecurity_privacy_identity: "Cibersegurança e privacidade",
  hardware_robotics_iot_makers: "Hardware, robótica e IoT",
  startups_entrepreneurship_venture: "Startups e empreendedorismo",
  government_technology_smart_cities: "Governo digital e cidades inteligentes",
  universities_research_transfer: "Universidades e pesquisa",
  open_source_communities: "Código aberto e comunidades",
  vertical_technologies_industry_4_0: "Tecnologias setoriais e Indústria 4.0",
  technology_careers_training_inclusion: "Carreiras, formação e inclusão",
};

export const CATEGORY_COLORS: Record<string, string> = {
  ai_ml_responsible_ai: "#6D28D9",
  software_development_devops: "#0D72C7",
  data_analytics_hpc_quantum: "#0E7490",
  cloud_networks_telecom_infrastructure: "#2563EB",
  cybersecurity_privacy_identity: "#B91C1C",
  hardware_robotics_iot_makers: "#C2410C",
  startups_entrepreneurship_venture: "#2EA343",
  government_technology_smart_cities: "#07306F",
  universities_research_transfer: "#7C3AED",
  open_source_communities: "#15803D",
  vertical_technologies_industry_4_0: "#A16207",
  technology_careers_training_inclusion: "#DB2777",
};

export const categoryLabel = (value: string | null | undefined) => lookup(CATEGORY_LABELS, value);
export const categoryColor = (value: string | null | undefined) =>
  (value && CATEGORY_COLORS[value]) || "#0047A0";

// Several raw values intentionally share a label so near-duplicates group together.
const EVENT_TYPE_LABELS: Record<string, string> = {
  conference: "Conferência",
  academic_conference: "Conferência acadêmica",
  academic_event: "Evento acadêmico",
  research_presentation: "Evento acadêmico",
  congress: "Congresso",
  symposium: "Simpósio",
  summit: "Summit",
  forum: "Fórum",
  expo: "Feira e exposição",
  fair: "Feira e exposição",
  trade_fair: "Feira e exposição",
  festival: "Festival",
  meetup: "Meetup e comunidade",
  community_meetup: "Meetup e comunidade",
  community_event: "Meetup e comunidade",
  networking: "Networking",
  lecture: "Palestra e painel",
  panel: "Palestra e painel",
  seminar: "Seminário",
  workshop: "Workshop",
  immersive_workshop: "Workshop",
  course: "Curso e formação",
  bootcamp: "Curso e formação",
  summer_school: "Curso e formação",
  hackathon: "Hackathon",
  competition: "Competição e desafio",
  challenge: "Competição e desafio",
  award: "Premiação",
  demo_day: "Demo day e pitch",
  startup_pitch: "Demo day e pitch",
  launch: "Lançamento",
  webinar: "Webinar",
  hybrid_event: "Evento híbrido",
  call_for_papers: "Chamada aberta",
  call_for_participation: "Chamada aberta",
  government_program: "Programa público",
  public_consultation: "Consulta pública",
};
export const eventTypeLabel = (value: string) => lookup(EVENT_TYPE_LABELS, value) as string;

const FORMAT_LABELS: Record<string, string> = {
  physical: "Presencial",
  online: "Online",
  hybrid: "Híbrido",
};
export const formatLabel = (value: string | null | undefined) => lookup(FORMAT_LABELS, value);

const STATUS_LABELS: Record<string, string> = {
  scheduled: "Agendado",
  ongoing: "Em andamento",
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

const REGION_LABELS: Record<string, string> = {
  North: "Norte",
  Northeast: "Nordeste",
  "Central-West": "Centro-Oeste",
  Southeast: "Sudeste",
  South: "Sul",
};
export const REGION_ORDER = ["North", "Northeast", "Central-West", "Southeast", "South"];
export const regionLabel = (value: string | null | undefined) => lookup(REGION_LABELS, value);

const PRICE_LABELS: Record<string, string> = {
  free: "Gratuito",
  paid: "Pago",
  mixed: "Gratuito e pago",
};
export const priceLabel = (value: string | null | undefined) => lookup(PRICE_LABELS, value);

const AVAILABILITY_LABELS: Record<string, string> = {
  registration_open: "Inscrições abertas",
  registration_open_limited_capacity: "Inscrições abertas · vagas limitadas",
  registration_announced: "Inscrições anunciadas",
  registration_page_published: "Página de inscrição publicada",
  registration_closed: "Inscrições encerradas",
  pre_registration_open: "Pré-inscrição aberta",
  pre_sale_registration: "Pré-venda",
  preload_sales_open: "Pré-venda aberta",
  interest_list: "Lista de interesse",
  waitlist_open: "Lista de espera",
  sold_out: "Esgotado",
};
export const availabilityLabel = (value: string | null | undefined) =>
  lookup(AVAILABILITY_LABELS, value);

const CONFIDENCE_LABELS: Record<string, string> = {
  high: "Confiança alta",
  medium: "Confiança média",
  low: "Confiança baixa",
};
export const confidenceLabel = (value: string | null | undefined) =>
  lookup(CONFIDENCE_LABELS, value);

const ORGANIZER_TYPE_LABELS: Record<string, string> = {
  company: "Empresa",
  companies: "Empresas",
  event_organizer: "Organizadora de eventos",
  scientific_community: "Comunidade científica",
  community: "Comunidade",
  technology_community: "Comunidade de tecnologia",
  community_event_organizer: "Comunidade organizadora",
  community_and_university: "Comunidade e universidade",
  industry_innovation_hub: "Hub de inovação industrial",
  university_and_professional_association: "Universidade e associação profissional",
  professional_association_and_university: "Associação profissional e universidade",
  university_research_group: "Grupo de pesquisa universitário",
  universities_and_research_institutions: "Universidades e instituições de pesquisa",
  business_support_organization: "Entidade de apoio empresarial",
  business_support_and_event_organizer: "Apoio empresarial e organização de eventos",
  academic_association_and_federal_institute: "Associação acadêmica e instituto federal",
  companies_and_innovation_hub: "Empresas e hub de inovação",
  cooperative: "Cooperativa",
  innovation_hub_and_business_support: "Hub de inovação e apoio empresarial",
  government_universities_and_associations: "Governo, universidades e associações",
  international_innovation_association: "Associação internacional de inovação",
  professional_network: "Rede profissional",
  government: "Governo",
  university: "Universidade",
};
export const organizerTypeLabel = (value: string | null | undefined) =>
  lookup(ORGANIZER_TYPE_LABELS, value);

const SOURCE_TYPE_LABELS: Record<string, string> = {
  official_event_website: "Site oficial do evento",
  official_organizer_website: "Site oficial do organizador",
  official_registration_page: "Página oficial de inscrição",
  official_association_website: "Site oficial de associação",
  university_website: "Site de universidade",
  government_website: "Site governamental",
  municipal_government_website: "Site da prefeitura",
  government_research_institution_website: "Instituição pública de pesquisa",
  official_social_media: "Rede social oficial",
  event_platform: "Plataforma de eventos",
  reliable_news_coverage: "Cobertura jornalística",
};
export const sourceTypeLabel = (value: string | null | undefined) =>
  lookup(SOURCE_TYPE_LABELS, value);

const LANGUAGE_LABELS: Record<string, string> = {
  "pt-BR": "Português",
  pt: "Português",
  en: "Inglês",
  es: "Espanhol",
};
export const languageLabel = (value: string) => LANGUAGE_LABELS[value] ?? value;

const MISSING_FIELD_LABELS: Record<string, string> = {
  start_time: "Horário de início",
  end_time: "Horário de término",
  registration_opening_date: "Abertura das inscrições",
  registration_closing_date: "Encerramento das inscrições",
  submission_deadline: "Prazo de submissão",
  venue_name: "Local",
  full_address: "Endereço completo",
  neighborhood: "Bairro",
  postal_code: "CEP",
  latitude: "Latitude",
  longitude: "Longitude",
  online_event_url: "Link online",
  streaming_url: "Transmissão",
  registration_url: "Link de inscrição",
  organizer_website: "Site do organizador",
  contact_email: "E-mail de contato",
  contact_phone: "Telefone de contato",
  free_or_paid_status: "Gratuito ou pago",
  minimum_ticket_price: "Preço mínimo",
  maximum_ticket_price: "Preço máximo",
  currency: "Moeda",
  student_or_community_discounts: "Descontos",
  accessibility_details: "Acessibilidade",
  capacity_or_availability_status: "Disponibilidade",
  official_logo_url: "Logo oficial",
  primary_event_image_url: "Imagem do evento",
  speakers: "Palestrantes",
  sponsors: "Patrocinadores",
};
export const missingFieldLabel = (value: string) => lookup(MISSING_FIELD_LABELS, value) as string;

const QUALITY_CHECK_LABELS: Record<string, string> = {
  all_published_events_have_future_or_active_dates: "Todos os eventos publicados têm data futura ou ativa",
  all_published_events_have_reliable_sources: "Todos os eventos publicados têm fonte confiável",
  all_source_urls_match_event_edition: "Os links correspondem à edição correta",
  duplicates_merged: "Registros duplicados foram unificados",
  images_verified_or_null: "Imagens verificadas ou deixadas em branco",
  unsupported_values_invented: "Valores sem evidência foram inventados",
  portuguese_and_english_search_terms_used: "Buscas em português e inglês",
  all_required_themes_investigated: "Todos os temas obrigatórios investigados",
  small_academic_government_and_community_events_considered:
    "Eventos pequenos, acadêmicos, públicos e comunitários considerados",
};
export const qualityCheckLabel = (value: string) => lookup(QUALITY_CHECK_LABELS, value) as string;
// For these checks `false` is the desirable outcome.
export const NEGATIVE_QUALITY_CHECKS = new Set(["unsupported_values_invented"]);

const GEOGRAPHY_FLAG_LABELS: Record<string, string> = {
  nationwide_completed: "Busca nacional",
  all_five_regions_completed: "As cinco regiões",
  all_states_and_federal_district_completed: "Todos os estados e o DF",
  south_additional_coverage_completed: "Cobertura adicional do Sul",
  parana_state_and_city_coverage_completed: "Paraná: estado e cidades",
  campos_gerais_dedicated_search_completed: "Campos Gerais (busca dedicada)",
  ponta_grossa_dedicated_search_completed: "Ponta Grossa (busca dedicada)",
};
export const geographyFlagLabel = (value: string) => lookup(GEOGRAPHY_FLAG_LABELS, value) as string;

const GEOGRAPHY_NAME_LABELS: Record<string, string> = {
  "Brazil nationwide": "Brasil (nacional)",
  "North Region": "Região Norte",
  "Northeast Region": "Região Nordeste",
  "Central-West Region": "Região Centro-Oeste",
  "Southeast Region": "Região Sudeste",
  "South Region": "Região Sul",
};
export const geographyNameLabel = (value: string) => GEOGRAPHY_NAME_LABELS[value] ?? value;

const REJECTION_REASON_LABELS: Record<string, string> = {
  review: "Em análise",
  rejected_conflict: "Rejeitado · fontes conflitantes",
  rejected_unverifiable: "Rejeitado · não verificável",
  rejected_past: "Rejeitado · já encerrado",
  rejected_out_of_scope: "Rejeitado · fora do escopo",
  low_confidence: "Confiança baixa",
};
export const rejectionReasonLabel = (value: string) =>
  lookup(REJECTION_REASON_LABELS, value) as string;

const IMAGE_TYPE_LABELS: Record<string, string> = {
  event_logo: "Logo do evento",
  banner: "Banner",
  poster: "Cartaz",
  venue_photo: "Foto do local",
  organizer_logo: "Logo do organizador",
};
export const imageTypeLabel = (value: string | null | undefined) =>
  lookup(IMAGE_TYPE_LABELS, value);
