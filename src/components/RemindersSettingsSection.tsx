import { useEffect, useState } from "react";
import { BellOff, BellRing, LogIn, Send, Share, Smartphone, SquarePlus } from "lucide-react";
import {
  getTestCooldownSeconds,
  readLastTestNotificationAt,
  readReminderEnvironment,
  requestNotificationPermission,
  writeLastTestNotificationAt,
  resolveReminderStatus,
  type ReminderEnvironment,
  type ReminderPrefs,
} from "../lib/notificationSupport";
import {
  disablePushOnDevice,
  enablePushOnDevice,
  isPushConfigured,
  sendTestPush,
  showLocalTestNotification,
} from "../lib/pushSubscription";
import { formatErrorMessage } from "../lib/errorUtils";
import { DailyDigestSettings } from "./DailyDigestSettings";

interface RemindersSettingsSectionProps {
  prefs: ReminderPrefs;
  onChangePrefs: (next: ReminderPrefs) => void;
  pendingReviewsCount: number;
  /** Signed-in user id; push reminders need an account. */
  userId: string | null;
  onOpenAuth: () => void;
  onNotify?: (message: string, kind?: "success" | "error") => void;
}

const CARD =
  "bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

const DENIED_HELP: Record<ReminderEnvironment["platform"], string> = {
  ios: "Para reativar: Ajustes do iPhone › Notificações › MedFlow › Permitir notificações.",
  android: "Para reativar: toque no cadeado ao lado do endereço › Permissões › Notificações › Permitir.",
  desktop: "Para reativar: clique no cadeado da barra de endereço e permita notificações para este site.",
};

const INSTALL_STEPS = [
  { Icon: Share, text: "No Safari, toque em Compartilhar." },
  { Icon: SquarePlus, text: "Escolha Adicionar à Tela de Início." },
  { Icon: Smartphone, text: "Abra o MedFlow pelo novo ícone e volte a esta tela." },
] as const;

/**
 * Settings block for reminders. Phase 1: permission onboarding (incl. the iOS
 * "add to home screen" requirement) and the app icon badge. Scheduled push
 * reminders build on the permission granted here.
 */
