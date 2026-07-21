import { DestroyRef, Directive, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MonoTypeOperatorFunction } from 'rxjs';

/**
 * Mirror of matchlog's BaseComponent. Extend it in a standalone component
 * and pipe through `this.untilDestroyed()` for automatic unsubscribe on destroy.
 */
@Directive()
export abstract class BaseComponent {
  protected readonly destroyRef = inject(DestroyRef);

  protected untilDestroyed<T>(): MonoTypeOperatorFunction<T> {
    return takeUntilDestroyed<T>(this.destroyRef);
  }
}
