import { Directive, input, TemplateRef, inject } from '@angular/core';

/**
 * Attach to an `<ng-template>` inside a `<app-data-table>` to render a
 * fully custom cell for a given column. Bind the column's `key` to the
 * directive so the table knows where to project it.
 *
 *     <ng-template dataTableCell="actions" let-row>
 *       <button mat-icon-button (click)="edit(row)">…</button>
 *     </ng-template>
 *
 * The `let-row` context receives the current row via the template's implicit
 * variable. Also exposed under `let-row="row"` and `let-column="column"`.
 */
@Directive({
  selector: 'ng-template[dataTableCell]',
  standalone: true,
})
export class DataTableCellDirective<T = unknown> {
  /** Which column this template belongs to — must match a `DataTableColumn.key`. */
  readonly key = input.required<string>({ alias: 'dataTableCell' });

  /**
   * The referenced <ng-template>. Exposed so the table component can grab
   * it via ContentChildren and project it into the matching cell.
   */
  readonly template = inject(TemplateRef<{
    $implicit: T;
    row: T;
    column: string;
  }>);
}
