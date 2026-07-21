import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { BaseComponent } from '../../../core/base/base.component';
import { SnackbarService } from '../../../core/services/snackbar.service';
import { UsersService } from '../users.service';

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
/**
 * Edit-only user form. Password isn't editable here (that's a self-service
 * flow) — this is the admin surface for name/email/mobile. On save we PATCH
 * the changed fields and navigate back to the users list.
 */
export class UserFormComponent extends BaseComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly usersService = inject(UsersService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly snack = inject(SnackbarService);

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly id = signal<number | null>(null);
  readonly email = signal<string>('');
  readonly title = computed(() =>
    this.email() ? `Edit ${this.email()}` : 'Edit user',
  );

  readonly form = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    mobile: [''],
  });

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

  submit(): void {
    const id = this.id();
    if (!id || this.form.invalid || this.saving()) return;
    this.saving.set(true);
    const raw = this.form.getRawValue();
    const dto: Record<string, string> = {
      firstName: raw.firstName,
      lastName: raw.lastName,
      email: raw.email,
    };
    if (raw.mobile) dto['mobile'] = raw.mobile;

    this.usersService
      .update(id, dto)
      .pipe(this.untilDestroyed())
      .subscribe({
        next: () => {
          this.snack.success('User updated.');
          void this.router.navigate(['/users']);
        },
        error: (err) => {
          const msg = err?.error?.message ?? 'Update failed.';
          this.snack.error(Array.isArray(msg) ? msg.join(', ') : msg);
          this.saving.set(false);
        },
        complete: () => this.saving.set(false),
      });
  }
}
