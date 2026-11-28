"use client";

// From beUI's Availability Scheduler (MIT), for Oneg: the time field is Oneg's animated Select,
// the option list capped so the panel measures a small height and scrolls instead of unfolding
// all 48 options. Oneg's Select has no SelectValue, so the trigger shows the time's own label.

import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/motion/select";

export function TimeSelect({ value, onChange, open, onOpenChange, options }) {
  const label = options.find((o) => o.value === value)?.label ?? value;
  return (
    <Select value={value} onValueChange={onChange} open={open} onOpenChange={onOpenChange} className="w-full">
      <SelectTrigger className="tabular-nums">
        <span className="whitespace-nowrap">{label}</span>
      </SelectTrigger>
      <SelectContent>
        <div className="max-h-56 overflow-y-auto overscroll-contain">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="tabular-nums">
              {o.label}
            </SelectItem>
          ))}
        </div>
      </SelectContent>
    </Select>
  );
}
