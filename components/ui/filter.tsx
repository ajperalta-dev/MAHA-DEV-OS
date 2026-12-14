import { ChevronDown, type LucideIcon } from "lucide-react";
export function Filter({
  items,
  value,
  onChange,
  icon: Icon,
  label,
}: {
  items: string[];
  value: number;
  onChange: (n: number) => void;
  icon?: LucideIcon;
  label: string;
}) {
  return (
    <label className="filter">
      {Icon && <Icon />}
      {items[value]}
      <ChevronDown size={14} />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {items.map((item, i) => (
          <option key={item} value={i}>
            {item}
          </option>
        ))}
      </select>
    </label>
  );
}
