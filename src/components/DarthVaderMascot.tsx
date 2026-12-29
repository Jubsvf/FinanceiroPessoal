import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { Language, UI_TEXT } from '../i18n/translations';

export type VaderMood = 'happy' | 'tight' | 'alert' | 'empty';

interface DarthVaderMascotProps {
  lang: Language;
  mood: VaderMood;
}

interface DialogueLine {
  speaker: 'obiwan' | 'anakin';
  name: string;
  text: string;
  stage?: string;
  durationMs: number;
}

const YOUTUBE_VIDEO_ID = 'HHlsThVT4NE';
const YOUTUBE_WATCH_URL = `https://youtu.be/${YOUTUBE_VIDEO_ID}`;
const YOUTUBE_EMBED_URL = `https://www.youtube-nocookie.com/embed/${YOUTUBE_VIDEO_ID}?rel=0&modestbranding=1`;

const MUSTAFAR_DIALOGUE: DialogueLine[] = [
  {
    speaker: 'obiwan',
    name: 'Obi-Wan Kenobi',
    text: "It's over, Anakin! I have the high ground!",
    stage: 'Mustafar — lava river',
    durationMs: 3200,
  },
  {
    speaker: 'anakin',
    name: 'Anakin Skywalker',
    text: 'You underestimate my power!',
    durationMs: 2500,
  },
  {
    speaker: 'obiwan',
    name: 'Obi-Wan Kenobi',
    text: "Don't try it.",
    stage: 'The leap',
    durationMs: 2400,
  },
  {
    speaker: 'obiwan',
    name: 'Obi-Wan Kenobi',
    text: 'You were the Chosen One! It was said that you would destroy the Sith, not join them! Bring balance to the Force, not leave it in darkness!',
    stage: 'Defeated on the volcanic bank',
    durationMs: 6500,
  },
  {
    speaker: 'anakin',
    name: 'Anakin Skywalker',
    text: 'I hate you!',
    durationMs: 2400,
  },
  {
    speaker: 'obiwan',
    name: 'Obi-Wan Kenobi',
    text: 'You were my brother, Anakin. I loved you.',
    stage: 'Farewell',
    durationMs: 3800,
  },
];

