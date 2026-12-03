"use client";

import { useState } from "react";

export interface QuantityInputProps {
  name: string;
  label: string;
  defaultValue?: number;
  min?: number;
  max?: number;
  onChange?: (value: number) => void;
}

export function QuantityInput({
  name,
  label,
  defaultValue = 1,
  min = 1,
  max = 99,
  onChange,
}: QuantityInputProps) {
  const [value, setValue] = useState(() => Math.min(Math.max(defaultValue, min), max));

  function update(next: number) {
    const clamped = Math.min(Math.max(Number.isFinite(next) ? Math.trunc(next) : min, min), max);
    setValue(clamped);
    onChange?.(clamped);
  }

  return (
    <div className="ts-qty" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`Decrease ${label.toLowerCase()}`}
        onClick={() => update(value - 1)}
        disabled={value <= min}
      >
        −
      </button>
      <input
        type="number"
        name={name}
        aria-label={label}
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => update(e.currentTarget.valueAsNumber)}
      />
      <button
        type="button"
        aria-label={`Increase ${label.toLowerCase()}`}
        onClick={() => update(value + 1)}
        disabled={value >= max}
      >
        +
      </button>
    </div>
  );
}
