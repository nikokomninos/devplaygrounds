"use client";

import { Icon } from "@iconify/react/offline";
import sortIcon from "@iconify-icons/tabler/arrows-sort";
import ascendingIcon from "@iconify-icons/tabler/sort-ascending";
import descendingIcon from "@iconify-icons/tabler/sort-descending";
import { Select, SelectItem } from "@/components/ui/select";

interface SortControlsProps {
  sort: string;
  order: string;
  dashboard?: boolean;
  relevance?: boolean;
  disabled?: boolean;
  onChange: (updates: { sort?: string; order?: string }) => void;
}

/** Keeps sort fields and direction separate across playground lists. */
export default function SortControls({
  sort,
  order,
  dashboard,
  relevance,
  disabled,
  onChange,
}: SortControlsProps) {
  const fields = [
    ...(relevance ? [{ value: "relevance", label: "Relevance" }] : []),
    { value: "published", label: "Publish date" },
    { value: "updated", label: "Updated date" },
    ...(dashboard
      ? [
          { value: "created", label: "Created date" },
          { value: "title", label: "Title" },
        ]
      : []),
  ];
  const label = fields.find((field) => field.value === sort)?.label ?? sort;
  const effectiveOrder = sort === "relevance" ? "desc" : order;
  const direction = effectiveOrder === "asc" ? "Ascending" : "Descending";

  return (
    <div className="flex flex-wrap items-center gap-4">
      <label className="flex items-center gap-2" title={`Sort by ${label}`}>
        <Icon icon={sortIcon} width={16} height={16} aria-hidden="true" />
        <Select
          aria-label="Sort playgrounds"
          value={sort}
          disabled={disabled}
          onValueChange={(value) =>
            onChange(
              value === "relevance"
                ? { sort: value, order: "desc" }
                : { sort: value },
            )
          }
        >
          {fields.map((field) => (
            <SelectItem key={field.value} value={field.value}>
              {field.label}
            </SelectItem>
          ))}
        </Select>
      </label>
      <label className="flex items-center gap-2" title={direction}>
        <Icon
          icon={effectiveOrder === "asc" ? ascendingIcon : descendingIcon}
          width={16}
          height={16}
          aria-hidden="true"
        />
        <Select
          aria-label="Sort order"
          value={effectiveOrder}
          disabled={disabled || sort === "relevance"}
          onValueChange={(value) => onChange({ order: value })}
        >
          <SelectItem value="asc">Ascending</SelectItem>
          <SelectItem value="desc">Descending</SelectItem>
        </Select>
      </label>
    </div>
  );
}