function VaderSvg({ mood }: { mood: VaderMood }) {
  const saberCore = mood === 'alert' ? '#FCA5A5' : '#D9F99D';
  const saberGlow = mood === 'alert' ? '#DC2626' : '#4ADE80';

  return (
    <svg
      viewBox="0 0 88 88"
      className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-md select-none"
      aria-hidden="true"
    >
      <defs>
        <filter id="vaderSaberGlow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="2.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="vaderHelmetGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3B4248" />
          <stop offset="48%" stopColor="#1C2024" />
          <stop offset="100%" stopColor="#0E1012" />
        </linearGradient>
      </defs>

      <g className="saber-glow">
        <line
          x1="60"
          y1="56"
          x2="78"
          y2="16"
          stroke={saberGlow}
          strokeWidth="6.5"
          strokeLinecap="round"
          filter="url(#vaderSaberGlow)"
          opacity="0.85"
        />
        <line
          x1="60"
          y1="56"
          x2="78"
          y2="16"
          stroke={saberCore}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>

      <rect
        x="55"
        y="53"
        width="6"
        height="13"
        rx="2"
        transform="rotate(24 58 59)"
        fill="#4B5563"
        stroke="#111827"
        strokeWidth="1"
      />
      <rect
        x="56"
        y="56"
        width="5"
        height="2.5"
        rx="0.5"
        transform="rotate(24 58 59)"
        fill="#111827"
      />

      <path
        d="M17 78 C19 56, 30 51, 41 51 C52 51, 61 56, 63 78 Z"
        fill="#16191D"
        stroke="#0B0D0F"
        strokeWidth="1.5"
      />
      <path
        d="M23 56 C27 52, 53 52, 57 56 L55 62 C47 59, 33 59, 25 62 Z"
        fill="#272C31"
      />

      <rect
        x="34"
        y="61"
        width="14"
        height="11"
        rx="2"
        fill="#23282D"
        stroke="#0B0D0F"
        strokeWidth="1"
      />
      <rect
        x="36"
        y="63"
        width="4"
        height="2.4"
        rx="0.6"
        fill="#EF4444"
        className="vader-led"
      />
      <rect x="42" y="63" width="4" height="2.4" rx="0.6" fill="#22C55E" />
      <rect x="36" y="67" width="4" height="2.4" rx="0.6" fill="#3B82F6" />
      <rect x="42" y="67" width="4" height="2.4" rx="0.6" fill="#9CA3AF" />

      <circle cx="58" cy="59" r="4.5" fill="#1F2429" stroke="#0B0D0F" strokeWidth="1" />

      <path
        d="M18 46 C18 24, 28 15, 41 15 C54 15, 64 24, 64 46 L68 53 C68 55, 64 56, 59 55 L56 49 L26 49 L23 55 C18 56, 14 55, 14 53 Z"
        fill="url(#vaderHelmetGrad)"
        stroke="#0B0D0F"
        strokeWidth="1.5"
      />
      <path
        d="M31 20 C35 17, 45 17, 49 20"
        fill="none"
        stroke="#6B7280"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
      <line x1="41" y1="15" x2="41" y2="29" stroke="#0B0D0F" strokeWidth="2" />

      <ellipse
        cx="33"
        cy="34.5"
        rx="6"
        ry="4.3"
        fill={mood === 'alert' ? '#450A0A' : '#090B0C'}
        stroke="#374151"
        strokeWidth="1"
      />
      <ellipse
        cx="49"
        cy="34.5"
        rx="6"
        ry="4.3"
        fill={mood === 'alert' ? '#450A0A' : '#090B0C'}
        stroke="#374151"
        strokeWidth="1"
      />
      <circle
        cx="31.2"
        cy="33"
        r="1.3"
        fill={mood === 'alert' ? '#FCA5A5' : '#94A3B8'}
        opacity="0.7"
      />
      <circle
        cx="47.2"
        cy="33"
        r="1.3"
        fill={mood === 'alert' ? '#FCA5A5' : '#94A3B8'}
        opacity="0.7"
      />

      <path
        d="M41 37 L50 51 L32 51 Z"
        fill="#1F2429"
        stroke="#0B0D0F"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <line x1="36.5" y1="43" x2="35" y2="50" stroke="#6B7280" strokeWidth="1.1" />
      <line x1="39.5" y1="41.5" x2="39" y2="50" stroke="#6B7280" strokeWidth="1.1" />
      <line x1="42.5" y1="41.5" x2="43" y2="50" stroke="#6B7280" strokeWidth="1.1" />
      <line x1="45.5" y1="43" x2="47" y2="50" stroke="#6B7280" strokeWidth="1.1" />
      <circle cx="32.5" cy="49.5" r="2.2" fill="#374151" stroke="#0B0D0F" strokeWidth="0.8" />
      <circle cx="49.5" cy="49.5" r="2.2" fill="#374151" stroke="#0B0D0F" strokeWidth="0.8" />
    </svg>
  );
}

const EMBERS = [
  { x: 48, y: 146, r: 1.7, delay: '0s' },
  { x: 112, y: 152, r: 1.4, delay: '0.7s' },
  { x: 176, y: 148, r: 2.0, delay: '1.3s' },
  { x: 245, y: 150, r: 1.5, delay: '0.4s' },
  { x: 308, y: 145, r: 1.8, delay: '1.8s' },
  { x: 368, y: 149, r: 1.3, delay: '1.0s' },
  { x: 215, y: 155, r: 1.6, delay: '2.2s' },
];

