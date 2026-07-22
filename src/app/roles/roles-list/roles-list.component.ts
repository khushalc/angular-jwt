import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { BaseComponent } from '../../../core/base/base.component';
import { DataTableCellDirective } from '../../../core/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '../../../core/components/data-table/data-table.component';
import { DataTableColumn } from '../../../core/components/data-table/data-table.types';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { SnackbarService } from '../../../core/services/snackbar.service';
import { AuthService } from '../../auth/auth.service';
import { IRole, RolesService } from '../roles.service';

/**
 * Roles admin list. Columns are declared as a `DataTableColumn[]` and
 * rendered by `<app-data-table>`. Status chip + per-row actions are the
 * only bespoke cells — both go through projected `ng-template dataTableCell`.
 *
 * Built-in roles (superadmin, basic-user) can't be deleted — the backend
 * rejects the DELETE and this component also short-circuits the confirm
 * with a friendly snackbar so the request never fires for superadmin.
 */
@Component({
  selector: 'app-roles-list',
  standalone: true,
  imports: [
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatIconModule,
    MatTooltipModule,
    DataTableComponent,
    DataTableCellDirective,
    HasPermissionDirective,
  ],
  providers: [DatePipe],
  templateUrl: './roles-list.component.html',
  styleUrl: './roles-list.component.scss',
})
export class RolesListComponent extends BaseComponent implements OnInit {
  private readonly rolesService = inject(RolesService);
  private readonly authService = inject(AuthService);
  private readonly snack = inject(SnackbarService);
  /** Programmatic date formatter — used inside the createdOn column config. */
  private readonly datePipe = inject(DatePipe);

  readonly loading = signal(true);
  readonly rows = signal<IRole[]>([]);

  /**
   * Column config. `status` and `actions` are custom because they render
   * Material components (chips, buttons); everything else uses the built-in
   * template/field/format resolvers.
   */
  readonly columns: DataTableColumn<IRole>[] = [
    { key: 'roleName', label: 'Name', field: 'roleName' },
    { key: 'slug', label: 'Slug', custom: true },
    {
      key: 'roleDescription',
      label: 'Description',
      field: 'roleDescription',
      fallback: '—',
    },
    { key: 'recordStatus', label: 'Status', custom: true },
    {
      key: 'createdOn',
      label: 'Created',
      field: 'createdOn',
      format: (v) =>
        v ? this.datePipe.transform(v as string, 'medium') ?? '' : '—',
    },
    {
      key: 'actions',
      label: 'Actions',
      custom: true,
      width: '112px',
    },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.rolesService
      .listAll()
      .pipe(this.untilDestroyed())
      .subscribe({
        next: (res) => this.rows.set(res.data ?? []),
        error: (err) =>
          this.snack.error(err?.error?.message ?? 'Failed to load roles'),
        complete: () => this.loading.set(false),
      });
  }

  delete(role: IRole): void {
    if (role.slug === 'superadmin') {
      this.snack.info('Cannot delete the superadmin role.');
      return;
    }
    if (!confirm(`Delete role "${role.roleName}"?`)) return;
    this.rolesService
      .removeOne(role.slug)
      .pipe(this.untilDestroyed())
      .subscribe({
        next: () => {
          this.snack.success(`Deleted "${role.roleName}"`);
          // Delete is destructive to permission state — if the current user
          // held the deleted role, they just lost those permissions.
          this.authService
            .fetchMe()
            .pipe(this.untilDestroyed())
            .subscribe({ error: () => undefined });
          this.load();
        },
        error: (err) =>
          this.snack.error(err?.error?.message ?? 'Delete failed'),
      });
  }
}
