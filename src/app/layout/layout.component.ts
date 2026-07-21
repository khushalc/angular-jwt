import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { AuthorizationService } from '../../core/services/authorization.service';
import { AuthService } from '../auth/auth.service';

/**
 * Authenticated shell. Renders the top toolbar + <router-outlet> for every
 * protected route. Nav links are individually gated with *hasPermission so
 * the toolbar automatically reflects what the user is allowed to see —
 * no separate menu-config file to keep in sync.
 *
 * The user chip on the right shows initials + name + primary role and opens
 * a menu with logout (extendable to profile/settings later).
 */
@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatDividerModule,
    MatIconModule,
    MatMenuModule,
    MatToolbarModule,
    MatTooltipModule,
    HasPermissionDirective,
  ],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.scss',
})
export class LayoutComponent {
  /** Current-user snapshot — powers the avatar + name display. */
  protected readonly auth = inject(AuthService);
  /** Role list — displayed as the chip's secondary line. */
  protected readonly authz = inject(AuthorizationService);

  /** Two-letter initials for the avatar (e.g. "KC"). Falls back to "?" pre-load. */
  readonly initials = computed(() => {
    const u = this.auth.currentUser();
    if (!u) return '?';
    const a = (u.firstName ?? '').charAt(0);
    const b = (u.lastName ?? '').charAt(0);
    return (a + b).toUpperCase() || '?';
  });

  /**
   * Primary role display — first role slug the user holds. "no role" if
   * they have none (basic-user has none of the admin ones, but is still a
   * role — always shown first in the roles array).
   */
  readonly primaryRole = computed(() => {
    const roles = this.authz.roles();
    return roles.length === 0 ? 'no role' : roles[0];
  });

  /** Clear session and bounce to /login (AuthService.logout handles the redirect). */
  logout(): void {
    this.auth.logout();
  }
}
