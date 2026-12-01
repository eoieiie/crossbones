import { ReactNode, useState } from 'react';
import { Icon } from '../icons/Icon';

export function KeepBackButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="cb-btn cb-keep-back" onClick={onClick} disabled={disabled}>
      <Icon name="lock" />
      Keep back
    </button>
  );
}

export function SelectionMode({
  sentences,
  recipientName,
  onConfirm,
  onCancel,
}: {
  sentences: string[];
  recipientName: string;
  onConfirm: (selected: string[]) => void;
  onCancel: () => void;
}) {
  const [checked, setChecked] = useState<Set<number>>(new Set());

  const handleToggle = (index: number) => {
    const newChecked = new Set(checked);
    if (newChecked.has(index)) {
      newChecked.delete(index);
    } else {
      newChecked.add(index);
    }
    setChecked(newChecked);
  };

  const handleConfirm = () => {
    const selected: string[] = [];
    // Iterate through sentences to maintain original order
    sentences.forEach((_, index) => {
      if (checked.has(index)) {
        selected.push(sentences[index]);
      }
    });
    onConfirm(selected);
  };

  const isDisabled = checked.size === 0;

  return (
    <fieldset className="cb-select-mode">
      <legend>Keep back from {recipientName}</legend>
      {sentences.map((sentence, index) => (
        <label key={index}>
          <input
            type="checkbox"
            checked={checked.has(index)}
            onChange={() => handleToggle(index)}
          />
          {sentence}
        </label>
      ))}
      <div className="cb-select-mode-footer">
        <button type="button" className="cb-btn" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="cb-btn cb-btn-primary"
          onClick={handleConfirm}
          disabled={isDisabled}
        >
          Keep back
        </button>
      </div>
    </fieldset>
  );
}

export function KeptBack({ children }: { children: ReactNode }) {
  return (
    <span className="cb-kept" data-testid="kept-back">
      <Icon name="lock" />
      {children}
    </span>
  );
}
