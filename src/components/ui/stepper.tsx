"use client";

import { useId } from "react";
import { Icon, type IconName } from "./icon";

type StepperProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
};

export function Stepper({ label, value, min, max, onChange }: StepperProps) {
  const id = useId();
  // aria-disabled keeps focus on a button that has just reached the limit.
  const renderButton = (name: string, icon: IconName, next: number) => {
    const disabled = next < min || next > max;
    return (
      <button
        type="button"
        aria-label={name}
        aria-disabled={disabled}
        onClick={() => !disabled && onChange(next)}
        className="grid size-12 place-items-center rounded-control border border-control-line bg-surface hover:bg-sunken aria-disabled:cursor-not-allowed aria-disabled:opacity-40"
      >
        <Icon name={icon} />
      </button>
    );
  };

  return (
    <div className="grid gap-1.5">
      <span id={id} className="font-medium">
        {label}
      </span>
      <div role="group" aria-labelledby={id} className="flex items-center gap-2">
        {renderButton("Меньше", "minus", value - 1)}
        <output aria-live="polite" className="min-w-14 text-center text-xl font-semibold tabular-nums">
          {value}
        </output>
        {renderButton("Больше", "plus", value + 1)}
      </div>
    </div>
  );
}
