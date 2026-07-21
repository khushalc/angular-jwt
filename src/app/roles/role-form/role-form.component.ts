import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, of, switchMap } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { BaseAddEditComponent } from '../../../core/base/base-add-edit.component';
import { IRestResponse } from '../../../core/interfaces/i-base';
import { AuthService } from '../../auth/auth.service';
import { IPermissionRow, IRole, RolesService } from '../roles.service';

/**
 * Items the UI knows how to permission. Kept in sync with the backend's route
 * `@Permissions('<item>.<action>')` decorators. When you add a new domain
 * with permissioned routes (e.g. `carriers`), add it here so operators can
 * check the boxes for it in the role form.
 */
const ITEMS = ['users', 'roles', 'permissions'];
/** Actions any item can support. Combined with ITEMS to render the matrix. */
const ACTIONS = ['list', 'view', 'add', 'edit', 'delete'];

/**
 * Two DTOs bundled together because the submit orchestrator is a single flow
 * — save role metadata first, then upsert permission rows. Bundling avoids
 * splitting the form into two subclasses for no benefit.
 */
interface RoleFormDto {
  metadata: { roleName: string; roleDescription: string };
  permissions: {
    itemSlug: string;
    actionSlug: string;
    own: 'yes';
    subordinate: 'yes';
    other: 'yes';
  }[];
}

