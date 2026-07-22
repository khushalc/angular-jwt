import {
  Component,
  computed,
  contentChildren,
  input,
  output,
  TemplateRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { EmptyStateComponent } from '../empty-state.component';
import { DataTableCellDirective } from './data-table-cell.directive';
import {
  DataTableColumn,
  DataTableSortEvent,
} from './data-table.types';

/**
 * Declarative wrapper around Angular Material's `<mat-table>`.
 *
 * The consumer describes columns as a plain data array (`DataTableColumn[]`)
 * and hands over the row data — no more copy-pasting `matColumnDef` blocks
 * per feature. Custom cells (buttons, chips, actions) are provided via
 * projected `<ng-template dataTableCell="…">`.
 *
 * Handles the loading + empty presentational states inline (skeleton rows
 * while `loading` is true; EmptyStateComponent when the row list is empty
 * and loading is false).
 *
 * Sorting is delegated: the table wires up MatSort and emits `(sortChange)`.
 * Pagination is intentionally the parent's concern — put a `<mat-paginator>`
 * next to the table and forward its `(page)` event into your fetch call.
 */
@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    MatSortModule,
    MatTableModule,
    EmptyStateComponent,
  ],
  templateUrl: './data-table.component.html',
  styleUrl: './data-table.component.scss',
})
export class DataTableComponent<T = unknown> {
  /** Column definitions. Order in the array = column order in the table. */
  readonly columns = input.required<DataTableColumn<T>[]>();
  /** Row data. When empty, the component shows skeletons (if loading) or the empty state. */
  readonly rows = input.required<readonly T[]>();
  /** Flips the loading skeletons. Parents typically bind their fetch-in-flight signal. */
  readonly loading = input<boolean>(false);
  /** Initial sort column. Passed through to MatSort. */
  readonly sortActive = input<string | undefined>(undefined);
  /** Initial sort direction. Passed through to MatSort. */
  readonly sortDirection = input<'asc' | 'desc' | ''>('');
  /** Number of skeleton rows to render while `loading` is true and `rows` is empty. */
  readonly skeletonCount = input<number>(5);
  /** Empty-state icon. Passed to EmptyStateComponent. */
  readonly emptyIcon = input<string>('inbox');
  /** Empty-state title. Passed to EmptyStateComponent. */
  readonly emptyTitle = input<string>('No data');
  /** Empty-state subtitle. Passed to EmptyStateComponent. */
  readonly emptySubtitle = input<string | undefined>(undefined);

  /** Fires when the user clicks a sortable header. Parent re-fetches with the new sort. */
  readonly sortChange = output<DataTableSortEvent>();

  /** All projected `<ng-template dataTableCell="…">` templates the parent passed in. */
  readonly cellTpls = contentChildren(DataTableCellDirective);

  /** Ordered column keys that mat-table needs for its header/row def. */
  readonly columnKeys = computed(() => this.columns().map((c) => c.key));

  /** Iterator source for skeleton rows — just needs a length. */
  readonly skeletonRows = computed(() =>
    Array.from({ length: this.skeletonCount() }),
  );

  /**
   * Look up a projected template for a given column key. Returns null when
   * the column isn't custom (in which case the built-in cell renderer runs).
   */
  cellTplFor(key: string): TemplateRef<unknown> | null {
    return this.cellTpls().find((d) => d.key() === key)?.template ?? null;
  }

  /** MatSort emit → normalise + re-emit as our public event. */
  onSort(evt: Sort): void {
    this.sortChange.emit({
      active: evt.active,
      direction: evt.direction,
    });
  }

  /**
   * Resolve the display value for a non-custom cell:
   *   1. If `value` fn is provided, call it (with `format` applied).
   *   2. Else if `template` is provided, substitute `{path}` placeholders.
   *   3. Else if `field` is provided, look it up as a dot-path.
   *   4. Empty otherwise.
   * Applies `format` (if any), then falls back to `fallback` / '—' when
   * the resolved value is null / undefined / empty string.
   */
  resolve(column: DataTableColumn<T>, row: T): string {
    if (column.value) {
      return this.applyFormat(column, column.value(row), row);
    }
    if (column.template) {
      const filled = column.template.replace(/\{([^}]+)\}/g, (_, path) => {
        const v = this.getPath(row, String(path).trim());
        return v == null ? '' : String(v);
      });
      return this.applyFallback(column, filled);
    }
    if (column.field) {
      return this.applyFormat(column, this.getPath(row, column.field), row);
    }
    return column.fallback ?? '';
  }

  /** Inline style for a cell that has an explicit `width`. */
  widthStyle(column: DataTableColumn<T>): Record<string, string> | null {
    return column.width ? { width: column.width } : null;
  }

  /** True when the column should render a `mat-sort-header`. */
  isSortable(column: DataTableColumn<T>): boolean {
    return !!column.sortable;
  }

  /** Sort field name — either the column key or the string override. */
  sortField(column: DataTableColumn<T>): string {
    return typeof column.sortable === 'string' ? column.sortable : column.key;
  }

  /** Post-processing: apply optional formatter, then handle empty fallback. */
  private applyFormat(
    column: DataTableColumn<T>,
    value: unknown,
    row: T,
  ): string {
    const formatted = column.format ? column.format(value, row) : value;
    return this.applyFallback(column, formatted);
  }

  /** Return `fallback` (or default '—') when the value is null/undefined/empty. */
  private applyFallback(
    column: DataTableColumn<T>,
    value: unknown,
  ): string {
    if (value == null || value === '') return column.fallback ?? '—';
    return String(value);
  }

  /** Walk a dot-path against an object safely. */
  private getPath(obj: unknown, path: string): unknown {
    return path.split('.').reduce<unknown>((acc, key) => {
      if (acc == null) return undefined;
      return (acc as Record<string, unknown>)[key];
    }, obj);
  }
}
