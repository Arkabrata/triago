/* eslint-disable @next/next/no-img-element */

// Logos from simple-icons (CC0) where the brand allows it. Slack, Microsoft,
// OpenAI and xAI don't, so those use a neutral lettered tile instead.
// You can drop official assets into public/integrations/ per each brand's guidelines.
const LOGOS: Record<string, { src?: string; letter?: string; color: string; name: string }> = {
  github: { src: "/integrations/github.svg", color: "#181717", name: "GitHub" },
  slack: { letter: "S", color: "#4A154B", name: "Slack" },
  teams: { letter: "T", color: "#5059C9", name: "Microsoft Teams" },
  zoom: { src: "/integrations/zoom.svg", color: "#0B5CFF", name: "Zoom" },
  meet: { src: "/integrations/googlemeet.svg", color: "#00897B", name: "Google Meet" },
  webhook: { letter: "{}", color: "#475569", name: "Webhook" },
  claude: { src: "/integrations/claude.svg", color: "#D97757", name: "Claude" },
  chatgpt: { letter: "G", color: "#10A37F", name: "ChatGPT" },
  grok: { letter: "X", color: "#111111", name: "Grok" },
  triago: { src: "/logo.svg", color: "#6366f1", name: "Triago" },
};

export type LogoId = keyof typeof LOGOS;

export function IntegrationLogo({ id, size = 36 }: { id: LogoId; size?: number }) {
  const logo = LOGOS[id];
  if (logo.src) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-lg bg-white p-1.5 ring-1 ring-black/10"
        style={{ width: size, height: size }}
      >
        <img src={logo.src} alt={`${logo.name} logo`} className="h-full w-full" />
      </span>
    );
  }
  return (
    <span
      aria-label={`${logo.name} logo`}
      role="img"
      className="inline-flex shrink-0 items-center justify-center rounded-lg font-bold text-white"
      style={{ width: size, height: size, background: logo.color, fontSize: size * 0.42 }}
    >
      {logo.letter}
    </span>
  );
}
