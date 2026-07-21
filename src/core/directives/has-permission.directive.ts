import {
  Directive,
  effect,
  inject,
  input,
  TemplateRef,
  ViewContainerRef,
} from '@angular/core';
import { AuthorizationService } from '../services/authorization.service';

/**
 * Mirror of matchlog's *hasPermission structural directive.
 *
 *   <button *hasPermission="'users.add'">Add user</button>
 *
 * If the current user lacks `users.add`, the button is not rendered.
 * Reactive: re-renders when AuthorizationService's permission signal updates
 * (e.g., after login, refresh, or role change).
 */
@Directive({
  selector: '[hasPermission]',
  standalone: true,
})
export class HasPermissionDirective {
  private readonly templateRef = inject(TemplateRef<unknown>);
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly authz = inject(AuthorizationService);

  readonly hasPermission = input.required<string>();

  constructor() {
    effect(() => {
      const perm = this.hasPermission();
      // Track the permissions signal so effect re-runs on change.
      this.authz.permissions();
      this.viewContainer.clear();
      if (this.authz.hasPermission(perm)) {
        this.viewContainer.createEmbeddedView(this.templateRef);
      }
    });
  }
}
