import {
  AfterViewInit,
  Component,
  ViewChild,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, merge, startWith } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import {
  MatPaginator,
  MatPaginatorModule,
  PageEvent,
} from '@angular/material/paginator';
import { BaseComponent } from '../../../core/base/base.component';
import { DataTableCellDirective } from '../../../core/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '../../../core/components/data-table/data-table.component';
import {
  DataTableColumn,
  DataTableSortEvent,
} from '../../../core/components/data-table/data-table.types';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { SnackbarService } from '../../../core/services/snackbar.service';
import { AuthService } from '../../auth/auth.service';
import { IRole, RolesService } from '../../roles/roles.service';
import { IManagedUser, UsersService } from '../users.service';
import { AssignRolesDialogComponent } from './assign-roles-dialog.component';

/**
 * Server-paginated users table. Columns are described by a plain
 * `DataTableColumn[]` config and the row rendering / sorting / empty state
 * is delegated to `DataTableComponent`. Only the actions column needs
 * bespoke markup (per-row menu) — it goes through a projected
 * `<ng-template dataTableCell="actions">`.
 */
@Component({
  selector: 'app-users-list',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatPaginatorModule,
    DataTableComponent,
    DataTableCellDirective,
    HasPermissionDirective,
  ],
  providers: [DatePipe],
  templateUrl: './users-list.component.html',
  styleUrl: './users-list.component.scss',
})
export class UsersListComponent
  extends BaseComponent
  implements OnInit, AfterViewInit
{
  private readonly usersService = inject(UsersService);
  private readonly rolesService = inject(RolesService);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(SnackbarService);
  /**
   * Injected for use inside a column `format` fn — the DataTable resolves
   * cell values as strings and there's no template pipe available in that
   * flow, so we need a programmatic formatter.
   */
  private readonly datePipe = inject(DatePipe);

  /** True while a listAll() is in flight. */
  readonly loading = signal(false);
  /** Current page of rows (server-paginated). */
  readonly rows = signal<IManagedUser[]>([]);
  /** Server-reported total row count. Feeds MatPaginator.length. */
  readonly totalCount = signal(0);
  /** All roles — pre-fetched once for the assign-roles dialog. */
  readonly roles = signal<IRole[]>([]);
  /** Page sizes offered in the paginator. First entry is the default. */
  readonly pageSizeOptions = [10, 25, 50, 100];
  /** Current sort state — updated via DataTable's (sortChange). */
  readonly sort = signal<DataTableSortEvent>({
    active: 'createdOn',
    direction: 'desc',
  });
  /** Debounced search text. */
  readonly searchCtrl = new FormControl<string>('', { nonNullable: true });

  /** Grabs the <mat-paginator> so ngAfterViewInit can wire its page event into fetch. */
  @ViewChild(MatPaginator) paginator!: MatPaginator;

  /**
   * Declarative column config. `template` handles simple joined strings
   * (name = firstName + lastName), `field` handles direct property lookups,
   * `format` handles per-value transformations (date formatting), and
   * `custom: true` signals the actions column will be projected below.
   */
  readonly columns: DataTableColumn<IManagedUser>[] = [
    {
      key: 'name',
      label: 'Name',
      template: '{firstName} {lastName}',
      sortable: 'firstName',
    },
    {
      key: 'email',
      label: 'Email',
      field: 'email',
      sortable: true,
    },
    {
      key: 'mobile',
      label: 'Mobile',
      field: 'mobile',
      sortable: true,
      fallback: '—',
    },
    {
      key: 'lastLoginAt',
      label: 'Last login',
      field: 'lastLoginAt',
      sortable: true,
      format: (v) =>
        v ? this.datePipe.transform(v as string, 'short') ?? '' : '—',
    },
    {
      key: 'actions',
      label: 'Actions',
      custom: true,
      width: '72px',
      cellClass: 'col-actions',
      headerClass: 'col-actions',
    },
  ];

  ngOnInit(): void {
    this.loadRoles();
  }

  /**
   * View-init lifecycle. Paginator + searchCtrl exist here — merge them into
   * a single stream so any change triggers exactly one fetch.
   * (Sort emits directly via DataTable's (sortChange) → onSortChange handler.)
   */
  ngAfterViewInit(): void {
    merge(
      this.paginator.page,
      this.searchCtrl.valueChanges.pipe(
        debounceTime(300),
        distinctUntilChanged(),
      ),
    )
      .pipe(startWith(null), this.untilDestroyed())
      .subscribe(() => this.load());
  }

  /** Sort event from DataTable — resets page and re-fetches. */
  onSortChange(evt: DataTableSortEvent): void {
    this.sort.set(evt);
    if (this.paginator) this.paginator.pageIndex = 0;
    this.load();
  }

  /**
   * GET /users with current paginator + sort + search state. Rebuilds `rows`
   * and `totalCount`. Optional chaining on `paginator` handles the first
   * fetch (startWith(null) fires before Angular projects the ref).
   */
  load(): void {
    this.loading.set(true);
    const sort = this.sort();
    this.usersService
      .listAll({
        pageNumber: (this.paginator?.pageIndex ?? 0) + 1,
        pageSize: this.paginator?.pageSize ?? this.pageSizeOptions[0],
        sortField: sort.active,
        sortDirection: sort.direction
          ? (sort.direction.toUpperCase() as 'ASC' | 'DESC')
          : undefined,
        search: this.searchCtrl.value || undefined,
      })
      .pipe(this.untilDestroyed())
      .subscribe({
        next: (res) => {
          this.rows.set(res.data ?? []);
          this.totalCount.set(res.count ?? 0);
        },
        error: (err) =>
          this.snack.error(err?.error?.message ?? 'Failed to load users'),
        complete: () => this.loading.set(false),
      });
  }

  /** GET /roles once at init so the assign-roles dialog can render every option. */
  private loadRoles(): void {
    this.rolesService
      .listAll()
      .pipe(this.untilDestroyed())
      .subscribe({
        next: (res) => this.roles.set(res.data ?? []),
        error: (err) =>
          this.snack.error(
            err?.error?.message ?? 'Failed to load role list for assignment',
          ),
      });
  }

  /** Placeholder page-event hook — the merge() above already reacts. */
  onPage(_: PageEvent): void {}

  /** Click handler for the "Assign roles" menu item. */
  openAssign(user: IManagedUser): void {
    this.usersService
      .listRoles(user.id!)
      .pipe(this.untilDestroyed())
      .subscribe({
        next: (res) => this.showAssignDialog(user, res.data ?? []),
        error: (err) =>
          this.snack.error(
            err?.error?.message ?? 'Failed to load current roles',
          ),
      });
  }

  /** Opens the assignment dialog and PUTs the new role set on close. */
  private showAssignDialog(user: IManagedUser, currentSlugs: string[]): void {
    const ref = this.dialog.open(AssignRolesDialogComponent, {
      data: { user, roles: this.roles(), selected: currentSlugs },
      width: '480px',
    });
    ref.afterClosed().subscribe((selected?: string[]) => {
      if (!selected) return;
      this.usersService
        .assignRoles(user.id!, selected)
        .pipe(this.untilDestroyed())
        .subscribe({
          next: () => {
            this.snack.success(`Roles updated for ${user.email}`);
            if (this.authService.currentUser()?.id === user.id) {
              this.authService
                .fetchMe()
                .pipe(this.untilDestroyed())
                .subscribe({ error: () => undefined });
            }
          },
          error: (err) =>
            this.snack.error(
              err?.error?.message ?? 'Role assignment failed',
            ),
        });
    });
  }
}
