import type { ChangeEvent } from "react";
import { useCallback } from "react";
import { Input } from "#/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select";
import type { ReviewableFieldKey } from "#/core/audit/types";
import {
  formatInvoiceStatus,
  INVOICE_CATEGORIES,
  INVOICE_STATUSES,
} from "#/domain/invoices/schema";

export interface FieldControlProps {
  readonly disabled: boolean;
  readonly fieldKey: ReviewableFieldKey;
  readonly inputId: string;
  readonly onBlur: () => void;
  readonly onChange: (value: string) => void;
  readonly onManualEdit: (field: ReviewableFieldKey, value: string) => void;
  readonly value: string;
}

function getInputPlaceholder(fieldKey: ReviewableFieldKey): string | undefined {
  if (fieldKey === "tax_id") {
    return "Missing EU VAT ID";
  }
  if (fieldKey === "date") {
    return "YYYY-MM-DD";
  }
  return undefined;
}

export function FieldControl({
  disabled,
  fieldKey,
  inputId,
  onBlur,
  onChange,
  onManualEdit,
  value,
}: FieldControlProps) {
  const handleSelectChange = useCallback(
    (next: string) => {
      onChange(next);
      onManualEdit(fieldKey, next);
    },
    [fieldKey, onChange, onManualEdit]
  );

  const handleInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(event.target.value);
    },
    [onChange]
  );

  const handleInputBlur = useCallback(() => {
    onBlur();
    onManualEdit(fieldKey, value);
  }, [fieldKey, onBlur, onManualEdit, value]);

  if (fieldKey === "category") {
    return (
      <Select
        disabled={disabled}
        onValueChange={handleSelectChange}
        value={value}
      >
        <SelectTrigger id={inputId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {INVOICE_CATEGORIES.map((category) => (
            <SelectItem key={category} value={category}>
              {category}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (fieldKey === "status") {
    return (
      <Select
        disabled={disabled}
        onValueChange={handleSelectChange}
        value={value}
      >
        <SelectTrigger id={inputId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {INVOICE_STATUSES.map((statusOption) => (
            <SelectItem key={statusOption} value={statusOption}>
              {formatInvoiceStatus(statusOption)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  return (
    <Input
      className={
        fieldKey === "amount" || fieldKey === "tax_id" || fieldKey === "date"
          ? "font-mono tabular-nums"
          : undefined
      }
      disabled={disabled}
      id={inputId}
      onBlur={handleInputBlur}
      onChange={handleInputChange}
      placeholder={getInputPlaceholder(fieldKey)}
      value={value}
    />
  );
}
