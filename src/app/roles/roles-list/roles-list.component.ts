import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { BaseComponent } from '../../../core/base/base.component';
import { EmptyStateComponent } from '../../../core/components/empty-state.component';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { SnackbarService } from '../../../core/services/snackbar.service';
import { AuthService } from '../../auth/auth.service';
import { IRole, RolesService } from '../roles.service';

/**
 * Roles admin list. Built-in roles (superadmin, basic-user) can't be deleted
 * — the backend rejects the DELETE and this component also short-circuits
 * with a friendly snackbar so the request never fires for superadmin.
 */
@Component({
  selector: 'app-roles-list',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatIconModule,
    MatTableModule,
    EmptyStateComponent,
    HasPermissionDirective,
  ],
  templateUrl: './roles-list.component.html',
  styleUrl: './roles-list.component.scss',
})
export class RolesListComponent extends BaseComponent implements OnInit {
  private readonly rolesService = inject(RolesService);
  private readonly authService = inject(AuthService);
  private readonly snack = inject(SnackbarService);

  readonly loading = signal(true);
  readonly rows = signal<IRole[]>([]);
  readonly columns = [
    'roleName',
    'slug',
    'roleDescription',
    'recordStatus',
    'createdOn',
    'actions',
  ];
  /** Placeholder array for the *ngFor'd skeleton rows during initial load. */
  readonly skeletonRows = Array.from({ length: 4 });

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
