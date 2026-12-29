// frontend/lib/error-messages.ts
import axios from "axios";
import type { AudioMode } from "./audio";
import { FORMAT_NAMES } from "./convert";
import type { Quality } from "./tool-types";

type ErrorContext =
  | "auth-login"
  | "auth-register"
  | "project-create"
  | "project-delete"
  | "project-update"
  | "project-upload"
  | "project-download"
  | "project-process"
  | "project-cancel-process"
  | "project-load"           
  | "billing"
  | "upgrade"
  | "ai"
  | "account-profile"     
  | "account-password" 
  | "generic"
  | "assistant-suggest"
  | "project-reorder";


type ErrorInfo = {
  title: string;
  description: string;
};

// Texts of the error codes sent by the server (docs/F3-contratos.md, section 5)
const ERROR_TEXTS: Record<string, string> = {
  PERMISSION_DENIED: "Não tens permissão para fazer isto neste projeto.",
  QUOTA_EXCEEDED:
    "Esta execução precisa de {needed} operações e tens {available} disponíveis hoje.",
  PROJECT_BUSY: "Este projeto já está a ser processado. Espera que termine ou cancela.",
  RUN_FINISHED: "A execução já terminou ou está a guardar os resultados.",
  RUN_CANCELLED: "Execução cancelada. As operações foram devolvidas.",
  SOURCE_UNAVAILABLE: "Não foi possível ler os ficheiros do projeto. Tenta novamente.",
  PROCESSING_TIMEOUT: "O processamento parou por falta de resposta.",
  PROCESSING_INTERRUPTED: "O processamento foi interrompido. Tenta novamente.",
  INSUFFICIENT_STORAGE: "Não há espaço suficiente para processar. Tenta mais tarde.",
  PROCESSING_FAILED: "Não foi possível processar o ficheiro.",
  NO_AUDIO_STREAM: "O vídeo não tem som.",
  OUTPUT_CHECK_FAILED: "O resultado ficou com erros e foi descartado.",
  INVALID_VIDEO: "O vídeo está corrompido ou não pode ser lido.",
  INVALID_TRIM: "O recorte não é válido para a duração deste vídeo.",
  INVALID_SPEED: "A velocidade está fora dos valores permitidos.",
  INVALID_EXTRACTION:
    "Não é possível extrair essas imagens deste vídeo (máximo de 100).",
  PROFILE_NOT_ALLOWED: "Precisas de uma conta para editar vídeo.",
  INVALID_PARAMETERS: "A configuração desta ferramenta não é válida.",
  INVALID_CHAIN: 'Não é possível usar "{A}" com "{B}". Retira uma delas.',
  INSUFFICIENT_INPUTS: "Nenhuma ferramenta se aplica aos ficheiros deste projeto.",
  "INSUFFICIENT_INPUTS:merge": "São precisos pelo menos 2 vídeos para usar esta ferramenta.",
  "INSUFFICIENT_INPUTS:audio_remove": "Esta ferramenta precisa de pelo menos um vídeo.",
  "INSUFFICIENT_INPUTS:audio_replace": "Esta ferramenta precisa de pelo menos um vídeo.",
  "INSUFFICIENT_INPUTS:audio_extract": "Esta ferramenta precisa de pelo menos um vídeo.",
  UNSUPPORTED_TARGET_FORMAT: "Este formato não está disponível. Escolhe {formats}.",
  UNSUPPORTED_AUDIO: "O ficheiro de áudio não é válido. Usa MP3 ou M4A.",
  "LIMIT_EXCEEDED:audio_replace": "O ficheiro tem {value} MB e o limite do teu perfil é {max} MB.",
  LIMIT_EXCEEDED: "O total é {value} {unit} e o limite do teu perfil é {max} {unit}.",
  PRESET_TOO_SMALL: "Um conjunto precisa de pelo menos 2 ferramentas que se possam guardar.",
  PRESET_LIMIT: "Já tens 4 conjuntos guardados. Elimina um para guardares outro.",
  UNSUPPORTED_EFFECT: "Um dos efeitos não está disponível para este ficheiro.",
};

// Names of the tools that the errors and the notices mention
const TOOL_NAMES: Record<string, string> = {
  trim: "Recorte temporal",
  speed: "Velocidade",
  extract_frames: "Extrair fotogramas",
  merge: "Juntar vídeos",
  audio_remove: "Remover áudio",
  audio_replace: "Substituir áudio",
  audio_extract: "Extrair áudio",
  convert: "Converter formato",
};

