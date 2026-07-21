import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { BaseAddEditComponent } from '../../../core/base/base-add-edit.component';
import { IRestResponse } from '../../../core/interfaces/i-base';
import { IManagedUser, UsersService } from '../users.service';

/**
 * Edit-only user form. Extends BaseAddEditComponent for the standard save
 * flow (canSubmit → prepareSaveData → save → onSaveSuccess/Error/Complete),
 * so this file only owns the parts that are specific to editing a user:
 * loading the record, building the DTO, and where to navigate after success.
 *
 * Password isn't editable here — that's a self-service flow. This is the
 * admin surface for name/email/mobile.
 */
@Component({
  selector: 'app-user-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  templateUrl: './user-form.component.html',
  styleUrl: './user-form.component.scss',
})
export class UserFormComponent
  extends BaseAddEditComponent<Partial<IManagedUser>, IManagedUser>
  implements OnInit
{
  /** FormBuilder for the strongly-typed reactive form group. */
  private readonly fb = inject(FormBuilder);
  /** HTTP client for /users — fetchOne + update used below. */
  private readonly usersService = inject(UsersService);
  /** Router — used by onSaveSuccess to navigate back to /users. */
  private readonly router = inject(Router);
  /** Current route — read the :id param on init. */
  private readonly route = inject(ActivatedRoute);

  /** ID of the user being edited (parsed from the route param). */
  readonly id = signal<number | null>(null);
  /** Cached email — powers the card title while the form owns the editable value. */
  readonly email = signal<string>('');
  /** Card title. "Edit <email>" once loaded, generic before then. */
  readonly title = computed(() =>
    this.email() ? `Edit ${this.email()}` : 'Edit user',
  );

  /**
   * Strongly-typed edit form. `nonNullable` means each control returns its
   * value type (not `T | null`). `mobile` has no validator because the
   * backend accepts null.
   */
  readonly form = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    mobile: [''],
  });

  /**
   * Lifecycle: parse `:id`, redirect on bad input (broken URL == user error),
   * otherwise trigger the initial load.
   */
  ngOnInit(): void {
    const raw = this.route.snapshot.paramMap.get('id');
    const id = raw ? Number(raw) : NaN;
    if (!Number.isFinite(id)) {
      this.snack.error('Invalid user id');
      void this.router.navigate(['/users']);
      return;
    }
    this.id.set(id);
    this.load(id);
  }

  /**
   * GET /users/:id and populate the form. `untilDestroyed()` (from
   * BaseComponent) unsubscribes automatically when the component tears down.
   */
  private load(id: number): void {
    this.loading.set(true);
    this.usersService
      .fetchOne(id)
      .pipe(this.untilDestroyed())
      .subscribe({
        next: (res) => {
          const u = res.data;
          if (!u) return;
          this.email.set(u.email);
          this.form.patchValue({
            firstName: u.firstName,
            lastName: u.lastName,
            email: u.email,
            mobile: u.mobile ?? '',
          });
        },
        error: (err) =>
          this.snack.error(err?.error?.message ?? 'Failed to load user'),
        complete: () => this.loading.set(false),
      });
  }

  /**
   * Extra precondition on top of the base's form-validity + not-saving
   * checks: we need a resolved user id before we can PATCH.
   */
  protected override canSubmit(): boolean {
    if (!this.id()) return false;
    return super.canSubmit();
  }

  /**
   * Build the PATCH body from the form. Optional `mobile` is only sent when
   * non-empty so we don't overwrite a server-side value with "".
   */
  protected override prepareSaveData(): Partial<IManagedUser> {
    const raw = this.form.getRawValue();
    const dto: Partial<IManagedUser> = {
      firstName: raw.firstName,
      lastName: raw.lastName,
      email: raw.email,
    };
    if (raw.mobile) dto.mobile = raw.mobile;
    return dto;
  }

  /** Fire the PATCH. Base takes care of subscribing + unsubscribing. */
  protected override save(
    dto: Partial<IManagedUser>,
  ): Observable<IRestResponse<IManagedUser>> {
    return this.usersService.update(this.id()!, dto);
  }

  /** On success, toast and navigate back to the list. */
  protected override onSaveSuccess(): void {
    this.snack.success('User updated.');
    void this.router.navigate(['/users']);
  }
}
