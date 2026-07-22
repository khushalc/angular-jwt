/**
 * Declarative column config for `DataTableComponent`.
 *
 * Every column belongs to one of three families — pick whichever fits your
 * data best (they can co-exist across columns in the same table):
 *
 *   1. `template`  — interpolation string with `{path}` placeholders resolved
 *                    against the row. Best for simple joined fields:
 *                    `template: '{firstName} {lastName}'`.
 *   2. `field`     — dot-path property lookup:
 *                    `field: 'email'` or `field: 'user.email'`.
 *   3. `value`     — arbitrary function; use when the string-based lookups
 *                    can't express what you need.
 *
 * Anything more exotic (buttons, chips, per-row menus) uses `custom: true`
 * and the parent projects a template into the table:
 *
 *     <app-data-table [rows]="rows()" [columns]="columns">
 *       <ng-template dataTableCell="actions" let-row>
 *         <button mat-icon-button (click)="edit(row)">…</button>
 *       </ng-template>
 *     </app-data-table>
 */
export interface DataTableColumn<T = unknown> {
  /** matColumnDef key. Must be unique inside a table. */
  key: string;

  /** Text shown in the column header. */
  label: string;

  /**
   * Interpolation string with `{path}` placeholders — each placeholder is
   * replaced with the value at that dot-path on the row.
   * Example: `'{firstName} {lastName}'`.
   */
  template?: string;

  /** Dot-path field accessor. Shortcut for `template: '{path}'`. */
  field?: string;

  /** Function-based value resolver — most flexible; overrides template/field. */
  value?: (row: T) => unknown;

  /** Post-process the resolved value (e.g. format a Date). Runs before fallback. */
  format?: (value: unknown, row: T) => string;

  /** Shown when the resolved value is null/undefined/empty. Defaults to '—'. */
  fallback?: string;

  /**
   * true  → column is sortable and uses `key` as the sort field.
   * string → column is sortable but sends this alt field name to the server.
   * omitted/false → column is not sortable.
   */
  sortable?: boolean | string;

  /** Set to true to signal the parent will project a template for this column. */
  custom?: boolean;

  /** Optional class applied to <th> cells. */
  headerClass?: string;

  /** Optional class applied to <td> cells. */
  cellClass?: string;

  /** Optional CSS width (e.g. '72px', '20%'). Applied via inline style. */
  width?: string;
}

/** Row emitted with a sort event — mirrors Material's `Sort` shape. */
export interface DataTableSortEvent {
  active: string;
  direction: 'asc' | 'desc' | '';
}