function MustafarScene({ activeIndex }: { activeIndex: number }) {
  const obiSpeaking = MUSTAFAR_DIALOGUE[activeIndex]?.speaker === 'obiwan';
  const anakinSpeaking = MUSTAFAR_DIALOGUE[activeIndex]?.speaker === 'anakin';
  const isLeap = activeIndex === 2;
  const isDefeated = activeIndex >= 3;
  const isAngry = activeIndex === 4;
  const isFarewell = activeIndex === 5;

  return (
    <div
      key={isAngry ? 'angry' : isLeap ? 'leap' : 'calm'}
      className={`relative rounded-xl overflow-hidden border border-[#4A2518] bg-[#160B08] ${
        isLeap || isAngry ? 'mustafar-shake' : ''
      }`}
    >
      <svg
        viewBox="0 0 420 190"
        className="w-full h-48 sm:h-52 block"
        role="img"
        aria-label="Obi-Wan Kenobi on the high ground facing Anakin Skywalker on Mustafar"
      >
        <defs>
          <linearGradient id="mustafarSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isAngry ? '#220605' : '#120807'} />
            <stop offset="55%" stopColor={isAngry ? '#6B1710' : '#3B1510'} />
            <stop offset="100%" stopColor={isAngry ? '#DC2626' : '#9A3412'} />
          </linearGradient>
          <linearGradient id="lavaGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#B45309" />
            <stop offset="50%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#DC2626" />
          </linearGradient>
          <filter id="saberBlur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width="420" height="190" fill="url(#mustafarSky)" />

        <path
          d="M0 112 L52 62 L98 98 L155 54 L220 105 L285 58 L350 96 L420 68 L420 155 L0 155 Z"
          fill="#220F0C"
          opacity="0.72"
        />

        <path
          d="M0 152 Q110 140, 210 154 T420 148 L420 190 L0 190 Z"
          fill="url(#lavaGrad)"
          opacity={isAngry ? 1 : 0.92}
        />
        <g className="mustafar-lava" opacity="0.65">
          <path
            d="M12 166 Q125 156, 232 168 T408 162"
            fill="none"
            stroke="#FDE68A"
            strokeWidth="2.2"
          />
          <path
            d="M40 179 Q160 172, 285 181 T410 175"
            fill="none"
            stroke="#FED7AA"
            strokeWidth="1.5"
          />
        </g>

        <path
          d="M0 98 L142 98 L192 162 L0 162 Z"
          fill="#1F1411"
          stroke="#562B1D"
          strokeWidth="1.5"
        />
        <path
          d="M236 160 L276 136 L420 136 L420 162 L236 162 Z"
          fill="#1B120F"
          stroke="#562B1D"
          strokeWidth="1.5"
        />

        {EMBERS.map((em, i) => (
          <circle
            key={i}
            cx={em.x}
            cy={em.y}
            r={em.r}
            fill={i % 2 === 0 ? '#FDE68A' : '#FB923C'}
            className="mustafar-ember"
            style={{ animationDelay: em.delay }}
          />
        ))}

        {isDefeated && (
          <g transform="translate(302, 134)">
            <circle cx="0" cy="0" r="8" fill="#44403C" className="mustafar-smoke" />
            <circle
              cx="14"
              cy="4"
              r="10"
              fill="#57534E"
              className="mustafar-smoke"
              style={{ animationDelay: '0.9s' }}
            />
            <circle
              cx="-10"
              cy="5"
              r="7"
              fill="#44403C"
              className="mustafar-smoke"
              style={{ animationDelay: '1.7s' }}
            />
          </g>
        )}

        {/* Obi-Wan */}
        <g
          transform={
            isFarewell
              ? 'translate(68, 41)'
              : isDefeated
                ? 'translate(106, 41)'
                : 'translate(88, 41)'
          }
          opacity={obiSpeaking ? 1 : 0.78}
          className="transition-all duration-700"
        >
          <path
            d="M2 57 L8 26 L26 26 L32 57 Z"
            fill="#5C4033"
            stroke="#2D1B14"
            strokeWidth="1"
          />
          <path d="M11 26 L17 48 L23 26 Z" fill="#D6C2A3" opacity="0.92" />
          <circle cx="17" cy="17" r="8" fill="#E8C3A0" />
          <path d="M10 15 C11 9, 23 9, 24 15 Z" fill="#8C5A3C" />
          <path d="M12 20 Q17 26, 22 20" fill="#8C5A3C" />
          {!isFarewell && (
            <g className={isLeap ? 'obi-slash-arm' : ''}>
              <line
                x1="28"
                y1="38"
                x2={isDefeated ? '58' : '68'}
                y2={isDefeated ? '46' : '22'}
                stroke="#38BDF8"
                strokeWidth="5.2"
                strokeLinecap="round"
                filter="url(#saberBlur)"
              />
              <line
                x1="28"
                y1="38"
                x2={isDefeated ? '58' : '68'}
                y2={isDefeated ? '46' : '22'}
                stroke="#E0F2FE"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          )}
        </g>

        {/* Anakin */}
        <g
          className={isLeap ? 'mustafar-leap' : 'transition-all duration-700'}
          style={{ transformBox: 'view-box', transformOrigin: '312px 104px' }}
          transform={
            isLeap
              ? undefined
              : isDefeated
                ? 'translate(284, 108) rotate(56 18 28)'
                : activeIndex === 1
                  ? 'translate(278, 74)'
                  : 'translate(296, 79)'
          }
          opacity={anakinSpeaking ? 1 : isFarewell ? 0.65 : 0.85}
        >
          <path
            d="M4 57 L10 26 L26 26 L32 57 Z"
            fill="#1E1B18"
            stroke="#0C0A09"
            strokeWidth="1"
          />
          <circle cx="18" cy="17" r="8" fill="#E3BC98" />
          <path d="M10 16 C11 8, 25 8, 26 16 Z" fill="#3F2D21" />
          <circle cx="15" cy="17" r="1.2" fill="#FACC15" />
          <circle cx="21" cy="17" r="1.2" fill="#FACC15" />
          {!isDefeated && (
            <>
              <line
                x1="8"
                y1="37"
                x2="-30"
                y2="14"
                stroke="#3B82F6"
                strokeWidth="5"
                strokeLinecap="round"
                filter="url(#saberBlur)"
              />
              <line
                x1="8"
                y1="37"
                x2="-30"
                y2="14"
                stroke="#DBEAFE"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>
          )}
        </g>

        {isLeap && (
          <g className="clash-pulse" transform="translate(178, 72)">
            <circle r="24" fill="#FDE68A" opacity="0.38" />
            <circle r="10" fill="#FFFFFF" opacity="0.92" />
            <line x1="-18" y1="-12" x2="18" y2="12" stroke="#FEF08A" strokeWidth="2" />
            <line x1="16" y1="-14" x2="-16" y2="14" stroke="#7DD3FC" strokeWidth="2" />
          </g>
        )}
      </svg>

      {MUSTAFAR_DIALOGUE[activeIndex]?.stage && (
        <div className="absolute top-2.5 left-3 text-[10px] font-mono uppercase tracking-wider text-[#FDBA74]/95 bg-black/50 px-2 py-0.5 rounded">
          {MUSTAFAR_DIALOGUE[activeIndex].stage}
        </div>
      )}
    </div>
  );
}

export function DarthVaderMascot({ lang, mood }: DarthVaderMascotProps) {
  const t = UI_TEXT[lang].vader;
  const isEn = lang === 'en';
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [tipText, setTipText] = useState('');
  const [popping, setPopping] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const [easterOpen, setEasterOpen] = useState(false);
  const [easterTab, setEasterTab] = useState<'animation' | 'video'>('animation');
  const [lineIndex, setLineIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);

  const tipIdxRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const popTimerRef = useRef<number | null>(null);

  const tipsForMood =
    mood === 'empty'
      ? t.tipsEmpty
      : mood === 'alert'
        ? t.tipsNegative
        : mood === 'tight'
          ? t.tipsTight
          : t.tipsPositive;

  useEffect(() => {
    if (!easterOpen || easterTab !== 'animation' || !autoPlay) return;
    if (lineIndex >= MUSTAFAR_DIALOGUE.length - 1) {
      setAutoPlay(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setLineIndex((i) => Math.min(MUSTAFAR_DIALOGUE.length - 1, i + 1));
    }, MUSTAFAR_DIALOGUE[lineIndex].durationMs);
    return () => window.clearTimeout(timer);
  }, [easterOpen, easterTab, autoPlay, lineIndex]);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
    };
  }, []);

  const openEasterEgg = () => {
    setBubbleOpen(false);
    setEasterTab('animation');
    setLineIndex(0);
    setAutoPlay(true);
    setEasterOpen(true);
    setTapCount(0);
  };

  const closeEasterEgg = () => {
    setAutoPlay(false);
    setEasterOpen(false);
  };

  const handleTap = () => {
    setPopping(false);
    if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
    window.requestAnimationFrame(() => setPopping(true));
    popTimerRef.current = window.setTimeout(() => setPopping(false), 450);

    const nextCount = tapCount + 1;
    setTapCount(nextCount);
    if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => setTapCount(0), 1400);

    if (nextCount >= 3) {
      openEasterEgg();
      return;
    }

    const usePat = tipIdxRef.current % 3 === 2;
    const pool = usePat ? t.patReactions : tipsForMood;
    setTipText(pool[tipIdxRef.current % pool.length]);
    tipIdxRef.current += 1;
    setBubbleOpen(true);
  };

  const currentLine = MUSTAFAR_DIALOGUE[lineIndex];

  return (
    <>
      <div className="fixed right-3 bottom-20 lg:right-6 lg:bottom-6 z-30 flex flex-col items-end gap-2 pointer-events-none">
        {bubbleOpen && (
          <div className="pointer-events-auto max-w-[240px] rounded-2xl rounded-br-sm bg-[#FAF6EE] dark:bg-[#1B231A] border border-[#DFD6C5] dark:border-[#344332] shadow-lg px-3.5 py-2.5 text-xs text-[#1F211B] dark:text-[#EAF0E7] space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-[#3F5A36] dark:text-[#86C976]">
                {t.name}
              </p>
              <button
                type="button"
                onClick={() => setBubbleOpen(false)}
                aria-label={t.close}
                className="text-[#7A7566] hover:text-[#1F211B] dark:hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="leading-relaxed text-[11px] text-[#454137] dark:text-[#CDD8C8]">
              {tipText}
            </p>
            <button
              type="button"
              onClick={openEasterEgg}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#3F5A36] dark:text-[#86C976] hover:underline underline-offset-4 cursor-pointer"
            >
              <Sparkles className="h-3 w-3 shrink-0" />
              {t.highGroundBtn}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={handleTap}
          title={`${t.name} — ${t.tapHint}`}
          aria-label={`${t.name} — ${t.tapHint}`}
          className={`pointer-events-auto group relative rounded-full p-0.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3F5A36] ${
            popping ? 'vader-pop' : 'vader-idle'
          }`}
        >
          <VaderSvg mood={mood} />
          <span className="sr-only">{t.name}</span>
        </button>
      </div>

      {/* Modal Easter Egg: Animação (sem áudio sintetizado) + Vídeo original do YouTube */}
      {easterOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mustafar-title"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
            onClick={closeEasterEgg}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-xl max-h-[92vh] flex flex-col rounded-2xl bg-[#181210] border border-[#4A2518] shadow-2xl overflow-hidden text-[#F5EBE6]">
            <div className="px-5 py-3.5 border-b border-[#3B1E14] flex items-center justify-between gap-3">
              <div>
                <h2
                  id="mustafar-title"
                  className="text-sm font-semibold tracking-tight text-[#FDBA74]"
                >
                  {t.easterTitle}
                </h2>
                <p className="text-[11px] text-[#C8B2A6]">{t.easterNote}</p>
              </div>
              <button
                type="button"
                onClick={closeEasterEgg}
                aria-label={t.close}
                className="p-1.5 text-[#C8B2A6] hover:text-white rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 pt-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-0.5 rounded-lg bg-[#241814] border border-[#3B1E14] text-xs">
                <button
                  type="button"
                  onClick={() => setEasterTab('animation')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                    easterTab === 'animation'
                      ? 'bg-[#4A2518] text-[#FDE68A]'
                      : 'text-[#C8B2A6] hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {isEn ? 'Animation' : 'Animação'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setEasterTab('video');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                    easterTab === 'video'
                      ? 'bg-[#4A2518] text-[#FDE68A]'
                      : 'text-[#C8B2A6] hover:text-white'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  {isEn ? 'YouTube video' : 'Vídeo original'}
                </button>
              </div>

              <a
                href={YOUTUBE_WATCH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-[#FDBA74] hover:underline underline-offset-4"
              >
                YouTube
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="flex-1 overflow-y-auto table-scroll p-5 space-y-4">
              {easterTab === 'animation' ? (
                <>
                  <MustafarScene activeIndex={lineIndex} />

                  <div
                    key={lineIndex}
                    className={`dialogue-fade min-h-[100px] rounded-xl bg-[#241814] border px-4 py-3.5 flex flex-col justify-center ${
                      currentLine.speaker === 'obiwan'
                        ? 'border-[#1E3A5F]'
                        : 'border-[#5C1F1F]'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-mono uppercase tracking-wider font-semibold ${
                        currentLine.speaker === 'obiwan'
                          ? 'text-[#7DD3FC]'
                          : 'text-[#FCA5A5]'
                      }`}
                    >
                      {currentLine.name}
                    </p>
                    <p className="mt-1.5 text-sm sm:text-base font-medium leading-relaxed text-white">
                      &ldquo;{currentLine.text}&rdquo;
                    </p>
                  </div>

                  {/* Linha do tempo clicável */}
                  <div className="flex items-center gap-1.5">
                    {MUSTAFAR_DIALOGUE.map((line, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setAutoPlay(false);
                          setLineIndex(idx);
                        }}
                        aria-label={`${idx + 1}: ${line.name}`}
                        className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                          idx === lineIndex
                            ? line.speaker === 'obiwan'
                              ? 'bg-[#38BDF8]'
                              : 'bg-[#F87171]'
                            : idx < lineIndex
                              ? 'bg-[#FDBA74]/60'
                              : 'bg-[#3B261E]'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-[#B09A8E] tabular-nums">
                      {lineIndex + 1} / {MUSTAFAR_DIALOGUE.length}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={lineIndex === 0}
                        onClick={() => {
                          setAutoPlay(false);
                          setLineIndex((i) => Math.max(0, i - 1));
                        }}
                        aria-label={isEn ? 'Previous line' : 'Fala anterior'}
                        className="h-9 w-9 inline-flex items-center justify-center text-[#E5D3C8] bg-[#2D1F19] hover:bg-[#3A2820] disabled:opacity-35 rounded-lg cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (autoPlay) {
                            setAutoPlay(false);
                          } else {
                            if (lineIndex >= MUSTAFAR_DIALOGUE.length - 1) {
                              setLineIndex(0);
                            }
                            setAutoPlay(true);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#E5D3C8] bg-[#2D1F19] hover:bg-[#3A2820] rounded-lg cursor-pointer"
                      >
                        {autoPlay ? (
                          <>
                            <Pause className="h-3.5 w-3.5" />
                            {isEn ? 'Pause' : 'Pausar'}
                          </>
                        ) : lineIndex >= MUSTAFAR_DIALOGUE.length - 1 ? (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" />
                            {t.replayScene}
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            {t.playAuto}
                          </>
                        )}
                      </button>

                      {lineIndex < MUSTAFAR_DIALOGUE.length - 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAutoPlay(false);
                            setLineIndex((i) =>
                              Math.min(MUSTAFAR_DIALOGUE.length - 1, i + 1)
                            );
                          }}
                          className="inline-flex items-center gap-1 h-9 px-3.5 text-xs font-medium text-[#181210] bg-[#FDBA74] hover:bg-[#FB923C] rounded-lg cursor-pointer"
                        >
                          {t.nextLine}
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-[#4A2518] bg-black">
                    <iframe
                      src={YOUTUBE_EMBED_URL}
                      title="Star Wars — Obi-Wan vs Anakin (Mustafar High Ground)"
                      className="absolute inset-0 w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                  <p className="text-[11px] text-[#C8B2A6] text-center">
                    {isEn
                      ? 'Watch with the original movie voices. If YouTube blocks embedding, click "YouTube" above.'
                      : 'Assista com as vozes originais do filme. Se o player for bloqueado, clique em "YouTube" acima.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