export const toolName = (procedure: string) => TOOL_NAMES[procedure] ?? procedure;

export const formatNumber = (value: number) =>
  String(Math.round(value * 10) / 10).replace(".", ",");

export function errorText(code: string, details: Record<string, unknown> = {}) {
  const text = ERROR_TEXTS[`${code}:${details.tool}`] ?? ERROR_TEXTS[code] ?? ERROR_TEXTS.PROCESSING_FAILED;
  const [A, B] = Array.isArray(details.tools) ? details.tools.map(toolName) : [];
  const formats = Array.isArray(details.formats)
    ? details.formats.map((format) => FORMAT_NAMES[format as keyof typeof FORMAT_NAMES] ?? format).join(", ").replace(/, ([^,]*)$/, " ou $1")
    : undefined;
  const values: Record<string, unknown> = { ...details, A, B, formats };
  return text.replace(/\{(\w+)\}/g, (_, name) => {
    const value = values[name] ?? "?";
    return typeof value === "number" ? formatNumber(value) : String(value);
  });
}

// Code of a rejected request. The errors of the base have none.
export function errorCode(error: unknown): string | undefined {
  return axios.isAxiosError(error) ? error.response?.data?.code : undefined;
}

// Only this 409 has `serverVersion` and no `code` (docs/F3-contratos.md, section 5.3)
export function isVersionConflict(error: unknown) {
  if (!axios.isAxiosError(error) || error.response?.status !== 409) return false;
  const { data } = error.response;
  return data?.code === undefined && data?.serverVersion !== undefined;
}

export const CONFLICT_TEXTS = {
  title: "Conflito de edição",
  description: "O projeto foi alterado por outro utilizador. Atualizámos para a versão mais recente.",
};

// The limit of a file and the total of a merge have the same code
export function audioErrorText(error: unknown) {
  const { code, details } = (axios.isAxiosError(error) && error.response?.data) || {};
  return code ? errorText(code, { ...details, tool: "audio_replace" }) : AUDIO_TEXTS.uploadFailed;
}

export function refundText(refunded: number) {
  if (refunded <= 0) return null;
  return refunded === 1
    ? "Foi devolvida 1 operação."
    : `Foram devolvidas ${refunded} operações.`;
}

// Other texts about runs
export const RUN_TEXTS = {
  starting: "A iniciar",
  processing: "A processar…",
  finalizing: "A guardar os resultados",
  cancel: "Cancelar a execução",
  cancelled: "Execução cancelada",
  refunded: "As operações foram devolvidas.",
  withFailures: "Terminou com falhas",
  failed: "A execução falhou",
  close: "Fechar",
  seeResults: "Ver resultados",
  confirmTitle: "Execução em curso",
  confirmChange:
    "Este projeto está a ser processado. Se continuares, a execução é cancelada e as operações são devolvidas.",
  confirm: "Continuar",
  goBack: "Voltar",
  changeWhileSaving:
    "A execução está a guardar os resultados. A alteração conta para a próxima.",
  previewFailed: "Falha na pré-visualização",
  merging: "Passo: a juntar os vídeos",
  applyTitle: "Aplicar as ferramentas?",
  apply: "Aplicar",
  available: (operations: number) =>
    operations === 1 ? "Tens 1 disponível hoje." : `Tens ${operations} disponíveis hoje.`,
};

export function operationsText(operations: number) {
  if (operations === 0) return "Esta execução não gasta operações.";
  return `Esta execução gasta ${operations} ${operations === 1 ? "operação" : "operações"}.`;
}

const toolList = (procedures: string[]) =>
  procedures.map(toolName).join(", ").replace(/, ([^,]*)$/, " e $1");
const depend = (procedures: string[]) => (procedures.length === 1 ? "depende" : "dependem");

// Notices about the tools that a preset leaves out (REQ-F3-COM-033, REQ-F3-COM-034), and
// about the ones of one video that it applies to all of them (REQ-F3-COM-031)
export function presetSavedText(omitted: string[], conflicting: string[] = [], widened: string[] = [], done = "Conjunto guardado.") {
  const notices = [
    omitted.length > 0 &&
      `Conjunto guardado sem ${toolList(omitted)}, porque ${depend(omitted)} de ficheiros deste projeto.`,
    conflicting.length > 0 &&
      `Conjunto guardado sem ${toolList(conflicting)}, porque não podem aplicar-se as duas a todos os vídeos.`,
    ...widened.map((tool) => `No conjunto, ${toolName(tool)} passa a aplicar-se a todos os vídeos.`),
  ].filter(Boolean);
  return notices.join(" ") || done;
}

