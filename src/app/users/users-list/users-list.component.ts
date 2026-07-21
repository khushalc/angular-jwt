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
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { SnackbarService } from '../../../core/services/snackbar.service';
import { AuthService } from '../../auth/auth.service';
import { IRole, RolesService } from '../../roles/roles.service';
import { IManagedUser, UsersService } from '../users.service';
import { AssignRolesDialogComponent } from './assign-roles-dialog.component';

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
    HasPermissionDirective,
  ],
  templateUrl: './users-list.component.html',
  styleUrl: './users-list.component.scss',
})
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
export class UsersListComponent
  extends BaseComponent
  implements OnInit, AfterViewInit
{
  private readonly usersService = inject(UsersService);
  private readonly rolesService = inject(RolesService);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(SnackbarService);

  readonly loading = signal(false);
  readonly rows = signal<IManagedUser[]>([]);
  readonly totalCount = signal(0);
  readonly roles = signal<IRole[]>([]);
  readonly columns = ['name', 'email', 'mobile', 'lastLoginAt', 'actions'];
  readonly pageSizeOptions = [10, 25, 50, 100];
  readonly searchCtrl = new FormControl<string>('', { nonNullable: true });

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  ngOnInit(): void {
    this.loadRoles();
  }

  ngAfterViewInit(): void {
    // Reset page on sort change or new search — merge all three streams so a
    // single subscription fires the fetch.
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

  onPage(_: PageEvent): void {
    // Reserved: subscription above already handles the page event; kept as an
    // explicit hook if callers want to react on the template side.
  }

  onSort(_: Sort): void {
    // Same — see above.
  }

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
            // If we just re-assigned OUR OWN roles, refresh our cached
            // permission snapshot so the nav + gates reflect the change
            // without a page reload. Cheap correctness call — if it wasn't
            // us, the response is identical and no state changes.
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
