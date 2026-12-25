const options = [
  { group: false, title: "Индивидуальный", hint: "Один клиент на каждое время" },
  { group: true, title: "Групповой", hint: "Несколько клиентов на одно время" },
];

type FormatChoiceProps = { group: boolean; onChange: (group: boolean) => void };

export function FormatChoice({ group, onChange }: FormatChoiceProps) {
  return (
    <fieldset>
      <legend className="mb-2 font-medium">Обычный формат</legend>
      <div className="grid gap-2">
        {options.map((option) => (
          <label
            key={option.title}
            className="grid cursor-pointer grid-cols-[auto_1fr] items-start gap-x-3 rounded-control border border-control-line bg-surface px-4 py-3 has-checked:border-accent has-checked:bg-accent-soft has-checked:inset-ring has-checked:inset-ring-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name="format"
              checked={group === option.group}
              onChange={() => onChange(option.group)}
              className="mt-0.5 size-5 accent-accent outline-none"
            />
            <span>
              <span className="block font-medium">{option.title}</span>
              <span className="text-ink-muted">{option.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