// An audio tool whose videos are gone left the project (REQ-F3-AUDIO-030)
export function removedToolText({ procedure, reason, name }: { procedure: string; reason: string; name?: string }) {
  const why = {
    VIDEO_DELETED: `o vídeo ${name} já não existe`,
    NO_VIDEOS: "o projeto já não tem vídeos",
    NO_FINAL_VIDEO: "o projeto já não tem vídeo final",
  }[reason];
  return `${toolName(procedure)} foi retirada, porque ${why}.`;
}

export const AUDIO_TEXTS = {
  title: "Gerir áudio",
  description: "Retira ou troca o som dos vídeos, ou guarda-o num ficheiro M4A.",
  mode: "Modo",
  modes: { audio_remove: "Remover", audio_replace: "Substituir", audio_extract: "Extrair M4A" } as Record<AudioMode, string>,
  target: "Aplicar a",
  each: "Todos os vídeos",
  final: "Vídeo final",
  file: (max?: number) => `Ficheiro (MP3 ou M4A${max === undefined ? "" : `, até ${formatNumber(max)} MB`})`,
  noFile: "Nenhum ficheiro escolhido",
  choose: "Escolher",
  uploading: "A carregar o ficheiro…",
  uploadFailed: "Não foi possível carregar o ficheiro. Tenta novamente.",
  saved: "No projeto",
  remove: "Retirar",
  silent: (names: string[]) => `Sem som: ${names.join(", ")}`,
  silentMark: "sem som",
  replaces: (names: string[]) => `Ao guardar, substitui: ${names.join("; ")}.`,
  preview: "Pré-visualizar",
  previewTimeout: "A pré-visualização demorou demasiado. Tenta novamente.",
  cancel: "Cancelar",
  save: "Guardar",
  download: "Descarregar",
};

export const CONVERT_TEXTS = {
  title: "Converter formato",
  description: "Escolhe o formato dos resultados. Os originais ficam iguais.",
  preset: "Predefinição",
  videos: "Vídeos",
  images: "Imagens",
  format: "Formato",
  none: "Não converter",
  quality: "Qualidade",
  qualities: { high: "Alta", medium: "Média", low: "Baixa" } as Record<Quality, string>,
  video: "Vídeo",
  final: "Vídeo final",
  current: "Formato atual",
  mode: "O que acontece",
  modes: { unchanged: "sem alteração", copy: "cópia sem perda", reencode: "recodificação" },
  size: "Tamanho estimado",
  sameFormat: (name: string) => `${name}: Este vídeo já está neste formato. A conversão conta 1 operação.`,
  cancel: "Cancelar",
  save: "Guardar",
};

// The users service answers some of these errors only with a text in English
export function presetErrorText(error: unknown, fallback: string) {
  const response = axios.isAxiosError(error) ? error.response : undefined;
  if (response && !response.data?.code) {
    return response.status === 409 ? "Já tens um conjunto com esse nome." : fallback;
  }
  return axios.isAxiosError(error) ? getErrorMessage("project-update", error).description : fallback;
}

export function presetAppliedText(omitted: string[], applied: boolean) {
  if (!applied) {
    return "O conjunto não foi aplicado, porque todas as ferramentas dependem de ficheiros de outro projeto.";
  }
  if (omitted.length === 0) return "Conjunto aplicado.";
  return `Conjunto aplicado sem ${toolList(omitted)}, porque ${depend(omitted)} de um ficheiro de outro projeto.`;
}

export const MERGE_TEXTS = {
  title: "Juntar vídeos",
  description: "O vídeo final segue a ordem da lista.",
  video: "Vídeo",
  duration: "Duração",
  adjustments: "Ajustes",
  order: "Ordem",
  up: "Subir",
  down: "Descer",
  separate: "fica separado",
  cancel: "Cancelar",
  save: "Guardar",
  position: (name: string, position: number, total: number) => `${name}: posição ${position} de ${total}`,
  totalDuration: (total: number, max: number | null) =>
    `Duração total: ${formatNumber(total)} s${max === null ? "" : ` de ${formatNumber(max)} s`}`,
  totalSize: (total: number, max: number | null) =>
    `Tamanho total: ${formatNumber(total)} MB${max === null ? "" : ` de ${formatNumber(max)} MB`}`,
};

// What the merge does to a video so that it fits the first one
export function adjustmentText({ resolution, bars, fps, silence }: {
  resolution?: string;
  bars?: boolean;
  fps?: number;
  silence?: boolean;
}) {
  return [
    resolution && resolution.replace("x", "×") + (bars ? " com barras" : ""),
    fps !== undefined && `${formatNumber(fps)} fps`,
    silence && "silêncio",
  ].filter(Boolean).join(", ");
}

