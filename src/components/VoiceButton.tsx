import { useState, useCallback } from 'react';
import { Mic, MicOff, Loader2 } from 'lucide-react';
import { listen, isSpeechRecognitionSupported } from '@/lib/voice';
import type { Language } from '@/lib/types';
import { t } from '@/lib/i18n';

interface VoiceButtonProps {
  lang: Language;
  onResult: (text: string) => void;
  promptKey?: string;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

/**
 * A microphone button that performs real speech recognition and passes the
 * final transcript to onResult. When speech recognition is unsupported it is
 * disabled and shows a tooltip-style message.
 */
export function VoiceButton({
  lang,
  onResult,
  promptKey,
  disabled,
  size = 'md',
  label,
}: VoiceButtonProps) {
  const supported = isSpeechRecognitionSupported();
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onClick = useCallback(async () => {
    if (!supported) {
      setError(t(lang, 'voice_unavailable'));
      return;
    }
    setError(null);
    setListening(true);
    try {
      const text = await listen({
        lang,
        onError: (e) => setError(e === 'mic' ? t(lang, 'mic_unavailable') : e),
      });
      if (text) onResult(text);
    } catch {
      // Error already surfaced via onError; ignore rejection here.
    } finally {
      setListening(false);
    }
  }, [lang, onResult, supported]);

  const sizes = {
    sm: 'h-9 w-9',
    md: 'h-11 w-11',
    lg: 'h-14 w-14',
  };
  const iconSizes = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-6 w-6',
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || listening || !supported}
        className={`relative inline-flex items-center justify-center rounded-full transition-all
          ${sizes[size]}
          ${
            listening
              ? 'bg-rose-500 text-white'
              : supported
                ? 'bg-brand-600 text-white hover:bg-brand-700'
                : 'bg-slate-200 text-slate-400'
          }
          focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2
          disabled:cursor-not-allowed`}
        title={promptKey ? t(lang, promptKey) : label}
        aria-label={promptKey ? t(lang, promptKey) : label ?? 'Voice input'}
      >
        {listening ? (
          <>
            <span className="pulse-ring absolute inset-0 rounded-full text-rose-500" />
            <Loader2 className={`${iconSizes[size]} animate-spin`} />
          </>
        ) : supported ? (
          <Mic className={iconSizes[size]} />
        ) : (
          <MicOff className={iconSizes[size]} />
        )}
      </button>
      {label && (
        <span className="text-[11px] font-medium text-slate-500">{label}</span>
      )}
      {error && (
        <span className="mt-1 max-w-[12rem] text-center text-[11px] font-medium text-rose-600">
          {error}
        </span>
      )}
    </div>
  );
}
