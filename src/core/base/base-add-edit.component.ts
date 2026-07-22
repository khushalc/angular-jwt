import { Directive, inject, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { IRestResponse } from '../interfaces/i-base';
import { SnackbarService } from '../services/snackbar.service';
import { BaseComponent } from './base.component';

/**
 * Template-method base for add/edit forms. Subclasses override the hooks
 * (validation, DTO preparation, API call, success/error handlers) and get a
 * uniform `submit()` orchestrator for free — no more copy-pasting the
 * "guard duplicate submits → build DTO → call API → toast + navigate" flow
 * in every form component.
 *
 * The class is a @Directive rather than a plain abstract class so Angular's
 * DI + host-listener machinery can attach to subclasses if needed. It never
 * has its own selector or template.
 *
 * Contract:
 *   1. `submit()` is the ONLY public entry point. Called from the template.
 *   2. `canSubmit()` gates the flow — default checks are invalid form +
 *      in-flight save. Override to add domain-specific preconditions
 *      (e.g. "no id yet, can't save").
 *   3. `prepareSaveData()` produces the DTO sent to the server. Abstract —
 *      every subclass must implement.
 *   4. `save(dto)` performs the HTTP call. Abstract — subclasses decide
 *      POST vs PATCH vs a custom endpoint.
 *   5. `onSaveSuccess / onSaveError / onSaveComplete` are hook points. The
 *      defaults are non-navigating; subclasses typically override
 *      `onSaveSuccess` to route back to the list page.
 *
 * Generics:
 *   TDto      — shape of the payload built by prepareSaveData.
 *   TResponse — shape of `response.data` returned from the server.
 */
@Directive()
export abstract class BaseAddEditComponent<
  TDto = unknown,
  TResponse = unknown,
> extends BaseComponent {
  /** Toast service exposed to subclasses so their overrides can surface messages. */
  protected readonly snack = inject(SnackbarService);

  /** True while a save mutation is in flight. Template binds this to disable inputs / show a bar. */
  readonly saving = signal(false);
  /** True while the initial GET (edit mode) is in flight. Subclasses set + clear this in their load(). */
  readonly loading = signal(false);

  /** The subclass's reactive form. Must be present so the base can inspect validity. */
  abstract readonly form: FormGroup;

  /**
   * Preconditions for firing a save. Default: form must be valid AND we
   * must not already be saving. Override to add extra guards — always
   * chain via `super.canSubmit()` unless you intentionally want to skip
   * the base checks.
   *
   * On invalid form we call `markAllAsTouched()` so Material shows all
   * error hints (`mat-error` is hidden until the control is touched).
   */
  protected canSubmit(): boolean {
    if (this.saving()) return false;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return false;
    }
    return true;
  }

  /**
   * Build the DTO the backend expects from the current form state.
   * Subclasses typically strip empty optional fields here so `null` doesn't
   * overwrite existing server-side values.
   */
  protected abstract prepareSaveData(): TDto;

  /**
   * Fire the HTTP call. Subclass returns the Observable — the base takes
   * care of subscribing, unsubscribing, and flag management.
   */
  protected abstract save(dto: TDto): Observable<IRestResponse<TResponse>>;

  /**
   * Called once when the save observable emits `next`. Default just shows a
   * generic success toast — subclasses typically override to navigate away
   * or refresh cached auth state after a role change.
   */
  protected onSaveSuccess(_response: IRestResponse<TResponse>): void {
    this.snack.success('Saved.');
  }

  /**
   * Called once when the save observable errors. Default extracts the
   * server's message (handling both string and string[] shapes — class-
   * validator returns arrays) and surfaces it in a toast.
   */
  protected onSaveError(err: HttpErrorResponse | unknown): void {
    const httpErr = err as { error?: { message?: string | string[] } };
    const msg = httpErr?.error?.message ?? 'Save failed.';
    this.snack.error(Array.isArray(msg) ? msg.join(', ') : msg);
  }

  /**
   * Called after next/error to release the `saving` lock. Kept as a hook so
   * subclasses can tack on cleanup (reset a state signal, clear a cache, …)
   * — always call `super.onSaveComplete()` in the override.
   */
  protected onSaveComplete(): void {
    this.saving.set(false);
  }

  /**
   * Wires the save observable into the hook chain (auto-unsubscribe +
   * next/error/complete handlers). Extracted from submit() as a separate
   * hook so subclasses can override the transport concern independently
   * from the orchestration:
   *
   *   - swap HTTP verb by returning a different Observable in save() (most
   *     common — no override of this method needed);
   *   - add operators (retry, timeout, debounce a spinner) by wrapping
   *     `this.save(dto)` here before .subscribe;
   *   - batch multiple calls via forkJoin/concat/switchMap here;
   *   - fully replace the subscribe wiring (e.g. use toPromise + await).
   *
   * Always leaves the saving lock managed by onSaveComplete — don't reset
   * it manually in an override.
   */
  protected executeSave(dto: TDto): void {
    this.save(dto)
      .pipe(this.untilDestroyed())
      .subscribe({
        next: (res) => this.onSaveSuccess(res),
        error: (err) => {
          this.onSaveError(err);
          this.onSaveComplete();
        },
        complete: () => this.onSaveComplete(),
      });
  }

  /**
   * Public submit entry point. Template binds this to (ngSubmit).
   * Orchestration only: gate → set saving flag → build DTO → execute.
   * All the "what happens" lives in the hook overrides + executeSave.
   */
  submit(): void {
    if (!this.canSubmit()) return;
    this.saving.set(true);
    const dto = this.prepareSaveData();
    this.executeSave(dto);
  }
}
