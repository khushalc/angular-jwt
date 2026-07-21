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
import { MatSort, MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { BaseComponent } from '../../../core/base/base.component';
import { EmptyStateComponent } from '../../../core/components/empty-state.component';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { SnackbarService } from '../../../core/services/snackbar.service';
import { AuthService } from '../../auth/auth.service';
import { IRole, RolesService } from '../../roles/roles.service';
import { IManagedUser, UsersService } from '../users.service';
import { AssignRolesDialogComponent } from './assign-roles-dialog.component';

/**
 * Server-paginated users table with search + sort + per-row action menu.
 * All three inputs (paginator page event, sort change, debounced search) are
 * merged into a single stream that triggers a single load() call, so we never
 * fire two overlapping requests when the user changes multiple things quickly.
 *
 * Role display was deliberately removed from the row layout — a user with N
 * roles would either explode the column width or need truncation. Instead the
 * "Assign roles" action opens a dialog that fetches + shows the current set.
 */
@Component({
  selector: 'app-users-list',
  standalone: true,
  imports: [
    DatePipe,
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
    MatSortModule,
    MatTableModule,
    EmptyStateComponent,
    HasPermissionDirective,
  ],
  templateUrl: './users-list.component.html',
  styleUrl: './users-list.component.scss',
})
export class UsersListComponent
  extends BaseComponent
  implements OnInit, AfterViewInit
{
  /** HTTP client for /users. Supplies listAll, listRoles, assignRoles. */
  private readonly usersService = inject(UsersService);
  /** HTTP client for /roles — only used to populate the assign-roles dialog. */
  private readonly rolesService = inject(RolesService);
  /** Needed to detect whether the mutated user is the current user (→ refresh perms). */
  private readonly authService = inject(AuthService);
  /** MatDialog factory — opens the AssignRolesDialogComponent. */
  private readonly dialog = inject(MatDialog);
  /** Toast helper for all error paths + assign-success confirmation. */
  private readonly snack = inject(SnackbarService);

  /** True while a listAll() is in flight. Shown as "Loading…" in the no-data row. */
  readonly loading = signal(false);
  /** Current page of rows (server-paginated — never the full user set). */
  readonly rows = signal<IManagedUser[]>([]);
  /** Server-reported total row count. Drives MatPaginator's `length`. */
  readonly totalCount = signal(0);
  /** All roles in the system — fetched once at init for the assign-roles dialog. */
  readonly roles = signal<IRole[]>([]);
  /** Order of columns in the table. `actions` is the last one and is right-aligned. */
  readonly columns = ['name', 'email', 'mobile', 'lastLoginAt', 'actions'];
  /** Page-size choices exposed to the paginator dropdown. First entry is the default. */
  readonly pageSizeOptions = [10, 25, 50, 100];
  /** Array of nothing — just used to iterate a fixed number of skeleton rows in the template. */
  readonly skeletonRows = Array.from({ length: 5 });
  /** Debounced search input. Wired below in ngAfterViewInit. */
  readonly searchCtrl = new FormControl<string>('', { nonNullable: true });

  /** Grabs the <mat-paginator> instance so we can read pageIndex/pageSize on fetch. */
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  /** Grabs the matSort directive from the table header so we can read active + direction. */
  @ViewChild(MatSort) sort!: MatSort;

  /** Fetch the role catalog for the assign-roles dialog. Users load is deferred to ngAfterViewInit. */
  ngOnInit(): void {
    this.loadRoles();
  }

  /**
   * View-init lifecycle. The paginator + sort refs only exist here, so this is
   * where we can safely wire them into the fetch stream.
   *
   * Fetch stream: page-change ∪ sort-change ∪ debounced-search → load().
   * - `startWith(null)` fires the initial load without needing a separate call.
   * - `sortChange` resets pageIndex so a new sort always shows page 1.
   * - `debounceTime(300)` waits for the user to stop typing before searching.
   * - `distinctUntilChanged` skips redundant fetches when the debounced value
   *   equals the last one.
   */
  ngAfterViewInit(): void {
    this.sort.sortChange.subscribe(() => (this.paginator.pageIndex = 0));

    merge(
      this.paginator.page,
      this.sort.sortChange,
      this.searchCtrl.valueChanges.pipe(
        debounceTime(300),
        distinctUntilChanged(),
      ),
    )
      .pipe(startWith(null), this.untilDestroyed())
      .subscribe(() => this.load());
  }

  /**
   * GET /users with the current paginator + sort + search state. Rebuilds
   * `rows` and `totalCount` — MatPaginator uses totalCount to compute the
   * last page number and show the "1–10 of 42" indicator.
   *
   * Uses optional chaining on `paginator` and `sort` for the very first call
   * (fires via `startWith(null)` before Angular has finished projecting the
   * refs). Defaults match what the template renders on first paint.
   */
  load(): void {
    this.loading.set(true);
    this.usersService
      .listAll({
        pageNumber: (this.paginator?.pageIndex ?? 0) + 1,
        pageSize: this.paginator?.pageSize ?? this.pageSizeOptions[0],
        sortField: this.sort?.active,
        sortDirection: this.sort?.direction
          ? (this.sort.direction.toUpperCase() as 'ASC' | 'DESC')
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

  /** Reserved: template-side page hook. The merge() above already reacts. */
  onPage(_: PageEvent): void {}

  /** Reserved: template-side sort hook. The merge() above already reacts. */
  onSort(_: Sort): void {}

  /**
   * Click handler for the "Assign roles" menu item. Fetches the user's
   * current role slugs *now* (not at list-load time) so the dialog always
   * shows the up-to-date assignment set — matters when perms changed since
   * the page loaded.
   */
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

  /**
   * Opens the assignment dialog and, on close-with-selection, PUTs the new
   * role set. If the caller edited THEIR OWN user, we also refresh
   * AuthorizationService via fetchMe() so nav links + gates react to the
   * change without a page reload. When editing someone else, their perms
   * change on the server but our local snapshot is unaffected — no refresh
   * needed.
   */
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