export function RemindersSettingsSection({
  prefs,
  onChangePrefs,
  pendingReviewsCount,
  userId,
  onOpenAuth,
  onNotify,
}: RemindersSettingsSectionProps) {
  const [env, setEnv] = useState<ReminderEnvironment>(() => readReminderEnvironment());
  const [requesting, setRequesting] = useState(false);
  const [busyPush, setBusyPush] = useState<"toggle" | "test" | null>(null);
  const [lastTestAt, setLastTestAt] = useState<number | null>(() => readLastTestNotificationAt());
  const [now, setNow] = useState(() => Date.now());
  const cooldownSeconds = getTestCooldownSeconds(lastTestAt, now);
  const isCoolingDown = cooldownSeconds > 0;

  // Tick only while the cooldown is running.
  useEffect(() => {
    if (!isCoolingDown) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isCoolingDown]);
  const canUsePush = isPushConfigured && userId !== null;
  const status = resolveReminderStatus(env);

  // Permission can change in system settings while the app is in background.
  useEffect(() => {
    const refresh = (): void => {
      if (document.visibilityState === "visible") setEnv(readReminderEnvironment());
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  async function handleEnable(): Promise<void> {
    setRequesting(true);
    const result = await requestNotificationPermission();
    setRequesting(false);
    setEnv(readReminderEnvironment());
    if (result === "granted") {
      if (canUsePush && userId) {
        try {
          await enablePushOnDevice(userId, env.platform);
          onChangePrefs({ ...prefs, pushEnabled: true });
        } catch (err) {
          onNotify?.(formatErrorMessage(err, "Não foi possível inscrever este aparelho."), "error");
          return;
        }
      }
      onNotify?.("Notificações ativadas neste aparelho.", "success");
    } else if (result === "denied") {
      onNotify?.("Notificações bloqueadas. Você pode reativar nas configurações.", "error");
    }
  }

  async function handleTogglePush(): Promise<void> {
    if (!canUsePush || !userId) return;
    setBusyPush("toggle");
    try {
      if (prefs.pushEnabled) {
        await disablePushOnDevice();
        onChangePrefs({ ...prefs, pushEnabled: false });
      } else {
        await enablePushOnDevice(userId, env.platform);
        onChangePrefs({ ...prefs, pushEnabled: true });
      }
    } catch (err) {
      onNotify?.(formatErrorMessage(err, "Não foi possível alterar os lembretes."), "error");
    } finally {
      setBusyPush(null);
    }
  }

  async function handleTest(): Promise<void> {
    if (getTestCooldownSeconds(lastTestAt, Date.now()) > 0) return;
    setBusyPush("test");
    const startedAt = Date.now();
    writeLastTestNotificationAt(startedAt);
    setLastTestAt(startedAt);
    setNow(startedAt);
    try {
      if (canUsePush && prefs.pushEnabled) {
        const result = await sendTestPush();
        if (result.sent > 0) {
          onNotify?.(
            result.sent === 1
              ? "Teste enviado. Deve chegar em alguns segundos."
              : `Teste enviado para ${result.sent} aparelhos. Deve chegar em alguns segundos.`,
            "success",
          );
        } else {
          onNotify?.("Nenhum aparelho inscrito recebeu o teste. Desative e ative os lembretes de novo.", "error");
        }
      } else {
        await showLocalTestNotification();
        onNotify?.("Notificação de teste exibida neste aparelho.", "success");
      }
    } catch (err) {
      onNotify?.(formatErrorMessage(err, "Não foi possível enviar o teste."), "error");
    } finally {
      setBusyPush(null);
    }
  }

  const badgeNeedsPermission = env.platform === "ios" && status !== "granted";

  return (
    <section aria-labelledby="section-reminders" className="flex flex-col gap-sm">
      <h2 id="section-reminders" className="font-title text-title-md text-on-surface">
        Lembretes
      </h2>

      <div className={`${CARD} divide-y divide-outline overflow-hidden`}>
        <div className="p-page-margin flex flex-col gap-md">
          <div className="flex items-start gap-md">
            <div
              className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
                status === "granted"
                  ? "bg-practice-container text-on-practice-container"
                  : status === "denied"
                    ? "bg-error-container text-error"
                    : "bg-primary-container text-primary"
              }`}
            >
              {status === "denied" ? (
                <BellOff className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <BellRing className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-col gap-xs min-w-0">
              <h3 className="font-title text-title-md text-on-surface">
                {status === "granted"
                  ? "Notificações ativadas neste aparelho"
                  : status === "denied"
                    ? "Notificações bloqueadas"
                    : status === "ios-install-required"
                      ? "Adicione o MedFlow à Tela de Início"
                      : status === "ios-outdated"
                        ? "Atualize o iPhone para receber notificações"
                        : status === "unsupported"
                          ? "Notificações indisponíveis neste navegador"
                          : "Receba avisos de revisões, provas e faltas"}
              </h3>
              <p className="font-body text-body-md text-on-surface-secondary text-pretty" role="status">
                {status === "granted"
                  ? "Os avisos também aparecem no topo de Hoje sempre que você abre o app."
                  : status === "denied"
                    ? DENIED_HELP[env.platform]
                    : status === "ios-install-required"
                      ? "No iPhone e no iPad, notificações só funcionam com o app instalado na Tela de Início."
                      : status === "ios-outdated"
                        ? "É preciso iOS 16.4 ou mais novo. Os avisos continuam aparecendo no topo de Hoje."
                        : status === "unsupported"
                          ? "No Android, use o Chrome. No iPhone, adicione o MedFlow à Tela de Início pelo Safari."
                          : "As notificações nunca mostram o conteúdo das suas anotações clínicas."}
              </p>
            </div>
          </div>

          {status === "ios-install-required" ? (
            <ol className="flex flex-col gap-sm pl-xs">
              {INSTALL_STEPS.map(({ Icon, text }, index) => (
                <li key={text} className="flex items-center gap-md">
                  <span className="w-6 h-6 rounded-full bg-surface-subtle border border-outline font-label text-label-sm text-on-surface-secondary tabular-nums flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <Icon className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="font-body text-body-md text-on-surface">{text}</span>
                </li>
              ))}
            </ol>
          ) : null}

          {status === "default" ? (
            <button
              type="button"
              disabled={requesting}
              onClick={() => void handleEnable()}
              className="self-start inline-flex items-center justify-center gap-xs px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <BellRing className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{requesting ? "Aguardando permissão..." : "Ativar notificações"}</span>
            </button>
          ) : null}
        </div>

        {status === "granted" && isPushConfigured && !userId ? (
          <div className="px-page-margin py-md flex items-center justify-between gap-md">
            <span className="font-body text-body-md text-on-surface-secondary text-pretty">
              Entre na sua conta para receber lembretes mesmo com o app fechado.
            </span>
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-xs px-md py-2 min-h-[40px] rounded-md bg-primary text-on-primary font-label text-body-medium shrink-0 transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Entrar</span>
            </button>
          </div>
        ) : null}

        {status === "granted" && canUsePush ? (
          <div className="px-page-margin py-md flex items-center justify-between gap-md">
            <div className="flex flex-col min-w-0">
              <span id="push-toggle-label" className="font-body text-body-medium text-on-surface">
                Receber lembretes neste aparelho
              </span>
              <span className="font-label text-label-sm text-on-surface-secondary">
                Funciona com o app fechado. Só contagens e nomes de disciplina, nunca suas anotações.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.pushEnabled}
              aria-labelledby="push-toggle-label"
              disabled={busyPush !== null}
              onClick={() => void handleTogglePush()}
              className={`relative inline-flex items-center w-11 h-6 rounded-full shrink-0 transition-colors duration-120 ease-out disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                prefs.pushEnabled ? "bg-primary" : "bg-outline-dashed"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block w-5 h-5 rounded-full bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.16)] transition-transform duration-120 ease-out ${
                  prefs.pushEnabled ? "translate-x-[22px]" : "translate-x-[2px]"
                }`}
              />
            </button>
          </div>
        ) : null}

        {status === "granted" && canUsePush && userId && prefs.pushEnabled ? (
          <DailyDigestSettings userId={userId} onNotify={onNotify} />
        ) : null}

        {status === "granted" ? (
          <div className="px-page-margin py-md flex items-center justify-between gap-md">
            <span className="font-body text-body-md text-on-surface-secondary text-pretty">
              {canUsePush && prefs.pushEnabled
                ? "Envia um push pelo servidor para todos os seus aparelhos inscritos."
                : "Mostra uma notificação local para conferir se este aparelho exibe lembretes."}
            </span>
            <button
              type="button"
              disabled={busyPush !== null || cooldownSeconds > 0}
              onClick={() => void handleTest()}
              className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium shrink-0 transition-colors duration-120 ease-out hover:bg-surface-subtle disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Send className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span className="tabular-nums">
                {busyPush === "test"
                  ? "Enviando..."
                  : cooldownSeconds > 0
                    ? `Aguarde ${cooldownSeconds}s`
                    : "Enviar teste"}
              </span>
            </button>
          </div>
        ) : null}

        {env.badgeApi ? (
          <div className="px-page-margin py-md flex items-center justify-between gap-md">
            <div className="flex flex-col min-w-0">
              <span id="badge-toggle-label" className="font-body text-body-medium text-on-surface">
                Contador no ícone do app
              </span>
              <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                {badgeNeedsPermission
                  ? "No iPhone, o contador precisa das notificações ativadas."
                  : pendingReviewsCount === 0
                    ? "Mostra as revisões pendentes · nenhuma agora"
                    : `Mostra as revisões pendentes · ${pendingReviewsCount} agora`}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.badgeEnabled}
              aria-labelledby="badge-toggle-label"
              onClick={() => onChangePrefs({ ...prefs, badgeEnabled: !prefs.badgeEnabled })}
              className={`relative inline-flex items-center w-11 h-6 rounded-full shrink-0 transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                prefs.badgeEnabled ? "bg-primary" : "bg-outline-dashed"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block w-5 h-5 rounded-full bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.16)] transition-transform duration-120 ease-out ${
                  prefs.badgeEnabled ? "translate-x-[22px]" : "translate-x-[2px]"
                }`}
              />
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