export function getErrorMessage(
  context: ErrorContext,
  error?: unknown,
): ErrorInfo {
  // 1) Erros de rede (sem resposta)
  if (axios.isAxiosError(error) && !error.response) {
    return {
      title: "Sem ligação à internet",
      description:
        "Não foi possível comunicar com o servidor. Verifica a tua ligação e tenta novamente.",
    };
  }

  // 2) Código ou mensagem (string simples) vindos do backend
  const { data, status = 0 } = (axios.isAxiosError(error) && error.response) || {};
  // A plain text with a 5xx is about the server, and may name its services (REQ-F3-COM-028)
  const internal = context.startsWith("project-") && status >= 500 && status < 600;
  const backendMsg: string | undefined =
    typeof data?.code === "string"
      ? errorText(data.code, data.details)
      : typeof data === "string" && !internal
        ? data
        : undefined;

  if (data?.code === "QUOTA_EXCEEDED") {
    return { title: "Limite diário atingido", description: backendMsg! };
  }

  // 3) Contextos específicos
  switch (context) {
    case "auth-login":
      return {
        title: "Erro no login",
        description:
          backendMsg ??
          "Não foi possível iniciar sessão. Verifica as credenciais e tenta novamente.",
      };

    case "auth-register":
      return {
        title: "Erro no registo",
        description:
          backendMsg ??
          "Não foi possível concluir o registo. Verifica os dados inseridos e tenta novamente.",
      };

    case "project-create":
      return {
        title: "Erro ao criar projeto",
        description:
          backendMsg ??
          "Ocorreu um problema ao criar o projeto. Verifica a tua ligação e tenta novamente.",
      };

    case "project-upload":
      return {
        title: "Erro ao carregar imagens",
        description:
          backendMsg ??
          "As imagens não foram carregadas. Confirma o formato e o tamanho dos ficheiros e tenta novamente.",
      };

    case "project-download":
      return {
        title: "Erro no download",
        description:
          backendMsg ??
          "Não foi possível fazer o download do projeto. Tenta novamente mais tarde.",
      };

    case "project-process":
      return {
        title: "Falha no processamento",
        description:
          backendMsg ??
          "Ocorreu um erro ao processar o projeto. Tenta novamente. Se o problema persistir, verifica a tua ligação ou volta a tentar mais tarde.",
      };

    case "project-cancel-process":
      return {
        title: "Não foi possível cancelar o processamento",
        description:
          backendMsg ??
          "O cancelamento do processamento falhou. Verifica a tua ligação e tenta novamente.",
      };

    case "account-profile":
      return {
        title: "Erro ao atualizar perfil",
        description:
          backendMsg ??
          "Não foi possível atualizar os dados do perfil. Verifica a informação inserida e tenta novamente.",
      };

    case "account-password":
      return {
        title: "Erro ao atualizar password",
        description:
          backendMsg ??
          "Não foi possível atualizar a password. Confirma a password atual e tenta novamente.",
      };


    case "upgrade":
      return {
        title: "Erro ao atualizar o plano",
        description:
          backendMsg ??
          "Ocorreu um erro ao alterar o plano de subscrição. Tenta novamente.",
      };
    
    case "billing":
      return {
        title: "Erro na faturação",
        description:
          backendMsg ??
          "Ocorreu um erro ao gerir a tua subscrição ou método de pagamento. Verifica os dados e tenta novamente.",
      };

    case "ai":
      return {
        title: "Falha na IA",
        description:
          backendMsg ??
          "Não foi possível gerar sugestões da IA. Tenta novamente. Se o problema continuar, verifica a tua ligação à internet.",
      };

    case "project-load":
      return {
        title: "Erro ao carregar projeto",
        description:
          backendMsg ??
          "Não foi possível carregar o projeto. Verifica a tua ligação e tenta novamente.",
      };

    case "assistant-suggest":
      return {
        title: "Falha no processamento",
        description: "Falha no processamento. Tente novamente.",

      };

    case "project-reorder":
      return {
        title: "Erro ao aplicar sugestão",
        description:
          backendMsg ??
          "Não foi possível atualizar a sequência de ferramentas. Tenta novamente.",
      };

    default:
      return {
        title: "Ocorreu um erro",
        description:
          backendMsg ??
          "Algo correu mal. Tenta novamente ou volta a tentar mais tarde.",
      };
  }
}