/**
 * Add/edit form for a role plus its permission matrix. Extends
 * BaseAddEditComponent for the standard submit orchestration; this file only
 * owns the parts specific to editing a role: loading it, converting the
 * embedded permission rows to a checkbox matrix, and firing the two-step
 * save (metadata first, then permissions).
 *
 * The permission matrix is (items × actions) — checking a cell grants that
 * (item, action) pair. Own / subordinate / other flags are all set to 'yes'
 * in Phase 2; add finer scoping in a later phase without a schema change.
 */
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
export class RoleFormComponent
  extends BaseAddEditComponent<RoleFormDto, IRole>
  implements OnInit
{
  /** FormBuilder for the name/description group. */
  private readonly fb = inject(FormBuilder);
  /** HTTP client for /roles — fetchOne + create + updateOne + upsertPermissions. */
  private readonly rolesService = inject(RolesService);
  /** Router — used by onSaveSuccess to navigate back to /roles. */
  private readonly router = inject(Router);
  /** Current route — read the `:slug` param on init (present only in edit mode). */
  private readonly route = inject(ActivatedRoute);
  /** Needed to refresh the current user's permission cache after a role save. */
  private readonly authService = inject(AuthService);

  /** Slug of the role being edited. Null in add mode. */
  readonly slug = signal<string | null>(null);
  /** Derived form mode — 'add' when no slug in the URL, 'edit' otherwise. Drives copy + endpoint selection. */
  readonly mode = computed<'add' | 'edit'>(() =>
    this.slug() ? 'edit' : 'add',
  );

  /** Identity fields for the role. Slug is server-generated so it isn't a form control. */
  readonly form = this.fb.nonNullable.group({
    roleName: ['', [Validators.required, Validators.maxLength(150)]],
    roleDescription: [''],
  });

  /** Alias exposed to the template so it can iterate rows. */
  readonly items = ITEMS;
  /** Alias exposed to the template so it can iterate columns. */
  readonly actions = ACTIONS;
  /**
   * The permission matrix. Shape: { [item]: { [action]: granted } }. A
   * signal so the template auto-re-renders when we toggle a cell.
   * Initialized all-false; edit mode overwrites via buildMatrixFromRows.
   */
  readonly matrix = signal<Record<string, Record<string, boolean>>>(
    this.emptyMatrix(),
  );

  /**
   * Route-init: presence of `:slug` decides add vs edit. Add mode keeps the
   * defaults (empty form, blank matrix) — no async fetch needed.
   */
  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug');
    if (slug) {
      this.slug.set(slug);
      this.load(slug);
    }
  }

  /**
   * GET /roles/:slug and populate the form + matrix. `untilDestroyed()`
   * (from BaseComponent) auto-cleans the subscription on teardown.
   */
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

  /** Build a fresh all-false matrix — reused by initial state + reset. */
  private emptyMatrix(): Record<string, Record<string, boolean>> {
    return Object.fromEntries(
      ITEMS.map((i) => [
        i,
        Object.fromEntries(ACTIONS.map((a) => [a, false])),
      ]),
    );
  }

  /**
   * Convert backend permission rows into the UI's item × action matrix.
   * Skips wildcard rows (`*` on either side) because the UI doesn't render
   * a wildcard cell — those come from the seeded superadmin role and aren't
   * meant to be user-editable.
   *
   * A cell is `granted` if any of own/subordinate/other is 'yes' — Phase 2
   * treats the three flags as a single boolean.
   */
  private buildMatrixFromRows(
    rows: IPermissionRow[],
  ): Record<string, Record<string, boolean>> {
    const m = this.emptyMatrix();
    for (const row of rows) {
      const item = row.itemSlug === '*' ? null : row.itemSlug;
      const action = row.actionSlug === '*' ? null : row.actionSlug;
      const granted =
        row.own === 'yes' || row.subordinate === 'yes' || row.other === 'yes';
      if (!item || !action) continue;
      // Guard for unknown items (legacy data referring to a removed domain)
      // — initialize the row before writing.
      if (!m[item]) m[item] = Object.fromEntries(ACTIONS.map((a) => [a, false]));
      m[item][action] = granted;
    }
    return m;
  }

  /**
   * Toggle a single cell. Rebuilds the containing objects so signal-based
   * change detection notices the change (shallow-equals would miss a
   * mutation on the same reference).
   */
  toggle(item: string, action: string): void {
    const next = { ...this.matrix() };
    next[item] = { ...next[item], [action]: !next[item][action] };
    this.matrix.set(next);
  }

  /**
   * Row-level toggle: check-all if any are unchecked, uncheck-all if they're
   * all checked. Handy for "give this role full access to this module".
   */
  toggleRow(item: string): void {
    const row = this.matrix()[item];
    const allOn = ACTIONS.every((a) => row[a]);
    const next = { ...this.matrix() };
    next[item] = Object.fromEntries(ACTIONS.map((a) => [a, !allOn]));
    this.matrix.set(next);
  }

  // ─── BaseAddEditComponent hooks ─────────────────────────────────────────

  /**
   * Build both DTOs (role metadata + permission rows) in one pass. Base's
   * `submit()` calls this once, then hands the result to `save()`.
   */
  protected override prepareSaveData(): RoleFormDto {
    const metadata = this.form.getRawValue();
    const permissions: RoleFormDto['permissions'] = [];
    const m = this.matrix();
    for (const item of ITEMS) {
      for (const action of ACTIONS) {
        if (m[item][action]) {
          permissions.push({
            itemSlug: item,
            actionSlug: action,
            own: 'yes',
            subordinate: 'yes',
            other: 'yes',
          });
        }
      }
    }
    return { metadata, permissions };
  }

  /**
   * Two-step save flow — chained with switchMap so any failure short-circuits
   * to the base's `onSaveError`:
   *   1. POST /roles (add) or PATCH /roles/:slug (edit) — server returns the
   *      canonical slug (needed for add mode where slug is derived).
   *   2. PUT /roles/:slug/permissions — full-replace of the permission rows.
   *      Skipped when there are none, because the DTO forbids an empty array.
   *
   * We return the metadata response (IRole) unchanged so onSaveSuccess sees
   * a single, consistent envelope regardless of whether step 2 ran.
   */
  protected override save(dto: RoleFormDto): Observable<IRestResponse<IRole>> {
    const step1$ =
      this.mode() === 'add'
        ? this.rolesService.create(dto.metadata)
        : this.rolesService.updateOne(this.slug()!, dto.metadata);

    return step1$.pipe(
      switchMap((res) => {
        const slug = res.data?.slug ?? this.slug();
        if (!slug || dto.permissions.length === 0) {
          return of(res);
        }
        return this.rolesService
          .upsertPermissions(slug, dto.permissions)
          .pipe(switchMap(() => of(res)));
      }),
    );
  }

  /**
   * Success handler: toast, refresh the current user's perm cache (in case
   * the edited role is theirs — nav + gates need to react), then navigate
   * back to the list.
   */
  protected override onSaveSuccess(): void {
    this.snack.success('Role saved.');
    this.authService
      .fetchMe()
      .pipe(this.untilDestroyed())
      .subscribe({ error: () => undefined });
    void this.router.navigate(['/roles']);
  }
}
