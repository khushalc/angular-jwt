import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  ActivatedRoute,
  Router,
  RouterLink,
} from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { BaseComponent } from '../../../core/base/base.component';
import { SnackbarService } from '../../../core/services/snackbar.service';
import { AuthService } from '../../auth/auth.service';
import { IPermissionRow, RolesService } from '../roles.service';

interface PermissionRow {
  itemSlug: string;
  actionSlug: string;
  granted: boolean;
}

const ITEMS = ['users', 'roles', 'permissions'];
const ACTIONS = ['list', 'view', 'add', 'edit', 'delete'];

@Component({
  selector: 'app-role-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  templateUrl: './role-form.component.html',
  styleUrl: './role-form.component.scss',
})
/**
 * Add/edit form for a role plus its permission matrix. Two backend calls:
 * first POST/PATCH the role metadata, then PUT the full permission list for
 * the role (server treats it as replace-all, so the UI can send the checked
 * boxes as the desired end state without diffing).
 *
 * The permission matrix is (items × actions) — checking a cell grants that
 * (item, action) pair. Own / subordinate / other flags are all set to 'yes'
 * in Phase 2; add finer scoping in a later phase without a schema change.
 */
export class RoleFormComponent extends BaseComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly rolesService = inject(RolesService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly snack = inject(SnackbarService);
  private readonly authService = inject(AuthService);

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly slug = signal<string | null>(null);
  readonly mode = computed<'add' | 'edit'>(() =>
    this.slug() ? 'edit' : 'add',
  );

  readonly form = this.fb.nonNullable.group({
    roleName: ['', [Validators.required, Validators.maxLength(150)]],
    roleDescription: [''],
  });

  readonly items = ITEMS;
  readonly actions = ACTIONS;
  readonly matrix = signal<Record<string, Record<string, boolean>>>(
    Object.fromEntries(
      ITEMS.map((i) => [
        i,
        Object.fromEntries(ACTIONS.map((a) => [a, false])),
      ]),
    ),
  );

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug');
    if (slug) {
      this.slug.set(slug);
      this.load(slug);
    }
  }

  private load(slug: string): void {
    this.loading.set(true);
    this.rolesService
      .fetchOne(slug)
      .pipe(this.untilDestroyed())
      .subscribe({
        next: (res) => {
          const r = res.data;
          if (r) {
            this.form.patchValue({
              roleName: r.roleName,
              roleDescription: r.roleDescription ?? '',
            });
            this.matrix.set(this.buildMatrixFromRows(r.permissions ?? []));
          }
        },
        error: (err) =>
          this.snack.error(err?.error?.message ?? 'Failed to load role'),
        complete: () => this.loading.set(false),
      });
  }

  private buildMatrixFromRows(
    rows: IPermissionRow[],
  ): Record<string, Record<string, boolean>> {
    const m = Object.fromEntries(
      ITEMS.map((i) => [
        i,
        Object.fromEntries(ACTIONS.map((a) => [a, false])),
      ]),
    );
    for (const row of rows) {
      const item = row.itemSlug === '*' ? null : row.itemSlug;
      const action = row.actionSlug === '*' ? null : row.actionSlug;
      const granted =
        row.own === 'yes' || row.subordinate === 'yes' || row.other === 'yes';
      if (!item || !action) continue;
      if (!m[item]) m[item] = Object.fromEntries(ACTIONS.map((a) => [a, false]));
      m[item][action] = granted;
    }
    return m;
  }

  toggle(item: string, action: string): void {
    const next = { ...this.matrix() };
    next[item] = { ...next[item], [action]: !next[item][action] };
    this.matrix.set(next);
  }

  toggleRow(item: string): void {
    const row = this.matrix()[item];
    const allOn = ACTIONS.every((a) => row[a]);
    const next = { ...this.matrix() };
    next[item] = Object.fromEntries(ACTIONS.map((a) => [a, !allOn]));
    this.matrix.set(next);
  }

  submit(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    const dto = this.form.getRawValue();

    const save$ =
      this.mode() === 'add'
        ? this.rolesService.create(dto)
        : this.rolesService.updateOne(this.slug()!, dto);

    save$.pipe(this.untilDestroyed()).subscribe({
      next: (res) => {
        const slug = res.data?.slug ?? this.slug();
        if (!slug) {
          this.saving.set(false);
          return;
        }
        this.persistPermissions(slug);
      },
      error: (err) => {
        this.snack.error(err?.error?.message ?? 'Save failed');
        this.saving.set(false);
      },
    });
  }

  private persistPermissions(slug: string): void {
    const rows: {
      itemSlug: string;
      actionSlug: string;
      own: 'yes';
      subordinate: 'yes';
      other: 'yes';
    }[] = [];
    const m = this.matrix();
    for (const item of ITEMS) {
      for (const action of ACTIONS) {
        if (m[item][action]) {
          rows.push({
            itemSlug: item,
            actionSlug: action,
            own: 'yes',
            subordinate: 'yes',
            other: 'yes',
          });
        }
      }
    }
    if (rows.length === 0) {
      this.snack.success('Role saved (no permissions granted).');
      void this.router.navigate(['/roles']);
      this.saving.set(false);
      return;
    }
    this.rolesService
      .upsertPermissions(slug, rows)
      .pipe(this.untilDestroyed())
      .subscribe({
        next: () => {
          this.snack.success('Role saved.');
          // If the edited role is one the current user holds, their effective
          // permission set just changed — pull the fresh snapshot from
          // /auth/me so the UI (nav links, *hasPermission gates) reflects it
          // without needing a full page reload.
          this.authService
            .fetchMe()
            .pipe(this.untilDestroyed())
            .subscribe({ error: () => undefined });
          void this.router.navigate(['/roles']);
        },
        error: (err) =>
          this.snack.error(err?.error?.message ?? 'Permission save failed'),
        complete: () => this.saving.set(false),
      });
  }
}
