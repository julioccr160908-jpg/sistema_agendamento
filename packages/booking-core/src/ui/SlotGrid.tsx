'use client';

/**
 * Grade de horários reutilizável (área pública e preview no painel).
 * recebe os slots já calculados; decisão de reserva fica com o app.
 */
import type { Slot } from '../domain/types';

export interface SlotGridProps {
  slots: Slot[];
  /** Slot atualmente selecionado (ISO UTC). */
  selected?: string | null;
  onSelect?: (slot: Slot) => void;
  disabled?: boolean;
}

const statusStyles: Record<Slot['status'], string> = {
  available:
    'border-neutral-200 bg-white text-neutral-900 hover:border-neutral-900 hover:bg-neutral-50',
  booked: 'cursor-not-allowed border-transparent bg-neutral-100 text-neutral-400 line-through',
  blocked: 'cursor-not-allowed border-transparent bg-neutral-100 text-neutral-300',
};

export function SlotGrid({ slots, selected, onSelect, disabled }: SlotGridProps) {
  if (slots.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-200 p-4 text-center text-sm text-neutral-500">
        Nenhum horário para este dia.
      </p>
    );
  }

  return (
    <div role="listbox" aria-label="Horários disponíveis" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {slots.map((slot) => {
        const isSel = selected === slot.startsAtUtc;
        const canPick = !disabled && slot.status === 'available';
        return (
          <button
            key={slot.startsAtUtc}
            type="button"
            role="option"
            aria-selected={isSel}
            disabled={!canPick}
            onClick={() => canPick && onSelect?.(slot)}
            style={
              isSel
                ? {
                    borderColor: 'var(--color-primary, #171717)',
                    backgroundColor: 'var(--color-primary, #171717)',
                    color: '#ffffff',
                  }
                : undefined
            }
            className={`rounded-lg border px-2 py-2 text-sm font-medium transition-colors ${statusStyles[slot.status]}`}
          >
            {slot.label}
          </button>
        );
      })}
    </div>
  );
}
