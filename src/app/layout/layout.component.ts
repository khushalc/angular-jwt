import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { AuthService } from '../auth/auth.service';

/**
 * Authenticated shell. Renders the top toolbar + <router-outlet> for every
 * protected route. Nav links are individually gated with *hasPermission so
 * the toolbar automatically reflects what the user is allowed to see —
 * no separate menu-config file to keep in sync.
 */
@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatIconModule,
    MatToolbarModule,
    HasPermissionDirective,
  ],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.scss',
})
export class LayoutComponent {
  protected readonly auth = inject(AuthService);

  logout(): void {
    this.auth.logout();
  }
}
