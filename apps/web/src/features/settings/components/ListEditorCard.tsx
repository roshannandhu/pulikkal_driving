import { Plus } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { Select, type SelectOption } from '../../../components/ui/Select';
import { Switch } from '../../../components/ui/Switch';
import { useIsPhone } from '../../../components/ui/use-is-phone';

export interface ListEditorColumn<T> {
  key: keyof T & string;
  header: string;
  /** Tailwind width class of the table column. */
  width: string;
  /**
   * `code`: text that is fixed once the row is saved. `text`: free text. `money`: rupees in, paise out.
   * `select`: one of `options`. `switch`: on or off.
   */
  kind: 'code' | 'text' | 'money' | 'select' | 'switch';
  options?: SelectOption[];
  /** Applied to typed text (for example upper case without spaces). */
  clean?: (text: string) => string;
}

export interface ListEditorCardProps<T> {
  title: string;
  addLabel: string;
  /** What a row is, for the names of the table's fields: "Number of vehicle 2". */
  rowName: string;
  note?: string;
  emptyText?: string;
  rows: T[];
  columns: ListEditorColumn<T>[];
  /** Whether the row is already saved: its `code` column can no longer be changed. */
  isSaved: (row: T) => boolean;
  canEdit: boolean;
  error: string | null;
  saving: boolean;
  saveDisabled: boolean;
  onChange: (rows: T[]) => void;
  onAdd: () => void;
  onSave: () => void;
}

/**
 * A settings list with its own "Save": the licence-classes editor of SCR-SETTINGS with other columns
 * (docs/09 SCR-SETTINGS, cards 5 and 6). Rows are never deleted, only switched off. A table from
 * 768 px, one card per row on phones.
 */
export function ListEditorCard<T extends object>({
  title,
  addLabel,
  rowName,
  note,
  emptyText,
  rows,
  columns,
  isSaved,
  canEdit,
  error,
  saving,
  saveDisabled,
  onChange,
  onAdd,
  onSave,
}: ListEditorCardProps<T>) {
  const isPhone = useIsPhone();

  function update(idx: number, key: string, value: unknown) {
    onChange(rows.map((row, i) => (i === idx ? { ...row, [key]: value } : row)));
  }

  function field(row: T, idx: number, col: ListEditorColumn<T>, inTable: boolean) {
    const value = (row as Record<string, unknown>)[col.key];
    const cellName = `${col.header} of ${rowName} ${idx + 1}`;
    const name = inTable ? { 'aria-label': cellName } : { label: col.header };
    const wide = inTable ? 'w-full min-w-0' : undefined;

    if (col.kind === 'switch') {
      return (
        <Switch
          label={inTable ? <span className="sr-only">{cellName}</span> : col.header}
          checked={Boolean(value)}
          disabled={!canEdit}
          onCheckedChange={(checked) => update(idx, col.key, checked)}
        />
      );
    }
    if (col.kind === 'money') {
      return (
        <MoneyField
          {...name}
          wrapperClassName={wide}
          value={value as number}
          disabled={!canEdit}
          onChange={(p) => update(idx, col.key, p ?? 0)}
        />
      );
    }
    if (col.kind === 'select') {
      return (
        <Select
          {...name}
          wrapperClassName={wide}
          value={String(value)}
          options={col.options ?? []}
          disabled={!canEdit}
          onChange={(v) => update(idx, col.key, v)}
        />
      );
    }
    return (
      <Input
        {...name}
        wrapperClassName={wide}
        value={String(value)}
        disabled={!canEdit || (col.kind === 'code' && isSaved(row))}
        onChange={(e) => update(idx, col.key, col.clean ? col.clean(e.target.value) : e.target.value)}
      />
    );
  }

  return (
    <Card>
      <CardHeader
        action={
          canEdit ? (
            <Button variant="secondary" size="sm" icon={<Plus className="h-4 w-4" />} onClick={onAdd}>
              {addLabel}
            </Button>
          ) : undefined
        }
      >
        <CardTitle as="h2">{title}</CardTitle>
      </CardHeader>
      <CardBody className="space-y-4">
        {note && <p className="text-[13px] text-text-muted">{note}</p>}

        {error && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {error}
          </div>
        )}

        {rows.length === 0 ? (
          emptyText && <p className="text-[14px] text-text-secondary">{emptyText}</p>
        ) : isPhone ? (
          <div className="space-y-3">
            {rows.map((row, idx) => (
              <div key={idx} className="space-y-3 rounded-md border border-border bg-subtle p-4">
                {columns.map((col) => (
                  <div key={col.key}>{field(row, idx, col, false)}</div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="min-w-0 max-w-full overflow-x-auto">
            <table className="w-full min-w-[600px] table-fixed border-collapse" aria-label={title}>
              <colgroup>
                {columns.map((col) => (
                  <col key={col.key} className={col.width} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-border text-left text-[12px] font-bold uppercase tracking-[0.04em] text-text-secondary">
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className={col.kind === 'switch' ? 'py-2 text-center' : 'py-2 pr-2'}
                    >
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row, idx) => (
                  <tr key={idx}>
                    {columns.map((col) =>
                      col.kind === 'switch' ? (
                        <td key={col.key} className="py-4 align-top text-center">
                          <div className="flex justify-center">{field(row, idx, col, true)}</div>
                        </td>
                      ) : (
                        <td key={col.key} className="py-3 pr-2 align-top">
                          {field(row, idx, col, true)}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canEdit && (
          <div className="flex justify-end">
            <Button variant="primary" loading={saving} disabled={saveDisabled} onClick={onSave}>
              Save
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
