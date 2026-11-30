import { useState } from 'react';
import { VoiceButton } from './VoiceButton';
import { useApp } from '@/lib/app-context';
import { t } from '@/lib/i18n';

interface VoiceInputProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  promptKey: string;
  type?: 'text' | 'number';
  disabled?: boolean;
  id?: string;
}

/**
 * A text input paired with a real voice-recognition mic button. Recognized
 * speech populates the field and is fully editable as a fallback.
 */
export function VoiceInput({
  value,
  onChange,
  placeholder,
  promptKey,
  type = 'text',
  disabled,
  id,
}: VoiceInputProps) {
  const { lang } = useApp();
  const [interim, setInterim] = useState('');

  return (
    <div className="flex items-stretch gap-2">
      <input
        id={id}
        type={type}
        className="input"
        value={value}
        placeholder={interim ? interim : placeholder}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        inputMode={type === 'number' ? 'decimal' : undefined}
      />
      <VoiceButton
        lang={lang}
        promptKey={promptKey}
        onResult={(text) => {
          setInterim('');
          onChange(text);
        }}
        disabled={disabled}
      />
    </div>
  );
}
